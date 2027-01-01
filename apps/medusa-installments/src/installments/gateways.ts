import {
  describeDigipayError,
  DIGIPAY_PURCHASE_TYPES,
  DIGIPAY_REFUND_STATUS,
  DIGIPAY_UPG_TICKET_TYPE,
  DOCUMENTED_REFUND_ERROR_CODES,
  isDeliveryRequiredForPurchaseType,
  isDigipayPurchaseType,
  isDigipayRefundType,
  PURCHASE_TYPE_TO_PAYMENT_GATEWAY,
  type DigipayPurchaseType,
  type DigipayRefundInquiryData,
  type DigipayRefundInquiryOutcome,
  type DigipayRefundRequest,
  type DigipayRefundStatusCode,
  type DigipayRefundSubmitResult,
  type DigipayRefundType,
  type DigipayVerifyResult,
} from "./digipay-upg"

export type Gateway = "snapppay" | "digipay"

export type GatewayOptions = {
  clientId: string
  clientSecret: string
  username: string
  password: string
  apiUrl: string
  callbackUrl: string
  redirectOrigins: string[]
  version?: string
  forceInstallment?: boolean
  cacheTokens?: boolean
}

export class GatewayError extends Error {
  readonly definitive: boolean
  readonly code?: number

  constructor(definitive = false, code?: number) {
    super("Installment gateway request failed")
    this.name = "GatewayError"
    this.definitive = definitive
    this.code = code
  }
}

class RetryableGatewayError extends GatewayError {}

type JsonObject = Record<string, unknown>

type CachedToken = {
  accessToken: string
  refreshToken?: string
  expiresAt: number
}

const SNAP_PAYMENT = "/api/online/payment/v1"
const REQUEST_TIMEOUT = 5_000
const TOKEN_REFRESH_SKEW_MS = 60_000

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new GatewayError()
  }
  return value as JsonObject
}

function optionalObject(value: unknown): JsonObject | null {
  if (value == null) {
    return null
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    return null
  }
  return value as JsonObject
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function optionalNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null
}

function safeInteger(value: unknown, minimum = 1): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum
  ) {
    throw new GatewayError()
  }
  return value
}

function httpsUrl(value: unknown): URL {
  try {
    if (
      typeof value === "string" &&
      /^https:\/\/[^/]/i.test(value) &&
      !/[\s\x00-\x1f\x7f\\]/.test(value)
    ) {
      const url = new URL(value)
      if (!url.username && !url.password) {
        return url
      }
    }
  } catch {
    // URL errors can contain the untrusted input.
  }
  throw new GatewayError()
}

export class GatewayClient {
  private readonly gateway: Gateway
  private readonly options: GatewayOptions
  private readonly apiUrl: string
  private readonly redirectOrigins: Set<string>
  private cachedToken?: CachedToken

  constructor(gateway: Gateway, options: GatewayOptions) {
    const api = httpsUrl(options.apiUrl)
    const callback = httpsUrl(options.callbackUrl)
    if (
      api.href.includes("?") ||
      api.href.includes("#") ||
      callback.href.includes("#") ||
      !options.redirectOrigins.length ||
      ![
        options.clientId,
        options.clientSecret,
        options.username,
        options.password,
      ].every(nonempty) ||
      options.clientId.includes(":") ||
      (gateway === "digipay" &&
        !/^\d{4}-\d{2}-\d{2}$/.test(options.version ?? ""))
    ) {
      throw new GatewayError()
    }
    this.gateway = gateway
    this.options = { ...options }
    this.apiUrl = api.href.replace(/\/+$/, "")
    this.redirectOrigins = new Set(
      options.redirectOrigins.map((value) => {
        const url = httpsUrl(value)
        if (url.href !== `${url.origin}/`) {
          throw new GatewayError()
        }
        return url.origin
      })
    )
  }

  async testConnection(): Promise<{
    ok: true
    expiresIn?: number
    scope?: string
  }> {
    this.cachedToken = undefined
    const token = await this.fetchPasswordToken()
    if (this.options.cacheTokens) {
      this.cachedToken = token.cached
    }
    return {
      ok: true,
      ...(token.expiresIn !== undefined ? { expiresIn: token.expiresIn } : {}),
      ...(token.scope ? { scope: token.scope } : {}),
    }
  }

