import { InstallmentReturn } from "@/components/commerce/checkout"

export const metadata = { title: "وضعیت پرداخت اقساطی" }

export default async function InstallmentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ receipt?: string | string[] }>
}) {
  const { receipt } = await searchParams
  const id = typeof receipt === "string" ? receipt : ""
  return <InstallmentReturn key={id} receiptId={id} />
}
