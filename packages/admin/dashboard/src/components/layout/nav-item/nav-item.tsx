import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { DotsSix, Eye, EyeSlash } from "@medusajs/icons"
import { IconButton, Kbd, Text, clx } from "@medusajs/ui"
import { Collapsible as RadixCollapsible } from "radix-ui"
import {
  PropsWithChildren,
  ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react"
import { useTranslation } from "react-i18next"
import { NavLink, To, useLocation } from "react-router-dom"
import { useDocumentDirection } from "../../../hooks/use-document-direction"
import { useLayoutEdit } from "../../../hooks/use-layout-edit"
import { useGlobalShortcuts } from "../../../providers/keybind-provider/hooks"
import { ConditionalTooltip } from "../../common/conditional-tooltip"
import type { Permission } from "../../../lib/permissions"

type ItemType = "core" | "extension" | "setting"

type NestedItemProps = {
  label: string
  to: string
  translationNs?: string
  /**
   * The permissions the user must all hold to see the item.
   */
  permissions?: Permission[]
}

export type INavItem = {
  icon?: ReactNode
  label: string
  to: string
  items?: NestedItemProps[]
  type?: ItemType
  from?: string
  nested?: string
  translationNs?: string
  /**
   * Optional WooCommerce-style numeric counter pill (e.g. pending orders/reviews).
   */
  badge?: number
  /**
   * The permissions the user must all hold to see the item.
   */
  permissions?: Permission[]
}

const BASE_NAV_LINK_CLASSES =
  "wc-sidebar-link flex w-full items-center gap-x-2.5 py-2 ps-2.5 pe-3 text-[13px] outline-hidden focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
const NESTED_NAV_LINK_CLASSES =
  "wc-sidebar-sublink flex w-full items-center py-1.5 ps-9 pe-3 text-[12.5px] outline-hidden focus-visible:ring-1 focus-visible:ring-[var(--wc-adminbar-accent)]"
const SETTING_NAV_LINK_CLASSES = "ps-4 py-1.5 text-[12.5px]"

// Prefix match that respects path-segment boundaries, so that a route like
// "/inventory-sources" is not considered a match for "/inventory". This keeps
// nested-route highlighting (e.g. "/inventory/123") while avoiding false
// positives for sibling routes that merely share a string prefix.
// Root "/" only matches strictly so Dashboard doesn't stay active everywhere.
const isPathActive = (pathname: string, to: string) => {
  if (to === "/") {
    return pathname === "/"
  }

  return pathname === to || pathname.startsWith(to + "/")
}

const getIsOpen = (
  to: string,
  items: NestedItemProps[] | undefined,
  pathname: string
) => {
  return [to, ...(items?.map((i) => i.to) ?? [])].some((p) =>
    isPathActive(pathname, p)
  )
}

const NavItemTooltip = ({
  to,
  children,
}: PropsWithChildren<{ to: string }>) => {
  const { t } = useTranslation()
  const direction = useDocumentDirection()
  const globalShortcuts = useGlobalShortcuts()
  const shortcut = globalShortcuts.find((s) => s.to === to)

  return (
    <ConditionalTooltip
      showTooltip={!!shortcut}
      maxWidth={9999} // Don't limit the width of the tooltip
      content={
        <div className="txt-compact-xsmall flex h-5 items-center justify-between gap-x-2 whitespace-nowrap">
          <span>{shortcut?.label}</span>
          <div className="flex items-center gap-x-1">
            {shortcut?.keys.Mac?.map((key, index) => (
              <div className="flex items-center gap-x-1" key={index}>
                <Kbd key={key}>{key}</Kbd>
                {index < (shortcut.keys.Mac?.length || 0) - 1 && (
                  <span className="txt-compact-xsmall text-ui-fg-muted">
                    {t("app.keyboardShortcuts.then")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      }
      side={direction === "rtl" ? "left" : "right"}
      delayDuration={1500}
    >
      <div className="w-full">{children}</div>
    </ConditionalTooltip>
  )
}

type SubItemLinkProps = {
  item: NestedItemProps
  isSetting: boolean
  isActive: boolean
  getLinkTarget: (target: string) => To
}

const SubItemLink = ({
  item,
  isSetting,
  isActive,
  getLinkTarget,
}: SubItemLinkProps) => {
  const { t } = useTranslation(item.translationNs as any)
  const itemLabel: string = item.translationNs ? t(item.label) : item.label

  return (
    <NavItemTooltip to={item.to}>
      <NavLink
        to={getLinkTarget(item.to)}
        end
        data-active={isActive ? "true" : "false"}
        className={clx(NESTED_NAV_LINK_CLASSES, {
          [SETTING_NAV_LINK_CLASSES]: isSetting,
        })}
      >
        <Text size="small" leading="compact" className="text-current">
          {itemLabel}
        </Text>
      </NavLink>
    </NavItemTooltip>
  )
}

const NavItemSubItem = (props: SubItemLinkProps) => {
  return (
    <li className="flex min-h-8 items-center">
      <SubItemLink {...props} />
    </li>
  )
}

const SortableSubItem = ({
  id,
  hidden,
  onToggleHidden,
  ...props
}: SubItemLinkProps & {
  id: string
  hidden: boolean
  onToggleHidden: () => void
}) => {
  const { t } = useTranslation()
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={clx(
        "flex min-h-8 items-center gap-x-1 ps-1",
        isDragging && "opacity-50"
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none rounded-sm p-0.5 text-[#a7aaad] focus:outline-hidden [&>svg]:h-3.5 [&>svg]:w-3.5"
        {...attributes}
        {...listeners}
        aria-label={t("layout.dragToReorder")}
      >
        <DotsSix />
      </button>
      <IconButton
        size="2xsmall"
        variant="transparent"
        onClick={onToggleHidden}
        aria-label={hidden ? t("actions.show") : t("actions.hide")}
        className="h-3.5 w-3.5 p-0.5 text-[#a7aaad]"
      >
        {hidden ? <EyeSlash /> : <Eye />}
      </IconButton>
      <div className={clx("min-w-0 flex-1", hidden && "opacity-30 grayscale")}>
        <SubItemLink {...props} />
      </div>
    </li>
  )
}

/**
 * Renders a route's nested children, applying the saved order. In layout edit
 * mode they become a self-contained vertical sortable (its own `DndContext`, so
 * it doesn't interfere with the composer's entry-level drag), scoped to this
 * route — child ids embed the parent path, so moves never cross routes.
 */
const NavSubItems = ({
  parentTo,
  items,
  isSetting,
  pathname,
  getLinkTarget,
}: {
  parentTo: string
  items: NestedItemProps[]
  isSetting: boolean
  pathname: string
  getLinkTarget: SubItemLinkProps["getLinkTarget"]
}) => {
  const { editMode, orderChildren, setChildrenOrder, isHidden, toggleHidden } =
    useLayoutEdit()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  )
  const childId = useCallback(
    (to: string) => `nav-child:${parentTo}:${to}`,
    [parentTo]
  )

  const ordered = orderChildren(items, (it) => childId(it.to))

  if (!editMode) {
    return (
      <>
        {ordered
          .filter((item) => !isHidden(childId(item.to)))
          .map((item) => (
            <NavItemSubItem
              key={item.to}
              item={item}
              isSetting={isSetting}
              isActive={isPathActive(pathname, item.to)}
              getLinkTarget={getLinkTarget}
            />
          ))}
      </>
    )
  }

  const ids = ordered.map((it) => childId(it.to))

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }
    const oldIndex = ids.indexOf(active.id as string)
    const newIndex = ids.indexOf(over.id as string)
    if (oldIndex < 0 || newIndex < 0) {
      return
    }
    setChildrenOrder(arrayMove(ids, oldIndex, newIndex))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {ordered.map((item) => (
          <SortableSubItem
            key={item.to}
            id={childId(item.to)}
            item={item}
            isSetting={isSetting}
            isActive={isPathActive(pathname, item.to)}
            hidden={isHidden(childId(item.to))}
            onToggleHidden={() => toggleHidden(childId(item.to))}
            getLinkTarget={getLinkTarget}
          />
        ))}
      </SortableContext>
    </DndContext>
  )
}

export const NavItem = ({
  icon,
  label,
  to,
  items,
  type = "core",
  from,
  translationNs,
  badge,
}: INavItem) => {
  const { t } = useTranslation(translationNs as any)
  const { pathname, search } = useLocation()
  const [open, setOpen] = useState(getIsOpen(to, items, pathname))
  // While the layout is being edited, force the nested list open so every
  // route's children are visible and reorderable, not just the active route's.
  const { editMode } = useLayoutEdit()

  // Use translation if translationNs is provided, otherwise use label as-is
  const displayLabel: string = translationNs ? t(label) : label

  useEffect(() => {
    setOpen(getIsOpen(to, items, pathname))
  }, [pathname, to, items])

  const getLinkTarget = useCallback(
    (target: string) => {
      if (pathname === target && search) {
        return { pathname: target, search }
      }

      return target
    },
    [pathname, search]
  )

  const isSetting = type === "setting"
  const isChildActive = !!items?.some((item) => isPathActive(pathname, item.to))
  const isSelfActive = isPathActive(pathname, to)
  const isParentHighlighted = !editMode && (isSelfActive || isChildActive)
  const hasChildren = !!items && items.length > 0

  return (
    <div className="w-full">
      <NavItemTooltip to={to}>
        <NavLink
          to={getLinkTarget(to)}
          end={to === "/" || items?.some((i) => i.to === pathname)}
          state={
            from
              ? {
                  from,
                }
              : undefined
          }
          data-active={isParentHighlighted ? "true" : "false"}
          className={clx(BASE_NAV_LINK_CLASSES, {
            [SETTING_NAV_LINK_CLASSES]: isSetting,
            "max-lg:hidden": hasChildren,
          })}
        >
          {type !== "setting" && (
            <div className="flex size-5 shrink-0 items-center justify-center">
              <Icon icon={icon} type={type} />
            </div>
          )}
          <Text
            size="small"
            weight={isParentHighlighted ? "plus" : "regular"}
            leading="compact"
            className="flex-1 truncate text-current"
          >
            {displayLabel}
          </Text>
          {typeof badge === "number" && badge > 0 && (
            <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#d63638] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
              {badge}
            </span>
          )}
        </NavLink>
      </NavItemTooltip>
      {hasChildren && (
        <RadixCollapsible.Root open={editMode || open} onOpenChange={setOpen}>
          <RadixCollapsible.Trigger
            data-active={isParentHighlighted ? "true" : "false"}
            className={clx(
              BASE_NAV_LINK_CLASSES,
              "lg:hidden",
              { [SETTING_NAV_LINK_CLASSES]: isSetting }
            )}
          >
            <div className="flex size-5 shrink-0 items-center justify-center">
              <Icon icon={icon} type={type} />
            </div>
            <Text
              size="small"
              weight={isParentHighlighted ? "plus" : "regular"}
              leading="compact"
              className="flex-1 truncate text-start text-current"
            >
              {displayLabel}
            </Text>
            {typeof badge === "number" && badge > 0 && (
              <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#d63638] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
                {badge}
              </span>
            )}
          </RadixCollapsible.Trigger>
          <RadixCollapsible.Content>
            <div className="wc-sidebar-submenu py-1">
              <ul className="flex flex-col">
                <li className="flex min-h-8 w-full items-center lg:hidden">
                  <NavItemTooltip to={to}>
                    <NavLink
                      to={getLinkTarget(to)}
                      end
                      data-active={isSelfActive ? "true" : "false"}
                      className={clx(NESTED_NAV_LINK_CLASSES, {
                        [SETTING_NAV_LINK_CLASSES]: isSetting,
                      })}
                    >
                      <Text size="small" leading="compact" className="text-current">
                        {displayLabel}
                      </Text>
                    </NavLink>
                  </NavItemTooltip>
                </li>
                <NavSubItems
                  parentTo={to}
                  items={items}
                  isSetting={isSetting}
                  pathname={pathname}
                  getLinkTarget={getLinkTarget}
                />
              </ul>
            </div>
          </RadixCollapsible.Content>
        </RadixCollapsible.Root>
      )}
    </div>
  )
}

const Icon = ({ icon, type }: { icon?: ReactNode; type: ItemType }) => {
  if (!icon) {
    return null
  }

  return type === "extension" ? (
    <div className="flex h-4 w-4 items-center justify-center rounded-[3px] bg-white/10">
      <div className="h-[14px] w-[14px] overflow-hidden rounded-xs">{icon}</div>
    </div>
  ) : (
    icon
  )
}
