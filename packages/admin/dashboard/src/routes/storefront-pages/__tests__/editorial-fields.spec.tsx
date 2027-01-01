// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { MediaField } from "../editorial-fields"
import { PageConfigEditor } from "../page-config-editor"

const moduleState = { isInstalled: true, isLoading: false }
const image = {
  id: "media_hero",
  kind: "image",
  filename: "hero.png",
  mime_type: "image/png",
  size: 1024,
  url: "https://cdn.example.com/hero.png",
  alt: "Hero",
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "rtl" },
  }),
}))
vi.mock("../../../hooks/api/modules", () => ({
  useIsModuleInstalled: () => moduleState,
}))
vi.mock("../../../components/common/permission-guard", () => ({
  PermissionGuard: ({ children }: React.PropsWithChildren) => children,
}))
vi.mock("../../../hooks/use-resource-permissions", () => ({
  useResourcePermissions: () => ({ canRead: true, canCreate: false }),
}))
vi.mock("../../../hooks/api/media", () => ({
  useMediaList: () => ({
    media: [
      image,
      {
        ...image,
        id: "media_gif",
        filename: "logo.gif",
        mime_type: "image/gif",
      },
    ],
  }),
}))

const wrapper = ({ children }: React.PropsWithChildren) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
)

afterEach(() => {
  cleanup()
  moduleState.isInstalled = true
  moduleState.isLoading = false
})

it.each([
  ["desktop_image", 1, "  ", "Hero"],
  ["mobile_image", 2, "Written by editor", "Written by editor"],
] as const)(
  "sets %s without replacing written alt text",
  async (key, index, alt, expected) => {
    const onChange = vi.fn()
    const { container } = render(
      <PageConfigEditor
        type="global"
        value={{ announcement: { enabled: true, alt } }}
        onChange={onChange}
      />,
      { wrapper }
    )
    expect(container.querySelector('input[type="file"]')).toBeNull()
    fireEvent.click(screen.getAllByText("mediaLibrary.pick")[index])
    fireEvent.click(await screen.findByRole("button", { name: image.filename }))
    expect(screen.queryByText("logo.gif")).toBeNull()
    fireEvent.click(screen.getByText("actions.select"))
    expect(onChange).toHaveBeenCalledWith({
      announcement: { enabled: true, [key]: image.url, alt: expected },
    })
  }
)

it("keeps manual URLs usable while checking the module, then restores legacy upload if absent", () => {
  moduleState.isInstalled = false
  moduleState.isLoading = true
  const onChange = vi.fn()
  const { container, rerender } = render(
    <MediaField label="Banner" onChange={onChange} />,
    { wrapper }
  )
  expect(container.querySelector('input[type="file"]')).toBeNull()
  fireEvent.change(screen.getByLabelText("Banner"), {
    target: { value: "/manual.png" },
  })
  expect(onChange).toHaveBeenCalledWith("/manual.png")
  moduleState.isLoading = false
  rerender(<MediaField label="Banner" onChange={onChange} />)
  expect(container.querySelector('input[type="file"]')).toBeTruthy()
})
