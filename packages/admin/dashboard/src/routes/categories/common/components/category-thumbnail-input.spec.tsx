// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { CategoryThumbnailInput } from "./category-thumbnail-input"

const moduleState = { isLoading: true, isInstalled: false, isError: false }
const image = {
  id: "media_1",
  url: "https://cdn.example.com/category.gif",
  filename: "category.gif",
  kind: "image",
  mime_type: "image/gif",
  size: 1024,
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr" },
  }),
}))
vi.mock("../../../../hooks/api/modules", () => ({
  useIsModuleInstalled: () => moduleState,
}))
vi.mock("../../../../hooks/use-resource-permissions", () => ({
  useResourcePermissions: () => ({ canRead: true, canCreate: false }),
}))
vi.mock("../../../../hooks/api/media", () => ({
  useMediaList: () => ({ media: [image] }),
}))

afterEach(cleanup)

it("keeps the manual category URL and replaces only the upload control with a picker", async () => {
  const onChange = vi.fn()
  const field = () => (
    <CategoryThumbnailInput value="/old.png" onChange={onChange} />
  )
  const { container, rerender } = render(field())
  expect(container.querySelector('input[type="file"]')).toBeNull()
  moduleState.isLoading = false
  moduleState.isError = true
  rerender(field())
  expect(container.querySelector('input[type="file"]')).toBeNull()
  moduleState.isError = false
  rerender(field())
  expect(container.querySelector('input[type="file"]')).toBeTruthy()
  moduleState.isInstalled = true
  rerender(field())
  expect(container.querySelector('input[type="file"]')).toBeNull()
  fireEvent.click(screen.getByText("mediaLibrary.pick"))
  fireEvent.click(await screen.findByRole("button", { name: image.filename }))
  fireEvent.click(screen.getByText("actions.select"))
  expect(onChange).toHaveBeenLastCalledWith(image.url)
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "/manual.png" },
  })
  expect(onChange).toHaveBeenLastCalledWith("/manual.png")
  fireEvent.click(screen.getByText("categories.fields.thumbnail.remove"))
  expect(onChange).toHaveBeenLastCalledWith("")
})
