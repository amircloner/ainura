import { isDeepStrictEqual } from "node:util"
import type {
  BigNumberInput,
  ILockingModule,
  MedusaContainer,
  OrderDTO,
  PaymentDTO,
  RefundDTO,
  RefundPaymentInput,
  RefundPaymentOutput,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MathBN,
  MedusaError,
  Modules,
  OrderChangeStatus,
  OrderStatus,
  RefundStatus,
} from "@medusajs/framework/utils"
import { createWorkflow, WorkflowData } from "@medusajs/framework/workflows-sdk"
import {
  addOrderTransactionStep,
  cancelOrderWorkflow,
  createOrderCreditLinesWorkflow,
  refundPaymentStep,
  refundPaymentWorkflow,
} from "@medusajs/medusa/core-flows"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentService from "../modules/installments/service"
import { snapBasket, toRials, type Basket } from "./basket"
import { getGateway, INSTALLMENT_PROVIDERS } from "./config"
import {
  DIGIPAY_PURCHASE_TYPES,
  isDigipayPurchaseType,
  type DigipayPurchaseType,
} from "./digipay-upg"
import { GatewayError, type Gateway } from "./gateways"
import { resolveDigipayGateway } from "./settings"

type Resolver = Pick<MedusaContainer, "resolve">
type Attempt = Awaited<
  ReturnType<InstallmentService["retrieveInstallmentAttempt"]>
>
type Action = "cancel" | "reduce"
type Intent = {
  orderId: string
  paymentId: string
  actorId: string
  currency: string
  orderVersion: number
  before: Basket
  after: Basket | null
  amount: number
  creditBefore: number
  creditAmount: number
}
type Order = OrderDTO & {
  fulfillments?: { canceled_at: string | null }[]
  payment_collections?: { id: string; payments?: PaymentDTO[] }[]
}

const conflict = (message: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, message)
const blocked = (message: string) =>
  new MedusaError(MedusaError.Types.NOT_ALLOWED, message)
const installments = (container: Resolver) =>
  container.resolve<InstallmentService>(INSTALLMENTS_MODULE)
const locking = (container: Resolver) =>
  container.resolve<ILockingModule>(Modules.LOCKING)
const operationLock = (id: string) => `installment-operation:${id}`
const total = (
  rows: { amount: BigNumberInput; raw_amount?: BigNumberInput }[]
) => MathBN.sum(...rows.map((row) => row.raw_amount ?? row.amount))

const recordRefundTransaction = createWorkflow(
  "record-installment-refund-transaction",
  (
    input: WorkflowData<{
      order_id: string
      amount: number
      currency_code: string
      reference_id: string
    }>
  ) => {
    addOrderTransactionStep({
      order_id: input.order_id,
      amount: input.amount,
      currency_code: input.currency_code,
      reference_id: input.reference_id,
      reference: "refund",
    })
  }
)

const resumePendingRefund = createWorkflow(
  "resume-installment-pending-refund",
  (input: WorkflowData<Parameters<typeof refundPaymentStep>[0]>) => {
    refundPaymentStep(input)
  }
)

async function getOrder(container: Resolver, orderId: string): Promise<Order> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [order],
  } = await query.graph(
    {
      entity: "order",
      fields: [
        "id",
        "version",
        "status",
        "currency_code",
        "summary.raw_pending_difference",
        "summary.raw_credit_line_total",
        "tax_total",
        "discount_total",
        "shipping_total",
        "raw_tax_total",
        "raw_discount_total",
        "raw_shipping_total",
        "items.id",
        "items.variant_id",
        "items.quantity",
        "items.raw_unit_price",
        "items.detail.return_received_quantity",
        "fulfillments.canceled_at",
        "payment_collections.id",
        "payment_collections.payments.id",
      ],
      filters: { id: orderId },
    },
    { throwIfKeyNotFound: true }
  )
  return order as unknown as Order
}

