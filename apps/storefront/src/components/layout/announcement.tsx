"use client"

import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { useCommerce } from "@/lib/commerce"
import { announcementVisible, storefrontTimestamp, type AnnouncementPlacement } from "@/lib/storefront-content"

export function Announcement({
  placement,
  className,
  fallback,
}: {
  placement: AnnouncementPlacement
  className?: string
  fallback?: ReactNode
}) {
  const { storefrontContent: { global }, contentTime } = useCommerce()
  const announcement = global?.announcement
  const [now, setNow] = useState(contentTime)
  const start = announcement?.starts_at
  const end = announcement?.ends_at

  useEffect(() => {
    if (!start && !end) return
    let timer: number | undefined
    const update = () => {
      const time = Date.now()
      setNow(time)
      const next = [start, end]
        .map(storefrontTimestamp)
        .filter((date) => date > time)
      if (next.length)
        timer = window.setTimeout(update, Math.min(2_147_483_647, Math.min(...next) - time))
    }
    update()
    return () => window.clearTimeout(timer)
  }, [start, end, contentTime])

  if (!announcement || !announcementVisible(announcement, placement, now)) {
    return fallback ? <div className={className}>{fallback}</div> : null
  }

  const { desktop_image, mobile_image, href, alt, text } = announcement
  const content = (
    <>
      {(desktop_image || mobile_image) && (
        <picture>
          {mobile_image && <source media="(max-width: 600px)" srcSet={mobile_image} />}
          <img src={desktop_image || mobile_image} alt={alt || text || ""} />
        </picture>
      )}
      {text && <span>{text}</span>}
    </>
  )

  return (
    <div className={`${className ?? "store-announcement"} ds-editorial-announcement`}>
      {href ? <Link href={href} prefetch={false}>{content}</Link> : content}
    </div>
  )
}
