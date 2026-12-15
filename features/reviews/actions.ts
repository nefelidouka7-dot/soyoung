"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { getServerDictionary } from "@/lib/i18n/server";
import { getProductReviewsEnabled } from "@/server/repositories/shop-options.repository";

export type ReviewFormState = { ok?: boolean; error?: string };

const schema = z.object({
  productId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(10).max(2000),
});

/**
 * A signed-in customer writes (or rewrites) their review of a product. It
 * goes to the admin for approval first; "verified purchase" is set when the
 * customer has a non-cancelled order with the product.
 */
export async function submitReview(
  _prev: ReviewFormState,
  formData: FormData
): Promise<ReviewFormState> {
  const dict = await getServerDictionary();
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: dict.product.reviewSignInFirst };
  if (!(await getProductReviewsEnabled())) return { error: dict.product.reviewFailed };

  const ip = clientIpFromHeaders(await headers());
  if (!rateLimit(`review:${userId}:${ip}`, 5, 10 * 60_000).ok) {
    return { error: dict.product.reviewTooMany };
  }

  const parsed = schema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    title: formData.get("title") || undefined,
    comment: formData.get("comment"),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      error: field === "rating" ? dict.product.reviewPickRating : dict.product.reviewTooShort,
    };
  }
  const { productId, rating, title, comment } = parsed.data;

  const product = await prisma.product.findFirst({
    where: { id: productId, status: "ACTIVE" },
    select: { slug: true },
  });
  if (!product) return { error: dict.product.reviewFailed };

  const bought = await prisma.order.findFirst({
    where: {
      userId,
      status: { notIn: ["CANCELLED", "REFUNDED"] },
      items: { some: { productId } },
    },
    select: { id: true },
  });

  const data = {
    rating,
    title: title || null,
    comment,
    status: "PENDING" as const,
    verifiedPurchase: Boolean(bought),
  };
  await prisma.review.upsert({
    where: { productId_userId: { productId, userId } },
    create: { productId, userId, ...data },
    update: data,
  });

  revalidatePath(`/product/${product.slug}`);
  revalidatePath("/admin/reviews");
  return { ok: true };
}
