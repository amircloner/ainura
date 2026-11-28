import type { StoreTypes } from "@medusajs/types"
import { Button, Container, Heading, Text } from "@medusajs/ui"
import { useState } from "react"
import { useStorefrontPagePreview } from "../../hooks/api/storefront-pages"
import { EditorialImage } from "./editorial-fields"

export function PagePreview({ id, dirty }: { id: string; dirty: boolean }) {
  const [mobile, setMobile] = useState(false)
  const {
    storefront_page: page,
    isFetching,
    error,
    refetch,
  } = useStorefrontPagePreview(id)
  const global =
    page?.page_type === "global"
      ? (page.config as StoreTypes.StorefrontGlobalConfig | undefined)
      : undefined
  const banner = global?.announcement
  const template =
    page?.page_type === "template"
      ? (page.config as StoreTypes.StorefrontTemplateConfig | undefined)
      : undefined
  const sections = (page?.sections ?? [])
    .filter((section) => section.is_active)
    .sort((a, b) => a.rank - b.rank)

  return (
    <Container
      id="storefront-private-preview"
      dir="rtl"
      className="divide-y p-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h2">پیش‌نمایش خصوصی</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {dirty
              ? "برای دیدن تغییرات ابتدا پیش‌نویس را ذخیره کنید."
              : "نمای تقریبی پیش‌نویس ذخیره‌شده. لینک‌ها و عملیات فروشگاه غیرفعال‌اند."}
          </Text>
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="عرض پیش‌نمایش"
        >
          <Button
            size="small"
            variant={mobile ? "transparent" : "secondary"}
            aria-pressed={!mobile}
            onClick={() => setMobile(false)}
          >
            دسکتاپ
          </Button>
          <Button
            size="small"
            variant={mobile ? "secondary" : "transparent"}
            aria-pressed={mobile}
            onClick={() => setMobile(true)}
          >
            موبایل
          </Button>
          <Button
            size="small"
            variant="transparent"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            تازه‌سازی
          </Button>
        </div>
      </div>
      {error ? (
        <Text role="alert" size="small" className="text-ui-fg-error p-6">
          {error.message}
        </Text>
      ) : !page ? (
        <Text role="status" size="small" className="text-ui-fg-subtle p-6">
          در حال دریافت پیش‌نویس…
        </Text>
      ) : (
        <div className="bg-ui-bg-subtle p-3 sm:p-6" aria-busy={isFetching}>
          <article
            className={`bg-ui-bg-base border-ui-border-base mx-auto flex flex-col gap-5 overflow-hidden rounded-lg border ${mobile ? "max-w-[390px] p-3" : "max-w-5xl p-5"}`}
          >
            {banner?.enabled && (
              <div className="bg-ui-bg-component overflow-hidden rounded-md text-center">
                <EditorialImage
                  src={
                    mobile
                      ? banner.mobile_image || banner.desktop_image
                      : banner.desktop_image || banner.mobile_image
                  }
                  alt={banner.alt ?? ""}
                  className="w-full"
                />
                {banner.text && (
                  <Text size="small" className="p-2">
                    {banner.text}
                  </Text>
                )}
                {(banner.starts_at || banner.ends_at) && (
                  <Text size="xsmall" className="text-ui-fg-subtle p-2">
                    بنر زمان‌بندی شده است.
                  </Text>
                )}
              </div>
            )}
            <div>
              {global && (
                <EditorialImage
                  src={global.logo}
                  alt={global.brand_name ?? "لوگوی فروشگاه"}
                  className="mb-2 max-h-10 max-w-40 object-contain"
                />
              )}
              <Heading level="h3" dir="auto">
                {global?.brand_name ?? template?.heading ?? page.title}
              </Heading>
              {(template?.description || page.subtitle) && (
                <Text className="whitespace-pre-wrap" dir="auto">
                  {template?.description || page.subtitle}
                </Text>
              )}
            </div>
            {!!global?.navigation?.length && (
              <div
                className={`border-ui-border-base grid gap-3 border-y py-2 ${mobile ? "grid-cols-1" : "sm:grid-cols-3"}`}
              >
                {global.navigation.map((item, index) => (
                  <details key={index} className="min-w-0">
                    <summary className="cursor-pointer text-sm font-medium">
                      {item.title}
                    </summary>
                    <div className="mt-2 flex flex-col gap-2">
                      {item.groups?.map((group, position) => (
                        <div key={position}>
                          <Text size="small" weight="plus">
                            {group.heading}
                          </Text>
                          {group.links.map((link, linkIndex) => (
                            <Text key={linkIndex} size="xsmall">
                              {link.title}
                            </Text>
                          ))}
                        </div>
                      ))}
                      {item.images?.map((item, position) => (
                        <EditorialImage
                          key={position}
                          src={item.image}
                          alt={item.title}
                          className="max-h-32 w-full rounded object-cover"
                        />
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            )}
            {!!global?.popular_searches?.length && (
              <Text size="small">
                پیشنهادهای جست‌وجو:{" "}
                {global.popular_searches.map((link) => link.title).join("، ")}
              </Text>
            )}
            {(template?.empty_title ||
              template?.empty_description ||
              template?.empty_image) && (
              <div className="bg-ui-bg-subtle flex flex-col items-center gap-2 rounded-md p-4 text-center">
                <EditorialImage
                  src={template.empty_image}
                  alt={template.empty_title ?? ""}
                  className="max-h-36 max-w-full object-contain"
                />
                <Text weight="plus">{template.empty_title}</Text>
                <Text size="small" className="whitespace-pre-wrap">
                  {template.empty_description}
                </Text>
              </div>
            )}
            {!!template?.help_links?.length && (
              <Text size="small">
                {template.help_links.map((link) => link.title).join(" · ")}
              </Text>
            )}
            {sections.map((section) => {
              const config = section.config
              const banners =
                section.type === "hero_banner" ? config.slides : config.banners
              const tiles =
                config.items ??
                config.brand_items?.map((brand) => ({
                  title: brand.alt,
                  image: brand.image,
                }))
              const sources = config.source
                ? [config.source]
                : config.tabs?.map((tab) => tab.source)
              const desktopGrid =
                section.type === "two_banner"
                  ? "grid-cols-2"
                  : section.type === "four_banner"
                    ? "grid-cols-4"
                    : ""
              return (
                <section
                  key={section.id}
                  className="flex min-w-0 flex-col gap-2"
                >
                  {section.title && (
                    <Text weight="plus" dir="auto">
                      {section.title}
                    </Text>
                  )}
                  {config.text && (
                    <Text
                      className="break-words whitespace-pre-wrap"
                      dir="auto"
                    >
                      {config.text}
                    </Text>
                  )}
                  {!!banners?.length && (
                    <div
                      className={`grid gap-2 ${mobile ? "grid-cols-1" : desktopGrid}`}
                    >
                      {banners.map((item, index) => (
                        <EditorialImage
                          key={index}
                          src={
                            mobile
                              ? item.mobile_image || item.desktop_image
                              : item.desktop_image
                          }
                          alt={item.alt ?? ""}
                          className="w-full rounded-md object-cover"
                        />
                      ))}
                    </div>
                  )}
                  {!!tiles?.length && (
                    <div
                      className={`grid gap-2 ${mobile ? "grid-cols-2" : "grid-cols-4"}`}
                    >
                      {tiles.map((item, index) => (
                        <div key={index} className="min-w-0 text-center">
                          <EditorialImage
                            src={item.image}
                            alt={item.title ?? ""}
                            className="mx-auto h-20 max-w-full rounded-md object-contain"
                          />
                          <Text size="xsmall">{item.title}</Text>
                        </div>
                      ))}
                    </div>
                  )}
                  {(sources?.length ||
                    config.tabs?.length ||
                    /carousel$/.test(section.type)) && (
                    <div className="border-ui-border-base rounded-md border border-dashed p-3">
                      {!!config.tabs?.length && (
                        <Text size="small">
                          {config.tabs.map((tab) => tab.title).join(" · ")}
                        </Text>
                      )}
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        ویترین کالا · کالاها و قیمت‌گذاری در پیش‌نمایش نمایش
                        داده نمی‌شوند.
                      </Text>
                    </div>
                  )}
                  {section.href && (
                    <Text size="xsmall" className="text-ui-fg-subtle break-all">
                      <bdi>{section.href}</bdi>
                    </Text>
                  )}
                </section>
              )
            })}
            {global?.footer && (
              <footer className="border-ui-border-base flex flex-col gap-2 border-t pt-3">
                <div
                  className={`grid gap-2 ${mobile ? "grid-cols-1" : "grid-cols-3"}`}
                >
                  {global.footer.groups?.map((group, index) => (
                    <div key={index}>
                      <Text size="small" weight="plus">
                        {group.title}
                      </Text>
                      {group.links.map((link, position) => (
                        <Text key={position} size="xsmall">
                          {link.title}
                        </Text>
                      ))}
                    </div>
                  ))}
                </div>
                <Text size="small" className="whitespace-pre-wrap">
                  {global.footer.about}
                </Text>
                <Text size="xsmall">
                  {[
                    global.footer.support,
                    global.footer.phone?.title,
                    global.footer.copyright,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text size="xsmall">
                  {global.footer.socials?.map((link) => link.title).join(" · ")}
                </Text>
                <div className="flex flex-wrap gap-2">
                  {global.footer.badges?.map((item, index) => (
                    <EditorialImage
                      key={index}
                      src={item.image}
                      alt={item.title}
                      className="h-12 max-w-full object-contain"
                    />
                  ))}
                </div>
              </footer>
            )}
          </article>
        </div>
      )}
    </Container>
  )
}
