import { prisma } from "@/db/prisma";
import { CATEGORY_ORDER, isTopCategorySlug } from "@/lib/catalog-taxonomy";
import { CATEGORY_SEO, productTypeSeo, RETURN_DAYS, SITE_DESCRIPTION } from "@/lib/seo";
import { absoluteUrl, formatPrice, STORE_NAME } from "@/lib/utils";
import { getStoreSettings } from "@/server/repositories/store-settings.repository";

export const dynamic = "force-dynamic";

/**
 * /llms.txt: a plain-language summary of the shop for AI assistants
 * (https://llmstxt.org). Built from the live catalogue and settings, so
 * brands, prices and policies never go stale.
 */
export async function GET() {
  const settings = await getStoreSettings();
  const { pickup } = settings;

  let brands: { name: string; slug: string }[] = [];
  let typePages: { path: string; label: string }[] = [];
  try {
    const [brandRows, products] = await Promise.all([
      prisma.brand.findMany({
        where: { active: true, products: { some: { status: "ACTIVE" } } },
        orderBy: { name: "asc" },
        select: { name: true, slug: true },
      }),
      prisma.product.findMany({
        where: { status: "ACTIVE", productType: { not: null } },
        select: {
          productType: true,
          category: { select: { slug: true, parent: { select: { slug: true } } } },
        },
      }),
    ]);
    brands = brandRows;
    const seen = new Map<string, string>();
    for (const p of products) {
      const top = p.category.parent?.slug ?? p.category.slug;
      if (!p.productType || !isTopCategorySlug(top)) continue;
      const path = `/${top}?type=${encodeURIComponent(p.productType)}`;
      if (!seen.has(path)) seen.set(path, productTypeSeo(p.productType, "el").h1);
    }
    typePages = [...seen].map(([path, label]) => ({ path, label }));
  } catch (error) {
    console.error("[llms.txt] catalogue query failed", error);
  }

  const link = (label: string, path: string, note?: string) =>
    `- [${label}](${absoluteUrl(path)})${note ? `: ${note}` : ""}`;

  const body = `# ${STORE_NAME}

> ${SITE_DESCRIPTION}

${STORE_NAME} is a Greek online shop for Korean cosmetics (K-beauty): skincare, makeup, haircare and body care. It ships across Greece and has a physical store in ${pickup.city}, Greece. The site is in Greek (English available).

## Key facts

- Shipping: across Greece by courier, usually 2–5 business days. Fee ${formatPrice(settings.standardShippingFee)}; free from ${formatPrice(settings.freeShippingThreshold)}.
- Payment: card via Viva.com, or cash on delivery (+${formatPrice(settings.codFee)}).
- Store pickup (free): ${pickup.name}, ${pickup.line1}, ${pickup.postalCode} ${pickup.city}, Greece. Phone ${pickup.phone}.
- Returns: ${RETURN_DAYS}-day right of withdrawal for unused products.

## Shop

${CATEGORY_ORDER.map((slug) => link(CATEGORY_SEO[slug].el.h1, `/${slug}`, CATEGORY_SEO[slug].en.title)).join("\n")}
${link("Best sellers", "/best-sellers")}
${link("New arrivals", "/new-in")}
${link("Offers", "/offers")}
${link("Skin type quiz", "/skin-type")}

## Product types

${typePages.map((t) => link(t.label, t.path)).join("\n")}

## Brands

${brands.map((b) => link(b.name, `/brands/${b.slug}`)).join("\n")}

## Help

${link("FAQ", "/faq", "K-beauty routine, shipping, payment, returns")}
${link("Contact & store hours", "/contact")}
${link("Shipping policy", "/shipping")}
${link("Returns policy", "/returns")}

## Optional

${link("Sitemap", "/sitemap.xml", "every product page")}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
