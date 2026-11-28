import assert from "node:assert/strict"
import { test } from "node:test"
import { announcementVisible, storefrontTimestamp } from "../storefront-content.ts"

test("a published announcement only shows in its placement and active window", () => {
  const announcement = {
    enabled: true,
    mobile_image: "/digistyle/logo.svg",
    starts_at: "2026-11-28T16:00:00Z",
    ends_at: "2026-11-28T17:00:00Z",
    placements: ["checkout" as const],
  }
  const start = Date.parse(announcement.starts_at)
  const end = Date.parse(announcement.ends_at)
  assert.equal(announcementVisible(announcement, "checkout", start - 1), false)
  assert.equal(announcementVisible(announcement, "checkout", start), true)
  assert.equal(announcementVisible(announcement, "checkout", end - 1), true)
  assert.equal(announcementVisible(announcement, "checkout", end), false)
  assert.equal(announcementVisible(announcement, "storefront", start), false)
  assert.equal(announcementVisible({ ...announcement, enabled: false }, "checkout", start), false)
  assert.equal(announcementVisible({ enabled: true, text: "Offer" }, "storefront", start), true)
  assert.equal(announcementVisible({ enabled: true, text: "Offer", placements: [] }, "storefront", start), false)
  assert.equal(announcementVisible({ enabled: true, href: "/products" }, "storefront", start), false)
  assert.equal(storefrontTimestamp("2026-11-28T19:30"), start)
  assert.equal(storefrontTimestamp("2026-11-28T16:00Z"), start)
})
