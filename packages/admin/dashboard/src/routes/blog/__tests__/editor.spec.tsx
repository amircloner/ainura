// @vitest-environment jsdom
import type { HttpTypes } from "@medusajs/types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { Component } from "../editor"

const api = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), preview: vi.fn(), action: vi.fn(),
  createTerm: vi.fn(), confirm: vi.fn(),
}))
const post: HttpTypes.AdminBlogPost = {
  id: "post1", owner_id: "owner", version: 5, updated_at: "2027-01-01T10:00:00Z",
  published_id: "old", published_at: "2026-01-01T10:00:00Z", trashed: false,
  scheduled_id: "next", scheduled_at: "2030-07-06T05:30:00Z",
  draft: {
    id: "draft", created_at: "2027-01-01T10:00:00Z", editor_id: "user",
    title: "عنوان پیشین", slug: "عنوان-پیشین", excerpt: "", author_name: "", seo_title: "", seo_description: "",
    cover_url: "", cover_alt: "", featured: false, comments_open: true,
    category_ids: [], tag_ids: [], product_ids: ["p1", "p2"],
    body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "متن نوشته" }] }] },
  },
}
const terms = [
  { id: "cat", name: "پوشاک", parent_id: null },
  { id: "child", name: "پیراهن", parent_id: "cat" },
]
let access: HttpTypes.AdminBlogAccess
let version: number

vi.mock("../../../lib/client", () => ({ sdk: { admin: { blog: api } } }))
vi.mock("../../../hooks/api/blog", () => ({
  useBlogAccess: () => ({ access }),
  useBlogPost: (id?: string) => ({ post: id && { ...post, version } }),
  useBlogRevisions: () => ({ revisions: [{ ...post.draft, id: "old" }], count: 1 }),
  useAllBlogTerms: (kind: string) => ({ terms: kind === "categories" ? terms : [{ id: "tag1", name: "بهار" }] }),
  useCreateBlogTerm: () => ({ mutateAsync: api.createTerm }),
  useCreateBlogPost: () => ({ mutateAsync: api.create }),
  useUpdateBlogPost: () => ({ mutateAsync: api.update }),
  useBlogAction: () => ({ mutateAsync: api.action }),
}))
vi.mock("../../../hooks/api/modules", () => ({ useIsModuleInstalled: () => ({ isInstalled: false }) }))
vi.mock("../../../components/common/permission-guard", () => ({ PermissionGuard: ({ children }: React.PropsWithChildren) => children }))
vi.mock("../../../hooks/use-resource-permissions", () => ({ useResourcePermissions: () => ({ canRead: false }) }))
vi.mock("../../../hooks/use-combobox-data", () => ({ useComboboxData: () => ({ options: [{ value: "p1", label: "اول" }, { value: "p2", label: "دوم" }] }) }))
vi.mock("../../../components/inputs/combobox", () => ({ Combobox: () => <input aria-label="انتخاب کالا" /> }))
vi.mock("@medusajs/ui", async (original) => ({ ...await original<typeof import("@medusajs/ui")>(), usePrompt: () => api.confirm }))

function open(path = "/blog/post1") {
  const router = createMemoryRouter([
    { path: "/blog/new", element: <Component /> },
    { path: "/blog/:id", element: <><Component /><Link to="/blog">خروج</Link></> },
    { path: "/blog", element: <p>فهرست</p> },
  ], { initialEntries: [path] })
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

beforeEach(() => {
  vi.resetAllMocks()
  version = post.version
  access = { read: true, create: true, update: true, delete: true, publish: true, products: true, any: true, taxonomy: true, comments: true }
  api.create.mockResolvedValue({ post })
  api.update.mockResolvedValue({ post })
  api.action.mockResolvedValue({ post })
  api.preview.mockResolvedValue({ post })
})
afterEach(cleanup)

const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }))

it("creates an owner-free Persian draft with nested categories, existing and new tags", async () => {
  api.createTerm.mockResolvedValue({ term: { id: "tag2", name: "تازه" } })
  const router = open("/blog/new")
  change("عنوان", "پوشاک تازه")
  fireEvent.click(screen.getByLabelText("پوشاک"))
  fireEvent.click(screen.getByLabelText("پیراهن"))
  change("برچسب", "بهار،تازه,")
  await waitFor(() => expect(api.createTerm).toHaveBeenCalledWith({ name: "تازه" }))
  click("ذخیرهٔ پیش‌نویس")
  await waitFor(() => expect(api.create).toHaveBeenCalled())
  expect(api.create.mock.calls[0][0]).toMatchObject({ title: "پوشاک تازه", slug: "پوشاک-تازه", category_ids: ["cat", "child"], tag_ids: ["tag1", "tag2"] })
  expect(api.create.mock.calls[0][0]).not.toHaveProperty("owner_id")
  await waitFor(() => expect(router.state.location.pathname).toBe("/blog/post1"))
  expect(screen.queryByText("تغییرات ذخیره نشده است")).toBeNull()
  expect(await screen.findByDisplayValue("عنوان پیشین")).toBeTruthy()
})

