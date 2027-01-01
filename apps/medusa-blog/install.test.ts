import { execFileSync } from "node:child_process"
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { MedusaContainer } from "@medusajs/framework/types"
import assert from "node:assert/strict"
import { test } from "node:test"
import setupNavigation from "./setup-navigation"

test("optional navigation only changes the reviewed global draft, once", async () => {
  const first = { title: "Shop", slug: "shop", href: "/shop" }
  const draft = {
    id: "global-draft",
    slug: "global",
    page_type: "global",
    draft_version: 7,
    config: { brand_name: "Unpublished", navigation: [first] },
  }
  let installed = false
  let concurrentEdit = false
  const db = (table: string) => {
    assert.equal(table, "storefront_page")
    const conditions = {}
    return {
      where(filter: Partial<typeof draft>) {
        Object.assign(conditions, filter)
        return this
      },
      whereNull(column: string) {
        assert.equal(column, "deleted_at")
        return this
      },
      async first() {
        assert.deepEqual(conditions, { slug: "global", page_type: "global" })
        return structuredClone(draft)
      },
      update(changes: Partial<typeof draft>) {
        assert.deepEqual(conditions, {
          id: draft.id,
          draft_version: draft.draft_version,
          config: draft.config,
        })
        if (concurrentEdit) return 0
        Object.assign(draft, changes)
        return 1
      },
    }
  }
  const container = {
    resolve: (key: string) => (key === "blog" ? installed : db),
  } as unknown as MedusaContainer
  const run = (...args: string[]) => setupNavigation({ container, args })
  await assert.rejects(run("7"), /blog/i)
  installed = true
  await assert.rejects(run(), /version/i)
  await assert.rejects(run("6"), /version/i)
  concurrentEdit = true
  await assert.rejects(run("7"), /changed/i)
  assert.equal(draft.draft_version, 7)
  concurrentEdit = false
  await run("7")
  await run("8")
  assert.equal(draft.draft_version, 8)
  assert.deepEqual(draft.config, {
    brand_name: "Unpublished",
    navigation: [first, { title: "مجله", slug: "blog", href: "/blog" }],
  })
  draft.config.navigation[1].href = "/custom"
  await assert.rejects(run("8"), /slug/i)
  draft.config.navigation = Array(30).fill(first)
  await assert.rejects(run("8"), /full/i)
  assert.equal(draft.draft_version, 8)
})

test("install.sh defaults to preflight, rejects incompatible media, refuses overwrites, and applies cleanly", async (t) => {
  const host = await mkdtemp(join(tmpdir(), "ainura-blog-host-"))
  t.after(() => rm(host, { recursive: true, force: true }))

  await mkdir(join(host, "src/api"), { recursive: true })
  await writeFile(
    join(host, "package.json"),
    JSON.stringify({
      dependencies: {
        "@medusajs/framework": "workspace:*",
        "@medusajs/medusa": "workspace:*",
      },
    })
  )
  await writeFile(
    join(host, "medusa-config.ts"),
    [
      "import path from 'path'",
      "import { loadEnv, defineConfig } from '@medusajs/framework/utils'",
      "import { mediaLibraryModule } from './src/media-config'",
      "import { otpAuthModule, otpHttp } from './src/phone-otp-config'",
      "import { zarinpalPaymentModule } from './src/zarinpal-config'",
      "",
      "loadEnv(process.env.NODE_ENV || 'development', process.cwd())",
      "module.exports = defineConfig({",
      "  modules: [otpAuthModule(), zarinpalPaymentModule(), mediaLibraryModule()],",
      "  projectConfig: {",
      "})",
      "",
    ].join("\n")
  )
  await writeFile(
    join(host, "src/api/middlewares.ts"),
    [
      "import {",
      "  defineMiddlewares,",
      "} from \"@medusajs/framework/http\"",
      "import { mediaMiddlewares } from \"../media-middlewares\"",
      "import { ContainerRegistrationKeys } from \"@medusajs/framework/utils\"",
      "export default defineMiddlewares({ routes: [",
      "  ...mediaMiddlewares,",
      "  { matcher: \"/store\", middlewares: [rejectLegacyCustomer] },",
      "  { matcher: \"/auth\", middlewares: [rejectLegacyCustomer] },",
      "]})",
      "",
    ].join("\n")
  )

  const script = join(__dirname, "install.sh")
  // Reject incompatible media library before making any change.
  await writeFile(join(host, "src/media-references.ts"), "export const old = true\n")
  assert.throws(() => execFileSync(script, [host], { stdio: "pipe" }), /Incompatible media/i)

  // Compatible media library passes preflight without mutating files.
  await writeFile(
    join(host, "src/media-references.ts"),
    "export async function usedMediaUrls() { return 'blog_revision' }\n"
  )
  const beforeConfig = await readFile(join(host, "medusa-config.ts"), "utf8")
  const dry = execFileSync(script, [host], { encoding: "utf8" })
  assert.match(dry, /No changes/i)
  assert.equal(await readFile(join(host, "medusa-config.ts"), "utf8"), beforeConfig)

  // Refuse to overwrite an existing file.
  await writeFile(join(host, "src/blog-config.ts"), "// existing\n")
  assert.throws(() => execFileSync(script, [host, "--apply"], { stdio: "pipe" }), /Already exists/i)
  await rm(join(host, "src/blog-config.ts"))

  // Explicit --apply installs cleanly and patches host config & middleware.
  execFileSync(script, [host, "--apply"], { encoding: "utf8" })
  const patchedConfig = await readFile(join(host, "medusa-config.ts"), "utf8")
  assert.match(patchedConfig, /blogModule\(\)/)
  const patchedMw = await readFile(join(host, "src/api/middlewares.ts"), "utf8")
  assert.match(patchedMw, /\.\.\.blogMiddlewares/)
  assert.match(await readFile(join(host, "src/blog-config.ts"), "utf8"), /blog/)
})

