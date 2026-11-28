# درگاه پرداخت زرین‌پال (بک‌اند + فرانت)

## زمینه

- بک‌اند: اپ خارجی `/Users/amir/Desktop/ainura-app` (Medusa، لینک‌شده به `../ainura`). روال موجود برای تغییر آن: پوشه `apps/medusa-otp` در همین ریپو (سورس + `app-config.patch` + `install.sh`).
- فرانت: `apps/storefront` (Next.js 16). تسویه حساب فقط `pp_system_default` را می‌شناسد (`apps/storefront/src/lib/commerce.tsx:496`، کامنت `ponytail:`).
- منطقه فروشگاه: پول `irt` (تومان)، `payment_providers: ["pp_system_default"]`.
- فلوی Medusa: `cart.complete` ابتدا سفارش می‌سازد، بعد `authorizePayment` پروایدر را صدا می‌زند؛ در شکست، سفارش و عوارض جانبی rollback می‌شوند (`packages/core/core-flows/src/cart/workflows/complete-cart.ts`، `packages/core/core-flows/src/payment/steps/authorize-payment-session.ts`).
- زرین‌پال v4: `POST {base}/pg/v4/payment/request.json` و `verify.json`؛ خطا = HTTP non-2xx با `{ errors: { code, message } }`؛ verify کد `100` (تأیید) و `101` (قبلاً تأیید شده) = موفق. **verify همان capture است (پول جابجا می‌شود).** تراکنش بدون verify توسط زرین‌پال باطل می‌شود.
  - base: `https://payment.zarinpal.com` / sandbox `https://sandbox.zarinpal.com`
  - StartPay: `{base}/pg/StartPay/{authority}`
  - sandbox merchant: `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`
  - بازگشت: `{callback_url}?Authority=...&Status=OK|NOK`

## تصمیم‌ها

1. بک‌اند در `apps/medusa-zarinpal/` + نصب با `install.sh` به `../ainura-app` (تأیید کاربر).
2. فلوی «سفارش بعد از بازگشت»: `initiatePaymentSession` → redirect → صفحه بازگشت → `cart.complete` (verify داخل authorize). بدون webhook (زرین‌پال S2S ندارد). بدون تغییر در `packages/**` (changeset لازم نیست).
3. **Refund خارج از دامنه v1** (تأیید کاربر): `refundPayment` خطای صریح می‌دهد؛ بازگشت وجه از پنل زرین‌پال.
4. authority و amount فقط از `data` ذخیره‌شده سرور خوانده می‌شوند؛ هرگز از URL/کلاینت. callback URL فقط از env سرور. `payment_url` سرور ساخته می‌شود (base قابل‌اعتماد + authority اعتبارسنجی‌شده).
5. `currency` صریح در request: `irt`→`IRT`، `irr`→`IRR`؛ پول دیگر = خطای `INVALID_DATA`.
6. صفحه بازگشت `Status` را نادیده می‌گیرد و همیشه verify می‌کند (NOK → verify شکست می‌خورد → session `error` → تلاش مجدد authority جدید می‌سازد).
7. «پرداخت دستی / هنگام تحویل» حفظ می‌شود؛ زرین‌پال اول لیست.

## فلوی فرانت

```
/checkout (پرداخت)  ──click──▶ startZarinpalPayment()
   probe: session zarinpal با status=pending و amount==cart.total ؟
          └─ بله: cart.complete → order؟ ⇒ نمایش تأیید (پرداخت قبلی بدون بازگشت)
   initiatePaymentSession(pp_zarinpal_zarinpal) → data.payment_url
   window.location.assign(payment_url)
        │
   زرین‌پال ──▶ /checkout/zarinpal?Authority=…&Status=…
        └─ ZarinpalReturn: صبر cartReady → completeCheckout(ZARINPAL) → cart.complete
             order ⇒ تأیید + sessionStorage[ainura-zarinpal-order:{authority}]
             خطا ⇒ «پرداخت تأیید نشد» + لینک /checkout
```

