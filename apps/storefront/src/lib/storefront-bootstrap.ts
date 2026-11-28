import type { StoreTypes } from "@medusajs/types"
import { STOREFRONT_BOOTSTRAP_NAV } from "../components/layout/static-nav.ts"

export const STOREFRONT_BRAND = {
  brand_name: "دیجی‌استایل",
  logo: "/digistyle/logo.svg",
}

export const STOREFRONT_GLOBAL_BOOTSTRAP: StoreTypes.StorefrontGlobalConfig = {
  ...STOREFRONT_BRAND,
  navigation: STOREFRONT_BOOTSTRAP_NAV,
  popular_searches: [
    { title: "کاپشن زنانه و مردانه", href: "/landings/jackets" },
    {
      title: "کاپشن زنانه شمعی ام کی مدل L2005",
      href: "/product/22797531-%DA%A9%D8%A7%D9%BE%D8%B4%D9%86-%D8%B2%D9%86%D8%A7%D9%86%D9%87-%D8%B4%D9%85%D8%B9%DB%8C-%D8%A7%D9%85-%DA%A9%DB%8C-%D9%85%D8%AF%D9%84-l2005",
    },
    { title: "خوش‌قیمت‌های امروز", href: "/products?sale=1&sort=discount" },
  ],
  footer: {
    support: "۷ روز هفته، ۲۴ ساعته پاسخگوی شما هستیم",
    phone: { title: "۰۲۱-۶۱۹۳۰۳۰۰", href: "tel:02161930300" },
    about:
      "پس از تجربه‌ی موفق فروشگاه اینترنتی دیجی‌کالا به صورت تخصصی پا به عرصه مد، پوشاک و سبک زندگی گذاشت تا همان تجربه‌ی شیرین، در قالبی نو تکرار شود. در دیجی‌استایل، می‌توانید همه آنچه مرتبط با مد و پوشاک است؛ از انواع لباس، کیف و کفش تا محصولات آرایشی و بهداشتی، لوازم خانه و اکسسوری‌هایی مانند ساعت مچی و عینک آفتابی را با تخفیف ویژه در حراج‌ها پیدا کنید و به سادگی یک ست کامل از جدیدترین برندهای معتبر ایرانی و خارجی را بخرید.",
    badges: [
      { title: "نشان ملی ثبت", image: "/digistyle/rezi.png" },
      { title: "نماد کسب و کارهای مجازی", image: "/digistyle/kasbokar.png" },
      { title: "نماد اعتماد الکترونیک", image: "/digistyle/enamad.png" },
    ],
    copyright:
      "کلیه حقوق این سایت متعلق به شرکت نوآوران فن آوازه (فروشگاه اینترنتی دیجی‌استایل) می‌باشد.",
  },
}

export const STOREFRONT_TEMPLATE_BOOTSTRAP: Record<
  StoreTypes.StorefrontTemplateKey,
  StoreTypes.StorefrontTemplateConfig
> = {
  catalog: {
    heading: "همه محصولات",
    empty_title: "محصولی پیدا نشد",
    empty_description: "فیلترها یا عبارت جستجو را تغییر دهید.",
  },
  product: { heading: "کالاهای مشابه" },
  wishlist: {
    heading: "علاقه‌مندی‌ها",
    empty_description: "هنوز محصولی ذخیره نکرده‌اید.",
  },
  cart: {
    heading: "سبد خرید",
    empty_title: "سبد خرید شما خالی است!",
    empty_description: "نگاهی به محصولات بیندازید و استایل خودتان را بسازید",
    empty_image: "/digistyle/cart-empty.webp",
  },
  shipping: {
    heading: "آدرس و زمان ارسال",
    empty_title: "سبد خرید شما خالی است!",
  },
  payment: { heading: "روش پرداخت", empty_title: "سبد خرید شما خالی است!" },
  confirmation: { heading: "سفارش شما ثبت شد" },
  account: {
    heading: "ورود یا ثبت‌نام",
    description:
      "برای ورود به حساب یا ساخت حساب جدید، شمارهٔ موبایل خود را وارد کنید.",
  },
  profile: {
    heading: "حساب کاربری من",
    empty_title: "هنوز محصولی به علاقه‌مندی‌ها اضافه نکرده‌اید.",
  },
}
