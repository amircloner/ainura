import type { HttpTypes } from "@medusajs/types"
import { createElement, type ReactNode } from "react"
import { blogUrl } from "./blog.ts"

export function renderBlogDocument(document: HttpTypes.BlogDocument) {
  return document.content.map(renderNode)
}

function renderNode(node: HttpTypes.BlogNode, key: number): ReactNode {
  const { attrs, type } = node
  const children = node.content?.map(renderNode)
  switch (type) {
    case "text": {
      let text: ReactNode = node.text
      for (const mark of node.marks ?? []) {
        if (mark.type === "bold") text = createElement("strong", { key }, text)
        if (mark.type === "italic") text = createElement("em", { key }, text)
        if (mark.type === "link") {
          const href = blogUrl(mark.attrs?.href)
          if (href) text = createElement("a", { key, href }, text)
        }
      }
      return text
    }
    case "hardBreak":
      return createElement("br", { key })
    case "image": {
      const src = blogUrl(attrs?.src, true)
      return src ? createElement("img", { key, src, alt: attrs?.alt ?? "", loading: "lazy" }) : null
    }
    case "paragraph":
      return createElement("p", { key }, children)
    case "heading":
      return createElement(attrs?.level === 4 ? "h4" : attrs?.level === 3 ? "h3" : "h2", { key }, children)
    case "blockquote":
      return createElement("blockquote", { key }, children)
    case "bulletList":
      return createElement("ul", { key }, children)
    case "orderedList":
      return createElement("ol", { key, start: attrs?.start }, children)
    case "listItem":
      return createElement("li", { key }, children)
    default:
      return null
  }
}
