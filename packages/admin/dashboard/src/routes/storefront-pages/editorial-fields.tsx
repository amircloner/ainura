import { Button, Input, Label, Text, Textarea, toast } from "@medusajs/ui"
import { useMutation } from "@tanstack/react-query"
import { useId, useRef, type ComponentProps, type ReactNode } from "react"
import { PermissionGuard } from "../../components/common/permission-guard"
import { useIsModuleInstalled } from "../../hooks/api/modules"
import { sdk } from "../../lib/client"
import { MEDUSA_STOREFRONT_URL } from "../../lib/storefront"
import { MediaPicker } from "../media/media-picker"
import { isPreviewImageUrl } from "./editorial"

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"]
const MAX_FILE_SIZE = __MAX_UPLOAD_FILE_SIZE__ ?? 1024 * 1024
export const storefrontUploadKey = ["storefront-editorial-upload"]

export function EditorialImage({ src, ...props }: ComponentProps<"img">) {
  const url = src?.trim()
  if (!url || !isPreviewImageUrl(url)) {
    return null
  }

  const base = new URL(MEDUSA_STOREFRONT_URL, window.location.origin)

  return (
    <img
      loading="lazy"
      {...props}
      src={new URL(url, base).href}
      referrerPolicy="no-referrer"
    />
  )
}

export function MediaField({
  label,
  value,
  alt,
  disabled,
  onChange,
}: Omit<FieldProps, "onChange"> & {
  alt?: string
  disabled?: boolean
  onChange: (url: string, alt?: string) => void
}) {
  const { isInstalled, isLoading, isError } =
    useIsModuleInstalled("mediaLibrary")
  const fileInput = useRef<HTMLInputElement>(null)
  const id = useId()
  const upload = useMutation({
    mutationKey: storefrontUploadKey,
    mutationFn: async (file: File) => {
      if (!IMAGE_TYPES.includes(file.type)) {
        throw new Error("فقط تصویر JPEG، PNG، WebP یا AVIF پذیرفته می‌شود.")
      }
      if (!file.size || file.size > MAX_FILE_SIZE) {
        throw new Error(
          `اندازهٔ فایل باید بین ۱ بایت و ${MAX_FILE_SIZE.toLocaleString("fa")} بایت باشد.`
        )
      }
      const { files } = await sdk.admin.upload.create({ files: [file] })
      const url = files[0]?.url
      if (!url || !isPreviewImageUrl(url)) {
        throw new Error("نشانی تصویر بارگذاری‌شده معتبر نیست.")
      }
      return url
    },
    onSuccess: (url) => onChange(url),
    onError: (error) => toast.error(error.message),
  })

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label size="small" htmlFor={id}>
        {label}
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <EditorialImage
          src={value ?? undefined}
          alt=""
          className="size-10 rounded border object-cover"
        />
        <Input
          id={id}
          className="min-w-36 flex-1"
          dir="ltr"
          placeholder="https://…"
          disabled={disabled}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
        />
        {!disabled && isInstalled && (
          <MediaPicker
            acceptedTypes={IMAGE_TYPES}
            onSelect={([image]) => {
              if (image && isPreviewImageUrl(image.url)) {
                onChange(
                  image.url,
                  alt?.trim() ? undefined : image.alt.trim() || undefined
                )
              }
            }}
          />
        )}
        {!disabled && !isInstalled && !isLoading && !isError && (
          <PermissionGuard permission="file:create">
            <input
              ref={fileInput}
              type="file"
              accept={IMAGE_TYPES.join(",")}
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) upload.mutate(file)
              }}
            />
            <Button
              type="button"
              size="small"
              variant="secondary"
              isLoading={upload.isPending}
              aria-label={`بارگذاری ${label}`}
              aria-describedby={`${id}-upload-notice`}
              onClick={() => fileInput.current?.click()}
            >
              بارگذاری
            </Button>
          </PermissionGuard>
        )}
      </div>
      <Text
        id={`${id}-upload-notice`}
        size="xsmall"
        className="text-ui-fg-subtle"
      >
        فایل بارگذاری‌شده عمومی است. فایل محرمانه بارگذاری نکنید.
      </Text>
    </div>
  )
}

type FieldProps = {
  label: string
  value?: string | null
  onChange: (value: string) => void
}

export function EditorialField({
  label,
  value,
  onChange,
  multiline,
  ltr,
}: FieldProps & {
  multiline?: boolean
  ltr?: boolean
}) {
  const id = useId()
  const props = {
    id,
    dir: ltr ? "ltr" : "auto",
    value: value ?? "",
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => onChange(event.target.value),
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label size="small" htmlFor={id}>
        {label}
      </Label>
      {multiline ? <Textarea {...props} /> : <Input {...props} />}
    </div>
  )
}

export function EditorialList<T>({
  label,
  items = [],
  blank,
  onChange,
  children,
}: {
  label: string
  items?: T[]
  blank: T
  onChange: (items: T[]) => void
  children: (item: T, update: (item: T) => void) => ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Text size="small" weight="plus">
          {label} ({items.length})
        </Text>
        <Button
          type="button"
          size="small"
          variant="secondary"
          aria-label={`افزودن به ${label}`}
          onClick={() => onChange([...items, blank])}
        >
          افزودن
        </Button>
      </div>
      {items.map((item, index) => (
        <div
          key={index}
          className="border-ui-border-base flex min-w-0 flex-col gap-2 rounded-md border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <Text size="xsmall" className="text-ui-fg-subtle">
              #{index + 1}
            </Text>
            <Button
              type="button"
              size="small"
              variant="transparent"
              aria-label={`حذف مورد ${index + 1} از ${label}`}
              onClick={() =>
                onChange(items.filter((_, position) => index !== position))
              }
            >
              حذف
            </Button>
          </div>
          {children(item, (next) =>
            onChange(
              items.map((entry, position) =>
                index === position ? next : entry
              )
            )
          )}
        </div>
      ))}
    </div>
  )
}
