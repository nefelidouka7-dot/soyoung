/**
 * Search (Google) and AI-answer (ChatGPT, Perplexity, Claude…) visibility.
 *
 * The shop's main audience is all of Greece, online; the Kozani store is the
 * secondary, local signal. Greek copy is what crawlers index: they never send
 * the locale cookie, so they always get the Greek site.
 */
import type { Metadata } from "next";
import { STORE_PICKUP } from "@/lib/checkout-options";
import { FACEBOOK_URL, INSTAGRAM_URL, TIKTOK_URL } from "@/lib/constants";
import type { Locale } from "@/lib/i18n/types";
import type { StoreSettings } from "@/lib/store-settings";
import { absoluteUrl, STORE_NAME } from "@/lib/utils";

export const SITE_TITLE = `${STORE_NAME} | Κορεάτικα Καλλυντικά & K-Beauty Eshop`;

export const SITE_DESCRIPTION =
  "Κορεάτικα καλλυντικά online: COSRX, SKIN1004, Anua, Beauty of Joseon, Medicube, Numbuzin και άλλα K-beauty brands. Αποστολή σε όλη την Ελλάδα σε 2–5 εργάσιμες και κατάστημα στην Κοζάνη.";

export const SITE_KEYWORDS = [
  "κορεάτικα καλλυντικά",
  "κορεατικα καλλυντικα",
  "k-beauty",
  "korean skincare",
  "korean beauty",
  "κορεάτικη περιποίηση",
  "κορεάτικα καλλυντικά Ελλάδα",
  "κορεάτικα καλλυντικά Κοζάνη",
  "καλλυντικά Κοζάνη",
];

export const SOCIAL_PROFILES = [INSTAGRAM_URL, TIKTOK_URL, FACEBOOK_URL];

export const LOGO_PATH = "/images/soyoung_logo.png";
export const DEFAULT_OG_IMAGE = "/images/hero.jpg";

/** Pages that must never appear in search results (cart, auth, account…). */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: true };

type Copy = { title: string; h1: string; description: string };

/** Top-level category landing pages. */
export const CATEGORY_SEO: Record<
  "skincare" | "makeup" | "haircare" | "body",
  Record<Locale, Copy & { about?: string[] }>
> = {
  skincare: {
    el: {
      title: "Κορεάτικα Καλλυντικά Περιποίησης Προσώπου (K-Beauty Skincare)",
      h1: "Κορεάτικη περιποίηση προσώπου",
      description:
        "Κορεάτικη περιποίηση προσώπου online: καθαριστικά, toners, essence, ορούς, κρέμες και αντηλιακά από COSRX, SKIN1004, Anua, Beauty of Joseon, Medicube και άλλα K-beauty brands. Αποστολή σε όλη την Ελλάδα.",
      about: [
        "Η κορεάτικη περιποίηση (K-beauty) χτίζεται σε βήματα: διπλός καθαρισμός, toner, essence ή ορός, ενυδάτωση και, το πρωί, αντηλιακό. Δεν χρειάζεσαι όλα τα βήματα. Ξεκίνα από καθαρισμό, κρέμα και αντηλιακό και πρόσθεσε ό,τι χρειάζεται η επιδερμίδα σου.",
        "Οι κορεάτικες φόρμουλες ξεχωρίζουν για τις ελαφριές υφές και τα ήπια, καταπραϋντικά συστατικά: centella asiatica, νιασιναμίδη, υαλουρονικό οξύ, βλέννα σαλιγκαριού, κεραμίδια και ρύζι. Φιλτράρισε ανά τύπο επιδερμίδας ή ανάγκη για να βρεις τι σου ταιριάζει.",
      ],
    },
    en: {
      title: "Korean Skincare (K-Beauty)",
      h1: "Korean skincare",
      description:
        "Shop Korean skincare online: cleansers, toners, essences, serums, moisturizers and sunscreens from COSRX, SKIN1004, Anua, Beauty of Joseon, Medicube and more. Shipping across Greece.",
    },
  },
  makeup: {
    el: {
      title: "Κορεάτικο Μακιγιάζ (K-Beauty Makeup)",
      h1: "Κορεάτικο μακιγιάζ",
      description:
        "Κορεάτικο μακιγιάζ online: cushion, BB creams με SPF, primers και προϊόντα χειλιών για φυσικό, λαμπερό αποτέλεσμα. Αποστολή σε όλη την Ελλάδα.",
      about: [
        "Το κορεάτικο μακιγιάζ ακολουθεί τη λογική «skin first»: ελαφριές βάσεις, cushion και BB creams που αφήνουν την επιδερμίδα να φαίνεται, συχνά με αντηλιακή προστασία και συστατικά περιποίησης.",
      ],
    },
    en: {
      title: "Korean Makeup (K-Beauty)",
      h1: "Korean makeup",
      description:
        "Shop Korean makeup online: cushions, BB creams with SPF, primers and lip products for a natural, glowing finish. Shipping across Greece.",
    },
  },
  haircare: {
    el: {
      title: "Κορεάτικα Προϊόντα Μαλλιών",
      h1: "Κορεάτικη περιποίηση μαλλιών",
      description:
        "Κορεάτικα σαμπουάν, μάσκες και θεραπείες μαλλιών για λάμψη, επανόρθωση και υγιές τριχωτό. Αποστολή σε όλη την Ελλάδα.",
      about: [
        "Η κορεάτικη περιποίηση μαλλιών ξεκινά από το τριχωτό της κεφαλής: ήπια σαμπουάν, μάσκες με πρωτεΐνες και θεραπείες χωρίς ξέβγαλμα για μαλλιά που ταλαιπωρούνται από βαφές, θερμότητα και ήλιο.",
      ],
    },
    en: {
      title: "Korean Haircare",
      h1: "Korean haircare",
      description:
        "Korean shampoos, hair masks and treatments for shine, repair and a healthy scalp. Shipping across Greece.",
    },
  },
  body: {
    el: {
      title: "Κορεάτικα Προϊόντα Σώματος",
      h1: "Κορεάτικη περιποίηση σώματος",
      description:
        "Κορεάτικα αφρόλουτρα και κρέμες σώματος για απαλή, ενυδατωμένη επιδερμίδα. Αποστολή σε όλη την Ελλάδα.",
    },
    en: {
      title: "Korean Body Care",
      h1: "Korean body care",
      description:
        "Korean body washes and lotions for soft, hydrated skin. Shipping across Greece.",
    },
  },
};

