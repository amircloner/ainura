import {
  ContainerRegistrationKeys,
  MedusaError,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import { ZarinpalProvider } from "./src/modules/zarinpal"
import { zarinpalPaymentModule } from "./src/zarinpal-config"

const authority = "A00000000000000000000000000008392658"
const options = {
  merchantId: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  sandbox: true,
  callbackUrl: "http://localhost:8000/checkout/zarinpal",
}
const logger = { error: jest.fn() }
const originalFetch = global.fetch
const sandboxApi = (path: string) =>
  `https://sandbox.zarinpal.com/pg/v4/payment/${path}`

let provider: ZarinpalProvider
let calls: { url: string; body: Record<string, unknown> }[]
let reply: { status: number; body: unknown }

beforeEach(() => {
  calls = []
  reply = { status: 200, body: { data: { code: 100, authority }, errors: [] } }
  global.fetch = jest.fn(async (input, init) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) })
    return {
      status: reply.status,
      ok: reply.status < 400,
      json: async () => reply.body,
    } as unknown as Response
  })
  provider = new ZarinpalProvider({ logger }, options)
})

afterAll(() => {
  global.fetch = originalFetch
})

it("initiatePayment requests an authority and builds the gateway URL from the sandbox base", async () => {
  const session = await provider.initiatePayment({
    amount: 1_500_000,
    currency_code: "irt",
    data: { session_id: "payses_1" },
    context: {
      customer: {
        id: "cus_1",
        email: "legacy@phone.invalid",
        phone: "+989121234567",
      },
    },
  })
  expect(calls).toEqual([
    {
      url: sandboxApi("request.json"),
      body: {
        merchant_id: options.merchantId,
        amount: 1_500_000,
        currency: "IRT",
        callback_url: options.callbackUrl,
        description: "پرداخت سفارش",
        metadata: { order_id: "payses_1", mobile: "+989121234567" },
      },
    },
  ])
  expect(session).toEqual({
    id: authority,
    status: PaymentSessionStatus.PENDING,
    data: {
      session_id: "payses_1",
      authority,
      amount: 1_500_000,
      currency: "IRT",
      payment_url: `https://sandbox.zarinpal.com/pg/StartPay/${authority}`,
    },
  })
})

it("initiatePayment rejects bad input, Zarinpal refusals and outages without leaking the merchant", async () => {
  await expect(
    provider.initiatePayment({ amount: 10, currency_code: "usd" })
  ).rejects.toThrow("does not support currency usd")
  await expect(
    provider.initiatePayment({ amount: 10.5, currency_code: "irt" })
  ).rejects.toThrow("whole amount")
  await expect(
    provider.initiatePayment({ amount: 0, currency_code: "irt" })
  ).rejects.toThrow("whole amount")
  expect(calls).toHaveLength(0)

  reply = {
    status: 400,
    body: { data: { code: -11 }, errors: [{ code: -11, message: "Merchant not active" }] },
  }
  const refused = provider.initiatePayment({ amount: 1000, currency_code: "irr" })
  await expect(refused).rejects.toThrow(MedusaError)
  await refused.catch((error) =>
    expect(error.message).toBe("Zarinpal request failed (-11): Merchant not active")
  )
  expect(calls.at(-1)?.body.currency).toBe("IRR")

  reply = { status: 200, body: { data: { code: 100, authority: "bad authority!" } } }
  await expect(
    provider.initiatePayment({ amount: 1000, currency_code: "irt" })
  ).rejects.toThrow("Zarinpal request failed (100)")

  reply = { status: 503, body: { errors: [{ code: -1, message: "down" }] } }
  const outage = provider.initiatePayment({ amount: 1000, currency_code: "irt" })
  await expect(outage).rejects.toThrow("unavailable (HTTP 503)")
  await outage.catch((error) =>
    expect(error.message).not.toContain(options.merchantId)
  )
  expect(calls).toHaveLength(3)
})

it("authorizePayment verifies with the stored authority and amount only", async () => {
  const data = { authority, amount: 1_500_000, currency: "IRT" }
  reply = {
    status: 200,
    body: {
      data: { code: 100, ref_id: 123456789, card_pan: "603799******1234" },
      errors: [],
    },
  }
  const verified = await provider.authorizePayment({
    data: { ...data, client: { authority: "A-client-forgery", amount: 1 } },
  })
  expect(calls).toEqual([
    {
      url: sandboxApi("verify.json"),
      body: { merchant_id: options.merchantId, amount: 1_500_000, authority },
    },
  ])
  expect(verified.status).toBe(PaymentSessionStatus.CAPTURED)
  expect(verified.data).toMatchObject({
    authority,
    ref_id: 123456789,
    verified_at: expect.any(String),
  })

  reply = { status: 200, body: { data: { code: 101, message: "already verified" } } }
  expect(await provider.authorizePayment({ data })).toMatchObject({
    status: PaymentSessionStatus.CAPTURED,
    data: { authority, verified_at: expect.any(String) },
  })
})

