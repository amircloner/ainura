import type { HttpTypes } from "@medusajs/types"
import { Badge, Input, Label, Select, Text, Textarea } from "@medusajs/ui"
import { useMemo } from "react"
import { MediaField } from "../storefront-pages/editorial-fields"
import { collectDocStats, normSeoText } from "./editor-seo"

const SCHEMA_OPTIONS: { value: HttpTypes.BlogSchemaType; label: string }[] = [
  { value: "BlogPosting", label: "نوشتهٔ وبلاگ (BlogPosting)" },
  { value: "Article", label: "مقاله (Article)" },
  { value: "NewsArticle", label: "مقالهٔ خبری (NewsArticle)" },
]

export function EditorSeoPanel({
  title,
  slug,
  excerpt,
  seoTitle,
  seoDescription,
  coverUrl,
  coverAlt,
  body,
  seo,
  disabled,
  onSeoTitleChange,
  onSeoDescriptionChange,
  onSeoChange,
}: {
  title: string
  slug: string
  excerpt: string
  seoTitle: string
  seoDescription: string
  coverUrl: string
  coverAlt: string
  body: HttpTypes.BlogDocument
  seo: HttpTypes.BlogSeoMeta
  disabled: boolean
  onSeoTitleChange: (value: string) => void
  onSeoDescriptionChange: (value: string) => void
  onSeoChange: (next: HttpTypes.BlogSeoMeta) => void
}) {
  const previewTitle = seoTitle.trim() || title.trim() || "عنوان نوشته"
  const previewDesc =
    seoDescription.trim() ||
    excerpt.trim() ||
    "توضیح متای نوشته برای نمایش در نتایج جست‌وجو."
  const keyword = normSeoText(seo.focus_keyword ?? "")
  const schemaType: HttpTypes.BlogSchemaType = seo.schema_type ?? "BlogPosting"

  const analysis = useMemo(() => {
    const stats = collectDocStats(body)
    const checks: { ok: boolean; label: string }[] = []
    if (keyword) {
      checks.push({
        ok: normSeoText(previewTitle).includes(keyword),
        label: "کلیدواژهٔ اصلی در عنوان SEO وجود دارد",
      })
      checks.push({
        ok: normSeoText(previewDesc).includes(keyword),
        label: "کلیدواژهٔ اصلی در توضیح SEO وجود دارد",
      })
      checks.push({
        ok: normSeoText(slug.replace(/-/g, " ")).includes(keyword),
        label: "کلیدواژهٔ اصلی در نشانی (Slug) وجود دارد",
      })
      checks.push({
        ok: normSeoText(stats.fullText).includes(keyword),
        label: "کلیدواژهٔ اصلی در متن نوشته وجود دارد",
      })
    } else {
      checks.push({
        ok: false,
        label: "کلیدواژهٔ اصلی (Focus Keyword) تعیین نشده است",
      })
    }
    checks.push({
      ok: previewTitle.length >= 25 && previewTitle.length <= 65,
      label: `طول عنوان SEO مناسب است (${previewTitle.length} نویسه)`,
    })
    checks.push({
      ok: previewDesc.length >= 70 && previewDesc.length <= 165,
      label: `طول توضیح SEO مناسب است (${previewDesc.length} نویسه)`,
    })
    checks.push({
      ok: stats.wordCount >= 300,
      label: `طول متن حداقل ۳۰۰ کلمه است (${stats.wordCount} کلمه)`,
    })
    checks.push({
      ok: stats.headings > 0,
      label: "حداقل یک تیتر فرعی (H2-H4) در متن وجود دارد",
    })
    checks.push({
      ok: stats.links > 0,
      label: "حداقل یک پیوند داخلی یا خارجی در متن وجود دارد",
    })
    checks.push({
      ok:
        (!coverUrl.trim() || Boolean(coverAlt.trim())) &&
        stats.images === stats.imagesWithAlt,
      label: "متن جایگزین (Alt) تصاویر تکمیل شده است",
    })
    const passed = checks.filter((item) => item.ok).length
    const score = Math.round((passed / checks.length) * 100)
    return { checks, score }
  }, [body, coverAlt, coverUrl, keyword, previewDesc, previewTitle, slug])

  const scoreColor =
    analysis.score >= 80 ? "green" : analysis.score >= 50 ? "orange" : "red"

  const update = <K extends keyof HttpTypes.BlogSeoMeta>(
    key: K,
    value: HttpTypes.BlogSeoMeta[K]
  ) => {
    onSeoChange({ ...seo, [key]: value })
  }

  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Text weight="plus" size="base">
            سئو و دادهٔ ساختاریافته (Rank Math)
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            تنظیمات متا، ربات‌ها، اسکیما و پیش‌نمایش شبکه‌های اجتماعی
          </Text>
        </div>
        <Badge color={scoreColor}>امتیاز سئو: {analysis.score} / ۱۰۰</Badge>
      </div>

      <div className="bg-ui-bg-subtle rounded-lg border p-3">
        <Text size="xsmall" className="text-ui-fg-muted">
          /blog/{slug || "post-slug"}
        </Text>
        <Text weight="plus" className="text-ui-fg-interactive mt-1">
          {previewTitle}
        </Text>
        <Text size="small" className="text-ui-fg-subtle mt-1">
          {previewDesc}
        </Text>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="blog-focus-keyword" size="small">
            کلیدواژهٔ اصلی (Focus Keyword)
          </Label>
          <Input
            id="blog-focus-keyword"
            maxLength={120}
            disabled={disabled}
            value={seo.focus_keyword ?? ""}
            onChange={(event) => update("focus_keyword", event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="blog-schema-type" size="small">
            نوع Schema مقاله
          </Label>
          <Select
            disabled={disabled}
            value={schemaType}
            onValueChange={(value) =>
              update("schema_type", value as HttpTypes.BlogSchemaType)
            }
          >
            <Select.Trigger id="blog-schema-type">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {SCHEMA_OPTIONS.map((item) => (
                <Select.Item key={item.value} value={item.value}>
                  {item.label}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="blog-seo-title" size="small">
            عنوان SEO
          </Label>
          <Input
            id="blog-seo-title"
            maxLength={240}
            disabled={disabled}
            value={seoTitle}
            onChange={(event) => onSeoTitleChange(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="blog-canonical-url" size="small">
            نشانی Canonical سفارشی
          </Label>
          <Input
            id="blog-canonical-url"
            dir="ltr"
            maxLength={2048}
            placeholder="/blog/... یا https://..."
            disabled={disabled}
            value={seo.canonical_url ?? ""}
            onChange={(event) => update("canonical_url", event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Label htmlFor="blog-seo-desc" size="small">
            توضیح SEO
          </Label>
          <Textarea
            id="blog-seo-desc"
            rows={2}
            maxLength={500}
            disabled={disabled}
            value={seoDescription}
            onChange={(event) => onSeoDescriptionChange(event.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={disabled}
            checked={seo.robots_index === false}
            onChange={(event) =>
              update("robots_index", event.target.checked ? false : undefined)
            }
          />
          <span>عدم نمایه‌سازی (noindex)</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={disabled}
            checked={seo.robots_follow === false}
            onChange={(event) =>
              update("robots_follow", event.target.checked ? false : undefined)
            }
          />
          <span>عدم دنبال کردن پیوندها (nofollow)</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={disabled}
            checked={seo.robots_nosnippet === true}
            onChange={(event) =>
              update(
                "robots_nosnippet",
                event.target.checked ? true : undefined
              )
            }
          />
          <span>عدم نمایش خلاصه (nosnippet)</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={disabled}
            checked={seo.news_sitemap_noindex === true}
            onChange={(event) =>
              update(
                "news_sitemap_noindex",
                event.target.checked ? true : undefined
              )
            }
          />
          <span>خارج از نقشهٔ اخبار (Googlebot-News noindex)</span>
        </label>
      </div>

      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          تنظیمات شبکه‌های اجتماعی (Open Graph و Twitter)
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-og-title" size="small">
              عنوان Open Graph
            </Label>
            <Input
              id="blog-og-title"
              maxLength={240}
              disabled={disabled}
              value={seo.og_title ?? ""}
              onChange={(event) => update("og_title", event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-og-alt" size="small">
              متن جایگزین تصویر Open Graph
            </Label>
            <Input
              id="blog-og-alt"
              maxLength={300}
              disabled={disabled}
              value={seo.og_image_alt ?? ""}
              onChange={(event) => update("og_image_alt", event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label htmlFor="blog-og-desc" size="small">
              توضیح Open Graph
            </Label>
            <Textarea
              id="blog-og-desc"
              rows={2}
              maxLength={500}
              disabled={disabled}
              value={seo.og_description ?? ""}
              onChange={(event) => update("og_description", event.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <MediaField
              label="تصویر Open Graph"
              disabled={disabled}
              value={seo.og_image ?? ""}
              onChange={(value) => update("og_image", value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-tw-title" size="small">
              عنوان Twitter
            </Label>
            <Input
              id="blog-tw-title"
              maxLength={240}
              disabled={disabled}
              value={seo.twitter_title ?? ""}
              onChange={(event) => update("twitter_title", event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label htmlFor="blog-tw-desc" size="small">
              توضیح Twitter
            </Label>
            <Textarea
              id="blog-tw-desc"
              rows={2}
              maxLength={500}
              disabled={disabled}
              value={seo.twitter_description ?? ""}
              onChange={(event) =>
                update("twitter_description", event.target.value)
              }
            />
          </div>
          <div className="sm:col-span-2">
            <MediaField
              label="تصویر Twitter"
              disabled={disabled}
              value={seo.twitter_image ?? ""}
              onChange={(value) => update("twitter_image", value)}
            />
          </div>
        </div>
      </details>

      <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {analysis.checks.map((item) => (
          <li
            key={item.label}
            className={item.ok ? "text-ui-fg-interactive" : "text-ui-fg-subtle"}
          >
            {item.ok ? "تایید: " : "نیاز به بهبود: "}
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
