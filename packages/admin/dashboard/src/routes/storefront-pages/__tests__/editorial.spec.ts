import assert from "node:assert/strict"
import { it } from "vitest"
import { isPreviewImageUrl, pagePath, publicationStatus } from "../editorial"

it("distinguishes unpublished, current, and superseded public versions", () => {
  assert.equal(
    publicationStatus({ draft_version: 3, published_version: null }),
    "unpublished"
  )
  assert.equal(
    publicationStatus({ draft_version: 3, published_version: 3 }),
    "published"
  )
  assert.equal(
    publicationStatus({ draft_version: 3, published_version: 2 }),
    "changed"
  )
  assert.equal(
    pagePath({ page_type: "content", slug: "returns" }),
    "/pages/returns"
  )
  assert.equal(
    pagePath({ page_type: "template", slug: "template-cart" }),
    "template-cart"
  )
})

it("renders only explicit safe preview image sources", () => {
  for (const url of [
    "/static/logo.png",
    "https://cdn.example.com/hero.jpg",
    "http://localhost:9000/static/logo.png",
  ]) {
    assert.equal(isPreviewImageUrl(url), true, url)
  }
  for (const url of [
    "javascript:alert(1)",
    "data:image/svg+xml,",
    "//example.com/logo.png",
    "/\\example.com/logo.png",
    "https://admin:secret@example.com/logo.png",
    "http://example.com/logo.png",
  ]) {
    assert.equal(isPreviewImageUrl(url), false, url)
  }
})
