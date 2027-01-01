import type { StoreTypes } from "@medusajs/types"
import { Checkbox, Heading, Label, Switch, Text } from "@medusajs/ui"
import { EditorialField, EditorialList, MediaField } from "./editorial-fields"

type Global = StoreTypes.StorefrontGlobalConfig
type Template = StoreTypes.StorefrontTemplateConfig
type Editorial = StoreTypes.StorefrontEditorialConfig
type Link = StoreTypes.StorefrontLink
type NavItem = StoreTypes.StorefrontNavItem
type Tile = StoreTypes.StorefrontTileItem

const ANNOUNCEMENT_PLACEMENTS = {
  storefront: "صفحه‌های فروشگاه",
  product: "محصول",
  cart: "سبد خرید",
  checkout: "مراحل خرید",
} satisfies Record<
  NonNullable<NonNullable<Global["announcement"]>["placements"]>[number],
  string
>

const BLANK_LINK: Link = { title: "", href: "" }
const BLANK_TILE: Tile = { title: "", image: "" }
const optional = (value: string) => (value === "" ? undefined : value)

function LinkFields({
  value,
  onChange,
}: {
  value: Link
  onChange: (next: Link) => void
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <EditorialField
        label="عنوان لینک"
        value={value.title}
        onChange={(title) => onChange({ ...value, title })}
      />
      <EditorialField
        label="نشانی لینک"
        ltr
        value={value.href}
        onChange={(href) => onChange({ ...value, href })}
      />
    </div>
  )
}

function Links({
  label,
  value,
  onChange,
}: {
  label: string
  value?: Link[]
  onChange: (next: Link[]) => void
}) {
  return (
    <EditorialList
      label={label}
      items={value}
      blank={BLANK_LINK}
      onChange={onChange}
    >
      {(item, update) => <LinkFields value={item} onChange={update} />}
    </EditorialList>
  )
}

function Images({
  label,
  value,
  onChange,
}: {
  label: string
  value?: Tile[]
  onChange: (next: Tile[]) => void
}) {
  return (
    <EditorialList
      label={label}
      items={value}
      blank={BLANK_TILE}
      onChange={onChange}
    >
      {(item, update) => (
        <>
          <EditorialField
            label="عنوان و متن جایگزین تصویر"
            value={item.title}
            onChange={(title) => update({ ...item, title })}
          />
          <MediaField
            label="تصویر"
            value={item.image}
            alt={item.title}
            onChange={(image, title = item.title) =>
              update({ ...item, image, title })
            }
          />
          <EditorialField
            label="لینک اختیاری تصویر"
            ltr
            value={item.href}
            onChange={(href) => update({ ...item, href: optional(href) })}
          />
        </>
      )}
    </EditorialList>
  )
}

