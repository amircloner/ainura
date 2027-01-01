import type { HttpTypes } from "@medusajs/types"
import { Button, Input, Label, Text, toast } from "@medusajs/ui"
import { useState } from "react"
import { PermissionGuard } from "../../components/common/permission-guard"
import { Combobox } from "../../components/inputs/combobox"
import { useAllBlogTerms, useCreateBlogTerm } from "../../hooks/api/blog"
import { useComboboxData } from "../../hooks/use-combobox-data"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"
import { sdk } from "../../lib/client"
import { EditorialField } from "../storefront-pages/editorial-fields"
import { blogSlug } from "./editor-document"

export function Owner({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (id: string) => void
}) {
  const { canRead, isLoading } = useResourcePermissions("user")
  const users = useComboboxData({
    queryKey: ["blog-owner"],
    selectedValue: value,
    enabled: canRead && !isLoading && !disabled,
    queryFn: (params) => sdk.admin.user.list({ ...params, fields: "id,first_name,last_name,email" }),
    getOptions: ({ users }) => users.map((user) => ({
      label: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email,
      value: user.id,
    })),
  })
  if (disabled) {
    const label = users.options.find((item) => item.value === value)?.label ?? value
    return (
      <div className="flex flex-col gap-1">
        <Label htmlFor="blog-owner" size="small">مالک نوشته</Label>
        <Input id="blog-owner" disabled value={label} />
      </div>
    )
  }
  if (!canRead || users.isError) {
    return <EditorialField label="مالک نوشته (شناسهٔ کاربر)" ltr value={value} onChange={onChange} />
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="blog-owner" size="small">مالک نوشته</Label>
      <Combobox id="blog-owner" value={value} onChange={(id) => id && onChange(id)}
        options={users.options} searchValue={users.searchValue} onSearchValueChange={users.onSearchValueChange}
        fetchNextPage={users.fetchNextPage} isFetchingNextPage={users.isFetchingNextPage} />
    </div>
  )
}

