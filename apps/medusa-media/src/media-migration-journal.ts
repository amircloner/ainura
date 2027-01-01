import type { Knex } from "@medusajs/framework/mikro-orm/knex"
import { randomUUID } from "node:crypto"
import {
  lstat,
  open,
  readFile,
  realpath,
  rename,
  unlink,
} from "node:fs/promises"
import { basename, dirname, isAbsolute, resolve, sep } from "node:path"
import type { MediaReference } from "./media-references"

export type Manifest = {
  run: string
  scope: string
  files: {
    urls: string[]
    sha256: string
    size: number
    media?: { id: string; url: string }
  }[]
  refs: MediaReference[]
  batches: {
    xid: string
    action: "apply" | "rollback"
    changed: number[]
    conflicts: number[]
  }[]
}

async function privatePath(path: string, directory = false) {
  const stat = await lstat(path)
  if (
    (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) ||
    stat.uid !== process.getuid?.() ||
    (stat.mode & 0o077) !== 0
  )
    throw new Error(
      "Use an owner-only private manifest directory (0700) and file (0600)"
    )
}

export async function manifestPath(path: string, roots: string[]) {
  if (!isAbsolute(path) || !path.endsWith(".json"))
    throw new Error("Expected an absolute .json manifest path")
  const file = resolve(await realpath(dirname(path)), basename(path))
  if (
    /(^|\/)(public|static)\//i.test(file) ||
    roots.some((root) => file.startsWith(root + sep))
  ) {
    throw new Error("Manifest must be private, outside public roots")
  }
  await privatePath(dirname(file), true)
  return file
}

async function syncDirectory(file: string) {
  const dir = await open(dirname(file), "r")
  try {
    await dir.sync()
  } finally {
    await dir.close()
  }
}

export async function createManifest(file: string, manifest: Manifest) {
  const handle = await open(file, "wx", 0o600)
  try {
    await handle.writeFile(JSON.stringify(manifest))
    await handle.sync()
  } finally {
    await handle.close()
  }
  await syncDirectory(file)
}

// Persist the proposed journal before SQL commit. After a crash, PostgreSQL's
// transaction status decides whether to promote it, never a guess based on URLs.
export async function journal(
  db: Knex,
  file: string,
  scope: string,
  update?: (trx: Knex.Transaction, manifest: Manifest) => Promise<void>
) {
  return db.transaction(async (trx) => {
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
      file,
    ])
    async function read(path: string): Promise<Manifest> {
      await privatePath(path)
      const manifest = JSON.parse(await readFile(path, "utf8"))
      if (manifest.scope !== scope)
        throw new Error(
          "Manifest scope mismatch: database, destination or roots changed"
        )
      return manifest
    }
    let manifest = await read(file)
    const pending = `${file}.pending`
    const proposed = await read(pending).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (proposed) {
      if (
        proposed.run !== manifest.run ||
        proposed.batches.length !== manifest.batches.length + 1
      ) {
        throw new Error("Pending journal does not belong to this migration")
      }
      const xid = proposed.batches.at(-1)!.xid
      const { rows } = await trx.raw(
        "select pg_xact_status(?::xid8) as status",
        [xid]
      )
      if (rows[0].status === "committed") {
        await rename(pending, file)
        manifest = proposed
      } else if (rows[0].status === "aborted") await unlink(pending)
      else
        throw new Error(
          "Cannot establish pending transaction outcome; reconcile with backup"
        )
      await syncDirectory(file)
    }
    if (update) {
      await update(trx, manifest)
      const temp = `${pending}.${randomUUID()}`
      await createManifest(temp, manifest)
      await rename(temp, pending)
      await syncDirectory(file)
    }
    return manifest
  })
}
