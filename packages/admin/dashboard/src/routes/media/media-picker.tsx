import { Images } from "@medusajs/icons"
import type { HttpTypes } from "@medusajs/types"
import { Button, FocusModal } from "@medusajs/ui"
import { lazy, Suspense, useState } from "react"
import { useTranslation } from "react-i18next"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"

const MediaBrowser = lazy(() => import("./media-browser"))

export type MediaPickerProps = {
  multiple?: boolean
  acceptedTypes?: string[]
  onSelect: (items: HttpTypes.AdminMedia[]) => void
}

export const MediaPicker = ({ onSelect, ...props }: MediaPickerProps) => {
  const { t, i18n } = useTranslation()
  const { canRead, canCreate, isLoading } = useResourcePermissions("file")
  const [open, setOpen] = useState(false)
  if (isLoading || !canRead) return null

  return (
    <FocusModal open={open} onOpenChange={setOpen}>
      <FocusModal.Trigger asChild>
        <Button
          type="button"
          size="small"
          variant="secondary"
          onKeyDown={(e) => {
            if (e.key === "Enter") e.stopPropagation()
          }}
        >
          <Images />
          {t(canCreate ? "mediaLibrary.uploadOrPick" : "mediaLibrary.pick")}
        </Button>
      </FocusModal.Trigger>
      <FocusModal.Content
        dir={i18n.dir()}
        className="z-50 h-[min(78vh,40rem)] w-[min(calc(100%-2rem),48rem)]"
        overlayProps={{ className: "z-50" }}
        onKeyDown={(event) => event.stopPropagation()}
        aria-describedby={undefined}
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
          <FocusModal.Title className="txt-medium-plus">
            {t("mediaLibrary.pick")}
          </FocusModal.Title>
          <FocusModal.Close asChild>
            <Button type="button" size="small" variant="secondary">
              {t("actions.cancel")}
            </Button>
          </FocusModal.Close>
        </div>
        <Suspense
          fallback={
            <p role="status" className="p-6">
              {t("mediaLibrary.loading")}
            </p>
          }
        >
          <MediaBrowser
            {...props}
            onSelect={(items) => {
              onSelect(items)
              setOpen(false)
            }}
          />
        </Suspense>
      </FocusModal.Content>
    </FocusModal>
  )
}
