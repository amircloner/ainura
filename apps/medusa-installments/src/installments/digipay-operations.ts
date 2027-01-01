import { randomUUID } from "node:crypto"
import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MathBN,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentsService from "../modules/installments/service"
import type { Basket } from "./basket"
import { toRials } from "./basket"
import {
  describeDigipayError,
  DIGIPAY_PURCHASE_TYPES,
  isDeliveryRequiredForPurchaseType,
  isDigipayPurchaseType,
  isDigipayRefundType,
  refundTypeForPurchaseType,
  type DigipayPurchaseType,
  type DigipayRefundAdditionalInfo,
  type DigipayRefundInquiryOutcome,
  type DigipayRefundStatusCode,
  type DigipayRefundType,
} from "./digipay-upg"
import { GatewayError } from "./gateways"
import {
  recordDigipayConnectionTest,
  resolveDigipayGateway,
} from "./settings"

type Resolver = Pick<MedusaContainer, "resolve">

export type DigipayRefundOperationPayload = {
  providerId: string
  saleTrackingCode: string
  refundType: DigipayRefundType
  amount: number
  customerName?: string
  description?: string
  saleOrderId?: string
  refundTrackingCode?: string | null
  inquiryStatus?: DigipayRefundStatusCode | null
  resultCode?: number | null
  errorCode?: number | null
  errorMessage?: string | null
  documented?: boolean
  notFound?: boolean
  destinationType?: number | null
  destination?: string | null
  bankRefNumbers?: string[] | null
  transferDate?: number | null
  additionalInfo?: DigipayRefundAdditionalInfo | null
  submittedAt?: string | null
  lastInquiryAt?: string | null
  inquiryCount?: number
  actorId?: string
}

const conflict = (message: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, message)
const invalid = (message: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, message)
const notAllowed = (message: string) =>
  new MedusaError(MedusaError.Types.NOT_ALLOWED, message)

const db = (container: Resolver) =>
  container.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
const locking = (container: Resolver) =>
  container.resolve(Modules.LOCKING)

export async function testDigipayConnection(container: Resolver) {
  const resolved = await resolveDigipayGateway(container)
  if (!resolved) {
    throw invalid(
      "DigiPay credentials and callback URL must be configured before testing connection"
    )
  }
  try {
    const res = await resolved.client.testConnection()
    const message = res.expiresIn
      ? `OAuth token issued (TTL ${res.expiresIn}s)`
      : "OAuth token issued"
    await recordDigipayConnectionTest(container, { ok: true, message })
    return {
      ok: true,
      expires_in: res.expiresIn ?? null,
      scope: res.scope ?? null,
      message,
    }
  } catch (error) {
    const code = error instanceof GatewayError ? error.code : undefined
    const message =
      code === 401
        ? "Authentication failed (HTTP 401): verify Client ID, Client Secret, Username, and Password"
        : code
          ? `DigiPay request failed (HTTP ${code})`
          : "Unable to reach DigiPay OAuth endpoint"
    await recordDigipayConnectionTest(container, { ok: false, message })
    return {
      ok: false,
      expires_in: null,
      scope: null,
      message,
    }
  }
}

