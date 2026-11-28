import { BaseFilterable, OperatorMap } from "../../dal"

export interface StoreCurrencyDTO {
  /**
   * The ID of the store currency.
   */
  id: string
  /**
   * The currency code of the store currency.
   */
  currency_code: string
  /**
   * Whether the currency is the default one for the store.
   */
  is_default: boolean
  /**
   * The store ID associated with the currency.
   */
  store_id: string
  /**
   * The created date of the currency
   */
  created_at: string
  /**
   * The updated date of the currency
   */
  updated_at: string
  /**
   * The deleted date of the currency
   */
  deleted_at: string | null
}

export interface StoreLocaleDTO {
  /**
   * The ID of the store locale.
   */
  id: string
  /**
   * The locale code of the store locale.
   */
  locale_code: string
  /**
   * The store ID associated with the locale.
   */
  store_id: string
  /**
   * The created date of the locale.
   */
  created_at: string
  /**
   * The updated date of the locale.
   */
  updated_at: string
  /**
   * The deleted date of the locale.
   */
  deleted_at: string | null
}

/**
 * The store details.
 */
export interface StoreDTO {
  /**
   * The ID of the store.
   */
  id: string

  /**
   * The name of the store.
   */
  name: string

  /**
   * The supported currency codes of the store.
   */
  supported_currencies?: StoreCurrencyDTO[]

  /**
   * The supported locale codes of the store.
   */
  supported_locales?: StoreLocaleDTO[]

  /**
   * The associated default sales channel's ID.
   */
  default_sales_channel_id?: string

  /**
   * The associated default region's ID.
   */
  default_region_id?: string

  /**
   * The associated default location's ID.
   */
  default_location_id?: string

  /**
   * Holds custom data in key-value pairs.
   */
  metadata: Record<string, any> | null

  /**
   * The created at of the store.
   */
  created_at: string

  /**
   * The updated at of the store.
   */
  updated_at: string
}

/**
 * The filters to apply on the retrieved stores.
 */
export interface FilterableStoreProps extends BaseFilterable<FilterableStoreProps> {
  /**
   * Find stores by name through this search term.
   */
  q?: string
  /**
   * The IDs to filter the stores by.
   */
  id?: string | string[]

  /**
   * Filter stores by their names.
   */
  name?: string | string[]
  /**
   * Filter stores by their associated default sales channel's ID.
   */
  default_sales_channel_id?: string | string[] | OperatorMap<string | string[]>
}

export type StorefrontPageType =
  "home" | "landing" | "content" | "global" | "template"

export type StorefrontTemplateKey =
  | "catalog"
  | "product"
  | "wishlist"
  | "cart"
  | "shipping"
  | "payment"
  | "confirmation"
  | "account"
  | "profile"

export interface StorefrontLink {
  title: string
  href: string
}

export interface StorefrontNavItem extends StorefrontLink {
  slug: string
  groups?: { heading: string; href?: string; links: StorefrontLink[] }[]
  images?: StorefrontTileItem[]
}

/** Published presentation shared across storefront routes. */
export interface StorefrontGlobalConfig {
  brand_name?: string
  logo?: string
  announcement?: {
    enabled: boolean
    text?: string
    desktop_image?: string
    mobile_image?: string
    href?: string
    alt?: string
    placements?: ("storefront" | "product" | "cart" | "checkout")[]
    starts_at?: string
    ends_at?: string
  }
  navigation?: StorefrontNavItem[]
  popular_searches?: StorefrontLink[]
  footer?: {
    about?: string
    support?: string
    phone?: StorefrontLink
    copyright?: string
    groups?: { title: string; links: StorefrontLink[] }[]
    socials?: StorefrontLink[]
    badges?: StorefrontTileItem[]
  }
}

/** Optional content slots; none of these fields configure commerce behaviors. */
export interface StorefrontTemplateConfig {
  heading?: string
  description?: string
  empty_title?: string
  empty_description?: string
  empty_image?: string
  help_links?: StorefrontLink[]
}

export interface StorefrontEditorialConfig {
  seo_title?: string
  seo_description?: string
}

export type StorefrontPageConfig =
  StorefrontGlobalConfig | StorefrontTemplateConfig | StorefrontEditorialConfig

