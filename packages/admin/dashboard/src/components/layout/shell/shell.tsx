import {
  BuildingStorefront,
  House,
  MagnifyingGlass,
  PlusMini,
  SidebarLeft,
  TriangleRightMini,
  XMark,
} from "@medusajs/icons"
import { CORE_LAYOUT_IDS } from "@medusajs/admin-shared"
import { DropdownMenu, IconButton, clx } from "@medusajs/ui"
import { AnimatePresence } from "motion/react"
import { Dialog as RadixDialog } from "radix-ui"
import { PropsWithChildren, ReactNode, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  Link,
  Outlet,
  UIMatch,
  useLocation,
  useMatches,
  useNavigation,
} from "react-router-dom"

import { useStore } from "../../../hooks/api/store"
import { useDocumentDirection } from "../../../hooks/use-document-direction"
import { DocumentTitle } from "../../../hooks/use-document-title"
import {
  useOrderPermissions,
  useProductCategoryPermissions,
  useProductPermissions,
  usePromotionPermissions,
  useResourcePermissions,
} from "../../../hooks/use-resource-permissions"
import { KeybindProvider } from "../../../providers/keybind-provider"
import { useGlobalShortcuts } from "../../../providers/keybind-provider/hooks"
import {
  LayoutCustomizerHostProvider,
  LayoutCustomizerSlot,
} from "../../../providers/customizer-host-provider/customizer-host-provider"
import { useSearch } from "../../../providers/search-provider"
import { useSidebar } from "../../../providers/sidebar-provider"
import { ProgressBar } from "../../common/progress-bar"
import { CustomizerMenu, LayoutComposer } from "../../layout-composer"
import {
  CUSTOMIZE_IDS,
  LAYOUT_CONTROLS_LOCATION,
} from "../../layout-composer/constants"
import { Notifications } from "../notifications"
import { UserMenu } from "../user-menu"
import {
  RoutePageProvider,
  useRoutePageRegistry,
} from "../../modals/route-page-provider"
import { useRememberedSearch } from "./use-remembered-search"

const DEFAULT_STOREFRONT_URL = "http://localhost:8000"

const resolveStorefrontUrl = () => {
  if (typeof __STOREFRONT_URL__ === "string" && __STOREFRONT_URL__.trim()) {
    return __STOREFRONT_URL__.trim()
  }

  return DEFAULT_STOREFRONT_URL
}

export const Shell = ({ children }: PropsWithChildren) => {
  const globalShortcuts = useGlobalShortcuts()
  const navigation = useNavigation()

  const loading = navigation.state === "loading"

  return (
    <KeybindProvider shortcuts={globalShortcuts}>
      <DocumentTitle />
      <LayoutCustomizerHostProvider>
        <RoutePageProvider>
          <ShellFrame loading={loading}>{children}</ShellFrame>
        </RoutePageProvider>
      </LayoutCustomizerHostProvider>
    </KeybindProvider>
  )
}

const ShellFrame = ({
  loading,
  children,
}: PropsWithChildren<{ loading: boolean }>) => {
  const routePage = useRoutePageRegistry()
  const hasRoutePage = Boolean(routePage?.hasRoutePage)

  return (
    <div className="relative flex h-screen flex-col overflow-hidden">
      <NavigationBar loading={loading} />
      <AdminTopBar />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <MobileSidebarContainer>{children}</MobileSidebarContainer>
        <DesktopSidebarContainer>{children}</DesktopSidebarContainer>
        <div
          className="wc-main-canvas flex min-w-0 flex-1 flex-col overflow-auto"
          data-route-page-open={hasRoutePage ? "true" : "false"}
        >
          <BreadcrumbBar />
          <div
            ref={routePage?.setPortalTarget}
            className={clx(
              "wc-route-page-slot w-full flex-1",
              hasRoutePage ? "flex min-h-0 flex-col" : "hidden"
            )}
          />
          <main
            className={clx(
              "flex w-full flex-1 flex-col items-center transition-opacity delay-200 duration-200",
              {
                "opacity-25": loading,
                hidden: hasRoutePage,
              }
            )}
          >
            <Gutter>
              <Outlet />
            </Gutter>
          </main>
        </div>
      </div>
    </div>
  )
}

