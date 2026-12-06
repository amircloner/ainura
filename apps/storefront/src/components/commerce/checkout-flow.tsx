"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"
import { EditorialLinks, Icon, Media, Modal } from "../layout/ui"
import { Announcement } from "../layout/announcement"
import { AddressFields, readAddress } from "./address"
import { OrderConfirmation } from "./checkout"
import {
  checkoutInstallmentOptions,
  checkoutPaymentOptions,
  checkoutShippingOptions,
  commerceError,
  customerContactEmail,
  useCommerce,
  useStorefrontTemplate,
} from "@/lib/commerce"
import {
  cartPriceBreakdown,
  formatPrice,
  latinDigits,
  toPersian,
} from "@/lib/format"
import { isInstallmentProvider, ZARINPAL, type PaymentOption } from "@/lib/payment"
import { demoDeliveryDays, demoShippingOptions } from "@/lib/checkout"
import { STOREFRONT_BRAND } from "@/lib/storefront-bootstrap"

const shippingPath = "/checkout/shipping"
const paymentPath = "/checkout/payment"
const steps = [
  { title: "سبد خرید", icon: "cart", href: "/cart" },
  { title: "روش ارسال", icon: "truck", href: shippingPath },
  { title: "پرداخت", icon: "wallet", href: paymentPath },
] as const
const dayTime = new Intl.DateTimeFormat("fa-IR", {
  weekday: "long",
  timeZone: "Asia/Tehran",
})
const dayDate = new Intl.DateTimeFormat("fa-IR", {
  day: "numeric",
  month: "long",
  timeZone: "Asia/Tehran",
})
const timeSlots = ["۹ تا ۱۷", "۱۷ تا ۲۳"]

type Action = (task: () => Promise<void>) => Promise<void>
type SavedAddress = ReturnType<typeof readAddress>
type ShippingOption = Awaited<
  ReturnType<typeof checkoutShippingOptions>
>[number]
type Money = (amount: number) => ReactNode
type Delivery = { id: string; day: Date; time: string; items: string }

