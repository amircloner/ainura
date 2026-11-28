import type { StoreTypes } from "@medusajs/types"

export type StorefrontAnnouncement = NonNullable<StoreTypes.StorefrontGlobalConfig["announcement"]>
export type AnnouncementPlacement = NonNullable<StorefrontAnnouncement["placements"]>[number]

export function storefrontTimestamp(value?: string | null) {
  if (!value) return NaN
  return Date.parse(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}+03:30`)
}

export function announcementVisible(
  announcement: StorefrontAnnouncement,
  placement: AnnouncementPlacement,
  now: number
) {
  return (
    announcement.enabled &&
    (announcement.placements ?? ["storefront"]).includes(placement) &&
    !!(announcement.text || announcement.desktop_image || announcement.mobile_image) &&
    (!announcement.starts_at || now >= storefrontTimestamp(announcement.starts_at)) &&
    (!announcement.ends_at || now < storefrontTimestamp(announcement.ends_at))
  )
}