const NavigationBar = ({ loading }: { loading: boolean }) => {
  const [showBar, setShowBar] = useState(false)

  /**
   * If the loading state is true, we want to show the bar after a short delay.
   * The delay is used to prevent the bar from flashing on quick navigations.
   */
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>

    if (loading) {
      timeout = setTimeout(() => {
        setShowBar(true)
      }, 200)
    } else {
      setShowBar(false)
    }

    return () => {
      clearTimeout(timeout)
    }
  }, [loading])

  return (
    <div className="fixed inset-x-0 top-0 z-50 h-0.5">
      <AnimatePresence>{showBar ? <ProgressBar /> : null}</AnimatePresence>
    </div>
  )
}

const Gutter = ({ children }: PropsWithChildren) => {
  return (
    <div className="flex w-full max-w-[1480px] flex-col gap-y-3 px-4 py-4 sm:px-6 sm:py-5">
      {children}
    </div>
  )
}

const TRAILING_SEGMENT_LABELS: Record<string, string> = {
  create: "actions.create",
  edit: "actions.edit",
  import: "actions.import",
  export: "actions.export",
  metadata: "fields.metadata",
  media: "products.media.label",
  attributes: "products.attributes",
  organization: "products.organization.header",
  variants: "products.variants.header",
  prices: "fields.price",
  permissions: "policies.domain",
  countries: "fields.countries",
  "sales-channels": "salesChannels.domain",
  "edit-variant": "actions.edit",
  "add-users": "users.domain",
  "manage-items": "inventory.domain",
  colors: "storefrontPages.colors",
  stock: "inventory.domain",
}

const useTrailingBreadcrumbLabel = (
  matches: UIMatch<
    unknown,
    { breadcrumb?: (match?: UIMatch) => string | ReactNode }
  >[],
  pathname: string
): string | undefined => {
  const { t } = useTranslation()
  const deepestMatch = matches[matches.length - 1]
  if (!deepestMatch || deepestMatch.handle?.breadcrumb) {
    return undefined
  }

  const segments = pathname.split("/").filter(Boolean)
  const lastSegment = segments[segments.length - 1]
  if (!lastSegment) {
    return undefined
  }

  const key = TRAILING_SEGMENT_LABELS[lastSegment]
  if (!key) {
    return undefined
  }

  const translated = t(key as any)
  return typeof translated === "string" && translated !== key
    ? translated
    : undefined
}

