import assert from "node:assert/strict"
import { test } from "node:test"
import { GET as ready } from "../../app/api/health/ready/route.ts"
import { PostgresOtpStore } from "../server/otp-pg-store.ts"
import { OtpLimit } from "../server/otp-store.ts"
import { closeStorefrontPools, getStorefrontPool } from "../server/pg.ts"
import { reviewVotes } from "../server/review-votes.ts"

const dbUrl = process.env.TEST_POSTGRES_URL?.trim()

test(
  "PostgresOtpStore and reviewVotes persist cleanly across stateless invocations",
  { skip: !dbUrl && "TEST_POSTGRES_URL not set" },
  async (t) => {
    const schema = `sf_test_${Date.now()}`
    const prevSchema = process.env.STOREFRONT_DB_SCHEMA
    const prevReviewUrl = process.env.REVIEW_FEEDBACK_DATABASE_URL
    process.env.STOREFRONT_DB_SCHEMA = schema
    process.env.REVIEW_FEEDBACK_DATABASE_URL = dbUrl

    t.after(async () => {
      const pool = getStorefrontPool(dbUrl!)
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
      await closeStorefrontPools()
      if (prevSchema === undefined) delete process.env.STOREFRONT_DB_SCHEMA
      else process.env.STOREFRONT_DB_SCHEMA = prevSchema
      if (prevReviewUrl === undefined)
        delete process.env.REVIEW_FEEDBACK_DATABASE_URL
      else process.env.REVIEW_FEEDBACK_DATABASE_URL = prevReviewUrl
    })

    const secret = "x".repeat(40)
    const storeA = new PostgresOtpStore(dbUrl!, secret, schema)
    const storeB = new PostgresOtpStore(dbUrl!, secret, schema)
    const phone = "+989121111111"

    const gen = await storeA.reserve(phone, "203.0.113.10", "654321")
    await assert.rejects(
      () => storeB.reserve(phone, "203.0.113.10", "111111"),
      OtpLimit
    )
    assert.equal(await storeB.consume(phone, "203.0.113.10", "654321"), false)
    assert.equal(await storeB.finish(phone, gen, true), true)
    const attempts = await Promise.all([
      storeA.consume(phone, "203.0.113.10", "654321"),
      storeB.consume(phone, "203.0.113.10", "654321"),
    ])
    assert.equal(attempts.filter(Boolean).length, 1)

    // Expired challenges and expired cooldown windows are enforced inline without a DELETE sweep.
    const pool = getStorefrontPool(dbUrl!)
    const expiredPhone = "+989122222222"
    const expiredGen = await storeA.reserve(
      expiredPhone,
      "203.0.113.11",
      "123456"
    )
    await pool.query(
      `UPDATE "${schema}".otp_challenge SET expires = $1 WHERE generation = $2`,
      [Date.now() - 1000, expiredGen]
    )
    assert.equal(await storeB.finish(expiredPhone, expiredGen, true), false)
    await pool.query(
      `UPDATE "${schema}".otp_limit SET until = $1 WHERE id LIKE 'cooldown:%'`,
      [Date.now() - 1000]
    )
    const freshGen = await storeA.reserve(
      expiredPhone,
      "203.0.113.11",
      "222222"
    )
    assert.equal(await storeA.finish(expiredPhone, freshGen, true), true)
    await pool.query(
      `UPDATE "${schema}".otp_challenge SET expires = $1 WHERE generation = $2`,
      [Date.now() - 1000, freshGen]
    )
    assert.equal(
      await storeB.consume(expiredPhone, "203.0.113.11", "222222"),
      false
    )

    assert.deepEqual(
      {
        ...(await reviewVotes("prod_1", ["rev_1"], "cus_a", {
          review_id: "rev_1",
          vote: "helpful",
        })),
      },
      { rev_1: { helpful: 1, unhelpful: 0, current_vote: "helpful" } }
    )
    assert.deepEqual(
      {
        ...(await reviewVotes("prod_1", ["rev_1"], "cus_b", {
          review_id: "rev_1",
          vote: "unhelpful",
        })),
      },
      { rev_1: { helpful: 1, unhelpful: 1, current_vote: "unhelpful" } }
    )
    assert.deepEqual(
      { ...(await reviewVotes("prod_1", ["rev_1"], "cus_a")) },
      {
        rev_1: { helpful: 1, unhelpful: 1, current_vote: "helpful" },
      }
    )
  }
)

test("storefront readiness probe returns 503 when backend is unreachable", async (t) => {
  const keys = [
    "STOREFRONT_DATABASE_URL",
    "OTP_DATABASE_URL",
    "REVIEW_FEEDBACK_DATABASE_URL",
    "STOREFRONT_BACKEND_HEALTH_URL",
    "OTP_MEDUSA_URL",
    "NEXT_PUBLIC_MEDUSA_BACKEND_URL",
  ]
  const prev = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  t.after(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  for (const k of keys) delete process.env[k]
  process.env.STOREFRONT_BACKEND_HEALTH_URL = "http://127.0.0.1:9"
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("connection refused")
  })

  const response = await ready()
  assert.equal(response.status, 503)
  const payload = await response.json()
  assert.equal(payload.status, "degraded")
  assert.equal(payload.checks.backend.ok, false)
  assert.equal(payload.checks.backend.error, "unavailable")
  assert.equal(typeof payload.checks.backend.latency_ms, "number")
})
