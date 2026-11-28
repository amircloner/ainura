import type { IStoreModuleService, StoreTypes } from "@medusajs/framework/types"
import { kebabCase, Modules } from "@medusajs/framework/utils"
import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk"

// Draft and publication writes are single transactions. Replaying prior data
// as workflow compensation could overwrite a newer committed draft.
export const createStorefrontPagesStepId = "create-storefront-pages"
export const createStorefrontPagesStep = createStep(
  createStorefrontPagesStepId,
  async (data: StoreTypes.CreateStorefrontPageDTO[], { container }) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    const normalized = data.map((page) => ({
      ...page,
      slug: (page.slug || kebabCase(page.title)).trim().toLowerCase(),
    }))
    return new StepResponse(await service.createStorefrontPages(normalized))
  }
)

export const updateStorefrontPagesStepId = "update-storefront-pages"
export const updateStorefrontPagesStep = createStep(
  updateStorefrontPagesStepId,
  async (
    data: ({ id: string } & StoreTypes.UpdateStorefrontPageDTO)[],
    { container }
  ) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    const normalized = data.map((page) => ({
      ...page,
      ...(page.slug !== undefined
        ? { slug: page.slug.trim().toLowerCase() }
        : {}),
    }))
    return new StepResponse(await service.updateStorefrontPages(normalized))
  }
)

export const deleteStorefrontPagesStepId = "delete-storefront-pages"
export const deleteStorefrontPagesStep = createStep(
  deleteStorefrontPagesStepId,
  async (ids: string[], { container }) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    await service.softDeleteStorefrontPages(ids)
    return new StepResponse(void 0)
  }
)

export const createStorefrontSectionsStepId = "create-storefront-sections"
export const createStorefrontSectionsStep = createStep(
  createStorefrontSectionsStepId,
  async (data: StoreTypes.CreateStorefrontSectionDTO[], { container }) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    return new StepResponse(await service.createStorefrontSections(data))
  }
)

export const updateStorefrontSectionsStepId = "update-storefront-sections"
export const updateStorefrontSectionsStep = createStep(
  updateStorefrontSectionsStepId,
  async (
    sections: ({ id: string } & StoreTypes.UpdateStorefrontSectionDTO)[],
    { container }
  ) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    return new StepResponse(await service.updateStorefrontSections(sections))
  }
)

export const deleteStorefrontSectionsStepId = "delete-storefront-sections"
export const deleteStorefrontSectionsStep = createStep(
  deleteStorefrontSectionsStepId,
  async (
    input: string[] | { ids: string[]; page_id?: string },
    { container }
  ) => {
    const { ids, page_id } = Array.isArray(input)
      ? { ids: input, page_id: undefined }
      : input
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    await service.softDeleteStorefrontSections(
      ids,
      undefined,
      undefined,
      page_id
    )
    return new StepResponse(void 0)
  }
)

export const reorderStorefrontSectionsStepId = "reorder-storefront-sections"
export const reorderStorefrontSectionsStep = createStep(
  reorderStorefrontSectionsStepId,
  async (
    { page_id, section_ids }: { page_id: string; section_ids: string[] },
    { container }
  ) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    return new StepResponse(
      await service.reorderStorefrontSections(page_id, section_ids)
    )
  }
)

export const publishStorefrontPageStepId = "publish-storefront-page"
export const publishStorefrontPageStep = createStep(
  publishStorefrontPageStepId,
  async (
    { id, draft_version }: { id: string; draft_version: number },
    { container }
  ) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    return new StepResponse(
      await service.publishStorefrontPage(id, draft_version)
    )
  }
)

export const unpublishStorefrontPageStepId = "unpublish-storefront-page"
export const unpublishStorefrontPageStep = createStep(
  unpublishStorefrontPageStepId,
  async ({ id }: { id: string }, { container }) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    return new StepResponse(await service.unpublishStorefrontPage(id))
  }
)

export const upsertStorefrontColorsStepId = "upsert-storefront-colors"
export const upsertStorefrontColorsStep = createStep(
  upsertStorefrontColorsStepId,
  async (
    data: (StoreTypes.CreateStorefrontColorDTO & { id?: string })[],
    { container }
  ) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    const existing = await service.listStorefrontColors({}, { take: 500 })
    const byId = new Map(existing.map((c) => [c.id, c]))
    const byName = new Map(
      existing.map((c) => [c.name.trim().toLowerCase(), c])
    )

    const toCreate: StoreTypes.CreateStorefrontColorDTO[] = []
    const toUpdate: ({ id: string } & StoreTypes.UpdateStorefrontColorDTO)[] =
      []
    const prevUpdated: StoreTypes.StorefrontColorDTO[] = []

    for (const item of data) {
      const name = item.name.trim()
      const match =
        (item.id ? byId.get(item.id) : undefined) ??
        byName.get(name.toLowerCase())
      if (match) {
        prevUpdated.push(match)
        toUpdate.push({
          id: match.id,
          name,
          hex_code: item.hex_code.trim(),
          metadata: item.metadata,
        })
      } else {
        toCreate.push({
          name,
          hex_code: item.hex_code.trim(),
          metadata: item.metadata,
        })
      }
    }

    const created = toCreate.length
      ? await service.createStorefrontColors(toCreate)
      : []
    const updated = toUpdate.length
      ? await service.updateStorefrontColors(toUpdate)
      : []

    return new StepResponse([...created, ...updated], {
      createdIds: created.map((c) => c.id),
      prevUpdated,
    })
  },
  async (compensation, { container }) => {
    if (!compensation) return
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    if (compensation.createdIds.length) {
      await service.deleteStorefrontColors(compensation.createdIds)
    }
    if (compensation.prevUpdated.length) {
      await service.updateStorefrontColors(
        compensation.prevUpdated.map((c) => ({
          id: c.id,
          name: c.name,
          hex_code: c.hex_code,
          metadata: c.metadata,
        }))
      )
    }
  }
)

export const deleteStorefrontColorsStepId = "delete-storefront-colors"
export const deleteStorefrontColorsStep = createStep(
  deleteStorefrontColorsStepId,
  async (ids: string[], { container }) => {
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    await service.softDeleteStorefrontColors(ids)
    return new StepResponse(void 0, ids)
  },
  async (ids, { container }) => {
    if (!ids?.length) return
    const service = container.resolve<IStoreModuleService>(Modules.STORE)
    await service.restoreStorefrontColors(ids)
  }
)
