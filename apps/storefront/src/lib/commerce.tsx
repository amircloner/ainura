"use client"

import type { HttpTypes, StoreTypes } from "@medusajs/types"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  connected,
  getRegion,
  sdk,
  tokenKey,
  type CatalogProduct,
  type CatalogVariant,
} from "./medusa"
import {
  ZARINPAL,
  gatewayUrl,
  installmentGatewayUrl,
  installmentPaymentOptions,
  installmentReceiptKey,
  isInstallmentProvider,
  paymentMethods,
  paymentMethodName,
  placedMessage,
  unsettledZarinpalSession,
  type InstallmentOption,
  type InstallmentStatus,
} from "./payment"
import { isValidEmail } from "./profile"
import { demoShippingOptions } from "./checkout"
import { STOREFRONT_TEMPLATE_BOOTSTRAP } from "./storefront-bootstrap"

type CartLine = {
  id: string
  product: CatalogProduct
  variant: CatalogVariant
  quantity: number
}
type Address = HttpTypes.StoreCreateCustomerAddress
type RemoteWishlist = Record<string, string>
const cartKey = "ainura-cart"
const demoCartKey = "ainura-demo-cart"
const wishlistKey = "ainura-wishlist"

function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback
  } catch {
    return fallback
  }
}

export const commerceError = (error: unknown) =>
  error instanceof Error ? error.message : "عملیات انجام نشد. دوباره تلاش کنید."

// Phone-only accounts have a Medusa identity address, not a delivery address.
export const contactEmail = (email?: string | null) =>
  email?.endsWith("@phone.invalid") ? undefined : email || undefined

export function customerContactEmail(
  customer?: HttpTypes.StoreCustomer | null
) {
  const email = customer?.metadata?.contact_email
  if (typeof email === "string" && isValidEmail(email)) return email.trim()
  return contactEmail(customer?.email)
}

export async function checkoutShippingOptions(
  cartId: string | undefined,
  subtotal: number
) {
  if (!cartId) return demoShippingOptions(subtotal)

  const { shipping_options } = await sdk.store.fulfillment.listCartOptions({
    cart_id: cartId,
  })
  return shipping_options.map(({ id, name, amount }) => ({ id, name, amount }))
}

export async function checkoutPaymentOptions(regionId: string) {
  const { payment_providers } = await sdk.store.payment.listPaymentProviders({
    region_id: regionId,
  })
  return paymentMethods(payment_providers.map(({ id }) => id))
}

export async function checkoutInstallmentOptions(cartId: string) {
  const { options } = await sdk.client.fetch<{ options: InstallmentOption[] }>(
    `/store/carts/${encodeURIComponent(cartId)}/installment-options`,
    { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) }
  )
  return installmentPaymentOptions(options)
}

export async function checkoutInstallmentStatus(
  receiptId: string,
  token: string
) {
  const result = await sdk.client.fetch<InstallmentStatus>(
    "/store/installments/status",
    {
      method: "POST",
      body: { receipt_id: receiptId, receipt_token: token },
      headers: { authorization: null },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    }
  )
  if (!["pending", "placed", "failed", "review"].includes(result?.status))
    throw new Error("وضعیت پرداخت در دسترس نیست.")
  return result
}

