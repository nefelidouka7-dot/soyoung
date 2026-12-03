import { unstable_cache } from "next/cache";
import { prisma } from "@/db/prisma";
import { STOREFRONT_CACHE } from "@/lib/storefront-cache";

export type ReviewSummary = {
  /** Average of approved ratings, one decimal; 0 when there are none. */
  average: number;
  count: number;
  /** Approved reviews per star, from 5 stars down to 1. */
  distribution: [number, number, number, number, number];
};

export type PublicReview = {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  verifiedPurchase: boolean;
  /** ISO date. */
  createdAt: string;
  author: string;
};

/** First name only: reviews are public, emails and surnames never are. */
function displayName(user: { firstName: string | null; name: string | null }) {
  const first = user.firstName?.trim() || user.name?.trim().split(/\s+/)[0];
  return first || null;
}

async function getProductReviewsUncached(productId: string, take = 20) {
  const where = { productId, status: "APPROVED" as const };
  const [agg, groups, rows] = await Promise.all([
    prisma.review.aggregate({ where, _avg: { rating: true }, _count: true }),
    prisma.review.groupBy({ by: ["rating"], where, _count: true }),
    prisma.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        rating: true,
        title: true,
        comment: true,
        verifiedPurchase: true,
        createdAt: true,
        user: { select: { firstName: true, name: true } },
      },
    }),
  ]);

  const count = (rating: number) => groups.find((g) => g.rating === rating)?._count ?? 0;
  const summary: ReviewSummary = {
    average: Math.round((agg._avg.rating ?? 0) * 10) / 10,
    count: agg._count,
    distribution: [count(5), count(4), count(3), count(2), count(1)],
  };
  const reviews: PublicReview[] = rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    verifiedPurchase: r.verifiedPurchase,
    createdAt: r.createdAt.toISOString(),
    author: displayName(r.user) ?? "",
  }));
  return { summary, reviews };
}

/** Approved reviews of a product: the summary and the latest ones. */
export const getProductReviews = unstable_cache(
  getProductReviewsUncached,
  ["getProductReviews"],
  STOREFRONT_CACHE
);

/** The signed-in customer's own review of a product, whatever its status. */
export async function findOwnReview(productId: string, userId: string) {
  return prisma.review.findUnique({
    where: { productId_userId: { productId, userId } },
    select: { rating: true, title: true, comment: true, status: true },
  });
}