  async eligible(
    amount: number
  ): Promise<{ eligible: boolean; title?: string; description?: string }> {
    safeInteger(amount)
    // UPG provides no merchant eligibility endpoint; eligibility depends on merchant config.
    if (this.gateway === "digipay") {
      return { eligible: true }
    }
    const auth = await this.authenticate()
    const path = `/api/online/offer/v1/eligible?amount=${amount}&paymentMethodTypes=INSTALLMENT`
    const {
      eligible,
      title_message: title,
      description,
    } = await this.snap(path, auth)
    if (
      typeof eligible !== "boolean" ||
      (title !== undefined && typeof title !== "string") ||
      (description !== undefined && typeof description !== "string")
    ) {
      throw new GatewayError()
    }
    return { eligible, title, description }
  }

  async start(body: JsonObject): Promise<{ reference: string; url: string }> {
    safeInteger(body.amount)
    const snap = this.gateway === "snapppay"
    if (
      !nonempty(snap ? body.transactionId : body.providerId) ||
      (snap ? body.returnURL : body.callbackUrl) !== this.options.callbackUrl
    ) {
      throw new GatewayError()
    }
    const auth = await this.authenticate()
    let reference: unknown
    let redirect: unknown
    if (snap) {
      const payload = { ...body }
      if (this.options.forceInstallment) {
        payload.forcedPaymentMethodTypes = ["INSTALLMENT"]
      } else {
        delete payload.forcedPaymentMethodTypes
      }
      const reply = await this.snap(`${SNAP_PAYMENT}/token`, auth, payload)
      reference = reply.paymentToken
      redirect = reply.paymentPageUrl
    } else {
      const reply = await this.digiWithAuthRetry(
        `/tickets/business?type=${DIGIPAY_UPG_TICKET_TYPE}`,
        auth,
        body
      )
      reference = reply.ticket
      redirect = reply.redirectUrl
    }
    const url = httpsUrl(redirect)
    if (!nonempty(reference) || !this.redirectOrigins.has(url.origin)) {
      throw new GatewayError()
    }
    return { reference, url: url.href }
  }

  async verify(
    reference: string,
    merchantReference: string,
    amount: number,
    trackingCode?: string,
    purchaseType: DigipayPurchaseType = DIGIPAY_PURCHASE_TYPES.BNPL
  ): Promise<DigipayVerifyResult | void> {
    safeInteger(amount)
    if (!nonempty(reference) || !nonempty(merchantReference)) {
      throw new GatewayError()
    }
    if (this.gateway === "digipay") {
      if (!nonempty(trackingCode) || !isDigipayPurchaseType(purchaseType)) {
        throw new GatewayError()
      }
      const expectedGateway = PURCHASE_TYPE_TO_PAYMENT_GATEWAY[purchaseType]
      const auth = await this.authenticate()
      const body = { trackingCode, providerId: merchantReference }
      const verifyPath = `/purchases/verify?type=${purchaseType}`
      for (let attempt = 0; ; attempt++) {
        try {
          const reply = await this.digiWithAuthRetry(verifyPath, auth, body)
          if (
            reply.amount !== amount ||
            reply.providerId !== merchantReference ||
            reply.trackingCode !== trackingCode ||
            typeof reply.paymentGateway !== "number" ||
            (expectedGateway !== undefined &&
              reply.paymentGateway !== expectedGateway)
          ) {
            throw new GatewayError()
          }
          const addInfo = optionalObject(reply.additionalInfo)
          const creditInfo = optionalObject(reply.creditProviderInfo)
          return {
            trackingCode,
            providerId: merchantReference,
            amount,
            paymentGateway: reply.paymentGateway,
            rrn: optionalString(reply.rrn),
            fpCode: optionalString(reply.fpCode),
            fpName: optionalString(reply.fpName),
            terminalId: optionalString(reply.terminalId),
            maskedPan: optionalString(reply.maskedPan),
            hashedPan: optionalString(reply.hashedPan),
            pspCode: optionalString(reply.pspCode),
            pspName: optionalString(reply.pspName),
            bankAccount: optionalString(reply.bankAccount),
            finalizeDate: optionalNumber(reply.finalizeDate),
            additionalInfo: addInfo
              ? {
                  prepaymentAmount: optionalNumber(addInfo.prepaymentAmount),
                  cashAmount: optionalNumber(addInfo.cashAmount),
                  creditAmount: optionalNumber(addInfo.creditAmount),
                  instantFinalization:
                    typeof addInfo.instantFinalization === "boolean"
                      ? addInfo.instantFinalization
                      : null,
                  generateInvoice:
                    typeof addInfo.generateInvoice === "boolean"
                      ? addInfo.generateInvoice
                      : null,
                }
              : null,
            creditProviderInfo: creditInfo
              ? {
                  creditAmount: optionalNumber(creditInfo.creditAmount),
                  cashAmount: optionalNumber(creditInfo.cashAmount),
                }
              : null,
          }
        } catch (error) {
          if (attempt || !(error instanceof RetryableGatewayError)) {
            throw error
          }
        }
      }
    }

    const auth = await this.authenticate()
    const readStatus = async () => {
      const current = await this.snapStatus(auth, reference, merchantReference)
      if (current.amount !== amount) {
        throw new GatewayError()
      }
      return current.status
    }
    // Preflight lets a new process resume after Verify or Settle without replaying either blindly.
    let status = await readStatus()
    const attempts = { verify: 0, settle: 0 }
    for (;;) {
      if (status === "SETTLE") {
        return
      }
      if (status === "CANCEL" || status === "REVERT") {
        throw new GatewayError(true)
      }

      const action = status === "PENDING" ? "verify" : "settle"
      if (attempts[action] === 2 || (action === "verify" && attempts.settle)) {
        throw new GatewayError()
      }
      attempts[action]++
      try {
        await this.snapMutation(action, auth, merchantReference, {
          paymentToken: reference,
        })
      } catch {
        status = await readStatus()
        continue
      }
      if (action === "settle") {
        return
      }
      status = "VERIFY"
    }
  }

