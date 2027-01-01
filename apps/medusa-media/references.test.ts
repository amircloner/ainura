import assert from "node:assert/strict"
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { test, type TestContext } from "node:test"
import { knex } from "@medusajs/framework/mikro-orm/knex"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { findMediaUsage, usedMediaUrls } from "./src/media-references"
import { migrateMedia } from "./src/media-migration"
import type MediaLibraryService from "./src/modules/media-library/service"

const shared = "/img/shared.png"
const draft = "/img/draft.png"
const published = "/img/public.png"
const unrelated = "/img/unrelated.png"

async function fixture(t: TestContext) {
  // Never use the application's DATABASE_URL. All tables are session-local.
  const connection = new URL(process.env.MEDIA_TEST_DATABASE_URL!)
  assert.equal(connection.hostname, "127.0.0.1")
  assert.equal(connection.pathname, "/media_ref_test")
  assert.equal(connection.search, "")
  const db = knex({
    client: "pg",
    connection: connection.href,
    pool: { min: 1, max: 1 },
  })
  t.after(() => db.destroy())
  await db.raw("set search_path = pg_temp")
  for (const [table, columns] of Object.entries({
    product: "title text, thumbnail text",
    image: "product_id text, url text, rank int",
    product_variant: "product_id text, thumbnail text, title text",
    product_category: "name text, thumbnail text",
    product_brand: "name text, logo_url text, banner_url text",
    storefront_page: "title text, draft_version int, config jsonb",
    storefront_section: "page_id text, config jsonb, is_active boolean",
    storefront_publication:
      "page_id text, title text, snapshot jsonb, draft_version int, is_active boolean",
    media_asset: `upload_id text unique, filename text, folder_id text, title text, mime_type text,
      kind text, size int, sha256 text, status text default 'pending', url text, object_key text,
      alt text, description text, tags text[], trashed_at timestamptz, created_at timestamptz,
      updated_at timestamptz default now()`,
  })) {
    await db.raw(
      `create temp table ?? (id text primary key, deleted_at timestamptz, ${columns})`,
      [table]
    )
  }
  const objects = new Map<string, Buffer>()
  const storage = {
    getUploadStream() {
      const fileKey = `media/${objects.size}.png`
      const url = `https://cdn.test/${fileKey}`
      const writeStream = new PassThrough()
      const promise = (async () => {
        const chunks = []
        for await (const chunk of writeStream) chunks.push(chunk)
        objects.set(url, Buffer.concat(chunks))
      })()
      return { fileKey, url, promise, writeStream }
    },
  }
  const container = {
    resolve(key: string) {
      if (key === "mediaLibrary") return { storage }
      assert.equal(key, ContainerRegistrationKeys.PG_CONNECTION)
      return db
    },
  } as MedusaContainer
  await db("product").insert({ id: "prod", title: "A", thumbnail: shared })
  await db("image").insert({
    id: "img",
    product_id: "prod",
    rank: 5,
    url: shared,
  })
  await db("product_variant").insert({
    id: "v",
    product_id: "prod",
    title: "Blue",
    thumbnail: draft,
  })
  await db("product_category").insert([
    { id: "cat", name: "Category", thumbnail: shared },
    { id: "gone", name: "Gone", thumbnail: unrelated, deleted_at: new Date() },
  ])
  await db("product_brand").insert({
    id: "brand",
    name: "Brand",
    logo_url: published,
    banner_url: shared,
  })
  await db("storefront_page").insert({
    id: "page",
    title: "Home",
    draft_version: 6,
    config: {
      logo: shared,
      announcement: { desktop_image: draft, mobile_image: shared },
      navigation: [{ images: [{ image: shared, href: unrelated }] }],
      footer: { badges: [{ image: draft }] },
      other: { image: unrelated },
    },
  })
  await db("storefront_section").insert({
    id: "section",
    page_id: "page",
    is_active: false,
    config: {
      slides: [{ desktop_image: shared, mobile_image: draft, alt: unrelated }],
      banners: [{ desktop_image: draft, mobile_image: shared }],
      items: [{ image: shared }],
      brand_items: [{ image: draft }],
      text: unrelated,
    },
  })
  await db("storefront_publication").insert({
    id: "pub",
    page_id: "page",
    title: "Previous",
    draft_version: 3,
    is_active: false,
    snapshot: {
      config: { empty_image: published },
      sections: [
        {
          id: "old",
          config: {
            slides: [{ desktop_image: shared, mobile_image: published }],
          },
        },
      ],
    },
  })
  return { db, container, objects }
}