function useCommerceState(
  catalog: CatalogProduct[],
  colorMap: Record<string, string> = {}
) {
  const [ready, setReady] = useState(false)
  const [accountReady, setAccountReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const [isCartOpen, setCartOpen] = useState(false)
  const [notice, setNotice] = useState("")
  const [customer, setCustomer] = useState<HttpTypes.StoreCustomer | null>(null)
  const [localCart, setLocalCart] = useState<CartLine[]>([])
  const [liveCart, setLiveCart] = useState<HttpTypes.StoreCart | null>(null)
  const [cartReady, setCartReady] = useState(false)
  const [localWishlist, setLocalWishlist] = useState<string[]>([])
  const [remoteWishlist, setRemoteWishlist] = useState<RemoteWishlist>({})
  const [demoPromo, setDemoPromo] = useState(false)

  async function refreshWishlist() {
    const items: RemoteWishlist = {}
    for (let offset = 0; ; offset += 50) {
      const page = await sdk.store.wishlist.list({ limit: 50, offset })
      for (const item of page.wishlist_items) items[item.product_id] = item.id
      if (
        !page.wishlist_items.length ||
        Object.keys(items).length >= page.count
      )
        break
    }
    setRemoteWishlist(items)
  }

  useEffect(() => {
    let active = true
    setLocalCart(readLocal(demoCartKey, []))
    setLocalWishlist(readLocal(wishlistKey, []))
    setReady(true)
    if (!connected) {
      setAccountReady(true)
      setCartReady(true)
      return
    }
    const saved = readLocal<string | null>(cartKey, null)
    if (saved) {
      sdk.store.cart
        .retrieve(saved, { fields: "+shipping_methods.name" })
        .then(({ cart }) => {
          if (!active || readLocal(cartKey, null) !== saved) return
          if (!cart.completed_at && cart.items?.length)
            setLiveCart((current) => current ?? cart)
          else localStorage.removeItem(cartKey)
        })
        .catch((error: unknown) => {
          if (
            active &&
            (error as { status?: number }).status === 404 &&
            readLocal(cartKey, null) === saved
          )
            localStorage.removeItem(cartKey)
        })
        .finally(() => {
          if (active) setCartReady(true)
        })
    } else {
      setCartReady(true)
    }
    if (localStorage.getItem(tokenKey)) {
      sdk.store.customer
        .retrieve({ fields: "+addresses" })
        .then(({ customer }) => {
          if (!active) return
          setCustomer(customer)
          return refreshWishlist()
        })
        .catch(() => {})
        .finally(() => {
          if (active) setAccountReady(true)
        })
    } else {
      setAccountReady(true)
    }
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    localStorage.setItem(demoCartKey, JSON.stringify(localCart))
    localStorage.setItem(wishlistKey, JSON.stringify(localWishlist))
  }, [ready, localCart, localWishlist])

  async function run<T>(action: () => Promise<T>) {
    if (locked.current) throw new Error("لطفاً تا پایان عملیات صبر کنید.")
    locked.current = true
    setBusy(true)
    setNotice("")
    try {
      return await action()
    } catch (error) {
      setNotice(commerceError(error))
      throw error
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  function rememberCart(cart: HttpTypes.StoreCart | null) {
    setLiveCart(cart)
    if (cart) localStorage.setItem(cartKey, JSON.stringify(cart.id))
    else localStorage.removeItem(cartKey)
  }

  function clearInstallmentCart(cartId: string) {
    if (readLocal(cartKey, null) === cartId) localStorage.removeItem(cartKey)
    setLiveCart((current) => (current?.id === cartId ? null : current))
  }

  async function ensureCart() {
    if (liveCart) return liveCart
    const saved = readLocal<string | null>(cartKey, null)
    if (saved) {
      const existing = await sdk.store.cart
        .retrieve(saved)
        .catch((error: unknown) => {
          if ((error as { status?: number }).status !== 404) throw error
        })
      if (existing && !existing.cart.completed_at) return existing.cart
    }
    const region = await getRegion()
    const { cart } = await sdk.store.cart.create({
      region_id: region.id,
      email: customerContactEmail(customer),
    })
    rememberCart(cart)
    return cart
  }

  const cart: CartLine[] = liveCart?.items?.length
    ? liveCart.items.map((line) => {
        const product = catalog.find(({ id }) => id === line.product_id)
        const known = product?.variants.find(({ id }) => id === line.variant_id)
        const variant = {
          id: line.variant_id ?? "",
          color: known?.color ?? "",
          size: known?.size ?? line.variant_title ?? "",
          price: line.unit_price,
          originalPrice: line.compare_at_unit_price ?? line.unit_price,
          available: known?.available ?? true,
        }
        return {
          id: line.id,
          quantity: line.quantity,
          variant,
          product: product ?? {
            id: line.product_id ?? "",
            title: line.product_title ?? line.title,
            handle: line.product_handle ?? "",
            description: "",
            category: { handle: "all", name: "همه محصولات" },
            brand: null,
            images: line.thumbnail ? [line.thumbnail] : [],
            variants: [variant],
            metadata: {},
            created_at: "",
            currency: liveCart.currency_code,
          },
        }
      })
    : localCart
  const isDemoCart = !liveCart?.items?.length
  const guestIds = new Set(localWishlist)
  const wishlist = catalog.filter((product) =>
    customer && !product.demo
      ? Boolean(remoteWishlist[product.id])
      : guestIds.has(product.id)
  )
  const subtotal = !isDemoCart
    ? (liveCart?.item_subtotal ?? 0)
    : localCart.reduce(
        (total, line) => total + line.quantity * line.variant.price,
        0
      )
  const discount = !isDemoCart
    ? (liveCart?.discount_total ?? 0)
    : demoPromo
      ? Math.floor(subtotal * 0.1)
      : 0
  const shipping = !isDemoCart ? (liveCart?.shipping_total ?? 0) : 0
  const total = !isDemoCart
    ? (liveCart?.total ?? subtotal)
    : subtotal - discount
  const currency = !isDemoCart ? liveCart?.currency_code : "irt"

  async function addToCart(
    product: CatalogProduct,
    variantId: string,
    quantity = 1
  ) {
    await run(async () => {
      const variant = product.variants.find(({ id }) => id === variantId)
      if (
        !variant?.available ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1
      )
        throw new Error("این گزینه موجود نیست.")
      if (product.demo) {
        if (liveCart?.items?.length)
          throw new Error("ابتدا سبد خرید اصلی را خالی کنید.")
        setLocalCart((lines) =>
          lines.some(({ id }) => id === variantId)
            ? lines.map((line) =>
                line.id === variantId
                  ? { ...line, quantity: line.quantity + quantity }
                  : line
              )
            : [...lines, { id: variantId, product, variant, quantity }]
        )
      } else {
        if (localCart.length)
          throw new Error("ابتدا سبد خرید آزمایشی را خالی کنید.")
        const activeCart = await ensureCart()
        const { cart: updated } = await sdk.store.cart.createLineItem(
          activeCart.id,
          { variant_id: variantId, quantity }
        )
        rememberCart(updated)
      }
      setCartOpen(true)
    })
  }

  async function updateQuantity(id: string, quantity: number) {
    await run(async () => {
      if (!Number.isSafeInteger(quantity) || quantity < 0) return
      if (isDemoCart) {
        setLocalCart((lines) =>
          quantity
            ? lines.map((line) =>
                line.id === id ? { ...line, quantity } : line
              )
            : lines.filter((line) => line.id !== id)
        )
      } else if (liveCart) {
        const updated = quantity
          ? (await sdk.store.cart.updateLineItem(liveCart.id, id, { quantity }))
              .cart
          : (await sdk.store.cart.deleteLineItem(liveCart.id, id)).parent
        rememberCart(updated?.items?.length ? updated : null)
      }
    })
  }

  async function applyCoupon(code: string) {
    await run(async () => {
      const trimmed = code.trim()
      if (!trimmed) return
      if (isDemoCart) {
        if (trimmed.toUpperCase() !== "AINURA10")
          throw new Error("کد تخفیف معتبر نیست.")
        setDemoPromo(true)
      } else if (liveCart) {
        const { cart: updated } = await sdk.store.cart.update(liveCart.id, {
          promo_codes: [
            ...new Set([
              ...liveCart.promotions
                .filter(
                  (promotion) => !promotion.is_automatic && promotion.code
                )
                .map((promotion) => promotion.code!),
              trimmed,
            ]),
          ],
        })
        rememberCart(updated)
        if (
          !updated.promotions.some(
            (promotion) =>
              promotion.code?.toLowerCase() === trimmed.toLowerCase()
          )
        )
          throw new Error("کد تخفیف روی سبد اعمال نشد.")
      }
      setNotice("کد تخفیف اعمال شد.")
    })
  }

  async function toggleWishlist(product: CatalogProduct) {
    try {
      await run(async () => {
        if (!customer || product.demo) {
          setLocalWishlist((ids) =>
            ids.includes(product.id)
              ? ids.filter((id) => id !== product.id)
              : [...ids, product.id]
          )
          return
        }
        const id = remoteWishlist[product.id]
        if (id) {
          await sdk.store.wishlist.delete(id)
          setRemoteWishlist(
            ({ [product.id]: _removed, ...remaining }) => remaining
          )
        } else {
          const { wishlist_item } = await sdk.store.wishlist.create({
            product_id: product.id,
          })
          setRemoteWishlist((items) => ({
            ...items,
            [product.id]: wishlist_item.id,
          }))
        }
      })
    } catch {
      /* notice is rendered by the provider */
    }
  }

  async function completeOtpLogin(token: string) {
    await run(async () => {
      if (!connected)
        throw new Error("ورود و ثبت‌نام در حالت آزمایشی فعال نیست.")
      await sdk.client.setToken(token)
      const { customer } = await sdk.store.customer
        .retrieve({ fields: "+addresses" })
        .catch(async () => {
          await sdk.client.clearToken()
          throw new Error("ورود تکمیل نشد. دوباره کد دریافت کنید.")
        })
      setCustomer(customer)
      if (liveCart?.items?.length)
        rememberCart((await sdk.store.cart.transferCart(liveCart.id)).cart)
      await refreshWishlist()
      const guestProducts = catalog.filter(
        (product) => !product.demo && localWishlist.includes(product.id)
      )
      if (guestProducts.length) {
        const migrated = await Promise.allSettled(
          guestProducts.map((product) =>
            sdk.store.wishlist.create({ product_id: product.id })
          )
        )
        const items = migrated.flatMap((result) =>
          result.status === "fulfilled" ? [result.value.wishlist_item] : []
        )
        setRemoteWishlist((current) => ({
          ...current,
          ...Object.fromEntries(
            items.map((item) => [item.product_id, item.id])
          ),
        }))
        setLocalWishlist((ids) =>
          ids.filter((id) => !items.some((item) => item.product_id === id))
        )
      }
    })
  }

  async function logout() {
    await run(async () => {
      await sdk.auth.logout()
      setCustomer(null)
      setRemoteWishlist({})
      rememberCart(null)
    })
  }

  async function changeAddress(address: Address | string) {
    await run(async () => {
      if (typeof address === "string") {
        await sdk.store.customer.deleteAddress(address)
        setCustomer(
          (current) =>
            current && {
              ...current,
              addresses: current.addresses?.filter(({ id }) => id !== address),
            }
        )
      } else {
        const result = await sdk.store.customer.createAddress(address)
        setCustomer(result.customer)
      }
    })
  }

  async function editAddress(
    id: string,
    address: HttpTypes.StoreUpdateCustomerAddress
  ) {
    await run(async () => {
      const result = await sdk.store.customer.updateAddress(id, address)
      setCustomer(result.customer)
    })
  }

  async function setDefaultAddress(id: string) {
    await editAddress(id, { is_default_shipping: true })
  }

  async function updateCustomer(input: HttpTypes.StoreUpdateCustomer) {
    await run(async () => {
      const result = await sdk.store.customer.update(input)
      setCustomer(result.customer)
    })
  }

  async function prepareCheckout(email: string, address: Address) {
    return run(async () => {
      if (isDemoCart) return
      if (!liveCart) throw new Error("سبد خرید خالی است.")
      const { cart: updated } = await sdk.store.cart.update(liveCart.id, {
        email,
        shipping_address: address,
        billing_address: address,
      })
      rememberCart(updated)
    })
  }

  async function chooseShipping(id: string) {
    return run(async () => {
      if (isDemoCart) return
      if (!liveCart) throw new Error("سبد خرید خالی است.")
      const { cart: updated } = await sdk.store.cart.addShippingMethod(
        liveCart.id,
        { option_id: id },
        { fields: "+shipping_methods.name" }
      )
      rememberCart(updated)
    })
  }

  async function applyGiftCard(code: string) {
    await run(async () => {
      if (!liveCart?.items?.length)
        throw new Error("کارت هدیه در خرید آزمایشی قابل استفاده نیست.")
      const { cart: updated } = await sdk.client
        .fetch<HttpTypes.StoreCartResponse>(
          `/store/carts/${liveCart.id}/gift-cards`,
          {
            method: "POST",
            body: { code },
            query: { fields: "+shipping_methods.name" },
          }
        )
        .catch((error: unknown) => {
          if ((error as { status?: number })?.status === 404)
            throw new Error("کارت هدیه پیدا نشد یا این سرویس در دسترس نیست.")
          throw error
        })
      rememberCart(updated)
      setNotice("کارت هدیه اعمال شد.")
    })
  }

  const finishOrder = (order: HttpTypes.StoreOrder) => {
    rememberCart(null)
    return String(order.display_id ?? order.id)
  }

  // A lost completion response can hide a placed order.
  const placedAfterFailure = async (cartId: string) => {
    if (!(await sdk.store.cart.retrieve(cartId)).cart.completed_at) return false
    rememberCart(null)
    return true
  }

  async function startZarinpalPayment() {
    return run(async () => {
      if (!liveCart) throw new Error("سبد خرید خالی است.")
      const current = (await sdk.store.cart.retrieve(liveCart.id)).cart
      if (unsettledZarinpalSession(current)) {
        const result = await sdk.store.cart
          .complete(current.id)
          .catch(() => undefined)
        if (result?.type === "order") return finishOrder(result.order)
        if (!result && (await placedAfterFailure(current.id)))
          throw new Error(placedMessage)
      }
      const { payment_collection } = await sdk.store.payment
        .initiatePaymentSession(
          current,
          { provider_id: ZARINPAL },
          {
            fields:
              "id,payment_sessions.id,payment_sessions.provider_id,payment_sessions.status,payment_sessions.data",
          }
        )
        .catch((cause: unknown) => {
          throw new Error(
            "ارتباط با درگاه پرداخت برقرار نشد. دوباره تلاش کنید.",
            { cause }
          )
        })
      const url = gatewayUrl(payment_collection)
      if (!url)
        throw new Error("ارتباط با درگاه پرداخت برقرار نشد. دوباره تلاش کنید.")
      window.location.assign(url)
      return ""
    })
  }

  async function startInstallmentPayment(provider: string) {
    return run(async () => {
      if (
        !liveCart ||
        isDemoCart ||
        !(total > 0) ||
        !isInstallmentProvider(provider)
      )
        throw new Error("پرداخت اقساطی برای این سبد در دسترس نیست.")

      const { id, updated_at } = liveCart
      const key = `ainura-installment-start:${id}:${provider}:${updated_at}:${total}`
      try {
        // Keep the key after a lost response so retry does not start a second payment.
        const idempotencyKey = sessionStorage.getItem(key) ?? crypto.randomUUID()
        sessionStorage.setItem(key, idempotencyKey)
        const { payment_url, receipt_id, receipt_token } = await sdk.client.fetch<{
          payment_url: string
          receipt_id: string
          receipt_token: string
        }>(`/store/carts/${encodeURIComponent(id)}/installment-payment`, {
          method: "POST",
          body: { provider_id: provider, idempotency_key: idempotencyKey },
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(60000),
        })
        const url = installmentGatewayUrl(payment_url)
        if (
          !url ||
          typeof receipt_id !== "string" ||
          !receipt_id ||
          typeof receipt_token !== "string" ||
          !receipt_token
        ) throw new Error("Invalid installment payment response")

        sessionStorage.setItem(
          installmentReceiptKey(receipt_id),
          JSON.stringify({ cartId: id, token: receipt_token })
        )
        window.location.assign(url)
        sessionStorage.removeItem(key)
      } catch (cause) {
        if ((cause as { status?: number } | null)?.status === 410) sessionStorage.removeItem(key)
        throw new Error("ارتباط با درگاه اقساطی برقرار نشد. دوباره تلاش کنید.", {
          cause,
        })
      }
    })
  }

  async function completeCheckout(provider: string | null) {
    return run(async () => {
      if (provider && isInstallmentProvider(provider))
        throw new Error("پرداخت اقساطی باید از درگاه انجام شود.")
      if (!cart.length) throw new Error("سبد خرید خالی است.")
      if (isDemoCart) {
        setLocalCart([])
        setDemoPromo(false)
        return `DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      }
      if (!liveCart) throw new Error("سبد خرید خالی است.")
      const current = (await sdk.store.cart.retrieve(liveCart.id)).cart
      if (provider === null) {
        if (current.total !== 0)
          throw new Error(
            "مبلغ سفارش تغییر کرده است. روش پرداخت را دوباره انتخاب کنید."
          )
      } else if (!paymentMethodName(provider)) {
        throw new Error("روش پرداخت پشتیبانی نمی‌شود.")
      } else if (provider !== ZARINPAL) {
        await sdk.store.payment.initiatePaymentSession(current, {
          provider_id: provider,
        })
      }
      try {
        const result = await sdk.store.cart.complete(current.id)
        if (result.type === "order") return finishOrder(result.order)
        if (provider !== ZARINPAL) throw new Error(result.error.message)
      } catch (cause) {
        if (provider !== ZARINPAL) throw cause
        if (await placedAfterFailure(current.id))
          throw new Error(placedMessage, { cause })
      }
      throw new Error(
        "پرداخت تأیید نشد. دوباره تلاش کنید یا روش دیگری انتخاب کنید."
      )
    })
  }

  return {
    busy,
    ready,
    accountReady,
    cartReady,
    notice,
    catalog,
    cart,
    checkoutCart: liveCart,
    wishlist,
    customer,
    isCartOpen,
    isDemoCart,
    subtotal,
    discount,
    shipping,
    total,
    currency,
    colorMap,
    openCart: () => setCartOpen(true),
    closeCart: () => setCartOpen(false),
    addToCart,
    updateQuantity,
    toggleWishlist,
    applyCoupon,
    applyGiftCard,
    completeOtpLogin,
    logout,
    changeAddress,
    editAddress,
    setDefaultAddress,
    updateCustomer,
    prepareCheckout,
    chooseShipping,
    completeCheckout,
    startZarinpalPayment,
    startInstallmentPayment,
    clearInstallmentCart,
  }
}

const CommerceContext = createContext<
  | (ReturnType<typeof useCommerceState> & {
      storefrontContent: HttpTypes.StoreStorefrontContentResponse
      contentTime: number
    })
  | null
>(null)

export function CommerceProvider({
  catalog,
  colorMap = {},
  storefrontContent,
  contentTime,
  children,
}: {
  catalog: CatalogProduct[]
  colorMap?: Record<string, string>
  storefrontContent: HttpTypes.StoreStorefrontContentResponse
  contentTime: number
  children: ReactNode
}) {
  const commerce = useCommerceState(catalog, colorMap)
  return (
    <CommerceContext.Provider value={{ ...commerce, storefrontContent, contentTime }}>
      {children}
    </CommerceContext.Provider>
  )
}

export function useCommerce() {
  const value = useContext(CommerceContext)
  if (!value) throw new Error("Missing CommerceProvider")
  return value
}

export function useStorefrontTemplate(key: StoreTypes.StorefrontTemplateKey) {
  const { storefrontContent } = useCommerce()
  return { ...STOREFRONT_TEMPLATE_BOOTSTRAP[key], ...storefrontContent.templates[key] }
}