## کارها

### A. بک‌اند: `apps/medusa-zarinpal/` (جدید)

**A1. `src/modules/zarinpal/index.ts`** — پروایدر فایل‌محور (الگو: `apps/medusa-otp/src/modules/phone-otp/index.ts`؛ single quotes، بدون semicolon).

```ts
import { AbstractPaymentProvider, MathBN, MedusaError, ModuleProvider, Modules, PaymentActions, PaymentSessionStatus } from "@medusajs/framework/utils"
import type { AuthorizePaymentInput, /* …بقیه Input/Output ها */ } from "@medusajs/framework/types"

type Options = { merchantId: string; sandbox: boolean; callbackUrl: string; description?: string }

export class ZarinpalProvider extends AbstractPaymentProvider<Options> {
  static identifier = "zarinpal"
  base = this.config.sandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com"

  // POST `${base}/pg/v4/payment/${path}` با AbortSignal.timeout(15000)
  // خروجی: { ok, data, errors }؛ خطای شبکه/timeout پرتاب می‌شود.
  private async post(path, body) { /* merchant_id از config؛ هرگز در پیام خطا */ }
}
export default ModuleProvider(Modules.PAYMENT, { services: [ZarinpalProvider] })
```

| متد | رفتار |
| --- | --- |
| `initiatePayment` | پول مجاز و amount صحیح (>0) وگرنه `INVALID_DATA`. `request.json` با `{ merchant_id, amount, currency, callback_url, description, metadata: { order_id: data.session_id, email?, mobile? } }` (email فقط اگر واقعی، نه `@phone.invalid`؛ mobile با regex `^(\+?98|0)?9\d{9}$`). authority باید `/^[A-Za-z0-9]{16,64}$/` باشد. برمی‌گرداند `{ id: authority, status: PENDING, data: { session_id, authority, amount, currency, payment_url: \`${base}/pg/StartPay/${authority}\` } }`. پاسخ `errors` یا نبود authority ⇒ `MedusaError(INVALID_DATA, "Zarinpal request failed (<code>): <message>")` |
| `authorizePayment` | authority/amount از `data`. نبود ⇒ `{ status: ERROR }`. `verify.json` با `{ merchant_id, amount, authority }`. `100`/`101` ⇒ `{ status: CAPTURED, data: { ...data, ref_id, card_pan, card_hash, fee, verified_at } }`. `errors` ⇒ `{ status: ERROR, data: { ...data, verify_code, verify_message } }`. خطای شبکه **پرتاب** می‌شود (session همان `pending` می‌ماند؛ `cart.complete` پیام `Payment authorization failed` می‌دهد؛ retry ممکن) |
| `updatePayment` | amount برابر `data.amount` ⇒ `{ data }`؛ وگرنه `initiatePayment` مجدد (authority جدید) |
| `capturePayment`, `retrievePayment`, `deletePayment` | `{ data: input.data }` (verify قبلاً capture کرده) |
| `cancelPayment` | اگر `data.ref_id` هست: `this.container.logger.error(...)` با authority/ref_id/amount («برداشت شده ولی ثبت نشد؛ بازگشت دستی»). برمی‌گرداند `{ data }` |
| `refundPayment` | `throw new MedusaError(NOT_ALLOWED, "Zarinpal refunds must be issued from the Zarinpal panel")` + کامنت `// ponytail: refunds via panel; implement refund.json once docs are verified.` |
| `getPaymentStatus` | `data.ref_id ? CAPTURED : PENDING` (بدون شبکه) |
| `getWebhookActionAndData` | `{ action: PaymentActions.NOT_SUPPORTED }` |

