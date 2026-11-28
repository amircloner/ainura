import type { StoreTypes } from "@medusajs/types"

const legacyMenu = [
  {
    "id": 3,
    "title": "زنانه",
    "href": "/categories/womens-apparel",
    "children": [
      {
        "id": 98,
        "title": "لباس زنانه",
        "href": "/categories/women-clothing",
        "items": [
          {
            "id": 103,
            "title": "خرید لباس زنانه",
            "href": "/categories/women-clothing"
          }
        ]
      },
      {
        "id": 99,
        "title": "کیف",
        "href": "/categories/women-accessories",
        "items": [
          {
            "id": 131,
            "title": "خرید کیف زنانه",
            "href": "/products"
          }
        ]
      },
      {
        "id": 100,
        "title": "کفش",
        "href": "/categories/women-shoes",
        "items": [
          {
            "id": 141,
            "title": "خرید کفش زنانه",
            "href": "/products"
          }
        ]
      },
      {
        "id": 101,
        "title": "اکسسوری",
        "href": "/categories/women-accessories",
        "items": [
          {
            "id": 157,
            "title": "خرید اکسسوری زنانه",
            "href": "/products"
          },
          {
            "id": 466,
            "title": "خرید ساعت زنانه",
            "href": "/products"
          }
        ]
      },
      {
        "id": 102,
        "title": "ورزشی",
        "href": "/categories/women-sportwear",
        "items": [
          {
            "id": 185,
            "title": "خرید ورزشی زنانه",
            "href": "/products"
          }
        ]
      }
    ]
  },
  {
    "id": 1,
    "title": "مردانه",
    "href": "/categories/mens-apparel",
    "children": [
      {
        "id": 6,
        "title": "لباس",
        "href": "/categories/men-clothing",
        "items": [
          {
            "id": 15,
            "title": "خرید لباس مردانه",
            "href": "/categories/men-clothing"
          }
        ]
      },
      {
        "id": 7,
        "title": "کیف",
        "href": "/categories/men-accessories",
        "items": [
          {
            "id": 36,
            "title": "خرید کیف مردانه",
            "href": "/categories/men-accessories"
          }
        ]
      },
      {
        "id": 8,
        "title": "کفش",
        "href": "/categories/men-shoes",
        "items": [
          {
            "id": 47,
            "title": "خرید کفش مردانه",
            "href": "/categories/men-shoes"
          }
        ]
      },
      {
        "id": 13,
        "title": "اکسسوری",
        "href": "/categories/men-accessories",
        "items": [
          {
            "id": 61,
            "title": "خرید اکسسوری مردانه",
            "href": "/categories/men-accessories"
          },
          {
            "id": 456,
            "title": "خرید ساعت مردانه",
            "href": "/products"
          },
          {
            "id": 538,
            "title": "زیورآلات مردانه",
            "href": "/categories/men-jewelry"
          }
        ]
      },
      {
        "id": 14,
        "title": "ورزشی",
        "href": "/categories/men-sportswear",
        "items": [
          {
            "id": 320,
            "title": "خرید ورزشی مردانه",
            "href": "/categories/men-sportswear"
          }
        ]
      }
    ]
  },
  {
    "id": 5,
    "title": "بچگانه",
    "href": "/categories/kids-apparel",
    "children": [
      {
        "id": 202,
        "title": "لباس",
        "href": "/categories/kids-clothes",
        "items": [
          {
            "id": 205,
            "title": "نوزادی",
            "href": "/categories/kids-clothes"
          },
          {
            "id": 206,
            "title": "دخترانه",
            "href": "/products"
          },
          {
            "id": 207,
            "title": "پسرانه",
            "href": "/products"
          }
        ]
      },
      {
        "id": 203,
        "title": "کفش",
        "href": "/categories/kids-footwear",
        "items": [
          {
            "id": 240,
            "title": "نوزادی",
            "href": "/products"
          },
          {
            "id": 241,
            "title": "دخترانه",
            "href": "/products"
          },
          {
            "id": 242,
            "title": "پسرانه",
            "href": "/products"
          }
        ]
      },
      {
        "id": 204,
        "title": "اکسسوری",
        "href": "/categories/unikids-accessories",
        "items": [
          {
            "id": 261,
            "title": "نوزادی",
            "href": "/products"
          },
          {
            "id": 262,
            "title": "دخترانه",
            "href": "/products"
          },
          {
            "id": 263,
            "title": "پسرانه",
            "href": "/products"
          }
        ]
      }
    ]
  },
  {
    "id": 321,
    "title": "زیبایی و سلامت",
    "href": "/categories/personal-appliance",
    "children": [
      {
        "id": 322,
        "title": "عطر و ادکلن",
        "href": "/categories/perfume-all",
        "items": [
          {
            "id": 328,
            "title": "عطر و ادکلن زنانه",
            "href": "/categories/women-perfume"
          },
          {
            "id": 346,
            "title": "عطر جیبی",
            "href": "/categories/pocket-perfumes"
          },
          {
            "id": 535,
            "title": "اسپری",
            "href": "/categories/spray"
          },
          {
            "id": 327,
            "title": "عطر و ادکلن مردانه",
            "href": "/categories/perfume"
          },
          {
            "id": 338,
            "title": "ست عطر و ادکلن",
            "href": "/categories/perfumes-colognes-pack"
          },
          {
            "id": 531,
            "title": "بادی اسپلش",
            "href": "/categories/body-splash"
          }
        ]
      },
      {
        "id": 323,
        "title": "لوازم آرایشی",
        "href": "/categories/beauty",
        "items": [
          {
            "id": 351,
            "title": "آرایش صورت",
            "href": "/products"
          },
          {
            "id": 352,
            "title": "آرایش چشم و ابرو",
            "href": "/products"
          }
        ]
      },
      {
        "id": 324,
        "title": "مراقبت پوست",
        "href": "/categories/face-and-body-cream",
        "items": [
          {
            "id": 382,
            "title": "مراقبت پوست",
            "href": "/products"
          }
        ]
      },
      {
        "id": 325,
        "title": "آرایش و مراقبت مو",
        "href": "/categories/hair-care",
        "items": [
          {
            "id": 514,
            "title": "مراقبت مو",
            "href": "/products"
          }
        ]
      },
      {
        "id": 569,
        "title": "لوازم شخصی برقی",
        "href": "/categories/electrical-personal-care",
        "items": [
          {
            "id": 420,
            "title": "سشوار",
            "href": "/categories/hair-drier"
          },
          {
            "id": 421,
            "title": "اتو و حالت دهنده ی مو",
            "href": "/categories/hair-iron"
          },
          {
            "id": 423,
            "title": "اصلاح موی صورت",
            "href": "/categories/shaver"
          },
          {
            "id": 424,
            "title": "اصلاح موی سر",
            "href": "/categories/hair-trimmer"
          },
          {
            "id": 426,
            "title": "اصلاح موی بدن بانوان",
            "href": "/categories/epilator"
          },
          {
            "id": 427,
            "title": "اصلاح موی بدن آقایان",
            "href": "/categories/body-groom"
          }
        ]
      },
      {
        "id": 659,
        "title": "مکمل",
        "href": "/products",
        "items": [
          {
            "id": 660,
            "title": "پوست، مو و ناخن",
            "href": "/categories/supplement-skin-hair-nails"
          },
          {
            "id": 662,
            "title": "ویتامین‌ها و مواد معدنی",
            "href": "/categories/vitamins"
          },
          {
            "id": 661,
            "title": "کراتین",
            "href": "/categories/keratin"
          }
        ]
      }
    ]
  },
  {
    "id": 571,
    "title": "ورزش و سفر",
    "href": "/categories/sport-entertainment",
    "children": [
      {
        "id": 572,
        "title": "پوشاک ورزشی",
        "href": "/categories/sports-wear",
        "items": [
          {
            "id": 577,
            "title": "لباس ورزشی زنانه",
            "href": "/categories/women-sportwear"
          },
          {
            "id": 578,
            "title": "لباس ورزشی مردانه",
            "href": "/categories/men-sportswear"
          },
          {
            "id": 579,
            "title": "لباس ورزشی دخترانه",
            "href": "/categories/girls-sportswear"
          },
          {
            "id": 580,
            "title": "لباس ورزشی پسرانه",
            "href": "/categories/boys-sportswear"
          },
          {
            "id": 657,
            "title": "اکسسوری ورزشی",
            "href": "/categories/accessoeys"
          }
        ]
      },
      {
        "id": 573,
        "title": "کفش ورزشی",
        "href": "/categories/sport-shoes",
        "items": [
          {
            "id": 581,
            "title": "کفش ورزشی زنانه",
            "href": "/categories/women-sport-shoes-"
          },
          {
            "id": 582,
            "title": "کفش ورزشی مردانه",
            "href": "/categories/men-sport-shoes-"
          },
          {
            "id": 583,
            "title": "کفش ورزشی دخترانه",
            "href": "/categories/girls-sport-shoes"
          },
          {
            "id": 584,
            "title": "کفش ورزشی پسرانه",
            "href": "/categories/boys-sport-shoes"
          }
        ]
      },
      {
        "id": 575,
        "title": "لوازم ورزشی",
        "href": "/categories/sport",
        "items": [
          {
            "id": 645,
            "title": "ورزش های هوازی و تناسب اندام",
            "href": "/categories/aerobic"
          },
          {
            "id": 646,
            "title": "ورزش های توپی",
            "href": "/categories/ball-sports"
          },
          {
            "id": 653,
            "title": "ورزش های آبی",
            "href": "/categories/water-games"
          },
          {
            "id": 654,
            "title": "ورزش های رزمی",
            "href": "/categories/martial-arts"
          },
          {
            "id": 655,
            "title": "عصا",
            "href": "/categories/staff"
          },
          {
            "id": 656,
            "title": "ورزش های سواری",
            "href": "/categories/riding-sports"
          }
        ]
      },
      {
        "id": 576,
        "title": "لوازم سفر و کمپینگ",
        "href": "/categories/traveling-equipment",
        "items": [
          {
            "id": 647,
            "title": "کوه‌ نوردی و صخره نوردی",
            "href": "/categories/hiking-and-camping"
          },
          {
            "id": 648,
            "title": "لوازم سفر",
            "href": "/categories/travel-equipment"
          },
          {
            "id": 649,
            "title": "لوازم کمپینگ",
            "href": "/categories/camping-equipment"
          }
        ]
      }
    ]
  },
  {
    "id": 613,
    "title": "طلا",
    "href": "/categories/gold-silver",
    "children": [
      {
        "id": 614,
        "title": "زیورآلات طلا زنانه",
        "href": "/categories/women-gold-jewelry",
        "items": [
          {
            "id": 643,
            "title": "زیورآلات طلا زنانه",
            "href": "/categories/women-gold-jewelry"
          }
        ]
      },
      {
        "id": 615,
        "title": "زیورآلات طلا مردانه",
        "href": "/categories/men-gold-jewelry",
        "items": [
          {
            "id": 644,
            "title": "زیورآلات طلا مردانه",
            "href": "/categories/men-gold-jewelry"
          }
        ]
      }
    ]
  }
]

export const STOREFRONT_BOOTSTRAP_NAV: StoreTypes.StorefrontNavItem[] = [
  ...legacyMenu.map(({ title, href, children }) => ({
    slug: href.slice(href.lastIndexOf("/") + 1),
    title,
    href,
    groups: children.map((group) => ({
      heading: group.title,
      href: group.href,
      links: group.items.map(({ title, href }) => ({ title, href })),
    })),
  })),
  { slug: "jackets", title: "کاپشن و پالتو", href: "/landings/jackets" },
  { slug: "sale", title: "حراج استایل", href: "/products?sale=1&sort=discount" },
  { slug: "digital", title: "دیجیتال", href: "/products?q=دیجیتال" },
]
