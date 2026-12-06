"use client"

import Link from "next/link"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import {
  checkoutInstallmentStatus,
  commerceError,
  useCommerce,
  useStorefrontTemplate,
} from "@/lib/commerce"
import { toPersian } from "@/lib/format"
import {
  placedMessage,
  readInstallmentReceipt,
  ZARINPAL,
  type InstallmentStatus,
} from "@/lib/payment"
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

const installmentReturnMessages = {
  checking: "در حال بررسی پرداخت…",
  pending: "پرداخت هنوز در حال بررسی است. دوباره پرداخت نکنید.",
  placed: placedMessage,
  failed: "پرداخت تأیید نشد. می‌توانید به تسویه حساب برگردید.",
  review: "پرداخت نیازمند پیگیری است. دوباره پرداخت نکنید.",
  unavailable: "رسید پرداخت در این برگه در دسترس نیست. سفارش‌های خود را بررسی کنید.",
  error: "دریافت وضعیت پرداخت ممکن نشد. دوباره وضعیت را بررسی کنید.",
}

export function InstallmentReturn({ receiptId }: { receiptId: string }) {
  const { clearInstallmentCart } = useCommerce()
  const clearCart = useEffectEvent(clearInstallmentCart)
  const [result, setResult] = useState<
    InstallmentStatus | { status: "checking" | "unavailable" | "error" }
  >({ status: receiptId ? "checking" : "unavailable" })
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const receipt = readInstallmentReceipt(receiptId)
    if (!receipt) {
      setResult({ status: "unavailable" })
      return
    }
    const { cartId, token } = receipt
    setResult({ status: "checking" })
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let checks = 0
    async function check() {
      try {
        const next = await checkoutInstallmentStatus(receiptId, token)
        if (!active) return
        setResult(next)
        if (next.status === "placed") clearCart(cartId)
        // ponytail: short polling burst; slower results can be checked manually.
        if (next.status === "pending" && ++checks < 6)
          timer = setTimeout(() => void check(), 2000)
      } catch {
        if (active) setResult({ status: "error" })
      }
    }
    void check()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [receiptId, retry])

  const { status } = result
  if (
    status === "placed" &&
    typeof result.confirmation === "string" && result.confirmation
  ) return <OrderConfirmation confirmation={result.confirmation} />

  return (
    <main className="commerce-page commerce-stack">
      <h1>وضعیت پرداخت اقساطی</h1>
      <p role="status">{installmentReturnMessages[status]}</p>
      {(status === "pending" || status === "review" || status === "error") && (
        <button type="button" onClick={() => setRetry(retry + 1)}>
          بررسی دوباره وضعیت پرداخت
        </button>
      )}
      {status === "failed" ? (
        <Link href="/checkout">بازگشت به تسویه حساب</Link>
      ) : (
        <Link href="/profile/orders">مشاهده سفارش‌ها</Link>
      )}
    </main>
  )
}