**A2. `src/zarinpal-config.ts`** — مثل `otpAuthModule()`، fail-fast:
```ts
export function zarinpalPaymentModule() {
  const merchantId = process.env.ZARINPAL_MERCHANT_ID
  const callbackUrl = process.env.ZARINPAL_CALLBACK_URL
  const sandbox = process.env.ZARINPAL_SANDBOX === "true"
  if (!/^[0-9A-Za-z-]{36}$/.test(merchantId ?? "")) throw new Error("Set ZARINPAL_MERCHANT_ID (UUID)")
  const url = URL.parse(callbackUrl ?? "")
  const localHttp = sandbox && url?.protocol === "http:" && url.hostname === "localhost"
  if (!url?.href || (url.protocol !== "https:" && !localHttp)) throw new Error("ZARINPAL_CALLBACK_URL must be https")
  return {
    resolve: "@medusajs/medusa/payment" as const,
    dependencies: [ContainerRegistrationKeys.LOGGER],
    options: { providers: [{ id: "zarinpal", resolve: "./src/modules/zarinpal", options: { merchantId, sandbox, callbackUrl } }] },
  }
}
```
⇒ شناسه پروایدر: `pp_zarinpal_zarinpal`.

**A3. `app-config.patch`** — diff یکپارچه روی `ainura-app/medusa-config.ts` فعلی (با context؛ تولید با `diff -u` از یک کپی موقت، نه دستی):
```diff
 import { otpAuthModule, otpHttp } from './src/phone-otp-config'
+import { zarinpalPaymentModule } from './src/zarinpal-config'
...
-  modules: [otpAuthModule()],
+  modules: [otpAuthModule(), zarinpalPaymentModule()],
```

**A4. `install.sh`** — کپی الگوی `apps/medusa-otp/install.sh`: preflight `git apply --check`، رد اگر `src/modules/zarinpal/index.ts` یا `src/zarinpal-config.ts` وجود دارد، `--apply` ⇒ `mkdir -p src/modules/zarinpal`، کپی دو فایل، `git apply`. در پایان پیام: «`.env` را با `ZARINPAL_MERCHANT_ID`، `ZARINPAL_SANDBOX`، `ZARINPAL_CALLBACK_URL` کامل کنید».

**A5. تست** — `jest.config.js` (مثل OTP)، `test.sh` (بدون Docker: فقط jest)، `zarinpal.spec.ts` با stub `global.fetch`:
1. initiate: بدنه درست request (amount/currency/callback/metadata)، `payment_url` با base sandbox، `status: "pending"`.
2. initiate: پول ناشناخته/amount غیرصحیح ⇒ `INVALID_DATA`؛ `errors` زرین‌پال ⇒ `MedusaError` بدون merchant_id در پیام.
3. authorize: `100`/`101` ⇒ `captured` + `ref_id`؛ `-51` ⇒ `error`؛ reject شبکه ⇒ پرتاب.
4. verify فقط authority/amount ذخیره‌شده را می‌فرستد.
5. refund پرتاب؛ updatePayment amount ثابت ⇒ همان authority؛ amount جدید ⇒ request مجدد.

### B. فرانت: `apps/storefront`

**B1. `src/lib/payment.ts`** (جدید، خالص، بدون React):
```ts
export const ZARINPAL = "pp_zarinpal_zarinpal"
const names: Record<string, string> = { [ZARINPAL]: "پرداخت آنلاین زرین‌پال", pp_system_default: "پرداخت دستی / هنگام تحویل" }
export const paymentMethodName = (id: string) => names[id]
export const paymentMethods = (ids: string[]) => Object.keys(names).filter((id) => ids.includes(id)).map((id) => ({ id, name: names[id] }))
// پرداخت قبلیِ بدون بازگشت: همان مبلغ، هنوز pending
export const unsettledZarinpalSession = (cart: StoreCart) => cart.payment_collection?.payment_sessions?.find((s) => s.provider_id === ZARINPAL && s.status === "pending" && Number(s.amount) === Number(cart.total))
export const gatewayUrl = (collection: StorePaymentCollection) => { const url = collection.payment_sessions?.find((s) => s.provider_id === ZARINPAL)?.data?.payment_url; return typeof url === "string" && url.startsWith("https://") ? url : undefined }
```

