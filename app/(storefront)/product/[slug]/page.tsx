import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import {
  findProductBySlug,
  findProducts,
} from "@/server/repositories/product.repository";
import { ProductPurchasePanel } from "@/features/products/components/product-purchase-panel";
import { ProductAccordion } from "@/features/products/components/product-accordion";
import { ProductReel } from "@/features/products/components/product-reel";
import { ProductTiktokVideos } from "@/features/products/components/product-tiktok-videos";
import { ProductCard } from "@/features/products/components/product-card";
import { ProductGrid } from "@/features/products/components/product-grid";
import { absoluteUrl, formatPrice, STORE_NAME } from "@/lib/utils";
import { interpolate } from "@/lib/i18n";
import { JsonLd } from "@/components/json-ld";
import {
  breadcrumbJsonLd,
  cleanSeoTitle,
  NO_INDEX,
  productTypeLabel,
  returnPolicyJsonLd,
  shippingDetailsJsonLd,
  snippet,
} from "@/lib/seo";
import { getStoreSettings } from "@/server/repositories/store-settings.repository";
import { getProductReviews } from "@/server/repositories/review.repository";
import { getProductReviewsEnabled } from "@/server/repositories/shop-options.repository";
import {
  ProductReviews,
  reviewCountLabel,
} from "@/features/reviews/components/product-reviews";
import { getLocale, getServerDictionary } from "@/lib/i18n/server";

type Props = { params: Promise<{ slug: string }> };