  async status(
    reference: string,
    merchantReference: string
  ): Promise<{ status: string; amount: number }> {
    this.requireSnap(reference, merchantReference)
    return this.snapStatus(
      await this.authenticate(),
      reference,
      merchantReference
    )
  }

  async cancel(reference: string, merchantReference: string): Promise<void> {
    await this.amend(reference, merchantReference)
  }

  async reduce(
    reference: string,
    merchantReference: string,
    body: JsonObject
  ): Promise<void> {
    await this.amend(reference, merchantReference, body)
  }

  async deliver(
    body: JsonObject,
    purchaseType: DigipayPurchaseType = DIGIPAY_PURCHASE_TYPES.BNPL
  ): Promise<void> {
    if (
      this.gateway !== "digipay" ||
      !isDeliveryRequiredForPurchaseType(purchaseType)
    ) {
      throw new GatewayError()
    }
    safeInteger(body.deliveryDate)
    if (
      !nonempty(body.invoiceNumber) ||
      !nonempty(body.trackingCode) ||
      !Array.isArray(body.products) ||
      !body.products.length ||
      !body.products.every(nonempty)
    ) {
      throw new GatewayError()
    }
    await this.digiWithAuthRetry(
      `/purchases/deliver?type=${purchaseType}`,
      await this.authenticate(),
      body
    )
  }

  /** UPG Section 11: Register a full or partial refund. HTTP 200 only means registered, not finalized. */
  async refund(
    input: DigipayRefundRequest,
    refundType: DigipayRefundType
  ): Promise<DigipayRefundSubmitResult> {
    if (this.gateway !== "digipay" || !isDigipayRefundType(refundType)) {
      throw new GatewayError(true)
    }
    safeInteger(input.amount)
    if (!nonempty(input.providerId) || !nonempty(input.saleTrackingCode)) {
      throw new GatewayError(true)
    }
    const payload: JsonObject = {
      providerId: input.providerId,
      amount: input.amount,
      saleTrackingCode: input.saleTrackingCode,
      ...(nonempty(input.customerName)
        ? { customerName: input.customerName.trim() }
        : {}),
      ...(nonempty(input.description)
        ? { description: input.description.trim() }
        : {}),
      ...(input.additionalInfo?.saleOrderId &&
      nonempty(input.additionalInfo.saleOrderId)
        ? {
            additionalInfo: {
              saleOrderId: input.additionalInfo.saleOrderId.trim(),
            },
          }
        : {}),
    }

    const path = `/refunds?type=${refundType}`
    let response: { status: number; data: JsonObject }
    try {
      const auth = await this.authenticate()
      response = await this.digiRawRequest(path, auth, payload)
    } catch {
      // Transport/timeout error: result is unknown; caller MUST inquire with the same providerId.
      return { outcome: "uncertain" }
    }

    const result = optionalObject(response.data.result)
    const code = typeof result?.status === "number" ? result.status : undefined
    const message =
      optionalString(result?.message) ?? describeDigipayError(code)

    if (response.status === 200 && code === 0) {
      if (!nonempty(response.data.trackingCode)) {
        return { outcome: "uncertain", code, message }
      }
      return {
        outcome: "registered",
        trackingCode: response.data.trackingCode,
        resultStatus: 0,
        message,
      }
    }

    if (code === 6024) {
      return { outcome: "duplicate_mismatch", code: 6024, message }
    }

    if (code !== undefined && DOCUMENTED_REFUND_ERROR_CODES.has(code)) {
      return { outcome: "rejected", code, documented: true, message }
    }

    // Per Section 12 decision matrix: undocumented error -> treat as uncertain and inquire later.
    return { outcome: "uncertain", code, message }
  }

