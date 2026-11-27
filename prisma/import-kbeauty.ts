/**
 * Import the K-beauty catalogue from prisma/data/kbeauty-catalog.json.
 *
 * - Creates missing brands (matched by slug).
 * - Upserts products by slug as DRAFT with price 0 / stock 0, so nothing
 *   appears in the shop until a price is set and the product is activated.
 *   Existing products only get their texts/images refreshed with --update;
 *   price, stock, status and SKU are never overwritten.
 * - Uploads images once through lib/storage (R2 when configured) and records
 *   the resulting URLs in prisma/data/kbeauty-images.json, so later runs
 *   (e.g. against production) reuse them without the local image cache.
 *
 * Usage:
 *   npx tsx prisma/import-kbeauty.ts                 # import / skip existing
 *   npx tsx prisma/import-kbeauty.ts --update        # also refresh texts/images
 *   npx tsx prisma/import-kbeauty.ts --archive-demo  # also archive demo catalogue
 *   npx tsx prisma/import-kbeauty.ts --dry-run
 */
import { config } from "dotenv";
config({ path: ".env" });

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient, Prisma, type VariantType } from "@prisma/client";
import { resolveDatabaseUrl } from "../db/env";
import { storage } from "../lib/storage";

type CatalogVariant = { name: string; type: VariantType };
type CatalogProduct = {
  key: string;
  brand: string;
  name: string;
  slug: string;
  category: string;
  productType: string;
  volume: string | null;
  shortDescription: string;
  shortDescriptionEn: string;
  description: string;
  descriptionEn: string;
  howToUse: string;
  howToUseEn: string;
  ingredients: string | null;
  tags: string[];
  skinTypes: string[];
  concerns: string[];
  images: string[];
  variants?: CatalogVariant[];
  sources: string[];
};
type CatalogBrand = { name: string; slug: string; website?: string };
type Catalog = { brands: CatalogBrand[]; products: CatalogProduct[] };

const DATA_DIR = path.join(process.cwd(), "prisma", "data");
const CATALOG_FILE = path.join(DATA_DIR, "kbeauty-catalog.json");
const MANIFEST_FILE = path.join(DATA_DIR, "kbeauty-images.json");
const IMAGE_CACHE = path.join(process.cwd(), ".tmp", "kbeauty-images");

const DEMO_BRAND_SLUGS = [
  "avene",
  "la-roche-posay",
  "the-ordinary",
  "caudalie",
  "bioderma",
  "nuxe",
  "clarins",
  "cerave",
];

/**
 * Used when a database lacks the catalogue's category (production has a
 * smaller tree than the local seed). Navigation is driven by productType,
 * so mapping onto a broader category loses nothing in the menu.
 */
const CATEGORY_FALLBACK: Record<string, string[]> = {
  treatments: ["serums", "skincare"],
  toners: ["skincare"],
  "sun-protection": ["skincare"],
  "eye-care": ["skincare"],
  masks: ["skincare"],
  cleansers: ["skincare"],
  moisturizers: ["skincare"],
  "face-makeup": ["makeup"],
  "body-wash": ["body"],
  "body-moisturizers": ["body"],
  shampoo: ["haircare"],
  "hair-treatments": ["haircare"],
};

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const UPDATE = args.has("--update");
const ARCHIVE_DEMO = args.has("--archive-demo");

function mimeFor(file: string) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

function loadManifest(): Record<string, string> {
  return existsSync(MANIFEST_FILE)
    ? (JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) as Record<string, string>)
    : {};
}

async function imageUrl(
  file: string,
  manifest: Record<string, string>
): Promise<string | null> {
  if (manifest[file]) return manifest[file];
  const local = path.join(IMAGE_CACHE, file);
  if (!existsSync(local)) {
    console.warn(`  ! image ${file} not uploaded yet and missing from ${IMAGE_CACHE}`);
    return null;
  }
  if (DRY) return `(upload ${file})`;
  const stored = await storage.upload(readFileSync(local), file, mimeFor(file));
  manifest[file] = stored.url;
  writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + "\n");
  return stored.url;
}

function variantSku(slug: string, name: string) {
  const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, "");
  return `KB-${slug.toUpperCase().slice(0, 40)}-${code}`;
}