test("one batched lookup, exact known fields only, parent policy IDs, independent draft and publication", async (t) => {
  const { db, container } = await fixture(t)
  let queries = 0
  db.on("query", () => queries++)
  const usage = await findMediaUsage(container, [
    shared,
    draft,
    published,
    shared,
    unrelated,
    "/img/shared",
  ])
  assert.equal(queries, 1)
  assert.equal(usage.size, 3)
  assert.deepEqual(
    usage
      .get(shared)
      ?.map((u) => `${u.resource}:${u.id}`)
      .sort(),
    [
      "product:prod",
      "product_brand:brand",
      "product_category:cat",
      "storefront_page:page",
      "storefront_page:page",
    ]
  )
  assert.match(usage.get(draft)!.find((u) => u.id === "page")!.label, /draft/i)
  assert.match(
    usage.get(published)!.find((u) => u.id === "page")!.label,
    /publication/i
  )
  assert.equal(
    usage.get(draft)!.find((u) => u.resource === "product")!.id,
    "prod"
  )
  assert.equal((await findMediaUsage(container, [])).size, 0)
  assert.equal(queries, 1)
})

async function migration(t: TestContext) {
  const { db, container, objects } = await fixture(t)
  const dir = await mkdtemp(join(__dirname, ".media-test-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, "public")
  const manifest = join(dir, "run.json")
  await mkdir(root)
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  )
  for (const [i, url] of [shared, draft, published].entries()) {
    await writeFile(
      join(root, url.slice(5)),
      Buffer.concat([png, Buffer.of(i)])
    )
  }
  const env = { SILO_BUCKET: "fixture", SILO_FILE_URL: "https://cdn.test" }
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key]
    process.env[key] = value
    t.after(() => {
      if (old === undefined) delete process.env[key]
      else process.env[key] = old
    })
  }
  const server: { corrupt: boolean; onRead?: () => Promise<void> } = {
    corrupt: false,
  }
  const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.ok(objects.has(url.href))
    await server.onRead?.()
    const bytes = objects.get(url.href)!
    return new Response(
      server.corrupt ? new Uint8Array(bytes.length) : Uint8Array.from(bytes)
    )
  })
  const args = [`root=/img/=${root}`, `manifest=${manifest}`]
  const confirm = ["confirm-backup", "confirm-destination=fixture", "limit=10"]
  const apply = ["apply", "confirm-probe", ...confirm]
  const rollback = ["rollback", ...confirm]
  const run = (...extra: string[]) =>
    migrateMedia({ container, args: [...args, ...extra] })
  return {
    db,
    objects,
    root,
    manifest,
    container,
    run,
    apply,
    rollback,
    fetch,
    server,
    png,
  }
}

test("trash protects every blog revision without exposing it or rewriting its images", async (t) => {
  const { db, container, run, apply, rollback, manifest } = await migration(t)
  const cover = "/img/cover.png"
  const ogImage = "/img/og.png"
  const twitterImage = "/img/twitter.png"
  const embedded = "https://cdn.test/media/inside.png"
  const urls = [shared, cover, ogImage, twitterImage, embedded, unrelated, embedded + "2"]
  assert.deepEqual(await usedMediaUrls(db, urls), new Set([shared]))
  await db.raw(
    "create temp table blog_revision (id text primary key, post_id text, content jsonb)"
  )
  const revisions = [
    { id: "scalar", post_id: "trashed", content: { cover_url: "/img/scalar.png", body: { content: null } } },
    {
      id: "old",
      post_id: "trashed",
      content: {
        title: "Private title",
        cover_url: cover,
        seo: { og_image: ogImage, twitter_image: twitterImage },
        body: {
          type: "doc",
          content: [
            {
              type: "blockquote",
              content: [
                { type: "image", attrs: { src: embedded, alt: unrelated } },
                { type: "text", text: unrelated, attrs: { src: unrelated } },
              ],
            },
          ],
          metadata: { type: "image", attrs: { src: unrelated } },
        },
      },
    },
    { id: "new", post_id: "trashed", content: { cover_url: shared } },
  ]
  await db("blog_revision").insert(revisions)
  assert.deepEqual(
    await db.transaction((trx) => usedMediaUrls(trx, [...urls, "/img/scalar.png"])),
    new Set([shared, cover, ogImage, twitterImage, embedded, "/img/scalar.png"])
  )
  assert.equal((await findMediaUsage(container, [cover, ogImage, twitterImage, embedded])).size, 0)
  await run()
  assert.doesNotMatch(await readFile(manifest, "utf8"), /blog_revision|Private title/)
  await run(...apply)
  await run(...apply)
  assert.deepEqual(await db("blog_revision").orderBy("id", "desc"), revisions)
  await run(...rollback)
  assert.deepEqual(await db("blog_revision").orderBy("id", "desc"), revisions)
})