it("retains edits and base version on conflict, blocks leaving, omits restricted fields", async () => {
  access = { ...access, any: false, products: false, taxonomy: false, publish: false }
  api.update.mockRejectedValue({ status: 409, message: "conflict" })
  open()
  expect(screen.queryByText("انتشار فوری")).toBeNull()
  expect(screen.queryByText("انتقال به زباله‌دان")).toBeNull()
  expect(screen.queryByLabelText("مالک نوشته")).toBeNull()
  expect(screen.queryByLabelText("انتخاب کالا")).toBeNull()
  version = 6
  change("عنوان", "نسخهٔ محلی")
  click("ذخیرهٔ پیش‌نویس")
  await screen.findByText(/تعارض/)
  expect(api.update).toHaveBeenCalledWith({ version: 5, title: "نسخهٔ محلی" })
  expect(screen.getByDisplayValue("نسخهٔ محلی")).toBeTruthy()
  fireEvent.click(screen.getByText("خروج"))
  expect(await screen.findByText("تغییرات ذخیره نشده است")).toBeTruthy()
})

it("preserves product order, requires image alt and rejects unsafe media", async () => {
  open()
  click("بالا بردن دوم")
  change("تصویر شاخص", "//invalid/photo.jpg")
  click("ذخیرهٔ پیش‌نویس")
  expect(api.update).not.toHaveBeenCalled()
  change("تصویر شاخص", "/photo.jpg")
  click("ذخیرهٔ پیش‌نویس")
  expect(api.update).not.toHaveBeenCalled()
  change("متن جایگزین تصویر شاخص", "جامه")
  click("ذخیرهٔ پیش‌نویس")
  await waitFor(() => expect(api.update).toHaveBeenCalledWith({ version: 5, cover_url: "/photo.jpg", cover_alt: "جامه", product_ids: ["p2", "p1"] }))
})

it("loads the private preview and confirms replacing a scheduled revision", async () => {
  open()
  click("پیش‌نمایش خصوصی")
  await waitFor(() => expect(api.preview).toHaveBeenCalledWith(post.id))
  api.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  click("انتشار فوری")
  await waitFor(() => expect(api.confirm).toHaveBeenCalled())
  expect(api.action).not.toHaveBeenCalled()
  change("زمان انتشار به وقت تهران", "2035-01-06T09:00")
  click("زمان‌بندی")
  await waitFor(() => expect(api.action).toHaveBeenCalledWith({ action: "schedule", revision_id: "draft", version: 5, replace: true, scheduled_at: "2035-01-06T05:30:00.000Z" }))
})

it("blocks publishing stale draft and confirms discarding edits on revision restore", async () => {
  open()
  change("عنوان", "ویرایش ذخیره‌نشده")
  click("انتشار فوری")
  expect(api.action).not.toHaveBeenCalled()
  api.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  click("بازیابی به‌عنوان پیش‌نویس")
  await waitFor(() => expect(api.confirm).toHaveBeenCalled())
  expect(api.action).not.toHaveBeenCalled()
  click("بازیابی به‌عنوان پیش‌نویس")
  await waitFor(() => expect(api.action).toHaveBeenCalledWith({ action: "restore-revision", version: 5, revision_id: "old" }))
})

it("disables sidebar controls for read-only users and preserves manual slugs verbatim", async () => {
  access = { ...access, update: false }
  open()
  expect((screen.getByLabelText("تصویر شاخص") as HTMLInputElement).disabled).toBe(true)
  expect((screen.getByLabelText("پوشاک") as HTMLInputElement).disabled).toBe(true)
  expect((screen.getByRole("button", { name: "بالا بردن دوم" }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.queryByPlaceholderText("جست‌وجوی برچسب")).toBeNull()
  expect(screen.queryByRole("button", { name: "افزودن" })).toBeNull()
  cleanup()

  access = { ...access, update: true }
  open()
  change("نامک", "../bad")
  click("ذخیرهٔ پیش‌نویس")
  await waitFor(() => expect(api.update).toHaveBeenCalledWith({ version: 5, slug: "../bad" }))
})