  /** UPG Section 12 (#refund-inquiry): Poll final refund status by refund trackingCode or providerId. */
  async refundInquiry(
    inquiryId: string,
    refundType: DigipayRefundType
  ): Promise<DigipayRefundInquiryOutcome> {
    if (
      this.gateway !== "digipay" ||
      !nonempty(inquiryId) ||
      !isDigipayRefundType(refundType)
    ) {
      throw new GatewayError(true)
    }
    const path = `/refunds/${encodeURIComponent(inquiryId.trim())}?type=${refundType}`
    let response: { status: number; data: JsonObject }
    try {
      const auth = await this.authenticate()
      response = await this.digiRawRequest(path, auth)
    } catch {
      return { outcome: "retry_inquiry" }
    }

    const result = optionalObject(response.data.result)
    const resultStatus =
      typeof result?.status === "number" ? result.status : undefined
    const message =
      optionalString(result?.message) ?? describeDigipayError(resultStatus)

    if (resultStatus === 1121) {
      return { outcome: "not_found", code: 1121, message }
    }

    if (response.status !== 200 || resultStatus !== 0) {
      return { outcome: "retry_inquiry", code: resultStatus, message }
    }

    const status = response.data.status
    if (
      status !== DIGIPAY_REFUND_STATUS.SUCCESS &&
      status !== DIGIPAY_REFUND_STATUS.FAILED &&
      status !== DIGIPAY_REFUND_STATUS.PENDING
    ) {
      return { outcome: "retry_inquiry", code: resultStatus, message }
    }

    const addInfo = optionalObject(response.data.additionalInfo)
    const bankRefs = Array.isArray(response.data.bankRefNumbers)
      ? response.data.bankRefNumbers.filter(
          (item): item is string => typeof item === "string"
        )
      : null

    const data: DigipayRefundInquiryData = {
      providerId: optionalString(response.data.providerId) ?? inquiryId.trim(),
      trackingCode: optionalString(response.data.trackingCode) ?? "",
      status: status as DigipayRefundStatusCode,
      resultCode: optionalNumber(response.data.resultCode),
      transferDate: optionalNumber(response.data.transferDate),
      destinationType: optionalNumber(response.data.destinationType),
      destination: optionalString(response.data.destination),
      bankRefNumbers: bankRefs,
      additionalInfo: addInfo
        ? {
            prepaymentAmount: optionalNumber(addInfo.prepaymentAmount),
            cashAmount: optionalNumber(addInfo.cashAmount),
            creditAmount: optionalNumber(addInfo.creditAmount),
            creditCashAmount: optionalNumber(addInfo.creditCashAmount),
            needProviderSettlement:
              typeof addInfo.needProviderSettlement === "boolean"
                ? addInfo.needProviderSettlement
                : null,
          }
        : null,
      resultMessage: message,
    }

    if (status === DIGIPAY_REFUND_STATUS.SUCCESS) {
      return { outcome: "succeeded", data }
    }
    if (status === DIGIPAY_REFUND_STATUS.PENDING) {
      return { outcome: "pending", data }
    }

    const resultCode = data.resultCode
    const documented =
      typeof resultCode === "number" &&
      DOCUMENTED_REFUND_ERROR_CODES.has(resultCode)
    return {
      outcome: "failed",
      documented,
      resultCode,
      errorDescription: describeDigipayError(resultCode),
      data,
    }
  }

