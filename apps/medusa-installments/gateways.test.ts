import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { GatewayClient, type Gateway } from "./src/installments/gateways"

const options = {
  clientId: "client",
  clientSecret: "secret",
  username: "merchant",
  password: "password",
  apiUrl: "https://api.example.test",
  callbackUrl: "https://merchant.example.test/callback",
  redirectOrigins: ["https://checkout.example.test"],
  version: "2022-02-02",
}
const payment = "/api/online/payment/v1"
const oauth = () =>
  Response.json({ access_token: "access-token", token_type: "bearer" })
const snap = (
  response: Record<string, unknown> = { transactionId: "order-1" }
) => Response.json({ successful: true, response })
const state = (
  status: string,
  amount: unknown = 1200,
  transactionId = "order-1"
) => snap({ status, amount, transactionId })
const unknown = {
  name: "GatewayError",
  definitive: false,
  message: "Installment gateway request failed",
}

function fixture(
  t: TestContext,
  gateway: Gateway,
  ...replies: (Response | Error)[]
) {
  const requests: Request[] = []
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      requests.push(new Request(input, init))
      const reply = replies.shift()
      if (reply instanceof Response) return reply
      throw reply ?? new Error("Unexpected request")
    }
  )
  const client = new GatewayClient(gateway, {
    ...options,
    apiUrl: options.apiUrl + (gateway === "digipay" ? "/digipay/api/" : "/"),
    forceInstallment: true,
  })
  return {
    client,
    requests,
    paths: () => requests.map(({ url }) => new URL(url).pathname),
  }
}

test("SnappPay eligibility and start use operation-scoped credentials and allowlisted HTTPS", async (t) => {
  const { client, requests, paths } = fixture(
    t,
    "snapppay",
    oauth(),
    snap({ eligible: false }),
    oauth(),
    snap({
      paymentToken: "private-token",
      paymentPageUrl: "https://checkout.example.test/pay",
    })
  )
  assert.equal((await client.eligible(1200)).eligible, false)
  assert.deepEqual(
    await client.start({
      amount: 1200,
      transactionId: "order-1",
      returnURL: options.callbackUrl,
    }),
    {
      reference: "private-token",
      url: "https://checkout.example.test/pay",
    }
  )
  assert.deepEqual(paths(), [
    "/api/online/v1/oauth/token",
    "/api/online/offer/v1/eligible",
    "/api/online/v1/oauth/token",
    `${payment}/token`,
  ])
  assert.equal(
    requests[0].headers.get("Authorization"),
    `Basic ${Buffer.from("client:secret").toString("base64")}`
  )
  assert.equal((await requests[0].formData()).get("scope"), "online-merchant")
  assert.equal(requests[1].headers.get("Authorization"), "Bearer access-token")
  assert.equal(
    new URL(requests[1].url).search,
    "?amount=1200&paymentMethodTypes=INSTALLMENT"
  )
  assert.deepEqual((await requests[3].json()).forcedPaymentMethodTypes, [
    "INSTALLMENT",
  ])
  assert(requests.every(({ redirect }) => redirect === "manual"))
})

test("rejects unsafe URLs, redirects and malformed replies without exposing vendor data", async (t) => {
  const { client, requests } = fixture(
    t,
    "snapppay",
    oauth(),
    snap({
      paymentToken: "private-token",
      paymentPageUrl: "https://checkout.example.test.evil.test/pay",
    }),
    oauth(),
    snap({
      paymentToken: "private-token",
      paymentPageUrl: "https://user@checkout.example.test/pay",
    }),
    oauth(),
    Response.redirect("https://checkout.example.test/pay", 307),
    oauth(),
    snap({ eligible: "true" })
  )
  const body = {
    amount: 1200,
    transactionId: "order-1",
    returnURL: options.callbackUrl,
  }
  for (let index = 0; index < 3; index++) {
    await assert.rejects(client.start(body), unknown)
  }
  await assert.rejects(client.eligible(1200), unknown)
  await assert.rejects(client.start({ ...body, amount: 2 ** 53 }), unknown)
  await assert.rejects(
    client.start({
      ...body,
      returnURL: "http://merchant.example.test/callback",
    }),
    unknown
  )
  assert.throws(
    () =>
      new GatewayClient("snapppay", {
        ...options,
        apiUrl: "http://api.example.test",
      }),
    unknown
  )
  assert.equal(requests.length, 8)
})

test("SnappPay recovers from lost Verify and rejected Settle using only bound statuses", async (t) => {
  const { client, paths, requests } = fixture(
    t,
    "snapppay",
    oauth(),
    state("PENDING"),
    new Error("private-token transport failure"),
    state("PENDING"),
    snap(),
    Response.json({ successful: false }),
    state("VERIFY"),
    new Error("lost Settle response"),
    state("SETTLE")
  )
  await client.verify("a+b&c", "order-1", 1200)
  assert.deepEqual(
    paths().slice(1),
    [
      "status",
      "verify",
      "status",
      "verify",
      "settle",
      "status",
      "settle",
      "status",
    ].map((action) => `${payment}/${action}`)
  )
  assert.equal(
    new URL(requests[1].url).searchParams.get("paymentToken"),
    "a+b&c"
  )
  assert.deepEqual(await requests[2].json(), { paymentToken: "a+b&c" })
})

