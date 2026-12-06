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
}

export class GatewayError extends Error {
  readonly definitive: boolean

  constructor(definitive = false) {
    super("Installment gateway request failed")
    this.name = "GatewayError"
    this.definitive = definitive
  }
}

class RetryableGatewayError extends GatewayError {}

type JsonObject = Record<string, unknown>

const SNAP_PAYMENT = "/api/online/payment/v1"
const REQUEST_TIMEOUT = 5_000

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new GatewayError()
  }
  return value as JsonObject
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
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

  async eligible(
    amount: number
  ): Promise<{ eligible: boolean; title?: string; description?: string }> {
    safeInteger(amount)
    // UPG provides no merchant eligibility endpoint; the terminal must be BNPL-only.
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
      const reply = await this.digi("/tickets/business?type=11", auth, body)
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
    trackingCode?: string
  ): Promise<void> {
    safeInteger(amount)
    if (!nonempty(reference) || !nonempty(merchantReference)) {
      throw new GatewayError()
    }
    if (this.gateway === "digipay") {
      if (!nonempty(trackingCode)) {
        throw new GatewayError()
      }
      const auth = await this.authenticate()
      const body = { trackingCode, providerId: merchantReference }
      for (let attempt = 0; ; attempt++) {
        try {
          const reply = await this.digi("/purchases/verify?type=13", auth, body)
          if (
            reply.amount !== amount ||
            reply.providerId !== merchantReference ||
            reply.trackingCode !== trackingCode ||
            reply.paymentGateway !== 10
          ) {
            throw new GatewayError()
          }
          return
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

  async deliver(body: JsonObject): Promise<void> {
    if (this.gateway !== "digipay") {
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
    await this.digi(
      "/purchases/deliver?type=13",
      await this.authenticate(),
      body
    )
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

  private async authenticate(): Promise<string> {
    const { clientId, clientSecret, username, password } = this.options
    const auth = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`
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
    const { status, data } = await this.request(path, auth, form)
    if (
      status !== 200 ||
      typeof data.token_type !== "string" ||
      data.token_type.toLowerCase() !== "bearer" ||
      typeof data.access_token !== "string" ||
      !/^[a-z0-9._~+/-]+=*$/i.test(data.access_token)
    ) {
      throw new GatewayError()
    }
    return `Bearer ${data.access_token}`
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

  private async digi(
    path: string,
    auth: string,
    body: JsonObject
  ): Promise<JsonObject> {
    const { status, data } = await this.request(path, auth, body)
    const code = object(data.result).status
    if (status === 200 && code === 0) {
      return data
    }
    if (status === 422 && path === "/purchases/verify?type=13") {
      // UPG table 30: purchase expired, unsuccessful, or past the Verify window.
      if (code === 9003 || code === 9007 || code === 9009) {
        throw new GatewayError(true)
      }
      if (code === 9004 || code === 9006 || code === 9011) {
        throw new RetryableGatewayError()
      }
    }
    throw new GatewayError()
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
        throw new RetryableGatewayError()
      }
      throw new GatewayError()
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
