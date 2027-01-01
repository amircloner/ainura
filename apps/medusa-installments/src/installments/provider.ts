import { createHash, createHmac, randomUUID } from "node:crypto"
import type {
  AuthorizePaymentInput,
  CapturePaymentInput,
  GetPaymentStatusInput,
  ILockingModule,
  InitiatePaymentInput,
  MedusaContainer,
  RefundPaymentInput,
  UpdatePaymentInput,
} from "@medusajs/framework/types"
import {
  AbstractPaymentProvider,
  MedusaError,
  Modules,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentsService from "../modules/installments/service"
import type { Attempt } from "../modules/installments/service"
import { loadCart, prepareCart, snapBasket, toRials } from "./basket"
import { getGateway, installmentConfig, receiptSecret } from "./config"
import {
  DIGIPAY_PURCHASE_TYPES,
  isDigipayPurchaseType,
} from "./digipay-upg"
import { GatewayError, type Gateway } from "./gateways"
import { refundInstallmentPayment } from "./operations"
import { resolveDigipayGateway, resolveDigipayRuntimeConfig } from "./settings"

export const paymentConflict = () =>
  new MedusaError(
    MedusaError.Types.CONFLICT,
    "An installment payment is already in progress or needs review"
  )
const unavailable = () =>
  new MedusaError(
    MedusaError.Types.NOT_ALLOWED,
    "Installment payment is not available"
  )

export type StartContext = {
  cartId: string
  collectionId: string
  requestKey: string
  fingerprint: string
}

export const attemptLock = (cartId: string) => `installment-cart:${cartId}`
export const receiptHash = (token: string) =>
  createHash("sha256").update(token).digest("hex")
export const receiptToken = (receipt: string) =>
  createHmac("sha256", receiptSecret()).update(receipt).digest("base64url")

export async function expireAttempt(
  service: InstallmentsService,
  attempt: Attempt
) {
  if (attempt.state === "failed") return true
  if (attempt.state !== "pending" && attempt.state !== "starting") return false
  if (Date.now() <= new Date(attempt.expires_at).getTime() + 180_000) {
    return false
  }
  if (attempt.gateway === "snapppay" && attempt.provider_reference) {
    const status = await getGateway("snapppay")?.status(
      attempt.provider_reference,
      attempt.merchant_reference
    )
    if (!status || !["PENDING", "CANCEL", "REVERT"].includes(status.status)) {
      return false
    }
    if (
      status.amount !== toRials(attempt.amount, "irr") &&
      !(status.amount === 0 && status.status !== "PENDING")
    ) {
      return false
    }
  }
  await service.updateInstallmentAttempts({
    id: attempt.id,
    state: "failed",
    active_cart_id: null,
  })
  return true
}

export abstract class InstallmentProvider extends AbstractPaymentProvider {
  protected abstract gateway: Gateway

  constructor(
    cradle: Record<string, unknown>,
    options?: Record<string, unknown>
  ) {
    super(cradle, options)
  }

  private get attempts() {
    return this.container[INSTALLMENTS_MODULE] as InstallmentsService
  }

  private get locking() {
    return this.container[Modules.LOCKING] as ILockingModule
  }

  private get resolver() {
    const resolve = ((key: string) =>
      this.container[key]) as MedusaContainer["resolve"]
    return { resolve }
  }

  private async attempt(data?: Record<string, unknown> | null) {
    if (typeof data?.attempt_id !== "string") throw unavailable()
    const attempt = await this.attempts.retrieveInstallmentAttempt(
      data.attempt_id
    )
    if (attempt.gateway !== this.gateway) throw unavailable()
    return attempt
  }

  private async resolveGatewayAndConfig() {
    if (this.gateway === "digipay") {
      const resolved = await resolveDigipayGateway(this.resolver)
      const config =
        resolved?.config ??
        (await resolveDigipayRuntimeConfig(this.resolver).catch(() => undefined))
      return { client: resolved?.client, config }
    }
    return {
      client: getGateway(this.gateway),
      config: installmentConfig(this.gateway),
    }
  }

  async initiatePayment(input: InitiatePaymentInput) {
    const start = (
      input.context as { installment_start?: StartContext } | undefined
    )?.installment_start
    const sessionId = input.data?.session_id
    const { client: gateway, config } = await this.resolveGatewayAndConfig()
    if (!start || typeof sessionId !== "string" || !config?.enabled || !gateway) {
      throw unavailable()
    }
    const defaultProductType: number =
      this.gateway === "digipay" &&
      "defaultProductType" in config &&
      typeof config.defaultProductType === "number"
        ? config.defaultProductType
        : 1

    return this.locking.execute(
      attemptLock(start.cartId),
      async () => {
        const [active] = await this.attempts.listInstallmentAttempts(
          { active_cart_id: start.cartId },
          { take: 1 }
        )
        if (active) throw paymentConflict()
        const cart = await loadCart(this.resolver, start.cartId)
        if (
          !cart ||
          cart.payment_collection?.id !== start.collectionId ||
          input.currency_code !== cart.currency_code
        ) {
          throw unavailable()
        }
        const { basket, phone, fingerprint } = prepareCart(
          cart,
          this.gateway,
          defaultProductType
        )
        if (
          fingerprint !== start.fingerprint ||
          toRials(input.amount, input.currency_code) !== basket.amount
        ) {
          throw paymentConflict()
        }
        const merchantReference = `A${randomUUID().replace(/-/g, "")}`
        const receiptId = randomUUID()
        const attempt = await this.attempts.createInstallmentAttempts({
          gateway: this.gateway,
          cart_id: start.cartId,
          active_cart_id: start.cartId,
          payment_collection_id: start.collectionId,
          payment_session_id: sessionId,
          merchant_reference: merchantReference,
          receipt_id: receiptId,
          receipt_hash: receiptHash(receiptToken(receiptId)),
          request_key: start.requestKey,
          state: "starting",
          currency_code: input.currency_code,
          amount: basket.amount,
          basket,
          fingerprint: start.fingerprint,
          expires_at: new Date(Date.now() + config.maxPayableSeconds * 1000),
        })

        try {
          const { reference, url } = await gateway.start(
            this.gateway === "snapppay"
              ? {
                  ...snapBasket(basket),
                  mobile: `+98${phone.slice(1)}`,
                  returnURL: config.options.callbackUrl,
                  transactionId: merchantReference,
                }
              : {
                  amount: basket.amount,
                  cellNumber: phone,
                  callbackUrl: config.options.callbackUrl,
                  providerId: merchantReference,
                  basketDetailsDto: {
                    basketId: String(basket.id),
                    items: basket.lines.map(
                      ({ productCode, brand, productType, count }) => ({
                        productCode,
                        brand,
                        productType,
                        count,
                      })
                    ),
                  },
                }
          )
          await this.attempts.updateInstallmentAttempts({
            id: attempt.id,
            state: "pending",
            provider_reference: reference,
            payment_url: url,
            expires_at: new Date(Date.now() + config.maxPayableSeconds * 1000),
          })
        } catch {
          // The customer was not given a payment URL. Do not retry issuance in this request.
          await this.attempts.updateInstallmentAttempts({
            id: attempt.id,
            state: "failed",
            active_cart_id: null,
          })
          throw unavailable()
        }
        return {
          id: attempt.id,
          status: PaymentSessionStatus.PENDING,
          data: { attempt_id: attempt.id },
        }
      },
      { timeout: 2 }
    )
  }

  async authorizePayment(input: AuthorizePaymentInput) {
    const attempt = await this.attempt(input.data)
    if (input.context?.idempotency_key !== attempt.payment_session_id) {
      throw unavailable()
    }

    return this.locking.execute(
      attemptLock(attempt.cart_id),
      async () => {
        const current = await this.attempts.retrieveInstallmentAttempt(
          attempt.id
        )
        if (current.state === "verified" || current.state === "placed") {
          return {
            status: PaymentSessionStatus.CAPTURED,
            data: { attempt_id: current.id },
          }
        }
        const { client: gateway } = await this.resolveGatewayAndConfig()
        if (
          !gateway ||
          !current.provider_reference ||
          !current.callback_at ||
          !["ready", "verifying"].includes(current.state)
        ) {
          throw unavailable()
        }
        if (Date.now() - new Date(current.callback_at).getTime() >= 170_000) {
          throw paymentConflict()
        }
        await this.attempts.updateInstallmentAttempts({
          id: current.id,
          state: "verifying",
        })
        const purchaseType = isDigipayPurchaseType(current.purchase_type)
          ? current.purchase_type
          : DIGIPAY_PURCHASE_TYPES.BNPL
        let verifyResult
        try {
          verifyResult = await gateway.verify(
            current.provider_reference,
            current.merchant_reference,
            toRials(current.amount, "irr"),
            current.tracking_code ?? undefined,
            purchaseType
          )
        } catch (error) {
          if (error instanceof GatewayError && error.definitive) {
            await this.attempts.updateInstallmentAttempts({
              id: current.id,
              state: "failed",
              active_cart_id: null,
            })
          }
          throw unavailable()
        }
        await this.attempts.updateInstallmentAttempts({
          id: current.id,
          state: "verified",
          ...(verifyResult
            ? {
                payment_gateway: verifyResult.paymentGateway,
                rrn: verifyResult.rrn ?? current.rrn ?? null,
                verify_details: verifyResult as unknown as Record<
                  string,
                  unknown
                >,
              }
            : {}),
        })
        return {
          status: PaymentSessionStatus.CAPTURED,
          data: { attempt_id: current.id },
        }
      },
      { timeout: 2 }
    )
  }

  async updatePayment(input: UpdatePaymentInput) {
    const attempt = await this.attempt(input.data)
    if (
      input.currency_code !== attempt.currency_code ||
      toRials(input.amount, input.currency_code) !==
        toRials(attempt.amount, "irr")
    ) {
      throw paymentConflict()
    }
    return { data: { attempt_id: attempt.id } }
  }

  async deletePayment({ data }: CapturePaymentInput) {
    if (typeof data?.attempt_id === "string") {
      const attempt = await this.attempt(data)
      await this.locking.execute(
        attemptLock(attempt.cart_id),
        async () => {
          if (
            !(await expireAttempt(
              this.attempts,
              await this.attempts.retrieveInstallmentAttempt(attempt.id)
            ))
          ) {
            throw paymentConflict()
          }
        },
        { timeout: 2 }
      )
    }
    return { data }
  }

  async cancelPayment({ data }: CapturePaymentInput) {
    const attempt = await this.attempt(data)
    // Core compensation cannot go through an irreversible merchant cancellation.
    if (attempt.state === "verified") throw paymentConflict()
    return this.deletePayment({ data })
  }

  async capturePayment({ data }: CapturePaymentInput) {
    const attempt = await this.attempt(data)
    if (!["verified", "placed"].includes(attempt.state)) throw unavailable()
    return { data }
  }

  async refundPayment(input: RefundPaymentInput) {
    const attempt = await this.attempt(input.data)
    return refundInstallmentPayment(
      this.resolver,
      this.gateway,
      attempt.id,
      input
    )
  }

  async retrievePayment({ data }: CapturePaymentInput) {
    return { data }
  }

  async getPaymentStatus({ data }: GetPaymentStatusInput) {
    const attempt = await this.attempt(data)
    return {
      status: ["verified", "placed"].includes(attempt.state)
        ? PaymentSessionStatus.CAPTURED
        : attempt.state === "failed"
          ? PaymentSessionStatus.ERROR
          : PaymentSessionStatus.PENDING,
      data,
    }
  }

  async getWebhookActionAndData() {
    return { action: PaymentActions.NOT_SUPPORTED }
  }
}