async function getPayment(container: Resolver, order: Order, attempt: Attempt) {
  const [collection] = order.payment_collections ?? []
  const [linkedPayment] = collection?.payments ?? []
  if (
    order.payment_collections?.length !== 1 ||
    collection.id !== attempt.payment_collection_id ||
    collection.payments?.length !== 1 ||
    !linkedPayment?.id
  ) {
    throw blocked(
      "Installment operations require one order payment and payment collection"
    )
  }
  const payment = await container
    .resolve(Modules.PAYMENT)
    .retrievePayment(linkedPayment.id, {
      relations: ["payment_session", "captures", "refunds"],
    })
  if (
    payment.provider_id !== INSTALLMENT_PROVIDERS.snapppay ||
    payment.data?.attempt_id !== attempt.id ||
    payment.payment_session?.id !== attempt.payment_session_id ||
    order.currency_code !== attempt.currency_code ||
    payment.currency_code !== attempt.currency_code ||
    !payment.captures?.length ||
    payment.canceled_at ||
    !MathBN.eq(total(payment.captures), payment.raw_amount ?? payment.amount) ||
    toRials(total(payment.captures), payment.currency_code) !==
      Number(MathBN.convert(attempt.amount))
  ) {
    throw blocked(
      "The installment attempt does not match the captured order payment"
    )
  }
  return payment
}

function amountRemaining(payment: PaymentDTO, exclude?: string) {
  return MathBN.sub(
    total(payment.captures ?? []),
    total((payment.refunds ?? []).filter((refund) => refund.id !== exclude))
  )
}

async function getRefund(
  container: Resolver,
  paymentId: string,
  operationId: string
) {
  const {
    data: [refund],
  } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "refund",
    fields: ["id", "status", "amount", "raw_amount"],
    filters: { payment_id: paymentId, idempotency_key: operationId },
  })
  return refund as unknown as (RefundDTO & { status: RefundStatus }) | undefined
}

async function validateOrder(
  container: Resolver,
  order: Order,
  action: Action
) {
  if (
    order.status === OrderStatus.CANCELED ||
    order.status === OrderStatus.DRAFT ||
    (action === "cancel" &&
      (order.status === OrderStatus.COMPLETED ||
        order.fulfillments?.some((fulfillment) => !fulfillment.canceled_at)))
  ) {
    throw blocked("Order state does not allow this installment operation")
  }
  const [change] = await container.resolve(Modules.ORDER).listOrderChanges(
    {
      order_id: order.id,
      status: [OrderChangeStatus.PENDING, OrderChangeStatus.REQUESTED],
    },
    { take: 1 }
  )
  if (change)
    throw blocked(
      "Resolve the open order change before this installment operation"
    )
}

function reduceBasket(order: Order, original: Basket, before: Basket): Basket {
  if (
    original.discount !== 0 ||
    original.tax !== 0 ||
    order.raw_discount_total == null ||
    !MathBN.eq(order.raw_discount_total, 0) ||
    order.raw_tax_total == null ||
    !MathBN.eq(order.raw_tax_total, 0) ||
    order.raw_shipping_total == null ||
    toRials(order.raw_shipping_total, order.currency_code) !== before.shipping
  ) {
    throw blocked(
      "Reduction requires an unchanged shipping amount and a tax- and discount-free basket"
    )
  }

  const starting = new Map(original.lines.map((line) => [line.variantId, line]))
  const previous = new Map(
    before.lines.map((line) => [line.variantId, line.count])
  )
  const quantities = new Map<string, number>()
  for (const item of order.items ?? []) {
    const variant = item.variant_id
    const snapshot = variant && starting.get(variant)
    const returned = item.detail?.return_received_quantity
    if (
      !variant ||
      !snapshot ||
      starting.size !== original.lines.length ||
      quantities.has(variant) ||
      !Number.isSafeInteger(item.quantity) ||
      returned == null ||
      !Number.isSafeInteger(returned) ||
      returned < 0 ||
      item.quantity < returned ||
      item.quantity > snapshot.count ||
      toRials(item.raw_unit_price ?? item.unit_price, order.currency_code) !==
        snapshot.amount ||
      item.quantity - returned > (previous.get(variant) ?? 0)
    ) {
      throw blocked(
        "Order lines do not match a quantity-only reduction of the installment basket"
      )
    }
    quantities.set(variant, item.quantity - returned)
  }
  const lines = before.lines.flatMap((line) => {
    const count = quantities.get(line.variantId) ?? 0
    return count ? [{ ...line, count }] : []
  })
  const amount = toRials(
    MathBN.add(
      before.shipping,
      MathBN.sum(...lines.map((line) => MathBN.mult(line.amount, line.count)))
    ),
    "irr"
  )
  if (!lines.length || !amount || amount >= before.amount) {
    throw blocked(
      "Reduction requires a strictly lower, nonempty installment basket"
    )
  }
  return { ...before, lines, gross: amount, amount }
}

