import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { parseCallback } from "./src/installments/checkout"
import {
  createDigipayRefund,
  inquireDigipayRefundOperation,
} from "./src/installments/digipay-operations"
import {
  DIGIPAY_PURCHASE_TYPES,
  DIGIPAY_REFUND_STATUS,
  DIGIPAY_REFUND_TYPES,
  isDeliveryRequiredForPurchaseType,
  refundTypeForPurchaseType,
} from "./src/installments/digipay-upg"
import { GatewayClient } from "./src/installments/gateways"
import {
  decryptSecret,
  encryptSecret,
  maskIdentifier,
} from "./src/installments/secrets"
import {
  getAdminDigipaySettings,
  saveAdminDigipaySettings,
} from "./src/installments/settings"
import { INSTALLMENTS_MODULE } from "./src/modules/installments"

const baseOptions = {
  clientId: "client-id",
  clientSecret: "client-secret",
  username: "merchant-user",
  password: "merchant-password",
  apiUrl: "https://api.mydigipay.com/digipay/api",
  callbackUrl: "https://shop.example.test/payments/installments/digipay/callback",
  redirectOrigins: ["https://www.mydigipay.com"],
  version: "2022-02-02",
  cacheTokens: true,
}

function mockFetch(t: TestContext, ...replies: (Response | Error)[]) {
  const requests: Request[] = []
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      requests.push(new Request(input, init))
      const reply = replies.shift()
      if (reply instanceof Response) return reply
      throw reply ?? new Error("Unexpected fetch call")
    }
  )
  return requests
}

test("DigiPay OAuth caches access_token, refreshes on 401 via refresh_token, and falls back to password", async (t) => {
  const requests = mockFetch(
    t,
    Response.json({
      access_token: "token-1",
      refresh_token: "refresh-1",
      token_type: "bearer",
      expires_in: 3599,
    }),
    Response.json({
      result: { status: 0 },
      ticket: "v2:t1",
      redirectUrl: "https://www.mydigipay.com/web-pay/tgs/v2:t1",
    }),
    // Second call uses cached token-1, gets 401 -> refreshes via refresh-1 -> retries!
    Response.json({ message: "Unauthorized" }, { status: 401 }),
    Response.json({
      access_token: "token-2",
      refresh_token: "refresh-2",
      token_type: "bearer",
      expires_in: 3599,
    }),
    Response.json({
      result: { status: 0 },
      trackingCode: "10663656201786202661350",
      providerId: "order-credit",
      amount: 233000000,
      paymentGateway: 4,
      rrn: "7847254731786202677172",
      fpCode: "23",
      fpName: "PARSIAN_BANK",
      additionalInfo: {
        prepaymentAmount: 0,
        cashAmount: 0,
        creditAmount: 233000000,
        instantFinalization: false,
        generateInvoice: false,
      },
    })
  )

  const client = new GatewayClient("digipay", baseOptions)
  const started = await client.start({
    amount: 233000000,
    providerId: "order-credit",
    callbackUrl: baseOptions.callbackUrl,
  })
  assert.equal(started.reference, "v2:t1")

  const verified = await client.verify(
    "v2:t1",
    "order-credit",
    233000000,
    "10663656201786202661350",
    DIGIPAY_PURCHASE_TYPES.CREDIT
  )
  assert.ok(verified)
  assert.equal(verified.paymentGateway, 4)
  assert.equal(verified.fpName, "PARSIAN_BANK")
  assert.equal(verified.rrn, "7847254731786202677172")

  assert.equal(requests.length, 5)
  assert.equal(requests[1].headers.get("Authorization"), "Bearer token-1")
  assert.equal(requests[2].headers.get("Authorization"), "Bearer token-1")
  const refreshForm = await requests[3].formData()
  assert.equal(refreshForm.get("grant_type"), "refresh_token")
  assert.equal(refreshForm.get("refresh_token"), "refresh-1")
  assert.equal(requests[4].headers.get("Authorization"), "Bearer token-2")
  assert.equal(
    requests[4].url,
    "https://api.mydigipay.com/digipay/api/purchases/verify?type=5"
  )
})