export async function createDigipayRefund(
  container: MedusaContainer,
  input: {
    attemptId?: string
    orderId?: string
    amountRials?: number
    refundType?: number
    customerName?: string
    description?: string
    saleOrderId?: string
    idempotencyKey?: string
    actorId?: string
  }
) {
  const service = db(container)
  const resolved = await resolveDigipayGateway(container)
  if (!resolved) {
    throw conflict("DigiPay is not configured")
  }
  if (resolved.config && !resolved.config.refundEnabled) {
    throw notAllowed("DigiPay Refund API is disabled in settings")
  }

  let attempt
  if (input.attemptId) {
    attempt = await service.retrieveInstallmentAttempt(input.attemptId)
  } else if (input.orderId) {
    const [found] = await service.listInstallmentAttempts(
      { gateway: "digipay", order_id: input.orderId },
      { take: 1 }
    )
    attempt = found
  }
  if (!attempt || attempt.gateway !== "digipay") {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "DigiPay transaction not found"
    )
  }
  if (
    !["verified", "placed"].includes(attempt.state) ||
    !attempt.tracking_code
  ) {
    throw conflict(
      "DigiPay refund requires a verified or placed transaction with a tracking code"
    )
  }

  const derivedType =
    input.refundType !== undefined
      ? isDigipayRefundType(input.refundType)
        ? input.refundType
        : undefined
      : refundTypeForPurchaseType(attempt.purchase_type)
  if (derivedType === undefined) {
    throw invalid(
      "Unsupported DigiPay refund type for this purchase; specify 0 (Debit), 5 (Credit), 11 (Wallet), or 13 (BNPL)"
    )
  }

  const requestKey = (input.idempotencyKey ?? randomUUID()).toLowerCase()
  const key = `digi-refund:${attempt.id}:${requestKey}`
  const providerId = `rfnd_${requestKey.replace(/-/g, "")}`

  return locking(container).execute(
    `digipay-refund:${attempt.id}`,
    async () => {
      const [existing] = await service.listInstallmentOperations(
        { key },
        { take: 1 }
      )
      if (existing) {
        if (existing.state === "submitted") {
          return inquireDigipayRefundOperation(container, existing.id)
        }
        return {
          operation: existing,
          inquiry: null,
        }
      }

      const priorRefunds = await service.listInstallmentOperations({
        attempt_id: attempt.id,
        kind: "refund",
      })
      const hasInFlight = priorRefunds.some(
        (op) => op.state === "pending" || op.state === "submitted"
      )
      if (hasInFlight) {
        throw conflict(
          "A DigiPay refund is already pending for this transaction; inquire its status before submitting another"
        )
      }

      const totalAmount = toRials(attempt.amount, "irr")
      const alreadyRefunded = priorRefunds
        .filter((op) => op.state === "completed")
        .reduce((sum, op) => {
          const amt = Number(
            (op.payload as DigipayRefundOperationPayload)?.amount ?? 0
          )
          return sum + (Number.isSafeInteger(amt) && amt > 0 ? amt : 0)
        }, 0)

      const remaining = totalAmount - alreadyRefunded
      if (remaining <= 0) {
        throw conflict("This DigiPay transaction has already been fully refunded")
      }

      const amount = input.amountRials ?? remaining
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > remaining) {
        throw invalid(
          `Refund amount must be a positive integer in Rials not exceeding remaining balance (${remaining})`
        )
      }

      const payload: DigipayRefundOperationPayload = {
        providerId,
        saleTrackingCode: attempt.tracking_code!,
        refundType: derivedType,
        amount,
        ...(input.customerName?.trim()
          ? { customerName: input.customerName.trim() }
          : {}),
        ...(input.description?.trim()
          ? { description: input.description.trim() }
          : {}),
        ...(input.saleOrderId?.trim()
          ? { saleOrderId: input.saleOrderId.trim() }
          : {}),
        refundTrackingCode: null,
        inquiryStatus: null,
        resultCode: null,
        errorCode: null,
        errorMessage: null,
        submittedAt: new Date().toISOString(),
        inquiryCount: 0,
        actorId: input.actorId,
      }

      const operation = await service.createInstallmentOperations({
        key,
        attempt_id: attempt.id,
        kind: "refund",
        state: "pending",
        payload,
      })

      const submit = await resolved.client.refund(
        {
          providerId,
          amount,
          saleTrackingCode: attempt.tracking_code!,
          customerName: payload.customerName,
          description: payload.description,
          ...(payload.saleOrderId
            ? { additionalInfo: { saleOrderId: payload.saleOrderId } }
            : {}),
        },
        derivedType
      )

      if (submit.outcome === "registered") {
        await service.updateInstallmentOperations({
          id: operation.id,
          state: "submitted",
          payload: {
            ...payload,
            refundTrackingCode: submit.trackingCode,
          },
        })
        return inquireDigipayRefundOperation(container, operation.id)
      }

      if (submit.outcome === "duplicate_mismatch") {
        await service.updateInstallmentOperations({
          id: operation.id,
          state: "review",
          payload: {
            ...payload,
            errorCode: 6024,
            errorMessage: submit.message ?? describeDigipayError(6024) ?? null,
            documented: true,
          },
        })
        // Per Section 12: on 6024, inquire existing refund under the same providerId.
        const inquiry = await resolved.client.refundInquiry(
          providerId,
          derivedType
        )
        const updated = await service.retrieveInstallmentOperation(operation.id)
        return { operation: updated, inquiry }
      }

      if (submit.outcome === "rejected") {
        const updated = await service.updateInstallmentOperations({
          id: operation.id,
          state: "review",
          payload: {
            ...payload,
            errorCode: submit.code,
            errorMessage:
              submit.message ?? describeDigipayError(submit.code) ?? null,
            documented: submit.documented,
          },
        })
        return { operation: updated, inquiry: null }
      }

      // Uncertain / network failure: keep submitted with same providerId so Inquiry resolves it.
      const updated = await service.updateInstallmentOperations({
        id: operation.id,
        state: "submitted",
        payload: {
          ...payload,
          errorCode: submit.code ?? null,
          errorMessage:
            submit.message ??
            "Result uncertain during registration; poll Refund Inquiry with the same providerId",
        },
      })
      return { operation: updated, inquiry: null }
    },
    { timeout: 3 }
  )
}

