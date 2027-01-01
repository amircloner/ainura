import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { randomUUID } from "node:crypto"
import { lstat, realpath } from "node:fs/promises"
import { basename, isAbsolute, join, sep } from "node:path"
import { parseArgs } from "node:util"
import {
  createManifest,
  journal,
  manifestPath,
  type Manifest,
} from "./media-migration-journal"
import { mediaReferences, type MediaReference } from "./media-references"
import { inspectMedia, uploadMedia, verifyPublicMedia } from "./media-upload"

type Root = { prefix: string; dir: string }

async function publicRoot(spec: string): Promise<Root> {
  const index = spec.indexOf("=")
  const prefix = spec.slice(0, index)
  const dir = spec.slice(index + 1)
  const url = new URL(prefix, "https://store.invalid")
  if (
    index < 1 ||
    !prefix.endsWith("/") ||
    !isAbsolute(dir) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (prefix !== url.pathname && prefix !== url.origin + url.pathname)
  )
    throw new Error("Expected root=/url-prefix/=/absolute/public-directory")
  const canonical = await realpath(dir)
  if (canonical === sep || !(await lstat(canonical)).isDirectory())
    throw new Error("Invalid public root")
  return { prefix, dir: canonical }
}

// URL prefixes select trusted public mounts only. Never fetch the source or
// normalize traversal into another root. Medusa local files can share a
// directory with exports named private-<timestamp>-<name>.
async function source(url: string, roots: Root[]) {
  const root = roots.find(({ prefix }) => url.startsWith(prefix))
  if (!root || /[?#\\\x00-\x1f\x7f]/.test(url)) return
  const parts = url.slice(root.prefix.length).split("/").map(decodeURIComponent)
  if (
    parts.some(
      (part) =>
        !part ||
        /^(\.|private(?:[-_.]|$)|exports?$)|[\\/%\x00-\x1f\x7f]/i.test(part)
    )
  )
    return
  const path = join(root.dir, ...parts)
  if ((await realpath(path)) !== path) return
  const stat = await lstat(path)
  if (!stat.isFile() || stat.nlink !== 1) return
  const filename = basename(path)
  const info = await inspectMedia(path, filename)
  if (info.kind !== "image") throw new Error("Not an image")
  return { path, filename, ...info }
}

async function checkedSource(
  url: string,
  roots: Root[],
  entry: Manifest["files"][number]
) {
  const current = await source(url, roots)
  if (
    !current ||
    current.sha256 !== entry.sha256 ||
    current.size !== entry.size
  ) {
    throw new Error("Source changed")
  }
  return current
}

const slot = (r: MediaReference) =>
  JSON.stringify([r.table, r.id, r.column, r.path, r.usage.id])
const row = (r: MediaReference) => JSON.stringify([r.table, r.id])

export async function migrateMedia({ container, args = [] }: ExecArgs) {
  // Medusa exec forwards positional arguments, not arbitrary CLI flags.
  const { values } = parseArgs({
    args: args.map((arg) => `--${arg}`),
    options: {
      root: { type: "string", multiple: true },
      manifest: { type: "string" },
      apply: { type: "boolean" },
      rollback: { type: "boolean" },
      "confirm-backup": { type: "boolean" },
      "confirm-destination": { type: "string" },
      "confirm-probe": { type: "boolean" },
      limit: { type: "string" },
    },
  })
  const limit = Number(values.limit ?? 1)
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Limit must be 1-50")
  if (values.apply && values.rollback)
    throw new Error("Choose apply or rollback, not both")
  const mode = values.apply ? "apply" : values.rollback ? "rollback" : "dry-run"
  const { SILO_BUCKET, SILO_FILE_URL, SILO_ENDPOINT } = process.env
  if (
    mode !== "dry-run" &&
    (!SILO_BUCKET ||
      !SILO_FILE_URL ||
      values["confirm-destination"] !== SILO_BUCKET ||
      !values["confirm-backup"] ||
      !values.manifest ||
      (values.apply && !values["confirm-probe"]))
  )
    throw new Error(
      "Require manifest, confirm-backup, confirm-destination=<SILO_BUCKET> and, for apply, confirm-probe (test write and anonymous read)"
    )
  const roots = await Promise.all((values.root ?? []).map(publicRoot))
  roots.sort((a, b) => b.prefix.length - a.prefix.length)
  if (new Set(roots.map((r) => r.prefix)).size !== roots.length)
    throw new Error("Duplicate root prefix")
  const file =
    values.manifest &&
    (await manifestPath(
      values.manifest,
      roots.map((r) => r.dir)
    ))
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const { rows } = await db.raw(
    "select current_database() as db, 'product'::regclass::oid as catalog"
  )
  const scope = JSON.stringify([
    rows[0],
    SILO_BUCKET,
    SILO_FILE_URL,
    SILO_ENDPOINT,
    roots,
  ])
  const report = {
    mode,
    files: 0,
    bytes: 0,
    references: 0,
    changed: 0,
    remaining: 0,
    fields: {} as Record<string, number>,
    duplicates: [] as string[][],
    invalid: [] as string[],
    unowned: [] as string[],
    errors: [] as { urls: string[]; reason: string }[],
    conflicts: [] as MediaReference[],
  }
  if (mode === "dry-run") {
    const refs = await mediaReferences(db)
    const counts = new Map<string, number>()
    for (const ref of refs) {
      const field = `${ref.table}.${ref.column}`
      report.fields[field] = (report.fields[field] ?? 0) + 1
      counts.set(ref.url, (counts.get(ref.url) ?? 0) + 1)
    }
    const byHash = new Map<string, Manifest["files"][number]>()
    const valid = new Set<string>()
    for (const url of [...counts.keys()].sort()) {
      if (
        SILO_FILE_URL &&
        url.startsWith(`${SILO_FILE_URL.replace(/\/+$/, "")}/media/`)
      )
        continue
      try {
        const info = await source(url, roots)
        if (!info) {
          report.unowned.push(url)
          continue
        }
        const { sha256, size } = info
        const entry = byHash.get(sha256) ?? { sha256, size, urls: [] }
        entry.urls.push(url)
        byHash.set(sha256, entry)
        valid.add(url)
      } catch {
        report.invalid.push(url)
      }
    }
    const files = [...byHash.values()]
    report.files = files.length
    report.references = refs.length
    for (const { urls, size } of files) {
      report.bytes += size
      if (urls.length > 1 || counts.get(urls[0])! > 1)
        report.duplicates.push(urls)
    }
    report.remaining = files.length
    if (file)
      await createManifest(file, {
        run: randomUUID(),
        scope,
        files,
        refs: refs.filter((r) => valid.has(r.url)),
        batches: [],
      })
    return report
  }

  const plan = await journal(db, file!, scope)
  const applied = new Set<number>()
  const attempted = new Set<number>()
  for (const batch of plan.batches) {
    if (mode === "apply" && batch.action === "rollback")
      throw new Error("Create a new dry run after rollback")
    for (const i of batch.changed) {
      attempted.add(i)
      if (batch.action === "apply") applied.add(i)
      else applied.delete(i)
    }
    for (const i of batch.conflicts) {
      attempted.add(i)
      applied.delete(i)
    }
  }
  const needed = (i: number) =>
    mode === "apply" ? !attempted.has(i) : applied.has(i)
  const urls = new Set(plan.refs.filter((_, i) => needed(i)).map((r) => r.url))
  const sample = mode === "apply" && !applied.size
  const pending = plan.files.filter((f) => f.urls.some((url) => urls.has(url)))
  const selected = pending.slice(0, sample ? 1 : limit)
  if (mode === "apply") {
    for (const entry of selected) {
      try {
        const { sha256, size } = entry
        const input = await checkedSource(entry.urls[0], roots, entry)
        const upload_id = `migration:${sha256}`
        const previous = await db("media_asset")
          .where({ upload_id })
          .whereNull("deleted_at")
          .first("filename")
        const media = await uploadMedia(container, {
          path: input.path,
          filename: previous?.filename ?? input.filename,
          mime_type: input.mime_type,
          upload_id,
          expected_sha256: sha256,
        })
        if (media.size !== size || media.trashed_at || media.kind !== "image")
          throw new Error("Unexpected media")
        // Idempotent retries may return a previously ready asset.
        await verifyPublicMedia(media.url, size, sha256)
        entry.media = { id: media.id, url: media.url }
      } catch {
        delete entry.media
        report.errors.push({
          urls: entry.urls,
          reason: "Source changed or destination upload/verification failed",
        })
      }
    }
  }
  // Aliases can point to different local files. Recheck all versions after
  // transfer and before restoring any old URLs on rollback.
  const targets = new Map<string, string>()
  for (const entry of selected) {
    if (!entry.media) {
      if (mode === "rollback") throw new Error("Missing media mapping")
      continue
    }
    try {
      for (const url of entry.urls) await checkedSource(url, roots, entry)
    } catch {
      report.errors.push({
        urls: entry.urls,
        reason: "Source unavailable or changed",
      })
      if (mode === "apply") delete entry.media
      continue
    }
    for (const url of entry.urls) targets.set(url, entry.media.url)
    report.files++
    report.bytes += entry.size
  }
  report.remaining = pending.length - report.files
  if (!targets.size) return report

  await journal(db, file!, scope, async (trx, current) => {
    if (
      current.run !== plan.run ||
      current.batches.length !== plan.batches.length
    )
      throw new Error("Manifest changed, retry")
    const indexes = current.refs.flatMap((ref, i) =>
      needed(i) && targets.has(ref.url) ? [i] : []
    )
    report.references = indexes.length
    if (mode === "apply") {
      const ids = selected.flatMap(({ media }) => (media ? [media.id] : []))
      const assets = await trx("media_asset")
        .whereIn("id", ids)
        .where({ status: "ready" })
        .whereNull("trashed_at")
        .whereNull("deleted_at")
        .forShare()
        .select("id", "url", "sha256")
      for (const { media, sha256 } of selected) {
        if (
          media &&
          !assets.some(
            (a) =>
              a.id === media.id && a.url === media.url && a.sha256 === sha256
          )
        ) {
          throw new Error("Destination changed during migration")
        }
      }
      current.files = plan.files
    }
    // Match the page service's lock order; drafts and publications still use
    // their own row versions and paths. No publishing or revision changes.
    const pages = indexes
      .map((i) => current.refs[i].usage)
      .filter((u) => u.resource === "storefront_page")
    if (pages.length)
      await trx("storefront_page")
        .whereIn("id", [...new Set(pages.map((u) => u.id))])
        .orderBy("id")
        .forUpdate()
        .select("id")
    const expected = mode === "apply" ? targets.keys() : targets.values()
    const live = await mediaReferences(trx, [...new Set(expected)])
    const slots = new Map(live.map((ref) => [slot(ref), ref]))
    const versions = new Map<string, string>()
    const changed: number[] = []
    const conflicts: number[] = []
    for (const i of indexes) {
      const original = current.refs[i]
      const ref = slots.get(slot(original))
      const mapped = targets.get(original.url)!
      const [from, to] =
        mode === "apply" ? [original.url, mapped] : [mapped, original.url]
      if (ref && ref.url === from && ref.version === original.version) {
        const { table, column, path, id } = ref
        const value = path.length
          ? trx.raw("jsonb_set(??, ?::text[], to_jsonb(?::text), false)", [
              column,
              path,
              to,
            ])
          : to
        const match = trx(table)
          .where({ id })
          .whereNull("deleted_at")
          .whereRaw("xmin::text = ?", [versions.get(row(ref)) ?? ref.version])
        if (path.length)
          match.whereRaw("?? #>> ?::text[] = ?", [column, path, from])
        else match.where(column, from)
        const [updated] = await match
          .update({ [column]: value })
          .returning(trx.raw("xmin::text as version"))
        if (updated) {
          versions.set(row(ref), updated.version)
          changed.push(i)
          continue
        }
      }
      conflicts.push(i)
      report.conflicts.push(original)
    }
    for (const ref of current.refs)
      ref.version = versions.get(row(ref)) ?? ref.version
    const { rows } = await trx.raw("select pg_current_xact_id()::text as xid")
    current.batches.push({ xid: rows[0].xid, action: mode, changed, conflicts })
    report.changed = changed.length
  })
  await journal(db, file!, scope)
  return report
}
