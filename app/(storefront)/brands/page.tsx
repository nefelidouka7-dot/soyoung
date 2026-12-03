import type { Metadata } from "next";

import { findAllBrands } from "@/server/repositories/product.repository";
import { BrandDirectory } from "@/features/products/components/brand-directory";
import { getLocale, getServerDictionary } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const [dict, locale] = await Promise.all([getServerDictionary(), getLocale()]);
  return {
    title:
      locale === "el"
        ? "Κορεάτικα brands καλλυντικών (K-beauty) από Α έως Ω"
        : dict.nav.brands,
    description:
      locale === "el"
        ? "Όλα τα κορεάτικα brands του SoYoung: COSRX, SKIN1004, Anua, Beauty of Joseon, Medicube, Numbuzin, APLB, Torriden και πολλά ακόμα, με αποστολή σε όλη την Ελλάδα."
        : dict.brands.directoryHint,
    alternates: { canonical: "/brands" },
  };
}

export default async function BrandsPage() {
  const [brands, dict] = await Promise.all([
    findAllBrands(),
    getServerDictionary(),
  ]);

  return (
    <div className="container-page py-10 lg:py-14">
      <h1 className="font-serif text-3xl sm:text-4xl">{dict.brands.title}</h1>
      <p className="mt-2 text-sm text-ink-muted">{dict.brands.directoryHint}</p>
      <BrandDirectory
        brands={brands.map((b) => ({
          id: b.id,
          name: b.name,
          slug: b.slug,
          logo: b.logo,
          count: b._count.products,
        }))}
      />
    </div>
  );
}
