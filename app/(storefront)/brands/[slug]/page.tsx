import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  findBrandBySlug,
  findProducts,
} from "@/server/repositories/product.repository";
import { ProductCard } from "@/features/products/components/product-card";
import { ProductGrid } from "@/features/products/components/product-grid";
import { getServerDictionary } from "@/lib/i18n/server";
import { interpolate } from "@/lib/i18n";
import { JsonLd } from "@/components/json-ld";
import {
  breadcrumbJsonLd,
  cleanSeoTitle,
  itemListJsonLd,
  NO_INDEX,
  snippet,
} from "@/lib/seo";
import { absoluteUrl, STORE_NAME } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const brand = await findBrandBySlug(slug);
  if (!brand) return { title: "Brand", robots: NO_INDEX };
  const url = absoluteUrl(`/brands/${brand.slug}`);
  const custom = cleanSeoTitle(brand.seoTitle);
  const title =
    custom && custom !== brand.name
      ? custom
      : `${brand.name}: κορεάτικα καλλυντικά ${brand.name} online`;
  const description =
    brand.seoDescription ??
    snippet(
      `Αγόρασε ${brand.name} online στο ${STORE_NAME}: ${brand._count.products} προϊόντα ${brand.name} με αποστολή σε όλη την Ελλάδα σε 2–5 εργάσιμες. ${brand.description ?? ""}`
    );
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      ...(brand.banner || brand.logo ? { images: [brand.banner ?? brand.logo!] } : {}),
    },
  };
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const [brand, dict] = await Promise.all([
    findBrandBySlug(slug),
    getServerDictionary(),
  ]);
  if (!brand) notFound();

  const products = await findProducts({
    brandSlugs: [brand.slug],
    pageSize: 48,
  });
  const featured = products.products.filter((_, i) => i < 4);

  return (
    <div>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `${brand.name} | ${STORE_NAME}`,
            url: absoluteUrl(`/brands/${brand.slug}`),
            about: {
              "@type": "Brand",
              name: brand.name,
              ...(brand.logo ? { logo: absoluteUrl(brand.logo) } : {}),
              ...(brand.website ? { sameAs: [brand.website] } : {}),
            },
          },
          breadcrumbJsonLd([
            { name: dict.listing.home, path: "/" },
            { name: dict.nav.brands, path: "/brands" },
            { name: brand.name },
          ]),
          ...(products.products.length > 0 ? [itemListJsonLd(products.products)] : []),
        ]}
      />
      <div className="relative h-48 overflow-hidden bg-bg-muted sm:h-64 lg:h-72">
        <Image
          src={brand.banner ?? "/images/placeholder-hero.svg"}
          alt=""
          fill
          className="object-cover"
          sizes="100vw"
          priority
        />
        <div className="absolute inset-0 bg-ink/20" />
      </div>
      <div className="container-page py-10 lg:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 overflow-hidden bg-bg-muted">
              <Image
                src={brand.logo ?? "/images/placeholder-brand.svg"}
                alt=""
                fill
                className="object-contain p-2"
                sizes="64px"
              />
            </div>
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl">{brand.name}</h1>
              <p className="mt-1 text-sm text-ink-muted">
                {interpolate(dict.brands.productsCount, {
                  count: brand._count.products,
                })}
              </p>
            </div>
          </div>
          {brand.website ? (
            <a
              href={brand.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs uppercase tracking-wider text-ink-muted underline-offset-4 hover:underline"
            >
              {dict.brands.visitWebsite}
            </a>
          ) : null}
        </div>
        {brand.description ? (
          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-ink-muted">
            {brand.description}
          </p>
        ) : null}

        {featured.length > 0 ? (
          <section className="mt-12">
            <h2 className="font-serif text-2xl">
              {interpolate(dict.brands.featuredFrom, { brand: brand.name })}
            </h2>
            <div className="mt-6">
              <ProductGrid variant="featured">
                {featured.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </ProductGrid>
            </div>
          </section>
        ) : null}

        <section className="mt-16">
          <h2 className="font-serif text-2xl">{dict.brands.allProducts}</h2>
          {products.products.length === 0 ? (
            <p className="mt-6 text-sm text-ink-muted">{dict.brands.empty}</p>
          ) : (
            <div className="mt-6">
              <ProductGrid>
                {products.products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </ProductGrid>
            </div>
          )}
        </section>

        <Link
          href="/brands"
          className="mt-12 inline-block text-xs uppercase tracking-wider text-ink-muted underline-offset-4 hover:underline"
        >
          ← {dict.nav.brands}
        </Link>
      </div>
    </div>
  );
}
