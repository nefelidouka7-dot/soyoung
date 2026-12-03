import Image from "next/image";
import Link from "next/link";
import { ProductCard } from "@/features/products/components/product-card";
import { ProductGrid } from "@/features/products/components/product-grid";
import { ProductFilters } from "@/features/products/components/product-filters";
import { ProductSort } from "@/features/products/components/product-sort";
import {
  findProducts,
  getFilterFacets,
  findCategoryBySlug,
  findConcernBySlug,
  findSkinTypeBySlug,
} from "@/server/repositories/product.repository";
import { EmptyState } from "@/components/ui/empty-state";
import { getLocale, getServerDictionary } from "@/lib/i18n/server";
import { ingredientBySlug } from "@/lib/ingredients";
import { resolveSkinIntent } from "@/lib/skin-intent";
import { interpolate } from "@/lib/i18n";
import {
  categoryDescription,
  categoryLabel,
} from "@/lib/i18n/nav";
import type { Dictionary, Locale } from "@/lib/i18n/types";
import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import {
  breadcrumbJsonLd,
  CATEGORY_SEO,
  cleanSeoTitle,
  itemListJsonLd,
  listingIndexing,
  NO_INDEX,
  productTypeSeo,
  snippet,
} from "@/lib/seo";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  skincare: "/images/category-skincare.jpg",
  makeup: "/images/category-makeup.jpg",
  haircare: "/images/category-haircare.jpg",
  body: "/images/category-body.jpg",
};