/** Greek names people search for, per Product.productType (English labels). */
const PRODUCT_TYPE_EL: Record<string, { h1: string; description?: string }> = {
  Serum: {
    h1: "Κορεάτικοι οροί προσώπου (serum)",
    description:
      "Κορεάτικοι οροί προσώπου με νιασιναμίδη, υαλουρονικό, centella, βιταμίνη C, ρετινόλη και πεπτίδια για ενυδάτωση, λάμψη, πόρους και ατέλειες.",
  },
  Sunscreen: {
    h1: "Κορεάτικα αντηλιακά προσώπου",
    description:
      "Κορεάτικα αντηλιακά προσώπου SPF 50+ με ελαφριά υφή χωρίς λευκό ίχνος, από Beauty of Joseon, SKIN1004, TOCOBO και άλλα brands. Ιδανικά για καθημερινή χρήση και κάτω από το μακιγιάζ.",
  },
  Moisturizer: {
    h1: "Κορεάτικες κρέμες προσώπου",
    description:
      "Κορεάτικες κρέμες ενυδάτωσης προσώπου για κάθε τύπο επιδερμίδας: ελαφριά gel για λιπαρή, πλούσιες κρέμες για ξηρή και καταπραϋντικές φόρμουλες με centella και κεραμίδια για ευαίσθητη.",
  },
  Toner: {
    h1: "Κορεάτικα toners προσώπου",
    description:
      "Κορεάτικα toners που ενυδατώνουν και προετοιμάζουν την επιδερμίδα μετά τον καθαρισμό, με συστατικά όπως heartleaf, ρύζι, υαλουρονικό και ήπια οξέα.",
  },
  "Toner Pads": {
    h1: "Κορεάτικα toner pads",
    description:
      "Κορεάτικα toner pads για ήπια απολέπιση, καθαρούς πόρους και λείο δέρμα, έτοιμα για χρήση.",
  },
  Essence: {
    h1: "Κορεάτικα essence",
    description:
      "Κορεάτικα essence για βαθιά ενυδάτωση και λάμψη, όπως το COSRX Advanced Snail 96 Mucin Power Essence.",
  },
  Exfoliator: {
    h1: "Κορεάτικα απολεπιστικά προσώπου",
    description:
      "Κορεάτικα απολεπιστικά προσώπου με AHA, BHA, PHA και ένζυμα για λείο δέρμα και καθαρούς πόρους.",
  },
  "Water Cleanser": {
    h1: "Κορεάτικα καθαριστικά προσώπου",
    description:
      "Κορεάτικα gel και αφρώδη καθαριστικά προσώπου για το δεύτερο βήμα του διπλού καθαρισμού, ήπια με τον φραγμό της επιδερμίδας.",
  },
  "Oil Cleanser": {
    h1: "Κορεάτικα λάδια καθαρισμού (oil cleanser)",
    description:
      "Κορεάτικα λάδια καθαρισμού που αφαιρούν μακιγιάζ, αντηλιακό και σμήγμα: το πρώτο βήμα του διπλού καθαρισμού.",
  },
  "Cleansing Balm": {
    h1: "Κορεάτικα cleansing balms",
    description:
      "Κορεάτικα cleansing balms που λιώνουν μακιγιάζ και αντηλιακό χωρίς να στεγνώνουν την επιδερμίδα.",
  },
  "Eye Cream": {
    h1: "Κορεάτικες κρέμες ματιών",
    description:
      "Κορεάτικες κρέμες ματιών για ενυδάτωση, μαύρους κύκλους και λεπτές γραμμές.",
  },
  "Eye Mask": { h1: "Κορεάτικα eye patches" },
  "Sheet Mask": { h1: "Κορεάτικες υφασμάτινες μάσκες (sheet masks)" },
  "Wash-off Mask": { h1: "Κορεάτικες μάσκες προσώπου" },
  "Sleeping Mask": { h1: "Κορεάτικες μάσκες νυκτός (sleeping masks)" },
  "Acne Treatment": {
    h1: "Κορεάτικα προϊόντα για την ακμή",
    description:
      "Κορεάτικα προϊόντα για σπυράκια και ατέλειες: patches, τοπικές θεραπείες και ήπιες φόρμουλες με centella, BHA και tea tree.",
  },
  "Facial Mist": { h1: "Κορεάτικα mist προσώπου" },
  "Facial Oil": { h1: "Κορεάτικα έλαια προσώπου" },
  "Skincare Set": { h1: "Κορεάτικα σετ περιποίησης" },
  "Makeup with SPF": {
    h1: "Κορεάτικα cushion & BB creams με SPF",
    description:
      "Κορεάτικα cushion foundations και BB creams με αντηλιακή προστασία, όπως το TIRTIR Mask Fit Red Cushion και τα MISSHA M Perfect Cover BB Cream.",
  },
  "Primer & Face": { h1: "Κορεάτικα primers & βάσεις μακιγιάζ" },
  "Eye & Brow": { h1: "Κορεάτικο μακιγιάζ ματιών & φρυδιών" },
  Lip: { h1: "Κορεάτικα προϊόντα χειλιών (tints & balms)" },
  Blush: { h1: "Κορεάτικα ρουζ" },
  "Makeup Remover": { h1: "Κορεάτικα ντεμακιγιάζ" },
  Shampoo: { h1: "Κορεάτικα σαμπουάν" },
  Conditioner: { h1: "Κορεάτικα conditioner μαλλιών" },
  "Hair Treatment": {
    h1: "Κορεάτικες μάσκες & θεραπείες μαλλιών",
    description:
      "Κορεάτικες μάσκες και θεραπείες μαλλιών για ταλαιπωρημένα, βαμμένα και ξηρά μαλλιά.",
  },
  "Body Wash": { h1: "Κορεάτικα αφρόλουτρα" },
  "Body Lotion": { h1: "Κορεάτικες κρέμες σώματος" },
  "Body Treatment": { h1: "Κορεάτικη περιποίηση σώματος" },
  // Older / broader type labels still found in some catalogues.
  SPF: { h1: "Κορεάτικα αντηλιακά προσώπου" },
  Cleanser: { h1: "Κορεάτικα καθαριστικά προσώπου" },
  Mist: { h1: "Κορεάτικα mist προσώπου" },
  Mask: { h1: "Κορεάτικες μάσκες προσώπου" },
  "Eye Care": { h1: "Κορεάτικες κρέμες & περιποίηση ματιών" },
  Treatment: { h1: "Κορεάτικες στοχευμένες θεραπείες προσώπου" },
  Balm: { h1: "Κορεάτικα balms" },
  Oil: { h1: "Κορεάτικα έλαια" },
  "Hair Mask": { h1: "Κορεάτικες μάσκες μαλλιών" },
};

