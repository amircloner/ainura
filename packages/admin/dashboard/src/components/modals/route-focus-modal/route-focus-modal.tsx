import { clx } from "@medusajs/ui"
import { PropsWithChildren, useCallback, useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Path, useNavigate } from "react-router-dom"
import { useStateAwareTo } from "../hooks/use-state-aware-to"
import { RouteModalForm } from "../route-modal-form"
import { useRouteModal } from "../route-modal-provider"
import { RouteModalProvider } from "../route-modal-provider/route-provider"
import {
  RoutePageBody,
  RoutePageClose,
  RoutePageDescription,
  RoutePageFooter,
  RoutePageHeader,
  RoutePageInstanceContext,
  RoutePageTitle,
  useRegisterRoutePage,
} from "../route-page-provider"
import { StackedModalProvider } from "../stacked-modal-provider"

type RouteFocusModalProps = PropsWithChildren<{
  prev?: string | Partial<Path> | number
}>

const Root = ({ prev = "..", children }: RouteFocusModalProps) => {
  const navigate = useNavigate()
  const portalTarget = useRegisterRoutePage()
  const [stackedModalOpen, onStackedModalOpen] = useState(false)

  const to: string | Partial<Path> | number = useStateAwareTo(prev)

  useEffect(() => {
    return () => {
      onStackedModalOpen(false)
    }
  }, [])

  const handleClose = useCallback(() => {
    document.body.style.pointerEvents = "auto"
    if (typeof to === "number") {
      navigate(to)
    } else {
      navigate(to, { replace: true })
    }
  }, [navigate, to])

  const pageTree = (
    <RouteModalProvider prev={to}>
      <StackedModalProvider onOpenChange={onStackedModalOpen}>
        <RoutePageInstanceContext.Provider
          value={{ onClose: handleClose, variant: "focus" }}
        >
          <Content stackedModalOpen={stackedModalOpen} onClose={handleClose}>
            {children}
          </Content>
        </RoutePageInstanceContext.Provider>
      </StackedModalProvider>
    </RouteModalProvider>
  )

  if (portalTarget) {
    return createPortal(pageTree, portalTarget)
  }

  return pageTree
}

type ContentProps = PropsWithChildren<{
  stackedModalOpen: boolean
  onClose: () => void
}>

const Content = ({ stackedModalOpen, onClose, children }: ContentProps) => {
  const { __internal } = useRouteModal()
  const shouldCloseOnEscape = __internal.closeOnEscape && !stackedModalOpen

  useEffect(() => {
    if (!shouldCloseOnEscape) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return
      }

      onClose()
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [shouldCloseOnEscape, onClose])

  return (
    <section
      className={clx(
        "wc-route-page wc-route-page--focus flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-ui-bg-base",
        stackedModalOpen && "pointer-events-none opacity-60"
      )}
    >
      {children}
    </section>
  )
}

const Header = RoutePageHeader
const Title = RoutePageTitle
const Description = RoutePageDescription
const Footer = RoutePageFooter
const Body = RoutePageBody
const Close = RoutePageClose
const Form = RouteModalForm

/**
 * WordPress-style full-page editor replacing Medusa's popup focus modal.
 * Renders inside the Shell main canvas slot so the admin topbar and sidebar
 * remain visible while the underlying list/detail view is hidden.
 */
type RouteFocusModalComponent = typeof Root & {
  Header: typeof RoutePageHeader
  Title: typeof RoutePageTitle
  Body: typeof RoutePageBody
  Description: typeof RoutePageDescription
  Footer: typeof RoutePageFooter
  Close: typeof RoutePageClose
  Form: typeof RouteModalForm
}

export const RouteFocusModal: RouteFocusModalComponent = Object.assign(Root, {
  Header,
  Title,
  Body,
  Description,
  Footer,
  Close,
  Form,
})
