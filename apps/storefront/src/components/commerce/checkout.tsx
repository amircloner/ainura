"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { commerceError, useCommerce, useStorefrontTemplate } from "@/lib/commerce"
import { toPersian } from "@/lib/format"
import { placedMessage, ZARINPAL } from "@/lib/payment"
import { EditorialLinks } from "../layout/ui"

export function OrderConfirmation({
  confirmation,
  demoOrder = false,
}: {
  confirmation: string
  demoOrder?: boolean
}) {
  const copy = useStorefrontTemplate("confirmation")
  return (
    <main className="commerce-page">
      <h1>{demoOrder ? "سفارش آزمایشی تکمیل شد" : copy.heading}</h1>
      <p>
        کد پیگیری: <bdi>{toPersian(confirmation)}</bdi>
      </p>
      {demoOrder && <p>پرداختی انجام نشد و کالایی ارسال نخواهد شد.</p>}
      {copy.description && <p>{copy.description}</p>}
      <EditorialLinks links={copy.help_links} />
      <Link href="/products">بازگشت به فروشگاه</Link>
    </main>
  )
}

export function ZarinpalReturn({ authority }: { authority: string }) {
  const key = `ainura-zarinpal-order:${authority}`
  const { completeCheckout, cartReady } = useCommerce()
  const [confirmation, setConfirmation] = useState("")
  const [error, setError] = useState("")
  const started = useRef(false)
  useEffect(() => {
    if (!cartReady || started.current) return
    started.current = true
    const stashed = sessionStorage.getItem(key)
    if (stashed) {
      setConfirmation(stashed)
      return
    }
    completeCheckout(ZARINPAL).then(
      (code) => {
        sessionStorage.setItem(key, code)
        setConfirmation(code)
      },
      (cause: unknown) => setError(commerceError(cause))
    )
  }, [cartReady, completeCheckout, key])
  if (confirmation)
    return <OrderConfirmation confirmation={confirmation} />
  if (error) {
    const placed = error === placedMessage
    return (
      <main className="commerce-page">
        <h1>{placed ? "سفارش شما ثبت شد" : "پرداخت تأیید نشد"}</h1>
        <p role={placed ? "status" : "alert"} className="commerce-error">
          {error}
        </p>
        <Link href={placed ? "/profile/orders" : "/checkout"}>
          {placed ? "مشاهده سفارش‌ها" : "بازگشت به تسویه حساب"}
        </Link>
      </main>
    )
  }
  return (
    <main className="commerce-page">
      <h1>در حال بررسی پرداخت…</h1>
    </main>
  )
}
