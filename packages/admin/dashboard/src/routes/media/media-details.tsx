import { Eye } from "@medusajs/icons"
import type { HttpTypes } from "@medusajs/types"
import {
  Button,
  FocusModal,
  IconButton,
  Input,
  Textarea,
  toast,
} from "@medusajs/ui"
import copy from "copy-to-clipboard"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useMedia, useUpdateMedia } from "../../hooks/api/media"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"
import { formatFileSize } from "../../lib/format-file-size"

type Props = {
  item: HttpTypes.AdminMedia
  onSaved: (item: HttpTypes.AdminMedia) => void
}

export function MediaDetails({ item, onSaved }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <FocusModal open={open} onOpenChange={setOpen}>
      <FocusModal.Trigger asChild>
        <IconButton
          type="button"
          size="small"
          className="absolute end-2 top-2"
          aria-label={t("mediaLibrary.preview", { name: item.filename })}
        >
          <Eye />
        </IconButton>
      </FocusModal.Trigger>
      <FocusModal.Content
        dir={i18n.dir()}
        className="z-50 max-h-[78vh] w-[min(calc(100%-2rem),46rem)]"
        overlayProps={{ className: "z-50" }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
          <FocusModal.Title className="txt-medium-plus truncate">
            <bdi>{item.filename}</bdi>
          </FocusModal.Title>
          <FocusModal.Close asChild>
            <Button type="button" size="small" variant="secondary">
              {t("actions.close")}
            </Button>
          </FocusModal.Close>
        </div>
        <FocusModal.Body className="grid min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="bg-ui-bg-subtle flex min-h-48 min-w-0 items-center justify-center rounded-lg">
            <Preview item={item} />
          </div>
          <div className="flex min-w-0 flex-col gap-3 text-sm">
            <FocusModal.Description className="text-ui-fg-subtle">
              <bdi>
                {item.mime_type} · {formatFileSize(item.size)}
              </bdi>{" "}
              · {new Date(item.created_at).toLocaleDateString(i18n.language)}
            </FocusModal.Description>
            <div className="flex items-center gap-2">
              <Input
                aria-label={t("mediaLibrary.copy")}
                dir="ltr"
                value={item.url}
                readOnly
                onFocus={(e) => e.target.select()}
              />
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={async () => {
                  if (await copy(item.url)) toast.success(t("actions.copied"))
                  else toast.error(t("general.error"))
                }}
              >
                {t("mediaLibrary.copy")}
              </Button>
            </div>
            <Details
              item={item}
              onSaved={(updated) => {
                onSaved(updated)
                setOpen(false)
              }}
            />
          </div>
        </FocusModal.Body>
      </FocusModal.Content>
    </FocusModal>
  )
}

function Preview({ item }: Pick<Props, "item">) {
  const { t } = useTranslation()
  switch (item.kind) {
    case "image":
      return (
        <img
          src={item.url}
          alt={item.alt || item.filename}
          className="max-h-[56dvh] object-contain"
        />
      )
    case "video":
      return (
        <video
          src={item.url}
          aria-label={item.filename}
          controls
          preload="metadata"
          playsInline
          className="max-h-[56dvh] w-full"
        />
      )
    case "audio":
      return (
        <audio
          src={item.url}
          aria-label={item.filename}
          controls
          preload="metadata"
          className="w-full max-w-md"
        />
      )
    case "pdf":
      return (
        <object
          data={item.url}
          type="application/pdf"
          aria-label={item.filename}
          className="h-[65dvh] w-full"
        >
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            {t("general.open")}
          </a>
        </object>
      )
  }
}

function Details({ item, onSaved }: Props) {
  const { t } = useTranslation()
  const { media, usage = [], error, refetch } = useMedia(item.id)
  if (error)
    return (
      <div role="alert">
        {error.message}
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => refetch()}
        >
          {t("mediaLibrary.retry")}
        </Button>
      </div>
    )
  if (!media) return <p role="status">{t("mediaLibrary.loading")}</p>
  return (
    <>
      <Metadata item={media} onSaved={onSaved} />
      <h3 className="txt-small-plus border-t pt-3">
        {t("mediaLibrary.usage")}
      </h3>
      {usage.length ? (
        <ul className="break-words">
          {usage.map(({ resource, id, label }) => (
            <li key={`${resource}:${id}:${label}`}>
              <bdi>{label}</bdi>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ui-fg-subtle">{t("mediaLibrary.noUsage")}</p>
      )}
    </>
  )
}

function Metadata({ item, onSaved }: Props) {
  const { t } = useTranslation()
  const { canUpdate } = useResourcePermissions("file")
  const update = useUpdateMedia(item.id)
  const [title, setTitle] = useState(item.title)
  const [alt, setAlt] = useState(item.alt)
  const [description, setDescription] = useState(item.description)
  const [text, setText] = useState(item.tags.join(", "))
  const tags = text
    .split(/[,،]/)
    .map((tag) => tag.trim())
    .filter(Boolean)
  const invalid = tags.length > 20 || tags.some((tag) => tag.length > 50)
  const editable = canUpdate && !item.trashed_at

  return (
    <fieldset
      className="flex min-w-0 flex-col gap-3"
      disabled={!editable || update.isPending}
    >
      <label>
        {t("mediaLibrary.title")}
        <Input
          maxLength={240}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {item.kind === "image" && (
        <label>
          {t("mediaLibrary.alt")}
          <Input
            maxLength={240}
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
          />
        </label>
      )}
      <label>
        {t("mediaLibrary.description")}
        <Textarea
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label>
        {t("mediaLibrary.tags")}
        <Input
          value={text}
          aria-invalid={invalid}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {invalid && (
        <p role="alert" className="text-ui-fg-error">
          {t("mediaLibrary.tagLimit")}
        </p>
      )}
      {update.error && (
        <p role="alert" className="text-ui-fg-error">
          {update.error.message}
        </p>
      )}
      {editable && (
        <Button
          type="button"
          size="small"
          disabled={invalid}
          isLoading={update.isPending}
          onClick={() =>
            update.mutate(
              { title, alt, description, tags },
              { onSuccess: ({ media }) => onSaved(media) }
            )
          }
        >
          {t("actions.save")}
        </Button>
      )}
    </fieldset>
  )
}
