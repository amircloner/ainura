import type {
  SubscriberArgs,
  SubscriberConfig,
} from "@medusajs/framework/subscribers"
import type {
  FulfillmentDTO,
  ILockingModule,
  OrderDTO,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  FulfillmentWorkflowEvents,
  Modules,
  OrderStatus,
} from "@medusajs/framework/utils"
import type { Basket } from "../installments/basket"
import { INSTALLMENT_PROVIDERS } from "../installments/config"
import {
  DIGIPAY_PURCHASE_TYPES,
  isDeliveryRequiredForPurchaseType,
  isDigipayPurchaseType,
} from "../installments/digipay-upg"
import { retryDigipayDelivery } from "../installments/operations"
import { resolveDigipayRuntimeConfig } from "../installments/settings"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentService from "../modules/installments/service"

export default async function digipayDelivery({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  if (!data?.id) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: links } = await query.graph({
    entity: "order_fulfillment",
    fields: ["order_id"],
    filters: { fulfillment_id: data.id },
  })
  if (links.length !== 1) return

  const orderId: string = links[0].order_id
  const service = container.resolve<InstallmentService>(INSTALLMENTS_MODULE)
  const operationId = await container
    .resolve<ILockingModule>(Modules.LOCKING)
    .execute(orderId, async (signal) => {
      const [attempt, ...others] = await service.listInstallmentAttempts(
        {
          gateway: "digipay",
          state: "placed",
          order_id: orderId,
        },
        { take: 2 }
      )
      if (!attempt || others.length || !attempt.tracking_code) return
      const runtimeConfig = await resolveDigipayRuntimeConfig(container).catch(
        () => undefined
      )
      if (runtimeConfig && !runtimeConfig.autoDeliveryOnFulfillment) return
      const purchaseType = isDigipayPurchaseType(attempt.purchase_type)
        ? attempt.purchase_type
        : DIGIPAY_PURCHASE_TYPES.BNPL
      // UPG Section 10: Delivery Order is mandatory only for Credit (5) and BNPL (13), not Wallet (11).
      if (!isDeliveryRequiredForPurchaseType(purchaseType)) return

      const key = `digi-delivery:${attempt.id}`
      const [existing] = await service.listInstallmentOperations({ key })
      if (existing) return existing.id

      const {
        data: [result],
      } = await query.graph({
        entity: "order",
        fields: [
          "id",
          "status",
          "display_id",
          "items.variant_id",
          "items.quantity",
          "items.detail.delivered_quantity",
          "items.detail.return_received_quantity",
          "fulfillments.id",
          "fulfillments.delivered_at",
          "fulfillments.canceled_at",
          "payment_collections.id",
          "payment_collections.payments.provider_id",
          "payment_collections.payments.data",
          "payment_collections.payments.captures.id",
        ],
        filters: { id: orderId },
      })
      const order = result as unknown as
        | (OrderDTO & {
            fulfillments?: FulfillmentDTO[]
            payment_collections?: {
              id: string
              payments?: {
                provider_id: string
                data?: Record<string, unknown>
                captures?: { id: string }[]
              }[]
            }[]
          })
        | undefined
      if (
        !order ||
        order.status === OrderStatus.CANCELED ||
        order.status === OrderStatus.DRAFT ||
        order.display_id == null
      )
        return

      const payment = order.payment_collections
        ?.find(({ id }) => id === attempt.payment_collection_id)
        ?.payments?.find(
          ({ data, provider_id }) =>
            data?.attempt_id === attempt.id &&
            provider_id === INSTALLMENT_PROVIDERS.digipay
        )
      if (!payment?.captures?.length) return

      const active =
        order.fulfillments?.filter((fulfillment) => !fulfillment.canceled_at) ??
        []
      if (
        !active.some(({ id }) => id === data.id) ||
        active.some(({ delivered_at }) => !delivered_at)
      )
        return
      const deliveryDate = Math.max(
        ...active.map(({ delivered_at }) => new Date(delivered_at!).getTime())
      )
      if (!Number.isSafeInteger(deliveryDate) || deliveryDate <= 0) return

      const basket = attempt.basket as Basket
      const lines = new Map(basket.lines.map((line) => [line.variantId, line]))
      if (lines.size !== basket.lines.length) return
      const products: string[] = []
      for (const item of order.items ?? []) {
        const { quantity } = item
        const line = item.variant_id && lines.get(item.variant_id)
        const delivered = item.detail?.delivered_quantity
        const returned = item.detail?.return_received_quantity
        if (
          !line ||
          !Number.isSafeInteger(quantity) ||
          quantity > line.count ||
          delivered == null ||
          !Number.isSafeInteger(delivered) ||
          returned == null ||
          !Number.isSafeInteger(returned) ||
          returned < 0 ||
          returned > quantity ||
          // Received returns may overlap delivered units. Never count them twice.
          (quantity > returned && delivered < quantity)
        )
          return
        lines.delete(line.variantId)
        if (quantity > returned) products.push(line.name)
      }
      if (!products.length || products.some((name) => !name.trim())) return

      signal?.throwIfAborted()
      const operation = await service.createInstallmentOperations({
        key,
        attempt_id: attempt.id,
        kind: "deliver",
        state: "pending",
        payload: {
          attempts: 0,
          purchaseType,
          body: {
            deliveryDate,
            invoiceNumber: String(order.display_id),
            trackingCode: attempt.tracking_code,
            products,
          },
        },
      })
      return operation.id
    })
  if (operationId) await retryDigipayDelivery(container, operationId)
}

export const config: SubscriberConfig = {
  event: FulfillmentWorkflowEvents.DELIVERY_CREATED,
  context: { subscriberId: "installments-digipay-delivery" },
}