export async function inquireDigipayRefundOperation(
  container: MedusaContainer,
  operationId: string
): Promise<{
  operation: Awaited<ReturnType<InstallmentsService["retrieveInstallmentOperation"]>>
  inquiry: DigipayRefundInquiryOutcome
}> {
  const service = db(container)
  const resolved = await resolveDigipayGateway(container)
  if (!resolved) {
    throw conflict("DigiPay is not configured")
  }

  const existing = await service.retrieveInstallmentOperation(operationId)
  if (existing.kind !== "refund") {
    throw invalid("Operation is not a DigiPay refund")
  }

  return locking(container).execute(
    `digipay-refund-inquiry:${existing.id}`,
    async () => {
      const operation = await service.retrieveInstallmentOperation(operationId)
      const payload = operation.payload as DigipayRefundOperationPayload
      const inquiryId = payload.refundTrackingCode || payload.providerId
      const inquiry = await resolved.client.refundInquiry(
        inquiryId,
        payload.refundType
      )
      const nowIso = new Date().toISOString()
      const inquiryCount = (payload.inquiryCount ?? 0) + 1

      if (inquiry.outcome === "succeeded") {
        const updated = await service.updateInstallmentOperations({
          id: operation.id,
          state: "completed",
          payload: {
            ...payload,
            refundTrackingCode:
              inquiry.data.trackingCode || payload.refundTrackingCode || null,
            inquiryStatus: inquiry.data.status,
            resultCode: inquiry.data.resultCode ?? 0,
            transferDate: inquiry.data.transferDate ?? null,
            destinationType: inquiry.data.destinationType ?? null,
            destination: inquiry.data.destination ?? null,
            bankRefNumbers: inquiry.data.bankRefNumbers ?? null,
            additionalInfo: inquiry.data.additionalInfo ?? null,
            errorCode: null,
            errorMessage: null,
            notFound: false,
            lastInquiryAt: nowIso,
            inquiryCount,
          },
        })
        return { operation: updated, inquiry }
      }

      if (inquiry.outcome === "pending") {
        const updated = await service.updateInstallmentOperations({
          id: operation.id,
          state: "submitted",
          payload: {
            ...payload,
            refundTrackingCode:
              inquiry.data.trackingCode || payload.refundTrackingCode || null,
            inquiryStatus: inquiry.data.status,
            resultCode: inquiry.data.resultCode ?? null,
            destinationType: inquiry.data.destinationType ?? null,
            destination: inquiry.data.destination ?? null,
            additionalInfo: inquiry.data.additionalInfo ?? null,
            lastInquiryAt: nowIso,
            inquiryCount,
          },
        })
        return { operation: updated, inquiry }
      }

      if (inquiry.outcome === "failed") {
        const updated = await service.updateInstallmentOperations({
          id: operation.id,
          state: "review",
          payload: {
            ...payload,
            refundTrackingCode:
              inquiry.data.trackingCode || payload.refundTrackingCode || null,
            inquiryStatus: inquiry.data.status,
            resultCode: inquiry.resultCode ?? null,
            errorCode: inquiry.resultCode ?? null,
            errorMessage:
              inquiry.errorDescription ??
              inquiry.data.resultMessage ??
              "Refund failed at DigiPay",
            documented: inquiry.documented,
            destinationType: inquiry.data.destinationType ?? null,
            destination: inquiry.data.destination ?? null,
            additionalInfo: inquiry.data.additionalInfo ?? null,
            lastInquiryAt: nowIso,
            inquiryCount,
          },
        })
        return { operation: updated, inquiry }
      }

      if (inquiry.outcome === "not_found") {
        const updated = await service.updateInstallmentOperations({
          id: operation.id,
          state: "review",
          payload: {
            ...payload,
            errorCode: 1121,
            errorMessage: inquiry.message ?? describeDigipayError(1121) ?? null,
            notFound: true,
            documented: true,
            lastInquiryAt: nowIso,
            inquiryCount,
          },
        })
        return { operation: updated, inquiry }
      }

      // Per Section 12: discard transient/other inquiry error and retry later without changing state.
      const updated = await service.updateInstallmentOperations({
        id: operation.id,
        payload: {
          ...payload,
          lastInquiryAt: nowIso,
          inquiryCount,
        },
      })
      return { operation: updated, inquiry }
    },
    { timeout: 3 }
  )
}

