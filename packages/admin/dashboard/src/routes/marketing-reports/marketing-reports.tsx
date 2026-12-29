import { ArrowDownTray } from "@medusajs/icons"
import { Button, Heading, InlineTip, Text, clx } from "@medusajs/ui"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Skeleton } from "../../components/common/skeleton"
import {
  useMarketingReports,
  type ReportInterval,
} from "../../hooks/api/marketing-reports"
import {
  AttributionTab,
  CustomerSegmentsCard,
} from "./components/attribution-tab"
import { CampaignsTab } from "./components/campaigns-tab"
import { CatalogTab } from "./components/catalog-tab"
import { CouponsTab } from "./components/coupons-tab"
import { ReportChart } from "./components/report-chart"
import { ReportKpis } from "./components/report-kpis"
import {
  exportIntervalsCsv,
  getPresetDateRange,
  type DatePreset,
} from "./utils"

type ReportTab = "overview" | "coupons" | "campaigns" | "catalog" | "attribution"

const PRESETS: Array<{
  key: DatePreset
  labelKey:
    | "marketingReports.presets.today"
    | "marketingReports.presets.7d"
    | "marketingReports.presets.30d"
    | "marketingReports.presets.90d"
    | "marketingReports.presets.ytd"
}> = [
  { key: "today", labelKey: "marketingReports.presets.today" },
  { key: "7d", labelKey: "marketingReports.presets.7d" },
  { key: "30d", labelKey: "marketingReports.presets.30d" },
  { key: "90d", labelKey: "marketingReports.presets.90d" },
  { key: "ytd", labelKey: "marketingReports.presets.ytd" },
]

const TABS: Array<{
  key: ReportTab
  labelKey:
    | "marketingReports.tabs.overview"
    | "marketingReports.tabs.coupons"
    | "marketingReports.tabs.campaigns"
    | "marketingReports.tabs.catalog"
    | "marketingReports.tabs.attribution"
}> = [
  { key: "overview", labelKey: "marketingReports.tabs.overview" },
  { key: "coupons", labelKey: "marketingReports.tabs.coupons" },
  { key: "campaigns", labelKey: "marketingReports.tabs.campaigns" },
  { key: "catalog", labelKey: "marketingReports.tabs.catalog" },
  { key: "attribution", labelKey: "marketingReports.tabs.attribution" },
]

const INTERVALS: Array<{
  key: ReportInterval
  labelKey:
    | "marketingReports.intervals.day"
    | "marketingReports.intervals.week"
    | "marketingReports.intervals.month"
}> = [
  { key: "day", labelKey: "marketingReports.intervals.day" },
  { key: "week", labelKey: "marketingReports.intervals.week" },
  { key: "month", labelKey: "marketingReports.intervals.month" },
]

