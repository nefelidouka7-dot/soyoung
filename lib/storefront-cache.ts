import { Prisma } from "@prisma/client";

/**
 * Catalogue reads (menu, listings, product pages, reviews) are cached for a
 * few minutes instead of hitting the database on every visit. Any admin
 * change clears them at once with `updateTag(STOREFRONT_TAG)`; orders, which
 * change stock, mark them stale with `revalidateTag(STOREFRONT_TAG, "max")`.
 */
export const STOREFRONT_TAG = "storefront";

export const STOREFRONT_CACHE = { tags: [STOREFRONT_TAG], revalidate: 300 };

/** A cached value as it comes back: Decimals are numbers, Dates ISO strings. */
export type Plain<T> = T extends Prisma.Decimal
  ? number
  : T extends Date
    ? string
    : T extends Array<infer U>
      ? Plain<U>[]
      : T extends object
        ? { [K in keyof T]: Plain<T[K]> }
        : T;

/**
 * Cached results are stored as JSON, where a Decimal would silently turn into
 * a string. Convert explicitly so the types say what the cache returns.
 */
export function toPlain<T>(value: T): Plain<T> {
  if (value === null || value === undefined) return value as Plain<T>;
  if (Prisma.Decimal.isDecimal(value)) return Number(value) as Plain<T>;
  if (value instanceof Date) return value.toISOString() as Plain<T>;
  if (Array.isArray(value)) return value.map(toPlain) as Plain<T>;
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toPlain(v)])
    ) as Plain<T>;
  }
  return value as Plain<T>;
}