test("DigiPay Callback parses Credit (5), BNPL (13), Wallet (11) without result, and maps delivery/refund types", () => {
  const ref = `A${"b".repeat(32)}`
  const allowed = [
    DIGIPAY_PURCHASE_TYPES.BNPL,
    DIGIPAY_PURCHASE_TYPES.CREDIT,
    DIGIPAY_PURCHASE_TYPES.WALLET,
  ]

  const credit = parseCallback(
    "digipay",
    {
      result: "SUCCESS",
      creditProvider: "PARSIAN_BANK",
      repaymentOption: 1,
      amount: 233000000,
      providerId: ref,
      trackingCode: "10663656201786202661350",
      type: 5,
    },
    allowed
  )
  assert.deepEqual(credit, {
    reference: ref,
    amount: 233000000,
    trackingCode: "10663656201786202661350",
    accepted: true,
    purchaseType: 5,
    creditProvider: "PARSIAN_BANK",
    repaymentOption: 1,
  })

  const wallet = parseCallback(
    "digipay",
    {
      amount: 5113040,
      providerId: ref,
      trackingCode: "15012542731786201739351",
      rrn: "4970393141786201739420",
      type: 11,
    },
    allowed
  )
  assert.deepEqual(wallet, {
    reference: ref,
    amount: 5113040,
    trackingCode: "15012542731786201739351",
    accepted: true,
    purchaseType: 11,
    rrn: "4970393141786201739420",
  })

  assert.equal(isDeliveryRequiredForPurchaseType(5), true)
  assert.equal(isDeliveryRequiredForPurchaseType(13), true)
  assert.equal(isDeliveryRequiredForPurchaseType(11), false)
  assert.equal(refundTypeForPurchaseType(13), 13)
  assert.equal(refundTypeForPurchaseType(5), 5)
  assert.equal(refundTypeForPurchaseType(11), 11)
  assert.equal(refundTypeForPurchaseType(24), undefined)
})