**B2. `src/lib/__tests__/payment.test.ts`** (جدید؛ `yarn test` خودش glob می‌کند): `paymentMethods` ترتیب و فیلتر؛ `unsettledZarinpalSession` (pending+equal ⇒ session؛ error / مبلغ متفاوت / پروایدر دیگر ⇒ undefined)؛ `gatewayUrl` (https فقط).

**B3. `src/lib/commerce.tsx`**:
- state جدید `cartReady` (false)؛ در effect: بدون saved cart ⇒ `true`؛ با saved ⇒ `.finally(() => active && setCartReady(true))`. صادر در return.
- `chooseShipping`: `paymentMethods(payment_providers.map(p => p.id))`؛ حذف کامنت `ponytail` و فیلتر `pp_system_default`.
- helper `finishOrder(order)`: `rememberCart(null); return String(order.display_id ?? order.id)`.
- `startZarinpalPayment(): Promise<string>` داخل `run`:
  ```ts
  if (!liveCart) throw new Error("سبد خرید خالی است.")
  const current = (await sdk.store.cart.retrieve(liveCart.id)).cart
  if (unsettledZarinpalSession(current)) {
    const result = await sdk.store.cart.complete(current.id).catch(() => null)
    if (result?.type === "order") return finishOrder(result.order)
  }
  const { payment_collection } = await sdk.store.payment.initiatePaymentSession(current, { provider_id: ZARINPAL }, { fields: "id,payment_sessions.id,payment_sessions.provider_id,payment_sessions.status,payment_sessions.data" })
  const url = gatewayUrl(payment_collection)
  if (!url) throw new Error("ارتباط با درگاه پرداخت برقرار نشد. دوباره تلاش کنید.")
  window.location.assign(url)
  return ""
  ```
- `completeCheckout(provider)`: نگه‌داشتن مسیر demo؛ `!paymentMethodName(provider)` ⇒ «روش پرداخت پشتیبانی نمی‌شود.»؛ `initiatePaymentSession` فقط وقتی `provider !== ZARINPAL` (session پیش از redirect ساخته شده)؛ `result.type === "cart"` ⇒ برای زرین‌پال پیام «پرداخت تأیید نشد. دوباره تلاش کنید یا روش دیگری انتخاب کنید.» وگرنه `result.error.message`؛ موفق ⇒ `finishOrder`.
- export: `cartReady`, `startZarinpalPayment`.

**B4. `src/components/commerce/checkout.tsx`** (جدید):
- `OrderConfirmation({ confirmation, demoOrder? })`: همان JSX فعلی خطوط 55-65 `checkout/page.tsx` (جابجا شده، نه کپی).
- `ZarinpalReturn({ authority })` (client): `key = ainura-zarinpal-order:${authority}`. state: `confirmation`, `error`; ref `started`. effect: اگر `started` یا `!cartReady` ⇒ return؛ `sessionStorage.getItem(key)` ⇒ `setConfirmation`; وگرنه یک‌بار `completeCheckout(ZARINPAL)` → `sessionStorage.setItem(key, code)` + `setConfirmation`؛ خطا ⇒ `setError(commerceError(e))`. رندر: تأیید ⇒ `<OrderConfirmation>`؛ خطا ⇒ `<main className="commerce-page"><h1>پرداخت تأیید نشد</h1><p role="alert" className="commerce-error">{error}</p><Link href="/checkout">بازگشت به تسویه حساب</Link></main>`؛ وگرنه «در حال بررسی پرداخت…». (بدون `useSearchParams`؛ بدون CSS جدید.)

**B5. `src/app/checkout/zarinpal/page.tsx`** (جدید، server component):
```tsx
export default async function ZarinpalReturnPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams
  const value = q.Authority ?? q.authority
  return <ZarinpalReturn authority={(Array.isArray(value) ? value[0] : value) ?? ""} />
}
```

