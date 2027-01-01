import type { HttpTypes } from "@medusajs/types"
import { Button, Container, Heading, Input, toast, usePrompt } from "@medusajs/ui"
import { Link } from "react-router-dom"
import { Combobox } from "../../components/inputs/combobox"
import { useAllBlogTerms, useBlogAccess, useBlogAction, useBlogPosts } from "../../hooks/api/blog"
import { useComboboxData } from "../../hooks/use-combobox-data"
import { sdk } from "../../lib/client"
import { usePermissions } from "../../providers/permissions-provider"
import { BlogSearch, formatBlogDate, PageControls, PostStatus, selectClass, useBlogFilters } from "./common"

const states = [
  ["draft", "پیش‌نویس"], ["published", "عمومی"], ["changed", "تغییر منتشرنشده"],
  ["scheduled", "زمان‌بندی‌شده"], ["trash", "زباله‌دان"],
] as const

export function Component() {
  const { access } = useBlogAccess()
  const { get, set, query } = useBlogFilters()
  const status = states.find(([value]) => value === get("status"))?.[0]
  const posts = useBlogPosts({
    ...query, status,
    owner_id: access?.any ? get("owner_id") : undefined,
    category_id: get("category_id"),
    tag_id: get("tag_id"),
  })
  return (
    <Container className="flex flex-col gap-4">
      <Heading>نوشته‌ها</Heading>
      <BlogSearch label="جست‌وجوی نوشته‌ها" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <select className={selectClass} value={status ?? ""} aria-label="وضعیت نوشته" onChange={(e) => set("status", e.target.value)}>
          <option value="">همهٔ وضعیت‌ها</option>
          {states.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <TermFilter kind="categories" />
        <TermFilter kind="tags" />
        {access?.any && <OwnerFilter />}
      </div>
      {posts.posts?.map((post) => (
        <article className="flex flex-wrap items-center justify-between gap-3 border-t pt-4" key={post.id}>
          <div className="flex min-w-0 flex-col gap-2">
            <Link to={`/blog/${post.id}`} className="txt-medium-plus break-words hover:text-ui-fg-interactive">{post.draft.title || "بدون عنوان"}</Link>
            <PostStatus post={post} />
            <p className="txt-small break-words text-ui-fg-subtle">
              {post.draft.author_name || "بدون نام نویسنده"} · ویرایش: {formatBlogDate(post.updated_at)}
              {post.scheduled_at && ` · انتشار: ${formatBlogDate(post.scheduled_at)}`} (تهران)
            </p>
          </div>
          {access && <PostActions post={post} access={access} />}
        </article>
      ))}
      <PageControls {...posts} />
    </Container>
  )
}

function TermFilter({ kind }: { kind: HttpTypes.BlogTermKind }) {
  const { get, set } = useBlogFilters()
  const { terms, error } = useAllBlogTerms(kind)
  const [key, label] = kind === "categories" ? ["category_id", "دسته"] : ["tag_id", "برچسب"]
  const selected = get(key)
  return (
    <select aria-label={label} className={selectClass} value={selected ?? ""} onChange={(e) => set(key, e.target.value)}>
      <option value="">{error ? `خطا در دریافت ${label}‌ها` : `همهٔ ${label}‌ها`}</option>
      {selected && !terms.some((term) => term.id === selected) && <option value={selected}>{selected}</option>}
      {terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
    </select>
  )
}

function OwnerFilter() {
  const { get, set } = useBlogFilters()
  const { can } = usePermissions()
  const selected = get("owner_id")
  const readUsers = can("user", "read")
  const users = useComboboxData({
    queryKey: ["blog-authors"],
    queryFn: (params) => sdk.admin.user.list({ ...params, fields: "id,first_name,last_name,email" }),
    getOptions: ({ users }) => users.map((user) => ({
      value: user.id,
      label: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email,
    })),
    enabled: readUsers,
    selectedValue: selected,
  })
  if (!readUsers || users.isError) {
    return <form onSubmit={(e) => {
      e.preventDefault()
      set("owner_id", String(new FormData(e.currentTarget).get("owner")).trim())
    }}>
      <Input key={selected} aria-label="شناسهٔ نویسنده" placeholder="شناسهٔ نویسنده" name="owner" defaultValue={selected} />
    </form>
  }
  return <Combobox aria-label="نویسنده" placeholder="همهٔ نویسندگان" value={selected ?? ""} onChange={(value) => set("owner_id", value)} allowClear options={users.options} searchValue={users.searchValue} onSearchValueChange={users.onSearchValueChange} fetchNextPage={users.fetchNextPage} isFetchingNextPage={users.isFetchingNextPage} />
}

function PostActions({ post, access }: { post: HttpTypes.AdminBlogPost; access: HttpTypes.AdminBlogAccess }) {
  const mutation = useBlogAction(post.id)
  const prompt = usePrompt()
  const live = post.published_id || post.scheduled_id
  const publish = access.update && access.publish
  const button = (action: HttpTypes.AdminBlogAction, label: string, description: string) => (
    <Button disabled={mutation.isPending} variant="secondary" onClick={async () => {
      if (!await prompt({ title: label, description, confirmText: "تأیید", cancelText: "انصراف" })) return
      mutation.mutate({
        action, version: post.version,
        ...(action === "publish" && { revision_id: post.draft.id, replace: !!post.scheduled_id }),
      }, {
        onError: (error) => toast.error(error.message),
        onSuccess: () => toast.success("وضعیت نوشته تغییر کرد."),
      })
    }}>{label}</Button>
  )
  return (
    <div className="flex flex-wrap items-center gap-2">
      {access.comments && <Button variant="transparent" asChild><Link to={`/blog/comments?post_id=${encodeURIComponent(post.id)}`}>دیدگاه‌ها</Link></Button>}
      {post.trashed ? access.update && button("restore", "بازیابی", "نوشته به پیش‌نویس بازگردد؟") : <>
        {publish && post.published_id !== post.draft.id && button("publish", "انتشار فوری", post.scheduled_id ? "برنامهٔ انتشار قبلی لغو و پیش‌نویس فعلی منتشر شود؟" : "پیش‌نویس فعلی منتشر شود؟")}
        {publish && post.scheduled_id && button("cancel-schedule", "لغو زمان‌بندی", "انتشار زمان‌بندی‌شده لغو شود؟")}
        {publish && post.published_id && button("unpublish", "لغو انتشار", "نسخهٔ عمومی و زمان‌بندی نوشته غیرفعال شوند؟")}
        {access.delete && (!live || publish) && button("trash", "انتقال به زباله‌دان", "نوشته از دسترس خارج و هر برنامهٔ انتشار آن لغو شود؟")}
      </>}
    </div>
  )
}
