import assert from "node:assert/strict"
import { test } from "node:test"
import { contentSchema, slugSchema, termSchema } from "./src/modules/blog/validation"

test("normalize Persian slugs, never accept paths or empty terms", () => {
  assert.equal(slugSchema.parse("  كفش‌ های  ايرانی "), "کفش-های-ایرانی")
  for (const slug of ["", "--", "../slug", "foo\\bar", "abc%2Fdef", "?page=1"]) {
    assert.equal(slugSchema.safeParse(slug).success, false)
  }
  assert(!termSchema.safeParse({ name: "  " }).success)
  assert(!contentSchema.safeParse({ tag_ids: ["t", "t"] }).success)
})

test("only bounded classic editor documents and safe links/images", () => {
  const text = { type: "text", text: "متن" }
  const image = { type: "image", attrs: { src: "/media/item.webp", alt: "کفش" } }
  const paragraph = (node: object) => ({ type: "paragraph", content: [node] })
  const valid = (...content: object[]) =>
    contentSchema.safeParse({ body: { type: "doc", content } }).success
  assert(valid(paragraph(text), image))
  assert(valid(paragraph({ ...text, marks: [{ type: "link", attrs: { href: "https://example.org" } }] })))
  for (const href of ["javascript:alert(1)", "data:text/html,test", "//host", "/\\host", "https://a@b", "http://host"]) {
    assert(!valid(paragraph({ ...text, marks: [{ type: "link", attrs: { href } }] })))
  }
  assert(!valid({ ...image, attrs: { ...image.attrs, src: "/unsafe.svg" } }))
  assert(!valid({ ...image, attrs: { ...image.attrs, src: "https://example.png" } }))
  assert(!valid({ ...image, attrs: { ...image.attrs, src: "/media/bad\x7fname.png" } }))
  assert(!valid({ ...image, attrs: { ...image.attrs, alt: " " } }))
  assert(!valid(paragraph({ ...text, style: "color:red" })))
  assert(!valid({ type: "script" }))
  assert(!valid(paragraph({ ...text, text: "x".repeat(300000) })))
  let deep: object = paragraph(text)
  for (let i = 0; i < 50; i++) deep = { type: "blockquote", content: [deep] }
  assert(!valid(deep))
})
