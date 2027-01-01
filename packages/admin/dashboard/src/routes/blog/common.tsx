import type { HttpTypes } from "@medusajs/types"
import { Badge, Button, Input } from "@medusajs/ui"
import { useSearchParams } from "react-router-dom"

const tehran = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

export const formatBlogDate = (iso: string) => tehran.format(new Date(iso))

export function PostStatus({ post }: { post: HttpTypes.AdminBlogPost }) {
  if (post.trashed) return <Badge color="red">زباله‌دان</Badge>
  const active = post.published_id ?? post.scheduled_id
  return (
    <span className="flex flex-wrap gap-1">
      {!active && <Badge>پیش‌نویس</Badge>}
      {post.published_id && <Badge color="green">عمومی</Badge>}
      {post.scheduled_id && <Badge color="blue">زمان‌بندی‌شده</Badge>}
      {active && active !== post.draft.id && <Badge color="orange">تغییر منتشرنشده</Badge>}
    </span>
  )
}

export const selectClass = "txt-small h-8 min-w-0 rounded-md bg-ui-bg-field px-2 shadow-borders-base focus-visible:outline-ui-border-interactive"

export function useBlogFilters() {
  const [params, setParams] = useSearchParams()
  const offset = Number(params.get("offset"))
  const get = (name: string) => params.get(name)?.trim() || undefined
  const set = (name: string, value?: string) => {
    const next = new URLSearchParams(params)
    next.delete("offset")
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next)
  }
  const query = {
    q: get("q")?.slice(0, 240),
    limit: 20,
    offset: Number.isInteger(offset) && offset > 0 && offset <= 2147483647 ? offset : 0,
  }
  return { get, set, query }
}

export function BlogSearch({ label }: { label: string }) {
  const { query, set } = useBlogFilters()
  return (
    <form className="flex min-w-0 gap-2" role="search" onSubmit={(event) => {
      event.preventDefault()
      set("q", String(new FormData(event.currentTarget).get("q")).trim())
    }}>
      <Input key={query.q} type="search" aria-label={label} placeholder={label} name="q" maxLength={240} defaultValue={query.q} />
      <Button variant="secondary" type="submit">جست‌وجو</Button>
      {query.q && <Button variant="transparent" type="button" onClick={() => set("q")}>پاک کردن</Button>}
    </form>
  )
}

export function PageControls({ count, error, refetch }: {
  count?: number
  error: Error | null
  refetch: () => void
}) {
  const { query: { offset, limit }, set } = useBlogFilters()
  if (error) return (
    <div role="alert" className="flex items-center gap-2">
      دریافت فهرست ممکن نشد.
      <Button variant="secondary" onClick={() => refetch()}>تلاش دوباره</Button>
    </div>
  )
  if (count === undefined) return <p role="status">در حال دریافت…</p>
  return (
    <div className="txt-small flex flex-wrap items-center gap-2 text-ui-fg-subtle">
      <span className="me-auto" role="status">
        {count > offset ? `${(offset + 1).toLocaleString("fa")} تا ${Math.min(count, offset + limit).toLocaleString("fa")} از ${count.toLocaleString("fa")}` : "موردی پیدا نشد."}
      </span>
      {(offset > 0 || count > limit) && <>
        <Button variant="secondary" disabled={!offset} onClick={() => set("offset", String(Math.max(0, offset - limit)))}>قبلی</Button>
        <Button variant="secondary" disabled={offset + limit >= count} onClick={() => set("offset", String(offset + limit))}>بعدی</Button>
      </>}
    </div>
  )
}