export function CheckoutFlow() {
  const router = useRouter()
  const paying = usePathname() === paymentPath
  const copy = useStorefrontTemplate(paying ? "payment" : "shipping")
  const {
    cart,
    cartReady,
    checkoutCart,
    currency,
    isDemoCart,
    subtotal,
    discount,
    shipping,
    total,
    prepareCheckout,
    chooseShipping,
    startZarinpalPayment,
    startInstallmentPayment,
    completeCheckout,
    storefrontContent: { global },
  } = useCommerce()
  const brand = global?.brand_name ?? STOREFRONT_BRAND.brand_name
  const [demoAddress, setDemoAddress] = useState<SavedAddress>()
  const [demoShipping, setDemoShipping] = useState<Delivery>()
  const [demoEmail, setDemoEmail] = useState("")
  const [addressVersion, setAddressVersion] = useState(0)
  const [liveShipping, setLiveShipping] = useState<{
    cartId: string
    items: string
  }>()
  const [editing, setEditing] = useState(false)
  const [confirmation, setConfirmation] = useState<{
    code: string
    demo: boolean
  }>()
  const [failure, setFailure] = useState("")
  const liveAddress = checkoutCart?.shipping_address
  const address = isDemoCart
    ? demoAddress
    : liveAddress?.address_1 && checkoutCart?.email
      ? liveAddress
      : undefined
  const itemsKey = JSON.stringify(
    cart.map(({ id, quantity }) => [id, quantity])
  )
  const demoChoice = demoShipping?.items === itemsKey ? demoShipping : undefined
  const method = checkoutCart?.shipping_methods?.[0]
  const demoOption = demoShippingOptions(subtotal).find(
    ({ id }) => id === demoChoice?.id
  )
  const demoCost = demoOption?.amount ?? 0
  const needsShipping =
    paying &&
    cartReady &&
    !!cart.length &&
    !confirmation &&
    (!address ||
      (isDemoCart
        ? !demoChoice
        : !method?.shipping_option_id ||
          (liveShipping !== undefined &&
            (liveShipping.cartId !== checkoutCart?.id ||
              liveShipping.items !== itemsKey))))

  useEffect(() => {
    if (needsShipping) router.replace(shippingPath)
  }, [needsShipping, router])

  async function submit(task: () => Promise<void>) {
    setFailure("")
    try {
      await task()
    } catch (error) {
      setFailure(commerceError(error))
    }
  }

  if (confirmation)
    return (
      <OrderConfirmation
        confirmation={confirmation.code}
        demoOrder={confirmation.demo}
      />
    )

  const freeShipping =
    isDemoCart || Number(process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD) > 0
  const { beforeDiscount, savings } = cartPriceBreakdown(
    cart,
    subtotal,
    discount
  )
  const price = (amount: number) => {
    const [value, unit] = formatPrice(amount, currency).split(" ")
    return (
      <span className="ds-co-price">
        <bdi>{value}</bdi> <small>{unit}</small>
      </span>
    )
  }
  const showShipping = (amount: number | undefined) =>
    amount == null ? (
      "تعیین نشده"
    ) : amount === 0 ? (
      <span className="ds-co-free">رایگان</span>
    ) : (
      price(amount)
    )

  return (
    <main className="ds-co">
      <Announcement
        placement="checkout"
        className="ds-co-masthead"
        fallback={freeShipping ? "همراه با ارسال رایگان" : `فروشگاه ${brand}`}
      />
      <div className="ds-co-wrap">
        <header className="ds-co-header">
          <h1>
            <Link href={paying ? shippingPath : "/cart"}>
              <Icon name="arrow" size={20} />
              {copy.heading}
            </Link>
          </h1>
          <Link href="/" className="ds-co-logo">
            <img
              src={global?.logo ?? STOREFRONT_BRAND.logo}
              alt={brand}
              width={136}
              height={28}
            />
          </Link>
        </header>
        <nav className="ds-co-steps" aria-label="مراحل خرید">
          <ol>
            {steps.map(({ href, icon, title }) => {
              const current = href === (paying ? paymentPath : shippingPath)
              const content = (
                <>
                  <span>
                    <Icon name={icon} size={20} />
                  </span>
                  {title}
                </>
              )
              return (
                <li key={href}>
                  {current || (href === paymentPath && !paying) ? (
                    <span aria-current={current ? "step" : undefined}>
                      {content}
                    </span>
                  ) : (
                    <Link href={href}>{content}</Link>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>
        {copy.description && <p>{copy.description}</p>}
        <EditorialLinks links={copy.help_links} />

        {!cartReady || needsShipping ? (
          <p role="status">در حال بارگذاری…</p>
        ) : !cart.length ? (
          <section className="ds-co-card ds-co-empty">
            {copy.empty_image && <img src={copy.empty_image} alt="" width={120} height={120} />}
            <h2>{copy.empty_title}</h2>
            {copy.empty_description && <p>{copy.empty_description}</p>}
            <Link href="/products">
              شروع خرید <Icon name="left" size={16} />
            </Link>
          </section>
        ) : (
          <>
            {isDemoCart && (
              <p className="ds-co-demo">
                خرید آزمایشی؛ پرداخت و ارسال واقعی انجام نمی‌شود.
              </p>
            )}
            {!paying && (!address || editing) && (
              <AddressEditor
                address={address || undefined}
                demoEmail={demoEmail}
                dismiss={address ? () => setEditing(false) : undefined}
                save={async (email, nextAddress) => {
                  await prepareCheckout(email, nextAddress)
                  if (!isDemoCart && checkoutCart)
                    setLiveShipping({ cartId: checkoutCart.id, items: "" })
                  if (isDemoCart) {
                    setDemoAddress(nextAddress)
                    setDemoEmail(email)
                    setDemoShipping(undefined)
                  }
                  setEditing(false)
                  setAddressVersion((version) => version + 1)
                  setFailure("")
                }}
              />
            )}
            {paying ? (
              <PaymentStage
                regionId={checkoutCart?.region_id ?? undefined}
                shippingName={isDemoCart ? demoOption?.name : method?.name}
                delivery={
                  demoChoice &&
                  `${dayTime.format(demoChoice.day)} ${dayDate.format(demoChoice.day)} - ساعت ${demoChoice.time}`
                }
                summary={showShipping(isDemoCart ? demoCost : shipping)}
                payable={price(total + (isDemoCart ? demoCost : 0))}
                beforeDiscount={price(beforeDiscount)}
                savings={price(savings)}
                failure={failure}
                submit={submit}
                complete={async (provider) => {
                  if (provider && isInstallmentProvider(provider)) {
                    await startInstallmentPayment(provider)
                    return
                  }
                  const code = await (provider === ZARINPAL
                    ? startZarinpalPayment()
                    : completeCheckout(provider))
                  if (code) setConfirmation({ code, demo: isDemoCart })
                }}
              />
            ) : address ? (
              <ShippingStage
                key={addressVersion}
                address={address}
                edit={() => {
                  setFailure("")
                  setEditing(true)
                }}
                saved={isDemoCart ? demoChoice?.id : method?.shipping_option_id}
                delivery={demoChoice}
                beforeDiscount={price(beforeDiscount)}
                savings={price(savings)}
                showShipping={showShipping}
                price={price}
                failure={failure}
                submit={submit}
                next={async (option, day, time) => {
                  await chooseShipping(option.id)
                  if (!isDemoCart && checkoutCart)
                    setLiveShipping({
                      cartId: checkoutCart.id,
                      items: itemsKey,
                    })
                  if (isDemoCart && day)
                    setDemoShipping({
                      id: option.id,
                      day,
                      time,
                      items: itemsKey,
                    })
                  router.push(paymentPath)
                }}
              />
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}

function AddressEditor({
  address,
  demoEmail,
  dismiss,
  save,
}: {
  address?: Partial<SavedAddress>
  demoEmail: string
  dismiss?: () => void
  save: (email: string, address: SavedAddress) => Promise<void>
}) {
  const { customer, checkoutCart, busy, isDemoCart } = useCommerce()
  const [selection, setSelection] = useState<string>()
  const [error, setError] = useState("")
  const selectedId =
    selection ??
    (!address
      ? (customer?.addresses?.find((entry) => entry.is_default_shipping)?.id ??
        "")
      : "")
  const saved = customer?.addresses?.find(({ id }) => id === selectedId)
  const form = (
    <form
      className="ds-co-address-form commerce-stack"
      onSubmit={async (event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setError("")
        try {
          await save(String(data.get("email") ?? "").trim(), readAddress(data))
        } catch (cause) {
          setError(commerceError(cause))
        }
      }}
    >
      {!!customer?.addresses?.length && (
        <label>
          نشانی‌های ذخیره‌شده
          <select
            value={selectedId}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="">
              {address ? "ویرایش نشانی فعلی" : "نشانی جدید"}
            </option>
            {customer.addresses.map(({ id, city, address_1 }) => (
              <option key={id} value={id}>
                {city}، {address_1}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        ایمیل
        <input
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          key={customer?.id}
          defaultValue={
            (demoEmail || checkoutCart?.email) ?? customerContactEmail(customer)
          }
          required
        />
      </label>
      <AddressFields
        key={selectedId}
        address={saved ?? address ?? customer ?? undefined}
      />
      {error && (
        <p role="alert" className="ds-co-alert">
          {error}
        </p>
      )}
      {isDemoCart && <p>از اطلاعات نمونه استفاده کنید.</p>}
      <button className="ds-co-button" disabled={busy}>
        ثبت آدرس و ادامه
      </button>
    </form>
  )
  return dismiss ? (
    <Modal label="تغییر آدرس" onClose={dismiss}>
      {form}
    </Modal>
  ) : (
    <section className="ds-co-card ds-co-address-editor">
      <h2>
        <Icon name="pin" /> نشانی تحویل سفارش
      </h2>
      {form}
    </section>
  )
}

function ShippingStage({
  address,
  edit,
  saved,
  delivery,
  beforeDiscount,
  savings,
  showShipping,
  price,
  failure,
  submit,
  next,
}: {
  address: Partial<SavedAddress>
  edit: () => void
  saved?: string
  delivery?: Delivery
  beforeDiscount: ReactNode
  savings: ReactNode
  showShipping: (amount?: number) => ReactNode
  price: Money
  failure: string
  submit: Action
  next: (
    option: ShippingOption,
    day: Date | undefined,
    time: string
  ) => Promise<void>
}) {
  const { cart, checkoutCart, isDemoCart, subtotal, total, shipping, busy } =
    useCommerce()
  const [quote, setQuote] = useState<ShippingOption[]>()
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState("")
  const [selection, setSelection] = useState(saved ?? "")
  const [day, setDay] = useState(delivery?.day)
  const [time, setTime] = useState(delivery?.time ?? "")
  const [start] = useState(() => Date.now())
  const cartId = checkoutCart?.id
  const cartItems = JSON.stringify(
    cart.map(({ id, quantity }) => [id, quantity])
  )
  useEffect(() => {
    let active = true
    setQuote(undefined)
    setError("")
    checkoutShippingOptions(cartId, subtotal).then(
      (options) => {
        if (active) setQuote(options)
      },
      (cause: unknown) => {
        if (active) setError(commerceError(cause))
      }
    )
    return () => {
      active = false
    }
  }, [cartId, subtotal, cartItems, retry])

  const option =
    quote?.find(({ id }) => id === selection) ??
    (!selection ? quote?.[0] : undefined)
  const express = isDemoCart
    ? quote?.find(({ id }) => id === "demo-express")
    : undefined
  const days = isDemoCart
    ? demoDeliveryDays(start, option?.id === express?.id)
    : []
  const selectedDay =
    days.find(
      (entry) => day && dayDate.format(entry) === dayDate.format(day)
    ) ?? days[0]
  const amount = option
    ? option.id === saved && !isDemoCart
      ? shipping
      : option.amount
    : undefined
  const chosen = option && (!isDemoCart || !!time)

  return (
    <div className="ds-co-grid">
      <div className="ds-co-column">
        <section className="ds-co-card ds-co-address">
          <div className="ds-co-row">
            <h2>
              <Icon name="truck" /> ارسال به آدرس انتخاب شده
            </h2>
            <button type="button" disabled={busy} onClick={edit}>
              تغییر آدرس <Icon name="left" size={14} />
            </button>
          </div>
          <p>
            {[
              address.province,
              address.city === address.province ? undefined : address.city,
              address.address_1,
              address.address_2,
            ]
              .filter(Boolean)
              .join("، ")}
          </p>
        </section>

        {express && (
          <section className="ds-co-card ds-co-express">
            <p>
              <b>ارسال سریع</b> این کالاها را فردا تحویل بگیرید!
            </p>
            <div className="ds-co-row">
              <div className="ds-co-small-items">
                {cart.slice(0, 4).map(({ id, product }) => (
                  <Media key={id} src={product.images[0]} alt={product.title} />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelection(express.id)
                  setDay(undefined)
                  setTime("")
                }}
                disabled={busy}
              >
                ارسال فردا <Icon name="left" size={14} />
              </button>
            </div>
          </section>
        )}

        <section className="ds-co-card ds-co-parcel">
          <h2>
            <Icon name="truck" size={34} /> {option?.name ?? "روش ارسال"}{" "}
            <span className="ds-co-count">{toPersian(cart.length)} کالا</span>
          </h2>
          <ParcelItems editable />
          {error ? (
            <div className="ds-co-alert" role="alert">
              {error}{" "}
              <button type="button" onClick={() => setRetry(retry + 1)}>
                تلاش دوباره
              </button>
            </div>
          ) : !quote ? (
            <p role="status">در حال دریافت روش‌های ارسال…</p>
          ) : !quote.length ? (
            <p className="ds-co-alert" role="alert">
              برای این نشانی روش ارسال در دسترس نیست.
            </p>
          ) : (
            <form
              id="ds-co-shipping"
              onSubmit={(event) => {
                event.preventDefault()
                if (chosen) void submit(() => next(option, selectedDay, time))
              }}
            >
              {isDemoCart && option?.id === express?.id ? (
                <button
                  type="button"
                  className="ds-co-standard"
                  disabled={busy}
                  onClick={() => {
                    setSelection("demo-standard")
                    setDay(undefined)
                    setTime("")
                  }}
                >
                  بازگشت به ارسال عادی <Icon name="left" size={14} />
                </button>
              ) : (
                !isDemoCart && (
                  <fieldset className="ds-co-options">
                    <legend>
                      <Icon name="truck" size={16} /> انتخاب روش ارسال
                    </legend>
                    {quote.map(({ id, name, amount }) => (
                      <label className="ds-co-option" key={id}>
                        <input
                          type="radio"
                          name="shipping"
                          checked={option?.id === id}
                          disabled={busy}
                          onChange={() => {
                            setSelection(id)
                            setDay(undefined)
                            setTime("")
                          }}
                        />
                        {name} <span>{showShipping(amount)}</span>
                      </label>
                    ))}
                  </fieldset>
                )
              )}
              {isDemoCart && option && (
                <fieldset className="ds-co-options">
                  <legend>
                    <Icon name="clock" size={17} /> روز و ساعت تحویل مرسوله ۱
                  </legend>
                  <div
                    className="ds-co-days"
                    role="group"
                    aria-label="روز تحویل"
                  >
                    {days.map((day, index) => (
                      <button
                        key={index}
                        type="button"
                        aria-pressed={day === selectedDay}
                        onClick={() => {
                          setDay(day)
                          setTime("")
                        }}
                        disabled={busy}
                      >
                        <b>{dayTime.format(day)}</b>
                        <span>{dayDate.format(day)}</span>
                        <small>{showShipping(amount)}</small>
                      </button>
                    ))}
                  </div>
                  {timeSlots.map((slot) => (
                    <label key={slot} className="ds-co-option">
                      <input
                        type="radio"
                        name="time"
                        checked={time === slot}
                        onChange={() => setTime(slot)}
                        disabled={busy}
                        required
                      />
                      ساعت {slot} <span>{showShipping(amount)}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </form>
          )}
          {failure && (
            <p className="ds-co-alert" role="alert">
              {failure}
            </p>
          )}
        </section>
      </div>

      <aside
        className="ds-co-card ds-co-summary"
        aria-label="خلاصه هزینه‌های سفارش"
      >
        <dl>
          <div>
            <dt>قیمت کالاها ({toPersian(cart.length)})</dt>
            <dd>{beforeDiscount}</dd>
          </div>
          <div className="ds-co-shipping-price">
            <dt>
              <Icon name="truck" size={17} /> {option?.name ?? "هزینه ارسال"}
            </dt>
            <dd>{showShipping(chosen ? amount : undefined)}</dd>
          </div>
          <div className="ds-co-savings">
            <dt>سود شما از خرید</dt>
            <dd>{savings}</dd>
          </div>
          <div className="ds-co-total">
            <dt>مبلغ قابل پرداخت</dt>
            <dd>
              <strong>
                {price(total - shipping + (chosen ? (amount ?? 0) : 0))}
              </strong>
            </dd>
          </div>
        </dl>
        <button
          className="ds-co-button"
          form="ds-co-shipping"
          disabled={busy || !chosen}
        >
          {busy
            ? "در حال ثبت…"
            : isDemoCart && !time
              ? "انتخاب زمان ارسال"
              : "ادامه به پرداخت"}
        </button>
      </aside>
    </div>
  )
}

function ParcelItems({ editable = false }: { editable?: boolean }) {
  const { cart, busy, updateQuantity } = useCommerce()
  const [error, setError] = useState("")
  return (
    <>
      <ul className="ds-co-items">
        {cart.map(({ id, product, variant, quantity }) => {
          async function update(next: number) {
            setError("")
            try {
              await updateQuantity(id, next)
            } catch (cause) {
              setError(commerceError(cause))
            }
          }
          return (
            <li key={id}>
              <Media src={product.images[0]} alt={product.title} />
              {editable ? (
                <div
                  className="ds-co-quantity"
                  role="group"
                  aria-label={`تعداد ${product.title}`}
                >
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`افزایش تعداد ${product.title}`}
                    onClick={() => void update(quantity + 1)}
                  >
                    <Icon name="plus" size={15} />
                  </button>
                  <span aria-live="polite">{toPersian(quantity)}</span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${quantity === 1 ? "حذف" : "کاهش تعداد"} ${product.title}`}
                    onClick={() => void update(quantity - 1)}
                  >
                    <Icon name={quantity === 1 ? "trash" : "minus"} size={15} />
                  </button>
                </div>
              ) : (
                <span className="ds-co-count">{toPersian(quantity)} عدد</span>
              )}
              <small>
                {[variant.color, variant.size && toPersian(variant.size)]
                  .filter(Boolean)
                  .join(" - ")}
              </small>
            </li>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className="ds-co-alert">
          {error}
        </p>
      )}
    </>
  )
}

function PaymentStage({
  regionId,
  shippingName,
  delivery,
  summary,
  payable,
  beforeDiscount,
  savings,
  failure,
  submit,
  complete,
}: {
  regionId?: string
  shippingName?: string
  delivery?: string
  summary: ReactNode
  payable: ReactNode
  beforeDiscount: ReactNode
  savings: ReactNode
  failure: string
  submit: Action
  complete: (provider: string | null) => Promise<void>
}) {
  const {
    cart,
    checkoutCart,
    busy,
    discount,
    subtotal,
    total,
    currency,
    isDemoCart,
    applyCoupon,
    applyGiftCard,
  } = useCommerce()
  const [methods, setMethods] = useState<PaymentOption[]>()
  const [selection, setSelection] = useState("")
  const [error, setError] = useState("")
  const [retry, setRetry] = useState(0)
  const [installments, setInstallments] = useState<{
    cart: NonNullable<typeof checkoutCart>
    options: PaymentOption[]
  }>()
  const fullyCovered = !isDemoCart && total === 0
  const checksInstallments = !isDemoCart && !!regionId && total > 0

  useEffect(() => {
    if (isDemoCart || fullyCovered || !regionId) return
    let active = true
    setError("")
    checkoutPaymentOptions(regionId).then(
      (options) => {
        if (active) setMethods(options)
      },
      (cause: unknown) => {
        if (active) setError(commerceError(cause))
      }
    )
    return () => {
      active = false
    }
  }, [regionId, isDemoCart, fullyCovered, retry])

  useEffect(() => {
    if (!checksInstallments || !checkoutCart) return
    let active = true
    checkoutInstallmentOptions(checkoutCart.id).then(
      (options) => {
        if (active) setInstallments({ cart: checkoutCart, options })
      },
      () => {
        if (active) setInstallments({ cart: checkoutCart, options: [] })
      }
    )
    return () => {
      active = false
    }
  }, [checksInstallments, checkoutCart])

  // Hide old quotes immediately when the cart changes, before the next request.
  const eligible =
    checksInstallments && installments?.cart === checkoutCart
      ? installments?.options
      : undefined
  const options: PaymentOption[] = isDemoCart
    ? [{ id: "demo", name: "پرداخت آزمایشی" }]
    : [...(methods ?? []), ...(eligible ?? [])]
  const active =
    options.find(({ id }) => id === selection)?.id ??
    (isInstallmentProvider(selection) ? undefined : options[0]?.id)
  const saleDiscount = cartPriceBreakdown(cart, subtotal, 0).savings

  return (
    <div className="ds-co-grid">
      <div className="ds-co-column">
        <section
          className="ds-co-card ds-co-payment-methods"
          aria-labelledby="payment-method-title"
        >
          <h2 id="payment-method-title">انتخاب روش پرداخت</h2>
          <form
            id="ds-co-payment"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy && (active || fullyCovered))
                void submit(() => complete(fullyCovered ? null : active!))
            }}
          >
            <fieldset aria-labelledby="payment-method-title">
              {fullyCovered ? (
                <p>اعتبار و تخفیف، کل مبلغ سفارش را پوشش داده‌اند.</p>
              ) : (
                <>
                  {options.length ? (
                    options.map(({ id, name, description }) => (
                      <label className="ds-co-pay-option" key={id}>
                        <input
                          type="radio"
                          name="payment"
                          checked={id === active}
                          onChange={() => setSelection(id)}
                          disabled={busy}
                        />
                        <span>
                          <strong>
                            {id === ZARINPAL ? "پرداخت اینترنتی" : name}
                          </strong>
                          {isInstallmentProvider(id) ? (
                            description && <small>{description}</small>
                          ) : (
                            <small>
                              {id === ZARINPAL
                                ? "پرداخت آنلاین با تمامی کارت‌های بانکی"
                                : id === "demo"
                                  ? "بدون دریافت وجه، برای آزمایش فرایند خرید"
                                  : "پرداخت مبلغ سفارش هنگام تحویل"}
                            </small>
                          )}
                        </span>
                      </label>
                    ))
                  ) : checksInstallments && !eligible ? (
                    <p role="status">در حال دریافت روش‌های پرداخت…</p>
                  ) : error ? (
                    <p className="ds-co-alert" role="alert">
                      {error}{" "}
                      <button type="button" onClick={() => setRetry(retry + 1)}>
                        تلاش دوباره
                      </button>
                    </p>
                  ) : methods || !regionId ? (
                    <p role="alert">
                      روش پرداخت سازگار برای این منطقه فعال نیست.
                    </p>
                  ) : (
                    <p role="status">در حال دریافت روش‌های پرداخت…</p>
                  )}
                  {[
                    [
                      "پرداخت با اعتبار وایب",
                      "ویژه دارندگان کارت هدیه، اعتبار وایب و کارت رفاهی (بانک رفاه کارگران)",
                    ],
                    ["اعتبار بلوبانک", "پرداخت ۴ قسطه و بدون پیش‌پرداخت"],
                    ["کیف پول دیجی‌پی", "پرداخت از موجودی کیف پول"],
                  ].map(([label, detail]) => (
                    <label className="ds-co-pay-option" key={label}>
                      <input type="radio" name="payment" disabled />
                      <span>
                        <strong>{label}</strong>
                        <small>{detail}</small>
                      </span>
                    </label>
                  ))}
                  <p className="ds-co-alert">
                    <Icon name="info" size={16} /> اعتبار وایب، بلوبانک و کیف
                    پول دیجی‌پی در این فروشگاه فعال نیستند.
                  </p>
                </>
              )}
            </fieldset>
            {failure && (
              <p className="ds-co-alert" role="alert">
                {failure}
              </p>
            )}
          </form>
        </section>

        <CheckoutCode
          label="کد تخفیف"
          placeholder="اینجا بنویسید"
          apply={applyCoupon}
        />
        <CheckoutCode
          label="کارت هدیه"
          placeholder="افزودن کارت هدیه جدید"
          apply={applyGiftCard}
          disabled={isDemoCart}
        />

        <section className="ds-co-card ds-co-order">
          <h2>خلاصه سفارش</h2>
          <details>
            <summary>
              <span>
                <Icon name="truck" size={24} />{" "}
                <b>{delivery ?? shippingName ?? "روش ارسال انتخاب‌شده"}</b>{" "}
                <span className="ds-co-count">
                  {toPersian(cart.length)} کالا
                </span>
              </span>
              <span>
                {delivery ? shippingName : "مرسوله سفارش"}
                <span>
                  جزئیات مرسوله <Icon name="down" size={16} />
                </span>
              </span>
            </summary>
            <ParcelItems />
          </details>
        </section>
      </div>

      <aside
        className="ds-co-card ds-co-summary"
        aria-label="خلاصه هزینه‌های سفارش"
      >
        <dl>
          <div>
            <dt>قیمت کالاها ({toPersian(cart.length)})</dt>
            <dd>{beforeDiscount}</dd>
          </div>
          <div>
            <dt>مجموع هزینه ارسال</dt>
            <dd>{summary}</dd>
          </div>
          <div>
            <dt>تخفیف کالاها</dt>
            <dd>{formatPrice(saleDiscount, currency)}</dd>
          </div>
          {discount > 0 && (
            <div>
              <dt>تخفیف سفارش</dt>
              <dd>{formatPrice(discount, currency)}</dd>
            </div>
          )}
          <div className="ds-co-savings">
            <dt>سود شما از خرید</dt>
            <dd>{savings}</dd>
          </div>
          <div className="ds-co-total">
            <dt>مبلغ قابل پرداخت</dt>
            <dd>
              <strong>{payable}</strong>
            </dd>
          </div>
        </dl>
        <button
          className="ds-co-button"
          form="ds-co-payment"
          disabled={busy || (!active && !fullyCovered)}
        >
          {busy
            ? "در حال پردازش…"
            : fullyCovered
              ? "ثبت نهایی سفارش"
              : isDemoCart
                ? "تکمیل خرید آزمایشی"
                : "پرداخت نهایی"}
        </button>
      </aside>
    </div>
  )
}

function CheckoutCode({
  label,
  placeholder,
  apply,
  disabled = false,
}: {
  label: string
  placeholder: string
  apply: (code: string) => Promise<void>
  disabled?: boolean
}) {
  const { busy } = useCommerce()
  const [status, setStatus] = useState<{ text: string; error?: boolean }>()
  return (
    <form
      className="ds-co-card ds-co-code"
      onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const code = latinDigits(
          String(new FormData(form).get("code") ?? "")
        ).trim()
        if (busy || disabled || !code) return
        setStatus(undefined)
        try {
          await apply(code)
          form.reset()
          setStatus({ text: `${label} اعمال شد.` })
        } catch (cause) {
          setStatus({ text: commerceError(cause), error: true })
        }
      }}
    >
      <label>
        {label}
        <span>
          <input
            name="code"
            dir="auto"
            placeholder={placeholder}
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled || busy}
            required
          />
          <button
            type="submit"
            disabled={disabled || busy}
            aria-label={`اعمال ${label}`}
          >
            <Icon name="plus" size={22} />
          </button>
        </span>
      </label>
      {disabled && <small>در خرید آزمایشی قابل استفاده نیست.</small>}
      {status && (
        <p
          role={status.error ? "alert" : "status"}
          className={status.error ? "ds-co-alert" : "ds-co-savings"}
        >
          {status.text}
        </p>
      )}
    </form>
  )
}