export async function runSnapppayOperation(
  container: MedusaContainer,
  orderId: string,
  actorId: string,
  action: Action,
  requestKey: string
) {
  const service = installments(container)
  // Separate orchestration from the provider's nested gateway lock.
  return locking(container).execute(
    `installment-order:${orderId}`,
    async (signal) => {
      const [attempt, ...others] = await service.listInstallmentAttempts(
        {
          gateway: "snapppay",
          order_id: orderId,
          state: "placed",
        },
        { take: 2 }
      )
      if (!attempt || others.length)
        throw blocked("No unique placed SnappPay attempt matches this order")

      const key = `snap-refund:${attempt.id}:${requestKey}`
      let [operation] = await service.listInstallmentOperations({ key })
      if (operation && operation.kind !== action)
        throw conflict("Idempotency key already used for another action")
      if (operation?.state === "completed")
        return { id: operation.id, state: operation.state }

      const order = await getOrder(container, orderId)
      let payment = await getPayment(container, order, attempt)
      if (!operation) {
        await validateOrder(container, order, action)
        if (
          (
            await service.listInstallmentOperations(
              { active_attempt_id: attempt.id },
              { take: 1 }
            )
          ).length
        ) {
          throw conflict(
            "Resume the existing installment operation with its original idempotency key"
          )
        }

        const original = attempt.basket as Basket
        const [previous] = await service.listInstallmentOperations(
          {
            attempt_id: attempt.id,
            kind: "reduce",
            state: "completed",
          },
          { order: { created_at: "DESC" }, take: 1 }
        )
        const before = previous ? (previous.payload as Intent).after! : original
        const after =
          action === "reduce" ? reduceBasket(order, original, before) : null
        const pending = order.summary?.raw_pending_difference
        const credit = order.summary?.raw_credit_line_total
        const difference = before.amount - (after?.amount ?? 0)
        const currency = payment.currency_code
        const amount = difference / (currency === "irt" ? 10 : 1)
        if (
          !before.amount ||
          pending == null ||
          credit == null ||
          toRials(amountRemaining(payment), currency) !== before.amount ||
          toRials(amount, currency) !== difference ||
          (after && !MathBN.eq(pending, MathBN.mult(amount, -1)))
        ) {
          throw blocked(
            "Order balance, payment balance, and installment basket do not reconcile"
          )
        }
        const owed = MathBN.lt(pending, 0) ? MathBN.mult(pending, -1) : 0
        const payload: Intent = {
          orderId,
          paymentId: payment.id,
          actorId,
          currency,
          before,
          after,
          amount,
          orderVersion: order.version,
          creditBefore: toRials(credit, currency),
          creditAmount: toRials(
            MathBN.gt(amount, owed) ? MathBN.sub(amount, owed) : 0,
            currency
          ),
        }
        signal?.throwIfAborted()
        operation = await service.createInstallmentOperations({
          key,
          attempt_id: attempt.id,
          active_attempt_id: attempt.id,
          kind: action,
          state: "pending",
          payload,
        })
      }

      const intent = operation.payload as Intent
      if (
        intent.orderId !== orderId ||
        intent.paymentId !== payment.id ||
        intent.currency !== payment.currency_code
      ) {
        throw conflict(
          "Saved installment intent no longer matches the order payment"
        )
      }
      let refund = await getRefund(container, payment.id, operation.id)
      if (refund?.status !== RefundStatus.SUCCEEDED) {
        if (operation.state === "pending") {
          const current = await getOrder(container, orderId)
          await validateOrder(container, current, action)
          if (
            current.version !== intent.orderVersion ||
            toRials(amountRemaining(payment, refund?.id), intent.currency) !==
              intent.before.amount ||
            (action === "reduce" &&
              !isDeepStrictEqual(
                reduceBasket(current, attempt.basket as Basket, intent.before),
                intent.after
              ))
          ) {
            throw conflict(
              "Order changed after installment operation confirmation"
            )
          }
        }
        signal?.throwIfAborted()
        const input = {
          payment_id: payment.id,
          amount: intent.amount,
          created_by: intent.actorId,
          idempotency_key: operation.id,
        }
        if (refund?.status === RefundStatus.PENDING) {
          // Core's workflow guard counts the existing pending row; the module excludes
          // it and will resume only after its pending-refund recovery window.
          await resumePendingRefund(container).run({ input })
        } else {
          await refundPaymentWorkflow(container).run({ input })
        }
        payment = await getPayment(container, order, attempt)
        refund = await getRefund(container, payment.id, operation.id)
      }
      operation = await service.retrieveInstallmentOperation(operation.id)
      if (
        operation.state !== "gateway_applied" ||
        refund?.status !== RefundStatus.SUCCEEDED ||
        !MathBN.eq(refund.raw_amount ?? refund.amount, intent.amount) ||
        !MathBN.eq(
          amountRemaining(payment),
          MathBN.div(
            intent.after?.amount ?? 0,
            intent.currency === "irt" ? 10 : 1
          )
        )
      ) {
        throw conflict("Installment refund requires accounting reconciliation")
      }

      // The core workflow replays its amount guard before de-duplicating a refund.
      // Resume only the missing accounting work when the refund has already succeeded.
      const orderService = container.resolve(Modules.ORDER)
      const [transaction] = await orderService.listOrderTransactions({
        order_id: orderId,
        reference: "refund",
        reference_id: refund.id,
      })
      if (
        transaction &&
        !MathBN.eq(transaction.raw_amount ?? transaction.amount, -intent.amount)
      ) {
        throw conflict("Installment refund transaction requires reconciliation")
      }
      if (!transaction) {
        signal?.throwIfAborted()
        await recordRefundTransaction(container).run({
          input: {
            order_id: orderId,
            reference_id: refund.id,
            amount: -intent.amount,
            currency_code: intent.currency,
          },
        })
      }
      if (intent.creditAmount) {
        const current = await getOrder(container, orderId)
        const credit = current.summary?.raw_credit_line_total
        if (credit == null)
          throw conflict("Installment refund credit total is unavailable")
        const credited = toRials(credit, intent.currency) - intent.creditBefore
        if (credited === 0) {
          await validateOrder(container, current, action)
          signal?.throwIfAborted()
          await createOrderCreditLinesWorkflow(container).run({
            input: {
              id: orderId,
              credit_lines: [
                {
                  reference: "installment_refund",
                  reference_id: refund.id,
                  amount:
                    intent.creditAmount / (intent.currency === "irt" ? 10 : 1),
                },
              ],
            },
          })
        } else if (credited !== intent.creditAmount) {
          throw conflict("Installment refund credit requires reconciliation")
        }
      }
      if (action === "cancel") {
        const current = await getOrder(container, orderId)
        if (current.status !== OrderStatus.CANCELED) {
          await validateOrder(container, current, action)
          const currentPayment = await getPayment(container, current, attempt)
          if (!MathBN.eq(amountRemaining(currentPayment), 0)) {
            throw conflict(
              "Order payment changed before installment cancellation"
            )
          }
          signal?.throwIfAborted()
          await cancelOrderWorkflow(container).run({
            input: { order_id: orderId, canceled_by: intent.actorId },
          })
        }
      }
      signal?.throwIfAborted()
      const completed = await service.updateInstallmentOperations({
        id: operation.id,
        state: "completed",
        active_attempt_id: null,
      })
      return { id: completed.id, state: completed.state }
    }
  )
}

