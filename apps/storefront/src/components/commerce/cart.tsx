"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useCommerce, useStorefrontTemplate } from "@/lib/commerce"
import { cartPriceBreakdown, formatPrice, toPersian } from "@/lib/format"
import { colorHex } from "../catalog/catalog"
import { EditorialLinks, Icon, Media } from "../layout/ui"

export function CommerceNotice() {
  const { notice } = useCommerce()
  return (
    <div className="commerce-notice" aria-live="polite">
      {notice && <span>{notice}</span>}
    </div>
  )
}

export function CartDrawer() {
  const copy = useStorefrontTemplate("cart")
  const { isCartOpen, closeCart } = useCommerce()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (isCartOpen && !dialog.current?.open) dialog.current?.showModal()
    if (!isCartOpen && dialog.current?.open) dialog.current.close()
  }, [isCartOpen])
  return (
    <dialog
      ref={dialog}
      className="commerce-drawer"
      aria-labelledby="cart-drawer-title"
      onClose={closeCart}
      onClick={(event) => {
        if (event.target === dialog.current) closeCart()
      }}
    >
      <div className="commerce-drawer-body">
        <div className="commerce-row">
          <h2 id="cart-drawer-title">{copy.heading}</h2>
          <button onClick={closeCart}>بستن</button>
        </div>
        <CartContents />
      </div>
    </dialog>
  )
}

