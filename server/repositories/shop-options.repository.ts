import { unstable_cache } from "next/cache";
import { z } from "zod";
import { prisma } from "@/db/prisma";
import { STOREFRONT_CACHE } from "@/lib/storefront-cache";
import { OWNER_ROLES } from "@/lib/admin-access";

/**
 * Admin options that must never reach the browser, unlike the store settings
 * (which the storefront passes to client components). Each is its own
 * SiteSetting row.
 */
const REVIEWS_KEY = "reviews";
const NOTIFICATIONS_KEY = "notifications";

/** Seed account from prisma/seed.ts; its domain belongs to someone else. */
const DEMO_ADMIN_EMAIL = "admin@soyoung.com";

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Product reviews on the storefront. Off unless the admin turns them on. */
export const getProductReviewsEnabled = unstable_cache(
  async () => {
    try {
      const row = await prisma.siteSetting.findUnique({ where: { key: REVIEWS_KEY } });
      return objectValue(row?.value).productReviewsEnabled === true;
    } catch (error) {
      console.error("[shop-options] reviews flag unavailable — hiding reviews", error);
      return false;
    }
  },
  ["productReviewsEnabled"],
  STOREFRONT_CACHE
);

export async function saveProductReviewsEnabled(enabled: boolean) {
  const value = { productReviewsEnabled: enabled };
  await prisma.siteSetting.upsert({
    where: { key: REVIEWS_KEY },
    create: { key: REVIEWS_KEY, value },
    update: { value },
  });
}

/** Addresses the admin entered for new-order emails (may be empty). */
export async function getOrderNotificationEmails(): Promise<string[]> {
  const row = await prisma.siteSetting.findUnique({ where: { key: NOTIFICATIONS_KEY } });
  const raw = objectValue(row?.value).orderEmails;
  return Array.isArray(raw)
    ? raw.filter((e): e is string => typeof e === "string" && e.includes("@"))
    : [];
}

export async function saveOrderNotificationEmails(emails: string[]) {
  const value = { orderEmails: emails };
  await prisma.siteSetting.upsert({
    where: { key: NOTIFICATIONS_KEY },
    create: { key: NOTIFICATIONS_KEY, value },
    update: { value },
  });
}

/** "a@x.gr, b@y.gr" → valid, unique, lower-case addresses; null if any is invalid. */
export function parseEmailList(input: string): string[] | null {
  const parts = input
    .split(/[\s,;]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.some((p) => !z.email().safeParse(p).success)) return null;
  return [...new Set(parts)].slice(0, 5);
}

/**
 * Who gets the "new order" email: the addresses set in Admin → Settings, or
 * else every active admin account (never the seed demo account).
 */
export async function getOrderNotificationRecipients(): Promise<string[]> {
  const configured = await getOrderNotificationEmails();
  if (configured.length > 0) return configured;
  const admins = await prisma.user.findMany({
    where: {
      active: true,
      role: { in: OWNER_ROLES },
      email: { not: DEMO_ADMIN_EMAIL },
    },
    select: { email: true },
    take: 5,
  });
  return admins.map((a) => a.email);
}