export async function refundInstallmentPayment(
  container: Resolver,
  gateway: Gateway,
  attemptId: string,
  input: RefundPaymentInput
): Promise<RefundPaymentOutput> {
  if (gateway !== "snapppay") {
    throw blocked(
      "DigiPay refunds are not supported by this integration; use merchant reconciliation"
    )
  }
  const key = input.context?.idempotency_key
  if (!key || !attemptId || input.data?.attempt_id !== attemptId) {
    throw blocked(
      "An explicitly confirmed installment refund intent is required"
    )
  }

  const service = installments(container)
  return locking(container).execute(
    operationLock(attemptId),
    async (signal) => {
      const [operation] = await service.listInstallmentOperations({
        id: key,
        attempt_id: attemptId,
      })
      const intent = operation?.payload as Intent | undefined
      if (
        !operation ||
        !intent ||
        operation.active_attempt_id !== attemptId ||
        (operation.kind !== "cancel" && operation.kind !== "reduce") ||
        !MathBN.eq(input.amount, intent.amount)
      ) {
        throw blocked(
          "An explicitly confirmed installment refund intent is required"
        )
      }
      const attempt = await service.retrieveInstallmentAttempt(attemptId)
      if (
        attempt.state !== "placed" ||
        attempt.gateway !== gateway ||
        attempt.order_id !== intent.orderId ||
        attempt.currency_code !== intent.currency ||
        !attempt.provider_reference ||
        (operation.kind === "reduce" ? !intent.after : !!intent.after)
      ) {
        throw conflict(
          "Saved installment intent no longer matches the gateway payment"
        )
      }
      if (operation.state === "gateway_applied") return { data: input.data }
      if (
        operation.state !== "pending" &&
        operation.state !== "submitted" &&
        operation.state !== "review"
      ) {
        throw conflict("Installment refund intent cannot be executed")
      }
      const client = getGateway(gateway)
      if (!client) throw conflict("SnappPay is unavailable")
      const reference = attempt.provider_reference
      const merchantReference = attempt.merchant_reference

      if (operation.state === "pending") {
        const before = await client.status(reference, merchantReference)
        if (
          before.status !== "SETTLE" ||
          before.amount !== intent.before.amount
        ) {
          throw conflict(
            "SnappPay settlement does not match the confirmed refund intent"
          )
        }
        signal?.throwIfAborted()
        await service.updateInstallmentOperations({
          id: operation.id,
          state: "submitted",
        })
        signal?.throwIfAborted()
        try {
          if (intent.after)
            await client.reduce(
              reference,
              merchantReference,
              snapBasket(intent.after)
            )
          else await client.cancel(reference, merchantReference)
        } catch {
          // A transport failure is not proof the mutation did not run.
        }
      }

      // Replaying the same intent may only inquire, never resend the mutation.
      const result = await client
        .status(reference, merchantReference)
        .catch(() => undefined)
      if (
        result &&
        (intent.after
          ? result.status === "SETTLE" && result.amount === intent.after.amount
          : result.status === "CANCEL" &&
            (result.amount === 0 || result.amount === intent.before.amount))
      ) {
        signal?.throwIfAborted()
        await service.updateInstallmentOperations({
          id: operation.id,
          state: "gateway_applied",
        })
        return { data: input.data }
      }
      signal?.throwIfAborted()
      await service.updateInstallmentOperations({
        id: operation.id,
        state: "review",
      })
      throw conflict(
        "SnappPay refund is unconfirmed; retry this intent to inquire or reconcile with the merchant"
      )
    }
  )
}

