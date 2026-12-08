import { prisma } from "@/db/prisma";
import { requireAdmin } from "@/lib/admin";
import { AdminPageHeader, AdminPanel } from "@/features/admin/components/admin-ui";
import {
  GoogleReviewCard,
  NewGoogleReviewForm,
  type GoogleReviewRow,
} from "@/features/admin/components/google-review-form";
import { HOME_GOOGLE_REVIEWS } from "@/lib/constants";

export default async function AdminGoogleReviewsPage() {
  await requireAdmin();

  const reviews = await prisma.googleReview.findMany({
    orderBy: [{ reviewedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
  });
  const rows: GoogleReviewRow[] = reviews.map((r) => ({
    id: r.id,
    author: r.author,
    rating: r.rating,
    text: r.text,
    month: r.reviewedAt ? r.reviewedAt.toISOString().slice(0, 7) : "",
    monthLabel: r.reviewedAt
      ? r.reviewedAt.toLocaleDateString("el-GR", { month: "long", year: "numeric", timeZone: "UTC" })
      : null,
    active: r.active,
  }));
  const visible = rows.filter((r) => r.active).length;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Κριτικές Google"
        description="Οι κριτικές που δείχνει η αρχική σελίδα, αντιγραμμένες από το προφίλ του καταστήματος στο Google."
      />

      <div className="rounded-xl border border-oak/30 bg-bg-muted/50 px-4 py-4 sm:px-5">
        <p className="text-sm font-medium text-ink">Πώς λειτουργεί</p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
          <li>Άνοιξε τις κριτικές του SoYoung στο Google.</li>
          <li>Αντέγραψε το όνομα, τα αστέρια και το κείμενο μιας κριτικής εδώ.</li>
          <li>
            Η αρχική δείχνει τις {HOME_GOOGLE_REVIEWS} πιο πρόσφατες που είναι σε εμφάνιση, με
            σύνδεσμο για όλες τις κριτικές στο Google. Όσες κρύψεις δεν φαίνονται.
          </li>
        </ol>
        <p className="mt-3 text-xs text-ink-muted">
          Βάζε μόνο αληθινές κριτικές, αυτούσιες. Μπορείς να διορθώσεις ορθογραφικά, όχι να
          αλλάξεις το νόημα.
        </p>
      </div>

      <NewGoogleReviewForm defaultOpen={rows.length === 0} />

      <AdminPanel
        title="Οι κριτικές σου"
        description={
          rows.length
            ? `${rows.length} κριτικ${rows.length === 1 ? "ή" : "ές"} · ${visible} σε εμφάνιση`
            : "Δεν υπάρχουν ακόμα. Μέχρι να προσθέσεις, η αρχική δεν δείχνει ενότητα κριτικών."
        }
      >
        {rows.length ? (
          <ul className="grid gap-3">
            {rows.map((review) => (
              <GoogleReviewCard key={review.id} review={review} />
            ))}
          </ul>
        ) : null}
      </AdminPanel>
    </div>
  );
}
