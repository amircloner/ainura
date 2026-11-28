import { ZarinpalReturn } from "@/components/commerce/checkout"

export const metadata = { title: "بازگشت از پرداخت" }

export default async function ZarinpalReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const value = params.Authority ?? params.authority
  return (
    <ZarinpalReturn authority={(Array.isArray(value) ? value[0] : value) ?? ""} />
  )
}
