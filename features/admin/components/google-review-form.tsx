"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  createGoogleReview,
  deleteGoogleReview,
  toggleGoogleReview,
  updateGoogleReview,
  type GoogleReviewActionState,
} from "@/features/admin/actions/google-reviews";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type GoogleReviewRow = {
  id: string;
  author: string;
  rating: number;
  text: string;
  /** "YYYY-MM" for the month input, or "" when no date was set. */
  month: string;
  monthLabel: string | null;
  active: boolean;
};

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("tracking-[0.1em]", className)} aria-label={`${value}/5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < value ? "text-amber-500" : "text-ink/15"} aria-hidden>
          ★
        </span>
      ))}
    </span>
  );
}

function Fields({ review }: { review?: GoogleReviewRow }) {
  const [rating, setRating] = useState(review?.rating ?? 5);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <Label htmlFor={`author-${review?.id ?? "new"}`}>Όνομα πελάτη</Label>
          <Input
            id={`author-${review?.id ?? "new"}`}
            name="author"
            defaultValue={review?.author}
            placeholder="π.χ. Μαρία Παπαδοπούλου"
            maxLength={80}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`month-${review?.id ?? "new"}`}>Πότε γράφτηκε (προαιρετικό)</Label>
          <Input
            id={`month-${review?.id ?? "new"}`}
            name="reviewedAt"
            type="month"
            defaultValue={review?.month}
            className="sm:w-48"
          />
        </div>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-ink">Αστέρια</legend>
        <input type="hidden" name="rating" value={rating} />
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              aria-label={`${n} αστέρια`}
              aria-pressed={rating === n}
              className={cn(
                "text-2xl leading-none transition-colors",
                n <= rating ? "text-amber-500" : "text-ink/15 hover:text-amber-300"
              )}
            >
              ★
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor={`text-${review?.id ?? "new"}`}>Κείμενο κριτικής</Label>
        <Textarea
          id={`text-${review?.id ?? "new"}`}
          name="text"
          defaultValue={review?.text}
          rows={5}
          maxLength={3000}
          placeholder="Επικόλλησε εδώ το κείμενο ακριβώς όπως είναι στο Google."
          required
        />
      </div>
    </div>
  );
}

function Message({ state }: { state: GoogleReviewActionState }) {
  if (state.error)
    return <p className="rounded-lg bg-coral/10 px-3 py-2 text-sm text-coral">{state.error}</p>;
  if (state.success)
    return (
      <p className="rounded-lg bg-sage/15 px-3 py-2 text-sm text-sage-dark">{state.success}</p>
    );
  return null;
}

export function NewGoogleReviewForm({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState(createGoogleReview, {});
  const handled = useRef(state);

  useEffect(() => {
    // After a successful add, start a fresh, empty form.
    if (state.success && handled.current !== state) {
      handled.current = state;
      setFormKey((k) => k + 1);
    }
  }, [state]);

  if (!open) {
    return (
      <div className="rounded-xl border border-dashed border-ink/20 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-ink">Νέα κριτική</h3>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-muted">
              Αντέγραψε μια κριτική από το Google και πρόσθεσέ την στην αρχική σελίδα.
            </p>
          </div>
          <Button type="button" onClick={() => setOpen(true)} className="shrink-0 gap-1.5">
            <Plus className="h-4 w-4" aria-hidden />
            Προσθήκη κριτικής
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="space-y-5 rounded-xl border border-ink/[0.08] bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight text-ink">Νέα κριτική</h3>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
          aria-label="Κλείσιμο φόρμας"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <Message state={state} />
      <Fields key={formKey} />
      <Button type="submit" disabled={pending}>
        {pending ? "Αποθήκευση…" : "Προσθήκη στην αρχική"}
      </Button>
    </form>
  );
}

export function GoogleReviewCard({ review }: { review: GoogleReviewRow }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(
    updateGoogleReview.bind(null, review.id),
    {}
  );
  const handled = useRef(state);

  useEffect(() => {
    if (state.success && handled.current !== state) {
      handled.current = state;
      setEditing(false);
    }
  }, [state]);

  if (editing) {
    return (
      <li className="rounded-xl border border-ink/[0.1] bg-white p-4 sm:p-5">
        <form action={action} className="space-y-5">
          <Message state={state} />
          <Fields review={review} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Αποθήκευση…" : "Αποθήκευση"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Άκυρο
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li
      className={cn(
        "rounded-xl border border-oak/30 bg-bg/40 p-4 sm:p-5",
        !review.active && "opacity-60"
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold text-ink">{review.author}</p>
            <Stars value={review.rating} />
            {review.monthLabel ? (
              <span className="text-xs text-ink-muted">{review.monthLabel}</span>
            ) : null}
            {!review.active ? (
              <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                Κρυμμένη
              </span>
            ) : null}
          </div>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">
            {review.text}
          </p>
          {state.success ? <p className="mt-2 text-xs text-sage-dark">{state.success}</p> : null}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="gap-1.5"
            onClick={() => setEditing(true)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Αλλαγή
          </Button>
          <form action={toggleGoogleReview.bind(null, review.id, !review.active)}>
            <Button type="submit" size="sm" variant="secondary" className="w-full gap-1.5">
              {review.active ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden />
              )}
              {review.active ? "Απόκρυψη" : "Εμφάνιση"}
            </Button>
          </form>
          <form
            action={deleteGoogleReview.bind(null, review.id)}
            onSubmit={(e) => {
              if (!confirm(`Διαγραφή της κριτικής του/της ${review.author};`)) e.preventDefault();
            }}
          >
            <Button
              type="submit"
              size="sm"
              variant="ghost"
              className="w-full gap-1.5 text-coral hover:bg-coral/10 hover:text-coral"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Διαγραφή
            </Button>
          </form>
        </div>
      </div>
    </li>
  );
}
