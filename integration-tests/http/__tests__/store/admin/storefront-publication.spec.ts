import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import {
  adminHeaders,
  createAdminUser,
} from "../../../../helpers/create-admin-user"

jest.setTimeout(90_000)
process.env.ENABLE_RBAC_MODULE = "true"

medusaIntegrationTestRunner({
  testSuite: ({ api, dbConnection, dbUtils, getContainer }) => {
    let storeHeaders: { headers: Record<string, string> }
    let channelId: string
    const editor = { headers: { ...adminHeaders.headers } }
    const publicPages = "/store/storefront-pages"
    const adminPages = "/admin/storefront-pages"

    beforeAll(async () => {
      const container = getContainer()
      await createAdminUser(dbConnection, adminHeaders, container)
      const rbac = container.resolve(Modules.RBAC)
      const role = await rbac.createRbacRoles({ name: "Storefront editor" })
      for (const key of ["storefront_page:read", "storefront_page:update"]) {
        const [policy] = await rbac.listRbacPolicies({ key })
        await rbac.createRbacRolePolicies({
          role_id: role.id,
          policy_id: policy.id,
        })
      }
      await createAdminUser(dbConnection, editor, container, {
        email: "editor@example.com",
        roles: [role.id],
      })
      const [key] = await container.resolve(Modules.API_KEY).createApiKeys([
        {
          title: "Storefront publication test",
          type: "publishable",
          created_by: "test",
        },
      ])
      const [channel] = await container
        .resolve(Modules.SALES_CHANNEL)
        .listSalesChannels({}, { take: 1 })
      channelId = channel.id
      await container.resolve(ContainerRegistrationKeys.LINK).create({
        [Modules.API_KEY]: { publishable_key_id: key.id },
        [Modules.SALES_CHANNEL]: { sales_channel_id: channel.id },
      })
      storeHeaders = { headers: { "x-publishable-api-key": key.token } }
      await dbUtils.snapshot()
    })

    async function createPage(
      slug: string,
      page_type = "content",
      config = {}
    ) {
      return (
        await api.post(
          adminPages,
          {
            slug,
            title: "Public title",
            page_type,
            config,
            metadata: { private_marker: "draft only" },
          },
          adminHeaders
        )
      ).data.storefront_page
    }

    it("serves only published snapshots, permits private preview, and retains the snapshot after a stale publish", async () => {
      const page = await createPage("policy-text", "content", {
        seo_title: "Public SEO",
      })
      const url = `${adminPages}/${page.id}`
      await expect(
        api.get(`${publicPages}/policy-text`, storeHeaders)
      ).rejects.toMatchObject({ response: { status: 404 } })
      const preview = await api.get(`${url}/preview`, editor)
      expect(preview.headers["cache-control"]).toContain("no-store")
      expect(preview.data.storefront_page.published_version).toBeNull()
      await expect(
        api.get(`${url}/preview`, storeHeaders)
      ).rejects.toMatchObject({ response: { status: 401 } })
      await expect(
        api.post(
          `${url}/publish`,
          { draft_version: page.draft_version },
          editor
        )
      ).rejects.toMatchObject({ response: { status: 403 } })
      await api.post(
        `${url}/sections`,
        { type: "rich_text", config: { text: "Published text" } },
        adminHeaders
      )
      const draft = (await api.get(url, adminHeaders)).data.storefront_page
      await api.post(
        `${url}/publish`,
        { draft_version: draft.draft_version },
        adminHeaders
      )
      const published = (
        await api.get(
          `${publicPages}/policy-text?fields=+metadata,+draft_version,+sections.metadata`,
          storeHeaders
        )
      ).data.storefront_page
      expect(published).toMatchObject({
        title: "Public title",
        config: { seo_title: "Public SEO" },
        sections: [{ config: { text: "Published text" } }],
      })
      expect(published).not.toHaveProperty("metadata")
      expect(published).not.toHaveProperty("draft_version")
      expect(published.sections[0]).not.toHaveProperty("metadata")

      const updated = (
        await api.post(
          url,
          { slug: "new-policy-text", title: "Changed title" },
          editor
        )
      ).data.storefront_page
      await expect(
        api.post(
          `${url}/publish`,
          { draft_version: draft.draft_version },
          adminHeaders
        )
      ).rejects.toMatchObject({ response: { status: 409 } })
      expect(
        (await api.get(`${publicPages}/policy-text`, storeHeaders)).data
          .storefront_page.title
      ).toBe("Public title")
      await api.post(
        `${url}/publish`,
        { draft_version: updated.draft_version },
        adminHeaders
      )
      await expect(
        api.get(`${publicPages}/policy-text`, storeHeaders)
      ).rejects.toMatchObject({ response: { status: 404 } })
      await api.post(`${url}/unpublish`, {}, adminHeaders)
      await expect(
        api.get(`${publicPages}/new-policy-text`, storeHeaders)
      ).rejects.toMatchObject({ response: { status: 404 } })
      expect(
        (await api.get(url, adminHeaders)).data.storefront_page.title
      ).toBe("Changed title")
    })

    it("rejects unsafe links and cross-page mutations and publishes global documents separately", async () => {
      const page = await createPage("global", "global", {
        brand_name: "Published brand",
      })
      const other = await createPage("policy-draft")
      const url = `${adminPages}/${other.id}`
      await expect(
        api.post(
          `${url}/sections`,
          {
            type: "rich_text",
            href: "javascript:alert(1)",
            config: { text: "Unsafe" },
          },
          adminHeaders
        )
      ).rejects.toMatchObject({ response: { status: 400 } })
      const {
        data: { storefront_section: section },
      } = await api.post(
        `${url}/sections`,
        { type: "rich_text", config: { text: "Safe" } },
        adminHeaders
      )
      const third = await createPage("unrelated-draft")
      await expect(
        api.delete(
          `${adminPages}/${third.id}/sections/${section.id}`,
          adminHeaders
        )
      ).rejects.toMatchObject({ response: { status: 404 } })
      await expect(
        api.post(
          `${url}/sections/reorder`,
          { section_ids: [section.id, section.id] },
          adminHeaders
        )
      ).rejects.toMatchObject({ response: { status: 400 } })

      await api.post(
        `${adminPages}/${page.id}/publish`,
        { draft_version: page.draft_version },
        adminHeaders
      )
      const { data } = await api.get(
        "/store/storefront-content?fields=+draft_version,+snapshot",
        storeHeaders
      )
      expect(data).toEqual({
        global: { brand_name: "Published brand" },
        templates: {},
      })
      expect(
        (await api.get(publicPages, storeHeaders)).data.storefront_pages
      ).toHaveLength(0)
    })

    it("keeps editorial blocks readable without pricing and resolves only priced, published products in the key's channel", async () => {
      const container = getContainer()
      const [region] = await container
        .resolve(Modules.REGION)
        .createRegions([
          { name: "Test", currency_code: "usd", countries: ["us"] },
        ])
      const other = await container
        .resolve(Modules.SALES_CHANNEL)
        .createSalesChannels({ name: "Other storefront" })
      const profile = await container
        .resolve(Modules.FULFILLMENT)
        .createShippingProfiles({ name: "Test", type: "default" })
      const {
        data: { brand },
      } = await api.post(
        "/admin/brands",
        { name: "Carousel brand", metadata: { internal: true } },
        adminHeaders
      )
      const postProduct = async (
        title: string,
        channel: string,
        status = "published",
        priced = true
      ) =>
        (
          await api.post(
            "/admin/products",
            {
              title,
              status,
              brand_id: brand.id,
              sales_channels: [{ id: channel }],
              shipping_profile_id: profile.id,
              options: [{ title: "Size", values: ["M"] }],
              variants: [
                {
                  title: "Medium",
                  options: { Size: "M" },
                  manage_inventory: false,
                  prices: priced ? [{ currency_code: "usd", amount: 25 }] : [],
                },
              ],
            },
            adminHeaders
          )
        ).data.product.id
      const visible = await postProduct("Visible", channelId)
      const hidden = await postProduct("Other channel", other.id)
      const draft = await postProduct("Draft product", channelId, "draft")
      const unpriced = await postProduct(
        "Unpriced",
        channelId,
        "published",
        false
      )
      const page = await createPage("catalog-editorial")
      const url = `${adminPages}/${page.id}`
      await api.post(
        `${url}/sections`,
        { type: "rich_text", config: { text: "Always readable" } },
        adminHeaders
      )
      await api.post(
        `${url}/sections`,
        {
          type: "simple_carousel",
          config: {
            source: {
              mode: "manual",
              product_ids: [hidden, draft, unpriced, visible],
            },
          },
        },
        adminHeaders
      )
      const current = (await api.get(url, adminHeaders)).data.storefront_page
      await api.post(
        `${url}/publish`,
        { draft_version: current.draft_version },
        adminHeaders
      )
      const path = `${publicPages}/catalog-editorial`
      const blocks = (await api.get(path, storeHeaders)).data.storefront_page
        .sections
      expect(blocks).toContainEqual(
        expect.objectContaining({ config: { text: "Always readable" } })
      )
      const priced = (
        await api.get(`${path}?region_id=${region.id}`, storeHeaders)
      ).data.storefront_page.sections
      const { products } = priced.find(({ type }) => type === "simple_carousel")
      expect(products.map(({ id }) => id)).toEqual([visible])
      expect(products[0].brand).toMatchObject({
        id: brand.id,
        name: brand.name,
      })
      expect(products[0].brand).not.toHaveProperty("metadata")
    })
  },
})
