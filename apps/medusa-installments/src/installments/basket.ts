import { createHash } from "node:crypto"
import type { BigNumberInput, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MathBN, MedusaError } from "@medusajs/framework/utils"
import type { Gateway } from "./gateways"

export type BasketLine = {
  lineId: string
  variantId: string
  id: number
  productCode: string
  brand: string
  category: string
  name: string
  count: number
  amount: number
  commissionType: number
  productType: number
}

export type Basket = {
  id: number
  lines: BasketLine[]
  shipping: number
  tax: number
  discount: number
  gross: number
  amount: number
}

export type Cart = {
  id: string
  region_id: string
  customer_id: string | null
  customer?: { has_account: boolean }
  sales_channel_id: string | null
  completed_at: string | null
  currency_code: string
  raw_total: BigNumberInput
  raw_discount_total: BigNumberInput
  raw_credit_line_total: BigNumberInput
  shipping_address?: { id: string; phone?: string | null; country_code?: string; address_1?: string; city?: string; postal_code?: string }
  shipping_methods?: { id: string; shipping_option_id: string }[]
  raw_original_shipping_subtotal: BigNumberInput
  raw_original_shipping_total: BigNumberInput
  items: {
    id: string
    title: string
    product_title?: string
    variant_id: string
    variant_sku?: string
    quantity: number
    raw_unit_price: BigNumberInput
    raw_original_total: BigNumberInput
    product?: {
      id: string
      type?: { value: string }
      brand?: { name: string }
      metadata?: Record<string, unknown> | null
    }
  }[]
  payment_collection?: {
    id: string
    raw_amount: BigNumberInput
    currency_code: string
    payment_sessions?: { id: string; provider_id: string; raw_amount: BigNumberInput; currency_code: string; status: string }[]
  } | null
}

const unsupported = () => new MedusaError(MedusaError.Types.INVALID_DATA, "This cart cannot be paid in installments")

const CART_FIELDS = [
  "id", "region_id", "completed_at", "currency_code", "customer_id", "customer.has_account", "sales_channel_id",
  "total", "raw_total", "raw_discount_total", "raw_credit_line_total", "raw_original_shipping_subtotal", "raw_original_shipping_total",
  "shipping_address.id", "shipping_address.phone", "shipping_address.country_code", "shipping_address.address_1",
  "shipping_address.city", "shipping_address.postal_code", "shipping_methods.id", "shipping_methods.shipping_option_id",
  "items.id", "items.title", "items.product_title", "items.variant_id", "items.variant_sku", "items.quantity",
  "items.raw_unit_price", "items.raw_original_total", "items.product.id", "items.product.brand.name",
  "items.product.type.value", "items.product.metadata", "payment_collection.id", "payment_collection.currency_code",
  "payment_collection.raw_amount", "payment_collection.payment_sessions.id", "payment_collection.payment_sessions.provider_id",
  "payment_collection.payment_sessions.raw_amount", "payment_collection.payment_sessions.currency_code", "payment_collection.payment_sessions.status",
]

export async function loadCart(scope: Pick<MedusaContainer, "resolve">, id: string) {
  const { data: [cart] } = await scope.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "cart", fields: CART_FIELDS, filters: { id } })
  return cart as unknown as Cart | undefined
}

export function prepareCart(
  cart: Cart,
  gateway: Gateway,
  defaultDigipayProductType = 1
) {
  if (cart.completed_at || !cart.shipping_address?.country_code || !cart.shipping_address.address_1 || !cart.shipping_methods?.length) throw unsupported()
  const phone = paymentPhone(cart.shipping_address.phone)
  const basket = basketFor(cart, gateway, defaultDigipayProductType)
  const { id, address_1, city, country_code, postal_code } = cart.shipping_address
  const fingerprint = createHash("sha256").update(JSON.stringify([
    cart.currency_code, cart.region_id, cart.sales_channel_id, cart.customer_id,
    id, address_1, city, country_code, postal_code, phone,
    cart.shipping_methods.map(({ id, shipping_option_id }) => `${id}:${shipping_option_id}`).sort(), basket,
  ])).digest("hex")
  return { phone, basket, fingerprint }
}