const SHIPPING_LINE_EL = "Αποστολή σε όλη την Ελλάδα σε 2–5 εργάσιμες.";

/** Landing copy for a `?type=` listing (e.g. /skincare?type=Serum). */
export function productTypeSeo(type: string, locale: Locale): Copy {
  if (locale === "en") {
    const h1 = `Korean ${type.toLowerCase()}`;
    return {
      title: h1.replace(/^./, (c) => c.toUpperCase()),
      h1: h1.replace(/^./, (c) => c.toUpperCase()),
      description: `Shop Korean ${type.toLowerCase()} online at ${STORE_NAME}. Shipping across Greece in 2–5 business days.`,
    };
  }
  const known = PRODUCT_TYPE_EL[type];
  const h1 = known?.h1 ?? `Κορεάτικα ${type}`;
  const description = known?.description
    ? `${known.description} ${SHIPPING_LINE_EL}`
    : `${h1} online στο ${STORE_NAME}. ${SHIPPING_LINE_EL}`;
  return { title: h1, h1, description };
}

/** Greek label of a product type, for product page titles and breadcrumbs. */
export function productTypeLabel(type: string | null | undefined, locale: Locale) {
  if (!type) return null;
  return locale === "el" ? (PRODUCT_TYPE_EL[type]?.h1 ?? null) : null;
}

