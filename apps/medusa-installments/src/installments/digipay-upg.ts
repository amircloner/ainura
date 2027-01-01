export const DIGIPAY_DEFAULT_API_URL = "https://api.mydigipay.com/digipay/api"
export const DIGIPAY_DEFAULT_VERSION = "2022-02-02"
export const DIGIPAY_DEFAULT_REDIRECT_ORIGINS = [
  "https://www.mydigipay.com",
  "https://api.mydigipay.com",
] as const

/** UPG Section 7 Table 4: ticket type is always 11 for all UPG features. */
export const DIGIPAY_UPG_TICKET_TYPE = 11 as const

/** UPG Section 7 Table 9: Product Type codes for basketDetailsDto.items[].productType. */
export const DIGIPAY_PRODUCT_TYPES = {
  DURABLE: 1,
  CONSUMABLE: 2,
  SERVICE: 3,
  DURABLE_CONSUMABLE: 4,
} as const

export type DigipayProductType =
  (typeof DIGIPAY_PRODUCT_TYPES)[keyof typeof DIGIPAY_PRODUCT_TYPES]

/** UPG Section 8 Table 12: Actual purchase types returned in Callback. */
export const DIGIPAY_PURCHASE_TYPES = {
  CREDIT: 5,
  WALLET: 11,
  BNPL: 13,
  CREDIT_CARD: 24,
} as const

export type DigipayPurchaseType =
  (typeof DIGIPAY_PURCHASE_TYPES)[keyof typeof DIGIPAY_PURCHASE_TYPES]

export const ALL_DIGIPAY_PURCHASE_TYPES: readonly DigipayPurchaseType[] = [
  DIGIPAY_PURCHASE_TYPES.BNPL,
  DIGIPAY_PURCHASE_TYPES.CREDIT,
  DIGIPAY_PURCHASE_TYPES.WALLET,
  DIGIPAY_PURCHASE_TYPES.CREDIT_CARD,
]

/** UPG Section 9 Table 16: paymentGateway numeric codes in Verify response. */
export const DIGIPAY_PAYMENT_GATEWAYS = {
  WALLET: 3,
  CPG: 4,
  BPG: 10,
} as const

export const PURCHASE_TYPE_TO_PAYMENT_GATEWAY: Partial<
  Record<DigipayPurchaseType, number>
> = {
  [DIGIPAY_PURCHASE_TYPES.WALLET]: DIGIPAY_PAYMENT_GATEWAYS.WALLET,
  [DIGIPAY_PURCHASE_TYPES.CREDIT]: DIGIPAY_PAYMENT_GATEWAYS.CPG,
  [DIGIPAY_PURCHASE_TYPES.BNPL]: DIGIPAY_PAYMENT_GATEWAYS.BPG,
}

/** UPG Section 11: Refund & Refund Inquiry type codes. */
export const DIGIPAY_REFUND_TYPES = {
  DEBIT: 0,
  CREDIT: 5,
  WALLET: 11,
  BNPL: 13,
} as const

export type DigipayRefundType =
  (typeof DIGIPAY_REFUND_TYPES)[keyof typeof DIGIPAY_REFUND_TYPES]

export const ALL_DIGIPAY_REFUND_TYPES: readonly DigipayRefundType[] = [
  DIGIPAY_REFUND_TYPES.DEBIT,
  DIGIPAY_REFUND_TYPES.CREDIT,
  DIGIPAY_REFUND_TYPES.WALLET,
  DIGIPAY_REFUND_TYPES.BNPL,
]

/** UPG Section 12 Table 27: Refund destinationType codes. */
export const DIGIPAY_DESTINATION_TYPES = {
  MASKED_PAN: 0,
  IBAN: 1,
  WALLET: 2,
  CREDIT: 3,
} as const

/** UPG Section 12 Table 28: Refund status codes. */
export const DIGIPAY_REFUND_STATUS = {
  SUCCESS: 0,
  FAILED: 1,
  PENDING: 2,
} as const

export type DigipayRefundStatusCode =
  (typeof DIGIPAY_REFUND_STATUS)[keyof typeof DIGIPAY_REFUND_STATUS]

/** UPG Section 13: Documented body error codes (Table 30 & Refund/Inquiry table). */
export const DIGIPAY_ERROR_CODES: Record<number, string> = {
  0: "عملیات با موفقیت انجام شد",
  1054: "اطلاعات ورودی نامعتبر است",
  1103: "فیچر یافت نشد",
  1121: "تراکنش یا عودت یافت نشد",
  6024: "تراکنش تکراری است (شناسه providerId با داده‌های متفاوت قبلاً ثبت شده)",
  6312: "عودت برای این نوع درخواست غیرفعال است",
  6313: "عودت شکست خورده و تلاش خودکار مجدد ممکن نیست",
  9000: "اطلاعات خرید یافت نشد",
  9001: "توکن پرداخت معتبر نیست",
  9003: "خرید منقضی شده است",
  9004: "خرید در حال انجام است",
  9005: "خرید قابل پرداخت نیست",
  9006: "خطا در برقراری ارتباط با درگاه پرداخت",
  9007: "خرید با موفقیت انجام نشده است",
  9008: "این خرید با داده‌های متفاوتی قبلاً ثبت شده است",
  9009: "محدوده زمانی تایید تراکنش گذشته است",
  9010: "تایید خرید ناموفق بود",
  9011: "نتیجه تایید خرید نامشخص است",
  9012: "وضعیت خرید برای این درخواست صحیح نیست",
  9022: "مجموع مبلغ عودت از مبلغ خرید بیشتر است",
  9030: "ورود شماره همراه برای کاربران ثبت‌نام‌شده الزامی است",
  9031: "اعطای تیکت برای کاربر مورد نظر امکان‌پذیر نیست",
  9035: "عودت برای این خرید مجاز نیست",
  9036: "کاربر مقصد توسط پذیرنده احراز نشده است",
  10205: "مبلغ خارج از محدوده مجاز این نوع عودت است",
}

