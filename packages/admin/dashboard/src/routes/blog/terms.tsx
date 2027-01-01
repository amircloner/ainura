import type { HttpTypes } from "@medusajs/types"
import {
  Badge,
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
import { useState, type FormEvent, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { PermissionGuard } from "../../components/common/permission-guard"
import {
  useAllBlogTerms,
  useBlogAccess,
  useBlogTerms,
  useCreateBlogTerm,
  useDeleteBlogTerm,
  useUpdateBlogTerm,
} from "../../hooks/api/blog"
import { BlogSearch, PageControls, selectClass, useBlogFilters } from "./common"

export function TermsPage({ kind }: { kind: HttpTypes.BlogTermKind }) {
  const isCategory = kind === "categories"
  const title = isCategory ? "دسته‌ها" : "برچسب‌ها"
  const filterKey = isCategory ? "category_id" : "tag_id"
  const { access } = useBlogAccess()
  const { query } = useBlogFilters()
  const termsQuery = useBlogTerms(kind, query)
  const allCategories = useAllBlogTerms("categories", isCategory)
  const create = useCreateBlogTerm(kind)
  const update = useUpdateBlogTerm(kind)
  const remove = useDeleteBlogTerm(kind)
  const prompt = usePrompt()

  const [name, setName] = useState("")
  const [slug, setSlug] = useState("")
  const [description, setDescription] = useState("")
  const [parentId, setParentId] = useState("")
  const [editing, setEditing] = useState<HttpTypes.BlogTerm | null>(null)

  const canManage = Boolean(access?.taxonomy)
  const terms = termsQuery.terms ?? []

  function startEdit(term: HttpTypes.BlogTerm) {
    setEditing(term)
    setName(term.name)
    setSlug(term.slug)
    setDescription(term.description)
    setParentId(term.parent_id ?? "")
  }

  function resetForm() {
    setEditing(null)
    setName("")
    setSlug("")
    setDescription("")
    setParentId("")
  }

  function invalidParents(selfId?: string) {
    const blocked = new Set<string>()
    if (!selfId) {
      return blocked
    }
    blocked.add(selfId)
    const queue = [selfId]
    while (queue.length) {
      const current = queue.shift()!
      for (const term of allCategories.terms) {
        if (term.parent_id === current && !blocked.has(term.id)) {
          blocked.add(term.id)
          queue.push(term.id)
        }
      }
    }
    return blocked
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      return
    }
    if (editing) {
      const ok = await prompt({
        title: `ویرایش ${isCategory ? "دسته" : "برچسب"}`,
        description:
          "تغییر سراسری نام، نامک یا ساختار این مورد روی بایگانی عمومی جاری اثر می‌گذارد.",
        confirmText: "ذخیرهٔ تغییر",
        cancelText: "انصراف",
      })
      if (!ok) {
        return
      }
      update.mutate(
        {
          id: editing.id,
          name: name.trim(),
          ...(slug.trim() && { slug: slug.trim() }),
          description: description.trim(),
          ...(isCategory && { parent_id: parentId || null }),
        },
        {
          onSuccess: () => {
            toast.success("تغییرات ذخیره شد.")
            resetForm()
          },
          onError: (err) => toast.error(err.message),
        }
      )
      return
    }
    create.mutate(
      {
        name: name.trim(),
        ...(slug.trim() && { slug: slug.trim() }),
        ...(description.trim() && { description: description.trim() }),
        ...(isCategory && parentId && { parent_id: parentId }),
      },
      {
        onSuccess: () => {
          toast.success(`${isCategory ? "دسته" : "برچسب"} ساخته شد.`)
          resetForm()
        },
        onError: (err) => toast.error(err.message),
      }
    )
  }

  async function handleDelete(term: HttpTypes.BlogTerm) {
    const ok = await prompt({
      title: `حذف ${term.name}`,
      description: isCategory
        ? "زیردسته‌ها به والد بالاتر منتقل می‌شوند و نوشته‌های بدون دسته به دستهٔ پیش‌فرض می‌روند. این تغییر روی بایگانی عمومی اثر می‌گذارد."
        : "ارتباط این برچسب از نمایش عمومی و بازیابی برداشته می‌شود.",
      confirmText: "حذف",
      cancelText: "انصراف",
    })
    if (!ok) {
      return
    }
    remove.mutate(term.id, {
      onSuccess: () => toast.success("حذف شد."),
      onError: (err) => toast.error(err.message),
    })
  }

  function setDefault(term: HttpTypes.BlogTerm) {
    update.mutate(
      { id: term.id, is_default: true },
      {
        onSuccess: () => toast.success("دستهٔ پیش‌فرض تغییر کرد."),
        onError: (err) => toast.error(err.message),
      }
    )
  }

  const byParent = new Map<string | null, HttpTypes.BlogTerm[]>()
  if (isCategory && !query.q && query.offset === 0) {
    for (const term of terms) {
      const key =
        term.parent_id && terms.some((item) => item.id === term.parent_id)
          ? term.parent_id
          : null
      const list = byParent.get(key) ?? []
      list.push(term)
      byParent.set(key, list)
    }
  }

  const renderRow = (term: HttpTypes.BlogTerm, depth = 0): ReactNode => (
    <li
      key={term.id}
      className="flex flex-col gap-2 border-t pt-3"
      style={depth ? { paddingInlineStart: `${depth * 1.5}rem` } : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="txt-medium-plus break-words">{term.name}</span>
            {term.is_default && <Badge color="blue">پیش‌فرض</Badge>}
            <span className="txt-xsmall text-ui-fg-subtle" dir="ltr">
              {term.slug}
            </span>
          </div>
          {term.description && (
            <p className="txt-small text-ui-fg-subtle">{term.description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="transparent" size="small" asChild>
            <Link to={`/blog?${filterKey}=${encodeURIComponent(term.id)}`}>
              {term.count.toLocaleString("fa")} نوشته
            </Link>
          </Button>
          {canManage && (
            <>
              {isCategory && !term.is_default && (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={update.isPending}
                  onClick={() => setDefault(term)}
                >
                  انتخاب به‌عنوان پیش‌فرض
                </Button>
              )}
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => startEdit(term)}
              >
                ویرایش
              </Button>
              <Button
                type="button"
                size="small"
                variant="danger"
                disabled={remove.isPending || term.is_default}
                onClick={() => handleDelete(term)}
              >
                حذف
              </Button>
            </>
          )}
        </div>
      </div>
      {byParent.has(term.id) && (
        <ul className="flex flex-col gap-2">
          {byParent.get(term.id)!.map((child) => renderRow(child, depth + 1))}
        </ul>
      )}
    </li>
  )

  const blocked = invalidParents(editing?.id)

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {canManage && (
        <PermissionGuard permission="blog_taxonomy:update">
          <Container className="flex flex-col gap-3">
            <Heading level="h2">
              {editing
                ? `ویرایش ${editing.name}`
                : `افزودن ${isCategory ? "دسته" : "برچسب"}`}
            </Heading>
            <Text size="xsmall" className="text-ui-fg-subtle">
              تغییرات سراسری در {title} روی بایگانی عمومی جاری اثر می‌گذارند.
            </Text>
            <form className="flex flex-col gap-3" onSubmit={submit}>
              <div className="flex flex-col gap-1">
                <Label htmlFor="blog-term-name" size="small">
                  نام
                </Label>
                <Input
                  id="blog-term-name"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="blog-term-slug" size="small">
                  نامک (اختیاری)
                </Label>
                <Input
                  id="blog-term-slug"
                  maxLength={180}
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                />
              </div>
              {isCategory && (
                <div className="flex flex-col gap-1">
                  <Label htmlFor="blog-term-parent" size="small">
                    دستهٔ والد
                  </Label>
                  <select
                    id="blog-term-parent"
                    className={selectClass}
                    value={parentId}
                    onChange={(event) => setParentId(event.target.value)}
                  >
                    <option value="">بدون والد</option>
                    {allCategories.terms
                      .filter((term) => !blocked.has(term.id))
                      .map((term) => (
                        <option key={term.id} value={term.id}>
                          {term.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <Label htmlFor="blog-term-desc" size="small">
                  توضیح
                </Label>
                <Textarea
                  id="blog-term-desc"
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={create.isPending || update.isPending}
                >
                  {editing ? "ذخیرهٔ تغییر" : "ایجاد"}
                </Button>
                {editing && (
                  <Button type="button" variant="secondary" onClick={resetForm}>
                    انصراف
                  </Button>
                )}
              </div>
            </form>
          </Container>
        </PermissionGuard>
      )}

      <Container
        className={`flex min-w-0 flex-col gap-4 ${canManage ? "lg:col-span-2" : "lg:col-span-3"}`}
      >
        <Heading>{title}</Heading>
        <BlogSearch label={`جست‌وجوی ${title}`} />
        <ul className="flex flex-col gap-2">
          {byParent.size
            ? (byParent.get(null) ?? []).map((term) => renderRow(term))
            : terms.map((term) => renderRow(term))}
        </ul>
        <PageControls {...termsQuery} />
      </Container>
    </div>
  )
}
