import { createHash, randomBytes } from "node:crypto";
import {
  boxnowLockerCity,
  shippingFeeFor,
  type BoxNowLocker,
  type PaymentMethod,
  type ShippingMethod,
} from "@/lib/checkout-options";
import { Prisma } from "@prisma/client";
import type { Coupon, OrderStatus } from "@prisma/client";
import { prisma } from "@/db/prisma";
import { getStoreSettings } from "@/server/repositories/store-settings.repository";

/**
 * Round euros to cents. Totals must match the Decimal(10,2) stored on the order
 * and the integer cents charged by Viva, or paid orders fail the amount check.
 */
function roundMoney(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Opaque capability token for the checkout success page. */
function newOrderAccessToken() {
  return createHash("sha256").update(randomBytes(32)).digest("hex").slice(0, 32);
}

/** Messages from this error are safe to show to shoppers; anything else is logged only. */
export class CheckoutError extends Error {}

export type CheckoutLineInput = {
  productId: string;
  variantId?: string | null;
  quantity: number;
};

export type ComputedTotals = {
  lines: Array<{
    productId: string;
    variantId: string | null;
    productName: string;
    variantName: string | null;
    brandName: string;
    sku: string | null;
    image: string | null;
    howToUse: string | null;
    unitPrice: number;
    quantity: number;
    totalPrice: number;
    stock: number;
  }>;
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  paymentFee: number;
  total: number;
  coupon: Coupon | null;
  couponRejection: {
    reason: CouponRejectReason;
    minOrderAmount?: number;
  } | null;
};

export type CouponRejectReason =
  | "not_found"
  | "inactive"
  | "not_started"
  | "expired"
  | "usage_limit"
  | "min_order";

export type CouponResolution =
  | { ok: true; coupon: Coupon; discountAmount: number }
  | {
      ok: false;
      reason: CouponRejectReason;
      minOrderAmount?: number;
    };

export type CouponLine = {
  productId: string;
  /** The product's category and its parent category. */
  categoryIds: string[];
  totalPrice: number;
};

export async function resolveCoupon(
  code: string | null | undefined,
  subtotal: number,
  lines: CouponLine[]
): Promise<CouponResolution | null> {
  const trimmed = code?.trim();
  if (!trimmed) return null;

  const coupon = await prisma.coupon.findFirst({
    where: { code: trimmed.toUpperCase() },
  });

  if (!coupon) return { ok: false, reason: "not_found" };
  if (!coupon.active) return { ok: false, reason: "inactive" };

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) {
    return { ok: false, reason: "not_started" };
  }
  if (coupon.expiresAt && coupon.expiresAt < now) {
    return { ok: false, reason: "expired" };
  }
  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit) {
    return { ok: false, reason: "usage_limit" };
  }

  const minOrder =
    coupon.minOrderAmount != null ? Number(coupon.minOrderAmount) : 0;
  if (minOrder > 0 && subtotal < minOrder) {
    return { ok: false, reason: "min_order", minOrderAmount: minOrder };
  }

  // Product/category coupons discount only the lines they apply to.
  const eligible = lines.filter(
    (l) =>
      (coupon.productIds.length === 0 ||
        coupon.productIds.includes(l.productId)) &&
      (coupon.categoryIds.length === 0 ||
        l.categoryIds.some((id) => coupon.categoryIds.includes(id)))
  );
  if (eligible.length === 0) return { ok: false, reason: "not_found" };
  const eligibleSubtotal = roundMoney(
    eligible.reduce((n, l) => n + l.totalPrice, 0)
  );

  let discountAmount = 0;
  if (coupon.type === "PERCENTAGE") {
    discountAmount = (eligibleSubtotal * Number(coupon.value)) / 100;
    if (coupon.maxDiscount) {
      discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
    }
  } else {
    discountAmount = Number(coupon.value);
  }
  discountAmount = roundMoney(
    Math.min(Math.max(0, discountAmount), eligibleSubtotal)
  );

  return { ok: true, coupon, discountAmount };
}

