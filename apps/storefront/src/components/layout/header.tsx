"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useCommerce } from "@/lib/commerce"
import { STOREFRONT_BRAND } from "@/lib/storefront-bootstrap"
import type { CatalogBrand, CatalogProduct } from "@/lib/medusa"
import { categoriesFrom, matchesProduct, matchesText } from "../catalog/catalog"
import { Announcement } from "./announcement"
import { Icon, Media, Modal, number } from "./ui"

export function Header({
  products,
  brands,
}: {
  products: CatalogProduct[]
  brands: CatalogBrand[]
}) {
  const { cart, customer, wishlist, openCart, isDemoCart, storefrontContent } = useCommerce()
  const { global } = storefrontContent
  const brand = global?.brand_name ?? STOREFRONT_BRAND.brand_name
  const navigation = global?.navigation ?? []
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState("")
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const router = useRouter()
  const pathname = usePathname()
  const isPdp = /^\/products?\/[^/]+\/?$/.test(pathname)
  const isCart = pathname === "/cart"
  const isTwoTier = isPdp || isCart

  const categories = categoriesFrom(products)
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const activeMenu = navigation.find((item) => item.slug === activeMenuId)
  const jackets = navigation.find((item) => item.slug === "jackets")
  const visibleNav = navigation.filter(({ slug }) =>
    isTwoTier ? slug !== "jackets" && slug !== "sale" && (slug !== "digital" || isCart) : slug !== "digital"
  )

  const suggestions = query.trim()
    ? products.filter((product) => matchesProduct(product, query)).slice(0, 6)
    : []
  const matchingCategories = query.trim()
    ? categories
        .filter((category) =>
          matchesText(query, category.name, category.handle)
        )
        .slice(0, 5)
    : []
  const matchingBrands = query.trim()
    ? brands
        .filter((brand) => matchesText(query, brand.name, brand.handle))
        .slice(0, 5)
    : []

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveMenuId(null)
        setMobileNav(false)
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setSearch(true)
      }
    }
    const onPointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      ) {
        setActiveMenuId(null)
        setMobileNav(false)
      }
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("pointerdown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("pointerdown", onPointer)
    }
  }, [])

  function closeAll() {
    setActiveMenuId(null)
    setMobileNav(false)
    setSearch(false)
  }

  const categoryButtons = visibleNav.map((item) =>
    item.groups?.length || item.images?.length ? (
      <button
        key={item.slug}
        type="button"
        className="ds-nav-tab"
        aria-expanded={activeMenuId === item.slug}
        onMouseEnter={() => setActiveMenuId(item.slug)}
        onClick={(event) => setActiveMenuId((cur) =>
          event.detail === 0 && cur === item.slug ? null : item.slug
        )}
      >
        {item.title}
      </button>
    ) : (
      <Link
        key={item.slug}
        href={item.href}
        className={`ds-nav-tab${item.slug === "sale" ? " ds-nav-tab-sale" : ""}`}
        data-active={pathname === item.href ? "true" : undefined}
        onMouseEnter={() => setActiveMenuId(null)}
        onClick={closeAll}
      >
        {item.title}
      </Link>
    )
  )

  if (pathname === "/checkout/shipping" || pathname === "/checkout/payment") return null

  return (
    <header
      className={`ds-header${isTwoTier ? " ds-header-pdp" : ""}${isCart ? " ds-header-cart" : ""}`}
      ref={headerRef}
      onMouseLeave={() => setActiveMenuId(null)}
    >
      <Announcement
        placement={isPdp ? "product" : isCart ? "cart" : pathname.startsWith("/checkout/") ? "checkout" : "storefront"}
        className={isTwoTier ? "ds-pdp-masthead" : undefined}
        fallback={isTwoTier ? (
          isCart && (isDemoCart || Number(process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD) > 0)
            ? "همراه با ارسال رایگان"
            : `فروشگاه ${brand}`
        ) : undefined}
      />
      <div className="ds-header-inner">
        <div className="ds-header-start">
          <button
            className="ds-icon-btn ds-mobile-trigger"
            type="button"
            aria-label="منو"
            aria-expanded={mobileNav}
            onClick={() => setMobileNav((v) => !v)}
          >
            <Icon name="menu" size={22} />
          </button>

          <Link
            className="ds-logo-link"
            href="/"
            onClick={closeAll}
            aria-label={brand}
          >
            <img
              src={global?.logo ?? STOREFRONT_BRAND.logo}
              alt={brand}
              width={146}
              height={24}
            />
          </Link>

          {isTwoTier ? (
            <nav className="ds-nav-tabs" aria-label="استایل‌ها">
              <Link
                href="/products"
                className="ds-nav-tab"
                data-active="true"
                onClick={closeAll}
              >
                همه استایل‌ها
              </Link>
              {visibleNav.slice(0, 3).map((item) => (
                <Link
                  key={item.slug}
                  href={item.href}
                  className="ds-nav-tab"
                  onClick={closeAll}
                >
                  {item.title}
                </Link>
              ))}
            </nav>
          ) : (
            <nav className="ds-nav-tabs" aria-label={`دسته‌بندی‌های ${brand}`}>
              {categoryButtons.length ? categoryButtons : (
                <Link href="/products" className="ds-nav-tab" onClick={closeAll}>
                  همه محصولات
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="ds-header-end">
          <button
            className="ds-search-box"
            type="button"
            aria-label={`جستجو در ${brand}`}
            onClick={() => setSearch(true)}
          >
            <Icon name="search" size={18} />
            <span>
              جستجو در <strong>{brand}</strong>
            </span>
          </button>

          <div className="ds-header-actions">
            <Link
              className="ds-auth-btn"
              href="/profile"
              aria-label={customer ? "حساب کاربری" : "ورود یا ثبت نام"}
              onClick={closeAll}
            >
              <Icon
                name={isTwoTier && !customer ? "login" : "user"}
                size={20}
              />
              <span>{customer ? "حساب کاربری" : "ورود | ثبت نام"}</span>
            </Link>

            <Link
              className="ds-icon-btn"
              href={customer ? "/profile/favorites" : "/wishlist"}
              aria-label={`علاقه‌مندی‌ها، ${number(wishlist.length)} کالا`}
              onClick={closeAll}
            >
              <Icon name="heart" size={22} />
              {wishlist.length > 0 && (
                <span className="ds-cart-badge">{number(wishlist.length)}</span>
              )}
            </Link>

            <button
              className="ds-icon-btn"
              type="button"
              aria-label={`سبد خرید، ${number(count)} کالا`}
              onClick={() => {
                closeAll()
                openCart()
              }}
            >
              <Icon name={isTwoTier ? "cart" : "bag"} size={22} />
              {count > 0 && (
                <span className="ds-cart-badge">{number(count)}</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {isTwoTier && categoryButtons.length > 0 && (
        <nav
          className="ds-nav-tabs ds-pdp-categories"
          aria-label={`دسته‌بندی‌های ${brand}`}
        >
          {categoryButtons}
        </nav>
      )}

      {activeMenu && (
        <div className="ds-mega">
          <div className="ds-mega-inner">
            <div className="ds-mega-top">
              <Link
                className="ds-mega-all"
                href={activeMenu.href}
                onClick={closeAll}
              >
                همه محصولات {activeMenu.title}
                <Icon name="left" size={14} />
              </Link>
              {jackets && (
                <Link className="ds-mega-all" href={jackets.href} onClick={closeAll}>
                  لندینگ {jackets.title}
                  <Icon name="left" size={14} />
                </Link>
              )}
            </div>
            <div className="ds-mega-cols">
              {activeMenu.groups?.map((sub, index) => (
                <div className="ds-mega-col" key={index}>
                  <h3>
                    {sub.href ? <Link href={sub.href} onClick={closeAll}>{sub.heading}</Link> : sub.heading}
                  </h3>
                  <ul>
                    {sub.links.map((leaf, linkIndex) => (
                      <li key={linkIndex}>
                        <Link href={leaf.href} onClick={closeAll}>
                          {leaf.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {!!activeMenu.images?.length && (
              <div className="ds-mega-images">
                {activeMenu.images.map(({ href, image, title }, index) => (
                  <Link key={index} href={href ?? activeMenu.href} onClick={closeAll}>
                    <img src={image} alt={title} loading="lazy" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {mobileNav && (
        <nav className="ds-mobile-drawer" aria-label="منوی موبایل">
          <div className="ds-mobile-drawer-links">
            {navigation.filter(({ slug }) => slug !== "digital").map((item) => (
              <div className="ds-mobile-nav-item" key={item.slug}>
                <Link href={item.href} className={item.slug === "sale" ? "ds-nav-tab-sale" : undefined} onClick={closeAll}>
                  {item.title}
                </Link>
                {!!(item.groups?.length || item.images?.length) && (
                  <details>
                    <summary aria-label={`زیرمنوی ${item.title}`}><Icon name="left" size={13} /></summary>
                    <div className="ds-mobile-submenu">
                      {item.groups?.map((group, index) => (
                        <section key={index}>
                          <h3>{group.href ? <Link href={group.href} onClick={closeAll}>{group.heading}</Link> : group.heading}</h3>
                          {group.links.map((link, linkIndex) => (
                            <Link key={linkIndex} href={link.href} onClick={closeAll}>{link.title}</Link>
                          ))}
                        </section>
                      ))}
                      {item.images?.map(({ href, title }, index) => (
                        <Link key={index} href={href ?? item.href} onClick={closeAll}>{title}</Link>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
            <Link href="/products" onClick={closeAll}>
              همه محصولات
            </Link>
          </div>
        </nav>
      )}

      {search && (
        <Modal label={`جستجو در ${brand}`} onClose={() => setSearch(false)}>
          <form
            className="store-search-form"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              if (query.trim()) {
                closeAll()
                router.push(
                  `/products?${new URLSearchParams({ q: query.trim() })}`
                )
              }
            }}
          >
            <input
              autoFocus
              name="q"
              type="search"
              value={query}
              maxLength={150}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو در محصولات، برندها و دسته‌بندی‌ها..."
              aria-label="عبارت جستجو"
            />
            <button
              type="submit"
              className="store-button"
              disabled={!query.trim()}
            >
              جستجو
            </button>
          </form>
          {query.trim() ? (
            <div className="store-search-results">
              {suggestions.length > 0 && (
                <section>
                  <h3>محصولات</h3>
                  {suggestions.map((product) => (
                    <Link
                      key={product.id}
                      href={`/product/${encodeURIComponent(product.handle)}`}
                      onClick={closeAll}
                    >
                      <Media src={product.images[0]} alt="" />
                      {product.title}
                    </Link>
                  ))}
                </section>
              )}
              {matchingCategories.length > 0 && (
                <section>
                  <h3>دسته‌بندی‌ها</h3>
                  {matchingCategories.map((category) => (
                    <Link
                      key={category.handle}
                      href={`/categories/${encodeURIComponent(category.handle)}`}
                      onClick={closeAll}
                    >
                      {category.name}
                      <Icon name="left" size={13} />
                    </Link>
                  ))}
                </section>
              )}
              {matchingBrands.length > 0 && (
                <section>
                  <h3>برندها</h3>
                  {matchingBrands.map((brand) => (
                    <Link
                      key={brand.id}
                      href={`/brands/${encodeURIComponent(brand.handle)}`}
                      onClick={closeAll}
                    >
                      {brand.name}
                      <Icon name="left" size={13} />
                    </Link>
                  ))}
                </section>
              )}
              {!suggestions.length &&
                !matchingCategories.length &&
                !matchingBrands.length && (
                  <p role="status">پیشنهادی برای این عبارت پیدا نشد.</p>
                )}
            </div>
          ) : !!global?.popular_searches?.length && (
            <div className="store-search-results">
              <section>
                <h3>جستجوهای محبوب</h3>
                {global.popular_searches.map(({ title, href }, index) => (
                  <Link key={index} href={href} onClick={closeAll}>
                    {title}
                    <Icon name="left" size={13} />
                  </Link>
                ))}
              </section>
            </div>
          )}
        </Modal>
      )}
    </header>
  )
}