test("dry run only reads owned public images, reports duplicates and refuses unsafe destinations", async (t) => {
  const { db, root, run, container, manifest, apply, fetch, png } =
    await migration(t)
  await writeFile(join(root, "logo.svg"), "<svg/>")
  await writeFile(join(root, "private-secret.png"), png)
  await symlink(join(root, "private-secret.png"), join(root, "link.png"))
  const unsafe = [
    "https://unowned.test/i.png",
    "//169.254.169.254/",
    "/img/private-secret.png",
    "/img/link.png",
    "/img/%2e%2e/shared.png",
    "/img/logo.svg",
    "/img/a%2fb.png",
  ]
  for (const url of unsafe)
    await db("image").insert({ id: url, url, product_id: "prod" })
  const report = await run()
  assert.equal(report.mode, "dry-run")
  assert.equal(report.files, 3)
  assert.equal(report.bytes, 3 * (png.length + 1))
  assert.equal(report.duplicates.length, 3)
  assert.deepEqual([...report.invalid, ...report.unowned].sort(), unsafe.sort())
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal((await db("media_asset")).length, 0)
  await assert.rejects(run(), /exist/i)
  await assert.rejects(run("apply"), /confirm/i)
  await assert.rejects(
    run(...apply.filter((x) => x !== "confirm-probe")),
    /confirm/i
  )
  await assert.rejects(
    migrateMedia({
      container,
      args: [`root=/img/=${root}`, `manifest=${root}/bad.json`],
    }),
    /private/i
  )
  await assert.rejects(
    migrateMedia({ container, args: [`manifest=${manifest}`, ...apply] }),
    /root|scope/i
  )
  assert.equal(fetch.mock.callCount(), 0)
})

test("verify content before swap, resume one sample then batch, preserve concurrent edits and versions, reverse only mapped slots", async (t) => {
  const { db, objects, server, run, apply, rollback, manifest, root } =
    await migration(t)
  const before = await db("storefront_section").first()
  const snapshot = await db("storefront_publication").first()
  await run()
  server.corrupt = true
  const failed = await run(...apply)
  assert.equal(failed.errors.length, 1)
  assert.equal((await db("product").first()).thumbnail, shared)
  assert.deepEqual(await db("storefront_section").first(), before)
  assert.deepEqual(await db("storefront_publication").first(), snapshot)
  server.corrupt = false
  await db("product_category")
    .update({ thumbnail: "/edited.png" })
    .where({ id: "cat" })
  const sample = await run(...apply)
  assert.equal(sample.files, 1)
  assert.equal(objects.size, 1)
  const batch = await run(...apply)
  assert.equal(batch.files, 2)
  assert.equal(sample.conflicts.length + batch.conflicts.length, 1)
  assert.equal((await run(...apply)).files, 0)
  assert.equal(objects.size, 3)
  assert.equal((await db("media_asset")).length, 3)
  const product = await db("product").first()
  const image = await db("image").first()
  const page = await db("storefront_page").first()
  const pub = await db("storefront_publication").first()
  const section = await db("storefront_section").first()
  assert.equal(product.thumbnail, image.url)
  assert.equal(image.rank, 5)
  assert.equal(page.config.logo, image.url)
  assert.equal(page.config.navigation[0].images[0].image, image.url)
  assert.equal(page.config.navigation[0].images[0].href, unrelated)
  assert.equal(page.config.other.image, unrelated)
  assert.equal(page.draft_version, 6)
  assert.equal(section.config.items[0].image, image.url)
  assert.equal(
    section.config.brand_items[0].image,
    (await db("product_variant").first()).thumbnail
  )
  assert.equal(section.config.slides[0].alt, unrelated)
  assert.equal(
    pub.snapshot.sections[0].config.slides[0].desktop_image,
    image.url
  )
  assert.equal(
    pub.snapshot.config.empty_image,
    (await db("product_brand").first()).logo_url
  )
  assert.notEqual(
    pub.snapshot.config.empty_image,
    page.config.announcement.desktop_image
  )
  assert.equal(pub.draft_version, 3)
  assert.equal(pub.is_active, false)
  assert.equal(JSON.parse(await readFile(manifest, "utf8")).batches.length, 2)
  await db("image").update({ url: "/new.png" })
  const result = await run(...rollback)
  assert.equal(result.conflicts.length, 1)
  assert.equal((await db("image").first()).url, "/new.png")
  assert.equal((await db("product").first()).thumbnail, shared)
  assert.equal(
    (await db("product_category").where({ id: "cat" }).first()).thumbnail,
    "/edited.png"
  )
  assert.deepEqual(await db("storefront_section").first(), before)
  assert.deepEqual(await db("storefront_publication").first(), snapshot)
  assert.equal((await run(...rollback)).files, 0)
  assert.equal(objects.size, 3)
  assert.ok((await readFile(join(root, "shared.png"))).length)
})

