import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { auth } from "@/lib/auth";
import type { Dictionary, Locale } from "@/lib/i18n/types";
import type { PublicReview, ReviewSummary } from "@/server/repositories/review.repository";
import { findOwnReview } from "@/server/repositories/review.repository";
import { Stars } from "./stars";
import { ReviewForm } from "./review-form";

type Props = {
  productId: string;
  productSlug: string;
  summary: ReviewSummary;
  reviews: PublicReview[];
  dict: Dictionary;
  locale: Locale;
};

export function reviewCountLabel(count: number, dict: Dictionary) {
  return count === 1
    ? dict.product.reviewsCountOne
    : dict.product.reviewsCount.replace("{count}", String(count));
}

/** Customer reviews on the product page: summary, write box and the list. */
export async function ProductReviews({
  productId,
  productSlug,
  summary,
  reviews,
  dict,
  locale,
}: Props) {
  const p = dict.product;
  const session = await auth();
  const userId = session?.user?.id;
  const own = userId ? await findOwnReview(productId, userId) : null;
  const dateFmt = new Intl.DateTimeFormat(locale === "el" ? "el-GR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <section id="reviews" className="container-page mt-16 scroll-mt-28 lg:mt-24">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-coral">
            {p.reviewsEyebrow}
          </p>
          <h2 className="mt-3 font-serif text-[2rem] leading-[1.1] tracking-tight text-ink sm:text-[2.5rem]">
            {p.reviewsTitle}
          </h2>

          <div className="mt-6 rounded-2xl bg-white/70 p-6 ring-1 ring-oak/35">
            {summary.count > 0 ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="text-[2.75rem] font-semibold leading-none tabular-nums text-ink">
                    {summary.average.toFixed(1)}
                  </span>
                  <div className="pb-1">
                    <Stars
                      rating={summary.average}
                      label={p.starsOutOf5.replace("{rating}", summary.average.toFixed(1))}
                    />
                    <p className="mt-1 text-xs text-ink-muted">
                      {reviewCountLabel(summary.count, dict)}
                    </p>
                  </div>
                </div>
                <ul className="mt-5 space-y-1.5">
                  {summary.distribution.map((n, i) => {
                    const stars = 5 - i;
                    return (
                      <li key={stars} className="flex items-center gap-3 text-xs text-ink-muted">
                        <span className="w-3 tabular-nums">{stars}</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-oak-soft">
                          <span
                            className="block h-full rounded-full bg-coral"
                            style={{ width: `${summary.count ? (n / summary.count) * 100 : 0}%` }}
                          />
                        </span>
                        <span className="w-6 text-right tabular-nums">{n}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-ink-muted">{p.firstReview}</p>
            )}

            <div className="mt-6 border-t border-oak/30 pt-5">
              {own?.status === "PENDING" ? (
                <p className="mb-3 text-xs text-ink-muted">{p.reviewPending}</p>
              ) : null}
              {userId ? (
                <ReviewForm productId={productId} initial={own} hasReview={Boolean(own)} />
              ) : (
                <Link
                  href={`/login?callbackUrl=${encodeURIComponent(`/product/${productSlug}`)}`}
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-oak/70 bg-white/60 px-5 text-center text-[14px] font-medium text-ink transition-colors hover:border-ink"
                >
                  {p.signInToReview}
                </Link>
              )}
            </div>
          </div>
        </div>

        {reviews.length > 0 ? (
          <ul className="divide-y divide-oak/30">
            {reviews.map((r) => (
              <li key={r.id} className="py-6 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars
                    rating={r.rating}
                    size="h-3.5 w-3.5"
                    label={p.starsOutOf5.replace("{rating}", String(r.rating))}
                  />
                  <span className="text-[13px] font-medium text-ink">
                    {r.author || p.anonymousReviewer}
                  </span>
                  {r.verifiedPurchase ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sage/15 px-2 py-0.5 text-[11px] text-sage-dark">
                      <BadgeCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                      {p.verifiedPurchase}
                    </span>
                  ) : null}
                  <time
                    dateTime={r.createdAt}
                    className="ml-auto text-xs text-ink-muted"
                  >
                    {dateFmt.format(new Date(r.createdAt))}
                  </time>
                </div>
                {r.title ? (
                  <h3 className="mt-3 font-serif text-[1.2rem] leading-snug text-ink">{r.title}</h3>
                ) : null}
                {r.comment ? (
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-[1.75] text-ink-muted">
                    {r.comment}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
