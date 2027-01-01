export const DIGIPAY_PURCHASE_TYPE_OPTIONS = [
  {
    value: 13,
    labelFa: "اعتبار اقساطی BNPL (BPG - نوع ۱۳)",
    labelEn: "BNPL (BPG - type 13)",
  },
  {
    value: 5,
    labelFa: "تسهیلات اعتباری Credit (CPG - نوع ۵)",
    labelEn: "Credit (CPG - type 5)",
  },
  {
    value: 11,
    labelFa: "کیف پول نقدی Wallet (نوع ۱۱)",
    labelEn: "Wallet (type 11)",
  },
  {
    value: 24,
    labelFa: "کارت اعتباری Credit-Card (نوع ۲۴)",
    labelEn: "Credit-Card (type 24)",
  },
] as const

export const DIGIPAY_REFUND_TYPE_OPTIONS = [
  { value: 13 as const, labelFa: "BNPL (نوع ۱۳)", labelEn: "BNPL (13)" },
  { value: 5 as const, labelFa: "Credit (نوع ۵)", labelEn: "Credit (5)" },
  { value: 11 as const, labelFa: "Wallet (نوع ۱۱)", labelEn: "Wallet (11)" },
  {
    value: 0 as const,
    labelFa: "Debit / عودت خودکار (نوع ۰)",
    labelEn: "Debit / Auto (0)",
  },
]

export const DIGIPAY_PRODUCT_TYPE_OPTIONS = [
  { value: 1, labelFa: "۱ - بادوام (Durable)", labelEn: "1 - Durable" },
  { value: 2, labelFa: "۲ - مصرفی (Consumable)", labelEn: "2 - Consumable" },
  { value: 3, labelFa: "۳ - سرویس / خدمات (Service)", labelEn: "3 - Service" },
  {
    value: 4,
    labelFa: "۴ - مصرفی بادوام (Durable Consumable)",
    labelEn: "4 - Durable Consumable",
  },
] as const

export function purchaseTypeLabel(type: number, isFa: boolean): string {
  const match = DIGIPAY_PURCHASE_TYPE_OPTIONS.find((opt) => opt.value === type)
  if (!match) {
    return String(type)
  }
  return isFa ? match.labelFa : match.labelEn
}

export function paymentGatewayLabel(
  code: number | null | undefined,
  isFa: boolean
): string {
  if (code === 10) {
    return isFa ? "BPG / BNPL (۱۰)" : "BPG / BNPL (10)"
  }
  if (code === 4) {
    return isFa ? "CPG / اعتباری (۴)" : "CPG / Credit (4)"
  }
  if (code === 3) {
    return isFa ? "Wallet (۳)" : "Wallet (3)"
  }
  return code == null ? "-" : String(code)
}

export function destinationTypeLabel(
  code: number | null | undefined,
  isFa: boolean
): string {
  switch (code) {
    case 0:
      return isFa ? "شماره کارت پوشانده‌شده (Masked PAN - ۰)" : "Masked PAN (0)"
    case 1:
      return isFa ? "شماره شبا (IBAN - ۱)" : "IBAN (1)"
    case 2:
      return isFa ? "کیف پول دیجی‌پی (Wallet - ۲)" : "Wallet (2)"
    case 3:
      return isFa ? "اعتبار دیجی‌پی (Credit - ۳)" : "Credit (3)"
    default:
      return "-"
  }
}

export function refundTypeFromPurchase(purchaseType: number): 0 | 5 | 11 | 13 {
  if (purchaseType === 5) {
    return 5
  }
  if (purchaseType === 11) {
    return 11
  }
  if (purchaseType === 0) {
    return 0
  }
  return 13
}

export function formatRials(
  amount: number | null | undefined,
  isFa: boolean
): string {
  if (amount == null || !Number.isFinite(amount)) {
    return "-"
  }
  const formatted = new Intl.NumberFormat(isFa ? "fa-IR" : "en-US").format(
    amount
  )
  return isFa ? `${formatted} ریال` : `${formatted} IRR`
}

export function formatEpochDate(
  ms: number | string | null | undefined,
  isFa: boolean
): string {
  if (ms == null) {
    return "-"
  }
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) {
    return "-"
  }
  return new Intl.DateTimeFormat(isFa ? "fa-IR" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}
