import type { StoreTypes } from "@medusajs/framework/types"
import {
  createWorkflow,
  transform,
  WorkflowData,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import {
  createStorefrontPagesStep,
  createStorefrontSectionsStep,
  deleteStorefrontColorsStep,
  deleteStorefrontPagesStep,
  deleteStorefrontSectionsStep,
  publishStorefrontPageStep,
  reorderStorefrontSectionsStep,
  unpublishStorefrontPageStep,
  updateStorefrontPagesStep,
  updateStorefrontSectionsStep,
  upsertStorefrontColorsStep,
} from "../steps/storefront"

export const createStorefrontPagesWorkflowId = "create-storefront-pages"
export const createStorefrontPagesWorkflow = createWorkflow(
  createStorefrontPagesWorkflowId,
  (input: WorkflowData<{ pages: StoreTypes.CreateStorefrontPageDTO[] }>) => {
    const pages = createStorefrontPagesStep(input.pages)
    return new WorkflowResponse(pages)
  }
)

export const updateStorefrontPagesWorkflowId = "update-storefront-pages"
export const updateStorefrontPagesWorkflow = createWorkflow(
  updateStorefrontPagesWorkflowId,
  (
    input: WorkflowData<{
      pages: ({ id: string } & StoreTypes.UpdateStorefrontPageDTO)[]
    }>
  ) => {
    const pages = updateStorefrontPagesStep(input.pages)
    return new WorkflowResponse(pages)
  }
)

export const deleteStorefrontPagesWorkflowId = "delete-storefront-pages"
export const deleteStorefrontPagesWorkflow = createWorkflow(
  deleteStorefrontPagesWorkflowId,
  (input: WorkflowData<{ ids: string[] }>) => {
    deleteStorefrontPagesStep(input.ids)
    return new WorkflowResponse(void 0)
  }
)

export const createStorefrontSectionsWorkflowId = "create-storefront-sections"
export const createStorefrontSectionsWorkflow = createWorkflow(
  createStorefrontSectionsWorkflowId,
  (
    input: WorkflowData<{ sections: StoreTypes.CreateStorefrontSectionDTO[] }>
  ) => {
    const sections = createStorefrontSectionsStep(input.sections)
    return new WorkflowResponse(sections)
  }
)

export const updateStorefrontSectionsWorkflowId = "update-storefront-sections"
export const updateStorefrontSectionsWorkflow = createWorkflow(
  updateStorefrontSectionsWorkflowId,
  (
    input: WorkflowData<{
      page_id?: string
      sections: ({ id: string } & StoreTypes.UpdateStorefrontSectionDTO)[]
    }>
  ) => {
    const updates = transform(input, ({ sections, page_id }) =>
      sections.map((section) => ({
        ...section,
        page_id: page_id ?? section.page_id,
      }))
    )
    const sections = updateStorefrontSectionsStep(updates)
    return new WorkflowResponse(sections)
  }
)

export const reorderStorefrontSectionsWorkflowId = "reorder-storefront-sections"
export const reorderStorefrontSectionsWorkflow = createWorkflow(
  reorderStorefrontSectionsWorkflowId,
  (input: WorkflowData<{ page_id: string; section_ids: string[] }>) => {
    const sections = reorderStorefrontSectionsStep(input)
    return new WorkflowResponse(sections)
  }
)

export const deleteStorefrontSectionsWorkflowId = "delete-storefront-sections"
export const deleteStorefrontSectionsWorkflow = createWorkflow(
  deleteStorefrontSectionsWorkflowId,
  (input: WorkflowData<{ ids: string[]; page_id?: string }>) => {
    deleteStorefrontSectionsStep(input)
    return new WorkflowResponse(void 0)
  }
)

export const publishStorefrontPageWorkflowId = "publish-storefront-page"
/**
 * Copy a storefront draft and its active sections to the public storefront.
 * Fails if the draft version changed or the slug is already published.
 *
 * @summary Publish a storefront page revision.
 * @example
 * const { result } = await publishStorefrontPageWorkflow(container).run({
 *   input: { id: "sfpage_123", draft_version: 3 },
 * })
 */
export const publishStorefrontPageWorkflow = createWorkflow(
  publishStorefrontPageWorkflowId,
  (input: WorkflowData<{ id: string; draft_version: number }>) => {
    return new WorkflowResponse(publishStorefrontPageStep(input))
  }
)

export const unpublishStorefrontPageWorkflowId = "unpublish-storefront-page"
/**
 * Remove public access to a storefront page without deleting its snapshot.
 *
 * @summary Unpublish a storefront page.
 * @example
 * const { result } = await unpublishStorefrontPageWorkflow(container).run({
 *   input: { id: "sfpage_123" },
 * })
 */
export const unpublishStorefrontPageWorkflow = createWorkflow(
  unpublishStorefrontPageWorkflowId,
  (input: WorkflowData<{ id: string }>) => {
    return new WorkflowResponse(unpublishStorefrontPageStep(input))
  }
)

export const upsertStorefrontColorsWorkflowId = "upsert-storefront-colors"
export const upsertStorefrontColorsWorkflow = createWorkflow(
  upsertStorefrontColorsWorkflowId,
  (
    input: WorkflowData<{
      colors: (StoreTypes.CreateStorefrontColorDTO & { id?: string })[]
    }>
  ) => {
    const colors = upsertStorefrontColorsStep(input.colors)
    return new WorkflowResponse(colors)
  }
)

export const deleteStorefrontColorsWorkflowId = "delete-storefront-colors"
export const deleteStorefrontColorsWorkflow = createWorkflow(
  deleteStorefrontColorsWorkflowId,
  (input: WorkflowData<{ ids: string[] }>) => {
    deleteStorefrontColorsStep(input.ids)
    return new WorkflowResponse(void 0)
  }
)
