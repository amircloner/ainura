import { HttpTypes, StoreTypes } from "@medusajs/types"
import {
  Badge,
  Button,
  Drawer,
  Input,
  Label,
  Select,
  Switch,
  Text,
  toast,
} from "@medusajs/ui"
import { useIsMutating } from "@tanstack/react-query"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useBrands } from "../../hooks/api/brands"
import { useProductCategories } from "../../hooks/api/categories"
import { useCollections } from "../../hooks/api/collections"
import { useProducts } from "../../hooks/api/products"
import {
  useCreateStorefrontSection,
  useUpdateStorefrontSection,
} from "../../hooks/api/storefront-pages"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"
import {
  EditorialField,
  MediaField,
  storefrontUploadKey,
} from "./editorial-fields"

export const SECTION_TYPE_LABELS: Record<
  StoreTypes.StorefrontSectionType,
  string
> = {
  hero_banner: "اسلایدر اصلی بنرها",
  category_row: "ردیف تصویری دسته‌بندی‌ها",
  brand_marquee: "نوار برندها",
  amazing_carousel: "کاروسل پیشنهادهای شگفت‌انگیز",
  tab_carousel: "کاروسل محصولات تب‌دار",
  simple_carousel: "کاروسل محصولات",
  two_banner: "بنر دوتایی",
  four_banner: "بنر چهارتایی",
  trust_badges: "نشان‌های اعتماد",
  rich_text: "متن و لینک",
  image: "تصویر",
}

const DEFAULT_SOURCE: StoreTypes.StorefrontProductSource = {
  mode: "hybrid",
  product_ids: [],
  category_id: null,
  brand_id: null,
  collection_id: null,
  on_sale: false,
  sort: "newest",
  limit: 12,
}