  private requireSnap(reference: string, merchantReference: string): void {
    if (
      this.gateway !== "snapppay" ||
      !nonempty(reference) ||
      !nonempty(merchantReference)
    ) {
      throw new GatewayError()
    }
  }

  private async snapStatus(
    auth: string,
    reference: string,
    merchantReference: string
  ) {
    const query = new URLSearchParams({ paymentToken: reference })
    const reply = await this.snap(`${SNAP_PAYMENT}/status?${query}`, auth)
    const { status, amount, transactionId } = reply
    if (
      transactionId !== merchantReference ||
      (status !== "PENDING" &&
        status !== "VERIFY" &&
        status !== "SETTLE" &&
        status !== "CANCEL" &&
        status !== "REVERT")
    ) {
      throw new GatewayError()
    }
    return {
      status,
      amount: safeInteger(
        amount,
        status === "CANCEL" || status === "REVERT" ? 0 : 1
      ),
    }
  }

  private async amend(
    reference: string,
    merchantReference: string,
    body?: JsonObject
  ): Promise<void> {
    this.requireSnap(reference, merchantReference)
    const amount = body === undefined ? undefined : safeInteger(body.amount)
    const auth = await this.authenticate()
    const before = await this.snapStatus(auth, reference, merchantReference)
    const applied = ({
      status,
      amount: actual,
    }: {
      status: string
      amount: number
    }) =>
      amount === undefined
        ? status === "CANCEL"
        : status === "SETTLE" && actual === amount
    if (applied(before)) {
      return
    }
    if (
      before.status !== "SETTLE" ||
      (amount !== undefined && amount >= before.amount)
    ) {
      throw new GatewayError()
    }
    try {
      await this.snapMutation(
        body === undefined ? "cancel" : "update",
        auth,
        merchantReference,
        {
          ...body,
          paymentToken: reference,
        }
      )
    } catch {
      // The write may have applied. Check status and never redispatch here.
    }
    const after = await this.snapStatus(auth, reference, merchantReference)
    if (
      !applied(after) ||
      (amount === undefined &&
        after.amount !== 0 &&
        after.amount !== before.amount)
    ) {
      throw new GatewayError()
    }
  }

  private async snapMutation(
    action: "verify" | "settle" | "cancel" | "update",
    auth: string,
    merchantReference: string,
    body: JsonObject
  ): Promise<void> {
    const reply = await this.snap(
      `${SNAP_PAYMENT}/${action}`,
      auth,
      body,
      action === "verify" ? 30_000 : REQUEST_TIMEOUT
    )
    if (reply.transactionId !== merchantReference) {
      throw new GatewayError()
    }
  }

