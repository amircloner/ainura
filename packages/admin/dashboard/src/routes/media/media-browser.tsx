import { CheckCircleSolid, File, GridLayout, ListBullet } from "@medusajs/icons"
import type { HttpTypes } from "@medusajs/types"
import { Button, IconButton, Input, clx } from "@medusajs/ui"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useMediaList } from "../../hooks/api/media"
import { useDebouncedSearch } from "../../hooks/use-debounced-search"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"
import { formatFileSize } from "../../lib/format-file-size"
import { BatchActions, NewFolder } from "./media-actions"
import { MediaDetails } from "./media-details"
import type { MediaPickerProps } from "./media-picker"
import { IMAGE_TYPES, UploadQueue } from "./upload-queue"

const PAGE_SIZE = 24
const KINDS = ["image", "video", "audio", "pdf"] as const
type Media = HttpTypes.AdminMedia

export default function MediaBrowser({
  onSelect,
  multiple,
  acceptedTypes,
}: Partial<MediaPickerProps>) {
  const { t, i18n } = useTranslation()
  const { canCreate, canUpdate, canDelete } = useResourcePermissions("file")
  const search = useDebouncedSearch()
  const tag = useDebouncedSearch()
  const [offset, setOffset] = useState(0)
  const [list, setList] = useState(false)
  const [kind, setKind] = useState<Media["kind"] | "">("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [folder, setFolder] = useState("")
  const [trash, setTrash] = useState(false)
  const [selected, setSelected] = useState<Media[]>([])
  const types = onSelect
    ? IMAGE_TYPES.filter(
        (type) => !acceptedTypes || acceptedTypes.includes(type)
      )
    : undefined
  const {
    media = [],
    folders = [],
    count = 0,
    isLoading,
    error,
    refetch,
  } = useMediaList({
    q: search.query?.trim() || undefined,
    kind: onSelect ? "image" : kind || undefined,
    mime_type: types,
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
    folder_id: folder || undefined,
    tag: tag.query?.trim() || undefined,
    trash,
    offset,
    limit: PAGE_SIZE,
  })

  const compatible = (item: Media) =>
    !types ||
    (!item.trashed_at &&
      item.kind === "image" &&
      types.includes(item.mime_type))
  const visible = media.filter(compatible)
  const filtering = [search, tag].some(
    ({ searchValue, query }) => searchValue !== (query ?? "")
  )
  const selectable =
    !filtering && !error && (onSelect || canUpdate || (!trash && canDelete))
  const isSelected = (item: Media) => selected.some(({ id }) => id === item.id)

  function changePage(next: number) {
    setOffset(next)
    if (!onSelect) setSelected([])
  }

  function toggle(item: Media) {
    if (isSelected(item)) {
      setSelected(selected.filter(({ id }) => id !== item.id))
    } else {
      setSelected(onSelect && !multiple ? [item] : [...selected, item])
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      <div
        className={clx(
          "flex flex-col gap-4 p-4 sm:px-6",
          onSelect && "min-h-0 flex-1 overflow-y-auto"
        )}
      >
        <p className="text-ui-fg-subtle">{t("mediaLibrary.public")}</p>
        {canCreate && !trash && (
          <div className="flex flex-wrap items-start gap-2">
            <UploadQueue
              folder={folder}
              types={types}
              multiple={!onSelect || !!multiple}
              onUploaded={(items) => {
                if (!onSelect) return
                const added = items.filter(compatible)
                if (!added.length) return
                setSelected((current) =>
                  multiple
                    ? [
                        ...current,
                        ...added.filter(
                          (item) => !current.some(({ id }) => id === item.id)
                        ),
                      ]
                    : [added[0]]
                )
              }}
            />
            <NewFolder
              onCreate={(id) => {
                setFolder(id)
                changePage(0)
              }}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-44">
            <Input
              type="search"
              aria-label={t("general.search")}
              placeholder={t("general.search")}
              maxLength={128}
              value={search.searchValue}
              onChange={(e) => {
                search.onSearchValueChange(e.target.value)
                changePage(0)
              }}
            />
          </div>
          {!onSelect && (
            <Button
              type="button"
              size="small"
              variant={trash ? "primary" : "secondary"}
              aria-pressed={trash}
              onClick={() => {
                setTrash(!trash)
                changePage(0)
              }}
            >
              {t("mediaLibrary.trash")}
            </Button>
          )}
          <IconButton
            type="button"
            size="small"
            aria-label={t("mediaLibrary.grid")}
            aria-pressed={!list}
            variant={list ? "transparent" : "primary"}
            onClick={() => setList(false)}
          >
            <GridLayout />
          </IconButton>
          <IconButton
            type="button"
            size="small"
            aria-label={t("mediaLibrary.list")}
            aria-pressed={list}
            variant={list ? "primary" : "transparent"}
            onClick={() => setList(true)}
          >
            <ListBullet />
          </IconButton>
        </div>
        <div
          className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]"
          onChange={() => changePage(0)}
        >
          {!onSelect && (
            <label className="min-w-0">
              {t("mediaLibrary.type")}
              <select
                className="bg-ui-bg-field shadow-borders-base h-8 w-full rounded-md px-2"
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
              >
                <option value="">{t("general.fullList")}</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`mediaLibrary.${k}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="min-w-0">
            {t("mediaLibrary.folder")}
            <select
              className="bg-ui-bg-field shadow-borders-base h-8 w-full rounded-md px-2"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              <option value="">{t("general.fullList")}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            {t("mediaLibrary.tag")}
            <Input
              maxLength={50}
              value={tag.searchValue}
              onChange={(e) => tag.onSearchValueChange(e.target.value)}
            />
          </label>
          <label className="min-w-0">
            {t("mediaLibrary.from")}
            <Input
              type="date"
              max={to || "9999-12-31"}
              value={from}
              onChange={(e) => {
                if (e.target.value.length <= 10) setFrom(e.target.value)
              }}
            />
          </label>
          <label className="min-w-0">
            {t("mediaLibrary.to")}
            <Input
              type="date"
              min={from}
              max="9999-12-31"
              value={to}
              onChange={(e) => {
                if (e.target.value.length <= 10) setTo(e.target.value)
              }}
            />
          </label>
        </div>
        {selectable && (!onSelect || multiple) && (
          <div className="flex flex-wrap items-center gap-2">
            {!!visible.length && !visible.every(isSelected) && (
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() =>
                  setSelected([
                    ...selected,
                    ...visible.filter((item) => !isSelected(item)),
                  ])
                }
              >
                {t("mediaLibrary.selectPage")}
              </Button>
            )}
            {!!selected.length && (
              <Button
                type="button"
                size="small"
                variant="transparent"
                onClick={() => setSelected([])}
              >
                {t("general.unselectAll")}
              </Button>
            )}
            {!onSelect && (
              <BatchActions
                key={String(trash)}
                trash={trash}
                folders={folders}
                selected={visible.filter(isSelected)}
                onComplete={() => changePage(0)}
              />
            )}
          </div>
        )}
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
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
        ) : isLoading || !visible.length ? (
          <p role="status" className="text-ui-fg-subtle py-10 text-center">
            {t(isLoading ? "mediaLibrary.loading" : "mediaLibrary.empty")}
          </p>
        ) : (
          <ul
            className={clx(
              "grid gap-2",
              list
                ? "grid-cols-1"
                : "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
            )}
          >
            {visible.map((item) => (
              <li
                key={item.id}
                className={clx(
                  "relative flex min-w-0 items-center rounded-lg border",
                  isSelected(item) &&
                    "border-ui-border-interactive bg-ui-bg-highlight"
                )}
              >
                <button
                  type="button"
                  aria-label={item.filename}
                  aria-pressed={isSelected(item)}
                  disabled={!selectable}
                  onClick={() => toggle(item)}
                  className={clx(
                    "focus-visible:ring-ui-border-interactive enabled:hover:bg-ui-bg-base-hover flex min-w-0 flex-1 gap-2 rounded-lg p-2 text-start focus-visible:ring-2",
                    list ? "items-center pe-12" : "flex-col"
                  )}
                >
                  <span
                    className={clx(
                      "bg-ui-bg-subtle flex shrink-0 items-center justify-center rounded-md",
                      list ? "size-12" : "aspect-square w-full"
                    )}
                  >
                    {isSelected(item) && (
                      <CheckCircleSolid className="bg-ui-bg-base text-ui-fg-interactive absolute start-2 top-2 rounded-full" />
                    )}
                    {item.kind === "image" ? (
                      <img
                        loading="lazy"
                        src={item.url}
                        alt={item.alt}
                        className="size-full rounded-md object-contain"
                      />
                    ) : (
                      <File />
                    )}
                  </span>
                  <span className="max-w-full min-w-0">
                    <bdi className="txt-compact-small-plus block truncate">
                      {item.title || item.filename}
                    </bdi>
                    <span className="text-ui-fg-subtle txt-small block truncate">
                      {t(`mediaLibrary.${item.kind}`)} ·{" "}
                      <bdi>{formatFileSize(item.size)}</bdi>
                      {list && (
                        <>
                          {" "}
                          ·{" "}
                          {new Date(item.created_at).toLocaleDateString(
                            i18n.language
                          )}
                        </>
                      )}
                    </span>
                  </span>
                </button>
                <MediaDetails
                  item={item}
                  onSaved={(updated) =>
                    setSelected((items) =>
                      items.map((i) => (i.id === updated.id ? updated : i))
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {(count > PAGE_SIZE || offset > 0) && (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={!offset}
              onClick={() => changePage(offset - PAGE_SIZE)}
            >
              {t("general.prev")}
            </Button>
            <span>
              {offset / PAGE_SIZE + 1} / {Math.ceil(count / PAGE_SIZE)}
            </span>
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={offset + PAGE_SIZE >= count}
              onClick={() => changePage(offset + PAGE_SIZE)}
            >
              {t("general.next")}
            </Button>
          </div>
        )}
      </div>
      {onSelect && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t p-4 sm:px-6">
          <span role="status">
            {t("general.countSelected", { count: selected.length })}
          </span>
          <Button
            type="button"
            size="small"
            disabled={!selected.length || !selected.every(compatible)}
            onClick={() => onSelect(selected)}
          >
            {t("actions.select")}
          </Button>
        </div>
      )}
    </div>
  )
}