export const DOCUMENTED_REFUND_ERROR_CODES = new Set<number>([
  1054, 1121, 6024, 6312, 6313, 9022, 9035, 9036, 10205,
])

export function isDigipayPurchaseType(
  value: unknown
): value is DigipayPurchaseType {
  return (
    typeof value === "number" &&
    (ALL_DIGIPAY_PURCHASE_TYPES as readonly number[]).includes(value)
  )
}

export function isDigipayRefundType(value: unknown): value is DigipayRefundType {
  return (
    typeof value === "number" &&
    (ALL_DIGIPAY_REFUND_TYPES as readonly number[]).includes(value)
  )
}

/** UPG Section 10: Delivery Order is mandatory only for CREDIT (5) and BNPL (13). */
export function isDeliveryRequiredForPurchaseType(
  purchaseType?: number | null
): boolean {
  const effective = purchaseType ?? DIGIPAY_PURCHASE_TYPES.BNPL
  return (
    effective === DIGIPAY_PURCHASE_TYPES.CREDIT ||
    effective === DIGIPAY_PURCHASE_TYPES.BNPL
  )
}

/** Map Callback purchase type to Refund/Inquiry type per Section 11. */
export function refundTypeForPurchaseType(
  purchaseType?: number | null
): DigipayRefundType | undefined {
  switch (purchaseType ?? DIGIPAY_PURCHASE_TYPES.BNPL) {
    case DIGIPAY_PURCHASE_TYPES.BNPL:
      return DIGIPAY_REFUND_TYPES.BNPL
    case DIGIPAY_PURCHASE_TYPES.CREDIT:
      return DIGIPAY_REFUND_TYPES.CREDIT
    case DIGIPAY_PURCHASE_TYPES.WALLET:
      return DIGIPAY_REFUND_TYPES.WALLET
    case DIGIPAY_REFUND_TYPES.DEBIT:
      return DIGIPAY_REFUND_TYPES.DEBIT
    default:
      return undefined
  }
}

export function describeDigipayError(code: unknown): string | undefined {
  if (typeof code !== "number" || !Number.isSafeInteger(code)) {
    return undefined
  }
  return DIGIPAY_ERROR_CODES[code]
}

export type DigipayVerifyAdditionalInfo = {
  prepaymentAmount?: number | null
  cashAmount?: number | null
  creditAmount?: number | null
  instantFinalization?: boolean | null
  generateInvoice?: boolean | null
}

export type DigipayVerifyResult = {
  trackingCode: string
  providerId: string
  amount: number
  paymentGateway: number
  rrn?: string | null
  fpCode?: string | null
  fpName?: string | null
  terminalId?: string | null
  maskedPan?: string | null
  hashedPan?: string | null
  pspCode?: string | null
  pspName?: string | null
  bankAccount?: string | null
  finalizeDate?: number | null
  additionalInfo?: DigipayVerifyAdditionalInfo | null
  creditProviderInfo?: {
    creditAmount?: number | null
    cashAmount?: number | null
  } | null
}

export type DigipayRefundRequest = {
  providerId: string
  amount: number
  saleTrackingCode: string
  customerName?: string
  description?: string
  additionalInfo?: {
    saleOrderId?: string
  }
}

export type DigipayRefundSubmitResult =
  | {
      outcome: "registered"
      trackingCode: string
      resultStatus: number
      message?: string
    }
  | {
      outcome: "duplicate_mismatch"
      code: 6024
      message?: string
    }
  | {
      outcome: "rejected"
      code: number
      documented: boolean
      message?: string
    }
  | {
      outcome: "uncertain"
      code?: number
      message?: string
    }

export type DigipayRefundAdditionalInfo = {
  prepaymentAmount?: number | null
  cashAmount?: number | null
  creditAmount?: number | null
  creditCashAmount?: number | null
  needProviderSettlement?: boolean | null
}

export type DigipayRefundInquiryData = {
  providerId: string
  trackingCode: string
  status: DigipayRefundStatusCode
  resultCode?: number | null
  transferDate?: number | null
  destinationType?: number | null
  destination?: string | null
  bankRefNumbers?: string[] | null
  additionalInfo?: DigipayRefundAdditionalInfo | null
  resultMessage?: string
}

export type DigipayRefundInquiryOutcome =
  | { outcome: "succeeded"; data: DigipayRefundInquiryData }
  | { outcome: "pending"; data: DigipayRefundInquiryData }
  | {
      outcome: "failed"
      documented: boolean
      resultCode?: number | null
      errorDescription?: string
      data: DigipayRefundInquiryData
    }
  | { outcome: "not_found"; code: 1121; message?: string }
  | { outcome: "retry_inquiry"; code?: number; message?: string }
