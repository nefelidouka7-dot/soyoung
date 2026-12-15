import { z } from "zod";
import { prisma } from "@/db/prisma";
import { sendCartReminderEmail } from "@/emails/send";
import { absoluteUrl } from "@/lib/utils";
import { cardImageUrl } from "@/lib/image-url";
import { MAX_QTY_PER_LINE } from "@/lib/checkout-options";
import type { CartLine } from "@/features/cart/store";

/** Wait this long after the last checkout visit before reminding. */
const REMIND_AFTER_MS = 2 * 60 * 60 * 1000;
/** Older carts are left alone (the cron runs daily; this allows a missed run). */
const REMIND_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_PER_RUN = 100;

export const cartItemsSchema = z
  .array(
    z.object({
      productId: z.string().min(1).max(64),
      variantId: z.string().min(1).max(64).nullish(),
      quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
    })
  )
  .min(1)
  .max(50);

type StoredItem = z.infer<typeof cartItemsSchema>[number];

/** Remember the bag of a shopper who reached the payment step. */
export async function rememberCart(input: {
  email: string;
  firstName?: string | null;
  items: StoredItem[];
  locale: string;
}) {
  const email = input.email.trim().toLowerCase();
  const data = {
    firstName: input.firstName?.trim().slice(0, 80) || null,
    items: input.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId ?? null,
      quantity: i.quantity,
    })),
    locale: input.locale === "en" ? "en" : "el",
    // A fresh visit starts a fresh reminder cycle.
    remindedAt: null,
    recoveredAt: null,
  };
  await prisma.abandonedCart.upsert({
    where: { email },
    create: { email, ...data },
    update: data,
  });
}

/** The shopper ordered: never remind them about this bag. */
export async function markCartRecovered(email: string) {
  await prisma.abandonedCart.updateMany({
    where: { email: email.trim().toLowerCase(), recoveredAt: null },
    data: { recoveredAt: new Date() },
  });
}

/**
 * The bag as it can be bought now: lines for products that are still active
 * and in stock, at today's price, quantity capped by stock.
 */
export async function availableCartLines(items: StoredItem[]): Promise<CartLine[]> {
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) }, status: "ACTIVE" },
    include: {
      brand: { select: { name: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
      variants: { where: { active: true } },
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: CartLine[] = [];
  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product) continue;
    const variant = item.variantId
      ? product.variants.find((v) => v.id === item.variantId)
      : null;
    if (item.variantId && !variant) continue;
    const stock = Math.min(variant?.stock ?? product.stock, product.stock);
    if (stock < 1) continue;
    const price = Number(variant?.price ?? product.price);
    const compareAt = variant?.compareAtPrice ?? product.compareAtPrice;
    lines.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      slug: product.slug,
      name: product.name,
      brand: product.brand.name,
      image: variant?.image ?? product.images[0]?.url ?? "/images/placeholder-product.svg",
      price,
      compareAtPrice: compareAt != null ? Number(compareAt) : null,
      variantName: variant?.name ?? null,
      quantity: Math.min(item.quantity, stock, MAX_QTY_PER_LINE),
      maxStock: stock,
    });
  }
  return lines;
}

export async function cartLinesForToken(token: string) {
  const cart = await prisma.abandonedCart.findUnique({ where: { token } });
  if (!cart) return null;
  const items = cartItemsSchema.safeParse(cart.items);
  return items.success ? availableCartLines(items.data) : [];
}

export async function optOutOfCartReminders(token: string) {
  const cart = await prisma.abandonedCart.findUnique({
    where: { token },
    select: { email: true },
  });
  if (!cart) return false;
  await prisma.cartReminderOptOut.upsert({
    where: { email: cart.email },
    create: { email: cart.email },
    update: {},
  });
  return true;
}

/** Send one reminder per abandoned bag. Called by the daily cron. */
export async function sendDueCartReminders(now = new Date()) {
  const carts = await prisma.abandonedCart.findMany({
    where: {
      remindedAt: null,
      recoveredAt: null,
      updatedAt: {
        lte: new Date(now.getTime() - REMIND_AFTER_MS),
        gte: new Date(now.getTime() - REMIND_WITHIN_MS),
      },
    },
    orderBy: { updatedAt: "asc" },
    take: MAX_PER_RUN,
  });

  const result = { checked: carts.length, sent: 0, skipped: 0 };
  for (const cart of carts) {
    const [optedOut, ordered] = await Promise.all([
      prisma.cartReminderOptOut.findUnique({ where: { email: cart.email } }),
      // An order placed in the meantime (e.g. from another device) counts.
      prisma.order.findFirst({
        where: {
          email: { equals: cart.email, mode: "insensitive" },
          createdAt: { gte: new Date(cart.updatedAt.getTime() - 10 * 60 * 1000) },
        },
        select: { id: true },
      }),
    ]);
    const parsed = cartItemsSchema.safeParse(cart.items);
    const lines = !optedOut && !ordered && parsed.success
      ? await availableCartLines(parsed.data)
      : [];

    if (lines.length > 0) {
      const sent = await sendCartReminderEmail({
        to: cart.email,
        locale: cart.locale === "en" ? "en" : "el",
        firstName: cart.firstName,
        resumeUrl: absoluteUrl(`/checkout/resume?c=${encodeURIComponent(cart.token)}`),
        stopUrl: absoluteUrl(`/cart-reminders/stop?c=${encodeURIComponent(cart.token)}`),
        items: lines.map((l) => ({
          name: [l.brand, l.name].filter(Boolean).join(" "),
          variant: l.variantName ?? null,
          quantity: l.quantity,
          price: l.price * l.quantity,
          image: absoluteUrl(cardImageUrl(l.image)),
        })),
      });
      if (!sent.queued && !sent.logged) {
        // Resend refused or was unreachable: try again on the next run.
        result.skipped += 1;
        continue;
      }
      result.sent += 1;
    } else {
      result.skipped += 1;
    }
    await prisma.abandonedCart.update({
      where: { id: cart.id },
      data: ordered ? { recoveredAt: now } : { remindedAt: now },
    });
  }
  return result;
}
