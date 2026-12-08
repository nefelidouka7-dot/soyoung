"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/db/prisma";
import { requireAdmin } from "@/lib/admin";
import { STOREFRONT_TAG } from "@/lib/storefront-cache";
import { diffFields, logActivity } from "@/lib/admin-activity";

export type GoogleReviewActionState = { error?: string; success?: string };

const schema = z.object({
  author: z.string().trim().min(1, "Γράψε το όνομα του πελάτη.").max(80),
  rating: z.coerce.number().int().min(1).max(5),
  text: z
    .string()
    .trim()
    .min(5, "Επικόλλησε το κείμενο της κριτικής.")
    .max(3000, "Η κριτική είναι πολύ μεγάλη (έως 3000 χαρακτήρες)."),
  reviewedAt: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}(-\d{2})?)?$/, "Η ημερομηνία δεν είναι σωστή."),
});

function parse(formData: FormData) {
  const parsed = schema.safeParse({
    author: formData.get("author"),
    rating: formData.get("rating"),
    text: formData.get("text"),
    reviewedAt: formData.get("reviewedAt") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Έλεγξε τα πεδία." } as const;
  }
  const { reviewedAt, ...rest } = parsed.data;
  // A month input sends "2026-11"; keep it as the 1st of that month, at noon UTC
  // so no time zone can push it into the previous month.
  const date = reviewedAt
    ? new Date(`${reviewedAt.length === 7 ? `${reviewedAt}-01` : reviewedAt}T12:00:00Z`)
    : null;
  return { data: { ...rest, reviewedAt: date } } as const;
}

function refresh() {
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/google-reviews");
}

const shortText = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);
const monthLabel = (d: Date | null) =>
  d ? d.toLocaleDateString("el-GR", { month: "long", year: "numeric", timeZone: "UTC" }) : "—";

function snapshot(r: { author: string; rating: number; text: string; reviewedAt: Date | null }) {
  return {
    author: r.author,
    rating: `${r.rating}★`,
    text: shortText(r.text),
    reviewedAt: monthLabel(r.reviewedAt),
  };
}

export async function createGoogleReview(
  _prev: GoogleReviewActionState,
  formData: FormData
): Promise<GoogleReviewActionState> {
  const session = await requireAdmin();
  const result = parse(formData);
  if ("error" in result) return { error: result.error };

  const review = await prisma.googleReview.create({ data: result.data });
  await logActivity(session, {
    action: "create",
    entity: "googleReview",
    entityId: review.id,
    label: `${review.author} · ${review.rating}★`,
    summary: `Πρόσθεσε κριτική Google: «${shortText(review.text)}»`,
  });
  refresh();
  return { success: `Η κριτική του/της ${review.author} προστέθηκε στην αρχική.` };
}

export async function updateGoogleReview(
  id: string,
  _prev: GoogleReviewActionState,
  formData: FormData
): Promise<GoogleReviewActionState> {
  const session = await requireAdmin();
  const result = parse(formData);
  if ("error" in result) return { error: result.error };

  const before = await prisma.googleReview.findUnique({ where: { id } });
  if (!before) return { error: "Η κριτική δεν βρέθηκε." };
  const after = await prisma.googleReview.update({ where: { id }, data: result.data });

  await logActivity(session, {
    action: "update",
    entity: "googleReview",
    entityId: id,
    label: `${after.author} · ${after.rating}★`,
    summary: "Άλλαξε την κριτική Google",
    changes: diffFields(
      snapshot(before),
      snapshot(after),
      { author: "Όνομα", rating: "Αστέρια", text: "Κείμενο", reviewedAt: "Ημερομηνία" }
    ),
  });
  refresh();
  return { success: "Οι αλλαγές αποθηκεύτηκαν." };
}

export async function toggleGoogleReview(id: string, active: boolean) {
  const session = await requireAdmin();
  const review = await prisma.googleReview.update({ where: { id }, data: { active } });
  await logActivity(session, {
    action: active ? "show" : "hide",
    entity: "googleReview",
    entityId: id,
    label: `${review.author} · ${review.rating}★`,
    summary: active ? "Εμφάνισε στην αρχική την κριτική Google" : "Έκρυψε από την αρχική την κριτική Google",
  });
  refresh();
}

export async function deleteGoogleReview(id: string) {
  const session = await requireAdmin();
  const review = await prisma.googleReview.delete({ where: { id } });
  await logActivity(session, {
    action: "delete",
    entity: "googleReview",
    entityId: id,
    label: `${review.author} · ${review.rating}★`,
    summary: `Διέγραψε την κριτική Google: «${shortText(review.text)}»`,
  });
  refresh();
}
