// @vitest-environment jsdom
import type { HttpTypes } from "@medusajs/types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanSeo, collectDocStats, validateSeoImages } from "../editor-seo"
import { EditorSeoPanel } from "../editor-seo-panel"

vi.mock("../../../hooks/api/modules", () => ({
  useIsModuleInstalled: () => ({ isInstalled: false }),
}))
vi.mock("../../../components/common/permission-guard", () => ({
  PermissionGuard: ({ children }: PropsWithChildren) => children,
}))

afterEach(cleanup)

describe("editor-seo helpers", () => {
  it("normalizes seo keys in deterministic sorted order", () => {
    const a = cleanSeo({
      robots_index: false,
      focus_keyword: "  کت  ",
      og_title: "   ",
      schema_type: "NewsArticle",
    })
    const b = cleanSeo({
      schema_type: "NewsArticle",
      focus_keyword: "کت",
      robots_index: false,
    })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(Object.keys(a ?? {})).toEqual([
      "focus_keyword",
      "robots_index",
      "schema_type",
    ])
  })

  it("validates canonical and social image URLs via shared blog rules", () => {
    expect(validateSeoImages({ canonical_url: "/blog/post" })).toBeNull()
    expect(
      validateSeoImages({ canonical_url: "https://shop.example/post" })
    ).toBeNull()
    expect(validateSeoImages({ canonical_url: "//evil.com/x" })).toBeTruthy()
    expect(
      validateSeoImages({ canonical_url: "javascript:alert(1)" })
    ).toBeTruthy()
    expect(validateSeoImages({ og_image: "/cover.svg" })).toBeTruthy()
    expect(validateSeoImages({ twitter_image: "/cover.webp" })).toBeNull()
  })

  it("collects document stats accurately", () => {
    const doc: HttpTypes.BlogDocument = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "تیتر" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "متن آزمایشی",
              marks: [{ type: "link", attrs: { href: "/products" } }],
            },
          ],
        },
        { type: "image", attrs: { src: "/a.webp", alt: "تصویر" } },
      ],
    }
    expect(collectDocStats(doc)).toEqual({
      fullText: "تیتر متن آزمایشی",
      wordCount: 3,
      headings: 1,
      links: 1,
      images: 1,
      imagesWithAlt: 1,
    })
  })
})

describe("EditorSeoPanel", () => {
  it("updates robots flags and renders twitter description as textarea", () => {
    const onSeoChange = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditorSeoPanel
          title="راهنمای انتخاب کت"
          slug="راهنمای-انتخاب-کت"
          excerpt="خلاصه کوتاه"
          seoTitle=""
          seoDescription=""
          coverUrl="/cover.webp"
          coverAlt="کاور"
          body={{ type: "doc", content: [{ type: "paragraph" }] }}
          seo={{ focus_keyword: "کت" }}
          disabled={false}
          onSeoTitleChange={vi.fn()}
          onSeoDescriptionChange={vi.fn()}
          onSeoChange={onSeoChange}
        />
      </QueryClientProvider>
    )
    expect(screen.getByText(/امتیاز سئو:/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText("عدم نمایه‌سازی (noindex)"))
    expect(onSeoChange).toHaveBeenCalledWith({
      focus_keyword: "کت",
      robots_index: false,
    })
    expect(screen.getByLabelText("توضیح Twitter").tagName).toBe("TEXTAREA")
  })
})
