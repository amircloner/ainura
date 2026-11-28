import assert from "node:assert/strict"
import test from "node:test"
import type { HttpTypes } from "@medusajs/types"
import {
  gatewayUrl,
  paymentMethods,
  paymentMethodName,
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
    paymentMethods(["pp_system_default", "pp_stripe_stripe", ZARINPAL]),
    [
      { id: ZARINPAL, name: "پرداخت آنلاین زرین‌پال" },
      { id: "pp_system_default", name: "پرداخت دستی / هنگام تحویل" },
    ]
  )
  assert.equal(paymentMethodName("pp_stripe_stripe"), undefined)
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
