import pg from "pg"

const { Pool } = pg
const SCHEMA_RE = /^[a-z_][a-z0-9_]*$/
const SCHEMA_LOCK_KEY = "ainura:storefront:schema"

type PoolMap = Map<string, pg.Pool>
type SchemaCache = WeakMap<pg.Pool, Map<string, Promise<void>>>

const globalState = globalThis as typeof globalThis & {
  __ainuraStorefrontPools?: PoolMap
  __ainuraStorefrontSchemas?: SchemaCache
  __ainuraStorefrontBeforeExit?: boolean
}

function poolMap(): PoolMap {
  if (!globalState.__ainuraStorefrontPools) {
    globalState.__ainuraStorefrontPools = new Map()
  }
  return globalState.__ainuraStorefrontPools
}

function schemaCache(): SchemaCache {
  if (!globalState.__ainuraStorefrontSchemas) {
    globalState.__ainuraStorefrontSchemas = new WeakMap()
  }
  return globalState.__ainuraStorefrontSchemas
}

export function getStorefrontSchema(): string {
  const raw = process.env.STOREFRONT_DB_SCHEMA?.trim() || "storefront"
  if (!SCHEMA_RE.test(raw)) {
    throw new Error("Invalid STOREFRONT_DB_SCHEMA")
  }
  return raw
}

export function resolveStorefrontDbUrl(specificEnv: string): string | null {
  const value =
    process.env[specificEnv]?.trim() ||
    process.env.STOREFRONT_DATABASE_URL?.trim() ||
    ""
  if (!value) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error("Invalid storefront database URL")
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("Invalid storefront database URL protocol")
  }
  return value
}

export function resolveAllStorefrontDbUrls(): string[] {
  return Array.from(
    new Set(
      [
        resolveStorefrontDbUrl("OTP_DATABASE_URL"),
        resolveStorefrontDbUrl("REVIEW_FEEDBACK_DATABASE_URL"),
        resolveStorefrontDbUrl("STOREFRONT_DATABASE_URL"),
      ].filter((value): value is string => Boolean(value))
    )
  )
}

function installBeforeExitHook() {
  if (globalState.__ainuraStorefrontBeforeExit) {
    return
  }
  globalState.__ainuraStorefrontBeforeExit = true
  // Drain only on beforeExit so SIGTERM does not abort in-flight Next.js requests.
  process.once("beforeExit", () => {
    void closeStorefrontPools()
  })
}

export function getStorefrontPool(connectionString: string): pg.Pool {
  const pools = poolMap()
  const existing = pools.get(connectionString)
  if (existing) {
    return existing
  }
  const useSsl = process.env.STOREFRONT_DATABASE_SSL === "true"
  const poolMaxRaw = Number(process.env.STOREFRONT_DATABASE_POOL_MAX)
  const max =
    Number.isInteger(poolMaxRaw) && poolMaxRaw >= 1 && poolMaxRaw <= 100
      ? poolMaxRaw
      : 10
  const pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 3_000,
    query_timeout: 2_000,
    statement_timeout: 2_000,
    ...(useSsl
      ? {
          ssl: {
            rejectUnauthorized:
              process.env.STOREFRONT_DATABASE_SSL_REJECT_UNAUTHORIZED !==
              "false",
          },
        }
      : {}),
  })
  pools.set(connectionString, pool)
  installBeforeExitHook()
  return pool
}

export function ensureStorefrontSchema(
  pool: pg.Pool,
  schema = getStorefrontSchema()
): Promise<void> {
  if (!SCHEMA_RE.test(schema)) {
    throw new Error("Invalid STOREFRONT_DB_SCHEMA")
  }
  const cache = schemaCache()
  let perSchema = cache.get(pool)
  if (!perSchema) {
    perSchema = new Map()
    cache.set(pool, perSchema)
  }
  const cached = perSchema.get(schema)
  if (cached) {
    return cached
  }
  const pending = (async () => {
    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        [`${SCHEMA_LOCK_KEY}:${schema}`]
      )
      await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
      await client.query(`
        CREATE TABLE IF NOT EXISTS "${schema}".otp_challenge (
          phone TEXT PRIMARY KEY,
          generation TEXT NOT NULL,
          digest TEXT NOT NULL,
          expires BIGINT NOT NULL,
          tries INTEGER NOT NULL,
          active SMALLINT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS "${schema}".otp_limit (
          id TEXT PRIMARY KEY,
          until BIGINT NOT NULL,
          count INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS otp_limit_expiry
          ON "${schema}".otp_limit(until);
        CREATE INDEX IF NOT EXISTS otp_challenge_expiry
          ON "${schema}".otp_challenge(expires);
        CREATE TABLE IF NOT EXISTS "${schema}".review_vote (
          product TEXT NOT NULL,
          review TEXT NOT NULL,
          customer TEXT NOT NULL,
          value TEXT NOT NULL CHECK (value IN ('helpful','unhelpful')),
          PRIMARY KEY (review, customer)
        );
        CREATE INDEX IF NOT EXISTS votes_by_product
          ON "${schema}".review_vote(product);
      `)
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined)
      perSchema.delete(schema)
      throw error
    } finally {
      client.release()
    }
  })()
  perSchema.set(schema, pending)
  return pending
}

export async function closeStorefrontPools() {
  const pools = Array.from(poolMap().values())
  poolMap().clear()
  await Promise.allSettled(pools.map((pool) => pool.end()))
}