test("SnappPay Verify caps body reads at 30 seconds before falling back to status", async (t) => {
  const timeouts: number[] = []
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    timeouts.push(ms)
    return ms === 30_000 ? AbortSignal.abort() : new AbortController().signal
  })
  const replies: Record<string, () => Response> = {
    "/api/online/v1/oauth/token": oauth,
    [`${payment}/status`]: () =>
      state(timeouts.length === 2 ? "PENDING" : "SETTLE"),
  }
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      if (new URL(input).pathname === `${payment}/verify`) {
        return {
          ok: true,
          status: 200,
          json: () => init.signal?.throwIfAborted(),
        }
      }
      return replies[new URL(input).pathname]()
    }
  )
  const client = new GatewayClient("snapppay", options)
  await client.verify("token", "order-1", 1200)
  assert.deepEqual(timeouts, [5000, 5000, 30_000, 5000])
})

test("SnappPay rejects unbound status, leaves PENDING unresolved after two tries, and detects REVERT", async (t) => {
  const { client, paths } = fixture(
    t,
    "snapppay",
    oauth(),
    state("SETTLE", "1200"),
    oauth(),
    state("SETTLE", 1200, "wrong-order"),
    oauth(),
    state("SETTLE", 1300),
    oauth(),
    state("REVERT"),
    oauth(),
    state("PENDING"),
    snap({ transactionId: "wrong-order" }),
    state("PENDING"),
    new Error("unavailable"),
    state("PENDING")
  )
  for (let index = 0; index < 3; index++) {
    await assert.rejects(client.verify("token", "order-1", 1200), unknown)
  }
  await assert.rejects(client.verify("token", "order-1", 1200), {
    ...unknown,
    definitive: true,
  })
  await assert.rejects(client.verify("token", "order-1", 1200), unknown)
  assert.equal(paths().filter((path) => path === `${payment}/verify`).length, 2)
  assert(!paths().includes(`${payment}/settle`))
})

test("SnappPay confirms cancel and reduction with status and does not redispatch an uncertain write", async (t) => {
  const { client, requests, paths } = fixture(
    t,
    "snapppay",
    oauth(),
    state("SETTLE"),
    new Error("lost Cancel response"),
    state("CANCEL", 0),
    oauth(),
    state("CANCEL", 0),
    oauth(),
    state("SETTLE"),
    snap(),
    state("SETTLE", 800),
    oauth(),
    state("SETTLE", 800),
    new Error("lost Update response"),
    state("SETTLE", 800)
  )
  await client.cancel("token", "order-1")
  await client.cancel("token", "order-1")
  await client.reduce("token", "order-1", {
    amount: 800,
    paymentToken: "untrusted",
  })
  await assert.rejects(
    client.reduce("token", "order-1", { amount: 700 }),
    unknown
  )
  assert.equal(paths().filter((path) => path === `${payment}/cancel`).length, 1)
  assert.equal(paths().filter((path) => path === `${payment}/update`).length, 2)
  assert.deepEqual(await requests[8].json(), {
    amount: 800,
    paymentToken: "token",
  })
})

test("DigiPay uses UPG ticket type, binds BNPL Verify and validates delivery result", async (t) => {
  const trackingCode = "15536625891786271915844"
  const providerId = "order-1"
  const verified = {
    amount: 1200,
    providerId,
    trackingCode,
    paymentGateway: 10,
    result: { status: 0 },
  }
  const { client, requests } = fixture(
    t,
    "digipay",
    oauth(),
    Response.json({
      result: { status: 0 },
      ticket: "ticket",
      redirectUrl: "https://checkout.example.test/pay",
    }),
    oauth(),
    Response.json({ result: { status: 9011 } }, { status: 422 }),
    Response.json(verified),
    oauth(),
    Response.json({ ...verified, paymentGateway: 4 }),
    oauth(),
    Response.json({ ...verified, trackingCode: Number(trackingCode) }),
    oauth(),
    Response.json({ result: { status: 9009 } }, { status: 500 }),
    Response.json({ result: { status: 9009 } }, { status: 422 }),
    oauth(),
    Response.json({ result: { status: 0 } }),
    oauth(),
    Response.json({ result: { status: "0" } })
  )
  assert.equal((await client.eligible(1200)).eligible, true)
  assert.equal(requests.length, 0)
  assert.equal(
    (
      await client.start({
        amount: 1200,
        providerId,
        callbackUrl: options.callbackUrl,
      })
    ).reference,
    "ticket"
  )
  await client.verify("ticket", providerId, 1200, trackingCode)
  await assert.rejects(
    client.verify("ticket", providerId, 1200, trackingCode),
    unknown
  )
  await assert.rejects(
    client.verify("ticket", providerId, 1200, trackingCode),
    unknown
  )
  await assert.rejects(
    client.verify("ticket", providerId, 1200, trackingCode),
    { ...unknown, definitive: true }
  )
  const delivery = {
    deliveryDate: 1592502763000,
    trackingCode,
    invoiceNumber: "invoice",
    products: ["Product"],
  }
  await client.deliver(delivery)
  await assert.rejects(client.deliver(delivery), unknown)

  assert.match(
    requests[0].headers.get("Content-Type") ?? "",
    /^multipart\/form-data; boundary=/
  )
  assert.equal((await requests[0].formData()).get("grant_type"), "password")
  assert.equal(
    requests[1].url,
    `${options.apiUrl}/digipay/api/tickets/business?type=11`
  )
  assert.equal(requests[1].headers.get("Agent"), "WEB")
  assert.equal(requests[1].headers.get("Digipay-Version"), options.version)
  assert.equal(
    requests[3].url,
    `${options.apiUrl}/digipay/api/purchases/verify?type=13`
  )
  assert.deepEqual(await requests[3].json(), { providerId, trackingCode })
  assert.deepEqual(await requests[4].json(), { providerId, trackingCode })
  assert.equal(
    requests[13].url,
    `${options.apiUrl}/digipay/api/purchases/deliver?type=13`
  )
  assert.deepEqual(await requests[13].json(), delivery)
  assert.equal(requests.length, 16)
})
