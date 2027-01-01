// @vitest-environment jsdom
import type { HttpTypes } from "@medusajs/types"
import { TooltipProvider } from "@medusajs/ui"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { FormProvider, type UseFormReturn } from "react-hook-form"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ProductCreateForm } from "./product-create/components/product-create-form"
import type { ProductCreateSchemaType } from "./product-create/types"
import { EditProductMediaForm } from "./product-media/components/edit-product-media-form"

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
)

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  module: { isInstalled: true, isLoading: false },
}))

vi.mock("../../hooks/api/modules", () => ({
  useIsModuleInstalled: (key: string) => key === "mediaLibrary" && mocks.module,
}))
vi.mock("../../lib/client", () => ({
  sdk: { admin: { upload: { create: mocks.upload } } },
}))
vi.mock("../../hooks/api/products", () => ({
  useCreateProduct: () => ({ mutateAsync: mocks.create }),
  useUpdateProduct: () => ({ mutateAsync: mocks.update }),
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr" },
  }),
}))
vi.mock("../../providers/extension-provider", () => ({
  useExtension: () => ({ getFormConfigs: () => [] }),
}))
vi.mock("../../components/modals", () => {
  const content = ({ children }: PropsWithChildren) => children
  return {
    RouteFocusModal: {
      Form: ({
        form,
        children,
      }: PropsWithChildren<{ form: UseFormReturn }>) => (
        <TooltipProvider>
          <FormProvider {...form}>{children}</FormProvider>
        </TooltipProvider>
      ),
      Header: content,
      Body: content,
      Footer: content,
      Close: content,
    },
    useRouteModal: () => ({}),
  }
})
vi.mock("../../components/common/permission-guard", () => ({
  PermissionGuard: ({
    permission,
    children,
  }: PropsWithChildren<{ permission: string }>) =>
    permission === "file:read" || !mocks.module.isInstalled ? children : null,
}))
vi.mock("../../components/common/action-menu", () => ({
  ActionMenu: ({
    groups,
  }: {
    groups: { actions: { onClick: () => void }[] }[]
  }) => (
    <button type="button" onClick={groups[0].actions[0].onClick}>
      Thumbnail
    </button>
  ),
}))
vi.mock("./product-create/components/product-create-details-form", async () => {
  const { ProductCreateMediaSection } =
    await import("./product-create/components/product-create-details-form/components/product-create-details-media-section")
  return {
    ProductCreateDetailsForm: ({
      form,
    }: {
      form: UseFormReturn<ProductCreateSchemaType>
    }) => (
      <>
        <input aria-label="Title" {...form.register("title")} />
        <ProductCreateMediaSection form={form} />
      </>
    ),
  }
})
vi.mock("./product-create/components/product-create-organize-form", () => ({
  ProductCreateOrganizeForm: () => null,
}))
vi.mock("./product-create/components/product-create-variants-form", () => ({
  ProductCreateVariantsForm: () => null,
}))
vi.mock(
  "./product-create/components/product-create-inventory-kit-form",
  () => ({
    ProductCreateInventoryKitForm: () => null,
  })
)

const images = ["a", "b"].map((name) => ({
  id: `media_${name}`,
  url: `https://cdn.example.com/${name}.avif`,
  filename: `${name}.avif`,
  size: 1024,
  kind: "image",
  mime_type: "image/avif",
}))

vi.mock("../../hooks/use-resource-permissions", () => ({
  useResourcePermissions: () => ({ canRead: true, canCreate: false }),
}))
vi.mock("../../hooks/api/media", () => ({
  useMediaList: () => ({ media: images }),
}))

async function pickImages() {
  fireEvent.click(screen.getByText("mediaLibrary.pick"))
  for (const image of images) {
    fireEvent.click(await screen.findByRole("button", { name: image.filename }))
  }
  expect(screen.queryByText("mediaLibrary.upload")).toBeNull()
  fireEvent.click(screen.getByText("actions.select"))
}

const product = {
  id: "prod_1",
  images: [{ id: "img_1", url: "https://cdn.example.com/existing.png" }],
  thumbnail: "https://cdn.example.com/existing.png",
} as HttpTypes.AdminProduct

describe("Product media library", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    mocks.module = { isInstalled: true, isLoading: false }
  })

  it("creates a product with ordered images and a chosen thumbnail without uploading again", async () => {
    render(
      <ProductCreateForm
        regions={[]}
        pricePreferences={[]}
        store={{} as HttpTypes.AdminStore}
      />
    )
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Test" },
    })
    expect(
      fireEvent.keyDown(screen.getByText("mediaLibrary.pick"), { key: "Enter" })
    ).toBe(true)
    await pickImages()
    await pickImages()
    expect(screen.getByText("b.avif")).toBeTruthy()
    fireEvent.click(screen.getAllByText("Thumbnail")[1])
    fireEvent.click(screen.getByText("actions.saveAsDraft"))

    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce())
    expect(mocks.create.mock.calls[0][0]).toMatchObject({
      thumbnail: images[1].url,
      images: images.map(({ url }) => ({ url })),
    })
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it("edits individual selections, preserving existing product image IDs only", async () => {
    render(<EditProductMediaForm product={product} />, {
      wrapper: MemoryRouter,
    })
    await pickImages()
    fireEvent.click(screen.getAllByRole("checkbox")[2])
    fireEvent.click(await screen.findByText("products.media.makeThumbnail"))
    fireEvent.click(screen.getByText("actions.save"))

    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce())
    expect(mocks.update.mock.calls[0][0]).toEqual({
      images: [...product.images!, ...images.map(({ url }) => ({ url }))],
      thumbnail: images[1].url,
    })
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it("removes a library choice without deleting the file or changing the existing thumbnail", async () => {
    render(<EditProductMediaForm product={product} />, {
      wrapper: MemoryRouter,
    })
    await pickImages()
    fireEvent.click(screen.getAllByRole("checkbox")[1])
    fireEvent.click(await screen.findByText("actions.delete"))
    fireEvent.click(screen.getByText("actions.save"))

    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce())
    expect(mocks.update.mock.calls[0][0]).toEqual({
      images: [...product.images!, { url: images[1].url }],
      thumbnail: product.thumbnail,
    })
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it("only offers legacy uploads after confirming the module is absent", () => {
    mocks.module = { isInstalled: false, isLoading: true }
    const form = <EditProductMediaForm product={product} />
    const { container, rerender } = render(form, { wrapper: MemoryRouter })
    expect(container.querySelector('input[type="file"]')).toBeNull()
    mocks.module.isLoading = false
    rerender(<EditProductMediaForm product={product} />)
    expect(container.querySelector('input[type="file"]')).toBeTruthy()
  })
})
