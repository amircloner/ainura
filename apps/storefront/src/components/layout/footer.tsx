"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { useCommerce } from "@/lib/commerce"
import { STOREFRONT_BRAND } from "@/lib/storefront-bootstrap"
import { Icon } from "./ui"

export function Footer() {
  const pathname = usePathname()
  const [expanded, setExpanded] = useState(false)
  const isHome = pathname === "/"
  const { storefrontContent: { global } } = useCommerce()
  const brand = global?.brand_name ?? STOREFRONT_BRAND.brand_name
  const footer = global?.footer

  if (pathname === "/cart" || pathname === "/checkout/shipping" || pathname === "/checkout/payment") return null

  return (
    <footer className="ds-footer">
      <div className="ds-footer-top">
        <Link href="/" aria-label={brand}>
          <img
            src={global?.logo ?? STOREFRONT_BRAND.logo}
            alt={brand}
            width={195}
            height={24}
          />
        </Link>

        {(footer?.support || footer?.phone) && (
          <div className="ds-footer-support">
            {footer.support && <p className="ds-footer-support-text">{footer.support}</p>}
            {footer.support && footer.phone && <div className="ds-footer-vsep" />}
            {footer.phone && (
              <div className="ds-footer-phone-wrap">
                <span>{footer.phone.href.startsWith("tel:") ? "تلفن پشتیبانی:" : "تماس با پشتیبانی:"}</span>
                <a href={footer.phone.href} className="ds-footer-phone" dir="ltr">
                  {footer.phone.title}
                </a>
              </div>
            )}
            <span className="ds-footer-support-icon" aria-hidden="true">
              <Icon name="shield" size={18} />
            </span>
          </div>
        )}
      </div>

      {isHome && (footer?.about || !!footer?.badges?.length) && (
        <div className="ds-footer-about">
          {footer?.about && (
            <div className="ds-footer-about-copy">
              <h2>فروشگاه اینترنتی مد و لباس {brand}</h2>
              <p data-clamped={expanded ? undefined : "true"}>{footer.about}</p>
              <button type="button" className="ds-footer-more-btn" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
                {expanded ? "مشاهده کمتر" : "مشاهده بیشتر"}
                <Icon name="left" size={14} />
              </button>
            </div>
          )}

          {!!footer?.badges?.length && (
            <div className="ds-footer-seals">
              {footer.badges.map(({ title, image, href }, index) => (
                <div className="ds-footer-seal" key={index}>
                  {href ? (
                    <Link href={href}><img src={image} alt={title} loading="lazy" /></Link>
                  ) : (
                    <img src={image} alt={title} loading="lazy" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!!(footer?.groups?.length || footer?.socials?.length) && (
        <nav className="ds-footer-groups" aria-label="پیوندهای فروشگاه">
          {footer.groups?.map((group, index) => (
            <section key={index}>
              <h2>{group.title}</h2>
              {group.links.map(({ title, href }, linkIndex) => (
                <Link key={linkIndex} href={href}>{title}</Link>
              ))}
            </section>
          ))}
          {!!footer.socials?.length && (
            <section>
              <h2>شبکه‌های اجتماعی</h2>
              {footer.socials.map(({ title, href }, index) => (
                <Link key={index} href={href}>{title}</Link>
              ))}
            </section>
          )}
        </nav>
      )}
      {footer?.copyright && (
        <div className="ds-footer-bottom">
          <p>{footer.copyright}</p>
          <p dir="ltr">digistyle.com - 2026 © Copyright</p>
        </div>
      )}
    </footer>
  )
}
