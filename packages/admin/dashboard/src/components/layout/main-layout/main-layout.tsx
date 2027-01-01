import {
  ArchiveBox,
  BadgeCheck,
  BuildingStorefront,
  ChartBar,
  ChatBubble,
  CogSixTooth,
  CurrencyDollar,
  House,
  Images,
  MagnifyingGlass,
  Newspaper,
  OpenRectArrowOut,
  ReceiptPercent,
  ShoppingBag,
  ShoppingCart,
  SquaresPlus,
  Users,
} from "@medusajs/icons"
import { CORE_LAYOUT_IDS } from "@medusajs/admin-shared"
import { clx, DropdownMenu, Text } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link, useLocation, useNavigate } from "react-router-dom"

import { useLogout } from "../../../hooks/api"
import { useBlogAccess } from "../../../hooks/api/blog"
import { useIsModuleInstalled } from "../../../hooks/api/modules"
import { useStore } from "../../../hooks/api/store"
import { useDocumentDirection } from "../../../hooks/use-document-direction"
import {
  useCampaignPermissions,
  useCustomerGroupPermissions,
  useCustomerPermissions,
  useInventoryItemPermissions,
  useOrderPermissions,
  usePriceListPermissions,
  useProductCategoryPermissions,
  useProductCollectionPermissions,
  useProductPermissions,
  usePromotionPermissions,
  useReservationItemPermissions,
  useResourcePermissions,
} from "../../../hooks/use-resource-permissions"
import { queryClient } from "../../../lib/query-client"
import { useExtension } from "../../../providers/extension-provider"
import { useSearch } from "../../../providers/search-provider"
import { PermissionGuard } from "../../common/permission-guard"
import { Skeleton } from "../../common/skeleton"
import { LayoutComposer } from "../../layout-composer"
import { CUSTOMIZE_IDS } from "../../layout-composer/constants"
import { INavItem, NavItem, usePermittedNavItems } from "../../layout/nav-item"
import { Shell } from "../../layout/shell"

export const MainLayout = () => {
  return (
    <Shell>
      <MainSidebar />
    </Shell>
  )
}

const MainSidebar = () => {
  return (
    <aside className="flex flex-1 flex-col justify-between overflow-y-auto">
      <div className="flex flex-1 flex-col">
        <PermissionGuard resource="store" operation="read">
          <div className="wc-sidebar-header">
            <SidebarStoreCard />
          </div>
        </PermissionGuard>
        <div className="flex flex-1 flex-col justify-between">
          <div className="flex flex-1 flex-col">
            <SidebarRoutes />
          </div>
          <UtilitySection />
        </div>
      </div>
    </aside>
  )
}

const Logout = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const { mutateAsync: logoutMutation } = useLogout()

  const handleLogout = async () => {
    await logoutMutation(undefined, {
      onSuccess: () => {
        /**
         * When the user logs out, we want to clear the query cache
         */
        queryClient.clear()
        navigate("/login")
      },
    })
  }

  return (
    <DropdownMenu.Item onClick={handleLogout}>
      <div className="flex items-center gap-x-2">
        <OpenRectArrowOut className="text-ui-fg-subtle" />
        <span>{t("app.menus.actions.logout")}</span>
      </div>
    </DropdownMenu.Item>
  )
}

