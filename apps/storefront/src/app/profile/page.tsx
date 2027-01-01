import type { Metadata } from "next"
import { ProfilePage } from "@/components/profile/profile-page"
import { NOINDEX_NOFOLLOW } from "@/lib/seo"

export const metadata: Metadata = {
  title: "حساب کاربری",
  robots: NOINDEX_NOFOLLOW,
}

export default function Page() {
  return <ProfilePage section="overview" />
}
