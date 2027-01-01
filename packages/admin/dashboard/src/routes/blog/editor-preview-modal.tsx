import type { HttpTypes } from "@medusajs/types"
import { Button, Heading } from "@medusajs/ui"
import { Article } from "./editor-body"

export function EditorPreviewModal({
  preview,
  onClose,
}: {
  preview: HttpTypes.AdminBlogPost
  onClose: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="پیش‌نمایش خصوصی"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="bg-ui-bg-base shadow-elevation-modal max-h-[90vh] w-full max-w-3xl overflow-auto rounded-lg p-6">
        <div className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
          <Heading level="h2">پیش‌نمایش خصوصی (ذخیره‌شده)</Heading>
          <Button type="button" variant="secondary" onClick={onClose}>
            بستن
          </Button>
        </div>
        <Article draft={preview.draft} />
      </div>
    </div>
  )
}
