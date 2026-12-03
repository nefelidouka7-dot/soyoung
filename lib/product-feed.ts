/**
 * Product feeds for price-comparison and shopping sites: Google Merchant
 * Center (/feeds/google.xml) and Skroutz (/feeds/skroutz.xml). Both are built
 * from the live catalogue on request, so prices and stock never go stale.
 *
 * One entry per product: variants (shades, sizes) share the product page and
 * its price, which is what the feeds must match.
 */
import { prisma } from "@/db/prisma";
import { absoluteUrl } from "@/lib/utils";

export const FEED_CACHE_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  // Crawlers fetch feeds a few times a day: keep them on the CDN for an hour.
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

export type FeedProduct = {
  id: string;
  title: string;
  name: string;
  brand: string;
  description: string;
  link: string;
  images: string[];
  /** Price the product page shows. */
  price: number;
  /** Struck-through "was" price when on sale. */
  compareAtPrice: number | null;
  inStock: boolean;
  quantity: number;
  gtin: string | null;
  sku: string | null;
  /** "Περιποίηση προσώπου > Οροί": our own category path. */
  categoryPath: string;
  productType: string | null;
  volume: string | null;
  weightGrams: number | null;
};

/** "COSRX Advanced Snail…": brand + name is how people search for a product. */
export function fullProductName(product: { name: string; brand: { name: string } }) {
  return product.name.toLowerCase().startsWith(product.brand.name.toLowerCase())
    ? product.name
    : `${product.brand.name} ${product.name}`;
}

/** Plain text from admin copy: no markup, collapsed whitespace. */
export function plainText(text: string | null | undefined, max = 5000) {
  const clean = (text ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** "50 g", "0.2kg" → grams; volumes (ml) and unknown formats → null. */
function parseGrams(weight: string | null) {
  const m = weight?.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr)\b/i);
  if (!m) return null;
  const value = Number(m[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return Math.round(m[2].toLowerCase() === "kg" ? value * 1000 : value);
}

export async function getFeedProducts(): Promise<FeedProduct[]> {
  const products = await prisma.product.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    include: {
      brand: { select: { name: true } },
      category: { select: { name: true, parent: { select: { name: true } } } },
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { url: true } },
      variants: { where: { active: true }, select: { stock: true } },
    },
  });

  return products.map((p) => {
    const price = Number(p.price);
    const compare = p.compareAtPrice != null ? Number(p.compareAtPrice) : null;
    const quantity = p.variants.length
      ? p.variants.reduce((n, v) => n + Math.max(0, v.stock), 0)
      : Math.max(0, p.stock);
    const name = fullProductName(p);
    return {
      id: p.id,
      name,
      title: p.volume && !name.includes(p.volume) ? `${name} ${p.volume}` : name,
      brand: p.brand.name,
      description: plainText(p.description || p.shortDescription || name),
      link: absoluteUrl(`/product/${p.slug}`),
      images: [...new Set(p.images.map((i) => absoluteUrl(i.url)))],
      price,
      compareAtPrice: compare != null && compare > price ? compare : null,
      inStock: quantity > 0 || p.stock > 0,
      quantity: Math.max(quantity, p.stock),
      gtin: p.gtin,
      sku: p.sku,
      categoryPath: [p.category.parent?.name, p.category.name].filter(Boolean).join(" > "),
      productType: p.productType,
      volume: p.volume,
      weightGrams: parseGrams(p.weight),
    };
  });
}

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

export function xmlEscape(value: string) {
  // Also drop control characters XML 1.0 does not allow.
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

export function cdata(value: string) {
  const clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  return `<![CDATA[${clean.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

export function money(value: number) {
  return value.toFixed(2);
}