export async function retryDigipayDelivery(
  container: MedusaContainer,
  operationId: string
) {
  const service = installments(container)
  const existing = await service.retrieveInstallmentOperation(operationId)
  await locking(container).execute(
    operationLock(existing.attempt_id),
    async (signal) => {
      const operation = await service.retrieveInstallmentOperation(operationId)
      if (
        operation.kind !== "deliver" ||
        (operation.state !== "pending" && operation.state !== "submitted")
      )
        return

      const { body, attempts, purchaseType } = operation.payload as {
        body: Record<string, unknown>
        attempts: number
        purchaseType?: DigipayPurchaseType
      }
      const resolved = await resolveDigipayGateway(container)
      const client = resolved?.client
      if (!client) throw conflict("DigiPay is unavailable")
      const effectiveType = isDigipayPurchaseType(purchaseType)
        ? purchaseType
        : DIGIPAY_PURCHASE_TYPES.BNPL
      if (attempts >= 3) {
        await service.updateInstallmentOperations({
          id: operation.id,
          state: "review",
        })
        return
      }
      signal?.throwIfAborted()
      await service.updateInstallmentOperations({
        id: operation.id,
        state: "submitted",
        payload: { body, attempts: attempts + 1, purchaseType: effectiveType },
      })
      signal?.throwIfAborted()
      try {
        await client.deliver(body, effectiveType)
      } catch (error) {
        if (
          attempts === 2 ||
          (error instanceof GatewayError && error.definitive)
        ) {
          await service.updateInstallmentOperations({
            id: operation.id,
            state: "review",
          })
        }
        throw conflict("DigiPay delivery is unconfirmed")
      }
      signal?.throwIfAborted()
      await service.updateInstallmentOperations({
        id: operation.id,
        state: "completed",
      })
    }
  )
}
