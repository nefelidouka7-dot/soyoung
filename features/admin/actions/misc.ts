"use server";

import { revalidatePath, updateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/storefront-cache";
import { z } from "zod";
import { Prisma, ReviewStatus } from "@prisma/client";
import { prisma } from "@/db/prisma";
import {
  requireAdmin,
  parseStoreDateTime,
  OPERATIONS_ROLES,
  OWNER_ROLES,
} from "@/lib/admin";
import {
  getStoreSettings,
  saveStoreSettings,
} from "@/server/repositories/store-settings.repository";
import { diffFields, euro, logActivity } from "@/lib/admin-activity";
import { GA_MEASUREMENT_ID_PATTERN } from "@/lib/analytics";
import {
  getOrderNotificationEmails,
  parseEmailList,
  saveOrderNotificationEmails,
  saveProductReviewsEnabled,
} from "@/server/repositories/shop-options.repository";

async function reviewLabel(id: string) {
  const r = await prisma.review.findUnique({
    where: { id },
    select: {
      rating: true,
      product: { select: { name: true } },
      user: { select: { name: true, email: true } },
    },
  });
  return r
    ? `${r.product.name} · ${r.rating}★ από ${r.user.name ?? r.user.email}`
    : null;
}

/** Show or hide every product review (stars, list, form) in the shop. */
export async function setProductReviewsVisible(visible: boolean) {
  const session = await requireAdmin();
  await saveProductReviewsEnabled(visible);
  await logActivity(session, {
    action: "update",
    entity: "review",
    label: "Αξιολογήσεις προϊόντων",
    summary: visible
      ? "Εμφάνισε τις αξιολογήσεις προϊόντων στο shop"
      : "Έκρυψε τις αξιολογήσεις προϊόντων από το shop",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/reviews");
}

export async function approveReview(id: string) {
  const session = await requireAdmin();
  await prisma.review.update({
    where: { id },
    data: { status: "APPROVED" satisfies ReviewStatus },
  });
  await logActivity(session, {
    action: "approve",
    entity: "review",
    entityId: id,
    label: await reviewLabel(id),
    summary: "Ενέκρινε την αξιολόγηση",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/reviews");
}

export async function hideReview(id: string) {
  const session = await requireAdmin();
  await prisma.review.update({
    where: { id },
    data: { status: "HIDDEN" satisfies ReviewStatus },
  });
  await logActivity(session, {
    action: "hide",
    entity: "review",
    entityId: id,
    label: await reviewLabel(id),
    summary: "Έκρυψε την αξιολόγηση",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/reviews");
}

export async function deleteReview(id: string) {
  const session = await requireAdmin();
  const label = await reviewLabel(id);
  await prisma.review.delete({ where: { id } });
  await logActivity(session, {
    action: "delete",
    entity: "review",
    entityId: id,
    label,
    summary: "Διέγραψε την αξιολόγηση",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/reviews");
}

const couponSchema = z.object({
  code: z.string().trim().min(1),
  type: z.enum(["PERCENTAGE", "FIXED"]),
  value: z.coerce.number().positive(),
  minOrder: z.union([z.coerce.number().nonnegative(), z.literal("")]).optional(),
  maxDiscount: z
    .union([z.coerce.number().nonnegative(), z.literal("")])
    .optional(),
  usageLimit: z.union([z.coerce.number().int().positive(), z.literal("")]).optional(),
  startsAt: z.string().optional(),
  expiresAt: z.string().optional(),
  active: z.boolean().optional(),
});

export type CouponActionState = { error?: string; success?: string };

function optionalNumber(value: FormDataEntryValue | null) {
  if (value == null) return "";
  const s = String(value).trim();
  return s === "" ? "" : s;
}

export async function createCoupon(
  _prev: CouponActionState,
  formData: FormData
): Promise<CouponActionState> {
  const session = await requireAdmin(OPERATIONS_ROLES);
  const parsed = couponSchema.safeParse({
    code: formData.get("code"),
    type: formData.get("type"),
    value: formData.get("value"),
    minOrder: optionalNumber(formData.get("minOrder")),
    maxDiscount: optionalNumber(formData.get("maxDiscount")),
    usageLimit: optionalNumber(formData.get("usageLimit")),
    startsAt: formData.get("startsAt") || undefined,
    expiresAt: formData.get("expiresAt") || undefined,
    active: formData.get("active") === "on" || formData.get("active") === "true",
  });
  if (!parsed.success) return { error: "Έλεγξε τα πεδία του coupon." };

  const {
    code,
    type,
    value,
    minOrder,
    maxDiscount,
    usageLimit,
    startsAt,
    expiresAt,
    active,
  } = parsed.data;

  if (type === "PERCENTAGE" && value > 100) {
    return { error: "Το ποσοστό δεν μπορεί να ξεπερνά το 100." };
  }

  const startsAtDate = startsAt ? parseStoreDateTime(startsAt) : null;
  const expiresAtDate = expiresAt ? parseStoreDateTime(expiresAt) : null;
  if ((startsAt && !startsAtDate) || (expiresAt && !expiresAtDate)) {
    return { error: "Μη έγκυρη ημερομηνία." };
  }
  if (expiresAtDate && expiresAtDate <= new Date()) {
    return { error: "Η ημερομηνία λήξης έχει ήδη περάσει." };
  }
  if (startsAtDate && expiresAtDate && startsAtDate >= expiresAtDate) {
    return { error: "Η έναρξη πρέπει να είναι πριν από τη λήξη." };
  }

  let couponId: string;
  try {
    const coupon = await prisma.coupon.create({
      data: {
        code: code.trim().toUpperCase(),
        type,
        value,
        minOrderAmount:
          minOrder === "" || minOrder == null ? null : minOrder,
        maxDiscount:
          maxDiscount === "" || maxDiscount == null ? null : maxDiscount,
        usageLimit: usageLimit === "" || usageLimit == null ? null : usageLimit,
        startsAt: startsAtDate,
        expiresAt: expiresAtDate,
        active: active !== false,
      },
    });
    couponId = coupon.id;
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { error: "Υπάρχει ήδη coupon με αυτόν τον κωδικό." };
    }
    console.error("[admin] createCoupon failed", e);
    return { error: "Αποτυχία δημιουργίας coupon. Έλεγξε τα ποσά και δοκίμασε ξανά." };
  }

  const couponCode = code.trim().toUpperCase();
  await logActivity(session, {
    action: "create",
    entity: "coupon",
    entityId: couponId,
    label: couponCode,
    summary: `Δημιούργησε το κουπόνι ${couponCode} (${type === "PERCENTAGE" ? `${value}%` : euro(value)})`,
  });

  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/discounts");
  return { success: `Το coupon ${code.trim().toUpperCase()} δημιουργήθηκε.` };
}

export async function toggleCoupon(id: string, active: boolean) {
  const session = await requireAdmin(OPERATIONS_ROLES);
  const coupon = await prisma.coupon.update({
    where: { id },
    data: { active },
    select: { code: true },
  });
  await logActivity(session, {
    action: "toggle",
    entity: "coupon",
    entityId: id,
    label: coupon.code,
    summary: active ? "Ενεργοποίησε το κουπόνι" : "Απενεργοποίησε το κουπόνι",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/discounts");
}

export async function deleteCoupon(id: string) {
  const session = await requireAdmin(OPERATIONS_ROLES);
  const coupon = await prisma.coupon.delete({
    where: { id },
    select: { code: true },
  });
  await logActivity(session, {
    action: "delete",
    entity: "coupon",
    entityId: id,
    label: coupon.code,
    summary: "Διέγραψε το κουπόνι",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/discounts");
}

export type StockActionState = {
  error?: string;
  success?: string;
  stock?: number;
  previousStock?: number;
  appliedDelta?: number;
};

export async function adjustStock(
  productId: string,
  _prev: StockActionState,
  formData: FormData
): Promise<StockActionState> {
  const session = await requireAdmin(OPERATIONS_ROLES);
  const raw = String(formData.get("delta") ?? "").trim();
  const delta = Number(raw);
  if (!raw || !Number.isInteger(delta) || delta === 0) {
    return { error: "Βάλε ακέραιο αριθμό διαφορετικό από το 0 (π.χ. +5 ή −2)." };
  }

  const note = String(formData.get("note") ?? "").trim() || null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Lock the row: a checkout decrementing stock between our read and write
      // would otherwise be overwritten by the absolute value computed here.
      const [product] = await tx.$queryRaw<{ name: string; stock: number }[]>`
        SELECT "name", "stock" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      if (!product) return { error: "Το προϊόν δεν βρέθηκε." } as const;

      const previousStock = product.stock;
      const next = Math.max(0, previousStock + delta);
      const appliedDelta = next - previousStock;

      if (appliedDelta === 0) {
        return {
          error: "Το stock είναι ήδη 0 — δεν μπορεί να μειωθεί άλλο.",
          stock: previousStock,
          previousStock,
        } as const;
      }

      await tx.product.update({
        where: { id: productId },
        data: { stock: { increment: appliedDelta } },
      });
      await tx.inventoryLedger.create({
        data: {
          productId,
          change: appliedDelta,
          type: appliedDelta > 0 ? "RESTOCK" : "ADJUSTMENT",
          note,
        },
      });

      const sign = appliedDelta > 0 ? "+" : "";
      return {
        name: product.name,
        success: `${product.name}: ${previousStock} → ${next} (${sign}${appliedDelta})`,
        stock: next,
        previousStock,
        appliedDelta,
      } as const;
    });

    if ("error" in result && result.error) {
      return result;
    }

    const { name, ...state } = result;
    const sign = state.appliedDelta > 0 ? "+" : "";
    await logActivity(session, {
      action: "stock",
      entity: "product",
      entityId: productId,
      label: name,
      summary: `Άλλαξε το απόθεμα ${sign}${state.appliedDelta}${note ? ` (σημείωση: ${note})` : ""}`,
      changes: [
        { field: "Απόθεμα", from: String(state.previousStock), to: String(state.stock) },
      ],
    });

    updateTag(STOREFRONT_TAG);
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/products");
    return state;
  } catch {
    return { error: "Κάτι πήγε στραβά. Δοκίμασε ξανά." };
  }
}

export type SettingActionState = { error?: string; success?: string };

export async function saveStoreCommerceSettings(
  _prev: SettingActionState,
  formData: FormData
): Promise<SettingActionState> {
  const session = await requireAdmin(OWNER_ROLES);

  const freeShippingThreshold = Number(formData.get("freeShippingThreshold"));
  const standardShippingFee = Number(formData.get("standardShippingFee"));
  const codFee = Number(formData.get("codFee"));
  const boxnowFee = Number(formData.get("boxnowFee"));
  const boxnowPartnerId = String(formData.get("boxnowPartnerId") ?? "").trim();
  const gaMeasurementId = String(formData.get("gaMeasurementId") ?? "").trim().toUpperCase();
  if (gaMeasurementId && !GA_MEASUREMENT_ID_PATTERN.test(gaMeasurementId)) {
    return {
      error: "Το Measurement ID του Google Analytics μοιάζει με G-AB12CD34EF (ξεκινά με G-).",
    };
  }
  if (boxnowPartnerId && !/^\d{1,12}$/.test(boxnowPartnerId)) {
    return { error: "Το BOX NOW Partner ID είναι αριθμός (μόνο ψηφία)." };
  }

  if (
    ![freeShippingThreshold, standardShippingFee, codFee, boxnowFee].every(
      (n) => Number.isFinite(n) && n >= 0
    )
  ) {
    return { error: "Έλεγξε τα ποσά — πρέπει να είναι αριθμοί ≥ 0." };
  }

  const pickup = {
    name: String(formData.get("pickupName") ?? "").trim(),
    line1: String(formData.get("pickupLine1") ?? "").trim(),
    line2: String(formData.get("pickupLine2") ?? "").trim() || null,
    city: String(formData.get("pickupCity") ?? "").trim(),
    postalCode: String(formData.get("pickupPostalCode") ?? "").trim(),
    country: String(formData.get("pickupCountry") ?? "GR").trim() || "GR",
    phone: String(formData.get("pickupPhone") ?? "").trim(),
  };

  if (!pickup.name || !pickup.line1 || !pickup.city || !pickup.postalCode || !pickup.phone) {
    return {
      error: "Συμπλήρωσε όνομα καταστήματος, διεύθυνση, πόλη, ΤΚ και τηλέφωνο.",
    };
  }

  const business = {
    email: String(formData.get("businessEmail") ?? "").trim(),
    legalName: String(formData.get("businessLegalName") ?? "").trim(),
    vatNumber: String(formData.get("businessVatNumber") ?? "").trim(),
    taxOffice: String(formData.get("businessTaxOffice") ?? "").trim(),
    gemi: String(formData.get("businessGemi") ?? "").trim(),
  };
  if (business.email && !z.email().safeParse(business.email).success) {
    return { error: "Το email της επιχείρησης δεν είναι έγκυρο." };
  }
  const orderEmails = parseEmailList(String(formData.get("orderNotificationEmails") ?? ""));
  if (!orderEmails) {
    return { error: "Ένα από τα email ειδοποιήσεων παραγγελιών δεν είναι έγκυρο." };
  }
  const previousOrderEmails = await getOrderNotificationEmails();
  await saveOrderNotificationEmails(orderEmails);

  const current = await getStoreSettings();

  const boxnow = { partnerId: boxnowPartnerId, fee: boxnowFee };
  await saveStoreSettings({
    ...current,
    freeShippingThreshold,
    standardShippingFee,
    codFee,
    pickup,
    business,
    boxnow,
    gaMeasurementId,
  });

  const flat = (s: typeof current) => ({
    freeShippingThreshold: s.freeShippingThreshold,
    standardShippingFee: s.standardShippingFee,
    codFee: s.codFee,
    pickup: [s.pickup.name, s.pickup.line1, s.pickup.line2, s.pickup.postalCode, s.pickup.city]
      .filter(Boolean)
      .join(", "),
    pickupPhone: s.pickup.phone,
    boxnowPartnerId: s.boxnow.partnerId,
    boxnowFee: s.boxnow.fee,
    gaMeasurementId: s.gaMeasurementId,
    businessEmail: s.business.email,
    legalName: s.business.legalName,
    vatNumber: s.business.vatNumber,
    taxOffice: s.business.taxOffice,
    gemi: s.business.gemi,
  });
  const notifyChange =
    previousOrderEmails.join(", ") !== orderEmails.join(", ")
      ? [
          {
            field: "Email ειδοποιήσεων παραγγελιών",
            from: previousOrderEmails.join(", ") || "—",
            to: orderEmails.join(", ") || "—",
          },
        ]
      : [];
  const money = new Set(["freeShippingThreshold", "standardShippingFee", "codFee", "boxnowFee"]);
  await logActivity(session, {
    action: "update",
    entity: "settings",
    label: "Ρυθμίσεις καταστήματος",
    summary: "Άλλαξε τις ρυθμίσεις καταστήματος",
    changes: [
      ...diffFields(
      flat(current),
      flat({
        ...current,
        freeShippingThreshold,
        standardShippingFee,
        codFee,
        pickup,
        business,
        boxnow,
        gaMeasurementId,
      }),
      {
        freeShippingThreshold: "Δωρεάν μεταφορικά από",
        standardShippingFee: "Μεταφορικά",
        codFee: "Χρέωση αντικαταβολής",
        boxnowPartnerId: "BOX NOW Partner ID",
        boxnowFee: "Κόστος BOX NOW",
        gaMeasurementId: "Google Analytics ID",
        pickup: "Διεύθυνση παραλαβής",
        pickupPhone: "Τηλέφωνο καταστήματος",
        businessEmail: "Email επιχείρησης",
        legalName: "Επωνυμία",
        vatNumber: "ΑΦΜ",
        taxOffice: "ΔΟΥ",
        gemi: "ΓΕΜΗ",
      },
      (key, value) => (money.has(key) ? euro(value) : String(value ?? "") || "—")
    ),
      ...notifyChange,
    ],
  });

  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/settings");
  revalidatePath("/contact");
  revalidatePath("/");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  return { success: "Οι ρυθμίσεις αποθηκεύτηκαν και ισχύουν στο shop." };
}
