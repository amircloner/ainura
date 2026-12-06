import assert from "node:assert/strict"
import { test } from "node:test"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { getGateway } from "../../installments/config"
import {
  refundInstallmentPayment,
  retryDigipayDelivery,
} from "../../installments/operations"
import { INSTALLMENTS_MODULE } from "../../modules/installments"
import digipayDelivery, {
  config as subscriberConfig,
} from "../digipay-delivery"

test("unknown SnappPay refund only rechecks status; DigiPay reuses the saved delivery", async (t) => {
  let status = "SETTLE"
  let cancels = 0
  let deliveryCalls = 0
  const body = {
    invoiceNumber: "42",
    trackingCode: "12345",
    deliveryDate: 1000,
    products: ["Product"],
  }
  const config = require("../../installments/config") as {
    getGateway: typeof getGateway
  }
  t.mock.method(config, "getGateway", () => ({
    status: async () => ({ status, amount: 1200 }),
    cancel: async () => {
      cancels++
      throw new Error("Gateway response lost")
    },
    deliver: async (actual: unknown) => {
      assert.deepEqual(actual, body)
      if (++deliveryCalls === 1) throw new Error("Gateway response lost")
    },
  }))

  const refund = {
    id: "refund-1",
    attempt_id: "attempt",
    active_attempt_id: "attempt",
    kind: "cancel",
    state: "pending",
    payload: {
      orderId: "order",
      currency: "irr",
      amount: 1200,
      before: { amount: 1200 },
      after: null,
    },
  }
  const delivery = {
    id: "deliver-1",
    attempt_id: "digi-attempt",
    kind: "deliver",
    state: "pending",
    payload: { body, attempts: 0 },
  }
  const service = {
    listInstallmentOperations: async ({ id }: { id: string }) =>
      id === refund.id ? [refund] : [],
    retrieveInstallmentOperation: async () => delivery,
    retrieveInstallmentAttempt: async () => ({
      state: "placed",
      gateway: "snapppay",
      order_id: "order",
      currency_code: "irr",
      merchant_reference: "merchant",
      provider_reference: "private-token",
    }),
    updateInstallmentOperations: async ({ id, ...patch }: { id: string }) =>
      Object.assign(id === refund.id ? refund : delivery, patch),
  }
  const container = {
    resolve(key: string) {
      if (key === INSTALLMENTS_MODULE) return service
      assert.equal(key, Modules.LOCKING)
      return { execute: async (_: string, fn: () => Promise<unknown>) => fn() }
    },
  } as MedusaContainer
  const input = {
    amount: 1200,
    data: { attempt_id: "attempt" },
    context: { idempotency_key: refund.id },
  }
  await assert.rejects(
    refundInstallmentPayment(container, "snapppay", "attempt", {
      ...input,
      context: {},
    }),
    /confirmed/
  )
  await assert.rejects(
    refundInstallmentPayment(container, "digipay", "attempt", input),
    /not supported/
  )
  await assert.rejects(
    refundInstallmentPayment(container, "snapppay", "attempt", input),
    /unconfirmed/
  )
  assert.equal(refund.state, "review")
  assert.equal(cancels, 1)

  status = "CANCEL"
  assert.deepEqual(
    await refundInstallmentPayment(container, "snapppay", "attempt", input),
    { data: input.data }
  )
  assert.equal(refund.state, "gateway_applied")
  assert.equal(cancels, 1)

  await assert.rejects(
    retryDigipayDelivery(container, delivery.id),
    /unconfirmed/
  )
  assert.equal(delivery.state, "submitted")
  await retryDigipayDelivery(container, delivery.id)
  await retryDigipayDelivery(container, delivery.id)
  assert.equal(delivery.state, "completed")
  assert.equal(deliveryCalls, 2)
})

test("DigiPay delivers only after the last shipment, once", async (t) => {
  const config = require("../../installments/config") as {
    getGateway: typeof getGateway
  }
  const deliveries: unknown[] = []
  t.mock.method(config, "getGateway", () => ({
    deliver: async (body: unknown) => {
      deliveries.push(body)
    },
  }))

  let saved: { id: string; state: string } | undefined
  const service = {
    listInstallmentAttempts: async () => [
      {
        id: "attempt",
        payment_collection_id: "collection",
        tracking_code: "12345",
        basket: {
          lines: [{ variantId: "variant", name: "Product", count: 2 }],
        },
      },
    ],
    listInstallmentOperations: async () => (saved ? [saved] : []),
    createInstallmentOperations: async (intent: { state: string }) =>
      (saved = { id: "op", ...intent }),
    retrieveInstallmentOperation: async () => saved,
    updateInstallmentOperations: async (patch: { state: string }) =>
      Object.assign(saved!, patch),
  }
  const order = {
    status: "pending",
    display_id: 42,
    fulfillments: [
      { id: "first", delivered_at: "2026-01-01T10:00:00Z" },
      { id: "last", delivered_at: null as string | null },
    ],
    items: [
      {
        variant_id: "variant",
        quantity: 2,
        detail: { delivered_quantity: 1, return_received_quantity: 0 },
      },
    ],
    payment_collections: [
      {
        id: "collection",
        payments: [
          {
            provider_id: "pp_digipay_digipay",
            data: { attempt_id: "attempt" },
            captures: [{ id: "capture" }],
          },
        ],
      },
    ],
  }
  const container = {
    resolve(key: string) {
      if (key === INSTALLMENTS_MODULE) return service
      if (key === ContainerRegistrationKeys.QUERY)
        return {
          graph: async ({ entity }: { entity: string }) => ({
            data:
              entity === "order_fulfillment"
                ? [{ order_id: "order" }]
                : [order],
          }),
        }
      assert.equal(key, Modules.LOCKING)
      return { execute: async (_: string, fn: () => Promise<unknown>) => fn() }
    },
  } as MedusaContainer
  const deliver = (id: string) =>
    digipayDelivery({
      event: { name: subscriberConfig.event as string, data: { id } },
      container,
      pluginOptions: {},
    })

  await deliver("first")
  assert.equal(saved, undefined)
  order.fulfillments[1].delivered_at = "2026-01-02T10:00:00Z"
  order.items[0].detail.delivered_quantity = 2
  await deliver("last")
  await deliver("first")
  assert.deepEqual(deliveries, [
    {
      deliveryDate: Date.parse("2026-01-02T10:00:00Z"),
      invoiceNumber: "42",
      trackingCode: "12345",
      products: ["Product"],
    },
  ])
})
