import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import type { ReviewFeedback, ReviewVote } from "../review-feedback.ts"
import {
  ensureStorefrontSchema,
  getStorefrontPool,
  getStorefrontSchema,
  resolveStorefrontDbUrl,
} from "./pg.ts"

function emptyResults(reviewIds: string[]): Record<string, ReviewFeedback> {
  const result: Record<string, ReviewFeedback> = Object.create(null)
  for (const id of reviewIds) {
    result[id] = { helpful: 0, unhelpful: 0, current_vote: null }
  }
  return result
}

async function reviewVotesPostgres(
  dbUrl: string,
  product: string,
  reviewIds: string[],
  customer: string | null,
  change?: { review_id: string; vote: ReviewVote | null }
): Promise<Record<string, ReviewFeedback>> {
  const schema = getStorefrontSchema()
  const pool = getStorefrontPool(dbUrl)
  await ensureStorefrontSchema(pool, schema)
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    if (change) {
      if (!customer || !reviewIds.includes(change.review_id)) {
        throw new Error("Invalid vote target")
      }
      if (change.vote === null) {
        await client.query(
          `DELETE FROM "${schema}".review_vote
           WHERE product = $1 AND review = $2 AND customer = $3`,
          [product, change.review_id, customer]
        )
      } else {
        await client.query(
          `INSERT INTO "${schema}".review_vote (product, review, customer, value)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (review, customer) DO UPDATE SET value = EXCLUDED.value`,
          [product, change.review_id, customer, change.vote]
        )
      }
    }
    const result = emptyResults(reviewIds)
    const { rows } = await client.query(
      `SELECT
         review,
         COUNT(*) FILTER (WHERE value = 'helpful') AS helpful,
         COUNT(*) FILTER (WHERE value = 'unhelpful') AS unhelpful,
         MAX(CASE WHEN customer = $1 THEN value END) AS current_vote
       FROM "${schema}".review_vote
       WHERE product = $2
       GROUP BY review`,
      [customer, product]
    )
    for (const row of rows) {
      const id = String(row.review)
      if (id in result) {
        result[id] = {
          helpful: Number(row.helpful),
          unhelpful: Number(row.unhelpful),
          current_vote: (row.current_vote as ReviewVote | null) ?? null,
        }
      }
    }
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

function reviewVotesSqlite(
  product: string,
  reviewIds: string[],
  customer: string | null,
  change?: { review_id: string; vote: ReviewVote | null }
): Record<string, ReviewFeedback> {
  const path =
    process.env.REVIEW_FEEDBACK_DB_PATH ||
    resolve(".ainura-data", "review-votes.sqlite")
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(path)
  try {
    db.exec(`PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS vote (
        product TEXT NOT NULL, review TEXT NOT NULL, customer TEXT NOT NULL,
        value TEXT NOT NULL CHECK (value IN ('helpful','unhelpful')),
        PRIMARY KEY (review,customer)
      );
      CREATE INDEX IF NOT EXISTS votes_by_product ON vote(product);
    `)
    if (change) {
      if (!customer || !reviewIds.includes(change.review_id))
        throw new Error("Invalid vote target")
      db.exec("BEGIN IMMEDIATE")
      if (change.vote === null) {
        db.prepare(
          "DELETE FROM vote WHERE product=? AND review=? AND customer=?"
        ).run(product, change.review_id, customer)
      } else {
        db.prepare(
          `INSERT INTO vote(product,review,customer,value) VALUES(?,?,?,?)
          ON CONFLICT(review,customer) DO UPDATE SET value=excluded.value`
        ).run(product, change.review_id, customer, change.vote)
      }
    }
    const result = emptyResults(reviewIds)
    const rows = db
      .prepare(
        `SELECT review, SUM(value='helpful') AS helpful,
      SUM(value='unhelpful') AS unhelpful, MAX(CASE WHEN customer=? THEN value END) AS current_vote
      FROM vote WHERE product=? GROUP BY review`
      )
      .all(customer, product)
    for (const row of rows) {
      const id = String(row.review)
      if (id in result)
        result[id] = {
          helpful: Number(row.helpful),
          unhelpful: Number(row.unhelpful),
          current_vote: row.current_vote as ReviewVote | null,
        }
    }
    if (change) db.exec("COMMIT")
    return result
  } finally {
    db.close() // Also rolls back any unfinished write.
  }
}

export async function reviewVotes(
  product: string,
  reviewIds: string[],
  customer: string | null,
  change?: { review_id: string; vote: ReviewVote | null }
): Promise<Record<string, ReviewFeedback>> {
  const dbUrl = resolveStorefrontDbUrl("REVIEW_FEEDBACK_DATABASE_URL")
  if (dbUrl) {
    return reviewVotesPostgres(dbUrl, product, reviewIds, customer, change)
  }
  const allowSqlite =
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_LOCAL_SQLITE === "true"
  if (!allowSqlite) {
    throw new Error(
      "REVIEW_FEEDBACK_DATABASE_URL or STOREFRONT_DATABASE_URL is required in production"
    )
  }
  return reviewVotesSqlite(product, reviewIds, customer, change)
}
