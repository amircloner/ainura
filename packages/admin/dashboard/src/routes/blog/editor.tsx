import type { HttpTypes } from "@medusajs/types"
import {
  Button,
  Container,
  Heading,
  Input,
  Label,
  Text,
  Textarea,
  toast,
  usePrompt,
} from "@medusajs/ui"
import { useEffect, useMemo, useRef, useState } from "react"
import { useBlocker, useNavigate, useParams } from "react-router-dom"
import {
  useBlogAccess,
  useBlogAction,
  useBlogPost,
  useCreateBlogPost,
  useUpdateBlogPost,
} from "../../hooks/api/blog"
import { sdk } from "../../lib/client"
import { MediaField } from "../storefront-pages/editorial-fields"
import { PostStatus } from "./common"
import { ClassicEditor } from "./editor-body"
import { blogDocument, blogImage, blogSlug } from "./editor-document"
import { EditorTerms, Owner, Products } from "./editor-fields"
import { EditorPreviewModal } from "./editor-preview-modal"
import { EditorPublishPanel, type ActionConfirm } from "./editor-publish-panel"
import { EditorRevisions } from "./editor-revisions"
import { EditorSeoPanel } from "./editor-seo-panel"
import { cleanSeo, validateSeoImages } from "./editor-seo"

type FormState = Omit<HttpTypes.BlogContent, "body" | "seo"> & {
  seo: HttpTypes.BlogSeoMeta
  body: HttpTypes.BlogDocument
  owner_id: string
}

const emptyBody: HttpTypes.BlogDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
}

function emptyForm(): FormState {
  return {
    title: "",
    slug: "",
    excerpt: "",
    author_name: "",
    seo_title: "",
    seo_description: "",
    seo: {},
    cover_url: "",
    cover_alt: "",
    featured: false,
    comments_open: true,
    category_ids: [],
    tag_ids: [],
    product_ids: [],
    body: emptyBody,
    owner_id: "",
  }
}

function fromPost(post: HttpTypes.AdminBlogPost): FormState {
  const { draft } = post
  return {
    title: draft.title,
    slug: draft.slug,
    excerpt: draft.excerpt,
    author_name: draft.author_name,
    seo_title: draft.seo_title,
    seo_description: draft.seo_description,
    seo: draft.seo ?? {},
    cover_url: draft.cover_url,
    cover_alt: draft.cover_alt,
    featured: draft.featured,
    comments_open: draft.comments_open,
    category_ids: draft.category_ids,
    tag_ids: draft.tag_ids,
    product_ids: draft.product_ids,
    body: draft.body,
    owner_id: post.owner_id,
  }
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index])

const sameSet = (a: string[], b: string[]) =>
  sameList([...a].sort(), [...b].sort())

const isConflictError = (err: unknown) =>
  typeof err === "object" &&
  err !== null &&
  "status" in err &&
  (err as { status?: number }).status === 409

export function Component() {
  const { id } = useParams()
  const isNew = !id
  const { access } = useBlogAccess()
  const { post, isPending, error, refetch } = useBlogPost(id)

  if (!isNew && isPending) {
    return <p role="status">در حال دریافت نوشته…</p>
  }
  if (!isNew && error) {
    return (
      <Container className="flex flex-col items-start gap-3">
        <p role="alert">دریافت نوشته ممکن نشد.</p>
        <Button variant="secondary" onClick={() => refetch()}>
          تلاش دوباره
        </Button>
      </Container>
    )
  }
  if (!isNew && !post) {
    return (
      <Container>
        <p role="alert">نوشته پیدا نشد.</p>
      </Container>
    )
  }
  if (!access) {
    return null
  }

  return (
    <EditorForm key={isNew ? "new" : post!.id} post={post} access={access} />
  )
}

