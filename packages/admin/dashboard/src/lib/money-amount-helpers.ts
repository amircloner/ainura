import { currencies } from "./data/currencies"

export const getDecimalDigits = (currency: string) => {
  return currencies[currency.toUpperCase()]?.decimal_digits ?? 0
}

const isPersianDocument = () =>
  typeof document !== "undefined" &&
  (document.documentElement.getAttribute("lang") || "")
    .toLowerCase()
    .startsWith("fa")

const getPersianCurrencyLabel = (currencyCode: string) => {
  const upper = currencyCode.toUpperCase()
  if (upper === "IRT") {
    return "تومان"
  }
  if (upper === "IRR") {
    return "ریال"
  }
  return null
}

/**
 * Returns a formatted amount based on the currency code using the active locale
 * (or Persian Toman/Rial formatting when the dashboard is rendered in Persian).
 */
export const getLocaleAmount = (amount: number, currencyCode: string) => {
  if (isPersianDocument()) {
    const label = getPersianCurrencyLabel(currencyCode)
    if (label) {
      const formatted = new Intl.NumberFormat("fa-IR", {
        maximumFractionDigits: 0,
      }).format(amount)
      return `${formatted} ${label}`
    }
  }

  const formatter = new Intl.NumberFormat([], {
    style: "currency",
    currencyDisplay: "narrowSymbol",
    currency: currencyCode,
  })

  return formatter.format(amount)
}

export const getNativeSymbol = (currencyCode: string) => {
  const known = currencies[currencyCode.toUpperCase()]?.symbol_native
  if (known) {
    return known
  }

  const formatted = new Intl.NumberFormat([], {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "narrowSymbol",
  }).format(0)

  return formatted.replace(/\d/g, "").replace(/[.,]/g, "").trim()
}

/**
 * In some cases we want to display the amount with the currency code and symbol,
 * in the format of "symbol amount currencyCode". In Persian mode, IRT/IRR render
 * naturally as "<amount> تومان" / "<amount> ریال".
 */
export const getStylizedAmount = (amount: number, currencyCode: string) => {
  if (isPersianDocument()) {
    const label = getPersianCurrencyLabel(currencyCode)
    if (label) {
      const formatted = new Intl.NumberFormat("fa-IR", {
        maximumFractionDigits: 0,
      }).format(amount)
      return `${formatted} ${label}`
    }
  }

  const symbol = getNativeSymbol(currencyCode)
  const decimalDigits = getDecimalDigits(currencyCode)

  const lessThanRoundingPrecission = isAmountLessThenRoundingError(
    amount,
    currencyCode
  )

  const total = amount.toLocaleString(undefined, {
    minimumFractionDigits: decimalDigits,
    maximumFractionDigits: decimalDigits,
    signDisplay: lessThanRoundingPrecission ? "exceptZero" : "auto",
  })

  return `${symbol} ${total} ${currencyCode.toUpperCase()}`
}

/**
 * Returns true if the amount is less than the rounding error for the currency
 * @param amount - The amount to check
 * @param currencyCode - The currency code to check the amount in
 * @returns - True if the amount is less than the rounding error, false otherwise
 *
 * For example returns true if amount is < 0.005 for a USD | EUR etc.
 */
export const isAmountLessThenRoundingError = (
  amount: number,
  currencyCode: string
) => {
  const decimalDigits = getDecimalDigits(currencyCode)
  return Math.abs(amount) < 1 / 10 ** decimalDigits / 2
}