function GlobalFields({
  value,
  onChange,
}: {
  value: Global
  onChange: (config: Global) => void
}) {
  const announcement = value.announcement ?? { enabled: false }
  const footer = value.footer ?? {}
  const updateAnnouncement = (patch: Partial<typeof announcement>) =>
    onChange({ ...value, announcement: { ...announcement, ...patch } })
  const updateFooter = (patch: Partial<typeof footer>) =>
    onChange({ ...value, footer: { ...footer, ...patch } })

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 md:grid-cols-2">
        <EditorialField
          label="نام فروشگاه"
          value={value.brand_name}
          onChange={(brand_name) =>
            onChange({ ...value, brand_name: optional(brand_name) })
          }
        />
        <MediaField
          label="لوگو"
          value={value.logo}
          onChange={(logo) => onChange({ ...value, logo: optional(logo) })}
        />
      </div>

      <div className="border-ui-border-base flex flex-col gap-3 border-t pt-4">
        <div className="flex items-center justify-between gap-2">
          <Heading level="h3">بنر بالای صفحه</Heading>
          <div className="flex items-center gap-2">
            <Label htmlFor="storefront-announcement-enabled" size="small">
              نمایش بنر
            </Label>
            <Switch
              id="storefront-announcement-enabled"
              checked={announcement.enabled}
              onCheckedChange={(enabled) => updateAnnouncement({ enabled })}
            />
          </div>
        </div>
        <EditorialField
          label="متن بنر"
          value={announcement.text}
          onChange={(text) => updateAnnouncement({ text: optional(text) })}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <MediaField
            label="تصویر دسکتاپ"
            value={announcement.desktop_image}
            alt={announcement.alt}
            onChange={(desktop_image, alt = announcement.alt) =>
              updateAnnouncement({
                desktop_image: optional(desktop_image),
                alt,
              })
            }
          />
          <MediaField
            label="تصویر موبایل"
            value={announcement.mobile_image}
            alt={announcement.alt}
            onChange={(mobile_image, alt = announcement.alt) =>
              updateAnnouncement({ mobile_image: optional(mobile_image), alt })
            }
          />
          <EditorialField
            label="متن جایگزین تصویر بنر"
            value={announcement.alt}
            onChange={(alt) => updateAnnouncement({ alt: optional(alt) })}
          />
          <EditorialField
            label="لینک بنر"
            ltr
            value={announcement.href}
            onChange={(href) => updateAnnouncement({ href: optional(href) })}
          />
          <EditorialField
            label="شروع نمایش (ISO 8601، اختیاری)"
            ltr
            value={announcement.starts_at}
            onChange={(starts_at) =>
              updateAnnouncement({ starts_at: optional(starts_at) })
            }
          />
          <EditorialField
            label="پایان نمایش (ISO 8601، اختیاری)"
            ltr
            value={announcement.ends_at}
            onChange={(ends_at) =>
              updateAnnouncement({ ends_at: optional(ends_at) })
            }
          />
        </div>
        <div
          role="group"
          aria-label="محل نمایش بنر"
          className="flex flex-wrap gap-3"
        >
          <Text size="small" weight="plus">
            محل نمایش
          </Text>
          {Object.entries(ANNOUNCEMENT_PLACEMENTS).map(([key, label]) => {
            const placement = key as keyof typeof ANNOUNCEMENT_PLACEMENTS
            const selected = announcement.placements ?? ["storefront"]
            const id = `storefront-announcement-${key}`
            return (
              <div key={key} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={selected.includes(placement)}
                  onCheckedChange={(checked) =>
                    updateAnnouncement({
                      placements: checked
                        ? [...selected, placement]
                        : selected.filter((item) => item !== placement),
                    })
                  }
                />
                <Label htmlFor={id} size="small">
                  {label}
                </Label>
              </div>
            )
          })}
        </div>
      </div>

      <div className="border-ui-border-base flex flex-col gap-4 border-t pt-4">
        <EditorialList<NavItem>
          label="منوی فروشگاه"
          items={value.navigation}
          blank={{ ...BLANK_LINK, slug: "" }}
          onChange={(navigation) => onChange({ ...value, navigation })}
        >
          {(item, update) => (
            <>
              <LinkFields
                value={item}
                onChange={(link) => update({ ...item, ...link })}
              />
              <EditorialField
                label="شناسهٔ منو"
                ltr
                value={item.slug}
                onChange={(slug) => update({ ...item, slug })}
              />
              <EditorialList
                label="گروه‌های زیرمنو"
                items={item.groups}
                blank={{ heading: "", links: [] }}
                onChange={(groups) => update({ ...item, groups })}
              >
                {(group, updateGroup) => (
                  <>
                    <EditorialField
                      label="عنوان گروه"
                      value={group.heading}
                      onChange={(heading) => updateGroup({ ...group, heading })}
                    />
                    <EditorialField
                      label="لینک اختیاری گروه"
                      ltr
                      value={group.href}
                      onChange={(href) =>
                        updateGroup({ ...group, href: optional(href) })
                      }
                    />
                    <Links
                      label="لینک‌های گروه"
                      value={group.links}
                      onChange={(links) => updateGroup({ ...group, links })}
                    />
                  </>
                )}
              </EditorialList>
              <Images
                label="کارت‌های تصویری منو"
                value={item.images}
                onChange={(images) => update({ ...item, images })}
              />
            </>
          )}
        </EditorialList>
        <Links
          label="پیشنهادهای جست‌وجو"
          value={value.popular_searches}
          onChange={(popular_searches) =>
            onChange({ ...value, popular_searches })
          }
        />
      </div>

      <div className="border-ui-border-base flex flex-col gap-4 border-t pt-4">
        <Heading level="h3">پاورقی فروشگاه</Heading>
        <EditorialField
          label="دربارهٔ فروشگاه"
          value={footer.about}
          multiline
          onChange={(about) => updateFooter({ about: optional(about) })}
        />
        <EditorialField
          label="متن تماس و پشتیبانی"
          value={footer.support}
          onChange={(support) => updateFooter({ support: optional(support) })}
        />
        <EditorialField
          label="عنوان تماس"
          value={footer.phone?.title}
          onChange={(title) =>
            updateFooter({
              phone:
                title || footer.phone?.href
                  ? { title, href: footer.phone?.href ?? "" }
                  : undefined,
            })
          }
        />
        <EditorialField
          label="نشانی تماس (tel یا mailto)"
          ltr
          value={footer.phone?.href}
          onChange={(href) =>
            updateFooter({
              phone:
                href || footer.phone?.title
                  ? { title: footer.phone?.title ?? "", href }
                  : undefined,
            })
          }
        />
        <EditorialField
          label="متن حق نشر"
          value={footer.copyright}
          onChange={(copyright) =>
            updateFooter({ copyright: optional(copyright) })
          }
        />
        <EditorialList
          label="گروه‌های پاورقی"
          items={footer.groups}
          blank={{ title: "", links: [] }}
          onChange={(groups) => updateFooter({ groups })}
        >
          {(group, update) => (
            <>
              <EditorialField
                label="عنوان گروه"
                value={group.title}
                onChange={(title) => update({ ...group, title })}
              />
              <Links
                label="لینک‌های گروه"
                value={group.links}
                onChange={(links) => update({ ...group, links })}
              />
            </>
          )}
        </EditorialList>
        <Links
          label="شبکه‌های اجتماعی"
          value={footer.socials}
          onChange={(socials) => updateFooter({ socials })}
        />
        <Images
          label="نشان‌ها"
          value={footer.badges}
          onChange={(badges) => updateFooter({ badges })}
        />
      </div>
    </div>
  )
}

