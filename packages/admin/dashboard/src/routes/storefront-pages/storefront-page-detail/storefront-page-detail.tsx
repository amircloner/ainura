import { CORE_LAYOUT_IDS } from "@medusajs/admin-shared"
import { HttpTypes, StoreTypes } from "@medusajs/types"
import {
  Badge,
  Button,
  Container,
  Heading,
  Switch,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui"
import { useIsMutating } from "@tanstack/react-query"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate, useParams } from "react-router-dom"
import { PermissionGuard } from "../../../components/common/permission-guard"
import { LayoutComposer } from "../../../components/layout-composer"
import {
  useDeleteStorefrontPage,
  useDeleteStorefrontSection,
  useReorderStorefrontSections,
  useStorefrontPage,
  useStorefrontPublication,
  useUpdateStorefrontPage,
  useUpdateStorefrontSection,
} from "../../../hooks/api/storefront-pages"
import { useResourcePermissions } from "../../../hooks/use-resource-permissions"
import { PUBLICATION_STATUS, pagePath, publicationStatus } from "../editorial"
import { EditorialField, storefrontUploadKey } from "../editorial-fields"
import { PageConfigEditor } from "../page-config-editor"
import { PagePreview } from "../page-preview"
import { SECTION_TYPE_LABELS, SectionEditorDrawer } from "../section-editor"

const StorefrontPageDetailContent = () => {
  const { id } = useParams()
  return <StorefrontPageEditor key={id} id={id!} />
}