const SidebarStoreCard = () => {
  const { t } = useTranslation()
  const { store, isPending, isError, error } = useStore()
  const direction = useDocumentDirection()
  const name = store?.name
  const fallback = store?.name?.slice(0, 1).toUpperCase()

  const isLoaded = !isPending && !!store && !!name && !!fallback

  if (isError) {
    throw error
  }

  return (
    <div className="px-3 py-3">
      <DropdownMenu dir={direction}>
        <DropdownMenu.Trigger
          disabled={!isLoaded}
          className={clx(
            "flex w-full items-center gap-x-2.5 rounded-[4px] bg-[#2c3338] px-2.5 py-2 text-start text-white outline-hidden transition-colors",
            "hover:bg-[#32373c]",
            "focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
          )}
        >
          {fallback ? (
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[4px] bg-[var(--wc-brand)] text-[12px] font-bold text-white">
              {fallback}
            </span>
          ) : (
            <Skeleton className="h-7 w-7 rounded-[4px] bg-white/10" />
          )}
          <div className="min-w-0 flex-1">
            {name ? (
              <>
                <Text
                  size="small"
                  weight="plus"
                  leading="compact"
                  className="truncate text-white"
                >
                  {store.name}
                </Text>
                <span className="block truncate text-[11px] text-[#a7aaad]">
                  {t("app.nav.main.storeAdmin")}
                </span>
              </>
            ) : (
              <Skeleton className="h-[10px] w-[110px] bg-white/10" />
            )}
          </div>
        </DropdownMenu.Trigger>
        {isLoaded && (
          <DropdownMenu.Content className="w-(--radix-dropdown-menu-trigger-width) min-w-[180px]">
            <DropdownMenu.Item className="gap-x-2" asChild>
              <Link to="/settings/store">
                <BuildingStorefront className="text-ui-fg-subtle" />
                {t("app.nav.main.storeSettings")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <Logout />
          </DropdownMenu.Content>
        )}
      </DropdownMenu>
    </div>
  )
}

const useCoreRoutes = (): Omit<INavItem, "pathname">[] => {
  const { t } = useTranslation()
  const { canRead: canReadCustomers } = useCustomerPermissions()
  const { canRead: canReadCustomerGroups } = useCustomerGroupPermissions()
  const { canRead: canReadOrders } = useOrderPermissions()
  const { canRead: canReadInventory } = useInventoryItemPermissions()
  const { canRead: canReadReservations } = useReservationItemPermissions()
  const { canRead: canReadPromotions } = usePromotionPermissions()
  const { canRead: canReadCampaigns } = useCampaignPermissions()
  const { canRead: canReadPriceLists } = usePriceListPermissions()
  const { canRead: canReadProducts } = useProductPermissions()
  const { canRead: canReadProductCollections } =
    useProductCollectionPermissions()
  const { canRead: canReadProductCategories } = useProductCategoryPermissions()
  const { canRead: canReadProductTags } = useResourcePermissions("product_tag")
  const { canRead: canReadProductOptions } =
    useResourcePermissions("product_option")
  const { canRead: canReadBrands } = useResourcePermissions("product_brand")
  const { canRead: canReadReviews } = useResourcePermissions("product_review")
  const { isInstalled: hasMedia } = useIsModuleInstalled("mediaLibrary")
  const { canRead: canReadMedia, isLoading: loadingMediaPermissions } =
    useResourcePermissions("file")
  const { access: blogAccess, isInstalled: hasBlog } = useBlogAccess()
  const canSeeBlog =
    hasBlog &&
    Boolean(
      blogAccess?.read ||
        blogAccess?.taxonomy ||
        blogAccess?.comments
    )
  const blogRoot = blogAccess?.read
    ? "/blog"
    : blogAccess?.taxonomy
      ? "/blog/categories"
      : "/blog/comments"
  const { canRead: canReadStorefrontPages } =
    useResourcePermissions("storefront_page")

  return [
    {
      icon: <House />,
      label: t("app.nav.main.dashboard"),
      to: "/",
    },
    ...(canReadOrders
      ? [
          {
            icon: <ShoppingCart />,
            label: t("orders.domain"),
            to: "/orders",
          },
        ]
      : []),
    ...(canReadProducts
      ? [
          {
            icon: <ShoppingBag />,
            label: t("products.domain"),
            to: "/products",
            items: [
              ...(canReadProductCollections
                ? [
                    {
                      label: t("collections.domain"),
                      to: "/collections",
                    },
                  ]
                : []),
              ...(canReadProductCategories
                ? [
                    {
                      label: t("categories.domain"),
                      to: "/categories",
                    },
                  ]
                : []),
              ...(canReadProductTags
                ? [
                    {
                      label: t("productTags.domain"),
                      to: "/settings/product-tags",
                    },
                  ]
                : []),
              ...(canReadProductOptions
                ? [
                    {
                      label: t("productOptions.domain"),
                      to: "/product-options",
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(canReadBrands
      ? [{ icon: <BadgeCheck />, label: t("brands.domain"), to: "/brands" }]
      : []),
    ...(canReadReviews
      ? [{ icon: <ChatBubble />, label: t("reviews.domain"), to: "/reviews" }]
      : []),
    ...(hasMedia && canReadMedia && !loadingMediaPermissions
      ? [{ icon: <Images />, label: t("mediaLibrary.domain"), to: "/media" }]
      : []),
    ...(canSeeBlog
      ? [
          {
            icon: <Newspaper />,
            label: t("blog.domain"),
            to: blogRoot,
            items: [
              ...(blogAccess?.read || blogAccess?.taxonomy
                ? [
                    { label: t("blog.categories"), to: "/blog/categories" },
                    { label: t("blog.tags"), to: "/blog/tags" },
                  ]
                : []),
              ...(blogAccess?.comments
                ? [{ label: t("blog.comments"), to: "/blog/comments" }]
                : []),
            ],
          },
        ]
      : []),
    ...(canReadStorefrontPages
      ? [
          {
            icon: <BuildingStorefront />,
            label: t("storefrontPages.domain"),
            to: "/storefront-pages",
            items: [
              {
                label: t("storefrontPages.colors"),
                to: "/storefront-pages/colors",
              },
            ],
          },
        ]
      : []),
    ...(canReadInventory
      ? [
          {
            icon: <ArchiveBox />,
            label: t("inventory.domain"),
            to: "/inventory",
            items: [
              ...(canReadReservations
                ? [
                    {
                      label: t("reservations.domain"),
                      to: "/reservations",
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(canReadCustomers
      ? [
          {
            icon: <Users />,
            label: t("customers.domain"),
            to: "/customers",
            items: [
              ...(canReadCustomerGroups
                ? [
                    {
                      label: t("customerGroups.domain"),
                      to: "/customer-groups",
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(canReadOrders && canReadPromotions
      ? [
          {
            icon: <ChartBar />,
            label: t("marketingReports.domain"),
            to: "/marketing-reports",
          },
        ]
      : []),
    ...(canReadPromotions
      ? [
          {
            icon: <ReceiptPercent />,
            label: t("promotions.domain"),
            to: "/promotions",
            items: [
              ...(canReadCampaigns
                ? [
                    {
                      label: t("campaigns.domain"),
                      to: "/campaigns",
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(canReadPriceLists
      ? [
          {
            icon: <CurrencyDollar />,
            label: t("priceLists.domain"),
            to: "/price-lists",
          },
        ]
      : []),
  ]
}

const Searchbar = () => {
  const { t } = useTranslation()
  const { toggleSearch } = useSearch()

  return (
    <div className="px-2.5 pt-1 pb-2">
      <button
        type="button"
        onClick={toggleSearch}
        className={clx(
          "flex w-full items-center gap-x-2 rounded-[3px] border border-[#3c434a] bg-[#2c3338] px-2.5 py-1.5 text-[12px] text-[#c3c4c7] outline-hidden transition-colors",
          "hover:border-[#50575e] hover:text-white",
          "focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
        )}
      >
        <MagnifyingGlass className="size-3.5 shrink-0 text-[#a7aaad]" />
        <span className="flex-1 truncate text-start">
          {t("app.search.label")}
        </span>
        <span className="text-[10px] text-[#8c8f94]">⌘K</span>
      </button>
    </div>
  )
}

/**
 * The customizable nav. Every top-level route (core and extensions) is
 * fed to the `LayoutComposer` as its own entry, so each can be reordered/hidden
 * (and its children reordered) independently in edit mode.
 */
const SidebarRoutes = () => {
  const coreRoutes = useCoreRoutes()

  const { getMenu } = useExtension()

  const menuItems = usePermittedNavItems(getMenu("coreExtensions"))

  menuItems.forEach((item) => {
    if (item.nested) {
      const route = coreRoutes.find((route) => route.to === item.nested)
      if (route) {
        route.items = [...(route.items ?? []), item]
      }
    }
  })

  const extensionItems = menuItems.filter((item) => !item.nested)

  return (
    <nav className="py-2">
      <LayoutComposer
        widgetsZonePrefix="sidebar"
        preferredLayoutId={CORE_LAYOUT_IDS.SINGLE_COLUMN}
        hasOutlet={false}
        disableWidgets
        customizeId={CUSTOMIZE_IDS.MAIN_SIDEBAR}
        controlSize="small"
        layoutProps={{
          className: "gap-y-0.5",
        }}
        sections={{
          main: (
            <>
              <LayoutComposer.Entry id="Searchbar">
                <Searchbar />
              </LayoutComposer.Entry>
              {coreRoutes.map((route) => (
                <LayoutComposer.Entry id={`nav:${route.to}`} key={route.to}>
                  <NavItem key={route.to} {...route} />
                </LayoutComposer.Entry>
              ))}
              {extensionItems.map((item) => (
                <LayoutComposer.Entry id={`nav:${item.to}`} key={item.to}>
                  <NavItem
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon ? item.icon : <SquaresPlus />}
                    items={item.items}
                    translationNs={item.translationNs}
                    type="extension"
                  />
                </LayoutComposer.Entry>
              ))}
            </>
          ),
        }}
      />
    </nav>
  )
}

const UtilitySection = () => {
  const location = useLocation()
  const { t } = useTranslation()
  const { getWidgets } = useExtension()

  return (
    <div className="wc-sidebar-footer flex flex-col gap-y-1 py-2">
      {getWidgets("sidebar.settings.before").map((Component, i) => {
        return <Component key={i} />
      })}
      <NavItem
        label={t("app.nav.settings.header")}
        to="/settings"
        from={location.pathname}
        icon={<CogSixTooth />}
      />
    </div>
  )
}
