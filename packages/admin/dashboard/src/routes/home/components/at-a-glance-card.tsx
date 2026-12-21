import {
  BadgeCheck,
  BuildingStorefront,
  ChatBubble,
  CogSixTooth,
  PlusMini,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Users,
} from "@medusajs/icons"
import { Heading, Text } from "@medusajs/ui"
import type { TFunction } from "i18next"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { formatDashboardCount } from "../utils"

type AtAGlanceItem = {
  key: string
  label: string
  count: number
  to: string
  icon: ReactNode
}

type AtAGlanceCardProps = {
  items: AtAGlanceItem[]
  quickLinks: {
    label: string
    to: string
    icon: ReactNode
  }[]
}

export const AtAGlanceCard = ({ items, quickLinks }: AtAGlanceCardProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"

  return (
    <div className="flex flex-col gap-3">
      <section className="wc-metabox overflow-hidden">
        <div className="wc-metabox-header">
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("dashboardHome.atAGlance.title")}
          </Heading>
        </div>
        <div className="grid grid-cols-1 divide-y divide-ui-border-base sm:grid-cols-2 sm:divide-y-0">
          {items.map((item, idx) => (
            <Link
              key={item.key}
              to={item.to}
              className={`flex items-center justify-between gap-2 px-4 py-3 text-[13px] transition-colors hover:bg-[var(--wc-surface-subtle)] ${
                idx >= 2 ? "sm:border-t sm:border-ui-border-base" : ""
              } ${idx % 2 === 1 ? "sm:border-s sm:border-ui-border-base" : ""}`}
            >
              <span className="flex items-center gap-x-2 text-ui-fg-subtle">
                <span className="text-ui-fg-muted">{item.icon}</span>
                <span>{item.label}</span>
              </span>
              <span className="font-semibold text-ui-fg-interactive tabular-nums">
                {formatDashboardCount(item.count, lang)}
              </span>
            </Link>
          ))}
        </div>
        <div className="border-t border-ui-border-base bg-[var(--wc-surface-subtle)] px-4 py-2.5">
          <Text size="xsmall" className="text-ui-fg-muted">
            {t("dashboardHome.atAGlance.footer")}
          </Text>
        </div>
      </section>

      {quickLinks.length > 0 && (
        <section className="wc-metabox overflow-hidden">
          <div className="wc-metabox-header">
            <Heading level="h2" className="text-[14px] font-semibold">
              {t("dashboardHome.quickActions.title")}
            </Heading>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            {quickLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="flex items-center gap-x-2 rounded-[3px] border border-ui-border-base bg-ui-bg-base px-3 py-2 text-[12.5px] font-medium text-ui-fg-base transition-colors hover:border-[var(--wc-primary)] hover:text-ui-fg-interactive"
              >
                <span className="shrink-0 text-ui-fg-muted">{link.icon}</span>
                <span className="truncate">{link.label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export const buildAtAGlanceItems = ({
  t,
  canReadOrders,
  canReadProducts,
  canReadCategories,
  canReadBrands,
  canReadCustomers,
  canReadReviews,
  ordersCount,
  productsCount,
  categoriesCount,
  brandsCount,
  customersCount,
  pendingReviewsCount,
}: {
  t: TFunction<"translation">
  canReadOrders: boolean
  canReadProducts: boolean
  canReadCategories: boolean
  canReadBrands: boolean
  canReadCustomers: boolean
  canReadReviews: boolean
  ordersCount: number
  productsCount: number
  categoriesCount: number
  brandsCount: number
  customersCount: number
  pendingReviewsCount: number
}): AtAGlanceItem[] => [
  ...(canReadOrders
    ? [
        {
          key: "orders",
          label: t("orders.domain"),
          count: ordersCount,
          to: "/orders",
          icon: <ShoppingCart className="size-4" />,
        },
      ]
    : []),
  ...(canReadProducts
    ? [
        {
          key: "products",
          label: t("products.domain"),
          count: productsCount,
          to: "/products",
          icon: <ShoppingBag className="size-4" />,
        },
      ]
    : []),
  ...(canReadCategories
    ? [
        {
          key: "categories",
          label: t("categories.domain"),
          count: categoriesCount,
          to: "/categories",
          icon: <Tag className="size-4" />,
        },
      ]
    : []),
  ...(canReadBrands
    ? [
        {
          key: "brands",
          label: t("brands.domain"),
          count: brandsCount,
          to: "/brands",
          icon: <BadgeCheck className="size-4" />,
        },
      ]
    : []),
  ...(canReadCustomers
    ? [
        {
          key: "customers",
          label: t("customers.domain"),
          count: customersCount,
          to: "/customers",
          icon: <Users className="size-4" />,
        },
      ]
    : []),
  ...(canReadReviews
    ? [
        {
          key: "reviews",
          label: t("dashboardHome.atAGlance.pendingReviews"),
          count: pendingReviewsCount,
          to: "/reviews",
          icon: <ChatBubble className="size-4" />,
        },
      ]
    : []),
]

export const buildQuickLinks = ({
  t,
  canCreateProducts,
  canReadOrders,
  canReadCategories,
  canReadStorefrontPages,
  canReadReviews,
  canReadStore,
}: {
  t: TFunction<"translation">
  canCreateProducts: boolean
  canReadOrders: boolean
  canReadCategories: boolean
  canReadStorefrontPages: boolean
  canReadReviews: boolean
  canReadStore: boolean
}) => [
  ...(canCreateProducts
    ? [
        {
          label: t("dashboardHome.quickActions.addProduct"),
          to: "/products/create",
          icon: <PlusMini className="size-4" />,
        },
      ]
    : []),
  ...(canReadOrders
    ? [
        {
          label: t("dashboardHome.quickActions.manageOrders"),
          to: "/orders",
          icon: <ShoppingCart className="size-4" />,
        },
      ]
    : []),
  ...(canReadCategories
    ? [
        {
          label: t("dashboardHome.quickActions.categories"),
          to: "/categories",
          icon: <Tag className="size-4" />,
        },
      ]
    : []),
  ...(canReadReviews
    ? [
        {
          label: t("dashboardHome.quickActions.reviews"),
          to: "/reviews",
          icon: <ChatBubble className="size-4" />,
        },
      ]
    : []),
  ...(canReadStorefrontPages
    ? [
        {
          label: t("dashboardHome.quickActions.storefrontPages"),
          to: "/storefront-pages",
          icon: <BuildingStorefront className="size-4" />,
        },
      ]
    : []),
  ...(canReadStore
    ? [
        {
          label: t("dashboardHome.quickActions.storeSettings"),
          to: "/settings/store",
          icon: <CogSixTooth className="size-4" />,
        },
      ]
    : []),
]
