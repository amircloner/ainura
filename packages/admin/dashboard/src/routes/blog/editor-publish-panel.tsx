import type { HttpTypes } from "@medusajs/types"
import {
  Button,
  Container,
  Heading,
  Input,
  Label,
  Text,
  toast,
} from "@medusajs/ui"
import { useState } from "react"
import { Link } from "react-router-dom"
import { formatBlogDate } from "./common"
import { scheduleInstant } from "./editor-document"

export type ActionConfirm = { title: string; description: string }

export function EditorPublishPanel({
  post,
  access,
  canEdit,
  canPublish,
  busy,
  previewLoading,
  onSave,
  onPreview,
  onAction,
}: {
  post?: HttpTypes.AdminBlogPost
  access: HttpTypes.AdminBlogAccess
  canEdit: boolean
  canPublish: boolean
  busy: boolean
  previewLoading: boolean
  onSave: () => void
  onPreview: () => void
  onAction: (
    kind: HttpTypes.AdminBlogAction,
    extra?: Partial<HttpTypes.AdminBlogActionPayload>,
    confirm?: ActionConfirm
  ) => void
}) {
  const [scheduleAt, setScheduleAt] = useState("")
  const live = Boolean(post && (post.published_id || post.scheduled_id))

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">انتشار و ذخیره</Heading>
      {post?.published_at && (
        <Text size="xsmall" className="text-ui-fg-subtle">
          منتشرشده: {formatBlogDate(post.published_at)} (تهران)
        </Text>
      )}
      {post?.scheduled_at && (
        <Text size="xsmall" className="text-ui-fg-subtle">
          زمان‌بندی‌شده برای: {formatBlogDate(post.scheduled_at)} (تهران)
        </Text>
      )}
      {canEdit && (
        <Button type="button" disabled={busy} onClick={onSave}>
          ذخیرهٔ پیش‌نویس
        </Button>
      )}
      {post && (
        <Button
          type="button"
          variant="secondary"
          disabled={previewLoading}
          onClick={onPreview}
        >
          پیش‌نمایش خصوصی
        </Button>
      )}
      {canPublish && post && (
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              onAction(
                "publish",
                {
                  revision_id: post.draft.id,
                  ...(post.scheduled_id && { replace: true }),
                },
                post.scheduled_id
                  ? {
                      title: "جایگزینی برنامهٔ انتشار",
                      description:
                        "برنامهٔ زمان‌بندی‌شدهٔ فعلی لغو و این نسخه فوراً منتشر شود؟",
                    }
                  : undefined
              )
            }
          >
            انتشار فوری
          </Button>
          <div className="flex flex-col gap-2 border-t pt-3">
            <Label htmlFor="blog-schedule-at" size="small">
              زمان انتشار به وقت تهران
            </Label>
            <Input
              id="blog-schedule-at"
              type="datetime-local"
              dir="ltr"
              value={scheduleAt}
              onChange={(event) => setScheduleAt(event.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !scheduleAt}
              onClick={() => {
                const instant = scheduleInstant(scheduleAt)
                if (!instant) {
                  toast.error("زمان واردشده معتبر نیست.")
                  return
                }
                onAction(
                  "schedule",
                  {
                    revision_id: post.draft.id,
                    scheduled_at: instant,
                    ...(post.scheduled_id && { replace: true }),
                  },
                  post.scheduled_id
                    ? {
                        title: "تغییر برنامهٔ انتشار",
                        description:
                          "نسخهٔ زمان‌بندی‌شدهٔ قبلی با این برنامه جایگزین شود؟",
                      }
                    : undefined
                )
              }}
            >
              زمان‌بندی
            </Button>
          </div>
          {post.scheduled_id && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                onAction(
                  "cancel-schedule",
                  {},
                  {
                    title: "لغو زمان‌بندی",
                    description: "برنامهٔ انتشار آینده لغو شود؟",
                  }
                )
              }
            >
              لغو زمان‌بندی
            </Button>
          )}
          {post.published_id && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                onAction(
                  "unpublish",
                  {},
                  {
                    title: "لغو انتشار",
                    description:
                      "نسخهٔ عمومی و برنامهٔ زمان‌بندی‌شده هر دو غیرفعال شوند؟",
                  }
                )
              }
            >
              لغو انتشار
            </Button>
          )}
        </>
      )}
      {post && !post.trashed && access.delete && (!live || canPublish) && (
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={() =>
            onAction(
              "trash",
              {},
              {
                title: "انتقال به زباله‌دان",
                description:
                  "نوشته از دسترس عمومی خارج و زمان‌بندی آن لغو شود؟",
              }
            )
          }
        >
          انتقال به زباله‌دان
        </Button>
      )}
      {post?.trashed && access.update && (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            onAction(
              "restore",
              {},
              {
                title: "بازیابی از زباله‌دان",
                description: "نوشته فقط به‌صورت پیش‌نویس بازیابی شود؟",
              }
            )
          }
        >
          بازیابی
        </Button>
      )}
      {post && access.comments && (
        <Button variant="transparent" asChild>
          <Link to={`/blog/comments?post_id=${encodeURIComponent(post.id)}`}>
            مدیریت دیدگاه‌های این نوشته
          </Link>
        </Button>
      )}
    </Container>
  )
}
