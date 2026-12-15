import sharp from "sharp";

/** Longest side of the stored product photo (product page, zoom). */
const MAIN_MAX = 1600;
/** Longest side of the copy used on product cards in listings. */
const CARD_MAX = 640;

/**
 * Re-encode a product photo as WebP: a full-size copy and a small one for
 * cards. Returns null for animated GIFs, which are kept as uploaded.
 * Vercel's image optimization isn't used (its quota ran out), so this is
 * what keeps listings light on phones.
 */
export async function optimizeProductImage(input: Buffer) {
  const meta = await sharp(input).metadata();
  if ((meta.pages ?? 1) > 1) return null;

  const encode = (max: number, quality: number) =>
    sharp(input)
      .rotate() // apply EXIF orientation from phone photos
      .resize({ width: max, height: max, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();

  const [main, card] = await Promise.all([encode(MAIN_MAX, 82), encode(CARD_MAX, 78)]);
  return { main, card };
}
