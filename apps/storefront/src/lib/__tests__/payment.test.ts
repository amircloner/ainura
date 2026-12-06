import assert from "node:assert/strict"
import test from "node:test"
import type { HttpTypes } from "@medusajs/types"
import {
  DIGIPAY,
  gatewayUrl,
  installmentGatewayUrl,
  installmentPaymentOptions,
  installmentReceiptKey,
  paymentMethods,
  paymentMethodName,
  readInstallmentReceipt,
  SNAPPPAY,
  unsettledZarinpalSession,
  ZARINPAL,
} from "../payment.ts"

const session = (fields: Record<string, unknown>) =>
  ({
    id: "payses_1",
    provider_id: ZARINPAL,
    status: "pending",
    amount: 980000,
    ...fields,
  }) as unknown as HttpTypes.StorePaymentSession

const cart = (sessions: HttpTypes.StorePaymentSession[]) =>
  ({
    total: 980000,
    payment_collection: { payment_sessions: sessions },
  }) as unknown as HttpTypes.StoreCart

const collection = (payment_url: unknown) =>
  ({
    payment_sessions: [session({ data: { payment_url } })],
  }) as unknown as HttpTypes.StorePaymentCollection

test("paymentMethods lists supported gateways first and drops unknown providers", () => {
  assert.deepEqual(
    paymentMethods(["pp_system_default", SNAPPPAY, "pp_stripe_stripe", ZARINPAL, DIGIPAY]),
    [
      { id: ZARINPAL, name: "پرداخت آنلاین زرین‌پال" },
      { id: "pp_system_default", name: "پرداخت دستی / هنگام تحویل" },
    ]
  )
  assert.equal(paymentMethodName("pp_stripe_stripe"), undefined)
})

test("installment options show only eligible supported methods and preserve gateway copy", () => {
  const title = "خرید اقساطی؛ ویژه این سبد"
  const description = "پرداخت در چهار قسط"
  assert.deepEqual(
    installmentPaymentOptions([
      { provider_id: SNAPPPAY, title, description },
      { provider_id: ZARINPAL },
      { provider_id: DIGIPAY },
      { provider_id: "unknown" },
    ]),
    [
      { id: SNAPPPAY, name: title, description },
      { id: DIGIPAY, name: paymentMethodName(DIGIPAY), description: undefined },
    ]
  )
  assert.deepEqual(installmentPaymentOptions([]), [])
})

test("installment redirects require an absolute HTTPS URL without credentials", () => {
  const url = "https://pay.example/checkout?ticket=ab%2Fcd"
  assert.equal(installmentGatewayUrl(url), url)
  for (const invalid of [
    undefined,
    "http://pay.example/checkout",
    "//pay.example/checkout",
    "https:///pay.example/checkout",
    "https://",
    "https://user:password@pay.example/checkout",
    "https://pay.example\\other.example",
    "javascript:alert(1)",
  ]) assert.equal(installmentGatewayUrl(invalid), undefined)
})

test("installment receipts resolve only by exact ID in the current tab", () => {
  const tab = {
    getItem: (key: string) => new Map([
      [installmentReceiptKey("a"), '{"cartId":"cart_a","token":"token_a"}'],
      [installmentReceiptKey("b"), '{"cartId":"cart_b","token":"token_b"}'],
      [installmentReceiptKey("broken"), '{"cartId":"cart_other"}'],
    ]).get(key) ?? null,
  }
  assert.deepEqual(readInstallmentReceipt("a", tab), {
    cartId: "cart_a",
    token: "token_a",
  })
  assert.equal(readInstallmentReceipt("b", tab)?.cartId, "cart_b")
  for (const id of ["", "broken", "unknown"])
    assert.equal(readInstallmentReceipt(id, tab), undefined)
  assert.equal(readInstallmentReceipt("a", { getItem: () => null }), undefined)
})

test("unsettledZarinpalSession matches only a pending Zarinpal session for the cart total", () => {
  assert.equal(unsettledZarinpalSession(cart([session({})]))?.id, "payses_1")
  assert.equal(
    unsettledZarinpalSession(cart([session({ status: "error" })])),
    undefined
  )
  assert.equal(
    unsettledZarinpalSession(cart([session({ amount: 500000 })])),
    undefined
  )
  assert.equal(
    unsettledZarinpalSession(
      cart([session({ provider_id: "pp_system_default" })])
    ),
    undefined
  )
  assert.equal(
    unsettledZarinpalSession({ total: 980000 } as unknown as HttpTypes.StoreCart),
    undefined
  )
})

test("gatewayUrl accepts only https gateway links served by the backend", () => {
  const url = "https://sandbox.zarinpal.com/pg/StartPay/A123"
  assert.equal(gatewayUrl(collection(url)), url)
  assert.equal(gatewayUrl(collection("http://evil.example/A123")), undefined)
  assert.equal(gatewayUrl(collection(undefined)), undefined)
  assert.equal(
    gatewayUrl({
      payment_sessions: [],
    } as unknown as HttpTypes.StorePaymentCollection),
    undefined
  )
})
