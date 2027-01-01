// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, renderHook, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createInstance } from "i18next"
import { I18nextProvider } from "react-i18next"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useAllBlogTerms, useBlogAction, useBlogPost } from "../../../hooks/api/blog"
import en from "../../../i18n/translations/en.json"
import { PermissionsProvider } from "../../../providers/permissions-provider"
import { Component as Blog } from "../layout"
import { Component as Posts } from "../posts"

const { blog, modules } = vi.hoisted(() => ({
  modules: vi.fn(),
  blog: {
    access: vi.fn(),
    list: vi.fn(),
    retrieve: vi.fn(),
    action: vi.fn(),
    listTerms: vi.fn(),
    createTerm: vi.fn(),
    updateTerm: vi.fn(),
    deleteTerm: vi.fn(),
    listComments: vi.fn(),
    moderate: vi.fn(),
  },
}))

vi.mock("../../../lib/client", () => ({
  sdk: { admin: { blog, module: { list: modules } } },
}))

function show(path: string, page = <span>private</span>, rbac = false) {
  const i18n = createInstance()
  void i18n.init({
    lng: "fa",
    fallbackLng: "en",
    resources: { en: { translation: en } },
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 90000 } },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <PermissionsProvider policy={null} isRbacEnabled={rbac}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/blog" element={<Blog />}>
                <Route index element={page} />
                <Route path=":id" element={page} />
              </Route>
            </Routes>
          </MemoryRouter>
        </PermissionsProvider>
      </QueryClientProvider>
    </I18nextProvider>
  )
  return userEvent.setup()
}

beforeEach(() => {
  vi.resetAllMocks()
  modules.mockResolvedValue({ modules: [{ key: "blog" }] })
  blog.access.mockResolvedValue({ access: { read: true } })
  blog.listTerms.mockResolvedValue({ terms: [], count: 0 })
})
afterEach(cleanup)

describe("blog editor data", () => {
  it("loads all category pages and ignores disabled terms", async () => {
    blog.listTerms
      .mockResolvedValueOnce({ terms: [{ id: "parent" }], count: 2 })
      .mockResolvedValueOnce({ terms: [{ id: "child" }], count: 2 })
    const client = new QueryClient()
    const { result } = renderHook(() => {
      useAllBlogTerms("tags", false)
      return useAllBlogTerms("categories")
    }, {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await waitFor(() => expect(result.current.terms).toHaveLength(2))
    expect(blog.listTerms).toHaveBeenLastCalledWith("categories", { limit: 100, offset: 1 })
    expect(blog.listTerms).toHaveBeenCalledTimes(2)
  })

  it("keeps the previous post on conflict and refreshes it on success", async () => {
    blog.retrieve.mockResolvedValue({ post: { id: "one", version: 3 } })
    blog.action.mockRejectedValueOnce(new Error("conflict"))
      .mockResolvedValueOnce({ post: { id: "one", version: 4 } })
    const client = new QueryClient()
    const { result } = renderHook(() => ({
      detail: useBlogPost("one"),
      mutation: useBlogAction("one"),
    }), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await waitFor(() => expect(result.current.detail.post?.version).toBe(3))
    const publish = () => result.current.mutation.mutateAsync({
      action: "publish", version: 3, revision_id: "rev", replace: true,
    })
    await expect(publish()).rejects.toThrow("conflict")
    expect(result.current.detail.post?.version).toBe(3)
    await publish()
    await waitFor(() => expect(result.current.detail.post?.version).toBe(4))
    expect(blog.action).toHaveBeenLastCalledWith("one", "publish", {
      version: 3, revision_id: "rev", replace: true,
    })
  })
})

describe("blog access", () => {
  it("does not contact an uninstalled blog or mount its posts", async () => {
    modules.mockResolvedValue({ modules: [] })
    show("/blog/one")
    expect(await screen.findByText("ماژول نوشته‌ها نصب نشده است.")).toBeTruthy()
    expect(blog.access).not.toHaveBeenCalled()
    expect(screen.queryByText("private")).toBeNull()
  })

  it.each(["/blog/new", "/blog/comments"])("blocks %s for a reader", async (path) => {
    show(path)
    expect(await screen.findByText(en.permissions.accessDenied.title)).toBeTruthy()
    expect(screen.queryByText("private")).toBeNull()
  })

  it("requires RBAC as well as server access", async () => {
    show("/blog", undefined, true)
    expect(await screen.findByText(en.permissions.accessDenied.title)).toBeTruthy()
    expect(screen.queryByText("private")).toBeNull()
  })

  it("allows a moderator without exposing the posts or taxonomy", async () => {
    blog.access.mockResolvedValue({ access: { comments: true } })
    show("/blog/comments")
    expect(await screen.findByText("private")).toBeTruthy()
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "دیدگاه‌ها",
    ])
  })
})

const post = {
  id: "one",
  version: 3,
  draft: { id: "draft", title: "پارچه‌های بهاره", author_name: "سارا" },
  published_id: "public",
  scheduled_id: "future",
  scheduled_at: "2027-01-02T05:30:00Z",
  updated_at: "2027-01-01T04:30:00Z",
}

describe("posts", () => {
  beforeEach(() => {
    blog.list.mockResolvedValue({ posts: [post], count: 21 })
    blog.action.mockResolvedValue({ post })
  })

  it("keeps independent states and hides destructive actions on a public post for an author", async () => {
    blog.access.mockResolvedValue({ access: { read: true, update: true, delete: true } })
    show("/blog", <Posts />)
    expect((await screen.findByRole("link", { name: post.draft.title })).getAttribute("href")).toBe("/blog/one")
    for (const status of ["عمومی", "تغییر منتشرنشده", "زمان‌بندی‌شده"]) {
      expect(screen.getByText(status, { selector: "span" })).toBeTruthy()
    }
    expect(screen.getByText(/۰۹:۰۰/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /انتشار|زباله‌دان/ })).toBeNull()
  })

  it("resets pagination when filtering and ignores unrecognized status and URL fields", async () => {
    const user = show("/blog?category_id=c&tag_id=t&status=bad&offset=20&fields=*&q=test", <Posts />)
    await screen.findByText(post.draft.title)
    expect(blog.list).toHaveBeenLastCalledWith({ category_id: "c", tag_id: "t", offset: 20, limit: 20, q: "test" })
    await user.selectOptions(screen.getByLabelText("وضعیت نوشته"), "scheduled")
    await waitFor(() => expect(blog.list).toHaveBeenLastCalledWith({ category_id: "c", tag_id: "t", offset: 0, limit: 20, q: "test", status: "scheduled" }))
  })

  it("requires confirmation before replacing a schedule and sends the selected version", async () => {
    blog.access.mockResolvedValue({ access: { read: true, publish: true, update: true } })
    const user = show("/blog", <Posts />)
    const publish = await screen.findByRole("button", { name: "انتشار فوری" })
    await user.click(publish)
    await user.click(await screen.findByRole("button", { name: "انصراف" }))
    expect(blog.action).not.toHaveBeenCalled()
    await user.click(publish)
    await user.click(await screen.findByRole("button", { name: "تأیید" }))
    await waitFor(() => expect(blog.action).toHaveBeenCalledWith("one", "publish", { version: 3, revision_id: "draft", replace: true }))
  })
})