export function Products({
  ids,
  disabled,
  onChange,
}: {
  ids: string[]
  disabled?: boolean
  onChange: (ids: string[]) => void
}) {
  const products = useComboboxData({
    queryKey: ["blog-products"], defaultValue: ids.length ? ids : undefined,
    queryFn: (params) => sdk.admin.product.list({ ...params, fields: "id,title" }),
    getOptions: ({ products }) => products.map(({ id, title }) => ({ value: id, label: title })),
  })
  function move(index: number, step: number) {
    if (disabled) return
    const reordered = [...ids]
    reordered.splice(index + step, 0, ...reordered.splice(index, 1))
    onChange(reordered)
  }
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="blog-products">کالاهای مرتبط</Label>
      {!disabled && (
        <Combobox id="blog-products" value={ids} options={products.options} placeholder="جست‌وجوی کالا"
          onChange={(values) => {
            if (values && values.length > 40) return toast.error("حداکثر ۴۰ کالا انتخاب کنید.")
            onChange(values ?? [])
          }}
          searchValue={products.searchValue} onSearchValueChange={products.onSearchValueChange}
          fetchNextPage={products.fetchNextPage} isFetchingNextPage={products.isFetchingNextPage} />
      )}
      {products.isError && <p role="alert">دریافت کالاها ممکن نشد.</p>}
      <ol className="flex flex-col gap-2">
        {ids.map((id, index) => {
          const name = products.options.find((item) => item.value === id)?.label ?? id
          return (
            <li className="flex flex-wrap items-center gap-1" key={id}>
              <span className="min-w-0 flex-1 truncate" dir="auto">{name}</span>
              <Button type="button" size="small" variant="secondary" disabled={disabled || !index} aria-label={`بالا بردن ${name}`} onClick={() => move(index, -1)}>بالا</Button>
              <Button type="button" size="small" variant="secondary" disabled={disabled || index === ids.length - 1} aria-label={`پایین بردن ${name}`} onClick={() => move(index, 1)}>پایین</Button>
              <Button type="button" size="small" variant="transparent" disabled={disabled} aria-label={`حذف ${name}`} onClick={() => onChange(ids.filter((item) => item !== id))}>حذف</Button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function EditorTerms({ kind, ids, canCreate, disabled, onChange, onPending }: {
  kind: HttpTypes.BlogTermKind
  ids: string[]
  canCreate: boolean
  disabled?: boolean
  onChange: (change: (current: string[]) => string[]) => void
  onPending: (delta: number) => void
}) {
  const { terms, isPending, error, refetch } = useAllBlogTerms(kind)
  const create = useCreateBlogTerm(kind)
  const [name, setName] = useState("")
  const [parent, setParent] = useState("")
  const categories = kind === "categories"
  if (isPending) return <p role="status">در حال دریافت…</p>
  if (error) return <p role="alert">دریافت {categories ? "دسته‌ها" : "برچسب‌ها"} ممکن نشد. <Button type="button" variant="secondary" onClick={() => refetch()}>تلاش دوباره</Button></p>

  function toggle(id: string) {
    if (disabled) return
    onChange((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  }

  async function add(names: string[]) {
    const pending = names.map((value) => value.trim()).filter(Boolean)
    const added = new Map<string, string>()
    if (!pending.length) return
    onPending(1)
    try {
      while (pending.length) {
        const name = pending[0]
        const key = blogSlug(name)
        const existing = !categories && terms.find((term) => blogSlug(term.name) === key)
        if (existing) added.set(key, existing.id)
        else if (!added.has(key)) {
          if (!canCreate) throw new Error("از برچسب‌های موجود انتخاب کنید.")
          const { term } = await create.mutateAsync({ name, ...(categories && parent && { parent_id: parent }) })
          added.set(key, term.id)
        }
        pending.shift()
      }
    } catch (error) {
      setName((value) => [...pending, value].filter(Boolean).join("، "))
      toast.error(error instanceof Error ? error.message : "ایجاد انجام نشد.")
    } finally {
      if (added.size) onChange((current) => Array.from(new Set([...current, ...added.values()])))
      onPending(-1)
    }
  }

  function commit(value: string) {
    const parts = categories ? [value, ""] : value.split(/[،,]/)
    setName(parts.pop() ?? "")
    void add(parts)
  }

  if (categories) {
    const children = new Map<string | null, HttpTypes.BlogTerm[]>()
    for (const term of terms) {
      const siblings = children.get(term.parent_id) ?? []
      siblings.push(term)
      children.set(term.parent_id, siblings)
    }
    const branch = (parent: string | null): React.ReactNode => (
      <ul className={parent ? "border-s ps-4" : ""}>
        {children.get(parent)?.map((term) => (
          <li key={term.id}>
            <label className="flex cursor-pointer items-center gap-2 py-1">
              <input type="checkbox" disabled={disabled} checked={ids.includes(term.id)} onChange={() => toggle(term.id)} />
              {term.name}{term.is_default && " (پیش‌فرض)"}
            </label>
            {children.has(term.id) && branch(term.id)}
          </li>
        ))}
      </ul>
    )
    return (
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="txt-small-plus">دسته‌ها</legend>
        <div className="max-h-60 overflow-auto">{branch(null)}</div>
        {!ids.length && <Text size="xsmall" className="text-ui-fg-subtle">در زمان انتشار یا زمان‌بندی دستهٔ پیش‌فرض ثبت می‌شود.</Text>}
        {!disabled && canCreate && <PermissionGuard permission="blog_taxonomy:update">
          <details>
            <summary className="text-ui-fg-interactive cursor-pointer">افزودن دسته</summary>
            <div className="mt-2 flex flex-col gap-2">
              <EditorialField label="نام دسته" value={name} onChange={setName} />
              <select aria-label="دستهٔ والد" className="bg-ui-bg-field rounded-md border p-2" value={parent} onChange={(event) => setParent(event.target.value)}>
                <option value="">بدون والد</option>
                {terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
              </select>
              <Button type="button" variant="secondary" disabled={!name.trim() || create.isPending} onClick={() => commit(name)}>ایجاد دسته</Button>
            </div>
          </details>
        </PermissionGuard>}
      </fieldset>
    )
  }

  const suggestions = terms.filter((term) => !ids.includes(term.id) && blogSlug(term.name).includes(blogSlug(name))).slice(0, 8)
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="blog-tag">برچسب</Label>
      <div className="flex flex-wrap gap-1">
        {ids.map((id) => {
          const label = terms.find((term) => term.id === id)?.name ?? id
          return <Button key={id} type="button" variant="secondary" size="small" disabled={disabled} aria-label={`حذف برچسب ${label}`} onClick={() => toggle(id)}>{label} ×</Button>
        })}
      </div>
      {!disabled && (
        <>
          <div className="flex items-center gap-2">
            <Input id="blog-tag" value={name} placeholder="جست‌وجوی برچسب" onChange={(event) => commit(event.target.value)}
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && ["Enter", ",", "،"].includes(event.key)) {
                  event.preventDefault()
                  commit(name + ",")
                }
              }} />
            <Button type="button" variant="secondary" disabled={!name.trim()} onClick={() => commit(name + ",")}>افزودن</Button>
          </div>
          {canCreate && <Text size="xsmall" className="text-ui-fg-subtle">برای ساخت برچسب، Enter یا ویرگول بزنید.</Text>}
          <div className="flex flex-wrap gap-1">
            {suggestions.map((term) => <Button key={term.id} type="button" size="small" variant="transparent" onClick={() => { toggle(term.id); setName("") }}>{term.name}</Button>)}
          </div>
        </>
      )}
    </div>
  )
}