export const MarketingReports = () => {
  const { t } = useTranslation()
  const initialRange = getPresetDateRange("30d")

  const [tab, setTab] = useState<ReportTab>("overview")
  const [activePreset, setActivePreset] = useState<DatePreset | null>("30d")
  const [after, setAfter] = useState(initialRange.after)
  const [before, setBefore] = useState(initialRange.before)
  const [interval, setInterval] = useState<ReportInterval>("day")
  const [currencyCode, setCurrencyCode] = useState<string>("")
  const [includeCanceled, setIncludeCanceled] = useState(false)

  const { report, isPending, isError, error, refetch } = useMarketingReports({
    after,
    before,
    interval,
    currency_code: currencyCode || undefined,
    include_canceled: includeCanceled,
    compare: true,
  })

  const applyPreset = (preset: DatePreset) => {
    const range = getPresetDateRange(preset)
    setActivePreset(preset)
    setAfter(range.after)
    setBefore(range.before)
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Heading level="h1" className="text-[22px] font-bold text-ui-fg-base">
            {t("marketingReports.domain")}
          </Heading>
          <Text size="small" className="mt-0.5 text-ui-fg-subtle">
            {t("marketingReports.description")}
          </Text>
        </div>

        <Button
          size="small"
          variant="secondary"
          disabled={!report || report.intervals.length === 0}
          onClick={() => report && exportIntervalsCsv(report, report.intervals)}
        >
          <ArrowDownTray />
          {t("marketingReports.actions.exportCsv")}
        </Button>
      </header>

      {/* WooCommerce Analytics-style filter bar */}
      <section
        aria-label={t("marketingReports.filters.ariaLabel")}
        className="wc-metabox flex flex-wrap items-center justify-between gap-3 p-3"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyPreset(preset.key)}
              className={clx(
                "rounded-[3px] border px-2.5 py-1 text-[12px] font-medium transition-colors",
                activePreset === preset.key
                  ? "border-[var(--wc-primary)] bg-[var(--wc-primary)] text-white"
                  : "border-ui-border-base bg-ui-bg-base text-ui-fg-subtle hover:border-[var(--wc-primary)] hover:text-ui-fg-interactive"
              )}
            >
              {t(preset.labelKey)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <label className="flex items-center gap-1.5 text-ui-fg-subtle">
            <span>{t("marketingReports.filters.from")}</span>
            <input
              type="date"
              dir="ltr"
              value={after}
              onChange={(e) => {
                setActivePreset(null)
                setAfter(e.target.value)
              }}
              className="h-8 rounded-[3px] border border-ui-border-base bg-ui-bg-base px-2 text-[12px] text-ui-fg-base"
            />
          </label>
          <label className="flex items-center gap-1.5 text-ui-fg-subtle">
            <span>{t("marketingReports.filters.to")}</span>
            <input
              type="date"
              dir="ltr"
              value={before}
              onChange={(e) => {
                setActivePreset(null)
                setBefore(e.target.value)
              }}
              className="h-8 rounded-[3px] border border-ui-border-base bg-ui-bg-base px-2 text-[12px] text-ui-fg-base"
            />
          </label>
          <select
            aria-label={t("marketingReports.filters.interval")}
            value={interval}
            onChange={(e) => setInterval(e.target.value as ReportInterval)}
            className="h-8 rounded-[3px] border border-ui-border-base bg-ui-bg-base px-2 text-[12px] text-ui-fg-base"
          >
            {INTERVALS.map((item) => (
              <option key={item.key} value={item.key}>
                {t(item.labelKey)}
              </option>
            ))}
          </select>
          {(report?.available_currencies.length ?? 0) > 1 && (
            <select
              aria-label={t("fields.currency")}
              value={currencyCode || report?.range.currency_code || ""}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="h-8 rounded-[3px] border border-ui-border-base bg-ui-bg-base px-2 text-[12px] uppercase text-ui-fg-base"
            >
              {report?.available_currencies.map((code) => (
                <option key={code} value={code}>
                  {code.toUpperCase()}
                </option>
              ))}
            </select>
          )}
          <label className="flex cursor-pointer items-center gap-1.5 text-ui-fg-subtle">
            <input
              type="checkbox"
              checked={includeCanceled}
              onChange={(e) => setIncludeCanceled(e.target.checked)}
              className="accent-[var(--wc-primary)]"
            />
            <span>{t("marketingReports.filters.includeCanceled")}</span>
          </label>
        </div>
      </section>

      {report?.meta.sampled && (
        <InlineTip label={t("general.tip")}>
          {t("marketingReports.sampledWarning", {
            maxOrders: report.meta.max_orders,
          })}
        </InlineTip>
      )}

      {/* Navigation tabs */}
      <nav
        role="tablist"
        aria-label={t("marketingReports.tabs.ariaLabel")}
        className="flex flex-wrap gap-1 border-b border-ui-border-base"
      >
        {TABS.map((item) => {
          const isActive = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(item.key)}
              className={clx(
                "-mb-px border-b-2 px-4 py-2.5 text-[13px] font-medium transition-colors",
                isActive
                  ? "border-[var(--wc-primary)] text-ui-fg-interactive font-semibold"
                  : "border-transparent text-ui-fg-subtle hover:text-ui-fg-base"
              )}
            >
              {t(item.labelKey)}
            </button>
          )
        })}
      </nav>

      {isError ? (
        <section role="alert" className="wc-metabox p-8 text-center">
          <Text size="small" weight="plus" className="text-ui-fg-base">
            {t("marketingReports.errors.loadFailed")}
          </Text>
          <Text size="xsmall" className="mt-1 text-ui-fg-subtle">
            {error?.message}
          </Text>
          <Button
            size="small"
            variant="secondary"
            className="mt-4"
            onClick={() => refetch()}
          >
            {t("dashboardHome.actions.retry")}
          </Button>
        </section>
      ) : (
        <>
          <ReportKpis report={report} isLoading={isPending} />

          {isPending || !report ? (
            <div role="status" aria-busy="true" className="flex flex-col gap-4">
              <Skeleton className="h-[260px] w-full" />
              <Skeleton className="h-[180px] w-full" />
            </div>
          ) : tab === "overview" ? (
            <div className="flex flex-col gap-4">
              <ReportChart
                intervals={report.intervals}
                interval={report.range.interval}
                currencyCode={report.range.currency_code}
                isLoading={isPending}
              />
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <CustomerSegmentsCard report={report} />
                </div>
                <div className="lg:col-span-7">
                  <AttributionTab report={report} compact />
                </div>
              </div>
            </div>
          ) : tab === "coupons" ? (
            <CouponsTab report={report} />
          ) : tab === "campaigns" ? (
            <CampaignsTab report={report} />
          ) : tab === "catalog" ? (
            <CatalogTab report={report} />
          ) : (
            <AttributionTab report={report} />
          )}
        </>
      )}
    </div>
  )
}
