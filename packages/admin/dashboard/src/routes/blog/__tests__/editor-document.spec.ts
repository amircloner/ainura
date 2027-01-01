// @vitest-environment jsdom
import { Editor } from "@tiptap/core"
import { describe, expect, it } from "vitest"
import {
  blogDocument,
  blogExtensions,
  blogSlug,
  scheduleInstant,
} from "../editor-document"

describe("blog editor", () => {
  it("round-trips just the public JSON attributes through Tiptap", () => {
    const body = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [
            {
              type: "text",
              text: "عنوان",
              marks: [{ type: "link", attrs: { href: "/blog/مجله" } }],
            },
          ],
        },
        { type: "image", attrs: { src: "/photo.png", alt: "عکس" } },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
        },
      ],
    }
    const editor = new Editor({ extensions: blogExtensions, content: body })
    expect(blogDocument(editor.getJSON())).toEqual(body)
    editor.destroy()
  })

  it("discards pasted styles, unsafe links, scripts and arbitrary images", () => {
    const editor = new Editor({
      extensions: blogExtensions,
      content: `<p style="color:red"><a href="javascript:alert(1)">متن</a></p><script>bad()</script><img src="//other/photo.jpg">`,
    })
    expect(blogDocument(editor.getJSON())).toEqual({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "متن" }] }],
    })
    editor.destroy()
  })

  it.each([
    { type: "codeBlock" },
    { type: "heading", attrs: { level: 1 } },
    { type: "image", attrs: { src: "/file.svg", alt: "عکس" } },
    { type: "image", attrs: { src: "/file.png", alt: "  " } },
    ...["//bad", "/\\bad", "http://example.org", "javascript:alert(1)"].map(
      (href) => ({
        type: "paragraph",
        content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }],
      })
    ),
  ])("rejects unsupported content: %j", (node) => {
    expect(() => blogDocument({ type: "doc", content: [node] })).toThrow()
  })

  it("normalizes Arabic letters and Persian word boundaries", () => {
    expect(blogSlug(" كالا‌ي  تازه! A1 ")).toBe("کالا-ی-تازه-a1")
    expect(blogSlug("مصطفى مسئله")).toBe("مصطفی-مسئله")
  })

  it("converts Tehran wall time independently of the browser zone", () => {
    expect(scheduleInstant("2030-07-06T09:00")).toBe("2030-07-06T05:30:00.000Z")
    expect(scheduleInstant("2030-01-05T00:15")).toBe("2030-01-04T20:45:00.000Z")
    expect(scheduleInstant("2030-02-31T12:00")).toBeUndefined()
    expect(scheduleInstant("")).toBeUndefined()
  })
})