export async function computeCartTotals(
  items: CheckoutLineInput[],
  couponCode?: string | null,
  options?: {
    shippingMethod?: ShippingMethod;
    paymentMethod?: PaymentMethod;
  }
): Promise<ComputedTotals> {
  const shippingMethod = options?.shippingMethod ?? "delivery";
  const paymentMethod = options?.paymentMethod ?? "card";

  if (!items.length) {
    return {
      lines: [],
      subtotal: 0,
      discountAmount: 0,
      shippingAmount: 0,
      paymentFee: 0,
      total: 0,
      coupon: null,
      couponRejection: null,
    };
  }

  // Merge repeated lines so stock is checked against the real total quantity.
  const merged = new Map<string, CheckoutLineInput>();
  for (const item of items) {
    const key = `${item.productId}:${item.variantId ?? ""}`;
    const prev = merged.get(key);
    merged.set(
      key,
      prev ? { ...prev, quantity: prev.quantity + item.quantity } : { ...item }
    );
  }
  const mergedItems = [...merged.values()];

  const productIds = [...new Set(mergedItems.map((i) => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, status: "ACTIVE" },
    include: {
      brand: true,
      category: { select: { parentId: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
      variants: true,
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines: ComputedTotals["lines"] = [];
  const couponLines: CouponLine[] = [];
  const qtyByProduct = new Map<string, number>();

  for (const item of mergedItems) {
    const product = byId.get(item.productId);
    if (!product) throw new CheckoutError("One or more products are unavailable.");
    const variant = item.variantId
      ? product.variants.find((v) => v.id === item.variantId && v.active)
      : null;
    if (item.variantId && !variant) {
      throw new CheckoutError("Selected variant is unavailable.");
    }
    const stock = variant?.stock ?? product.stock;
    // Variant sales also draw down the parent product's stock.
    const productQty = (qtyByProduct.get(product.id) ?? 0) + item.quantity;
    qtyByProduct.set(product.id, productQty);
    if (item.quantity < 1 || item.quantity > stock || productQty > product.stock) {
      throw new CheckoutError(`Insufficient stock for ${product.name}.`);
    }
    const unitPrice = Number(variant?.price ?? product.price);
    lines.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      productName: product.name,
      variantName: variant?.name ?? null,
      brandName: product.brand.name,
      sku: variant?.sku ?? product.sku,
      image: variant?.image ?? product.images[0]?.url ?? null,
      howToUse: product.howToUse ?? null,
      unitPrice,
      quantity: item.quantity,
      totalPrice: roundMoney(unitPrice * item.quantity),
      stock,
    });
    couponLines.push({
      productId: product.id,
      categoryIds: [product.categoryId, product.category.parentId].filter(
        (id): id is string => Boolean(id)
      ),
      totalPrice: roundMoney(unitPrice * item.quantity),
    });
  }

  const subtotal = roundMoney(lines.reduce((n, l) => n + l.totalPrice, 0));
  let coupon: Coupon | null = null;
  let discountAmount = 0;
  let couponRejection: ComputedTotals["couponRejection"] = null;

  const resolved = await resolveCoupon(couponCode, subtotal, couponLines);
  if (resolved?.ok) {
    coupon = resolved.coupon;
    discountAmount = resolved.discountAmount;
  } else if (resolved) {
    couponRejection = {
      reason: resolved.reason,
      minOrderAmount: resolved.minOrderAmount,
    };
  }

  const store = await getStoreSettings();
  const afterDiscount = roundMoney(subtotal - discountAmount);
  const shippingAmount = shippingFeeFor(
    shippingMethod,
    afterDiscount,
    store.freeShippingThreshold,
    store.standardShippingFee,
    store.boxnow.fee
  );
  const paymentFee = paymentMethod === "cod" ? store.codFee : 0;
  const total = roundMoney(
    Math.max(0, afterDiscount + shippingAmount + paymentFee)
  );

  return {
    lines,
    subtotal,
    discountAmount,
    shippingAmount,
    paymentFee,
    total,
    coupon,
    couponRejection,
  };
}

/** Short sequential numbers (SY-1001) — easy to say, type, and search. */
async function allocateOrderNumber(tx: Prisma.TransactionClient) {
  const count = await tx.order.count();
  const n = 1001 + count;

  for (let i = 0; i < 50; i++) {
    const orderNumber = `SY-${n + i}`;
    const exists = await tx.order.findUnique({
      where: { orderNumber },
      select: { id: true },
    });
    if (!exists) return orderNumber;
  }

  // Extremely unlikely fallback if the range above is exhausted.
  return `SY-${Date.now().toString().slice(-8)}`;
}

export async function createOrderFromCheckout(input: {
  userId?: string | null;
  email: string;
  phone?: string;
  items: CheckoutLineInput[];
  couponCode?: string | null;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  shipping: {
    firstName: string;
    lastName: string;
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    postalCode: string;
    country: string;
    phone?: string;
  };
  /** Required when shippingMethod is "boxnow". */
  boxnowLocker?: BoxNowLocker | null;
  paymentProviderId?: string | null;
  markPaid?: boolean;
  /** When false, order is created without decrementing stock (card pending Viva). */
  commitStock?: boolean;
}) {
  const [totals, store] = await Promise.all([
    computeCartTotals(input.items, input.couponCode, {
      shippingMethod: input.shippingMethod,
      paymentMethod: input.paymentMethod,
    }),
    getStoreSettings(),
  ]);
  const commitStock = input.commitStock ?? Boolean(input.markPaid);

  const locker = input.shippingMethod === "boxnow" ? input.boxnowLocker : null;
  if (input.shippingMethod === "boxnow" && (!locker || !store.boxnow.partnerId)) {
    throw new CheckoutError("Please choose a BOX NOW locker.");
  }

  const shipping = locker
    ? {
        ...input.shipping,
        line1: `BOX NOW · ${locker.name}`,
        line2: locker.address,
        city: boxnowLockerCity(locker),
        postalCode: locker.postalCode,
        country: "GR",
      }
    : input.shippingMethod === "pickup"
      ? {
          ...input.shipping,
          line1: store.pickup.line1,
          line2: store.pickup.line2 ?? undefined,
          city: store.pickup.city,
          postalCode: store.pickup.postalCode,
          country: store.pickup.country,
        }
      : input.shipping;

  const paymentProvider =
    input.paymentMethod === "card" ? "viva" : "offline";

    const fulfillmentLabel =
    input.shippingMethod === "pickup"
      ? "Store pickup"
      : locker
        ? `BOX NOW locker #${locker.id}`
        : "Courier delivery";

  const paymentLabel =
    input.paymentMethod === "cod" ? "Cash on delivery" : "Card payment";

  // Order numbers come from count(): two concurrent checkouts can pick the same
  // one and the second hits the unique constraint. Retry with a fresh number.
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOrderTransaction();
    } catch (e) {
      const isOrderNumberClash =
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002" &&
        JSON.stringify(e.meta?.target ?? "").includes("orderNumber");
      if (!isOrderNumberClash || attempt >= 5) throw e;
    }
  }

  function createOrderTransaction() {
    return prisma.$transaction(async (tx) => {
      // Ledger rows for stock taken here; linked to the order once it exists so
      // a cancellation can give back exactly what was taken.
      const ledgerIds: string[] = [];
      for (const line of totals.lines) {
        if (line.variantId) {
          const variant = await tx.productVariant.findFirst({
            where: {
              id: line.variantId,
              active: true,
              stock: { gte: line.quantity },
            },
          });
          if (!variant) {
            throw new CheckoutError(`Insufficient stock for ${line.productName}.`);
          }
        }
        const product = await tx.product.findFirst({
          where: { id: line.productId, stock: { gte: line.quantity } },
        });
        if (!product) {
          throw new CheckoutError(`Insufficient stock for ${line.productName}.`);
        }

        if (commitStock) {
          if (line.variantId) {
            const updated = await tx.productVariant.updateMany({
              where: {
                id: line.variantId,
                active: true,
                stock: { gte: line.quantity },
              },
              data: { stock: { decrement: line.quantity } },
            });
            if (updated.count === 0) {
              throw new CheckoutError(`Insufficient stock for ${line.productName}.`);
            }
          }
          const updated = await tx.product.updateMany({
            where: { id: line.productId, stock: { gte: line.quantity } },
            data: { stock: { decrement: line.quantity } },
          });
          if (updated.count === 0) {
            throw new CheckoutError(`Insufficient stock for ${line.productName}.`);
          }
          const entry = await tx.inventoryLedger.create({
            data: {
              productId: line.productId,
              variantId: line.variantId,
              change: -line.quantity,
              type: "SALE",
              note: input.markPaid ? "Order paid" : "Order placement",
            },
            select: { id: true },
          });
          ledgerIds.push(entry.id);
        }
      }

      // COD/offline orders use the coupon now, with an atomic guard so parallel
      // checkouts can't exceed usageLimit. Card orders use it only once Viva
      // confirms payment (markOrderPaidByProviderId): reserving it here would let
      // anyone burn a limited coupon by starting card checkouts and never paying.
      if (totals.coupon && (input.paymentMethod !== "card" || input.markPaid)) {
        const reserved = await tx.$executeRaw`
          UPDATE "Coupon" SET "usageCount" = "usageCount" + 1, "updatedAt" = NOW()
          WHERE "id" = ${totals.coupon.id}
            AND ("usageLimit" IS NULL OR "usageCount" < "usageLimit")`;
        if (reserved === 0) {
          throw new CheckoutError("This coupon has reached its usage limit.");
        }
      }

      const status = input.markPaid ? "PAID" : "PENDING";
      const paymentStatus = input.markPaid ? "PAID" : "PENDING";

      const notesParts = [
        fulfillmentLabel,
        paymentLabel,
        totals.paymentFee > 0 ? `COD fee €${totals.paymentFee.toFixed(2)}` : null,
      ].filter(Boolean);

      const orderNumber = await allocateOrderNumber(tx);

      const order = await tx.order.create({
        data: {
          orderNumber,
          accessToken: newOrderAccessToken(),
          ...(input.userId
            ? { user: { connect: { id: input.userId } } }
            : {}),
          email: input.email.toLowerCase(),
          phone: input.phone ?? shipping.phone,
          status,
          paymentStatus,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          shippingAmount: totals.shippingAmount + totals.paymentFee,
          total: totals.total,
          couponCode: totals.coupon?.code ?? null,
          shippingMethod: input.shippingMethod,
          boxnowLockerId: locker?.id ?? null,
          shippingName: `${shipping.firstName} ${shipping.lastName}`,
          shippingLine1: shipping.line1,
          shippingLine2: shipping.line2 || null,
          shippingCity: shipping.city,
          ...(shipping.state ? { shippingState: shipping.state } : {}),
          shippingPostal: shipping.postalCode,
          shippingCountry: shipping.country,
          shippingPhone: shipping.phone,
          notes: notesParts.join(" · "),
          paidAt: input.markPaid ? new Date() : null,
          items: {
            create: totals.lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.productName,
              variantName: l.variantName,
              sku: l.sku,
              brandName: l.brandName,
              image: l.image,
              howToUse: l.howToUse,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              totalPrice: l.totalPrice,
            })),
          },
          payment: {
            create: {
              provider: paymentProvider,
              ...(input.paymentProviderId
                ? { providerPaymentId: input.paymentProviderId }
                : {}),
              status: paymentStatus,
              amount: totals.total,
              method: input.paymentMethod,
            },
          },
          timeline: {
            create: [
              { status: "PENDING", note: "Order placed" },
              ...(input.markPaid
                ? [{ status: "PAID" as const, note: "Payment confirmed" }]
                : []),
            ],
          },
        },
        include: { items: true },
      });

      if (ledgerIds.length > 0) {
        await tx.inventoryLedger.updateMany({
          where: { id: { in: ledgerIds } },
          data: { orderId: order.id },
        });
      }

      return order;
    });
  }
}