async function main() {
  if (!resolveDatabaseUrl()) {
    throw new Error("Missing DATABASE_URL (or db_POSTGRES_PRISMA_URL).");
  }
  const host = new URL(process.env.DATABASE_URL!).hostname;
  console.log(`Database host: ${host}${DRY ? " (dry run)" : ""}`);

  const prisma = new PrismaClient();
  const catalog = JSON.parse(readFileSync(CATALOG_FILE, "utf8")) as Catalog;
  const manifest = loadManifest();

  try {
    const categories = new Map(
      (await prisma.category.findMany({ select: { id: true, slug: true } })).map(
        (c) => [c.slug, c.id]
      )
    );
    const skinTypes = new Map(
      (await prisma.skinType.findMany({ select: { id: true, slug: true } })).map(
        (s) => [s.slug, s.id]
      )
    );
    const concerns = new Map(
      (await prisma.concern.findMany({ select: { id: true, slug: true } })).map(
        (c) => [c.slug, c.id]
      )
    );

    const brandIds = new Map<string, string>();
    for (const b of catalog.brands) {
      const existing = await prisma.brand.findUnique({ where: { slug: b.slug } });
      if (existing) {
        brandIds.set(b.name, existing.id);
        continue;
      }
      if (DRY) {
        console.log(`+ brand ${b.name}`);
        brandIds.set(b.name, "dry");
        continue;
      }
      const created = await prisma.brand.create({
        data: { name: b.name, slug: b.slug, website: b.website ?? null, active: true },
      });
      brandIds.set(b.name, created.id);
      console.log(`+ brand ${b.name}`);
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const p of catalog.products) {
      const categoryId =
        categories.get(p.category) ??
        (CATEGORY_FALLBACK[p.category] ?? [])
          .map((slug) => categories.get(slug))
          .find(Boolean);
      const brandId = brandIds.get(p.brand);
      if (!categoryId || !brandId) {
        console.warn(`  ! ${p.slug}: unknown category "${p.category}" or brand "${p.brand}"`);
        continue;
      }
      const existing = await prisma.product.findUnique({ where: { slug: p.slug } });
      if (existing && !UPDATE) {
        skipped++;
        continue;
      }

      const urls: string[] = [];
      for (const file of p.images) {
        const url = await imageUrl(file, manifest);
        if (url) urls.push(url);
      }

      const content = {
        name: p.name,
        brandId,
        categoryId,
        productType: p.productType,
        volume: p.volume,
        shortDescription: p.shortDescription,
        shortDescriptionEn: p.shortDescriptionEn,
        description: p.description,
        descriptionEn: p.descriptionEn,
        howToUse: p.howToUse,
        howToUseEn: p.howToUseEn,
        ingredients: p.ingredients,
        tags: p.tags,
        seoTitle: `${p.brand} ${p.name}`,
        seoDescription: p.shortDescription,
      };
      const relations = {
        images: {
          create: urls.map((url, i) => ({
            url,
            alt: `${p.brand} ${p.name}`,
            sortOrder: i,
            isPrimary: i === 0,
          })),
        },
        skinTypes: {
          create: p.skinTypes
            .map((s) => skinTypes.get(s))
            .filter((id): id is string => Boolean(id))
            .map((skinTypeId) => ({ skinTypeId })),
        },
        concerns: {
          create: p.concerns
            .map((c) => concerns.get(c))
            .filter((id): id is string => Boolean(id))
            .map((concernId) => ({ concernId })),
        },
      };

      if (DRY) {
        console.log(`${existing ? "~" : "+"} ${p.brand} — ${p.name} (${urls.length} img)`);
        continue;
      }

      if (existing) {
        await prisma.$transaction([
          prisma.productImage.deleteMany({ where: { productId: existing.id } }),
          prisma.productSkinType.deleteMany({ where: { productId: existing.id } }),
          prisma.productConcern.deleteMany({ where: { productId: existing.id } }),
          prisma.product.update({
            where: { id: existing.id },
            data: { ...content, ...relations },
          }),
        ]);
        updated++;
      } else {
        await prisma.product.create({
          data: {
            ...content,
            slug: p.slug,
            price: new Prisma.Decimal(0),
            stock: 0,
            status: "DRAFT",
            ...relations,
            variants: p.variants?.length
              ? {
                  create: p.variants.map((v) => ({
                    name: v.name,
                    type: v.type,
                    sku: variantSku(p.slug, v.name),
                    stock: 0,
                  })),
                }
              : undefined,
          },
        });
        created++;
      }
      console.log(`${existing ? "~" : "+"} ${p.brand} — ${p.name} (${urls.length} img)`);
    }

    if (ARCHIVE_DEMO && !DRY) {
      const demo = await prisma.brand.findMany({
        where: { slug: { in: DEMO_BRAND_SLUGS } },
        select: { id: true },
      });
      const ids = demo.map((b) => b.id);
      const res = await prisma.product.updateMany({
        where: { brandId: { in: ids }, status: { not: "ARCHIVED" } },
        data: { status: "ARCHIVED", featured: false, bestSeller: false },
      });
      await prisma.brand.updateMany({
        where: { id: { in: ids } },
        data: { active: false, featured: false },
      });
      console.log(`Archived ${res.count} demo products, hid ${ids.length} demo brands.`);
    }

    console.log(`Done: ${created} created, ${updated} updated, ${skipped} already existed.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
