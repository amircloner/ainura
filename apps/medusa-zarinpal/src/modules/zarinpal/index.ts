import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from '@medusajs/framework/types'
import {
  AbstractPaymentProvider,
  MathBN,
  MedusaError,
  ModuleProvider,
  Modules,
  PaymentActions,
  PaymentSessionStatus,
} from '@medusajs/framework/utils'

export type ZarinpalOptions = {
  merchantId: string
  sandbox?: boolean
  callbackUrl: string
  description?: string
}

const CURRENCIES: Record<string, string> = { irt: 'IRT', irr: 'IRR' }
const VERIFIED = [100, 101]

export class ZarinpalProvider extends AbstractPaymentProvider<ZarinpalOptions> {
  static identifier = 'zarinpal'

  constructor(cradle: Record<string, unknown>, options: ZarinpalOptions) { super(cradle, options) }

  private get base(): string {
    return this.config.sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com'
  }

  // A 4xx answer is a known refusal and fails the session. An outage or an
  // unreadable answer leaves the payment unknown: it throws, so the session
  // stays pending and the customer can retry.
  private async call(path: 'request.json' | 'verify.json', body: Record<string, unknown>) {
    const response = await fetch(`${this.base}/pg/v4/payment/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ merchant_id: this.config.merchantId, ...body }),
      signal: AbortSignal.timeout(15_000),
    })
    const json: any = await response.json().catch(() => undefined)
    if (response.status >= 500 || !json) {
      throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE,
        `Zarinpal ${path} is unavailable (HTTP ${response.status})`)
    }
    const data = (json.data ?? {}) as Record<string, unknown>
    const error = ([json.errors].flat().find(Boolean) ?? {}) as Record<string, unknown>
    return { ok: response.ok, data, status: response.status,
      code: Number(error.code ?? data.code), message: String(error.message ?? data.message ?? '') }
  }

  async initiatePayment({ amount, currency_code, data, context }: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const currency = CURRENCIES[currency_code.toLowerCase()]
    const value = Number(MathBN.convert(amount))
    if (!currency) throw new MedusaError(MedusaError.Types.INVALID_DATA, `Zarinpal does not support currency ${currency_code}`)
    if (!Number.isSafeInteger(value) || value <= 0) throw new MedusaError(MedusaError.Types.INVALID_DATA, 'Zarinpal requires a positive whole amount')
    const email = context?.customer?.email
    const mobile = context?.customer?.phone?.trim()
    const result = await this.call('request.json', {
      amount: value,
      currency,
      callback_url: this.config.callbackUrl,
      description: this.config.description ?? 'پرداخت سفارش',
      metadata: {
        order_id: data?.session_id,
        ...(email && !email.endsWith('@phone.invalid') ? { email } : {}),
        ...(mobile && /^(\+?98|0)?9\d{9}$/.test(mobile) ? { mobile } : {}),
      },
    })
    const authority = result.data.authority
    if (!result.ok || typeof authority !== 'string' || !/^[A-Za-z0-9]{16,64}$/.test(authority)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA,
        `Zarinpal request failed (${result.code || result.status}): ${result.message}`)
    }
    return {
      id: authority,
      status: PaymentSessionStatus.PENDING,
      data: { session_id: data?.session_id, authority, amount: value, currency,
        payment_url: `${this.base}/pg/StartPay/${authority}` },
    }
  }

  async authorizePayment({ data }: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const { authority, amount } = data ?? {}
    if (typeof authority !== 'string' || typeof amount !== 'number') return { status: PaymentSessionStatus.ERROR, data }
    const result = await this.call('verify.json', { amount, authority })
    if (result.ok && Number.isNaN(result.code)) {
      throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, 'Zarinpal verify returned an unreadable result')
    }
    if (!VERIFIED.includes(result.code)) {
      return { status: PaymentSessionStatus.ERROR,
        data: { ...data, verify_code: result.code || result.status, verify_message: result.message } }
    }
    const { ref_id, card_pan, card_hash, fee, fee_type } = result.data
    return {
      status: PaymentSessionStatus.CAPTURED,
      data: { ...data, ref_id, card_pan, card_hash, fee, fee_type, verified_at: new Date().toISOString() },
    }
  }

  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const { data } = input
    if (typeof data?.authority === 'string' && typeof data.amount === 'number' && MathBN.eq(input.amount, data.amount)) return { data }
    return this.initiatePayment(input)
  }

  async capturePayment({ data }: CapturePaymentInput): Promise<CapturePaymentOutput> { return { data } }
  async retrievePayment({ data }: RetrievePaymentInput): Promise<RetrievePaymentOutput> { return { data } }
  async deletePayment({ data }: DeletePaymentInput): Promise<DeletePaymentOutput> { return { data } }

  async cancelPayment({ data }: CancelPaymentInput): Promise<CancelPaymentOutput> {
    if (data?.verified_at) {
      const logger = this.container.logger as Logger | undefined
      const message = `Zarinpal payment captured but not recorded; refund it from the panel. authority=${data.authority} ref_id=${data.ref_id} amount=${data.amount}`
      logger ? logger.error(message) : console.error(message)
    }
    return { data }
  }

  // ponytail: refunds go through the Zarinpal panel; implement refund.json once its request shape is verified.
  async refundPayment(_input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, 'Zarinpal refunds must be issued from the Zarinpal panel')
  }

  async getPaymentStatus({ data }: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    return { status: data?.verified_at ? PaymentSessionStatus.CAPTURED : PaymentSessionStatus.PENDING, data }
  }

  async getWebhookActionAndData(_data: ProviderWebhookPayload['payload']): Promise<WebhookActionResult> {
    return { action: PaymentActions.NOT_SUPPORTED }
  }
}

export default ModuleProvider(Modules.PAYMENT, { services: [ZarinpalProvider] })