/**
 * Mark a card order paid and commit its stock. Idempotent: the webhook, the
 * success page and Viva retries may all call this — only the first call
 * returns `newlyPaid: true` (use that to send the confirmation email once).
 */
export async function markOrderPaidByProviderId(
  providerPaymentId: string,
  options?: { transactionId?: string; note?: string }
) {
  const payment = await prisma.payment.findFirst({
    where: { providerPaymentId },
    include: { order: { include: { items: true } } },
  });
  if (!payment) return null;

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: {
        id: payment.orderId,
        paymentStatus: { not: "PAID" },
        status: { notIn: FINAL_ORDER_STATUSES },
      },
      data: { status: "PAID", paymentStatus: "PAID", paidAt: new Date() },
    });
    if (claimed.count === 0) {
      // Paid after the order was cancelled: its stock and coupon were already
      // released, so don't reopen it. Record the money and flag a refund.
      const late = await tx.order.updateMany({
        where: {
          id: payment.orderId,
          paymentStatus: { not: "PAID" },
          status: { in: FINAL_ORDER_STATUSES },
        },
        data: { paymentStatus: "PAID", paidAt: new Date() },
      });
      if (late.count > 0) {
        const warning = `Payment received after cancellation${
          options?.transactionId ? ` (${options.transactionId})` : ""
        }: refund it in Viva`;
        console.error("[checkout] payment for a cancelled order", {
          orderId: payment.orderId,
        });
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "PAID" },
        });
        await tx.orderTimeline.create({
          data: {
            orderId: payment.orderId,
            status: payment.order.status,
            note: warning,
          },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: {
            notes: [payment.order.notes, `⚠ ${warning}`].filter(Boolean).join(" · "),
          },
        });
      }
      const order = await tx.order.findUniqueOrThrow({
        where: { id: payment.orderId },
      });
      return { order, newlyPaid: false };
    }

    // Card orders use their coupon only once paid (see createOrderFromCheckout).
    // The customer was already charged the discounted price, so count the use
    // even if a parallel order reached usageLimit first.
    if (payment.order.couponCode && payment.method === "card") {
      await tx.coupon.updateMany({
        where: { code: payment.order.couponCode },
        data: { usageCount: { increment: 1 } },
      });
    }

    // The customer has already been charged: never fail here. Lines we can't
    // fulfil are flagged for a refund/restock instead of rolling back.
    const shortages: string[] = [];
    // A zero-change row marks the line as "nothing taken", so cancelling this
    // order later doesn't restock units that never left.
    const recordShortage = (productId: string, variantId: string | null) =>
      tx.inventoryLedger.create({
        data: {
          productId,
          variantId,
          change: 0,
          type: "SALE",
          note: "Payment confirmed, out of stock: not deducted",
          orderId: payment.orderId,
        },
      });
    for (const line of payment.order.items) {
      if (!line.productId) continue;
      const product = await tx.product.updateMany({
        where: { id: line.productId, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (product.count === 0) {
        shortages.push(line.productName);
        await recordShortage(line.productId, line.variantId);
        continue;
      }
      if (line.variantId) {
        const variant = await tx.productVariant.updateMany({
          where: { id: line.variantId, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (variant.count === 0) {
          await tx.product.update({
            where: { id: line.productId },
            data: { stock: { increment: line.quantity } },
          });
          shortages.push(line.productName);
          await recordShortage(line.productId, line.variantId);
          continue;
        }
      }
      await tx.inventoryLedger.create({
        data: {
          productId: line.productId,
          variantId: line.variantId,
          change: -line.quantity,
          type: "SALE",
          note: "Payment confirmed",
          orderId: payment.orderId,
        },
      });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "PAID" },
    });
    await tx.orderTimeline.create({
      data: {
        orderId: payment.orderId,
        status: "PAID",
        note:
          options?.note ??
          (options?.transactionId
            ? `Payment confirmed via Viva.com (${options.transactionId})`
            : "Payment confirmed via Viva.com"),
      },
    });
    if (shortages.length > 0) {
      const warning = `Stock shortage, refund or restock needed: ${shortages.join(", ")}`;
      console.error("[checkout] paid order short on stock", {
        orderId: payment.orderId,
        shortages,
      });
      await tx.orderTimeline.create({
        data: { orderId: payment.orderId, status: "PAID", note: warning },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          notes: [payment.order.notes, `⚠ ${warning}`].filter(Boolean).join(" · "),
        },
      });
    }

    const order = await tx.order.findUniqueOrThrow({
      where: { id: payment.orderId },
    });
    return { order, newlyPaid: true };
  });
}

