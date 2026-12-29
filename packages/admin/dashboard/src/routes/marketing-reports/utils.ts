import type {
  CouponReportRow,
  MarketingIntervalRow,
  MarketingReportsResponse,
  ReportInterval,
} from "../../hooks/api/marketing-reports"
import { getLocaleAmount } from "../../lib/money-amount-helpers"

export type DatePreset = "today" | "7d" | "30d" | "90d" | "ytd"

const toIsoDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`

export const getPresetDateRange = (preset: DatePreset): { after: string; before: string } => {
  const today = new Date()
  const before = toIsoDateInput(today)
  const start = new Date(today)

  if (preset === "today") {
    return { after: before, before }
  }

  if (preset === "7d") {
    start.setDate(today.getDate() - 6)
    return { after: toIsoDateInput(start), before }
  }

  if (preset === "90d") {
    start.setDate(today.getDate() - 89)
    return { after: toIsoDateInput(start), before }
  }

  if (preset === "ytd") {
    return { after: `${today.getFullYear()}-01-01`, before }
  }

  // Default: last 30 days
  start.setDate(today.getDate() - 29)
  return { after: toIsoDateInput(start), before }
}

export const formatReportCount = (value: number, language: string) => {
  const locale = language.startsWith("fa") ? "fa-IR" : language
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)
}

export const formatReportMoney = (
  amount: number,
  currencyCode: string,
  language: string
) => {
  if (language.startsWith("fa")) {
    const upper = currencyCode.toUpperCase()
    const formatted = new Intl.NumberFormat("fa-IR", {
      maximumFractionDigits: upper === "IRT" || upper === "IRR" ? 0 : 2,
    }).format(amount)

    if (upper === "IRT") {
      return `${formatted} تومان`
    }

    if (upper === "IRR") {
      return `${formatted} ریال`
    }
  }

  return getLocaleAmount(amount, currencyCode)
}

export const formatReportPercent = (value: number, language: string) => {
  const locale = language.startsWith("fa") ? "fa-IR" : language
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    value
  )}٪`
}

export const formatBucketDate = (
  isoDate: string,
  interval: ReportInterval,
  language: string
) => {
  const date = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) {
    return isoDate
  }

  const locale = language.startsWith("fa") ? "fa-IR" : language
  if (interval === "month") {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
    }).format(date)
  }

  return new Intl.DateTimeFormat(locale, {
    month: "numeric",
    day: "numeric",
  }).format(date)
}

const escapeCsvCell = (value: string | number | null | undefined) => {
  const text = value == null ? "" : String(value)
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

const triggerCsvDownload = (filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) => {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ]
  // UTF-8 BOM so Excel opens Persian headers and text properly
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.setAttribute("download", filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export const exportIntervalsCsv = (
  report: MarketingReportsResponse,
  intervals: MarketingIntervalRow[]
) => {
  triggerCsvDownload(
    `marketing-report-${report.range.after.slice(0, 10)}-to-${report.range.before.slice(0, 10)}.csv`,
    [
      "تاریخ",
      "فروش ناخالص",
      "فروش خالص",
      "فروش کل",
      "تعداد سفارش",
      "اقلام فروخته‌شده",
      "تخفیف کدها",
      "سفارش‌های تخفیف‌دار",
      "هزینه ارسال",
      "مالیات",
      "مرجوعی",
    ],
    intervals.map((row) => [
      row.date,
      row.gross_sales,
      row.net_revenue,
      row.total_sales,
      row.orders_count,
      row.num_items_sold,
      row.coupons_discount,
      row.discounted_orders_count,
      row.shipping,
      row.taxes,
      row.refunds,
    ])
  )
}

export const exportCouponsCsv = (
  report: MarketingReportsResponse,
  coupons: CouponReportRow[]
) => {
  triggerCsvDownload(
    `marketing-coupons-${report.range.after.slice(0, 10)}-to-${report.range.before.slice(0, 10)}.csv`,
    [
      "کد تخفیف",
      "وضعیت",
      "کمپین",
      "تعداد سفارش",
      "مبلغ تخفیف",
      "درآمد منتسب",
      "کل مصرف",
      "سقف مصرف",
      "درصد مصرف",
    ],
    coupons.map((row) => [
      row.code,
      row.status ?? "",
      row.campaign_name ?? "",
      row.orders_count,
      row.discount_amount,
      row.attributed_revenue,
      row.total_used,
      row.limit ?? "",
      row.usage_rate ?? "",
    ])
  )
}