export function PageConfigEditor({
  type,
  value,
  onChange,
}: {
  type: StoreTypes.StorefrontPageType
  value: StoreTypes.StorefrontPageConfig
  onChange: (config: StoreTypes.StorefrontPageConfig) => void
}) {
  if (type === "global") {
    return <GlobalFields value={value as Global} onChange={onChange} />
  }

  if (type === "template") {
    const config = value as Template
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <EditorialField
          label="عنوان نمایشی"
          value={config.heading}
          onChange={(heading) =>
            onChange({ ...config, heading: optional(heading) })
          }
        />
        <EditorialField
          label="عنوان حالت خالی"
          value={config.empty_title}
          onChange={(empty_title) =>
            onChange({ ...config, empty_title: optional(empty_title) })
          }
        />
        <EditorialField
          label="توضیح قالب"
          multiline
          value={config.description}
          onChange={(description) =>
            onChange({ ...config, description: optional(description) })
          }
        />
        <EditorialField
          label="توضیح حالت خالی"
          multiline
          value={config.empty_description}
          onChange={(empty_description) =>
            onChange({
              ...config,
              empty_description: optional(empty_description),
            })
          }
        />
        <MediaField
          label="تصویر حالت خالی"
          value={config.empty_image}
          onChange={(empty_image) =>
            onChange({ ...config, empty_image: optional(empty_image) })
          }
        />
        <Links
          label="لینک‌های راهنما"
          value={config.help_links}
          onChange={(help_links) => onChange({ ...config, help_links })}
        />
      </div>
    )
  }

  const config = value as Editorial
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <EditorialField
        label="عنوان SEO"
        value={config.seo_title}
        onChange={(seo_title) =>
          onChange({ ...config, seo_title: optional(seo_title) })
        }
      />
      <EditorialField
        label="توضیح SEO"
        multiline
        value={config.seo_description}
        onChange={(seo_description) =>
          onChange({ ...config, seo_description: optional(seo_description) })
        }
      />
    </div>
  )
}
