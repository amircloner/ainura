import { randomUUID, timingSafeEqual } from "node:crypto"
import type { PoolClient } from "pg"
import {
  COOLDOWN,
  MINUTE,
  OtpLimit,
  TRIES,
  TTL,
  otpMac,
} from "./otp-store.ts"
import {
  ensureStorefrontSchema,
  getStorefrontPool,
  getStorefrontSchema,
} from "./pg.ts"

const SWEEP_PROBABILITY = 0.01
const SWEEP_BATCH_SIZE = 100

export class PostgresOtpStore {
  private connectionString: string
  private secret: string
  private schema: string

  constructor(
    connectionString: string,
    secret: string,
    schema = getStorefrontSchema()
  ) {
    this.connectionString = connectionString
    this.secret = secret
    this.schema = schema
  }

  private mac(...fields: string[]) {
    return otpMac(this.secret, ...fields)
  }

  private async write<T>(
    phoneKey: string,
    action: (client: PoolClient, now: number, schema: string) => Promise<T>
  ): Promise<T> {
    const pool = getStorefrontPool(this.connectionString)
    await ensureStorefrontSchema(pool, this.schema)
    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      // Serialize only operations on the same phone so unrelated users never contend on one global lock.
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        [`ainura:otp:phone:${this.schema}:${phoneKey}`]
      )
      const now = Date.now()
      const result = await action(client, now, this.schema)
      await client.query("COMMIT")
      if (Math.random() < SWEEP_PROBABILITY) {
        void this.sweepExpired(now).catch(() => undefined)
      }
      return result
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined)
      throw error
    } finally {
      client.release()
    }
  }

  private async sweepExpired(now: number) {
    const pool = getStorefrontPool(this.connectionString)
    await pool.query(
      `DELETE FROM "${this.schema}".otp_challenge
       WHERE ctid IN (
         SELECT ctid FROM "${this.schema}".otp_challenge
         WHERE expires <= $1 LIMIT $2
       )`,
      [now, SWEEP_BATCH_SIZE]
    )
    await pool.query(
      `DELETE FROM "${this.schema}".otp_limit
       WHERE ctid IN (
         SELECT ctid FROM "${this.schema}".otp_limit
         WHERE until <= $1 LIMIT $2
       )`,
      [now, SWEEP_BATCH_SIZE]
    )
  }

  private async limit(
    client: PoolClient,
    now: number,
    schema: string,
    id: string,
    max: number,
    duration: number
  ) {
    // Atomic upsert resets expired windows inline without requiring a table-wide DELETE scan.
    const { rows } = await client.query(
      `INSERT INTO "${schema}".otp_limit (id, until, count)
       VALUES ($1, $2, 1)
       ON CONFLICT (id) DO UPDATE SET
         until = CASE
           WHEN "${schema}".otp_limit.until <= $3 THEN $2
           ELSE "${schema}".otp_limit.until
         END,
         count = CASE
           WHEN "${schema}".otp_limit.until <= $3 THEN 1
           ELSE "${schema}".otp_limit.count + 1
         END
       RETURNING count, until`,
      [id, now + duration, now]
    )
    const row = rows[0]
    if (Number(row.count) > max) {
      throw new OtpLimit(Number(row.until) - now)
    }
  }

  async reserve(phone: string, ip: string | null, code: string) {
    const key = this.mac("phone", phone)
    const generation = randomUUID()
    await this.write(key, async (client, now, schema) => {
      // Fixed order (cooldown -> phone -> ip -> all) avoids deadlocks and rejects repeat hits before touching hot rows.
      await this.limit(client, now, schema, `cooldown:${key}`, 1, COOLDOWN)
      await this.limit(client, now, schema, `send:${key}`, 5, 60 * MINUTE)
      if (ip) {
        await this.limit(
          client,
          now,
          schema,
          this.mac("send:ip", ip),
          15,
          60 * MINUTE
        )
      }
      await this.limit(client, now, schema, "send:all", 120, 60 * MINUTE)
      await client.query(
        `INSERT INTO "${schema}".otp_challenge (phone, generation, digest, expires, tries, active)
         VALUES ($1, $2, $3, $4, $5, 0)
         ON CONFLICT (phone) DO UPDATE SET
           generation = EXCLUDED.generation,
           digest = EXCLUDED.digest,
           expires = EXCLUDED.expires,
           tries = EXCLUDED.tries,
           active = 0`,
        [
          key,
          generation,
          this.mac("code", key, generation, code),
          now + TTL,
          TRIES,
        ]
      )
    })
    return generation
  }

  async finish(phone: string, generation: string, delivered: boolean) {
    const key = this.mac("phone", phone)
    return this.write(key, async (client, now, schema) => {
      const sql = delivered
        ? `UPDATE "${schema}".otp_challenge SET active = 1`
        : `DELETE FROM "${schema}".otp_challenge`
      const result = await client.query(
        `${sql} WHERE phone = $1 AND generation = $2 AND active = 0 AND expires > $3`,
        [key, generation, now]
      )
      return result.rowCount === 1
    })
  }

  async consume(phone: string, ip: string | null, code: string) {
    const key = this.mac("phone", phone)
    return this.write(key, async (client, now, schema) => {
      await this.limit(client, now, schema, `verify:${key}`, 10, 15 * MINUTE)
      if (ip) {
        await this.limit(
          client,
          now,
          schema,
          this.mac("verify:ip", ip),
          40,
          15 * MINUTE
        )
      }
      await this.limit(client, now, schema, "verify:all", 600, 15 * MINUTE)
      const { rows } = await client.query(
        `SELECT generation, digest, tries FROM "${schema}".otp_challenge
         WHERE phone = $1 AND active = 1 AND expires > $2`,
        [key, now]
      )
      const row = rows[0]
      if (!row) {
        return false
      }
      const stored = Buffer.from(String(row.digest), "hex")
      const candidate = Buffer.from(
        this.mac("code", key, String(row.generation), code),
        "hex"
      )
      const accepted =
        stored.length === candidate.length && timingSafeEqual(stored, candidate)
      if (accepted || Number(row.tries) === 1) {
        await client.query(
          `DELETE FROM "${schema}".otp_challenge WHERE phone = $1`,
          [key]
        )
      } else {
        await client.query(
          `UPDATE "${schema}".otp_challenge SET tries = tries - 1 WHERE phone = $1`,
          [key]
        )
      }
      return accepted
    })
  }
}
