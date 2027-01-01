import type { HttpTypes } from "@medusajs/types"
import { Button, Heading } from "@medusajs/ui"
import { useState } from "react"
import { useBlogRevisions } from "../../hooks/api/blog"
import { formatBlogDate } from "./common"

const PAGE_SIZE = 20

export function EditorRevisions({
  post,
  canEdit,
  busy,
  onRestore,
}: {
  post: HttpTypes.AdminBlogPost
  canEdit: boolean
  busy: boolean
  onRestore: (revisionId: string) => void
}) {
  const [offset, setOffset] = useState(0)
  const { revisions = [], count = 0 } = useBlogRevisions(
    post.id,
    { limit: PAGE_SIZE, offset },
    true
  )
  if (!revisions.length && offset === 0) {
    return null
  }
  const hasPrev = offset > 0
  const hasNext = offset + PAGE_SIZE < count

  return (
    <section className="flex flex-col gap-3 border-t pt-4">
      <Heading level="h2">تاریخچهٔ نسخه‌ها</Heading>
      <ul className="flex flex-col gap-2">
        {revisions.map((revision) => (
          <li
            key={revision.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
          >
            <div className="min-w-0">
              <p className="txt-small-plus break-words">
                {revision.title || "بدون عنوان"}
              </p>
              <p className="txt-xsmall text-ui-fg-subtle">
                {formatBlogDate(revision.created_at)} (تهران)
                {revision.id === post.published_id && " · منتشرشده"}
                {revision.id === post.scheduled_id && " · زمان‌بندی‌شده"}
                {revision.id === post.draft.id && " · پیش‌نویس فعلی"}
              </p>
            </div>
            {canEdit && revision.id !== post.draft.id && (
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={busy}
                onClick={() => onRestore(revision.id)}
              >
                بازیابی به‌عنوان پیش‌نویس
              </Button>
            )}
          </li>
        ))}
      </ul>
      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={!hasPrev}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          >
            قبلی
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={!hasNext}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            بعدی
          </Button>
        </div>
      )}
    </section>
  )
}
