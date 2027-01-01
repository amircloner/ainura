// @vitest-environment jsdom
import type { PropsWithChildren, ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Component as Comments } from "../comments"
import { TermsPage } from "../terms"

const api = vi.hoisted(() => ({
  listTerms: vi.fn(),
  createTerm: vi.fn(),
  updateTerm: vi.fn(),
  deleteTerm: vi.fn(),
  listComments: vi.fn(),
  moderate: vi.fn(),
  confirm: vi.fn(),
}))

let access = {
  read: true,
  create: true,
  update: true,
  delete: true,
  any: true,
  publish: true,
  taxonomy: true,
  comments: true,
  products: true,
}

vi.mock("../../../lib/client", () => ({ sdk: { admin: { blog: api } } }))
vi.mock("../../../hooks/api/blog", () => ({
  useBlogAccess: () => ({ access }),
  useBlogTerms: () => ({
    terms: [
      {
        id: "cat_default",
        name: "دسته‌بندی‌نشده",
        slug: "دسته‌بندی‌نشده",
        description: "",
        parent_id: null,
        is_default: true,
        count: 2,
      },
      {
        id: "cat_child",
        name: "پوشاک",
        slug: "پوشاک",
        description: "",
        parent_id: null,
        is_default: false,
        count: 1,
      },
    ],
    count: 2,
    error: null,
    refetch: vi.fn(),
  }),
  useAllBlogTerms: () => ({
    terms: [
      {
        id: "cat_default",
        name: "دسته‌بندی‌نشده",
        slug: "دسته‌بندی‌نشده",
        description: "",
        parent_id: null,
        is_default: true,
        count: 2,
      },
      {
        id: "cat_child",
        name: "پوشاک",
        slug: "پوشاک",
        description: "",
        parent_id: null,
        is_default: false,
        count: 1,
      },
    ],
  }),
  useCreateBlogTerm: () => ({ mutate: api.createTerm, isPending: false }),
  useUpdateBlogTerm: () => ({ mutate: api.updateTerm, isPending: false }),
  useDeleteBlogTerm: () => ({ mutate: api.deleteTerm, isPending: false }),
  useBlogComments: () => ({
    comments: [
      {
        id: "c_pending",
        post_id: "post_1",
        author_name: "سارا",
        body: "عالی بود",
        status: "pending",
        created_at: "2027-01-01T09:00:00Z",
        replies: [],
      },
      {
        id: "c_approved",
        post_id: "post_1",
        author_name: "مینا",
        body: "خیلی مفید",
        status: "approved",
        created_at: "2027-01-01T10:00:00Z",
        replies: [],
      },
    ],
    count: 2,
    error: null,
    refetch: vi.fn(),
  }),
  useModerateBlogComment: () => ({ mutate: api.moderate, isPending: false }),
}))
vi.mock("../../../components/common/permission-guard", () => ({
  PermissionGuard: ({ children }: PropsWithChildren) => children,
}))
vi.mock("@medusajs/ui", async (original) => ({
  ...(await original<typeof import("@medusajs/ui")>()),
  usePrompt: () => api.confirm,
}))

function mount(node: ReactNode, path = "/blog/categories") {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  access = {
    read: true,
    create: true,
    update: true,
    delete: true,
    any: true,
    publish: true,
    taxonomy: true,
    comments: true,
    products: true,
  }
  api.confirm.mockResolvedValue(true)
})
afterEach(cleanup)

describe("blog terms and comments management", () => {
  it("prevents deleting default category and confirms global edits", async () => {
    mount(<TermsPage kind="categories" />)
    const deleteButtons = screen.getAllByRole("button", { name: "حذف" })
    expect((deleteButtons[0] as HTMLButtonElement).disabled).toBe(true)
    expect((deleteButtons[1] as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(screen.getAllByRole("button", { name: "ویرایش" })[1])
    fireEvent.change(screen.getByLabelText("نام"), {
      target: { value: "پوشاک جدید" },
    })
    fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ تغییر" }))
    await waitFor(() => expect(api.confirm).toHaveBeenCalled())
    expect(api.updateTerm).toHaveBeenCalledWith(
      {
        id: "cat_child",
        name: "پوشاک جدید",
        slug: "پوشاک",
        description: "",
        parent_id: null,
      },
      expect.any(Object)
    )
  })

  it("hides taxonomy mutations from users without taxonomy permission", () => {
    access = { ...access, taxonomy: false }
    mount(<TermsPage kind="tags" />)
    expect(screen.queryByRole("button", { name: "ایجاد" })).toBeNull()
    expect(screen.queryByRole("button", { name: "حذف" })).toBeNull()
  })

  it("allows replying only on approved comments and moderating pending comments", async () => {
    mount(<Comments />, "/blog/comments")
    expect(screen.getAllByRole("button", { name: "پاسخ" })).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "تأیید" }))
    expect(api.moderate).toHaveBeenCalledWith(
      { id: "c_pending", body: { status: "approved" } },
      expect.any(Object)
    )
    fireEvent.click(screen.getByRole("button", { name: "پاسخ" }))
    fireEvent.change(screen.getByLabelText("متن پاسخ"), {
      target: { value: "ممنون از شما" },
    })
    fireEvent.click(screen.getByRole("button", { name: "ارسال پاسخ" }))
    expect(api.moderate).toHaveBeenLastCalledWith(
      { id: "c_approved", body: { body: "ممنون از شما" } },
      expect.any(Object)
    )
  })
})