function EditorForm({
  post,
  access,
}: {
  post?: HttpTypes.AdminBlogPost
  access: HttpTypes.AdminBlogAccess
}) {
  const navigate = useNavigate()
  const prompt = usePrompt()
  const isNew = !post
  const initialBase = useMemo(() => {
    return post ? fromPost(post) : emptyForm()
  }, [post])

  const [base, setBase] = useState<FormState>(initialBase)
  const [baseVersion, setBaseVersion] = useState<number>(post?.version ?? 0)
  const [form, setForm] = useState<FormState>(initialBase)
  const [slugTouched, setSlugTouched] = useState(Boolean(initialBase.slug))
  const [pendingTerms, setPendingTerms] = useState(0)
  const [conflict, setConflict] = useState(false)
  const [preview, setPreview] = useState<HttpTypes.AdminBlogPost | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [editorReset, setEditorReset] = useState(0)
  const bodyRef = useRef<HttpTypes.BlogDocument>(initialBase.body)
  // React Router reads useBlocker callbacks from the previous render until useEffect commits.
  const bypassBlockerRef = useRef(false)

  const create = useCreateBlogPost()
  const update = useUpdateBlogPost(post?.id ?? "")
  const action = useBlogAction(post?.id ?? "")

  const canEdit = isNew ? access.create : access.update && !post.trashed
  const canPublish = !isNew && !post.trashed && access.update && access.publish
  const busy =
    create.isPending || update.isPending || action.isPending || pendingTerms > 0

  const dirty = useMemo(() => {
    const keys: (keyof Omit<
      FormState,
      "body" | "seo" | "category_ids" | "tag_ids" | "product_ids" | "owner_id"
    >)[] = [
      "title",
      "slug",
      "excerpt",
      "author_name",
      "seo_title",
      "seo_description",
      "cover_url",
      "cover_alt",
      "featured",
      "comments_open",
    ]
    return (
      keys.some((key) => form[key] !== base[key]) ||
      JSON.stringify(cleanSeo(form.seo) ?? {}) !==
        JSON.stringify(cleanSeo(base.seo) ?? {}) ||
      (access.any && form.owner_id !== base.owner_id) ||
      !sameSet(form.category_ids, base.category_ids) ||
      !sameSet(form.tag_ids, base.tag_ids) ||
      (access.products && !sameList(form.product_ids, base.product_ids)) ||
      JSON.stringify(form.body) !== JSON.stringify(base.body)
    )
  }, [access.any, access.products, base, form])

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    return (
      !bypassBlockerRef.current &&
      dirty &&
      currentLocation.pathname !== nextLocation.pathname
    )
  })

  useEffect(() => {
    if (!dirty) {
      return
    }
    bypassBlockerRef.current = false
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [dirty])

  useEffect(() => {
    if (!post || conflict || dirty) {
      return
    }
    const next = fromPost(post)
    setBase(next)
    setForm(next)
    setBaseVersion(post.version)
    bodyRef.current = next.body
    setSlugTouched(Boolean(next.slug))
  }, [post, conflict, dirty])

  const updateField = <K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function applyServerPost(nextPost: HttpTypes.AdminBlogPost) {
    const next = fromPost(nextPost)
    setBase(next)
    setForm(next)
    setBaseVersion(nextPost.version)
    bodyRef.current = next.body
    setSlugTouched(Boolean(next.slug))
    setConflict(false)
    setEditorReset((count) => count + 1)
  }

  async function save() {
    if (!canEdit || busy) {
      return
    }
    const cover = form.cover_url.trim()
    const coverAlt = form.cover_alt.trim()
    if (cover && !blogImage(cover)) {
      toast.error("نشانی تصویر شاخص نامعتبر است.")
      return
    }
    if (cover && !coverAlt) {
      toast.error("متن جایگزین تصویر شاخص الزامی است.")
      return
    }
    const seoError = validateSeoImages(form.seo)
    if (seoError) {
      toast.error(seoError)
      return
    }
    const seo = cleanSeo(form.seo)
    let body: HttpTypes.BlogDocument
    try {
      body = blogDocument(bodyRef.current)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "سند متن نامعتبر است.")
      return
    }
    // Preserve manual slugs verbatim so the server rejects invalid paths instead of stripping them.
    const slug = form.slug.trim() ? form.slug.trim() : blogSlug(form.title)

    if (isNew) {
      const payload: HttpTypes.AdminCreateBlogPost = {
        ...(form.title.trim() && { title: form.title.trim() }),
        ...(slug && { slug }),
        ...(form.excerpt.trim() && { excerpt: form.excerpt.trim() }),
        ...(form.author_name.trim() && {
          author_name: form.author_name.trim(),
        }),
        ...(form.seo_title.trim() && { seo_title: form.seo_title.trim() }),
        ...(form.seo_description.trim() && {
          seo_description: form.seo_description.trim(),
        }),
        ...(seo && { seo }),
        ...(cover && { cover_url: cover, cover_alt: coverAlt }),
        ...(form.category_ids.length && { category_ids: form.category_ids }),
        ...(form.tag_ids.length && { tag_ids: form.tag_ids }),
        ...(access.products &&
          form.product_ids.length && { product_ids: form.product_ids }),
        featured: form.featured,
        comments_open: form.comments_open,
        body,
      }
      try {
        const result = await create.mutateAsync(payload)
        bypassBlockerRef.current = true
        applyServerPost(result.post)
        toast.success("پیش‌نویس ساخته شد.")
        navigate(`/blog/${result.post.id}`, { replace: true })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "ذخیره انجام نشد.")
      }
      return
    }

    const patch: HttpTypes.AdminUpdateBlogPost = { version: baseVersion }
    if (form.title !== base.title) {
      patch.title = form.title.trim()
    }
    if (form.slug !== base.slug) {
      patch.slug = slug
    }
    if (form.excerpt !== base.excerpt) {
      patch.excerpt = form.excerpt.trim()
    }
    if (form.author_name !== base.author_name) {
      patch.author_name = form.author_name.trim()
    }
    if (form.seo_title !== base.seo_title) {
      patch.seo_title = form.seo_title.trim()
    }
    if (form.seo_description !== base.seo_description) {
      patch.seo_description = form.seo_description.trim()
    }
    if (
      JSON.stringify(seo ?? {}) !== JSON.stringify(cleanSeo(base.seo) ?? {})
    ) {
      patch.seo = seo ?? {}
    }
    if (cover !== base.cover_url) {
      patch.cover_url = cover
    }
    if (coverAlt !== base.cover_alt) {
      patch.cover_alt = coverAlt
    }
    if (form.featured !== base.featured) {
      patch.featured = form.featured
    }
    if (form.comments_open !== base.comments_open) {
      patch.comments_open = form.comments_open
    }
    if (!sameSet(form.category_ids, base.category_ids)) {
      patch.category_ids = form.category_ids
    }
    if (!sameSet(form.tag_ids, base.tag_ids)) {
      patch.tag_ids = form.tag_ids
    }
    if (access.products && !sameList(form.product_ids, base.product_ids)) {
      patch.product_ids = form.product_ids
    }
    if (access.any && form.owner_id !== base.owner_id) {
      patch.owner_id = form.owner_id
    }
    if (JSON.stringify(body) !== JSON.stringify(base.body)) {
      patch.body = body
    }

    try {
      const result = await update.mutateAsync(patch)
      applyServerPost(result.post)
      toast.success("پیش‌نویس ذخیره شد.")
    } catch (err) {
      if (isConflictError(err)) {
        setConflict(true)
        toast.error("تعارض نسخه: نوشته توسط کاربر دیگری تغییر کرده است.")
      } else {
        toast.error(err instanceof Error ? err.message : "ذخیره انجام نشد.")
      }
    }
  }

  async function runAction(
    kind: HttpTypes.AdminBlogAction,
    extra: Partial<HttpTypes.AdminBlogActionPayload> = {},
    confirm?: ActionConfirm
  ) {
    if (!post || busy) {
      return
    }
    if (conflict) {
      toast.error("پیش از ادامه، تعارض نسخه را بررسی و برطرف کنید.")
      return
    }
    if (dirty) {
      if (kind === "publish" || kind === "schedule") {
        toast.error("ابتدا تغییرات ذخیره‌نشده را ذخیره کنید.")
        return
      }
      const discard = await prompt({
        title: "تغییرات ذخیره‌نشده",
        description:
          "با انجام این عملیات، تغییرات ذخیره‌نشدهٔ فعلی کنار گذاشته می‌شوند.",
        confirmText: "ادامه",
        cancelText: "انصراف",
      })
      if (!discard) {
        return
      }
    }
    if (confirm) {
      const ok = await prompt({
        title: confirm.title,
        description: confirm.description,
        confirmText: "تأیید",
        cancelText: "انصراف",
      })
      if (!ok) {
        return
      }
    }
    try {
      const result = await action.mutateAsync({
        action: kind,
        version: baseVersion,
        ...extra,
      })
      applyServerPost(result.post)
      toast.success("عملیات انجام شد.")
    } catch (err) {
      if (isConflictError(err)) {
        setConflict(true)
        toast.error("تعارض نسخه: پیش از ادامه، نسخهٔ جدید را بررسی کنید.")
      } else {
        toast.error(
          err instanceof Error ? err.message : "انجام عملیات ممکن نشد."
        )
      }
    }
  }

  async function openPreview() {
    if (!post) {
      return
    }
    setPreviewLoading(true)
    try {
      const data = await sdk.admin.blog.preview(post.id)
      setPreview(data.post)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "دریافت پیش‌نمایش ممکن نشد."
      )
    } finally {
      setPreviewLoading(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {conflict && (
        <div
          role="alert"
          className="border-ui-border-error bg-ui-bg-subtle flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
        >
          <p className="txt-small-plus">
            {"تعارض نسخه رخ داد. متن محلی حفظ شده است؛ "}
            {"نسخهٔ تازهٔ سرور را بررسی کنید."}
          </p>
          {post && (
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                const ok = await prompt({
                  title: "بارگذاری نسخهٔ سرور",
                  description:
                    "با بارگذاری نسخهٔ جدید، تغییرات محلی کنار گذاشته می‌شوند.",
                  confirmText: "بارگذاری",
                  cancelText: "انصراف",
                })
                if (ok) {
                  applyServerPost(post)
                }
              }}
            >
              بارگذاری نسخهٔ سرور
            </Button>
          )}
        </div>
      )}

      {blocker.state === "blocked" && (
        <div
          role="alertdialog"
          aria-labelledby="blog-unsaved-title"
          className="border-ui-border-base bg-ui-bg-base shadow-elevation-card-rest flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
        >
          <div>
            <p id="blog-unsaved-title" className="txt-small-plus">
              تغییرات ذخیره نشده است
            </p>
            <p className="txt-small text-ui-fg-subtle">
              با خروج از این صفحه، تغییرهای ذخیره‌نشده از دست می‌روند.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => blocker.reset?.()}
            >
              ماندن
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => blocker.proceed?.()}
            >
              خروج بدون ذخیره
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Container className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading>{isNew ? "نوشتهٔ جدید" : "ویرایش نوشته"}</Heading>
            {post && <PostStatus post={post} />}
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-title" size="small">
              عنوان
            </Label>
            <Input
              id="blog-title"
              value={form.title}
              disabled={!canEdit}
              maxLength={240}
              onChange={(event) => {
                const value = event.target.value
                setForm((current) => ({
                  ...current,
                  title: value,
                  ...(!slugTouched && { slug: blogSlug(value) }),
                }))
              }}
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-slug" size="small">
              نامک
            </Label>
            <Input
              id="blog-slug"
              value={form.slug}
              disabled={!canEdit}
              maxLength={180}
              onChange={(event) => {
                setSlugTouched(true)
                updateField("slug", event.target.value)
              }}
            />
            {post?.published_id && (
              <Text size="xsmall" className="text-ui-fg-subtle">
                {"تغییر نامک پیش‌نویس تا پیش از انتشار جدید، "}
                {"نشانی عمومی فعلی را عوض نمی‌کند."}
              </Text>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="blog-excerpt" size="small">
              چکیده
            </Label>
            <Textarea
              id="blog-excerpt"
              rows={3}
              maxLength={1200}
              disabled={!canEdit}
              value={form.excerpt}
              onChange={(event) => updateField("excerpt", event.target.value)}
            />
          </div>

          <ClassicEditor
            key={`${post?.id ?? "new"}-${editorReset}`}
            body={form.body}
            disabled={!canEdit}
            onEdit={(editor) => {
              const json = editor.getJSON() as HttpTypes.BlogDocument
              bodyRef.current = json
              updateField("body", json)
            }}
          />

          <div className="flex flex-col gap-1 border-t pt-4 sm:max-w-sm">
            <Label htmlFor="blog-author-name" size="small">
              نام نمایشی نویسنده
            </Label>
            <Input
              id="blog-author-name"
              maxLength={100}
              disabled={!canEdit}
              value={form.author_name}
              onChange={(event) =>
                updateField("author_name", event.target.value)
              }
            />
          </div>

          <EditorSeoPanel
            title={form.title}
            slug={form.slug}
            excerpt={form.excerpt}
            seoTitle={form.seo_title}
            seoDescription={form.seo_description}
            coverUrl={form.cover_url}
            coverAlt={form.cover_alt}
            body={form.body}
            seo={form.seo}
            disabled={!canEdit}
            onSeoTitleChange={(value) => updateField("seo_title", value)}
            onSeoDescriptionChange={(value) =>
              updateField("seo_description", value)
            }
            onSeoChange={(next) => updateField("seo", next)}
          />

          {post && (
            <EditorRevisions
              post={post}
              canEdit={canEdit}
              busy={busy}
              onRestore={(revisionId) =>
                void runAction("restore-revision", { revision_id: revisionId })
              }
            />
          )}
        </Container>

        <div className="flex min-w-0 flex-col gap-4">
          <EditorPublishPanel
            post={post}
            access={access}
            canEdit={canEdit}
            canPublish={canPublish}
            busy={busy}
            previewLoading={previewLoading}
            onSave={() => void save()}
            onPreview={() => void openPreview()}
            onAction={(kind, extra, confirm) =>
              void runAction(kind, extra, confirm)
            }
          />

          <Container className="flex flex-col gap-3">
            <MediaField
              label="تصویر شاخص"
              value={form.cover_url}
              alt={form.cover_alt}
              disabled={!canEdit}
              onChange={(url, alt) =>
                setForm((current) => ({
                  ...current,
                  cover_url: url,
                  ...(alt !== undefined && { cover_alt: alt }),
                }))
              }
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor="blog-cover-alt" size="small">
                متن جایگزین تصویر شاخص
              </Label>
              <Input
                id="blog-cover-alt"
                maxLength={300}
                disabled={!canEdit}
                value={form.cover_alt}
                onChange={(event) =>
                  updateField("cover_alt", event.target.value)
                }
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.featured}
                disabled={!canEdit}
                onChange={(event) =>
                  updateField("featured", event.target.checked)
                }
              />
              مطلب شاخص
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.comments_open}
                disabled={!canEdit}
                onChange={(event) =>
                  updateField("comments_open", event.target.checked)
                }
              />
              امکان ثبت دیدگاه
            </label>
          </Container>

          {!isNew && access.any && (
            <Container>
              <Owner
                value={form.owner_id}
                disabled={!canEdit}
                onChange={(ownerId) => updateField("owner_id", ownerId)}
              />
            </Container>
          )}

          <Container>
            <EditorTerms
              kind="categories"
              ids={form.category_ids}
              canCreate={access.taxonomy}
              disabled={!canEdit}
              onChange={(change) =>
                setForm((current) => ({
                  ...current,
                  category_ids: change(current.category_ids),
                }))
              }
              onPending={(delta) => setPendingTerms((count) => count + delta)}
            />
          </Container>

          <Container>
            <EditorTerms
              kind="tags"
              ids={form.tag_ids}
              canCreate={access.taxonomy}
              disabled={!canEdit}
              onChange={(change) =>
                setForm((current) => ({
                  ...current,
                  tag_ids: change(current.tag_ids),
                }))
              }
              onPending={(delta) => setPendingTerms((count) => count + delta)}
            />
          </Container>

          {access.products && (
            <Container>
              <Products
                ids={form.product_ids}
                disabled={!canEdit}
                onChange={(productIds) =>
                  updateField("product_ids", productIds)
                }
              />
            </Container>
          )}
        </div>
      </div>

      {preview && (
        <EditorPreviewModal
          preview={preview}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
