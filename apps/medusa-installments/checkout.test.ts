import assert from "node:assert/strict"
import { test } from "node:test"
import type { MedusaContainer } from "@medusajs/framework/types"
import { basketFor, paymentPhone, toRials, type Cart } from "./src/installments/basket"
import { handleCallback, installmentStatus, parseCallback, validateInstallmentCart } from "./src/installments/checkout"
import { receiptHash } from "./src/installments/provider"

const reference = `A${"a".repeat(32)}`

test("precise rial snapshot, tax, shipping, discount and Iranian mobile normalization", () => {
  const cart: Cart = {
    id: "cart_1", region_id: "reg_1", customer_id: null, sales_channel_id: "sc_1",
    completed_at: null, currency_code: "irt", raw_total: "124", raw_discount_total: "10",
    raw_credit_line_total: 0, raw_original_shipping_subtotal: "20", raw_original_shipping_total: "24",
    items: [{ id: "line_1", title: "Coat", variant_id: "variant_1", variant_sku: "SKU-1", quantity: 2,
      raw_unit_price: "50", raw_original_total: "110",
      product: { id: "prod_1", brand: { name: "Brand" }, type: { value: "Clothing" } } }],
  }
  const basket = basketFor(cart, "snapppay")
  assert.deepEqual([basket.amount, basket.shipping, basket.tax, basket.discount, basket.gross], [1240, 200, 140, 100, 1340])
  assert.equal(basketFor(cart, "digipay").lines[0].productCode, "SKU-1")
  assert.equal(paymentPhone("+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹"), "09123456789")
  assert.equal(toRials("10.1", "irt"), 101)
  assert.throws(() => toRials("1.001", "irt"))
  assert.throws(() => toRials("900719925474099.2", "irt"))
  assert.throws(() => basketFor({ ...cart, raw_credit_line_total: 10 }, "digipay"))
  assert.throws(() => basketFor({ ...cart, raw_total: "125" }, "snapppay"))
})

test("callback keeps long tracking IDs as strings and accepts only known contracts", () => {
  const tracking = "14212206401785573880949"
  const body = { providerId: reference, trackingCode: tracking, amount: "1240", type: "13", result: "SUCCESS" }
  assert.deepEqual(parseCallback("digipay", body), { reference, trackingCode: tracking, amount: 1240, accepted: true, purchaseType: 13 })
  assert.equal(parseCallback("digipay", { ...body, trackingCode: Number(tracking) }), undefined)
  assert.equal(parseCallback("digipay", { ...body, type: "11" }), undefined)
  assert.equal(parseCallback("digipay", {}), undefined)
  assert.equal(parseCallback("snapppay", { transactionId: reference, amount: [1240, 1240], state: "OK" }), undefined)
  assert.equal(parseCallback("snapppay", { transactionId: reference, amount: 1240, state: "FAILED" })?.accepted, false)
})

test("wrong amounts, untrusted failures and replays never enqueue completion; receipts need the secret", async () => {
  const attempt = { amount: 1240, state: "ready", receipt_id: "receipt", receipt_hash: receiptHash("secret"), tracking_code: null }
  const scope = { resolve: (key: string) => {
    if (key === "installmentAttempts") return { listInstallmentAttempts: async () => [attempt], retrieveInstallmentAttempt: async () => attempt }
    return { execute: async (_key: string, job: () => Promise<unknown>) => job() }
  } } as MedusaContainer
  assert.equal(await handleCallback(scope, "snapppay", { reference, amount: 12, accepted: true }), undefined)
  assert.equal(await handleCallback(scope, "snapppay", { reference, amount: 1240, accepted: false }), "receipt")
  assert.equal(await handleCallback(scope, "snapppay", { reference, amount: 1240, accepted: true }), "receipt")
  await assert.rejects(installmentStatus(scope, "receipt", "wrong"))
  assert.deepEqual(await installmentStatus(scope, "receipt", "secret"), { status: "pending" })
  await assert.rejects(validateInstallmentCart(scope, "cart_1", [{ id: "manual", provider_id: "pp_system_default" }], "installment:old-attempt"))
})
