import type { ExecArgs } from "@medusajs/framework/types"
import { migrateMedia } from "../media-migration"

// pnpm medusa exec ./src/scripts/migrate-media.ts root=/=/srv/storefront/public manifest=/srv/private/run.json
// Repeat with: apply confirm-backup confirm-destination="$SILO_BUCKET" confirm-probe limit=20
// To reverse: rollback confirm-backup confirm-destination="$SILO_BUCKET" limit=20
export default async function migrate(args: ExecArgs) {
  const report = await migrateMedia(args)
  console.log(JSON.stringify(report, null, 2))
  if (report.errors.length || report.conflicts.length) {
    throw new Error(
      "Media migration incomplete; review errors and concurrent edits"
    )
  }
}