/** Statuses an order can't leave: the stock and coupon have been released. */
export const FINAL_ORDER_STATUSES: OrderStatus[] = ["CANCELLED", "REFUNDED"];
const UNSHIPPED_ORDER_STATUSES: OrderStatus[] = ["PENDING", "PAID", "PROCESSING"];

/**
 * Stock this order still holds, per product/variant: what its SALE ledger rows
 * took minus what was already given back. Lines that were short at payment time
 * have no SALE row, so they're never "returned". Orders placed before ledger
 * rows were linked fall back to "every line, if stock was committed".
 */
async function stockHeldByOrder(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    paymentStatus: string;
    payment: { method: string | null } | null;
    items: { productId: string | null; variantId: string | null; quantity: number }[];
  }
) {
  const rows = await tx.inventoryLedger.findMany({
    where: { orderId: order.id, type: { in: ["SALE", "RETURN"] } },
    select: { productId: true, variantId: true, change: true },
  });

  const held = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
  const add = (productId: string, variantId: string | null, quantity: number) => {
    const key = `${productId}:${variantId ?? ""}`;
    const current = held.get(key) ?? { productId, variantId, quantity: 0 };
    current.quantity += quantity;
    held.set(key, current);
  };

  if (rows.length > 0) {
    for (const row of rows) add(row.productId, row.variantId, -row.change);
  } else if (order.payment?.method === "cod" || order.paymentStatus === "PAID") {
    for (const line of order.items) {
      if (line.productId) add(line.productId, line.variantId, line.quantity);
    }
  }
  return [...held.values()].filter((h) => h.quantity > 0);
}