/** "COSRX Advanced Snail…": brand + name is how people search for a product. */
function fullProductName(product: { name: string; brand: { name: string } }) {
  return product.name.toLowerCase().startsWith(product.brand.name.toLowerCase())
    ? product.name
    : `${product.brand.name} ${product.name}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await findProductBySlug(slug);
  if (!product) return { title: "Product", robots: NO_INDEX };
  const name = fullProductName(product);
  const typeLabel = productTypeLabel(product.productType, "el");
  const description =
    product.seoDescription ??
    snippet(
      [
        product.shortDescription,
        `${name}${typeLabel ? ` · ${typeLabel}` : ""} στο ${STORE_NAME}, με αποστολή σε όλη την Ελλάδα.`,
      ]
        .filter(Boolean)
        .join(" ")
    );
  const url = absoluteUrl(`/product/${product.slug}`);
  return {
    // A seoTitle that's just the bare product name loses the brand people search by.
    title: ((t) => (t && t !== product.name ? t : name))(cleanSeoTitle(product.seoTitle)),
    description,
    openGraph: {
      title: name,
      description,
      url,
      images: product.images.slice(0, 4).map((image) => ({
        url: image.url,
        alt: image.alt ?? name,
      })),
    },
    twitter: { card: "summary_large_image", title: name, description },
    alternates: { canonical: url },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, dict, locale, storeSettings, reviewsEnabled] = await Promise.all([
    findProductBySlug(slug),
    getServerDictionary(),
    getLocale(),
    getStoreSettings(),
    getProductReviewsEnabled(),
  ]);
  if (!product) notFound();
  const noReviews = {
    summary: { average: 0, count: 0, distribution: [0, 0, 0, 0, 0] as [number, number, number, number, number] },
    reviews: [],
  };
  // Admin → Αξιολογήσεις can hide product reviews (stars, list, form and
  // structured data) from the whole shop.
  const { summary: reviewSummary, reviews } = reviewsEnabled
    ? await getProductReviews(product.id).catch(() => noReviews)
    : noReviews;

  // Greek is the primary text; English falls back to it when not translated.
  const text = (el: string | null, en: string | null) =>
    locale === "en" ? en?.trim() || el : el;
  const shortDescription = text(product.shortDescription, product.shortDescriptionEn);

  const categorySlug = product.category.parent?.slug ?? product.category.slug;
  const categoryName = product.category.parent?.name ?? product.category.name;

  const name = fullProductName(product);
  const url = absoluteUrl(`/product/${product.slug}`);
  const price = Number(product.price);
  const variantPrices = product.variants
    .map((v) => (v.price != null ? Number(v.price) : price))
    .filter((p) => Number.isFinite(p));
  const offerBase = {
    priceCurrency: "EUR",
    availability:
      product.stock > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    url,
    seller: { "@id": absoluteUrl("/#organization") },
    shippingDetails: shippingDetailsJsonLd(price, storeSettings),
    hasMerchantReturnPolicy: returnPolicyJsonLd(),
  };
  const lowPrice = Math.min(price, ...variantPrices);
  const highPrice = Math.max(price, ...variantPrices);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": `${url}#product`,
      name,
      description: text(product.description, product.descriptionEn) ?? shortDescription,
      sku: product.sku ?? undefined,
      brand: { "@type": "Brand", name: product.brand.name },
      category: product.productType ?? categoryName,
      image: product.images.map((i) => absoluteUrl(i.url)),
      url,
      ...(product.volume ? { size: product.volume } : {}),
      ...(product.gtin ? { gtin: product.gtin } : {}),
      // Only real, approved reviews that the page shows below.
      ...(reviewSummary.count > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: reviewSummary.average,
              reviewCount: reviewSummary.count,
              bestRating: 5,
              worstRating: 1,
            },
            review: reviews.slice(0, 5).map((r) => ({
              "@type": "Review",
              reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
              author: { "@type": "Person", name: r.author || dict.product.anonymousReviewer },
              datePublished: r.createdAt.slice(0, 10),
              ...(r.title ? { name: r.title } : {}),
              ...(r.comment ? { reviewBody: r.comment } : {}),
            })),
          }
        : {}),
      offers:
        lowPrice !== highPrice
          ? {
              "@type": "AggregateOffer",
              ...offerBase,
              lowPrice,
              highPrice,
              offerCount: product.variants.length,
            }
          : { "@type": "Offer", ...offerBase, price },
    },
    breadcrumbJsonLd([
      { name: dict.listing.home, path: "/" },
      { name: categoryName, path: `/${categorySlug}` },
      ...(product.productType && productTypeLabel(product.productType, locale)
        ? [
            {
              name: productTypeLabel(product.productType, locale)!,
              path: `/${categorySlug}?type=${encodeURIComponent(product.productType)}`,
            },
          ]
        : []),
      { name },
    ]),
  ];

  const sections = [
    {
      title: dict.product.description,
      content: text(product.description, product.descriptionEn),
    },
    { title: dict.product.ingredients, content: product.ingredients },
    {
      title: dict.product.howToUse,
      content: text(product.howToUse, product.howToUseEn),
    },
    {
      title: dict.product.shippingReturns,
      content: interpolate(dict.product.shippingReturnsBody, {
        amount: formatPrice(storeSettings.freeShippingThreshold),
      }),
    },
  ];

  const facts = [
    { label: dict.product.brand, value: product.brand.name, href: `/brands/${product.brand.slug}` },
    product.productType ? { label: dict.product.type, value: product.productType } : null,
    product.volume ? { label: dict.product.volume, value: product.volume } : null,
    product.weight ? { label: "Weight", value: product.weight } : null,
    product.sku ? { label: "SKU", value: product.sku } : null,
  ].filter((f): f is { label: string; value: string; href?: string } => f !== null);

  return (
    <div className="pb-16 lg:pb-24">
      <JsonLd data={jsonLd} />

      <div className="container-page pt-4 sm:pt-6 lg:pt-10">
        <nav
          className="mb-4 text-[11px] uppercase tracking-[0.14em] text-ink-muted sm:mb-6 lg:mb-10"
          aria-label="Breadcrumb"
        >
          <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <li>
              <Link href="/" className="transition-colors hover:text-ink">
                {dict.listing.home}
              </Link>
            </li>
            <li aria-hidden className="h-px w-3 bg-oak" />
            <li>
              <Link href={`/${categorySlug}`} className="transition-colors hover:text-ink">
                {categoryName}
              </Link>
            </li>
            <li aria-hidden className="h-px w-3 bg-oak" />
            <li className="max-w-[14rem] truncate normal-case tracking-normal text-ink sm:max-w-none">
              {product.name}
            </li>
          </ol>
        </nav>

        <ProductPurchasePanel
          product={{
            id: product.id,
            name: product.name,
            slug: product.slug,
            brand: product.brand.name,
            brandSlug: product.brand.slug,
            price: Number(product.price),
            compareAtPrice: product.compareAtPrice
              ? Number(product.compareAtPrice)
              : null,
            shortDescription,
            stock: product.stock,
            images: product.images,
            variants: product.variants.map((v) => ({
              id: v.id,
              name: v.name,
              type: v.type,
              price: v.price ? Number(v.price) : null,
              stock: v.stock,
              image: v.image,
            })),
            skinTypes: product.skinTypes.map((s) =>
              locale === "el" ? s.skinType.nameEl : s.skinType.name
            ),
          }}
          rating={
            reviewSummary.count > 0
              ? {
                  average: reviewSummary.average,
                  label: reviewCountLabel(reviewSummary.count, dict),
                }
              : null
          }
        />
      </div>

      <section className="mt-16 border-y border-oak/30 bg-bg-muted/50 py-16 lg:mt-24 lg:py-24">
        <div className="container-page grid gap-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-coral" aria-hidden />
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-sage">
                {dict.product.aboutEyebrow}
              </p>
            </div>
            <h2 className="mt-4 font-serif text-[2.2rem] leading-[1.05] tracking-tight text-ink sm:text-[2.6rem]">
              {dict.product.aboutTitle}
            </h2>

            {facts.length > 0 ? (
              <div className="mt-8 rounded-sm bg-bg p-6 ring-1 ring-oak/40">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                  {dict.product.keyFacts}
                </p>
                <dl className="mt-4 divide-y divide-oak/30">
                  {facts.map((f) => (
                    <div key={f.label} className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <dt className="text-[13px] text-ink-muted">{f.label}</dt>
                      <dd className="text-right text-[14px] text-ink">
                        {f.href ? (
                          <Link href={f.href} className="underline-offset-4 hover:underline">
                            {f.value}
                          </Link>
                        ) : (
                          f.value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </div>

          <ProductAccordion
            items={sections
              .filter((s) => Boolean(s.content))
              .map((s) => ({
                id: s.title,
                title: s.title,
                defaultOpen: s.title === dict.product.description,
                content: (
                  <div className="max-w-2xl whitespace-pre-line text-[15px] leading-[1.8] text-ink-muted">
                    {s.content}
                  </div>
                ),
              }))}
          />
        </div>
      </section>

      {reviewsEnabled ? (
      <Suspense fallback={null}>
        <ProductReviews
          productId={product.id}
          productSlug={product.slug}
          summary={reviewSummary}
          reviews={reviews}
          dict={dict}
          locale={locale}
        />
      </Suspense>
      ) : null}

      {product.videoUrl ? (
        <ProductReel
          src={product.videoUrl}
          poster={
            product.videoPosterUrl ?? product.images[0]?.url ?? null
          }
          productName={product.name}
          brandName={product.brand.name}
          eyebrow={dict.product.watchReelEyebrow}
          title={dict.product.watchReel}
          support={dict.product.watchReelSupport}
          followCta={dict.product.followOnInstagram}
        />
      ) : null}

      {product.tiktokUrls.length ? (
        <Suspense fallback={null}>
          <ProductTiktokVideos
            urls={product.tiktokUrls}
            posterFallback={product.images[0]?.url ?? null}
            productName={product.name}
            eyebrow={dict.product.tiktokEyebrow}
            title={dict.product.tiktokTitle}
            playLabel={dict.product.tiktokPlay}
            viewOnTiktok={dict.product.tiktokViewOn}
            loadNotice={dict.product.tiktokNotice}
          />
        </Suspense>
      ) : null}

      {/* Streams in after the product itself, so it never delays the page. */}
      <Suspense fallback={null}>
        <RelatedProducts
          productId={product.id}
          categorySlug={categorySlug}
          title={dict.product.youMayAlsoLike}
          moreFrom={dict.product.moreFrom}
        />
      </Suspense>

      <p className="sr-only">{STORE_NAME}</p>
    </div>
  );
}

async function RelatedProducts({
  productId,
  categorySlug,
  title,
  moreFrom,
}: {
  productId: string;
  categorySlug: string;
  title: string;
  moreFrom: string;
}) {
  const related = await findProducts({ categorySlug, pageSize: 5 })
    .then((r) => r.products.filter((p) => p.id !== productId).slice(0, 4))
    .catch(() => []);
  if (related.length === 0) return null;

  return (
    <section id="related-products" className="container-page mt-16 lg:mt-24">
      <div className="mb-8 flex items-end justify-between gap-6 lg:mb-10">
        <h2 className="font-serif text-[2rem] leading-none tracking-tight text-ink sm:text-[2.6rem]">
          {title}
        </h2>
        <Link
          href={`/${categorySlug}`}
          className="group inline-flex shrink-0 items-center gap-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted transition-colors hover:text-ink"
        >
          {moreFrom}
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
            strokeWidth={1.5}
            aria-hidden
          />
        </Link>
      </div>
      <ProductGrid variant="featured">
        {related.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </ProductGrid>
    </section>
  );
}