export const Breadcrumbs = ({
  fallbackTrailingLabel,
}: {
  fallbackTrailingLabel?: string
} = {}) => {
  const withRememberedSearch = useRememberedSearch()
  const matches = useMatches() as unknown as UIMatch<
    unknown,
    {
      breadcrumb?: (match?: UIMatch) => string | ReactNode
    }
  >[]

  const baseCrumbs = matches
    .filter((match) => match.handle?.breadcrumb)
    .map((match) => {
      const handle = match.handle

      let label: string | ReactNode | undefined = undefined

      try {
        label = handle.breadcrumb?.(match)
      } catch (error) {
        // noop
      }

      if (!label) {
        return null
      }

      return {
        label: label,
        path: match.pathname,
      }
    })
    .filter(Boolean) as { label: string | ReactNode; path: string }[]

  const deepestMatch = matches[matches.length - 1]
  const crumbs =
    fallbackTrailingLabel && deepestMatch && !deepestMatch.handle?.breadcrumb
      ? [
          ...baseCrumbs,
          {
            label: fallbackTrailingLabel,
            path: deepestMatch.pathname,
          },
        ]
      : baseCrumbs

  if (crumbs.length === 0) {
    return null
  }

  return (
    <ol
      className={clx(
        "txt-compact-small-plus flex flex-wrap select-none items-center text-ui-fg-muted"
      )}
    >
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1

        return (
          <li key={index} className={clx("flex min-w-0 items-center")}>
            {!isLast ? (
              <Link
                className="truncate transition-fg hover:text-ui-fg-interactive"
                to={withRememberedSearch(crumb.path)}
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="truncate font-semibold text-ui-fg-base">
                {crumb.label}
              </span>
            )}
            {!isLast && (
              <span className="mx-1.5 shrink-0 text-ui-fg-muted">
                <TriangleRightMini className="rtl:rotate-180" />
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

const BreadcrumbBar = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const matches = useMatches() as unknown as UIMatch<
    unknown,
    { breadcrumb?: (match?: UIMatch) => string | ReactNode }
  >[]
  const isHomeRoute = location.pathname === "/"
  const fallbackTrailingLabel = useTrailingBreadcrumbLabel(
    matches,
    location.pathname
  )
  const hasRouteCrumbs =
    matches.some((match) => Boolean(match.handle?.breadcrumb)) ||
    Boolean(fallbackTrailingLabel)

  return (
    <nav
      aria-label={t("app.nav.accessibility.title")}
      className="sticky top-0 z-20 flex min-h-10 w-full shrink-0 items-center gap-x-1.5 border-b border-ui-border-base bg-ui-bg-base px-4 py-2 sm:px-6"
    >
      {isHomeRoute ? (
        <span className="txt-compact-small-plus flex items-center gap-x-1.5 font-semibold text-ui-fg-base">
          <House className="size-3.5 text-ui-fg-muted" />
          <span>{t("app.nav.main.dashboard")}</span>
        </span>
      ) : (
        <>
          <Link
            to="/"
            className="txt-compact-small-plus flex shrink-0 items-center gap-x-1.5 text-ui-fg-muted transition-fg hover:text-ui-fg-interactive"
          >
            <House className="size-3.5" />
            <span>{t("app.nav.main.dashboard")}</span>
          </Link>
          {hasRouteCrumbs && (
            <span className="mx-0.5 shrink-0 text-ui-fg-muted">
              <TriangleRightMini className="rtl:rotate-180" />
            </span>
          )}
          <Breadcrumbs fallbackTrailingLabel={fallbackTrailingLabel} />
        </>
      )}
    </nav>
  )
}

const ToggleSidebar = () => {
  const { t } = useTranslation()
  const { toggle } = useSidebar()

  return (
    <div className="flex items-center">
      <IconButton
        className="wc-adminbar-item hidden lg:flex"
        variant="transparent"
        onClick={() => toggle("desktop")}
        size="small"
        aria-label={t("app.nav.accessibility.title")}
      >
        <SidebarLeft className="rtl:rotate-180" />
      </IconButton>
      <IconButton
        className="wc-adminbar-item hidden max-lg:flex"
        variant="transparent"
        onClick={() => toggle("mobile")}
        size="small"
        aria-label={t("app.nav.accessibility.title")}
      >
        <SidebarLeft className="rtl:rotate-180" />
      </IconButton>
    </div>
  )
}

const AdminBarStoreLink = () => {
  const { t } = useTranslation()
  const { store } = useStore()
  const storefrontUrl = resolveStorefrontUrl()
  const storeName = store?.name || t("app.nav.main.store")

  return (
    <div className="flex min-w-0 items-center gap-x-1">
      <Link
        to="/"
        className="wc-adminbar-item flex h-11 min-w-0 items-center gap-x-2 px-2.5 text-[13px] font-semibold"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-[4px] bg-[var(--wc-brand)] text-white">
          <BuildingStorefront className="size-3.5" />
        </span>
        <span className="truncate">{storeName}</span>
      </Link>
      <a
        href={storefrontUrl}
        target="_blank"
        rel="noreferrer"
        className="wc-adminbar-item hidden h-11 items-center gap-x-1.5 px-2.5 text-[12px] font-medium sm:flex"
      >
        <span>{t("app.nav.main.visitStore")}</span>
      </a>
    </div>
  )
}

const QuickCreateMenu = () => {
  const { t } = useTranslation()
  const direction = useDocumentDirection()
  const { canCreate: canCreateProducts } = useProductPermissions()
  const { canCreate: canCreateCategories } = useProductCategoryPermissions()
  const { canCreate: canCreatePromotions } = usePromotionPermissions()
  const { canCreate: canCreateBrands } = useResourcePermissions("product_brand")
  const { canRead: canReadOrders } = useOrderPermissions()
  const { canRead: canReadStorefrontPages } =
    useResourcePermissions("storefront_page")

  const items = [
    ...(canCreateProducts
      ? [{ label: t("products.domain"), to: "/products/create" }]
      : []),
    ...(canCreateCategories
      ? [{ label: t("categories.domain"), to: "/categories/create" }]
      : []),
    ...(canCreateBrands
      ? [{ label: t("brands.domain"), to: "/brands/create" }]
      : []),
    ...(canCreatePromotions
      ? [{ label: t("promotions.domain"), to: "/promotions/create" }]
      : []),
    ...(canReadOrders ? [{ label: t("orders.domain"), to: "/orders" }] : []),
    ...(canReadStorefrontPages
      ? [{ label: t("storefrontPages.domain"), to: "/storefront-pages" }]
      : []),
  ]

  if (items.length === 0) {
    return null
  }

  return (
    <DropdownMenu dir={direction}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="wc-adminbar-item flex h-11 items-center gap-x-1 px-2.5 text-[12px] font-medium outline-hidden focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
        >
          <PlusMini className="size-4" />
          <span className="hidden sm:inline">{t("app.nav.main.newItem")}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="start" className="min-w-[180px]">
        {items.map((item) => (
          <DropdownMenu.Item key={item.to} asChild>
            <Link to={item.to}>{item.label}</Link>
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

const TopBarSearchButton = () => {
  const { t } = useTranslation()
  const { toggleSearch } = useSearch()

  return (
    <button
      type="button"
      onClick={toggleSearch}
      className="wc-adminbar-item flex h-8 items-center gap-x-1.5 rounded-[3px] px-2 text-[12px] outline-hidden focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
      aria-label={t("app.search.label")}
    >
      <MagnifyingGlass className="size-4" />
      <span className="hidden md:inline">{t("app.search.label")}</span>
      <kbd className="hidden rounded-[2px] border border-white/15 px-1 text-[10px] leading-4 text-[var(--wc-adminbar-muted)] md:inline">
        ⌘K
      </kbd>
    </button>
  )
}

const AdminTopBar = () => {
  return (
    <header className="wc-adminbar sticky top-0 z-30 flex h-11 w-full shrink-0 items-center justify-between gap-x-2 px-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-x-0.5 sm:gap-x-1">
        <ToggleSidebar />
        <AdminBarStoreLink />
        <QuickCreateMenu />
      </div>
      <div className="flex shrink-0 items-center gap-x-1 sm:gap-x-2">
        <TopBarSearchButton />
        <CustomizerMenu />
        <LayoutCustomizerSlot location={LAYOUT_CONTROLS_LOCATION} />
        <LayoutComposer
          widgetsZonePrefix="topbar"
          preferredLayoutId={CORE_LAYOUT_IDS.SINGLE_ROW}
          sections={{
            main: (
              <LayoutComposer.Entry id="Notifications">
                <Notifications />
              </LayoutComposer.Entry>
            ),
          }}
          hasOutlet={false}
          customizeId={CUSTOMIZE_IDS.TOPBAR}
          controlSize="xsmall"
        />
        <UserMenu variant="topbar" />
      </div>
    </header>
  )
}

const DesktopSidebarContainer = ({ children }: PropsWithChildren) => {
  const { desktop } = useSidebar()

  return (
    <div
      className={clx("wc-sidebar hidden h-full w-[228px] shrink-0", {
        "lg:flex": desktop,
      })}
    >
      {children}
    </div>
  )
}

const MobileSidebarContainer = ({ children }: PropsWithChildren) => {
  const { t } = useTranslation()
  const { mobile, toggle } = useSidebar()

  return (
    <RadixDialog.Root open={mobile} onOpenChange={() => toggle("mobile")}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay
          className={clx(
            "fixed inset-0 z-40 bg-black/50",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          )}
        />
        <RadixDialog.Content
          className={clx(
            "wc-sidebar fixed inset-y-0 inset-s-0 z-50 flex w-full max-w-[272px] flex-col overflow-hidden border-e shadow-elevation-modal",
            "data-[state=closed]:slide-out-to-start-1/2 data-[state=open]:slide-in-from-start-1/2 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          )}
        >
          <div className="wc-sidebar-header flex h-11 items-center justify-between px-3">
            <span className="text-[13px] font-semibold text-white">
              {t("app.nav.accessibility.title")}
            </span>
            <RadixDialog.Close asChild>
              <IconButton
                size="small"
                variant="transparent"
                className="text-[var(--wc-adminbar-muted)] hover:bg-[var(--wc-adminbar-hover)] hover:text-white"
              >
                <XMark />
              </IconButton>
            </RadixDialog.Close>
            <RadixDialog.Title className="sr-only">
              {t("app.nav.accessibility.title")}
            </RadixDialog.Title>
            <RadixDialog.Description className="sr-only">
              {t("app.nav.accessibility.description")}
            </RadixDialog.Description>
          </div>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