/**
 * Cancelling (or refunding) an order returns what it was holding: the stock it
 * actually took and the reserved coupon use. A refund of an order that already
 * left the store doesn't restock (the goods are with the customer). Idempotent.
 */
export async function cancelOrderAndRelease(
  orderId: string,
  note: string | null,
  target: "CANCELLED" | "REFUNDED" = "CANCELLED"
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true, payment: true },
    });
    if (!order || FINAL_ORDER_STATUSES.includes(order.status)) return false;

    const refundPayment = target === "REFUNDED" && order.paymentStatus === "PAID";
    // Claim on the status we read, so two concurrent releases can't both run.
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data:
        target === "CANCELLED"
          ? { status: "CANCELLED", cancelledAt: new Date() }
          : { status: "REFUNDED", ...(refundPayment ? { paymentStatus: "REFUNDED" } : {}) },
    });
    if (claimed.count === 0) return false;

    if (refundPayment && order.payment) {
      await tx.payment.update({
        where: { id: order.payment.id },
        data: { status: "REFUNDED" },
      });
    }

    const restock =
      target === "CANCELLED" || UNSHIPPED_ORDER_STATUSES.includes(order.status);
    if (restock) {
      const label = target === "CANCELLED" ? "cancelled" : "refunded";
      for (const held of await stockHeldByOrder(tx, order)) {
        await tx.product.updateMany({
          where: { id: held.productId },
          data: { stock: { increment: held.quantity } },
        });
        if (held.variantId) {
          await tx.productVariant.updateMany({
            where: { id: held.variantId },
            data: { stock: { increment: held.quantity } },
          });
        }
        await tx.inventoryLedger.create({
          data: {
            productId: held.productId,
            variantId: held.variantId,
            change: held.quantity,
            type: "RETURN",
            note: `Order ${order.orderNumber} ${label}`,
            orderId,
          },
        });
      }
    }

    // An unpaid card order never used its coupon (it's counted at payment).
    const couponUsed =
      order.payment?.method !== "card" || order.paymentStatus === "PAID";
    if (order.couponCode && couponUsed) {
      await tx.coupon.updateMany({
        where: { code: order.couponCode, usageCount: { gt: 0 } },
        data: { usageCount: { decrement: 1 } },
      });
    }

    await tx.orderTimeline.create({
      data: {
        orderId,
        status: target,
        note:
          note ??
          (target === "REFUNDED" && !restock
            ? "Refunded after shipping: stock not restored automatically"
            : null),
      },
    });
    return true;
  });
}

/** @deprecated use markOrderPaidByProviderId */
export async function markOrderPaidByPaymentIntent(paymentIntentId: string) {
  return markOrderPaidByProviderId(paymentIntentId, {
    note: "Payment confirmed via Viva.com",
  });
}