export async function directDigipayRefundInquiry(
  container: Resolver,
  inquiryId: string,
  refundType: DigipayRefundType
): Promise<DigipayRefundInquiryOutcome> {
  const resolved = await resolveDigipayGateway(container)
  if (!resolved) {
    throw conflict("DigiPay is not configured")
  }
  return resolved.client.refundInquiry(inquiryId, refundType)
}

export async function triggerDigipayDeliveryForAttempt(
  container: MedusaContainer,
  attemptId: string,
  override?: {
    invoiceNumber?: string
    deliveryDate?: number
    products?: string[]
  }
) {
  const service = db(container)
  const resolved = await resolveDigipayGateway(container)
  if (!resolved) {
    throw conflict("DigiPay is not configured")
  }
  const attempt = await service.retrieveInstallmentAttempt(attemptId)
  if (attempt.gateway !== "digipay") {
    throw invalid("Transaction is not a DigiPay payment")
  }
  if (!attempt.tracking_code) {
    throw conflict("DigiPay transaction has no tracking code")
  }
  const purchaseType: DigipayPurchaseType = isDigipayPurchaseType(
    attempt.purchase_type
  )
    ? attempt.purchase_type
    : DIGIPAY_PURCHASE_TYPES.BNPL
  if (!isDeliveryRequiredForPurchaseType(purchaseType)) {
    throw invalid(
      "Delivery Order is only required for DigiPay Credit (type=5) and BNPL (type=13)"
    )
  }

  const basket = attempt.basket as Basket
  const products =
    override?.products?.filter((p) => p.trim().length > 0) ??
    basket.lines.map((line) => line.name).filter((name) => name.trim().length > 0)
  if (!products.length) {
    throw invalid("At least one product name is required for Delivery Order")
  }

  const invoiceNumber =
    override?.invoiceNumber?.trim() ||
    attempt.confirmation ||
    attempt.order_id ||
    attempt.merchant_reference
  const deliveryDate = override?.deliveryDate ?? Date.now()
  const key = `digi-delivery:${attempt.id}`

  let [operation] = await service.listInstallmentOperations(
    { key },
    { take: 1 }
  )
  if (!operation) {
    operation = await service.createInstallmentOperations({
      key,
      attempt_id: attempt.id,
      kind: "deliver",
      state: "pending",
      payload: {
        attempts: 0,
        purchaseType,
        body: {
          deliveryDate,
          invoiceNumber,
          trackingCode: attempt.tracking_code,
          products,
        },
      },
    })
  } else if (operation.state === "completed") {
    return operation
  }

  const payload = operation.payload as {
    body: Record<string, unknown>
    attempts: number
    purchaseType?: DigipayPurchaseType
  }
  const effectiveType = isDigipayPurchaseType(payload.purchaseType)
    ? payload.purchaseType
    : purchaseType

  await service.updateInstallmentOperations({
    id: operation.id,
    state: "submitted",
    payload: {
      ...payload,
      purchaseType: effectiveType,
      attempts: (payload.attempts ?? 0) + 1,
    },
  })

  try {
    await resolved.client.deliver(payload.body, effectiveType)
  } catch (error) {
    await service.updateInstallmentOperations({
      id: operation.id,
      state: "review",
      payload: {
        ...payload,
        purchaseType: effectiveType,
        attempts: (payload.attempts ?? 0) + 1,
        errorCode: error instanceof GatewayError ? (error.code ?? null) : null,
      },
    })
    throw conflict("DigiPay Delivery Order request failed")
  }

  return service.updateInstallmentOperations({
    id: operation.id,
    state: "completed",
  })
}

