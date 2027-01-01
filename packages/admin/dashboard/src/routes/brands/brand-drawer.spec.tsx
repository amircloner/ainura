// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { FormProvider, type UseFormReturn } from "react-hook-form"
import { afterEach, expect, it, vi } from "vitest"
import { BrandCreate, BrandEdit } from "./brand-drawer"

const moduleState = { isInstalled: true, isLoading: false }
const image = {
  id: "media_1",
  url: "https://cdn.example.com/brand.webp",
  filename: "brand.webp",
  kind: "image",
  mime_type: "image/webp",
  size: 1024,
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr" },
  }),
}))
vi.mock("../../hooks/api/brands", () => ({
  useBrand: () => ({ brand: { id: "brand_1", logo_url: "/old.png" } }),
  useCreateBrand: () => ({}),
  useUpdateBrand: () => ({}),
}))
vi.mock("../../hooks/api/modules", () => ({
  useIsModuleInstalled: () => moduleState,
}))
vi.mock("../../hooks/use-resource-permissions", () => ({
  useResourcePermissions: (resource: string) => ({
    canRead: true,
    canCreate: resource === "product_brand",
  }),
}))
vi.mock("../../components/common/switch-box", () => ({ SwitchBox: () => null }))
vi.mock("../../components/modals", () => {
  const content = ({ children }: React.PropsWithChildren) => children
  return {
    RouteDrawer: Object.assign(content, {
      Form: ({
        form,
        children,
      }: React.PropsWithChildren<{ form: UseFormReturn }>) => (
        <FormProvider {...form}>{children}</FormProvider>
      ),
      Header: content,
      Title: content,
      Body: content,
      Footer: content,
      Close: content,
    }),
    useRouteModal: () => ({}),
  }
})
vi.mock("../../hooks/api/media", () => ({
  useMediaList: () => ({ media: [image] }),
}))

afterEach(cleanup)

it.each([
  ["create", BrandCreate],
  ["edit", BrandEdit],
] as const)("binds both image URLs on %s", async (_, Drawer) => {
  moduleState.isInstalled = false
  const { rerender } = render(<Drawer />)
  expect(screen.queryByText("mediaLibrary.pick")).toBeNull()
  moduleState.isInstalled = true
  rerender(<Drawer />)
  const [logo, banner] = screen.getAllByText("mediaLibrary.pick")
  fireEvent.click(logo)
  fireEvent.click(await screen.findByRole("button", { name: image.filename }))
  fireEvent.click(screen.getByText("actions.select"))
  expect(screen.getByLabelText("brands.logoUrl")).toHaveProperty(
    "value",
    image.url
  )
  fireEvent.change(screen.getByLabelText("brands.logoUrl"), {
    target: { value: "/manual.png" },
  })
  fireEvent.click(banner)
  fireEvent.click(await screen.findByRole("button", { name: image.filename }))
  fireEvent.click(screen.getByText("actions.select"))
  expect(screen.getByLabelText("brands.logoUrl")).toHaveProperty(
    "value",
    "/manual.png"
  )
  expect(screen.getByLabelText("brands.bannerUrl")).toHaveProperty(
    "value",
    image.url
  )
})
