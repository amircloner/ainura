import type { HttpTypes } from "@medusajs/types"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useState } from "react"
import { Link } from "react-router-dom"
import { useBlogComments, useModerateBlogComment } from "../../hooks/api/blog"
import {
  BlogSearch,
  formatBlogDate,
  PageControls,
  selectClass,
  useBlogFilters,
} from "./common"

const statuses = [
  ["pending", "در انتظار تأیید", "orange"],
  ["approved", "تأییدشده", "green"],
  ["rejected", "ردشده", "red"],
] as const

function statusMeta(status: HttpTypes.AdminBlogComment["status"]) {
  return statuses.find(([key]) => key === status) ?? statuses[0]
}

export function Component() {
  const { get, set, query } = useBlogFilters()
  const status = statuses.find(([key]) => key === get("status"))?.[0]
  const postId = get("post_id")
  const comments = useBlogComments({ ...query, status, post_id: postId })
  const moderate = useModerateBlogComment()
  const [replyOpen, setReplyOpen] = useState<string | null>(null)
  const [replyText, setReplyText] = useState("")

  function decide(id: string, nextStatus: "approved" | "rejected") {
    moderate.mutate(
      { id, body: { status: nextStatus } },
      {
        onSuccess: () => toast.success("وضعیت دیدگاه به‌روزرسانی شد."),
        onError: (err) => toast.error(err.message),
      }
    )
  }

  function submitReply(id: string) {
    const body = replyText.trim()
    if (!body) {
      return
    }
    moderate.mutate(
      { id, body: { body } },
      {
        onSuccess: () => {
          toast.success("پاسخ ثبت شد.")
          setReplyText("")
          setReplyOpen(null)
        },
        onError: (err) => toast.error(err.message),
      }
    )
  }

  return (
    <Container className="flex flex-col gap-4">
      <Heading>دیدگاه‌ها</Heading>
      <BlogSearch label="جست‌وجو در متن دیدگاه‌ها" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <select
          aria-label="وضعیت دیدگاه"
          className={selectClass}
          value={status ?? ""}
          onChange={(event) => set("status", event.target.value)}
        >
          <option value="">همهٔ وضعیت‌ها</option>
          {statuses.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            set(
              "post_id",
              String(new FormData(event.currentTarget).get("post_id")).trim()
            )
          }}
        >
          <Input
            key={postId}
            name="post_id"
            aria-label="شناسهٔ نوشته"
            placeholder="شناسهٔ نوشته"
            defaultValue={postId}
          />
          {postId && (
            <Button
              type="button"
              variant="transparent"
              onClick={() => set("post_id")}
            >
              پاک کردن
            </Button>
          )}
        </form>
      </div>

      {comments.comments?.map((comment) => {
        const [, label, color] = statusMeta(comment.status)
        return (
          <article
            key={comment.id}
            className="flex flex-col gap-3 border-t pt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="txt-small-plus">{comment.author_name}</span>
                <Badge color={color}>{label}</Badge>
                <span className="txt-xsmall text-ui-fg-subtle">
                  {formatBlogDate(comment.created_at)} (تهران)
                </span>
              </div>
              <Button variant="transparent" size="small" asChild>
                <Link to={`/blog/${encodeURIComponent(comment.post_id)}`}>
                  مشاهدهٔ نوشته
                </Link>
              </Button>
            </div>
            <p className="txt-small leading-7 break-words whitespace-pre-wrap">
              {comment.body}
            </p>
            {comment.replies.length > 0 && (
              <ul className="border-ui-border-strong flex flex-col gap-2 border-s-2 ps-4">
                {comment.replies.map((reply) => (
                  <li key={reply.id}>
                    <p className="txt-xsmall text-ui-fg-subtle">
                      {reply.author_name} · {formatBlogDate(reply.created_at)}
                    </p>
                    <p className="txt-small break-words whitespace-pre-wrap">
                      {reply.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              {comment.status !== "approved" && (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={moderate.isPending}
                  onClick={() => decide(comment.id, "approved")}
                >
                  تأیید
                </Button>
              )}
              {comment.status !== "rejected" && (
                <Button
                  type="button"
                  size="small"
                  variant="danger"
                  disabled={moderate.isPending}
                  onClick={() => decide(comment.id, "rejected")}
                >
                  رد
                </Button>
              )}
              {comment.status === "approved" && (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => {
                    setReplyOpen(replyOpen === comment.id ? null : comment.id)
                    setReplyText("")
                  }}
                >
                  پاسخ
                </Button>
              )}
            </div>
            {replyOpen === comment.id && (
              <div className="flex flex-col gap-2">
                <Textarea
                  aria-label="متن پاسخ"
                  rows={3}
                  maxLength={2000}
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="small"
                    disabled={moderate.isPending || !replyText.trim()}
                    onClick={() => submitReply(comment.id)}
                  >
                    ارسال پاسخ
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    onClick={() => setReplyOpen(null)}
                  >
                    انصراف
                  </Button>
                </div>
              </div>
            )}
          </article>
        )
      })}
      <PageControls {...comments} />
    </Container>
  )
}
