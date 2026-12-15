/**
 * One-off: re-encode product photos uploaded before upload-time optimization
 * as WebP (≤1600px) plus a 640px card copy, and point ProductImage rows at
 * them. Originals stay in R2 (prisma/data/kbeauty-images.json refers to them).
 *
 *   npx tsx prisma/optimize-product-images.ts --dry-run
 *   npx tsx prisma/optimize-product-images.ts
 *
 * DATABASE_URL already in the environment wins over .env, so a production
 * run is: `set -a; . ./.env.production.local; set +a; npx tsx …`.
 */
import { config } from "dotenv";
config({ path: ".env" });

import { PrismaClient } from "@prisma/client";
import { resolveDatabaseUrl } from "../db/env";
import { storage, isR2Enabled } from "../lib/storage";
import { optimizeProductImage } from "../lib/image-optimize";
import { CARD_IMAGE_SUFFIX, isOptimizedUpload } from "../lib/image-url";

resolveDatabaseUrl();
const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");
const CONCURRENCY = 4;

async function main() {
  console.log(
    `Database host: ${new URL(process.env.DATABASE_URL!).hostname}${dryRun ? " (dry run)" : ""}`
  );
  if (!isR2Enabled()) throw new Error("R2 is not configured in .env.");
  const publicUrl = process.env.R2_PUBLIC_URL!.trim().replace(/\/$/, "");

  const rows = await prisma.productImage.findMany({
    where: { url: { startsWith: `${publicUrl}/` } },
    select: { id: true, url: true },
  });
  const todo = rows.filter((r) => !isOptimizedUpload(r.url));
  // The same file can back several rows (variants, re-imports): convert once.
  const byUrl = new Map<string, string[]>();
  for (const r of todo) byUrl.set(r.url, [...(byUrl.get(r.url) ?? []), r.id]);
  console.log(`${rows.length} R2 images, ${byUrl.size} files to convert (${todo.length} rows).`);
  if (dryRun) return;

  let done = 0;
  let before = 0;
  let after = 0;
  let cardBytes = 0;
  const failed: string[] = [];
  const queue = [...byUrl.entries()];

  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [url, ids] = next;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const input = Buffer.from(await res.arrayBuffer());
        const optimized = await optimizeProductImage(input);
        if (!optimized) continue; // animated GIF: keep as is

        const base = `uploads/${crypto.randomUUID()}`;
        await storage.put!(`${base}${CARD_IMAGE_SUFFIX}.webp`, optimized.card, "image/webp");
        const stored = await storage.put!(`${base}.webp`, optimized.main, "image/webp");
        await prisma.productImage.updateMany({
          where: { id: { in: ids } },
          data: { url: stored.url },
        });
        before += input.length;
        after += optimized.main.length;
        cardBytes += optimized.card.length;
        done += 1;
        if (done % 25 === 0) console.log(`  ${done}/${byUrl.size}`);
      } catch (error) {
        failed.push(`${url}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  console.log(
    `Converted ${done} files. Originals ${kb(before)} → full ${kb(after)}, card copies ${kb(cardBytes)}.`
  );
  if (failed.length) console.log(`Failed (${failed.length}):\n  ${failed.join("\n  ")}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
