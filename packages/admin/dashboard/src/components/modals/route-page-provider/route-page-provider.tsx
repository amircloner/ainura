import { ArrowLeftMini } from "@medusajs/icons"
import { clx } from "@medusajs/ui"
import { Slot } from "radix-ui"
import {
  ComponentPropsWithoutRef,
  PropsWithChildren,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react"
import { useTranslation } from "react-i18next"

export type RoutePageVariant = "focus" | "drawer"

type RoutePageRegistryContextValue = {
  portalTarget: HTMLDivElement | null
  setPortalTarget: (node: HTMLDivElement | null) => void
  hasRoutePage: boolean
  register: () => () => void
}

const RoutePageRegistryContext =
  createContext<RoutePageRegistryContextValue | null>(null)

export const RoutePageProvider = ({ children }: PropsWithChildren) => {
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null)
  const [activeCount, setActiveCount] = useState(0)

  const register = useCallback(() => {
    setActiveCount((count) => count + 1)
    return () => {
      setActiveCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const value = useMemo<RoutePageRegistryContextValue>(
    () => ({
      portalTarget,
      setPortalTarget,
      hasRoutePage: activeCount > 0,
      register,
    }),
    [portalTarget, activeCount, register]
  )

  return (
    <RoutePageRegistryContext.Provider value={value}>
      {children}
    </RoutePageRegistryContext.Provider>
  )
}

export const useRoutePageRegistry = () => useContext(RoutePageRegistryContext)

type RoutePageInstanceContextValue = {
  onClose: () => void
  variant: RoutePageVariant
}

export const RoutePageInstanceContext =
  createContext<RoutePageInstanceContextValue | null>(null)

export const useRoutePageInstance = () => useContext(RoutePageInstanceContext)

export const useRegisterRoutePage = () => {
  const registry = useRoutePageRegistry()

  useLayoutEffect(() => {
    if (!registry) {
      return
    }

    return registry.register()
  }, [registry])

  return registry?.portalTarget ?? null
}

type RoutePageCloseProps = ComponentPropsWithoutRef<"button"> & {
  asChild?: boolean
}

export const RoutePageClose = forwardRef<HTMLButtonElement, RoutePageCloseProps>(
  ({ asChild = false, onClick, type = "button", ...props }, ref) => {
    const instance = useRoutePageInstance()
    const Comp = asChild ? Slot.Root : "button"

    return (
      <Comp
        ref={ref}
        {...(!asChild ? { type } : {})}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) {
            instance?.onClose()
          }
        }}
        {...props}
      />
    )
  }
)
RoutePageClose.displayName = "RoutePageClose"

export const RoutePageHeader = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>(({ className, children, ...props }, ref) => {
  const { t } = useTranslation()
  const instance = useRoutePageInstance()
  const isFocus = instance?.variant === "focus"

  return (
    <div
      ref={ref}
      className={clx(
        "wc-route-page-header flex flex-wrap items-center gap-3 border-b border-ui-border-base bg-ui-bg-base",
        isFocus
          ? "sticky top-0 z-20 min-h-[52px] px-4 py-2 sm:px-6"
          : "px-5 py-4 sm:px-6",
        className
      )}
      {...props}
    >
      {instance && (
        <button
          type="button"
          onClick={instance.onClose}
          className="inline-flex h-8 shrink-0 items-center gap-x-1 rounded-[3px] border border-[var(--wc-surface-border-strong)] bg-ui-bg-base px-2.5 text-[12px] font-medium text-ui-fg-subtle outline-hidden transition-colors hover:border-[var(--wc-primary)] hover:text-ui-fg-interactive focus-visible:ring-1 focus-visible:ring-[var(--wc-primary)]"
        >
          <ArrowLeftMini className="size-4 rtl:rotate-180" />
          <span>{t("actions.back")}</span>
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-x-3">{children}</div>
    </div>
  )
})
RoutePageHeader.displayName = "RoutePageHeader"

type RoutePageTitleProps = ComponentPropsWithoutRef<"h1"> & {
  asChild?: boolean
}

export const RoutePageTitle = forwardRef<HTMLHeadingElement, RoutePageTitleProps>(
  ({ asChild = false, className, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "h1"

    return (
      <Comp
        ref={ref}
        className={clx(
          !asChild && "text-[18px] font-bold leading-snug text-ui-fg-base",
          className
        )}
        {...props}
      />
    )
  }
)
RoutePageTitle.displayName = "RoutePageTitle"

type RoutePageDescriptionProps = ComponentPropsWithoutRef<"p"> & {
  asChild?: boolean
}

export const RoutePageDescription = forwardRef<
  HTMLParagraphElement,
  RoutePageDescriptionProps
>(({ asChild = false, className, ...props }, ref) => {
  const Comp = asChild ? Slot.Root : "p"

  return (
    <Comp
      ref={ref}
      className={clx(
        !asChild && "text-[12.5px] leading-relaxed text-ui-fg-subtle",
        className
      )}
      {...props}
    />
  )
})
RoutePageDescription.displayName = "RoutePageDescription"

export const RoutePageBody = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>(({ className, ...props }, ref) => {
  const instance = useRoutePageInstance()
  const isFocus = instance?.variant === "focus"

  return (
    <div
      ref={ref}
      className={clx(
        "wc-route-page-body flex flex-1 flex-col",
        isFocus ? "min-h-0 overflow-y-auto" : "p-5 sm:p-6",
        className
      )}
      {...props}
    />
  )
})
RoutePageBody.displayName = "RoutePageBody"

export const RoutePageFooter = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={clx(
      "wc-route-page-footer sticky bottom-0 z-10 flex items-center justify-end gap-x-2 border-t border-ui-border-base bg-ui-bg-base px-5 py-3 sm:px-6",
      className
    )}
    {...props}
  />
))
RoutePageFooter.displayName = "RoutePageFooter"