function parseList(v: string | string[] | undefined) {
  if (!v) return [];
  const raw = Array.isArray(v) ? v.join(",") : v;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

type SeoCategory = keyof typeof CATEGORY_SEO;

function categorySeo(slug: string | undefined, locale: Locale) {
  return slug && slug in CATEGORY_SEO
    ? CATEGORY_SEO[slug as SeoCategory][locale]
    : null;
}

/** The one product type a listing is filtered to, if exactly one. */
function singleType(sp: Record<string, string | string[] | undefined>) {
  const types = parseList(sp.type);
  return types.length === 1 ? types[0] : null;
}

/**
 * Metadata for a listing route (/skincare, /makeup, /offers…). `basePath` is
 * the route itself; `searchParams` are the visitor's own (not ones a wrapper
 * page adds), so canonical URLs match what's in the address bar.
 */
export async function listingMetadata({
  basePath,
  category,
  searchParams,
  fallbackTitle,
  fallbackDescription,
}: {
  basePath: string;
  category?: string;
  searchParams: SearchParams;
  fallbackTitle?: string;
  fallbackDescription?: string;
}): Promise<Metadata> {
  const [sp, dict, locale] = await Promise.all([
    searchParams,
    getServerDictionary(),
    getLocale(),
  ]);
  const { canonical, noindex } = listingIndexing(basePath, sp);

  const concerns = parseList(sp.concern);
  const skins = parseList(sp.skinType);
  const ingredientSlug = typeof sp.ingredient === "string" ? sp.ingredient : undefined;
  const type = singleType(sp);

  const [cat, concernRow, skinRow] = await Promise.all([
    category ? findCategoryBySlug(category).catch(() => null) : null,
    concerns.length === 1 ? findConcernBySlug(concerns[0]).catch(() => null) : null,
    skins.length === 1 ? findSkinTypeBySlug(skins[0]).catch(() => null) : null,
  ]);
  const intent = resolveSkinIntent(locale, concernRow, concernRow ? null : skinRow);
  const ingredient = ingredientBySlug(ingredientSlug);
  const ingredientCopy = ingredient ? ingredient[locale === "el" ? "el" : "en"] : null;

  const catSeo = categorySeo(category, locale);
  const categoryName = categoryLabel(
    dict,
    category,
    cat?.name ??
      fallbackTitle ??
      (basePath === "/offers" ? dict.listing.offers : dict.listing.shop)
  );
  const korean = locale === "el" ? "Κορεάτικα καλλυντικά" : "Korean skincare";

  let title: string;
  let description: string | undefined;
  if (intent) {
    title = `${intent.title}: ${korean}`;
    description = intent.body;
  } else if (ingredientCopy) {
    title = `${ingredientCopy.title}: ${korean}`;
    description = ingredientCopy.body;
  } else if (type) {
    const t = productTypeSeo(type, locale);
    title = t.title;
    description = t.description;
  } else {
    // The four main categories use the copy in lib/seo.ts: the seed's
    // English seoTitle ("Skincare") isn't what Greek shoppers search for.
    title = catSeo?.title ?? cleanSeoTitle(cat?.seoTitle) ?? categoryName;
    description =
      catSeo?.description ??
      cat?.seoDescription ??
      fallbackDescription ??
      categoryDescription(dict, category, cat?.description);
  }

  const page = Number(typeof sp.page === "string" ? sp.page : 1);
  if (page > 1) {
    title = `${title} (${locale === "el" ? "σελίδα" : "page"} ${page})`;
  }

  return {
    title,
    description: description ? snippet(description) : undefined,
    alternates: { canonical },
    openGraph: { title, description: description ? snippet(description) : undefined, url: canonical },
    ...(noindex ? { robots: NO_INDEX } : {}),
  };
}

export default async function CategoryListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ category?: string }>;
  searchParams: SearchParams;
}) {
  const { category: categorySlug } = await params;
  const sp = await searchParams;
  const brandSlugs = parseList(sp.brand);
  const skinTypeSlugs = parseList(sp.skinType);
  const concernSlugs = parseList(sp.concern);
  const productTypes = parseList(sp.type);
  const sort = (typeof sp.sort === "string" ? sp.sort : "recommended") as
    | "recommended"
    | "newest"
    | "price-asc"
    | "price-desc";
  const page = Math.min(
    500,
    Math.max(1, Math.floor(Number(typeof sp.page === "string" ? sp.page : 1) || 1))
  );
  const onSale = sp.offers === "1" || sp.offers === "true";
  const inStock = sp.available === "1" || sp.available === "true";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : undefined;
  const ingredientSlug =
    typeof sp.ingredient === "string" ? sp.ingredient : undefined;

  const dict = await getServerDictionary();
  const locale = await getLocale();

  let category: Awaited<ReturnType<typeof findCategoryBySlug>> = null;
  let concernRow: Awaited<ReturnType<typeof findConcernBySlug>> = null;
  let skinRow: Awaited<ReturnType<typeof findSkinTypeBySlug>> = null;
  let result: Awaited<ReturnType<typeof findProducts>> = {
    total: 0,
    page: 1,
    pageSize: 24,
    totalPages: 0,
    products: [],
  };
  let facets: Awaited<ReturnType<typeof getFilterFacets>> = {
    brands: [],
    skinTypes: [],
    concerns: [],
    productTypes: [],
    minPrice: 0,
    maxPrice: 100,
  };

  try {
    category = categorySlug ? await findCategoryBySlug(categorySlug) : null;
    [result, facets, concernRow, skinRow] = await Promise.all([
      findProducts({
        categorySlug,
        brandSlugs,
        skinTypeSlugs,
        concernSlugs,
        productTypes,
        sort,
        page,
        onSale,
        inStock,
        q,
        ingredient: ingredientSlug,
        pageSize: 24,
      }),
      getFilterFacets(categorySlug),
      concernSlugs.length === 1 ? findConcernBySlug(concernSlugs[0]) : null,
      skinTypeSlugs.length === 1 ? findSkinTypeBySlug(skinTypeSlugs[0]) : null,
    ]);
  } catch (error) {
    console.error("[listing] Catalog query failed — check DATABASE_URL / Neon:", error);
  }

  const intent = resolveSkinIntent(
    locale,
    concernSlugs.length === 1 ? concernRow : null,
    concernSlugs.length === 1 ? null : skinRow
  );
  const ingredient = ingredientBySlug(ingredientSlug);
  const ingredientCopy = ingredient
    ? locale === "el"
      ? ingredient.el
      : ingredient.en
    : null;

  const focus = intent ?? (ingredientCopy
    ? { kind: "ingredient" as const, ...ingredientCopy }
    : null);

  function t(
    pick: (d: Dictionary) => string,
    vars?: Record<string, string | number>
  ) {
    const value = pick(dict);
    return vars ? interpolate(value, vars) : value;
  }

  const categoryTitle = categoryLabel(
    dict,
    categorySlug,
    category?.name ??
      (categorySlug === "new-in"
        ? dict.listing.newIn
        : onSale || categorySlug === "offers"
          ? dict.listing.offers
          : dict.listing.shop)
  );

  // One product type (e.g. ?type=Serum) is a landing page of its own:
  // "Κορεάτικοι οροί προσώπου" is what people search for, not "Περιποίηση".
  const typeFilter = singleType(sp);
  const typeSeo = !focus && typeFilter ? productTypeSeo(typeFilter, locale) : null;
  const catSeo = categorySeo(categorySlug, locale);

  const title = focus?.title ?? typeSeo?.h1 ?? catSeo?.h1 ?? categoryTitle;

  const description =
    focus?.body ??
    typeSeo?.description ??
    categoryDescription(dict, categorySlug, category?.description);

  const basePath = categorySlug ? `/${categorySlug}` : onSale ? "/offers" : "/";
  const crumbs = [
    { name: dict.listing.home, path: "/" },
    ...(focus || typeSeo
      ? [{ name: categoryTitle, path: basePath }, { name: title }]
      : [{ name: title }]),
  ];
  // Category intro text for search, on the plain first page only.
  const about = !focus && !typeSeo && page === 1 ? catSeo?.about : undefined;

  // Pagination keeps every filter; only the page number changes.
  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (key === "page" || value == null) continue;
      params.set(key, Array.isArray(value) ? value.join(",") : value);
    }
    // /offers adds offers=1 itself; keep its URLs clean.
    if (!categorySlug && onSale) params.delete("offers");
    if (p > 1) params.set("page", String(p));
    const query = params.toString();
    return query ? `?${query}` : basePath;
  };

  const eyebrow = focus
    ? focus.kind === "goal"
      ? locale === "el"
        ? "Για αυτό που ζητάει η επιδερμίδα σου"
        : "For what your skin is asking for"
      : focus.kind === "ingredient"
        ? locale === "el"
          ? "Ενεργό συστατικό"
          : "Key ingredient"
        : locale === "el"
          ? "Για τον τύπο της επιδερμίδας σου"
          : "For your skin type"
    : null;

  const heroImage =
    category?.image ??
    (categorySlug ? CATEGORY_FALLBACK_IMAGES[categorySlug] : undefined);

  return (
    <div>
      <JsonLd
        data={[
          breadcrumbJsonLd(crumbs),
          ...(result.products.length > 0 ? [itemListJsonLd(result.products)] : []),
        ]}
      />
      <header className="relative isolate overflow-hidden border-b border-oak/30">
        {heroImage ? (
          <>
            <Image
              src={heroImage}
              alt=""
              fill
              priority
              className="object-cover object-[center_35%]"
              sizes="100vw"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-bg via-bg/88 to-bg/35 sm:via-bg/82 sm:to-bg/20"
              aria-hidden
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent"
              aria-hidden
            />
            <div className="hero-grain pointer-events-none absolute inset-0 opacity-[0.08]" aria-hidden />
          </>
        ) : (
          <div className="home-wash absolute inset-0 bg-bg-muted" aria-hidden />
        )}

        <div className="container-page relative py-10 sm:py-14 lg:py-[4.25rem]">
          <nav
            className="animate-soft-enter text-[10px] uppercase tracking-[0.18em] text-ink-muted"
            aria-label="Breadcrumb"
          >
            <ol className="flex flex-wrap items-center gap-2.5">
              <li>
                <Link
                  href="/"
                  className="transition-colors hover:text-ink"
                >
                  {dict.listing.home}
                </Link>
              </li>
              <li className="text-oak" aria-hidden>
                /
              </li>
              {focus || typeSeo ? (
                <>
                  <li>
                    <Link
                      href={categorySlug ? `/${categorySlug}` : basePath}
                      className="transition-colors hover:text-ink"
                    >
                      {categoryTitle}
                    </Link>
                  </li>
                  <li className="text-oak" aria-hidden>
                    /
                  </li>
                  <li className="text-ink">{title}</li>
                </>
              ) : (
                <li className="text-ink">{title}</li>
              )}
            </ol>
          </nav>

          <div className="mt-7 max-w-2xl sm:mt-9">
            {eyebrow ? (
              <p className="animate-soft-enter mb-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-coral">
                {eyebrow}
              </p>
            ) : null}
            <h1 className="animate-rise font-serif text-[clamp(2.35rem,8vw,3.75rem)] leading-[0.98] tracking-[-0.02em] text-ink">
              {title}
            </h1>

            {description ? (
              <p className="animate-rise mt-4 max-w-xl text-[14px] leading-[1.7] text-ink-muted sm:mt-5 sm:text-[15px] sm:leading-[1.75]">
                {description}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10 lg:py-12">
        <ProductFilters
          facets={facets}
          productCountLabel={t((d) => d.listing.productsCount, {
            count: result.total,
          })}
          sort={<ProductSort current={sort} />}
        >
          {result.products.length === 0 ? (
            <EmptyState
              title={
                focus
                  ? locale === "el"
                    ? "Δεν έχουμε ακόμα αρκετά για αυτή την επιλογή"
                    : "We do not have enough for this choice yet"
                  : dict.listing.noProductsTitle
              }
              description={
                focus
                  ? locale === "el"
                    ? "Η επιλογή υπάρχει. Τα προϊόντα που της ταιριάζουν συμπληρώνονται. Δες όλη την περιποίηση στο μεταξύ."
                    : "The choice is clear. The products that match it are still being added. Browse all skincare in the meantime."
                  : dict.listing.noProductsDescription
              }
              action={{
                label: dict.listing.clearFilters,
                href: categorySlug ? `/${categorySlug}` : "/",
              }}
            />
          ) : (
            <ProductGrid variant="listing">
              {result.products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </ProductGrid>
          )}

          {result.totalPages > 1 ? (
            <div className="mt-12 flex justify-center gap-2">
              {Array.from({ length: result.totalPages }, (_, i) => i + 1).map(
                (p) => (
                  <Link
                    key={p}
                    href={pageHref(p)}
                    className={`inline-flex h-9 min-w-9 items-center justify-center px-2 text-sm ${
                      p === page
                        ? "bg-ink text-bg"
                        : "border border-oak/50 text-ink hover:border-ink/40"
                    }`}
                  >
                    {p}
                  </Link>
                )
              )}
            </div>
          ) : null}
        </ProductFilters>

        {about ? (
          <section className="mx-auto mt-20 max-w-3xl border-t border-oak/30 pt-12 text-[15px] leading-[1.8] text-ink-muted">
            <h2 className="font-serif text-2xl text-ink sm:text-[1.75rem]">
              {catSeo?.title}
            </h2>
            {about.map((paragraph) => (
              <p key={paragraph} className="mt-4">
                {paragraph}
              </p>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
