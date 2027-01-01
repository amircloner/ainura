import type { HttpTypes } from "@medusajs/types"
import { Button, Input } from "@medusajs/ui"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useCreateMediaFolder, useMediaBatch } from "../../hooks/api/media"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"

export function NewFolder({ onCreate }: { onCreate: (id: string) => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState<string | null>(null)
  const create = useCreateMediaFolder()
  if (name === null)
    return (
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => setName("")}
      >
        {t("mediaLibrary.newFolder")}
      </Button>
    )
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-36">
        <Input
          autoFocus
          aria-label={t("mediaLibrary.newFolder")}
          placeholder={t("mediaLibrary.newFolder")}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button
        type="button"
        size="small"
        disabled={!name.trim()}
        isLoading={create.isPending}
        onClick={() =>
          create.mutate(name.trim(), {
            onSuccess: ({ folder }) => {
              setName(null)
              onCreate(folder.id)
            },
          })
        }
      >
        {t("actions.create")}
      </Button>
      <Button
        type="button"
        size="small"
        variant="transparent"
        disabled={create.isPending}
        onClick={() => {
          create.reset()
          setName(null)
        }}
      >
        {t("actions.cancel")}
      </Button>
      {create.error && (
        <p role="alert" className="text-ui-fg-error">
          {create.error.message}
        </p>
      )}
    </div>
  )
}

type Props = {
  trash: boolean
  folders: HttpTypes.AdminMediaFolder[]
  selected: HttpTypes.AdminMedia[]
  onComplete: () => void
}

export function BatchActions({ trash, folders, selected, onComplete }: Props) {
  const { t } = useTranslation()
  const { canUpdate, canDelete } = useResourcePermissions("file")
  const batch = useMediaBatch()
  const [destination, setDestination] = useState("")
  const [files, setFiles] = useState<HttpTypes.AdminMedia[]>([])

  function run(action: HttpTypes.AdminMediaBatch["action"]) {
    if (!selected.length || selected.length > 100 || batch.isPending) return
    setFiles(selected)
    batch.mutate(
      {
        action,
        ids: selected.map(({ id }) => id),
        ...(action === "move" && { folder_id: destination || null }),
      },
      { onSuccess: onComplete }
    )
  }

  return (
    <>
      {!!selected.length && (
        <>
          <span role="status">
            {t("general.countSelected", { count: selected.length })}
          </span>
          {canUpdate && !trash && (
            <>
              <select
                aria-label={t("mediaLibrary.destination")}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="bg-ui-bg-field shadow-borders-base h-8 max-w-full rounded-md px-2"
              >
                <option value="">{t("mediaLibrary.noFolder")}</option>
                {folders.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={batch.isPending}
                onClick={() => run("move")}
              >
                {t("mediaLibrary.move")}
              </Button>
            </>
          )}
          {canDelete && !trash && (
            <Button
              type="button"
              size="small"
              variant="danger"
              disabled={batch.isPending}
              onClick={() => run("trash")}
            >
              {t("mediaLibrary.toTrash")}
            </Button>
          )}
          {canUpdate && trash && (
            <Button
              type="button"
              size="small"
              disabled={batch.isPending}
              onClick={() => run("restore")}
            >
              {t("mediaLibrary.restore")}
            </Button>
          )}
        </>
      )}
      {batch.error && (
        <p role="alert" className="text-ui-fg-error">
          {batch.error.message}
        </p>
      )}
      {batch.data && (
        <div className="bg-ui-bg-subtle flex w-full items-start justify-between gap-2 rounded-md p-2">
          <ul
            aria-live="polite"
            className="max-h-40 min-w-0 overflow-y-auto break-words"
          >
            {batch.data.results.map(({ id, status }) => (
              <li key={id}>
                <bdi>{files.find((item) => item.id === id)?.filename}</bdi>:{" "}
                <span>{t(`mediaLibrary.${status}`)}</span>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            size="small"
            variant="transparent"
            onClick={() => batch.reset()}
          >
            {t("actions.close")}
          </Button>
        </div>
      )}
    </>
  )
}