export async function listAdminDigipayTransactions(
  container: Resolver,
  filters: { state?: string; q?: string; limit?: number; offset?: number }
) {
  const service = db(container)
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100)
  const offset = Math.max(filters.offset ?? 0, 0)
  const where: Record<string, unknown> = { gateway: "digipay" }
  if (filters.state && filters.state !== "all") {
    where.state = filters.state
  }

  const [allAttempts] = await service.listAndCountInstallmentAttempts(where, {
    order: { created_at: "DESC" },
    take: 500,
  })
  const queryText = filters.q?.trim().toLowerCase()
  const filtered = queryText
    ? allAttempts.filter((a) =>
        [a.id, a.order_id, a.confirmation, a.tracking_code, a.merchant_reference, a.rrn]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(queryText))
      )
    : allAttempts

  const page = filtered.slice(offset, offset + limit)
  const attemptIds = page.map((a) => a.id)
  const operations = attemptIds.length
    ? await service.listInstallmentOperations(
        { attempt_id: attemptIds },
        { order: { created_at: "DESC" } }
      )
    : []

  const opsByAttempt = new Map<string, typeof operations>()
  for (const op of operations) {
    const list = opsByAttempt.get(op.attempt_id) ?? []
    list.push(op)
    opsByAttempt.set(op.attempt_id, list)
  }

  return {
    transactions: page.map((attempt) => {
      const attemptOps = opsByAttempt.get(attempt.id) ?? []
      const deliveries = attemptOps.filter((op) => op.kind === "deliver")
      const refunds = attemptOps.filter((op) => op.kind === "refund")
      const amountRials = Number(MathBN.convert(attempt.amount))
      const refundedRials = refunds
        .filter((op) => op.state === "completed")
        .reduce((sum, op) => {
          const amt = Number(
            (op.payload as DigipayRefundOperationPayload)?.amount ?? 0
          )
          return sum + (Number.isSafeInteger(amt) && amt > 0 ? amt : 0)
        }, 0)
      return {
        id: attempt.id,
        order_id: attempt.order_id,
        confirmation: attempt.confirmation,
        cart_id: attempt.cart_id,
        merchant_reference: attempt.merchant_reference,
        provider_reference: attempt.provider_reference,
        tracking_code: attempt.tracking_code,
        purchase_type: attempt.purchase_type ?? DIGIPAY_PURCHASE_TYPES.BNPL,
        payment_gateway: attempt.payment_gateway ?? null,
        rrn: attempt.rrn ?? null,
        credit_provider: attempt.credit_provider ?? null,
        repayment_option: attempt.repayment_option ?? null,
        verify_details: attempt.verify_details ?? null,
        state: attempt.state,
        currency_code: attempt.currency_code,
        amount_rials: amountRials,
        refunded_rials: refundedRials,
        refundable_rials: Math.max(0, amountRials - refundedRials),
        delivery_required: isDeliveryRequiredForPurchaseType(
          attempt.purchase_type
        ),
        created_at: attempt.created_at,
        callback_at: attempt.callback_at,
        deliveries,
        refunds,
      }
    }),
    count: filtered.length,
    limit,
    offset,
  }
}

export function logDigipayWarning(container: Resolver, message: string) {
  try {
    container.resolve(ContainerRegistrationKeys.LOGGER).warn(message)
  } catch {
    // ignore logger unavailable in unit tests
  }
}