/**
 * An admin/seed seoTitle without a trailing "· SoYoung", "| SoYoung" or
 * "at SoYoung": the title template already appends the store name.
 */
export function cleanSeoTitle(title: string | null | undefined) {
  const escaped = STORE_NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cleaned = (title ?? "")
    .replace(new RegExp(`\\s*(?:[·|–-]|at)\\s*${escaped}\\s*$`, "i"), "")
    .trim();
  return cleaned || null;
}

/** Trim to a search-snippet length on a word boundary. */
export function snippet(text: string | null | undefined, max = 160) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:–-]+$/, "")}…`;
}

type SearchParams = Record<string, string | string[] | undefined>;

/** Query params that make a listing its own landing page (one value each). */
const LANDING_PARAMS = ["type", "concern", "skinType", "ingredient"] as const;

/**
 * Canonical URL and indexing for a product listing. A single filter (one
 * product type, concern, skin type or ingredient) is a landing page people
 * search for, so it's indexable on its own URL. Sorting, brand filters,
 * search, stock toggles and multi-value filters only reshuffle those pages:
 * they point back to the clean URL and stay out of the index.
 */
export function listingIndexing(basePath: string, sp: SearchParams) {
  const kept = new URLSearchParams();
  let noindex = false;
  let multiValue = false;

  for (const [key, raw] of Object.entries(sp)) {
    if (raw == null || raw === "") continue;
    const value = Array.isArray(raw) ? raw.join(",") : raw;
    if ((LANDING_PARAMS as readonly string[]).includes(key)) {
      if (value.includes(",")) {
        noindex = true;
        multiValue = true;
      } else kept.set(key, value);
    } else if (key === "page") {
      const page = Number(value);
      if (Number.isInteger(page) && page > 1) kept.set("page", String(page));
    } else if (key === "sort" && value === "recommended") {
      // The default order: same page.
    } else {
      noindex = true;
    }
  }

  const landingKeys = [...kept.keys()].filter((k) => k !== "page");
  if (landingKeys.length > 1) noindex = true;
  // A sorted or brand-filtered serum list still points at the serum landing
  // page; mixes of several filters point at the plain category.
  if (multiValue || landingKeys.length > 1) {
    for (const k of landingKeys) kept.delete(k);
  }
  if (noindex) kept.delete("page");

  // %20 rather than "+", matching the menu links and the sitemap.
  const query = [...kept]
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  const canonical = `${basePath}${query ? `?${query}` : ""}`;
  return { canonical: absoluteUrl(canonical), noindex };
}

/** Parse "10:00–14:00, 17:30–21:00" into opening/closing pairs. */
function parseHours(hours: string) {
  return [...hours.matchAll(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g)].map(
    (m) => ({ opens: m[1].padStart(5, "0"), closes: m[2].padStart(5, "0") })
  );
}

const SCHEMA_DAYS: Record<string, string> = {
  Monday: "https://schema.org/Monday",
  Tuesday: "https://schema.org/Tuesday",
  Wednesday: "https://schema.org/Wednesday",
  Thursday: "https://schema.org/Thursday",
  Friday: "https://schema.org/Friday",
  Saturday: "https://schema.org/Saturday",
  Sunday: "https://schema.org/Sunday",
};

export const RETURN_DAYS = 14;

/** Org-wide return policy (14-day statutory withdrawal, by mail, Greece). */
export function returnPolicyJsonLd() {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "GR",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: RETURN_DAYS,
    returnMethod: "https://schema.org/ReturnByMail",
    merchantReturnLink: absoluteUrl("/returns"),
  };
}

/** Shipping to Greece for one unit at `price` (free above the threshold). */
export function shippingDetailsJsonLd(price: number, settings: StoreSettings) {
  const free = price >= settings.freeShippingThreshold;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      value: free ? 0 : settings.standardShippingFee,
      currency: "EUR",
    },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "GR" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 2, unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: 2, maxValue: 5, unitCode: "DAY" },
    },
  };
}

const ORG_ID = () => absoluteUrl("/#organization");
const STORE_ID = () => absoluteUrl("/#store");

/** The online shop as an organization: who sells, where it ships, socials. */
export function organizationJsonLd(settings: StoreSettings) {
  const { pickup, business } = settings;
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": ORG_ID(),
    name: STORE_NAME,
    alternateName: ["SoYoung K-Beauty", "SoYoung Κορεάτικα Καλλυντικά"],
    ...(business.legalName ? { legalName: business.legalName } : {}),
    ...(business.vatNumber ? { vatID: business.vatNumber } : {}),
    description: SITE_DESCRIPTION,
    url: absoluteUrl(),
    logo: absoluteUrl(LOGO_PATH),
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    sameAs: SOCIAL_PROFILES,
    areaServed: { "@type": "Country", name: "Greece" },
    knowsAbout: [
      "Κορεάτικα καλλυντικά",
      "K-beauty",
      "Korean skincare",
      "Κορεάτικη ρουτίνα περιποίησης",
    ],
    telephone: pickup.phone,
    ...(business.email ? { email: business.email } : {}),
    address: postalAddress(settings),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: pickup.phone,
      ...(business.email ? { email: business.email } : {}),
      areaServed: "GR",
      availableLanguage: ["Greek", "English"],
    },
    hasMerchantReturnPolicy: returnPolicyJsonLd(),
    subOrganization: { "@id": STORE_ID() },
  };
}

function postalAddress(settings: StoreSettings) {
  const { pickup } = settings;
  return {
    "@type": "PostalAddress",
    streetAddress: [pickup.line1, pickup.line2].filter(Boolean).join(", "),
    addressLocality: pickup.city,
    postalCode: pickup.postalCode,
    addressRegion: "Δυτική Μακεδονία",
    addressCountry: pickup.country || "GR",
  };
}

/** The physical store in Kozani: the local-search signal. */
export function localStoreJsonLd(settings: StoreSettings) {
  const { pickup } = settings;
  const mapQuery = [pickup.line1, pickup.postalCode, pickup.city, "Greece"].join(", ");
  return {
    "@context": "https://schema.org",
    "@type": ["Store", "HealthAndBeautyBusiness"],
    "@id": STORE_ID(),
    name: `${STORE_NAME} ${pickup.city}`,
    description: `Κατάστημα κορεάτικων καλλυντικών (K-beauty) στην ${pickup.city}. Παραλαβή των online παραγγελιών από το κατάστημα ή αποστολή σε όλη την Ελλάδα.`,
    url: absoluteUrl("/contact"),
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    logo: absoluteUrl(LOGO_PATH),
    telephone: pickup.phone,
    priceRange: "€€",
    currenciesAccepted: "EUR",
    paymentAccepted: "Cash, Credit Card, Debit Card",
    address: postalAddress(settings),
    hasMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`,
    areaServed: [
      { "@type": "City", name: pickup.city },
      { "@type": "AdministrativeArea", name: "Δυτική Μακεδονία" },
    ],
    openingHoursSpecification: STORE_PICKUP.schedule.flatMap((day) =>
      parseHours(day.hoursEn).map((slot) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: SCHEMA_DAYS[day.dayEn],
        opens: slot.opens,
        closes: slot.closes,
      }))
    ),
    parentOrganization: { "@id": ORG_ID() },
    sameAs: SOCIAL_PROFILES,
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl("/#website"),
    name: STORE_NAME,
    alternateName: "SoYoung Κορεάτικα Καλλυντικά",
    url: absoluteUrl(),
    inLanguage: "el-GR",
    publisher: { "@id": ORG_ID() },
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path?: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path) } : {}),
    })),
  };
}

export function itemListJsonLd(products: Array<{ name: string; slug: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: absoluteUrl(`/product/${p.slug}`),
      name: p.name,
    })),
  };
}

export function faqJsonLd(faqs: Array<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