const StorefrontPageEditor = ({ id }: { id: string }) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const prompt = usePrompt()

  const { canRead, canUpdate, isLoading } =
    useResourcePermissions("storefront_page")
  const {
    storefront_page: page,
    isPending,
    isFetching,
    isError,
    error,
  } = useStorefrontPage(id, { enabled: !isLoading && canRead })
  const updatePage = useUpdateStorefrontPage(id)
  const deletePage = useDeleteStorefrontPage(id)
  const updateSection = useUpdateStorefrontSection(id)
  const deleteSection = useDeleteStorefrontSection(id)
  const reorderSections = useReorderStorefrontSections(id)
  const publication = useStorefrontPublication(id)
  const uploading = useIsMutating({ mutationKey: storefrontUploadKey }) > 0

  const [draft, setDraft] = useState<
    Partial<{
      title: string
      subtitle: string
      slug: string
      config: StoreTypes.StorefrontPageConfig
    }>
  >({})
  const [showPreview, setShowPreview] = useState(false)
  const [editingSection, setEditingSection] = useState<
    HttpTypes.AdminStorefrontSection | null | undefined
  >(undefined)

  if (isError) {
    throw error
  }

  if (isPending || !page) {
    return (
      <Container className="p-6">
        <Text size="small" className="text-ui-fg-subtle">
          {t("storefrontPages.loading")}
        </Text>
      </Container>
    )
  }

  const sections = [...(page.sections ?? [])].sort((a, b) => a.rank - b.rank)
  const status = publicationStatus(page)
  const fixedSlug = ["home", "global", "template"].includes(page.page_type)
  const dirty = Object.keys(draft).length > 0
  const busy =
    isFetching ||
    updatePage.isPending ||
    deletePage.isPending ||
    updateSection.isPending ||
    deleteSection.isPending ||
    reorderSections.isPending ||
    publication.isPending ||
    uploading

  const handleSaveMeta = () => {
    const title = (draft.title ?? page.title).trim()
    const slug = (draft.slug ?? page.slug).trim().toLowerCase()
    if (!title || (!fixedSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) {
      toast.error("عنوان و شناسهٔ معتبر لازم است.")
      return
    }
    updatePage.mutate(
      {
        ...draft,
        ...(draft.title !== undefined && { title }),
        ...(draft.subtitle !== undefined && {
          subtitle: draft.subtitle.trim() || null,
        }),
        ...(!fixedSlug && draft.slug !== undefined && { slug }),
      },
      {
        onSuccess: () => {
          setDraft({})
          toast.success("پیش‌نویس ذخیره شد.")
        },
        onError: (err) => toast.error(err.message),
      }
    )
  }

  const handlePublication = async (publish: boolean) => {
    if (
      !publish &&
      !(await prompt({
        title: "لغو انتشار",
        description: "نسخهٔ عمومی از دسترس خارج می‌شود. پیش‌نویس باقی می‌ماند.",
        confirmText: "لغو انتشار",
        cancelText: t("actions.cancel"),
      }))
    )
      return

    publication.mutate(publish ? { draft_version: page.draft_version } : null, {
      onSuccess: () =>
        toast.success(publish ? "انتشار انجام شد." : "انتشار لغو شد."),
      onError: (err) => toast.error(err.message),
    })
  }

  const handleDeletePage = async () => {
    const ok = await prompt({
      title: t("general.areYouSure"),
      description: `Delete page "${page.title}" and all its sections?`,
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    })
    if (!ok) return
    deletePage.mutate(undefined, {
      onSuccess: () => {
        toast.success(t("storefrontPages.deleted"))
        navigate("/storefront-pages")
      },
      onError: (err) => toast.error(err.message),
    })
  }

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= sections.length) return
    const next = [...sections]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    reorderSections.mutate(
      { section_ids: next.map((s) => s.id) },
      {
        onSuccess: () => toast.success(t("storefrontPages.reordered")),
        onError: (err) => toast.error(err.message),
      }
    )
  }

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="divide-y p-0" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div>
            <Heading dir="auto">{page.title}</Heading>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Text size="xsmall" className="text-ui-fg-subtle">
                <bdi>{pagePath(page)}</bdi>
              </Text>
              <Badge size="2xsmall" color={PUBLICATION_STATUS[status].color}>
                {PUBLICATION_STATUS[status].label}
              </Badge>
              <Text size="xsmall" className="text-ui-fg-subtle">
                نسخهٔ پیش‌نویس: {page.draft_version}
                {page.published_version != null &&
                  ` · نسخهٔ عمومی: ${page.published_version}`}
              </Text>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="small"
              variant="secondary"
              aria-expanded={showPreview}
              aria-controls="storefront-private-preview"
              onClick={() => setShowPreview(!showPreview)}
            >
              {showPreview ? "بستن پیش‌نمایش" : "پیش‌نمایش خصوصی"}
            </Button>
            <PermissionGuard permission="storefront_page:update">
              <Button
                size="small"
                isLoading={updatePage.isPending}
                disabled={!dirty || busy}
                onClick={handleSaveMeta}
              >
                ذخیرهٔ پیش‌نویس
              </Button>
            </PermissionGuard>
            <PermissionGuard
              permissions={[
                "storefront_page:update",
                "storefront_publication:update",
              ]}
              requireAll
            >
              {status !== "published" && (
                <Button
                  size="small"
                  variant="secondary"
                  disabled={dirty || busy}
                  onClick={() => handlePublication(true)}
                >
                  انتشار
                </Button>
              )}
              {status !== "unpublished" && (
                <Button
                  size="small"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => handlePublication(false)}
                >
                  لغو انتشار
                </Button>
              )}
            </PermissionGuard>
            {status === "unpublished" && !fixedSlug && (
              <PermissionGuard permission="storefront_page:delete">
                <Button
                  size="small"
                  variant="danger"
                  isLoading={deletePage.isPending}
                  disabled={busy}
                  onClick={handleDeletePage}
                >
                  {t("actions.delete")}
                </Button>
              </PermissionGuard>
            )}
          </div>
        </div>

        <fieldset
          disabled={!canUpdate || updatePage.isPending || uploading}
          className="flex min-w-0 flex-col gap-4 px-6 py-4"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <EditorialField
              label="عنوان"
              value={draft.title ?? page.title}
              onChange={(title) => setDraft({ ...draft, title })}
            />
            {!fixedSlug && (
              <EditorialField
                label="شناسه"
                ltr
                value={draft.slug ?? page.slug}
                onChange={(slug) => setDraft({ ...draft, slug })}
              />
            )}
            <EditorialField
              label="زیرعنوان"
              value={draft.subtitle ?? page.subtitle}
              onChange={(subtitle) => setDraft({ ...draft, subtitle })}
            />
          </div>
          <PageConfigEditor
            type={page.page_type}
            value={draft.config ?? page.config ?? {}}
            onChange={(config) => setDraft({ ...draft, config })}
          />
        </fieldset>
      </Container>

      {showPreview && canRead && !isLoading && (
        <PagePreview id={page.id} dirty={dirty} />
      )}

      {page.page_type !== "global" && (
        <Container className="divide-y p-0" dir="rtl">
          <div className="flex items-center justify-between px-6 py-4">
            <div>
              <Heading level="h2">بخش‌ها ({sections.length})</Heading>
              <Text size="xsmall" className="text-ui-fg-subtle">
                بخش‌ها به همین ترتیب در فروشگاه نمایش داده می‌شوند.
              </Text>
            </div>
            <PermissionGuard permission="storefront_page:update">
              <Button
                size="small"
                variant="secondary"
                disabled={busy}
                onClick={() => setEditingSection(null)}
              >
                افزودن بخش
              </Button>
            </PermissionGuard>
          </div>

          {!sections.length ? (
            <Text size="small" className="text-ui-fg-subtle px-6 py-8">
              هنوز بخشی اضافه نشده است.
            </Text>
          ) : (
            <ul className="divide-y">
              {sections.map((section, index) => (
                <li
                  key={section.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge size="2xsmall" color="grey">
                        #{index + 1}
                      </Badge>
                      <Text size="small" weight="plus">
                        {section.title || SECTION_TYPE_LABELS[section.type]}
                      </Text>
                      <Badge size="2xsmall" color="blue">
                        {SECTION_TYPE_LABELS[section.type]}
                      </Badge>
                    </div>
                    {section.href && (
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {section.href}
                      </Text>
                    )}
                  </div>

                  <PermissionGuard permission="storefront_page:update">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={section.is_active}
                        disabled={busy}
                        aria-label={SECTION_TYPE_LABELS[section.type]}
                        onCheckedChange={(checked) =>
                          updateSection.mutate(
                            {
                              sectionId: section.id,
                              payload: { is_active: checked },
                            },
                            { onError: (err) => toast.error(err.message) }
                          )
                        }
                      />
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={index === 0 || busy}
                        aria-label="انتقال بخش به بالا"
                        onClick={() => moveSection(index, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={index === sections.length - 1 || busy}
                        aria-label="انتقال بخش به پایین"
                        onClick={() => moveSection(index, 1)}
                      >
                        ↓
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => setEditingSection(section)}
                      >
                        {t("actions.edit")}
                      </Button>
                      <Button
                        size="small"
                        variant="transparent"
                        disabled={busy}
                        onClick={() =>
                          deleteSection.mutate(section.id, {
                            onSuccess: () =>
                              toast.success(
                                t("storefrontPages.sectionDeleted")
                              ),
                            onError: (err) => toast.error(err.message),
                          })
                        }
                      >
                        {t("actions.delete")}
                      </Button>
                    </div>
                  </PermissionGuard>
                </li>
              ))}
            </ul>
          )}
        </Container>
      )}

      {editingSection !== undefined && (
        <SectionEditorDrawer
          key={editingSection?.id ?? "new"}
          pageId={page.id}
          section={editingSection}
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditingSection(undefined)
          }}
        />
      )}
    </div>
  )
}

export const StorefrontPageDetail = () => (
  <LayoutComposer
    widgetsZonePrefix="storefront_page.details"
    preferredLayoutId={CORE_LAYOUT_IDS.SINGLE_COLUMN}
    disableWidgets
    sections={{
      main: (
        <LayoutComposer.Entry id="StorefrontPageDetailContent">
          <StorefrontPageDetailContent />
        </LayoutComposer.Entry>
      ),
    }}
  />
)