test("DigiPay Refund and Refund Inquiry implement Section 11 & 12 decision matrix", async (t) => {
  const requests = mockFetch(
    t,
    Response.json({
      access_token: "tk",
      token_type: "bearer",
      expires_in: 3599,
    }),
    // 1. Refund registered
    Response.json({
      result: { status: 0, title: "SUCCESS", message: "ثبت شد", level: "INFO" },
      trackingCode: "571000000098",
    }),
    // 2. Inquiry -> Pending (status = 2)
    Response.json({
      result: { status: 0, title: "SUCCESS", message: "ok", level: "INFO" },
      providerId: "refund-1",
      trackingCode: "571000000098",
      status: 2,
      resultCode: 0,
    }),
    // 3. Inquiry -> Success (status = 0) with Credit/BNPL additionalInfo
    Response.json({
      result: { status: 0, title: "SUCCESS", message: "ok", level: "INFO" },
      providerId: "refund-1",
      trackingCode: "571000000098",
      status: 0,
      resultCode: 0,
      transferDate: 1592502763000,
      destinationType: 3,
      destination: "IR000000000000000000000000",
      bankRefNumbers: ["REF-991"],
      additionalInfo: {
        prepaymentAmount: 1000,
        cashAmount: 2000,
        creditAmount: 47000,
        creditCashAmount: 0,
        needProviderSettlement: false,
      },
    }),
    // 4. Inquiry -> 1121 not found
    Response.json({ result: { status: 1121, message: "not found" } }, { status: 422 }),
    // 5. Refund -> 6024 duplicate mismatch
    Response.json({ result: { status: 6024, message: "duplicate" } }, { status: 422 }),
    // 6. Refund -> 9022 exceeds amount (documented rejection)
    Response.json({ result: { status: 9022, message: "exceeds" } }, { status: 422 }),
    // 7. Refund -> transport failure (uncertain, MUST NOT be treated as definitive failure)
    new Error("socket hang up"),
    // 8. Inquiry -> status = 1 failed with documented resultCode 6313
    Response.json({
      result: { status: 0 },
      providerId: "refund-2",
      trackingCode: "571000000099",
      status: 1,
      resultCode: 6313,
    })
  )

  const client = new GatewayClient("digipay", baseOptions)
  const submit = await client.refund(
    {
      providerId: "refund-1",
      amount: 50000,
      saleTrackingCode: "5239470511667728782510",
    },
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.deepEqual(submit, {
    outcome: "registered",
    trackingCode: "571000000098",
    resultStatus: 0,
    message: "ثبت شد",
  })
  assert.equal(
    requests[1].url,
    "https://api.mydigipay.com/digipay/api/refunds?type=5"
  )

  const pending = await client.refundInquiry(
    "571000000098",
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(pending.outcome, "pending")
  assert.equal(pending.data.status, DIGIPAY_REFUND_STATUS.PENDING)
  assert.equal(
    requests[2].url,
    "https://api.mydigipay.com/digipay/api/refunds/571000000098?type=5"
  )
  assert.equal(requests[2].method, "GET")

  const done = await client.refundInquiry(
    "571000000098",
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(done.outcome, "succeeded")
  assert.equal(done.data.destinationType, 3)
  assert.deepEqual(done.data.bankRefNumbers, ["REF-991"])
  assert.equal(done.data.additionalInfo?.creditAmount, 47000)

  const notFound = await client.refundInquiry("missing", DIGIPAY_REFUND_TYPES.CREDIT)
  assert.equal(notFound.outcome, "not_found")
  assert.equal(notFound.code, 1121)

  const dup = await client.refund(
    {
      providerId: "refund-1",
      amount: 60000,
      saleTrackingCode: "5239470511667728782510",
    },
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(dup.outcome, "duplicate_mismatch")

  const rejected = await client.refund(
    {
      providerId: "refund-2",
      amount: 999999999,
      saleTrackingCode: "5239470511667728782510",
    },
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(rejected.outcome, "rejected")
  assert.equal(rejected.code, 9022)
  assert.equal(rejected.documented, true)

  const uncertain = await client.refund(
    {
      providerId: "refund-3",
      amount: 10000,
      saleTrackingCode: "5239470511667728782510",
    },
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(uncertain.outcome, "uncertain")

  const failed = await client.refundInquiry(
    "refund-2",
    DIGIPAY_REFUND_TYPES.CREDIT
  )
  assert.equal(failed.outcome, "failed")
  assert.equal(failed.documented, true)
  assert.equal(failed.resultCode, 6313)
})

test("Admin DigiPay settings encrypt secrets with AES-256-GCM, never leak plaintext, and support partial refund orchestration", async (t) => {
  const prevKey = process.env.DIGIPAY_SETTINGS_ENCRYPTION_KEY
  const prevReceipt = process.env.INSTALLMENTS_RECEIPT_SECRET
  process.env.DIGIPAY_SETTINGS_ENCRYPTION_KEY = "k".repeat(64)
  process.env.INSTALLMENTS_RECEIPT_SECRET = "a".repeat(64)
  t.after(() => {
    if (prevKey === undefined) delete process.env.DIGIPAY_SETTINGS_ENCRYPTION_KEY
    else process.env.DIGIPAY_SETTINGS_ENCRYPTION_KEY = prevKey
    if (prevReceipt === undefined) delete process.env.INSTALLMENTS_RECEIPT_SECRET
    else process.env.INSTALLMENTS_RECEIPT_SECRET = prevReceipt
  })

  const encrypted = encryptSecret("super-secret-value")
  assert.ok(encrypted.startsWith("enc:v1:"))
  assert.notEqual(encrypted, "super-secret-value")
  assert.equal(decryptSecret(encrypted), "super-secret-value")
  assert.equal(maskIdentifier("my-client-id"), "my********id")

  let settingRow: Record<string, unknown> | undefined
  const operations: Record<string, unknown>[] = []
  const attempt = {
    id: "insatt_1",
    gateway: "digipay",
    state: "placed",
    amount: 100000,
    tracking_code: "14212206401785573880949",
    purchase_type: 13,
    order_id: "order_1",
    currency_code: "irr",
  }

  const service = {
    listDigipaySettings: async () => (settingRow ? [settingRow] : []),
    createDigipaySettings: async (data: Record<string, unknown>) => {
      settingRow = { id: "dgset_1", ...data }
      return settingRow
    },
    updateDigipaySettings: async (patch: Record<string, unknown>) => {
      settingRow = { ...settingRow, ...patch }
      return settingRow
    },
    retrieveInstallmentAttempt: async () => attempt,
    listInstallmentAttempts: async () => [attempt],
    listInstallmentOperations: async (filter?: Record<string, unknown>) => {
      if (filter?.key) return operations.filter((o) => o.key === filter.key)
      if (filter?.attempt_id)
        return operations.filter((o) => o.attempt_id === filter.attempt_id)
      return operations
    },
    createInstallmentOperations: async (data: Record<string, unknown>) => {
      const op = { id: `insop_${operations.length + 1}`, ...data }
      operations.push(op)
      return op
    },
    retrieveInstallmentOperation: async (id: string) =>
      operations.find((o) => o.id === id),
    updateInstallmentOperations: async ({
      id,
      ...patch
    }: Record<string, unknown>) => {
      const op = operations.find((o) => o.id === id)!
      Object.assign(op, patch)
      return op
    },
  }

  const container = {
    resolve(key: string) {
      if (key === INSTALLMENTS_MODULE) return service
      if (key === Modules.LOCKING) {
        return { execute: async (_: string, fn: () => Promise<unknown>) => fn() }
      }
      throw new Error(`Unexpected resolve: ${key}`)
    },
  } as unknown as MedusaContainer

  const saved = await saveAdminDigipaySettings(container, {
    enabled: true,
    api_url: "https://api.mydigipay.com/digipay/api",
    callback_url: "https://shop.example.test/payments/installments/digipay/callback",
    storefront_origin: "https://shop.example.test",
    redirect_origins: ["https://www.mydigipay.com"],
    digipay_version: "2022-02-02",
    max_payable_seconds: 1800,
    allowed_purchase_types: [13, 5, 11],
    default_product_type: 1,
    merchant_ready: true,
    refund_enabled: true,
    client_id: "merchant-client",
    client_secret: "secret-abc",
    username: "merchant-user",
    password: "password-xyz",
  })

  assert.equal(saved.enabled, true)
  assert.equal(saved.has_client_secret, true)
  assert.equal(saved.has_password, true)
  assert.equal(saved.credential_source, "database")
  assert.equal("client_secret" in saved, false)
  assert.equal("password" in saved, false)
  assert.ok(String(settingRow?.client_secret_enc).startsWith("enc:v1:"))

  // Updating another field without sending secrets preserves existing encrypted secrets.
  await saveAdminDigipaySettings(container, { max_payable_seconds: 2400 })
  const fetched = await getAdminDigipaySettings(container)
  assert.equal(fetched.max_payable_seconds, 2400)
  assert.equal(fetched.has_client_secret, true)
  assert.equal(fetched.has_password, true)

  // Partial refund flow: POST /refunds?type=13 -> Pending -> second Inquiry -> Succeeded!
  mockFetch(
    t,
    Response.json({ access_token: "tk1", token_type: "bearer", expires_in: 3599 }),
    Response.json({ result: { status: 0 }, trackingCode: "RF-1001" }),
    Response.json({ access_token: "tk2", token_type: "bearer", expires_in: 3599 }),
    Response.json({
      result: { status: 0 },
      providerId: "rfnd_1",
      trackingCode: "RF-1001",
      status: 2,
    }),
    Response.json({ access_token: "tk3", token_type: "bearer", expires_in: 3599 }),
    Response.json({
      result: { status: 0 },
      providerId: "rfnd_1",
      trackingCode: "RF-1001",
      status: 0,
      resultCode: 0,
      transferDate: 1700000000000,
      destinationType: 3,
    })
  )

  const created = await createDigipayRefund(container, {
    attemptId: "insatt_1",
    amountRials: 40000,
    description: "Partial item return",
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
  })
  assert.equal(created.operation.state, "submitted")
  assert.equal(created.inquiry?.outcome, "pending")

  // While a refund is in-flight (submitted), starting a second refund is blocked!
  await assert.rejects(
    createDigipayRefund(container, {
      attemptId: "insatt_1",
      amountRials: 20000,
      idempotencyKey: "22222222-2222-4222-8222-222222222222",
    }),
    /already pending/
  )

  const finalized = await inquireDigipayRefundOperation(
    container,
    created.operation.id as string
  )
  assert.equal(finalized.operation.state, "completed")
  assert.equal(finalized.inquiry.outcome, "succeeded")
})