function ProductSourceEditor({
  value,
  onChange,
}: {
  value: StoreTypes.StorefrontProductSource
  onChange: (next: StoreTypes.StorefrontProductSource) => void
}) {
  const [productSearch, setProductSearch] = useState("")
  const productAccess = useResourcePermissions("product")
  const categoryAccess = useResourcePermissions("product_category")
  const brandAccess = useResourcePermissions("product_brand")
  const collectionAccess = useResourcePermissions("product_collection")
  const { products = [], isError: productsError } = useProducts(
    {
      limit: 30,
      q: productSearch || undefined,
      fields: "id,title,handle,thumbnail",
    },
    {
      enabled:
        productAccess.canRead &&
        !productAccess.isLoading &&
        value.mode !== "filter",
    }
  )
  const { product_categories = [], isError: categoriesError } =
    useProductCategories(
      { limit: 100 },
      {
        enabled:
          categoryAccess.canRead &&
          !categoryAccess.isLoading &&
          value.mode !== "manual",
      }
    )
  const { brands = [], isError: brandsError } = useBrands(
    { limit: 100 },
    {
      enabled:
        brandAccess.canRead &&
        !brandAccess.isLoading &&
        value.mode !== "manual",
    }
  )
  const { collections = [], isError: collectionsError } = useCollections(
    { limit: 100 },
    {
      enabled:
        collectionAccess.canRead &&
        !collectionAccess.isLoading &&
        value.mode !== "manual",
    }
  )

  const selectedIds = value.product_ids ?? []

  const toggleProduct = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id]
    onChange({ ...value, product_ids: next })
  }

  return (
    <div className="border-ui-border-base flex flex-col gap-3 rounded-md border p-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label size="xsmall">Selection Mode</Label>
          <Select
            value={value.mode}
            onValueChange={(mode) =>
              onChange({
                ...value,
                mode: mode as StoreTypes.StorefrontProductSource["mode"],
              })
            }
          >
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="hybrid">Hybrid (Manual + Filter)</Select.Item>
              <Select.Item value="manual">Manual Products Only</Select.Item>
              <Select.Item value="filter">Filter Only</Select.Item>
            </Select.Content>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <Label size="xsmall">Max Products</Label>
          <Input
            type="number"
            min={1}
            max={48}
            value={value.limit ?? 12}
            onChange={(e) =>
              onChange({
                ...value,
                limit: Math.max(1, Math.min(48, Number(e.target.value) || 12)),
              })
            }
          />
        </div>
      </div>

      {value.mode !== "manual" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Label size="xsmall">Category</Label>
            <Select
              disabled={
                !categoryAccess.canRead ||
                categoryAccess.isLoading ||
                categoriesError
              }
              value={value.category_id || "__none__"}
              onValueChange={(v) =>
                onChange({ ...value, category_id: v === "__none__" ? null : v })
              }
            >
              <Select.Trigger>
                <Select.Value placeholder="همه دسته‌بندی‌ها" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="__none__">All categories</Select.Item>
                {product_categories.map((cat) => (
                  <Select.Item key={cat.id} value={cat.id}>
                    {cat.name}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
            {!categoryAccess.canRead || categoriesError ? (
              <Text size="xsmall">انتخاب دسته در دسترس نیست.</Text>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <Label size="xsmall">Brand</Label>
            <Select
              disabled={
                !brandAccess.canRead || brandAccess.isLoading || brandsError
              }
              value={value.brand_id || "__none__"}
              onValueChange={(v) =>
                onChange({ ...value, brand_id: v === "__none__" ? null : v })
              }
            >
              <Select.Trigger>
                <Select.Value placeholder="همه برندها" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="__none__">All brands</Select.Item>
                {brands.map((brand) => (
                  <Select.Item key={brand.id} value={brand.id}>
                    {brand.name}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
            {!brandAccess.canRead || brandsError ? (
              <Text size="xsmall">انتخاب برند در دسترس نیست.</Text>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <Label size="xsmall">Collection</Label>
            <Select
              disabled={
                !collectionAccess.canRead ||
                collectionAccess.isLoading ||
                collectionsError
              }
              value={value.collection_id || "__none__"}
              onValueChange={(v) =>
                onChange({
                  ...value,
                  collection_id: v === "__none__" ? null : v,
                })
              }
            >
              <Select.Trigger>
                <Select.Value placeholder="همه مجموعه‌ها" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="__none__">All collections</Select.Item>
                {collections.map((col) => (
                  <Select.Item key={col.id} value={col.id}>
                    {col.title}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
            {!collectionAccess.canRead || collectionsError ? (
              <Text size="xsmall">انتخاب مجموعه در دسترس نیست.</Text>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <Label size="xsmall">Sort Order</Label>
            <Select
              value={value.sort ?? "newest"}
              onValueChange={(sort) =>
                onChange({
                  ...value,
                  sort: sort as StoreTypes.StorefrontProductSource["sort"],
                })
              }
            >
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="newest">Newest</Select.Item>
                <Select.Item value="discount">Highest Discount</Select.Item>
                <Select.Item value="price_asc">Lowest Price</Select.Item>
                <Select.Item value="price_desc">Highest Price</Select.Item>
              </Select.Content>
            </Select>
          </div>

          <div className="col-span-2 flex items-center justify-between pt-1">
            <Label size="xsmall">Only Discounted Products</Label>
            <Switch
              checked={Boolean(value.on_sale)}
              onCheckedChange={(checked) =>
                onChange({ ...value, on_sale: checked })
              }
            />
          </div>
        </div>
      )}

      {value.mode !== "filter" && (
        <div className="flex flex-col gap-2">
          <Label size="xsmall">
            Manual Products ({selectedIds.length} selected)
          </Label>
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedIds.map((id) => {
                const match = productAccess.canRead
                  ? products.find((p) => p.id === id)
                  : undefined
                return (
                  <Badge key={id} size="2xsmall" color="blue">
                    <span>{match?.title ?? id}</span>
                    <button
                      type="button"
                      className="ms-1 font-bold"
                      disabled={!productAccess.canRead}
                      aria-label={`حذف ${match?.title ?? id}`}
                      onClick={() => toggleProduct(id)}
                    >
                      ×
                    </button>
                  </Badge>
                )
              })}
            </div>
          )}
          {!productAccess.canRead || productsError ? (
            <Text size="xsmall">انتخاب کالا در دسترس نیست.</Text>
          ) : (
            <>
              <Input
                type="search"
                size="small"
                placeholder="جستجوی محصول برای افزودن..."
                aria-label="جستجوی محصول برای افزودن"
                disabled={productAccess.isLoading}
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
              <div className="border-ui-border-base max-h-40 divide-y overflow-y-auto rounded border">
                {!productAccess.isLoading &&
                  products.map((product) => {
                    const checked = selectedIds.includes(product.id)
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => toggleProduct(product.id)}
                        className="hover:bg-ui-bg-base-hover flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-start text-xs"
                      >
                        <span className="truncate">{product.title}</span>
                        <Badge
                          size="2xsmall"
                          color={checked ? "green" : "grey"}
                        >
                          {checked ? "Added" : "Add"}
                        </Badge>
                      </button>
                    )
                  })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function SectionEditorDrawer({
  pageId,
  section,
  open,
  onOpenChange,
}: {
  pageId: string
  section?: HttpTypes.AdminStorefrontSection | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const createSection = useCreateStorefrontSection(pageId)
  const updateSection = useUpdateStorefrontSection(pageId)
  const uploading = useIsMutating({ mutationKey: storefrontUploadKey }) > 0

  const [type, setType] = useState<StoreTypes.StorefrontSectionType>(
    section?.type ?? "simple_carousel"
  )
  const [title, setTitle] = useState(section?.title ?? "")
  const [href, setHref] = useState(section?.href ?? "")
  const [isActive, setIsActive] = useState(section?.is_active ?? true)
  const [config, setConfig] = useState<StoreTypes.StorefrontSectionConfig>(
    section?.config ?? {}
  )

  const isBannerType =
    type === "hero_banner" ||
    type === "two_banner" ||
    type === "four_banner" ||
    type === "image"
  const bannerKey = type === "hero_banner" ? "slides" : "banners"
  const bannerList = config[bannerKey] ?? []
  const maxBanners =
    type === "image"
      ? 1
      : type === "two_banner"
        ? 2
        : type === "four_banner"
          ? 4
          : 20
  const tileList = config.items ?? []
  const brandItems = config.brand_items ?? []
  const tabList = config.tabs ?? []

  const handleSave = () => {
    if (type === "rich_text" && !config.text?.trim()) {
      toast.error("متن بخش را وارد کنید.")
      return
    }
    if (
      isBannerType &&
      ((type === "image" && !bannerList.length) ||
        bannerList.some(
          (item) => !item.desktop_image.trim() || !item.alt?.trim()
        ))
    ) {
      toast.error("برای هر بنر، تصویر دسکتاپ و متن جایگزین لازم است.")
      return
    }
    const payload = {
      type,
      title: title.trim() || null,
      href: href.trim() || null,
      is_active: isActive,
      config,
    }
    if (section) {
      updateSection.mutate(
        { sectionId: section.id, payload },
        {
          onSuccess: () => {
            toast.success(t("storefrontPages.sectionSaved"))
            onOpenChange(false)
          },
          onError: (err) => toast.error(err.message),
        }
      )
    } else {
      createSection.mutate(payload, {
        onSuccess: () => {
          toast.success(t("storefrontPages.sectionCreated"))
          onOpenChange(false)
        },
        onError: (err) => toast.error(err.message),
      })
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content className="sm:max-w-[480px]">
        <Drawer.Header>
          <Drawer.Title>
            {section
              ? t("storefrontPages.editSection")
              : t("storefrontPages.addSection")}
          </Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto p-4">
          <fieldset
            disabled={
              uploading || createSection.isPending || updateSection.isPending
            }
            className="flex min-w-0 flex-col gap-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label size="small">Section Type</Label>
                <Select
                  value={type}
                  onValueChange={(next) => {
                    setType(next as StoreTypes.StorefrontSectionType)
                    setConfig({})
                  }}
                  disabled={Boolean(section)}
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {Object.entries(SECTION_TYPE_LABELS).map(([key, label]) => (
                      <Select.Item key={key} value={key}>
                        {label}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="flex items-end justify-between pb-2">
                <Label size="small">Active</Label>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label size="small">Title</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="عنوان بخش"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="storefront-section-href" size="small">
                  {type === "rich_text" ? "لینک اختیاری" : "See-All Link"}
                </Label>
                <Input
                  id="storefront-section-href"
                  value={href}
                  onChange={(e) => setHref(e.target.value)}
                  placeholder="/landings/jackets"
                />
              </div>
            </div>

            {type === "rich_text" && (
              <EditorialField
                label="متن بخش (بدون HTML)"
                multiline
                value={config.text}
                onChange={(text) => setConfig({ ...config, text })}
              />
            )}

            {isBannerType && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Text size="small" weight="plus">
                    Banners ({bannerList.length})
                  </Text>
                  <Button
                    size="small"
                    variant="secondary"
                    type="button"
                    disabled={bannerList.length >= maxBanners}
                    onClick={() =>
                      setConfig({
                        ...config,
                        [bannerKey]: [
                          ...bannerList,
                          {
                            desktop_image: "",
                            href: type === "image" ? "" : "/products",
                            alt: "",
                          },
                        ],
                      })
                    }
                  >
                    + Add Banner
                  </Button>
                </div>
                {bannerList.map((item, idx) => (
                  <div
                    key={idx}
                    className="border-ui-border-base flex flex-col gap-2 rounded border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Text size="xsmall" weight="plus">
                          Banner #{idx + 1}
                        </Text>
                      </div>
                      <Button
                        size="small"
                        variant="transparent"
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            [bannerKey]: bannerList.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <MediaField
                      label="تصویر دسکتاپ"
                      value={item.desktop_image}
                      alt={item.alt}
                      onChange={(desktop_image, alt = item.alt) => {
                        const next = [...bannerList]
                        next[idx] = { ...item, desktop_image, alt }
                        setConfig({ ...config, [bannerKey]: next })
                      }}
                    />
                    <MediaField
                      label="تصویر موبایل (اختیاری)"
                      value={item.mobile_image ?? ""}
                      alt={item.alt}
                      onChange={(mobile_image, alt = item.alt) => {
                        const next = [...bannerList]
                        next[idx] = {
                          ...item,
                          mobile_image: mobile_image || undefined,
                          alt,
                        }
                        setConfig({ ...config, [bannerKey]: next })
                      }}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        aria-label={
                          type === "image" ? "لینک اختیاری تصویر" : "لینک بنر"
                        }
                        placeholder={
                          type === "image"
                            ? "لینک اختیاری"
                            : "Link (/landings/jackets)"
                        }
                        value={item.href}
                        onChange={(e) => {
                          const next = [...bannerList]
                          next[idx] = { ...item, href: e.target.value }
                          setConfig({ ...config, [bannerKey]: next })
                        }}
                      />
                      <Input
                        aria-label="متن جایگزین بنر"
                        placeholder="متن جایگزین (Alt)"
                        value={item.alt ?? ""}
                        onChange={(e) => {
                          const next = [...bannerList]
                          next[idx] = { ...item, alt: e.target.value }
                          setConfig({ ...config, [bannerKey]: next })
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(type === "category_row" || type === "trust_badges") && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Text size="small" weight="plus">
                    Items ({tileList.length})
                  </Text>
                  <Button
                    size="small"
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        items: [
                          ...tileList,
                          { title: "", image: "", href: "/products" },
                        ],
                      })
                    }
                  >
                    + Add Item
                  </Button>
                </div>
                {tileList.map((item, idx) => (
                  <div
                    key={idx}
                    className="border-ui-border-base flex flex-col gap-2 rounded border p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Text size="xsmall" weight="plus">
                          Item #{idx + 1}
                        </Text>
                      </div>
                      <Button
                        size="small"
                        variant="transparent"
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            items: tileList.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Title"
                        value={item.title}
                        onChange={(e) => {
                          const next = [...tileList]
                          next[idx] = { ...item, title: e.target.value }
                          setConfig({ ...config, items: next })
                        }}
                      />
                      <Input
                        placeholder="Link (optional)"
                        value={item.href ?? ""}
                        onChange={(e) => {
                          const next = [...tileList]
                          next[idx] = { ...item, href: e.target.value }
                          setConfig({ ...config, items: next })
                        }}
                      />
                    </div>
                    <MediaField
                      label="تصویر کارت"
                      value={item.image}
                      alt={item.title}
                      onChange={(image, title = item.title) => {
                        const next = [...tileList]
                        next[idx] = { ...item, image, title }
                        setConfig({ ...config, items: next })
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {type === "brand_marquee" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Label size="small">Reverse Scroll Direction</Label>
                  <Switch
                    checked={Boolean(config.reverse)}
                    onCheckedChange={(checked) =>
                      setConfig({ ...config, reverse: checked })
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Text size="small" weight="plus">
                    Brand Cards ({brandItems.length})
                  </Text>
                  <Button
                    size="small"
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        brand_items: [
                          ...brandItems,
                          { image: "", href: "/brands/dorsa", alt: "" },
                        ],
                      })
                    }
                  >
                    + Add Brand Card
                  </Button>
                </div>
                {brandItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="border-ui-border-base flex min-w-0 flex-col gap-2 rounded border p-2.5"
                  >
                    <div className="grid flex-1 gap-2 sm:grid-cols-2">
                      <MediaField
                        label="تصویر برند"
                        value={item.image}
                        alt={item.alt}
                        onChange={(image, alt = item.alt) => {
                          const next = [...brandItems]
                          next[idx] = { ...item, image, alt }
                          setConfig({ ...config, brand_items: next })
                        }}
                      />
                      <Input
                        aria-label="لینک برند"
                        placeholder="Link (/brands/...)"
                        value={item.href}
                        onChange={(e) => {
                          const next = [...brandItems]
                          next[idx] = { ...item, href: e.target.value }
                          setConfig({ ...config, brand_items: next })
                        }}
                      />
                    </div>
                    <EditorialField
                      label="متن جایگزین تصویر برند"
                      value={item.alt}
                      onChange={(alt) => {
                        const next = [...brandItems]
                        next[idx] = { ...item, alt }
                        setConfig({ ...config, brand_items: next })
                      }}
                    />
                    <Button
                      size="small"
                      variant="transparent"
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          brand_items: brandItems.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {(type === "amazing_carousel" || type === "simple_carousel") && (
              <div className="flex flex-col gap-3">
                {type === "amazing_carousel" && (
                  <div className="flex flex-col gap-1">
                    <Label size="small">
                      Countdown End ISO Date (optional)
                    </Label>
                    <Input
                      value={config.end_date_time ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          end_date_time: e.target.value || null,
                        })
                      }
                      placeholder="2026-12-31T23:59:59Z"
                    />
                  </div>
                )}
                <ProductSourceEditor
                  value={config.source ?? DEFAULT_SOURCE}
                  onChange={(source) => setConfig({ ...config, source })}
                />
              </div>
            )}

            {type === "tab_carousel" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Text size="small" weight="plus">
                    Tabs ({tabList.length})
                  </Text>
                  <Button
                    size="small"
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        tabs: [
                          ...tabList,
                          {
                            title: `Tab ${tabList.length + 1}`,
                            href: "/products",
                            source: { ...DEFAULT_SOURCE },
                          },
                        ],
                      })
                    }
                  >
                    + Add Tab
                  </Button>
                </div>
                {tabList.map((tab, idx) => (
                  <div
                    key={idx}
                    className="border-ui-border-base flex flex-col gap-2 rounded border p-3"
                  >
                    <div className="flex items-center justify-between">
                      <Text size="small" weight="plus">
                        Tab #{idx + 1}
                      </Text>
                      <Button
                        size="small"
                        variant="transparent"
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            tabs: tabList.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="عنوان تب"
                        value={tab.title}
                        onChange={(e) => {
                          const next = [...tabList]
                          next[idx] = { ...tab, title: e.target.value }
                          setConfig({ ...config, tabs: next })
                        }}
                      />
                      <Input
                        placeholder="لینک مشاهده همه تب"
                        value={tab.href ?? ""}
                        onChange={(e) => {
                          const next = [...tabList]
                          next[idx] = { ...tab, href: e.target.value }
                          setConfig({ ...config, tabs: next })
                        }}
                      />
                    </div>
                    <ProductSourceEditor
                      value={tab.source ?? DEFAULT_SOURCE}
                      onChange={(source) => {
                        const next = [...tabList]
                        next[idx] = { ...tab, source }
                        setConfig({ ...config, tabs: next })
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </fieldset>
        </Drawer.Body>
        <Drawer.Footer>
          <Button
            variant="secondary"
            size="small"
            type="button"
            onClick={() => onOpenChange(false)}
          >
            {t("actions.cancel")}
          </Button>
          <Button
            size="small"
            type="button"
            isLoading={createSection.isPending || updateSection.isPending}
            disabled={uploading}
            onClick={handleSave}
          >
            {t("actions.save")}
          </Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}
