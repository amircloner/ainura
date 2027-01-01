import {
  closeStorefrontPools,
  ensureStorefrontSchema,
  getStorefrontPool,
  getStorefrontSchema,
  resolveAllStorefrontDbUrls,
} from "../src/lib/server/pg.ts"
import { logEvent } from "../src/lib/server/logger.ts"

async function main() {
  const urls = resolveAllStorefrontDbUrls()

  if (urls.length === 0) {
    throw new Error(
      "Set STOREFRONT_DATABASE_URL (or OTP_DATABASE_URL / REVIEW_FEEDBACK_DATABASE_URL)"
    )
  }

  const schema = getStorefrontSchema()
  for (const url of urls) {
    const pool = getStorefrontPool(url)
    await ensureStorefrontSchema(pool, schema)
  }

  logEvent("info", "storefront_schema_migrated", {
    schema,
    databases: urls.length,
  })
}

main()
  .catch((error) => {
    logEvent("error", "storefront_schema_migration_failed", {
      error_name: error instanceof Error ? error.name : "UnknownError",
    })
    process.exitCode = 1
  })
  .finally(async () => {
    await closeStorefrontPools()
  })
