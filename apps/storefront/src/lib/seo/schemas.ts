import {
  absoluteUrl,
  DEFAULT_BRAND_NAME,
  getSiteOrigin,
  resolveBrandName,
  safeExternalUrl,
  safeImageUrl,
  schemaPrice,
} from "./urls.ts"

export type SchemaNode = Record<string, unknown>

export function buildGraph(
  ...nodes: (SchemaNode | undefined | null)[]
): SchemaNode {
  return {
    "@context": "https://schema.org",
    "@graph": nodes.filter((node): node is SchemaNode => Boolean(node)),
  }
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029")
}

export function buildSiteGraph(input: {
  origin?: string
  brandName?: string | null
  logo?: string | null
  description?: string | null
  phoneHref?: string | null
  socials?: Array<{ href: string; title?: string }>
}): SchemaNode {
  const origin = input.origin ?? getSiteOrigin()
  const name = resolveBrandName(input.brandName)
  const logoUrl = safeImageUrl(input.logo, origin, { allowSvg: true })
  const sameAs = (input.socials ?? [])
    .map((social) => safeExternalUrl(social.href))
    .filter((href): href is string => Boolean(href))
  const telephone = input.phoneHref?.startsWith("tel:")
    ? input.phoneHref.slice(4).trim()
    : undefined

  const organization: SchemaNode = {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name,
    url: `${origin}/`,
    ...(logoUrl
      ? {
          logo: {
            "@type": "ImageObject",
            "@id": `${origin}/#logo`,
            url: logoUrl,
            caption: name,
          },
          image: { "@id": `${origin}/#logo` },
        }
      : {}),
    ...(input.description?.trim()
      ? { description: input.description.trim() }
      : {}),
    ...(sameAs.length ? { sameAs: [...new Set(sameAs)] } : {}),
    ...(telephone
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            telephone,
            contactType: "customer service",
            availableLanguage: "fa",
          },
        }
      : {}),
  }

  const website: SchemaNode = {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    url: `${origin}/`,
    name,
    inLanguage: "fa-IR",
    publisher: { "@id": `${origin}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin}/products?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  }

  return buildGraph(organization, website)
}

export type CrumbItem = { name: string; path?: string }

export function buildBreadcrumbList(
  items: CrumbItem[],
  pageUrl: string,
  origin = getSiteOrigin(),
  homeName = DEFAULT_BRAND_NAME
): SchemaNode {
  const fullItems: CrumbItem[] =
    items[0]?.path === "/" ? items : [{ name: homeName, path: "/" }, ...items]
  return {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
    itemListElement: fullItems.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path, origin) } : {}),
    })),
  }
}

export function buildWebPageNode(input: {
  url: string
  origin?: string
  type?: "WebPage" | "CollectionPage" | "AboutPage"
  title: string
  description?: string | null
  breadcrumbId?: string
  primaryImageUrl?: string | null
  allowSvgImage?: boolean
  datePublished?: string
  dateModified?: string
  mainEntityId?: string
}): SchemaNode {
  const origin = input.origin ?? getSiteOrigin()
  const image = safeImageUrl(input.primaryImageUrl, origin, {
    allowSvg: input.allowSvgImage,
  })
  return {
    "@type": input.type ?? "WebPage",
    "@id": `${input.url}#webpage`,
    url: input.url,
    name: input.title,
    ...(input.description?.trim()
      ? { description: input.description.trim() }
      : {}),
    inLanguage: "fa-IR",
    isPartOf: { "@id": `${origin}/#website` },
    ...(input.breadcrumbId ? { breadcrumb: { "@id": input.breadcrumbId } } : {}),
    ...(image
      ? { primaryImageOfPage: { "@type": "ImageObject", url: image } }
      : {}),
    ...(input.datePublished ? { datePublished: input.datePublished } : {}),
    ...(input.dateModified ? { dateModified: input.dateModified } : {}),
    ...(input.mainEntityId ? { mainEntity: { "@id": input.mainEntityId } } : {}),
  }
}

export type ListNodeItem = {
  name: string
  path: string
  type?: "Product"
  image?: string | null
  price?: number
  currency?: string
  available?: boolean
}

export function buildItemListNode(input: {
  url: string
  name: string
  origin?: string
  items: ListNodeItem[]
}): SchemaNode | undefined {
  if (!input.items.length) return undefined
  const origin = input.origin ?? getSiteOrigin()
  return {
    "@type": "ItemList",
    "@id": `${input.url}#itemlist`,
    name: input.name,
    numberOfItems: input.items.length,
    itemListElement: input.items.slice(0, 30).map((entry, index) => {
      const itemUrl = absoluteUrl(entry.path, origin)
      if (entry.type !== "Product") {
        return {
          "@type": "ListItem",
          position: index + 1,
          name: entry.name,
          url: itemUrl,
        }
      }
      const image = safeImageUrl(entry.image, origin)
      const item: SchemaNode = {
        "@type": "Product",
        name: entry.name,
        url: itemUrl,
        ...(image ? { image } : {}),
        ...(entry.price !== undefined
          ? {
              offers: {
                "@type": "Offer",
                ...schemaPrice(entry.price, entry.currency),
                availability: entry.available
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
                url: itemUrl,
              },
            }
          : {}),
      }
      return {
        "@type": "ListItem",
        position: index + 1,
        item,
      }
    }),
  }
}

export function buildCollectionGraph(input: {
  path: string
  title: string
  description?: string | null
  image?: string | null
  crumbs: CrumbItem[]
  items?: ListNodeItem[]
  origin?: string
  brandName?: string | null
}): SchemaNode {
  const origin = input.origin ?? getSiteOrigin()
  const brandName = resolveBrandName(input.brandName)
  const url = absoluteUrl(input.path, origin)
  const breadcrumb = buildBreadcrumbList(input.crumbs, url, origin, brandName)
  const itemList = input.items?.length
    ? buildItemListNode({ url, name: input.title, origin, items: input.items })
    : undefined
  const webPage = buildWebPageNode({
    url,
    origin,
    type: "CollectionPage",
    title: input.title,
    description: input.description,
    breadcrumbId: breadcrumb["@id"] as string,
    primaryImageUrl: input.image,
    mainEntityId: itemList?.["@id"] as string | undefined,
  })
  return buildGraph(webPage, breadcrumb, itemList)
}
