import { CORE_LAYOUT_IDS } from "@medusajs/admin-shared"
import type { StoreTypes } from "@medusajs/types"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  Text,
  toast,
} from "@medusajs/ui"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate } from "react-router-dom"
import { PermissionGuard } from "../../../components/common/permission-guard"
import { LayoutComposer } from "../../../components/layout-composer"
import {
  useCreateStorefrontPage,
  useStorefrontPages,
} from "../../../hooks/api/storefront-pages"
import { useResourcePermissions } from "../../../hooks/use-resource-permissions"
import {
  PAGE_TYPES,
  PUBLICATION_STATUS,
  pagePath,
  publicationStatus,
} from "../editorial"

const GROUPS = {
  pages: "صفحه‌ها",
  global: "محتوای سراسری",
  template: "قالب‌ها",
} as const

const PAGE_GROUP_TYPES: StoreTypes.StorefrontPageType[] = [
  "home",
  "landing",
  "content",
]

const StorefrontPageListSection = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { canRead, isLoading } = useResourcePermissions("storefront_page")
  const [search, setSearch] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const [group, setGroup] = useState<keyof typeof GROUPS>("pages")
  const [slug, setSlug] = useState("")
  const [title, setTitle] = useState("")
  const [subtitle, setSubtitle] = useState("")
  const [pageType, setPageType] =
    useState<StoreTypes.StorefrontPageType>("landing")

  const {
    storefront_pages = [],
    isPending,
    isError,
    error,
  } = useStorefrontPages(
    {
      limit: 100,
      page_type: group === "pages" ? PAGE_GROUP_TYPES : group,
      q: group === "pages" ? search || undefined : undefined,
    },
    { enabled: !isLoading && canRead }
  )

  const createPage = useCreateStorefrontPage()

  if (isError) {
    throw error
  }

  const existingSlugs = new Set(storefront_pages.map((page) => page.slug))
  const fixedSlug = pageType === "home" || pageType === "global"
  const canCreateInGroup =
    !isPending &&
    (group === "pages" || (group === "global" && !existingSlugs.has("global")))

  const openCreate = () => {
    setPageType(group === "global" ? "global" : "landing")
    setSlug(group === "global" ? "global" : "")
    setTitle(group === "global" ? PAGE_TYPES.global : "")
    setSubtitle("")
    setCreateOpen(true)
  }

  const handleCreate = () => {
    const normalizedSlug = slug.trim().toLowerCase()
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug) || !title.trim()) {
      toast.error("عنوان و شناسهٔ معتبر لازم است.")
      return
    }
    createPage.mutate(
      {
        slug: normalizedSlug,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        page_type: pageType,
      },
      {
        onSuccess: ({ storefront_page }) => {
          toast.success(t("storefrontPages.created"))
          setCreateOpen(false)
          setSlug("")
          setTitle("")
          setSubtitle("")
          navigate(`/storefront-pages/${storefront_page.id}`)
        },
        onError: (err) => toast.error(err.message),
      }
    )
  }

  if (createOpen) {
    return (
      <div className="mx-auto flex w-full max-w-[920px] flex-col">
        <div className="wc-metabox overflow-hidden">
          <div className="wc-route-page-header flex flex-wrap items-center gap-3 border-b border-ui-border-base bg-ui-bg-base px-5 py-4 sm:px-6">
            <Button
              variant="secondary"
              size="small"
              onClick={() => setCreateOpen(false)}
            >
              بازگشت
            </Button>
            <Heading level="h1" className="text-[18px] font-bold">
              ایجاد پیش‌نویس جدید
            </Heading>
          </div>
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <Label htmlFor="new-storefront-slug" size="small">
                شناسه
              </Label>
              <Input
                id="new-storefront-slug"
                dir="ltr"
                value={slug}
                disabled={fixedSlug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="jackets"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="new-storefront-title" size="small">
                عنوان
              </Label>
              <Input
                id="new-storefront-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="کاپشن و پالتو"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="new-storefront-subtitle" size="small">
                زیرعنوان
              </Label>
              <Input
                id="new-storefront-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>
            {group === "pages" && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="new-storefront-type" size="small">
                  نوع صفحه
                </Label>
                <Select
                  value={pageType}
                  onValueChange={(v) => {
                    setSlug(
                      v === "home" ? "home" : pageType === "home" ? "" : slug
                    )
                    setPageType(v as StoreTypes.StorefrontPageType)
                  }}
                >
                  <Select.Trigger id="new-storefront-type">
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {PAGE_GROUP_TYPES.map((type) => (
                      <Select.Item key={type} value={type}>
                        {PAGE_TYPES[type]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            )}
          </div>
          <div className="wc-route-page-footer flex items-center justify-end gap-2 border-t border-ui-border-base bg-ui-bg-base px-5 py-3 sm:px-6">
            <Button
              variant="secondary"
              size="small"
              onClick={() => setCreateOpen(false)}
            >
              {t("actions.cancel")}
            </Button>
            <Button
              size="small"
              isLoading={createPage.isPending}
              onClick={handleCreate}
            >
              {t("actions.create")}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Container className="divide-y p-0" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading>{t("storefrontPages.domain")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            ویرایش پیش‌نویس، پیش‌نمایش خصوصی و انتشار محتوای فروشگاه.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {group === "pages" && (
            <Input
              type="search"
              size="small"
              aria-label="جست‌وجوی صفحه‌ها"
              placeholder="جست‌وجوی صفحه‌ها"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-48"
            />
          )}
          <Button size="small" variant="secondary" asChild>
            <Link to="/storefront-pages/colors">
              {t("storefrontPages.colors")}
            </Link>
          </Button>
          {group !== "template" && (
            <PermissionGuard permission="storefront_page:create">
              <Button
                size="small"
                onClick={openCreate}
                disabled={!canCreateInGroup}
              >
                ایجاد پیش‌نویس
              </Button>
            </PermissionGuard>
          )}
        </div>
      </div>

      <div
        className="flex flex-wrap gap-2 px-6 py-3"
        role="group"
        aria-label="نوع محتوا"
      >
        {Object.entries(GROUPS).map(([key, label]) => (
          <Button
            key={key}
            size="small"
            aria-pressed={group === key}
            variant={group === key ? "secondary" : "transparent"}
            onClick={() => setGroup(key as keyof typeof GROUPS)}
          >
            {label}
          </Button>
        ))}
      </div>

      {isPending || !storefront_pages.length ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-8">
          {isPending ? "در حال بارگیری…" : "هنوز رکوردی در این گروه نیست."}
        </Text>
      ) : (
        <ul className="divide-y">
          {storefront_pages.map((page) => {
            const { color, label } = PUBLICATION_STATUS[publicationStatus(page)]
            return (
              <li key={page.id}>
                <Link
                  to={`/storefront-pages/${page.id}`}
                  className="hover:bg-ui-bg-base-hover flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
                >
                  <div className="min-w-0">
                    <Text size="small" weight="plus">
                      {page.title}
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      <bdi>{pagePath(page)}</bdi> · {page.sections?.length ?? 0}{" "}
                      بخش
                    </Text>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge size="2xsmall" color="blue">
                      {PAGE_TYPES[page.page_type]}
                    </Badge>
                    <Badge size="2xsmall" color={color}>
                      {label}
                    </Badge>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Container>
  )
}

export const StorefrontPageList = () => (
  <LayoutComposer
    widgetsZonePrefix="storefront_page.list"
    preferredLayoutId={CORE_LAYOUT_IDS.SINGLE_COLUMN}
    disableWidgets
    sections={{
      main: (
        <LayoutComposer.Entry id="StorefrontPageListSection">
          <StorefrontPageListSection />
        </LayoutComposer.Entry>
      ),
    }}
  />
)
