import type { ExecArgs, StoreTypes } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

export default async function setupNavigation({ container, args = [] }: ExecArgs) {
  if (!container.resolve("blog", { allowUnregistered: true })) {
    throw new Error("Blog module not installed")
  }
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) {
    throw new Error("Supply the reviewed global draft version")
  }
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const page = await db("storefront_page")
    .where({ slug: "global", page_type: "global" })
    .whereNull("deleted_at")
    .first("id", "draft_version", "config")
  if (!page || page.draft_version !== Number(args[0])) {
    throw new Error("Global draft missing or version changed; review again")
  }
  const config: StoreTypes.StorefrontGlobalConfig = page.config
  const { navigation = [] } = config
  if (navigation.some(({ href }) => /^\/blog\/?(?:[?#]|$)/.test(href))) return
  if (navigation.some(({ slug }) => slug === "blog")) {
    throw new Error("Navigation slug blog already in use")
  }
  if (navigation.length >= 30) throw new Error("Global navigation is full")

  // Media migration can change config without incrementing draft_version.
  const changed = await db("storefront_page")
    .where({ id: page.id, draft_version: page.draft_version, config })
    .whereNull("deleted_at")
    .update({
      config: {
        ...config,
        navigation: [...navigation, { title: "مجله", slug: "blog", href: "/blog" }],
      },
      draft_version: page.draft_version + 1,
      updated_at: new Date(),
    })
  if (!changed) throw new Error("Global draft changed; review again")
}
