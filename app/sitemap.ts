import type { MetadataRoute } from "next";
import { prisma } from "@/db/prisma";
import { CATEGORY_ORDER, isTopCategorySlug } from "@/lib/catalog-taxonomy";
import { absoluteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Entry = MetadataRoute.Sitemap[number];

const STATIC_ROUTES: Array<[path: string, priority: number, freq: Entry["changeFrequency"]]> = [
  ["", 1, "daily"],
  ...CATEGORY_ORDER.map((slug): [string, number, Entry["changeFrequency"]] => [`/${slug}`, 0.9, "daily"]),
  ["/brands", 0.8, "weekly"],
  ["/best-sellers", 0.8, "daily"],
  ["/new-in", 0.8, "daily"],
  ["/offers", 0.7, "daily"],
  ["/skin-type", 0.6, "monthly"],
  ["/faq", 0.6, "monthly"],
  ["/contact", 0.6, "monthly"],
  ["/shipping", 0.4, "yearly"],
  ["/returns", 0.4, "yearly"],
  ["/terms", 0.2, "yearly"],
  ["/privacy", 0.2, "yearly"],
  ["/cookies", 0.2, "yearly"],
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = STATIC_ROUTES.map(([path, priority, changeFrequency]) => ({
    url: absoluteUrl(path || "/"),
    lastModified: now,
    changeFrequency,
    priority,
  }));

  try {
    const [products, brands] = await Promise.all([
      prisma.product.findMany({
        where: { status: "ACTIVE" },
        select: {
          slug: true,
          updatedAt: true,
          productType: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
          category: { select: { slug: true, parent: { select: { slug: true } } } },
        },
      }),
      prisma.brand.findMany({
        where: { active: true, products: { some: { status: "ACTIVE" } } },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    // Product-type landing pages (/skincare?type=Serum) for the types that
    // have products: "κορεάτικο serum", "κορεάτικο αντηλιακό"… Sub-categories
    // have no route of their own, so they aren't listed.
    const typePages = new Map<string, Date>();
    for (const p of products) {
      const top = p.category.parent?.slug ?? p.category.slug;
      if (!p.productType || !isTopCategorySlug(top)) continue;
      const path = `/${top}?type=${encodeURIComponent(p.productType)}`;
      const prev = typePages.get(path);
      if (!prev || prev < p.updatedAt) typePages.set(path, p.updatedAt);
    }

    return [
      ...staticRoutes,
      ...[...typePages].map(([path, lastModified]) => ({
        url: absoluteUrl(path),
        lastModified,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
      ...brands.map((b) => ({
        url: absoluteUrl(`/brands/${b.slug}`),
        lastModified: b.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...products.map((p) => ({
        url: absoluteUrl(`/product/${p.slug}`),
        lastModified: p.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        ...(p.images[0] ? { images: [absoluteUrl(p.images[0].url)] } : {}),
      })),
    ];
  } catch (error) {
    console.error("[sitemap] Failed to load catalog routes:", error);
    return staticRoutes;
  }
}
