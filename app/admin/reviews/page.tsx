import { prisma } from "@/db/prisma";
import { requireAdmin, formatAdminDate } from "@/lib/admin";
import {
  approveReview,
  hideReview,
  deleteReview,
  setProductReviewsVisible,
} from "@/features/admin/actions/misc";
import { getProductReviewsEnabled } from "@/server/repositories/shop-options.repository";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminSelect,
  AdminToolbar,
  StatusBadge,
} from "@/features/admin/components/admin-ui";
import { Button } from "@/components/ui/button";

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const { status } = await searchParams;

  const [reviews, reviewsVisible] = await Promise.all([
    prisma.review.findMany({
    where: status
      ? { status: status as "PENDING" | "APPROVED" | "HIDDEN" }
      : undefined,
    include: {
      product: { select: { id: true, name: true } },
      user: { select: { email: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    }),
    getProductReviewsEnabled(),
  ]);

  return (
    <div>
      <AdminPageHeader
        title="Αξιολογήσεις"
        description="Έγκρινε τις αξιολογήσεις πελατών πριν εμφανιστούν στο shop."
      />

      <section className="mb-6 flex flex-col gap-3 rounded-sm border border-oak/35 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            Αξιολογήσεις στο shop:{" "}
            <span className={reviewsVisible ? "text-sage-dark" : "text-coral"}>
              {reviewsVisible ? "Εμφανίζονται" : "Κρυφές"}
            </span>
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {reviewsVisible
              ? "Οι πελάτες βλέπουν αστέρια και εγκεκριμένες αξιολογήσεις και μπορούν να γράψουν νέες."
              : "Στις σελίδες προϊόντων δεν φαίνονται αστέρια, αξιολογήσεις ούτε η φόρμα για νέα αξιολόγηση."}
          </p>
        </div>
        <form action={setProductReviewsVisible.bind(null, !reviewsVisible)} className="shrink-0">
          <Button type="submit" size="sm" variant={reviewsVisible ? "secondary" : "primary"}>
            {reviewsVisible ? "Απόκρυψη από το shop" : "Εμφάνιση στο shop"}
          </Button>
        </form>
      </section>

      <form>
        <AdminToolbar>
          <AdminSelect name="status" defaultValue={status ?? ""}>
            <option value="">Όλα τα statuses</option>
            <option value="PENDING">Εκκρεμεί</option>
            <option value="APPROVED">Εγκεκριμένο</option>
            <option value="HIDDEN">Κρυφό</option>
          </AdminSelect>
          <Button type="submit" size="sm" variant="secondary">
            Φίλτρο
          </Button>
        </AdminToolbar>
      </form>

      <div className="space-y-3">
        {reviews.map((r) => (
          <article
            key={r.id}
            className="rounded-sm border border-oak/35 bg-white p-4 shadow-[0_1px_0_rgba(43,41,39,0.03)] sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{r.product.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {r.user.name ?? r.user.email} · {r.rating}/5 ·{" "}
                  {formatAdminDate(r.createdAt)}
                  {r.verifiedPurchase ? " · Verified" : ""}
                </p>
              </div>
              <StatusBadge
                tone={
                  r.status === "APPROVED"
                    ? "success"
                    : r.status === "HIDDEN"
                      ? "neutral"
                      : "warning"
                }
              >
                {r.status}
              </StatusBadge>
            </div>
            {r.title ? (
              <p className="mt-3 text-sm font-medium text-ink">{r.title}</p>
            ) : null}
            {r.comment ? (
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                {r.comment}
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-oak/20 pt-3">
              {r.status !== "APPROVED" ? (
                <form action={approveReview.bind(null, r.id)}>
                  <Button type="submit" size="sm" variant="secondary">
                    Έγκριση
                  </Button>
                </form>
              ) : null}
              {r.status !== "HIDDEN" ? (
                <form action={hideReview.bind(null, r.id)}>
                  <Button type="submit" size="sm" variant="secondary">
                    Απόκρυψη
                  </Button>
                </form>
              ) : null}
              <form action={deleteReview.bind(null, r.id)}>
                <Button
                  type="submit"
                  size="sm"
                  variant="ghost"
                  className="text-coral"
                >
                  Διαγραφή
                </Button>
              </form>
            </div>
          </article>
        ))}
        {reviews.length === 0 ? <AdminEmpty>Δεν υπάρχουν αξιολογήσεις.</AdminEmpty> : null}
      </div>
    </div>
  );
}
