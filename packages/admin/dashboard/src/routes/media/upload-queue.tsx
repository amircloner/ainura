import { ArrowUpTray } from "@medusajs/icons"
import type { HttpTypes } from "@medusajs/types"
import { Button, toast } from "@medusajs/ui"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { type MediaUpload, useUploadMedia } from "../../hooks/api/media"

export const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]
const LIMITS: Record<string, number> = {
  "video/mp4": 256,
  "audio/mpeg": 64,
  "application/pdf": 32,
}
const ALL_TYPES = [...IMAGE_TYPES, ...Object.keys(LIMITS)]

type Props = {
  folder: string
  types?: string[]
  multiple: boolean
  onUploaded: (items: HttpTypes.AdminMedia[]) => void
}

export function UploadQueue({
  folder,
  types = ALL_TYPES,
  multiple,
  onUploaded,
}: Props) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [jobs, setJobs] = useState<MediaUpload[]>([])
  const upload = useUploadMedia((job) => {
    setJobs((current) =>
      current.map((j) => (j.request === job.request ? job : j))
    )
  })
  const completed = jobs.filter(
    (j) => j.status !== "queued" && j.status !== "uploading"
  ).length

  function enqueue(files: FileList) {
    if (!files.length || upload.isPending) return
    if (files.length > 100) {
      toast.error(t("mediaLibrary.queueLimit"))
      return
    }
    const batch = Array.from(files, (file): MediaUpload => {
      const valid =
        types.includes(file.type) &&
        file.size > 0 &&
        file.size <= (LIMITS[file.type] ?? 12) * 1024 ** 2
      return {
        request: {
          file,
          upload_id: crypto.randomUUID(),
          folder_id: folder || undefined,
        },
        status: valid ? "queued" : "invalidFile",
      }
    })
    setJobs(batch)
    const valid = batch.filter((j) => j.status === "queued")
    if (valid.length) upload.mutate(valid, { onSuccess: onUploaded })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        hidden
        type="file"
        ref={input}
        multiple={multiple}
        accept={types.join(",")}
        aria-label={t("mediaLibrary.upload")}
        onChange={(e) => {
          if (e.target.files) enqueue(e.target.files)
          e.target.value = ""
        }}
      />
      <Button
        type="button"
        size="small"
        disabled={upload.isPending || !types.length}
        onClick={() => input.current?.click()}
      >
        <ArrowUpTray />
        {t("mediaLibrary.upload")}
      </Button>
      {!!jobs.length && (
        <>
          <span role="status">
            {t("mediaLibrary.progress", { completed, total: jobs.length })}
          </span>
          <progress
            aria-label={t("mediaLibrary.uploading")}
            value={completed}
            max={jobs.length}
          />
          {!upload.isPending && (
            <Button
              type="button"
              variant="transparent"
              size="small"
              onClick={() => {
                setJobs([])
                upload.reset()
              }}
            >
              {t("actions.close")}
            </Button>
          )}
          <ul className="bg-ui-bg-subtle max-h-40 w-full overflow-y-auto rounded-md p-2">
            {jobs.map(({ request, status, error }) => (
              <li
                key={request.upload_id}
                className="flex flex-wrap items-center gap-2 p-1"
              >
                <bdi className="min-w-0 flex-1 truncate">
                  {request.file.name}
                </bdi>
                {status === "failed" ? (
                  <>
                    <span className="text-ui-fg-error break-words">
                      {error}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="small"
                      disabled={upload.isPending}
                      onClick={() =>
                        upload.mutate([{ request, status: "queued" }], {
                          onSuccess: onUploaded,
                        })
                      }
                    >
                      {t("mediaLibrary.retry")}
                    </Button>
                  </>
                ) : (
                  <span>{t(`mediaLibrary.${status}`)}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