export function CartPageContents() {
  const copy = useStorefrontTemplate("cart")
  const {
    cart,
    cartReady,
    busy,
    subtotal,
    currency,
    discount,
    shipping,
    total,
    isDemoCart,
    wishlist,
    catalog,
    colorMap,
    updateQuantity,
    toggleWishlist,
    applyCoupon,
  } = useCommerce()
  const [code, setCode] = useState("")

  if (!cartReady || !cart.length) {
    return (
      <section className="ds-cart-panel ds-cart-empty" aria-busy={!cartReady}>
        <h1>{copy.heading}</h1>
        {cartReady ? (
          <div className="ds-cart-empty-content">
            {copy.empty_image && <img src={copy.empty_image} width={140} height={140} alt="" />}
            <h2>{copy.empty_title}</h2>
            {copy.description && <p>{copy.description}</p>}
            {copy.empty_description && <p>{copy.empty_description}</p>}
            <Link href="/products" className="ds-cart-start">
              شروع خرید <Icon name="arrow" size={20} />
            </Link>
            <EditorialLinks links={copy.help_links} />
          </div>
        ) : (
          <p className="ds-cart-empty-content" role="status">
            در حال بارگذاری سبد…
          </p>
        )}
      </section>
    )
  }

  const count = toPersian(cart.length)
  const { beforeDiscount, savings } = cartPriceBreakdown(
    cart,
    subtotal,
    discount
  )
  const threshold = isDemoCart
    ? 2_500_000
    : Number(process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD)
  const favorites = new Set(wishlist.map(({ id }) => id))
  const catalogIds = new Set(catalog.map(({ id }) => id))
  const toSave = new Map(
    cart
      .filter(
        ({ product }) =>
          catalogIds.has(product.id) && !favorites.has(product.id)
      )
      .map(({ product }) => [product.id, product] as const)
  )

  function price(amount: number) {
    const [value, unit] = formatPrice(amount, currency).split(" ")
    return (
      <span className="ds-cart-price">
        <bdi>{value}</bdi> <small>{unit}</small>
      </span>
    )
  }

  return (
    <div className="ds-cart-grid">
      <section
        className="ds-cart-panel ds-cart-items"
        aria-labelledby="cart-title"
      >
        <div className="ds-cart-heading">
          <h1 id="cart-title">{copy.heading}</h1>
          <span className="ds-cart-count">{count} کالا</span>
          <details className="ds-cart-menu">
            <summary aria-label="گزینه‌های سبد خرید">
              <Icon name="dots" size={18} />
            </summary>
            <div className="ds-cart-menu-content">
              <button
                type="button"
                disabled={busy || !toSave.size}
                onClick={async (event) => {
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open")
                  for (const product of toSave.values())
                    await toggleWishlist(product)
                }}
              >
                <Icon name="heart" size={16} /> افزودن همه به علاقه‌مندی‌ها
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async (event) => {
                  if (!window.confirm("همه کالاها از سبد خرید حذف شوند؟"))
                    return
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open")
                  try {
                    for (const { id } of cart) await updateQuantity(id, 0)
                  } catch {
                    // The provider displays the error.
                  }
                }}
              >
                <Icon name="trash" size={16} /> حذف همه کالاها
              </button>
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  void applyCoupon(code).catch(() => {})
                }}
              >
                <label htmlFor="cart-coupon">کد تخفیف</label>
                <div>
                  <input
                    id="cart-coupon"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    dir="ltr"
                    placeholder={isDemoCart ? "AINURA10" : undefined}
                    required
                  />
                  <button disabled={busy}>اعمال کد</button>
                </div>
              </form>
            </div>
          </details>
        </div>

        {copy.description && <p>{copy.description}</p>}
        <EditorialLinks links={copy.help_links} />
        {isDemoCart && (
          <p className="ds-cart-demo">سبد آزمایشی؛ خرید واقعی ثبت نمی‌شود.</p>
        )}

        {cart.map(({ id, product, variant, quantity }) => {
          const href = product.handle
            ? `/products/${encodeURIComponent(product.handle)}`
            : "/products"
          const saved = favorites.has(product.id)
          const reduced = variant.originalPrice > variant.price
          const changeQuantity = (next: number) =>
            void updateQuantity(id, next).catch(() => {})

          return (
            <article key={id} className="ds-cart-item">
              <div className="ds-cart-item-info">
                <div className="ds-cart-photo">
                  <Link href={href} aria-label={`مشاهده ${product.title}`}>
                    <Media src={product.images[0]} alt="" />
                  </Link>
                  {catalogIds.has(product.id) && (
                    <button
                      className="ds-cart-favorite store-wishlist"
                      type="button"
                      aria-label={`علاقه‌مندی: ${product.title}`}
                      aria-pressed={saved}
                      disabled={busy}
                      onClick={() => void toggleWishlist(product)}
                    >
                      <Icon name="heart" size={15} />
                    </button>
                  )}
                </div>
                <div className="ds-cart-item-detail">
                  <h2>
                    <Link href={href}>{product.title}</Link>
                  </h2>
                  {(variant.color || variant.size) && (
                    <p className="ds-cart-variant">
                      {variant.color && (
                        <span>
                          <i
                            style={{
                              backgroundColor: colorHex(
                                variant.color,
                                colorMap
                              ),
                            }}
                          />
                          {variant.color}
                        </span>
                      )}
                      {variant.size && (
                        <span>
                          <Icon name="ruler" size={14} />{" "}
                          {toPersian(variant.size)}
                        </span>
                      )}
                    </p>
                  )}
                  <p>
                    <Icon name="shop" size={15} />{" "}
                    {product.brand?.name || "دیجی‌استایل"}
                  </p>
                  <p>
                    <Icon name="truck" size={15} />
                    {isDemoCart
                      ? "تحویل عادی"
                      : "انتخاب روش ارسال در مرحله بعد"}
                  </p>
                  {isDemoCart && (
                    <p>
                      <Icon name="clock" size={15} /> تحویل سریع
                    </p>
                  )}
                </div>
              </div>

              <div className="ds-cart-item-bottom">
                <div
                  className="ds-cart-quantity"
                  role="group"
                  aria-label={`تعداد ${product.title}`}
                >
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`افزایش تعداد ${product.title}`}
                    onClick={() => changeQuantity(quantity + 1)}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                  <span aria-live="polite">{toPersian(quantity)}</span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={
                      quantity === 1
                        ? `حذف ${product.title}`
                        : `کاهش تعداد ${product.title}`
                    }
                    onClick={() => changeQuantity(quantity - 1)}
                  >
                    <Icon name={quantity === 1 ? "trash" : "minus"} size={15} />
                  </button>
                </div>
                <div className="ds-cart-item-prices">
                  {reduced && (
                    <del>{price(variant.originalPrice * quantity)}</del>
                  )}
                  <strong>{price(variant.price * quantity)}</strong>
                  {reduced && (
                    <span className="ds-cart-discount">
                      {toPersian(
                        Math.round(
                          (1 - variant.price / variant.originalPrice) * 100
                        )
                      )}
                      ٪
                    </span>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </section>

      <aside className="ds-cart-panel ds-cart-summary" aria-label="خلاصه سفارش">
        <dl>
          <div>
            <dt>قیمت کالاها ({count})</dt>
            <dd>{price(beforeDiscount)}</dd>
          </div>
          <div className="ds-cart-savings">
            <dt>سود شما از خرید</dt>
            <dd>{price(savings)}</dd>
          </div>
          {shipping > 0 && (
            <div>
              <dt>هزینه ارسال</dt>
              <dd>{price(shipping)}</dd>
            </div>
          )}
          <div className="ds-cart-total">
            <dt>مبلغ قابل پرداخت</dt>
            <dd>{price(total)}</dd>
          </div>
        </dl>
        <Link className="ds-cart-submit" href="/checkout/shipping">
          ثبت سفارش
        </Link>
        {threshold > subtotal && (
          <label className="ds-cart-progress">
            {formatPrice(threshold - subtotal, currency)} تا ارسال رایگان
            <progress value={subtotal} max={threshold} />
          </label>
        )}
      </aside>
    </div>
  )
}

function CartContents() {
  const {
    cart,
    busy,
    ready,
    subtotal,
    currency,
    discount,
    shipping,
    total,
    notice,
    isDemoCart,
    closeCart,
    updateQuantity,
  } = useCommerce()
  if (!ready) return <p>در حال بارگذاری سبد…</p>
  if (!cart.length)
    return (
      <div className="commerce-panel">
        <p>سبد خرید شما خالی است.</p>
        <Link href="/products" onClick={closeCart}>
          مشاهده محصولات
        </Link>
      </div>
    )
  const format = (amount: number) => formatPrice(amount, currency)
  const threshold = isDemoCart
    ? 2_500_000
    : Number(process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD)
  return (
    <div className="commerce-stack">
      <div className="commerce-stack">
        {isDemoCart && (
          <p className="commerce-tag">سبد آزمایشی؛ خرید واقعی ثبت نمی‌شود.</p>
        )}
        {cart.map(({ id, product, variant, quantity }) => (
          <article key={id} className="commerce-line">
            {product.images[0] && (
              <img src={product.images[0]} width="76" height="86" alt="" />
            )}
            <div>
              <Link
                href={
                  product.handle ? `/products/${product.handle}` : "/products"
                }
                onClick={closeCart}
              >
                {product.title}
              </Link>
              <p>
                {[variant.color, toPersian(variant.size)]
                  .filter(Boolean)
                  .join(" / ")}
              </p>
              <strong>{format(variant.price * quantity)}</strong>
              <div className="commerce-quantity" aria-label="تعداد">
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`افزایش تعداد ${product.title}`}
                  onClick={() =>
                    void updateQuantity(id, quantity + 1).catch(() => {})
                  }
                >
                  +
                </button>
                <span>{toPersian(quantity)}</span>
                <button
                  type="button"
                  disabled={busy || quantity === 1}
                  aria-label={`کاهش تعداد ${product.title}`}
                  onClick={() =>
                    void updateQuantity(id, quantity - 1).catch(() => {})
                  }
                >
                  −
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateQuantity(id, 0).catch(() => {})}
                >
                  حذف
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <aside className="commerce-panel commerce-stack">
        {threshold > 0 && (
          <label className="commerce-stack">
            {subtotal >= threshold
              ? "به حد ارسال رایگان رسیدید."
              : `${format(threshold - subtotal)} تا ارسال رایگان`}
            <progress value={Math.min(subtotal, threshold)} max={threshold} />
          </label>
        )}
        <div className="commerce-row">
          <span>جمع کالاها</span>
          <span>{format(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="commerce-row">
            <span>تخفیف</span>
            <span>{format(discount)}</span>
          </div>
        )}
        {shipping > 0 && (
          <div className="commerce-row">
            <span>ارسال</span>
            <span>{format(shipping)}</span>
          </div>
        )}
        <div className="commerce-row commerce-total">
          <strong>قابل پرداخت</strong>
          <strong>{format(total)}</strong>
        </div>
        {notice && <p role="status">{notice}</p>}
        <Link className="commerce-primary" href="/cart" onClick={closeCart}>
          مشاهده سبد خرید
        </Link>
      </aside>
    </div>
  )
}
