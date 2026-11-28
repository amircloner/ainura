import type { IStoreModuleService } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { moduleIntegrationTestRunner } from "@medusajs/test-utils"

moduleIntegrationTestRunner<IStoreModuleService>({
  moduleName: Modules.STORE,
  testSuite: ({ service }) => {
    it("publishes a whitelisted revision, preserves it on conflict, and retains the tombstone", async () => {
      const page = await service.createStorefrontPages({
        slug: "editorial",
        title: "First",
        page_type: "content",
        config: { seo_title: "First" },
        metadata: { secret: true },
      })
      expect(page.draft_version).toBe(1)
      const section = await service.createStorefrontSections({
        page_id: page.id,
        type: "rich_text",
        config: { text: "Public content", source: { mode: "manual" } },
        metadata: { secret: true },
      })
      await service.createStorefrontSections({
        page_id: page.id,
        type: "rich_text",
        is_active: false,
        config: { text: "Hidden" },
      })
      await expect(
        service.publishStorefrontPage(page.id, 2)
      ).rejects.toMatchObject({ type: "conflict" })

      const published = await service.publishStorefrontPage(page.id, 3)
      expect(published.snapshot.config).toEqual({ seo_title: "First" })
      expect(published.snapshot.sections).toEqual([
        {
          id: section.id,
          type: "rich_text",
          title: null,
          href: null,
          rank: 0,
          config: { text: "Public content" },
        },
      ])
      await expect(
        service.softDeleteStorefrontPages([page.id])
      ).rejects.toMatchObject({ type: "conflict" })

      await service.updateStorefrontPages({
        id: page.id,
        slug: "new-address",
        config: {},
      })
      const next = await service.createStorefrontPages({
        slug: "editorial",
        title: "Other",
      })
      await expect(
        service.publishStorefrontPage(next.id, 1)
      ).rejects.toMatchObject({ type: "conflict" })
      expect(
        await service.listStorefrontPublications({
          slug: page.slug,
          is_active: true,
        })
      ).toEqual([published])
      const republished = await service.publishStorefrontPage(page.id, 4)
      expect(republished).toMatchObject({
        id: published.id,
        slug: "new-address",
        snapshot: { config: {} },
      })
      expect((await service.retrieveStorefrontPage(page.id)).config).toEqual({})
      expect(await service.unpublishStorefrontPage(page.id)).toMatchObject({
        id: published.id,
        is_active: false,
      })
      await service.softDeleteStorefrontPages([page.id])
      expect(
        await service.listStorefrontPublications({ page_id: page.id })
      ).toEqual([
        expect.objectContaining({ id: published.id, is_active: false }),
      ])
      await service.restoreStorefrontPages([page.id])
      expect(
        (await service.retrieveStorefrontPage(page.id)).draft_version
      ).toBe(5)
    })

    it("serializes section writes and publishes with version checks", async () => {
      const page = await service.createStorefrontPages({
        slug: "race",
        title: "Race",
      })
      const [first, second] = await Promise.all([
        service.createStorefrontSections({
          page_id: page.id,
          type: "rich_text",
        }),
        service.createStorefrontSections({
          page_id: page.id,
          type: "rich_text",
        }),
      ])
      expect(
        (await service.retrieveStorefrontPage(page.id)).draft_version
      ).toBe(3)

      const otherPage = await service.createStorefrontPages({
        slug: "other",
        title: "Other",
      })
      const other = await service.createStorefrontSections({
        page_id: otherPage.id,
        type: "rich_text",
      })
      await expect(
        service.updateStorefrontSections({
          id: other.id,
          page_id: page.id,
          title: "Wrong",
        })
      ).rejects.toMatchObject({ type: "not_found" })
      await expect(
        service.softDeleteStorefrontSections(
          [other.id],
          undefined,
          undefined,
          page.id
        )
      ).rejects.toMatchObject({ type: "not_found" })
      for (const ids of [
        [first.id],
        [first.id, first.id],
        [first.id, other.id],
      ]) {
        await expect(
          service.reorderStorefrontSections(page.id, ids)
        ).rejects.toMatchObject({ type: "invalid_data" })
      }
      expect(
        (await service.retrieveStorefrontPage(page.id)).draft_version
      ).toBe(3)

      const [reordered, published] = await Promise.allSettled([
        service.reorderStorefrontSections(page.id, [second.id, first.id]),
        service.publishStorefrontPage(page.id, 3),
      ])
      expect(reordered).toMatchObject({
        status: "fulfilled",
        value: [
          { id: second.id, rank: 0 },
          { id: first.id, rank: 1 },
        ],
      })
      if (published.status === "fulfilled") {
        expect(published.value).toMatchObject({
          draft_version: 3,
          snapshot: { sections: [{ rank: 0 }, { rank: 0 }] },
        })
      } else {
        expect(published.reason).toMatchObject({ type: "conflict" })
      }
      expect(
        (await service.retrieveStorefrontPage(page.id)).draft_version
      ).toBe(4)
      expect(
        (await service.publishStorefrontPage(page.id, 4)).snapshot.sections.map(
          ({ id }) => id
        )
      ).toEqual([second.id, first.id])
      await service.updateStorefrontSections({
        id: first.id,
        page_id: page.id,
        config: { text: "Edited" },
      })
      await service.softDeleteStorefrontSections(
        [first.id],
        undefined,
        undefined,
        page.id
      )
      await service.restoreStorefrontSections([first.id])
      expect(
        (await service.retrieveStorefrontPage(page.id)).draft_version
      ).toBe(7)
    })

    it("rejects unsafe content and protects reserved pages", async () => {
      const home = await service.createStorefrontPages({
        slug: "home",
        title: "Home",
        page_type: "home",
      })
      await expect(
        service.publishStorefrontPage(home.id, 1)
      ).rejects.toMatchObject({ type: "invalid_data" })
      await expect(
        service.softDeleteStorefrontPages([home.id])
      ).rejects.toMatchObject({ type: "invalid_data" })
      await expect(
        service.updateStorefrontPages({ id: home.id, slug: "moved" })
      ).rejects.toMatchObject({ type: "invalid_data" })
      await expect(
        service.createStorefrontSections({
          page_id: home.id,
          type: "rich_text",
          config: { text: "<script>bad</script>" },
        })
      ).rejects.toMatchObject({ type: "invalid_data" })
      await expect(
        service.createStorefrontSections({
          page_id: home.id,
          type: "image",
          config: {
            banners: [
              {
                desktop_image: "/image.jpg",
                href: "javascript:bad()",
                alt: "Image",
              },
            ],
          },
        })
      ).rejects.toMatchObject({ type: "invalid_data" })
      await expect(
        service.createStorefrontSections({
          page_id: home.id,
          type: "image",
          config: { banners: [{ desktop_image: "/image.jpg", href: "" }] },
        })
      ).rejects.toMatchObject({ type: "invalid_data" })
      expect(
        (await service.retrieveStorefrontPage(home.id)).draft_version
      ).toBe(1)
    })
  },
})
