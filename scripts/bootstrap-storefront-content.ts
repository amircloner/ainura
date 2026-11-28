import type {
  ExecArgs,
  MedusaContainer,
  StoreTypes,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createStorefrontPagesWorkflow,
  publishStorefrontPageWorkflow,
} from "@medusajs/medusa/core-flows"

const BOOTSTRAP = "../apps/storefront/src/lib/storefront-bootstrap.ts"
const LEGACY_CUTOFF = Date.parse("2026-11-28T16:46:02Z")
const BOOTSTRAP_MARKER = "storefront-content-v1"
const TITLES: Record<StoreTypes.StorefrontTemplateKey, string> = {
  catalog: "فهرست کالاها",
  product: "محصول",
  wishlist: "علاقه‌مندی‌ها",
  cart: "سبد خرید",
  shipping: "ارسال",
  payment: "پرداخت",
  confirmation: "تأیید سفارش",
  account: "ورود و ثبت‌نام",
  profile: "حساب کاربری",
}

export async function bootstrapStorefrontContent(container: MedusaContainer) {
  const store = container.resolve(Modules.STORE)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const { STOREFRONT_GLOBAL_BOOTSTRAP, STOREFRONT_TEMPLATE_BOOTSTRAP } =
    (await import(BOOTSTRAP)) as {
      STOREFRONT_GLOBAL_BOOTSTRAP: StoreTypes.StorefrontGlobalConfig
      STOREFRONT_TEMPLATE_BOOTSTRAP: Record<
        StoreTypes.StorefrontTemplateKey,
        StoreTypes.StorefrontTemplateConfig
      >
    }

  const defaults: StoreTypes.CreateStorefrontPageDTO[] = [
    {
      slug: "global",
      page_type: "global",
      title: "محتوای سراسری",
      config: STOREFRONT_GLOBAL_BOOTSTRAP,
    },
    ...Object.entries(TITLES).map(([key, title]) => ({
      slug: `template-${key}`,
      page_type: "template" as const,
      title,
      config:
        STOREFRONT_TEMPLATE_BOOTSTRAP[key as StoreTypes.StorefrontTemplateKey],
    })),
  ]

  for (const input of defaults) {
    const [existing] = await store.listStorefrontPages(
      { slug: input.slug },
      { take: 1 }
    )
    if (!existing) {
      await createStorefrontPagesWorkflow(container).run({
        input: {
          pages: [{ ...input, metadata: { bootstrap: BOOTSTRAP_MARKER } }],
        },
      })
    }
  }

  let published = 0
  for (let skip = 0; ; skip += 100) {
    const pages = await store.listStorefrontPages(
      {},
      { skip, take: 100, order: { id: "ASC" } }
    )
    if (!pages.length) break
    const existing = await store.listStorefrontPublications({
      page_id: pages.map(({ id }) => id),
    })
    const seen = new Set(existing.map(({ page_id }) => page_id))
    for (const page of pages) {
      if (seen.has(page.id) || !page.is_active) continue
      const legacy =
        (page.page_type === "home" || page.page_type === "landing") &&
        page.draft_version === 1 &&
        new Date(page.created_at).getTime() < LEGACY_CUTOFF
      const seededGlobal =
        page.draft_version === 1 &&
        page.metadata?.bootstrap === BOOTSTRAP_MARKER
      if (!legacy && !seededGlobal) continue
      await publishStorefrontPageWorkflow(container).run({
        input: { id: page.id, draft_version: page.draft_version },
      })
      published++
    }
  }
  logger.info(
    `Storefront bootstrap: ${published} initial publications; existing drafts and publications preserved.`
  )
}

export default async function ({ container }: ExecArgs) {
  await bootstrapStorefrontContent(container)
}