  private basicAuthHeader(): string {
    const { clientId, clientSecret } = this.options
    return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`
  }

  private parseTokenResponse(status: number, data: JsonObject) {
    if (
      status !== 200 ||
      typeof data.token_type !== "string" ||
      data.token_type.toLowerCase() !== "bearer" ||
      typeof data.access_token !== "string" ||
      !/^[a-z0-9._~+/-]+=*$/i.test(data.access_token)
    ) {
      throw new GatewayError()
    }
    const expiresIn =
      typeof data.expires_in === "number" &&
      Number.isSafeInteger(data.expires_in) &&
      data.expires_in > 0
        ? data.expires_in
        : undefined
    const refreshToken =
      typeof data.refresh_token === "string" &&
      /^[a-z0-9._~+/-]+=*$/i.test(data.refresh_token)
        ? data.refresh_token
        : undefined
    const ttlMs = (expiresIn ?? 3600) * 1000
    return {
      accessToken: data.access_token,
      expiresIn,
      scope: optionalString(data.scope) ?? undefined,
      cached: {
        accessToken: data.access_token,
        refreshToken,
        expiresAt: Date.now() + Math.max(0, ttlMs - TOKEN_REFRESH_SKEW_MS),
      } satisfies CachedToken,
    }
  }

  private async fetchPasswordToken() {
    const { username, password } = this.options
    const form =
      this.gateway === "snapppay" ? new URLSearchParams() : new FormData()
    form.set("username", username)
    form.set("password", password)
    form.set("grant_type", "password")
    if (this.gateway === "snapppay") {
      form.set("scope", "online-merchant")
    }
    const path =
      this.gateway === "snapppay"
        ? "/api/online/v1/oauth/token"
        : "/oauth/token"
    const { status, data } = await this.request(
      path,
      this.basicAuthHeader(),
      form
    )
    return this.parseTokenResponse(status, data)
  }

  private async fetchRefreshToken(refreshToken: string) {
    const form = new FormData()
    form.set("grant_type", "refresh_token")
    form.set("refresh_token", refreshToken)
    const { status, data } = await this.request(
      "/oauth/token",
      this.basicAuthHeader(),
      form
    )
    return this.parseTokenResponse(status, data)
  }

  private async authenticate(forceRefresh = false): Promise<string> {
    if (this.gateway === "digipay" && this.options.cacheTokens) {
      if (
        !forceRefresh &&
        this.cachedToken &&
        Date.now() < this.cachedToken.expiresAt
      ) {
        return `Bearer ${this.cachedToken.accessToken}`
      }
      if (this.cachedToken?.refreshToken) {
        try {
          const refreshed = await this.fetchRefreshToken(
            this.cachedToken.refreshToken
          )
          this.cachedToken = refreshed.cached
          return `Bearer ${refreshed.accessToken}`
        } catch {
          this.cachedToken = undefined
        }
      }
      const fresh = await this.fetchPasswordToken()
      this.cachedToken = fresh.cached
      return `Bearer ${fresh.accessToken}`
    }

    const token = await this.fetchPasswordToken()
    return `Bearer ${token.accessToken}`
  }

  private async snap(
    path: string,
    auth: string,
    body?: JsonObject,
    timeout?: number
  ): Promise<JsonObject> {
    const { status, data } = await this.request(path, auth, body, timeout)
    if (status === 422 || data.successful !== true) {
      throw new GatewayError()
    }
    return object(data.response)
  }

  private async digiRawRequest(
    path: string,
    auth: string,
    body?: JsonObject
  ): Promise<{ status: number; data: JsonObject }> {
    try {
      return await this.request(path, auth, body)
    } catch (error) {
      if (
        this.options.cacheTokens &&
        error instanceof GatewayError &&
        error.code === 401
      ) {
        const refreshedAuth = await this.authenticate(true)
        return await this.request(path, refreshedAuth, body)
      }
      throw error
    }
  }

  private async digiWithAuthRetry(
    path: string,
    auth: string,
    body: JsonObject
  ): Promise<JsonObject> {
    const { status, data } = await this.digiRawRequest(path, auth, body)
    const code = object(data.result).status
    if (status === 200 && code === 0) {
      return data
    }
    if (status === 422 && path.startsWith("/purchases/verify?")) {
      // UPG table 30: purchase expired, unsuccessful, or past the Verify window.
      if (code === 9003 || code === 9007 || code === 9009) {
        throw new GatewayError(true, code)
      }
      if (code === 9004 || code === 9006 || code === 9011) {
        throw new RetryableGatewayError(false, code)
      }
    }
    throw new GatewayError(false, typeof code === "number" ? code : undefined)
  }

  private async request(
    path: string,
    auth: string,
    body?: JsonObject | URLSearchParams | FormData,
    timeout = REQUEST_TIMEOUT
  ) {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: auth,
    }
    let payload: BodyInit | undefined
    if (body instanceof URLSearchParams || body instanceof FormData) {
      payload = body
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json"
      if (this.gateway === "digipay") {
        headers["Content-Type"] = "application/json; charset=UTF-8"
        headers.Agent = "WEB"
        headers["Digipay-Version"] = this.options.version!
      }
      try {
        payload = JSON.stringify(body)
      } catch {
        throw new GatewayError()
      }
    } else if (this.gateway === "digipay") {
      headers.Agent = "WEB"
      headers["Digipay-Version"] = this.options.version!
    }

    const signal = AbortSignal.timeout(timeout)
    let response: Response
    try {
      response = await fetch(`${this.apiUrl}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers,
        body: payload,
        redirect: "manual",
        signal,
      })
    } catch {
      throw new RetryableGatewayError()
    }
    const { status } = response
    if (!response.ok && status !== 422) {
      void response.body?.cancel().catch(() => undefined)
      if (status === 408 || status === 429 || status >= 500) {
        throw new RetryableGatewayError(false, status)
      }
      throw new GatewayError(false, status)
    }
    try {
      return { status, data: object(await response.json()) }
    } catch (error) {
      if (signal.aborted || error instanceof TypeError) {
        throw new RetryableGatewayError()
      }
      throw new GatewayError()
    }
  }
}
