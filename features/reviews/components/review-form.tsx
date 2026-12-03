"use client";

import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitReview, type ReviewFormState } from "@/features/reviews/actions";
import { useTranslation } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

type Props = {
  productId: string;
  initial?: { rating: number; title: string | null; comment: string | null } | null;
  /** The customer already has a review: the button reads "edit". */
  hasReview: boolean;
};

const fieldClass =
  "w-full rounded-xl border border-oak/50 bg-white/80 px-4 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/50";

export function ReviewForm({ productId, initial, hasReview }: Props) {
  const { dict } = useTranslation();
  const p = dict.product;
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(
    submitReview,
    {}
  );

  if (state.ok) {
    return (
      <p className="rounded-2xl bg-sage/15 px-4 py-3.5 text-sm text-sage-dark" role="status">
        {p.reviewThanks}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-12 w-full items-center justify-center rounded-full border border-ink bg-ink px-6 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-ink/85"
      >
        {hasReview ? p.editReview : p.writeReview}
      </button>
    );
  }

  const shown = hover || rating;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating || ""} />

      <fieldset>
        <legend className="text-sm text-ink">{p.yourRating}</legend>
        <div className="mt-2 flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              aria-label={p.starsOutOf5.replace("{rating}", String(n))}
              aria-pressed={rating === n}
              className="rounded-full p-1 transition-transform hover:scale-110"
            >
              <Star
                className={cn(
                  "h-7 w-7",
                  n <= shown ? "fill-coral text-coral" : "text-oak"
                )}
                strokeWidth={1.5}
              />
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="review-title" className="text-sm text-ink">
          {p.reviewTitleLabel}
        </label>
        <input
          id="review-title"
          name="title"
          maxLength={120}
          defaultValue={initial?.title ?? ""}
          className={cn(fieldClass, "mt-1.5 h-12")}
        />
      </div>

      <div>
        <label htmlFor="review-comment" className="text-sm text-ink">
          {p.reviewCommentLabel}
        </label>
        <textarea
          id="review-comment"
          name="comment"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          defaultValue={initial?.comment ?? ""}
          placeholder={p.reviewCommentHint}
          className={cn(fieldClass, "mt-1.5 resize-y py-3")}
        />
      </div>

      {state.error ? (
        <p className="text-sm text-coral-dark" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-11 rounded-full px-5 text-[13px] text-ink-muted transition-colors hover:bg-oak-soft/60 hover:text-ink"
        >
          {p.reviewCancel}
        </button>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-coral px-6 text-[12px] font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_-18px_rgba(217,119,87,0.9)] transition-colors hover:bg-coral-dark disabled:opacity-60"
        >
          {pending ? p.submittingReview : p.submitReview}
        </button>
      </div>
    </form>
  );
}