test("a source swapped after inspection never uploads the replacement bytes", async (t) => {
  const { root, run, apply, container, objects } = await migration(t)
  await run()
  const { storage } = container.resolve<MediaLibraryService>("mediaLibrary")
  const stream = storage.getUploadStream.bind(storage)
  const replacement = Buffer.alloc(69, 42)
  t.mock.method(
    storage,
    "getUploadStream",
    async (input: Parameters<typeof stream>[0]) => {
      await writeFile(join(root, "draft.png"), replacement)
      return stream(input)
    }
  )
  assert.equal((await run(...apply)).errors.length, 1)
  for (const data of objects.values()) assert.notDeepEqual(data, replacement)
})

test("aliases share one upload, changed sources block a swap, rollback restores the original spelling", async (t) => {
  const { db, run, apply, rollback, root, server, objects, png } =
    await migration(t)
  const alias = "/img/alias.png"
  const source = join(root, "draft.png")
  const bytes = await readFile(source)
  await writeFile(join(root, "alias.png"), bytes)
  await db("image").insert({ id: "alias", product_id: "prod", url: alias })
  const plan = await run()
  assert.equal(plan.files, 3)
  assert.deepEqual(plan.duplicates[0], [alias, draft])
  server.onRead = () => writeFile(source, png)
  assert.equal((await run(...apply)).errors.length, 1)
  assert.equal((await db("product_variant").first()).thumbnail, draft)
  assert.equal((await db("image").where({ id: "alias" }).first()).url, alias)
  server.onRead = undefined
  await writeFile(source, bytes)
  server.corrupt = true
  assert.equal((await run(...apply)).errors.length, 1)
  server.corrupt = false
  assert.equal((await run(...apply)).files, 1)
  assert.equal(objects.size, 1)
  const variant = await db("product_variant").first()
  assert.equal(
    variant.thumbnail,
    (await db("image").where({ id: "alias" }).first()).url
  )
  await run(...rollback)
  assert.equal((await db("product_variant").first()).thumbnail, draft)
  assert.equal((await db("image").where({ id: "alias" }).first()).url, alias)
})

test("recover aborted and committed PostgreSQL transactions without duplicate uploads", async (t) => {
  const { db, run, apply, rollback, manifest, objects } = await migration(t)
  await run()
  const original = await readFile(manifest)
  // Force a failure at COMMIT, after the pending journal has been fsynced.
  await db.raw("create temp table allowed (url text primary key)")
  await db("allowed").insert({ url: draft })
  await db.raw(
    "alter table product_variant add constraint reject_swap foreign key (thumbnail) references allowed(url) deferrable initially deferred"
  )
  await assert.rejects(run(...apply), /reject_swap/)
  assert.equal((await db("product_variant").first()).thumbnail, draft)
  assert.deepEqual(await readFile(manifest), original)
  assert.ok((await readFile(`${manifest}.pending`)).length)
  await db.raw("alter table product_variant drop constraint reject_swap")
  assert.equal((await run(...apply)).files, 1)
  assert.equal(objects.size, 1)
  // Recreate the state after COMMIT but before pending was promoted.
  await rename(manifest, `${manifest}.pending`)
  await writeFile(manifest, original, { mode: 0o600 })
  assert.equal((await run(...apply)).files, 2)
  assert.equal(objects.size, 3)
  assert.equal((await run(...rollback)).files, 3)
  assert.equal((await db("product_variant").first()).thumbnail, draft)
})

test("an edited draft is never replaced with the old report or the publication", async (t) => {
  const { db, run, apply, rollback, server } = await migration(t)
  await run()
  const section = await db("storefront_section").first()
  section.config.text = "Edited during transfer"
  server.onRead = async () => {
    server.onRead = undefined
    await db("storefront_section").update({ config: section.config })
  }
  const sample = await run(...apply)
  const batch = await run(...apply)
  assert.equal(sample.conflicts.length + batch.conflicts.length, 6)
  assert.deepEqual(await db("storefront_section").first(), section)
  const pub = await db("storefront_publication").first()
  assert.match(pub.snapshot.config.empty_image, /^https:\/\/cdn\.test\/media\//)
  await run(...rollback)
  assert.deepEqual(await db("storefront_section").first(), section)
  assert.equal(
    (await db("storefront_publication").first()).snapshot.config.empty_image,
    published
  )
})
