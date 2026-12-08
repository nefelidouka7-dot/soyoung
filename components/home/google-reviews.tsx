import { ArrowUpRight } from "lucide-react";
import { GOOGLE_REVIEWS_URL } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";

export type HomeGoogleReview = {
  id: string;
  author: string;
  rating: number;
  text: string;
  reviewedAt: string | null;
};

type Props = {
  locale: Locale;
  headline: string;
  sourceLabel: string;
  allLabel: string;
  reviews: HomeGoogleReview[];
};

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.24 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

/** Real reviews from the store's Google listing, added in Admin → Κριτικές Google. */
export function GoogleReviews({ locale, headline, sourceLabel, allLabel, reviews }: Props) {
  if (reviews.length === 0) return null;

  const formatMonth = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "el" ? "el-GR" : "en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <section className="border-y border-oak/20 bg-bg py-20 lg:py-28">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-serif text-[1.85rem] leading-tight tracking-tight text-ink sm:text-[2.35rem]">
            {headline}
          </h2>
        </div>

        <ul className="mt-12 grid gap-10 md:grid-cols-3 md:gap-x-8 md:gap-y-12 lg:gap-x-10">
          {reviews.map((review) => (
            <li key={review.id} className="flex flex-col">
              <div className="flex gap-1" aria-label={`${review.rating}/5`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <span
                    key={i}
                    className={i < review.rating ? "text-coral" : "text-oak/40"}
                    aria-hidden
                  >
                    ★
                  </span>
                ))}
              </div>

              <blockquote className="mt-4 flex-1">
                <p className="line-clamp-[8] whitespace-pre-line text-[15px] leading-[1.75] text-ink-muted">
                  {review.text}
                </p>
              </blockquote>

              <div className="mt-5 flex items-center justify-between gap-3">
                <p className="min-w-0 text-[12px] font-medium uppercase tracking-[0.08em] text-ink">
                  — {review.author}
                  {review.reviewedAt ? (
                    <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-ink-muted">
                      {formatMonth(review.reviewedAt)}
                    </span>
                  ) : null}
                </p>
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-ink-muted"
                  title={sourceLabel}
                >
                  <GoogleMark className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">{sourceLabel}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-14 text-center">
          <a
            href={GOOGLE_REVIEWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 border border-ink/80 px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-500 hover:bg-ink hover:text-bg"
          >
            <GoogleMark className="h-4 w-4" />
            {allLabel}
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden
            />
          </a>
        </div>
      </div>
    </section>
  );
}
