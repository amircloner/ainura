import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ProfilePage } from "@/components/profile/profile-page"
import { isProfileSection, PROFILE_NAV_ITEMS } from "@/lib/profile"
import { NOINDEX_NOFOLLOW } from "@/lib/seo"

type Props = { params: Promise<{ section: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params
  const item = PROFILE_NAV_ITEMS.find(({ id }) => id === section)
  return item
    ? { title: item.label, robots: NOINDEX_NOFOLLOW }
    : { robots: NOINDEX_NOFOLLOW }
}

export default async function Page({ params }: Props) {
  const { section } = await params
  if (!isProfileSection(section)) notFound()
  return <ProfilePage section={section} />
}