export function toRials(amount: BigNumberInput, currency: string) {
  if (currency !== "irt" && currency !== "irr") throw unsupported()
  const value = MathBN.mult(amount, currency === "irt" ? 10 : 1)
  if (!value.isInteger() || value.isNegative() || value.gt(Number.MAX_SAFE_INTEGER)) throw unsupported()
  return value.toNumber()
}

function numericId(id: string) {
  return createHash("sha256").update(id).digest().readUIntBE(0, 6) + 1
}

export function paymentPhone(phone: string | null | undefined) {
  const normalized = phone?.trim().replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[\s()-]/g, "").replace(/^(?:\+98|0098|98)(?=9)/, "0")
  if (!normalized || !/^09\d{9}$/.test(normalized)) throw unsupported()
  return normalized
}

export function basketFor(
  cart: Cart,
  gateway: Gateway,
  defaultDigipayProductType = 1
): Basket {
  if (!cart.items?.length || MathBN.gt(cart.raw_credit_line_total, 0) || cart.raw_total == null) throw unsupported()
  const rials = (value: BigNumberInput) => toRials(value, cart.currency_code)
  const lines = [...cart.items].sort((a, b) => a.id.localeCompare(b.id)).map((item) => {
    const metadata = item.product?.metadata
    const category = metadata?.snapppay_category ?? item.product?.type?.value
    const brand = metadata?.digipay_brand ?? item.product?.brand?.name
    const name = item.product_title || item.title
    const commissionType = metadata?.snapppay_commission_type ?? 100
    const productType = metadata?.digipay_product_type ?? defaultDigipayProductType
    if (!item.variant_id || !name || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 || item.raw_unit_price == null || item.raw_original_total == null) throw unsupported()
    if (gateway === "snapppay" && (typeof category !== "string" || !category.trim() || typeof commissionType !== "number" || !Number.isSafeInteger(commissionType) || commissionType <= 0)) throw unsupported()
    if (gateway === "digipay" && (!item.variant_sku?.trim() || typeof brand !== "string" || !brand.trim() || typeof productType !== "number" || ![1, 2, 3, 4].includes(productType))) throw unsupported()
    return {
      lineId: item.id,
      variantId: item.variant_id,
      id: numericId(item.id),
      productCode: item.variant_sku ?? "",
      brand: typeof brand === "string" ? brand : "",
      category: typeof category === "string" ? category : "",
      name,
      count: item.quantity,
      amount: rials(item.raw_unit_price),
      commissionType: typeof commissionType === "number" ? commissionType : 100,
      productType: typeof productType === "number" ? productType : 1,
    }
  })
  const itemGross = MathBN.sum(...cart.items.map((item) => rials(item.raw_original_total)))
  const itemBase = MathBN.sum(...lines.map((item) => MathBN.mult(item.amount, item.count)))
  const shipping = rials(cart.raw_original_shipping_subtotal)
  const gross = toRials(MathBN.add(itemGross, rials(cart.raw_original_shipping_total)), "irr")
  const tax = toRials(MathBN.sub(gross, MathBN.add(itemBase, shipping)), "irr")
  const discount = rials(cart.raw_discount_total)
  const amount = rials(cart.raw_total)
  if (!amount || !MathBN.eq(MathBN.sub(gross, discount), amount) || new Set(lines.map((item) => item.id)).size !== lines.length) throw unsupported()
  return { id: numericId(cart.id), lines, shipping, tax, gross, discount, amount }
}

export function snapBasket(basket: Basket) {
  return {
    amount: basket.amount,
    cartList: [{
      cartId: basket.id,
      cartItems: basket.lines.map(({ id, name, category, count, amount, commissionType }) => ({ id, name, category, count, amount, commissionType })),
      isShipmentIncluded: false,
      isTaxIncluded: false,
      shippingAmount: basket.shipping,
      taxAmount: basket.tax,
      totalAmount: basket.gross,
    }],
    discountAmount: basket.discount,
    externalSourceAmount: 0,
  }
}