export type StorefrontSectionType =
  | "hero_banner"
  | "category_row"
  | "brand_marquee"
  | "amazing_carousel"
  | "tab_carousel"
  | "simple_carousel"
  | "two_banner"
  | "four_banner"
  | "trust_badges"
  | "rich_text"
  | "image"

export interface StorefrontProductSource {
  mode: "manual" | "filter" | "hybrid"
  product_ids?: string[]
  category_id?: string | null
  brand_id?: string | null
  collection_id?: string | null
  on_sale?: boolean
  sort?: "newest" | "discount" | "price_asc" | "price_desc"
  limit?: number
}

export interface StorefrontBannerItem {
  desktop_image: string
  mobile_image?: string
  href: string
  alt?: string
}

export interface StorefrontTileItem {
  title: string
  image: string
  href?: string
}

export interface StorefrontBrandBannerItem {
  image: string
  href: string
  alt?: string
}

export interface StorefrontTabConfig {
  title: string
  href?: string
  source: StorefrontProductSource
}

export interface StorefrontSectionConfig {
  slides?: StorefrontBannerItem[]
  banners?: StorefrontBannerItem[]
  items?: StorefrontTileItem[]
  brand_items?: StorefrontBrandBannerItem[]
  reverse?: boolean
  end_date_time?: string | null
  source?: StorefrontProductSource
  tabs?: StorefrontTabConfig[]
  text?: string
}

export interface StorefrontSectionDTO {
  id: string
  page_id: string
  page?: StorefrontPageDTO
  type: StorefrontSectionType
  title?: string | null
  href?: string | null
  rank: number
  is_active: boolean
  config: StorefrontSectionConfig
  metadata?: Record<string, unknown> | null
  created_at: string | Date
  updated_at: string | Date
  deleted_at?: string | Date | null
}

export interface StorefrontPageDTO {
  id: string
  slug: string
  title: string
  subtitle?: string | null
  page_type: StorefrontPageType
  is_active: boolean
  sections?: StorefrontSectionDTO[]
  /** Last saved revision of this document and its sections. */
  draft_version: number
  config?: StorefrontPageConfig
  metadata?: Record<string, unknown> | null
  created_at: string | Date
  updated_at: string | Date
  deleted_at?: string | Date | null
}

export interface StorefrontPublicationDTO {
  id: string
  page_id: string
  slug: string
  title: string
  subtitle?: string | null
  page_type: StorefrontPageType
  /** Revision copied atomically from the draft at publication. */
  draft_version: number
  published_at: string | Date
  is_active: boolean
  snapshot: {
    config: StorefrontPageConfig
    sections: Pick<
      StorefrontSectionDTO,
      "id" | "type" | "rank" | "title" | "href" | "config"
    >[]
  }
  created_at: string | Date
  updated_at: string | Date
  deleted_at?: string | Date | null
}

export interface FilterableStorefrontPublicationProps extends BaseFilterable<FilterableStorefrontPublicationProps> {
  id?: string | string[]
  page_id?: string | string[]
  slug?: string | string[]
  page_type?: StorefrontPageType | StorefrontPageType[]
  is_active?: boolean
}

export interface StorefrontColorDTO {
  id: string
  name: string
  hex_code: string
  metadata?: Record<string, unknown> | null
  created_at: string | Date
  updated_at: string | Date
  deleted_at?: string | Date | null
}

export interface FilterableStorefrontPageProps extends BaseFilterable<FilterableStorefrontPageProps> {
  q?: string
  id?: string | string[] | OperatorMap<string | string[]>
  slug?: string | string[] | OperatorMap<string | string[]>
  page_type?: StorefrontPageType | StorefrontPageType[]
  is_active?: boolean
}

export interface FilterableStorefrontSectionProps extends BaseFilterable<FilterableStorefrontSectionProps> {
  id?: string | string[] | OperatorMap<string | string[]>
  page_id?: string | string[] | OperatorMap<string | string[]>
  type?: StorefrontSectionType | StorefrontSectionType[]
  is_active?: boolean
}

export interface FilterableStorefrontColorProps extends BaseFilterable<FilterableStorefrontColorProps> {
  q?: string
  id?: string | string[] | OperatorMap<string | string[]>
  name?: string | string[] | OperatorMap<string | string[]>
}