**B6. `src/app/checkout/page.tsx`**: submit مرحله پرداخت ⇒ `setConfirmation(await (selection === ZARINPAL ? startZarinpalPayment() : completeCheckout(selection)))`؛ لیبل دکمه: زرین‌پال «ادامه به درگاه پرداخت»، وگرنه مثل قبل؛ بلوک تأیید ⇒ `<OrderConfirmation confirmation={confirmation} demoOrder={demoOrder} />`.

### C. راه‌اندازی (دستی، در plan ذکر شود)

1. `ainura-app/.env`: `ZARINPAL_MERCHANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`، `ZARINPAL_SANDBOX=true`، `ZARINPAL_CALLBACK_URL=http://localhost:8000/checkout/zarinpal`.
2. از ریشه ریپو: `sh apps/medusa-zarinpal/install.sh ../ainura-app` (preflight) سپس با `--apply`.
3. در `ainura-app`: `pnpm medusa exec ./src/scripts/enable-zarinpal.ts` (idempotent؛ `pp_zarinpal_zarinpal` را کنار پرداخت دستی روی منطقه‌های `irt`/`irr` فعال می‌کند. بدون این، `initiatePaymentSession` با خطای region رد می‌شود).
4. ری‌استارت بک‌اند؛ `yarn dev` فرانت.
5. تولید: merchant واقعی، `ZARINPAL_SANDBOX=false`، callback https، `STORE_CORS` شامل دامنه.

## اعتبارسنجی

- `cd apps/medusa-zarinpal && sh test.sh` — همه موارد A5 سبز.
- `cd apps/storefront && yarn typecheck && yarn test` — بدون خطا؛ تست B2 سبز.
- E2E sandbox: محصول → `/checkout` → زرین‌پال (اول لیست) → redirect به `sandbox.zarinpal.com` → پرداخت → `/checkout/zarinpal` → «سفارش شما ثبت شد»؛ Admin: پرداخت سفارش captured با `ref_id` در `data`.
- منفی: لغو در درگاه (NOK) ⇒ صفحه «پرداخت تأیید نشد»؛ `/checkout` ⇒ تلاش مجدد ⇒ authority جدید.
- Refresh صفحه بازگشت بعد از موفقیت ⇒ همان تأیید (sessionStorage).
- تأییدشده با sandbox واقعی (پیاده‌سازی): `currency` پذیرفته می‌شود (مقدار نامعتبر ⇒ 422/-9)؛ بدون `currency` مبلغ **ریال** تفسیر می‌شود، پس ارسال صریح `currency` الزامی است. پاسخ `payment_url` ندارد (خودمان می‌سازیم). `errors` در پاسخ‌ها object است. verify برای authority پرداخت‌نشده ⇒ HTTP 401 با `-51`.

## ریسک‌ها / پیگیری

- مستندات زرین‌پال JS-rendered و غیرقابل fetch بود؛ شکل `currency` و `payment_url` از SDK `zarinpal-checkout@1.1.1` گرفته شده ⇒ fallback در «اعتبارسنجی».
- بدون webhook: پرداختِ بدون بازگشت فقط با probe در `/checkout` نجات می‌یابد؛ اگر مشتری برنگردد سفارشی نیست ولی پول هم برداشت نمی‌شود (باطل خودکار). پیگیری: job زمان‌بندی با `unVerified.json`/inquiry.
- شکست بعد از capture در `completeCartWorkflow` (مثلاً hook `orderCreated` پرتاب کند) refund خودکار ندارد ⇒ سفارش حذف و پول مانده؛ `cancelPayment` لاگ critical. فعلاً هیچ hook consumer در `ainura-app` نیست.
- authority بعد از ~۳۰ دقیقه منقضی ⇒ verify `-54` ⇒ `error` ⇒ تلاش مجدد authority جدید می‌سازد.
- ویرایش سبد در تب دیگر حین باز بودن درگاه: مبلغ session با total سبد فرق می‌کند (رفتار مستند Medusa). probe با شرط `amount === total` این را دور می‌زند.
- خارج از دامنه: refund/reverse، webhook، reconciliation، wallet/admin widget.