it("authorizePayment fails the session when the payment was not made or has expired", async () => {
  const data = { authority, amount: 1_500_000 }
  // Shapes copied from the sandbox: `errors` is an object there, an array in older docs.
  reply = { status: 401, body: { data: {}, errors: { code: -51, message: "Session is not valid, session is not active paid try." } } }
  expect(await provider.authorizePayment({ data })).toMatchObject({
    status: PaymentSessionStatus.ERROR,
    data: { verify_code: -51, verify_message: "Session is not valid, session is not active paid try." },
  })
  reply = { status: 401, body: { data: {}, errors: [{ code: -54, message: "Session expired" }] } }
  expect(await provider.authorizePayment({ data })).toMatchObject({
    status: PaymentSessionStatus.ERROR,
    data: { verify_code: -54, verify_message: "Session expired" },
  })
  reply = { status: 401, body: { data: {}, errors: { code: -50, message: "Amounts do not match" } } }
  expect(await provider.authorizePayment({ data: { ...data, amount: 1 } })).toMatchObject({
    status: PaymentSessionStatus.ERROR,
    data: { verify_code: -50 },
  })
  reply = { status: 401, body: {} }
  expect(await provider.authorizePayment({ data })).toMatchObject({
    status: PaymentSessionStatus.ERROR,
    data: { verify_code: 401 },
  })
  expect(await provider.authorizePayment({ data: { amount: 100 } })).toMatchObject({
    status: PaymentSessionStatus.ERROR,
  })
  expect(calls).toHaveLength(4)
})

it("authorizePayment keeps the session pending when the outcome is unknown", async () => {
  const data = { authority, amount: 1_500_000 }
  reply = { status: 503, body: { errors: [{ code: -1, message: "down" }] } }
  await expect(provider.authorizePayment({ data })).rejects.toThrow("unavailable")
  reply = { status: 500, body: { message: "Server Error" } }
  await expect(provider.authorizePayment({ data })).rejects.toThrow("unavailable (HTTP 500)")
  reply = { status: 200, body: {} }
  await expect(provider.authorizePayment({ data })).rejects.toThrow("unreadable")
  global.fetch = jest.fn(async () => {
    throw new TypeError("fetch failed")
  })
  await expect(provider.authorizePayment({ data })).rejects.toThrow("fetch failed")
})

it("updatePayment keeps the authority for the same amount and requests a new one otherwise", async () => {
  const data = { authority, amount: 1000, currency: "IRT", session_id: "payses_1" }
  expect(
    await provider.updatePayment({ data, amount: 1000, currency_code: "irt" })
  ).toEqual({ data })
  expect(calls).toHaveLength(0)
  const renewed = await provider.updatePayment({
    data,
    amount: 2000,
    currency_code: "irt",
  })
  expect(calls[0]?.body.amount).toBe(2000)
  expect(renewed.data?.amount).toBe(2000)
})

it("capture, cancel, refund, status and webhooks never move money on their own", async () => {
  const data = { authority, amount: 1000, currency: "IRT" }
  expect(await provider.capturePayment({ data })).toEqual({ data })
  expect(await provider.retrievePayment({ data })).toEqual({ data })
  expect(await provider.deletePayment({ data })).toEqual({ data })
  await provider.cancelPayment({ data: { ...data, verified_at: "2026-11-27T00:00:00.000Z", ref_id: 1 } })
  expect(logger.error).toHaveBeenCalledWith(
    expect.stringContaining(`authority=${authority} ref_id=1 amount=1000`)
  )
  await expect(provider.refundPayment({ data, amount: 1000 })).rejects.toThrow(
    "Zarinpal panel"
  )
  expect(
    await provider.getPaymentStatus({
      data: { ...data, verified_at: "2026-11-27T00:00:00.000Z" },
    })
  ).toMatchObject({ status: PaymentSessionStatus.CAPTURED })
  expect(await provider.getPaymentStatus({ data })).toMatchObject({
    status: PaymentSessionStatus.PENDING,
  })
  expect(
    await provider.getWebhookActionAndData({ data: {}, rawData: "", headers: {} })
  ).toEqual({ action: "not_supported" })
  expect(calls).toHaveLength(0)
})

describe("zarinpalPaymentModule", () => {
  const env = { ...process.env }
  const set = (vars: Record<string, string | undefined>) => {
    for (const key of ["ZARINPAL_MERCHANT_ID", "ZARINPAL_CALLBACK_URL", "ZARINPAL_SANDBOX"]) delete process.env[key]
    Object.assign(process.env, vars)
  }

  afterEach(() => {
    process.env = { ...env }
  })

  it("registers the provider only with a merchant and a safe callback URL", () => {
    set({})
    expect(() => zarinpalPaymentModule()).toThrow("ZARINPAL_MERCHANT_ID")
    set({ ZARINPAL_MERCHANT_ID: "short" })
    expect(() => zarinpalPaymentModule()).toThrow("ZARINPAL_MERCHANT_ID")
    set({ ZARINPAL_MERCHANT_ID: options.merchantId })
    expect(() => zarinpalPaymentModule()).toThrow("ZARINPAL_CALLBACK_URL")
    set({ ZARINPAL_MERCHANT_ID: options.merchantId, ZARINPAL_CALLBACK_URL: "http://shop.example/checkout/zarinpal" })
    expect(() => zarinpalPaymentModule()).toThrow("https")
    set({ ZARINPAL_MERCHANT_ID: options.merchantId, ZARINPAL_CALLBACK_URL: "javascript:alert(1)" })
    expect(() => zarinpalPaymentModule()).toThrow("https")
    set({ ZARINPAL_MERCHANT_ID: options.merchantId, ZARINPAL_CALLBACK_URL: "https://shop.example/checkout/zarinpal" })
    expect(zarinpalPaymentModule()).toMatchObject({
      resolve: "@medusajs/medusa/payment",
      options: { providers: [{ id: "zarinpal", options: { sandbox: false } }] },
    })
    set({ ZARINPAL_MERCHANT_ID: options.merchantId, ZARINPAL_CALLBACK_URL: options.callbackUrl, ZARINPAL_SANDBOX: "true" })
    expect(zarinpalPaymentModule()).toEqual({
      resolve: "@medusajs/medusa/payment",
      dependencies: [ContainerRegistrationKeys.LOGGER],
      options: {
        providers: [{ id: "zarinpal", resolve: "./src/modules/zarinpal", options }],
      },
    })
  })
})