test("install.sh supports hosts without medusa-media and rejects media config without media-references.ts", async (t) => {
  const host = await mkdtemp(join(tmpdir(), "ainura-blog-nomedia-"))
  t.after(() => rm(host, { recursive: true, force: true }))
  await mkdir(join(host, "src/api"), { recursive: true })
  await writeFile(
    join(host, "package.json"),
    JSON.stringify({
      dependencies: {
        "@medusajs/framework": "workspace:*",
        "@medusajs/medusa": "workspace:*",
      },
    })
  )
  await writeFile(
    join(host, "medusa-config.ts"),
    [
      "import { loadEnv, defineConfig } from '@medusajs/framework/utils'",
      "import { otpAuthModule, otpHttp } from './src/phone-otp-config'",
      "import { zarinpalPaymentModule } from './src/zarinpal-config'",
      "",
      "loadEnv(process.env.NODE_ENV || 'development', process.cwd())",
      "module.exports = defineConfig({",
      "  modules: [otpAuthModule(), zarinpalPaymentModule()],",
      "  projectConfig: {",
      "})",
      "",
    ].join("\n")
  )
  await writeFile(
    join(host, "src/api/middlewares.ts"),
    [
      "import {",
      "  defineMiddlewares,",
      "} from \"@medusajs/framework/http\"",
      "import { ContainerRegistrationKeys } from \"@medusajs/framework/utils\"",
      "export default defineMiddlewares({ routes: [",
      "  { matcher: \"/store\", middlewares: [rejectLegacyCustomer] },",
      "  { matcher: \"/auth\", middlewares: [rejectLegacyCustomer] },",
      "]})",
      "",
    ].join("\n")
  )

  const script = join(__dirname, "install.sh")
  const dry = execFileSync(script, [host], { encoding: "utf8" })
  assert.match(dry, /No changes/i)
  execFileSync(script, [host, "--apply"], { encoding: "utf8" })
  assert.match(await readFile(join(host, "medusa-config.ts"), "utf8"), /blogModule\(\)/)
  assert.match(await readFile(join(host, "src/api/middlewares.ts"), "utf8"), /\.\.\.blogMiddlewares/)

  const broken = await mkdtemp(join(tmpdir(), "ainura-blog-brokenmedia-"))
  t.after(() => rm(broken, { recursive: true, force: true }))
  await mkdir(join(broken, "src/api"), { recursive: true })
  await writeFile(
    join(broken, "package.json"),
    JSON.stringify({ dependencies: { "@medusajs/framework": "*", "@medusajs/medusa": "*" } })
  )
  await writeFile(join(broken, "medusa-config.ts"), "modules: [mediaLibraryModule()]\n")
  assert.throws(() => execFileSync(script, [broken], { stdio: "pipe" }), /media-references\.ts/i)
})
