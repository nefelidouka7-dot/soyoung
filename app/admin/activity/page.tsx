import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/db/prisma";
import { requireAdmin, OWNER_ROLES } from "@/lib/admin";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminSelect,
  AdminToolbar,
} from "@/features/admin/components/admin-ui";
import {
  ACTIVITY_ENTITIES,
  ActivityFeed,
} from "@/features/admin/components/activity-feed";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Ιστορικό ενεργειών" };

const PAGE_SIZE = 50;

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; entity?: string; page?: string }>;
}) {
  await requireAdmin(OWNER_ROLES);
  const { user, entity, page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const where: Prisma.AdminActivityWhereInput = {
    ...(user ? { userId: user } : {}),
    ...(entity && entity in ACTIVITY_ENTITIES ? { entity } : {}),
  };

  const [entries, total, actors] = await Promise.all([
    prisma.adminActivity.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.adminActivity.count({ where }),
    prisma.user.findMany({
      where: { adminActivity: { some: {} } },
      select: { id: true, name: true, email: true },
      orderBy: { email: "asc" },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    if (user) params.set("user", user);
    if (entity) params.set("entity", entity);
    if (n > 1) params.set("page", String(n));
    const qs = params.toString();
    return `/admin/activity${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="max-w-4xl">
      <AdminPageHeader
        title="Ιστορικό ενεργειών"
        description="Ποιος από την ομάδα έκανε τι στο admin, και πότε: προϊόντα, παραγγελίες, τιμές, απόθεμα, κουπόνια, ρυθμίσεις και συνδέσεις."
      />

      <form>
        <AdminToolbar>
          <AdminSelect name="user" defaultValue={user ?? ""} aria-label="Χρήστης">
            <option value="">Όλοι οι χρήστες</option>
            {actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name?.trim() || a.email}
              </option>
            ))}
          </AdminSelect>
          <AdminSelect name="entity" defaultValue={entity ?? ""} aria-label="Ενότητα">
            <option value="">Όλες οι ενότητες</option>
            {Object.entries(ACTIVITY_ENTITIES).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </AdminSelect>
          <Button type="submit" size="sm" variant="secondary">
            Φίλτρο
          </Button>
          {user || entity ? (
            <Link
              href="/admin/activity"
              className="px-2 text-sm text-ink-muted hover:text-ink"
            >
              Καθαρισμός
            </Link>
          ) : null}
          <span className="ml-auto pr-2 text-xs text-ink-muted">
            {total.toLocaleString("el-GR")} {total === 1 ? "ενέργεια" : "ενέργειες"}
          </span>
        </AdminToolbar>
      </form>

      {entries.length ? (
        <ActivityFeed entries={entries} />
      ) : (
        <AdminEmpty>
          {user || entity
            ? "Δεν βρέθηκαν ενέργειες με αυτά τα φίλτρα."
            : "Δεν υπάρχουν ακόμα ενέργειες. Από εδώ και πέρα κάθε αλλαγή στο admin θα εμφανίζεται εδώ."}
        </AdminEmpty>
      )}

      {totalPages > 1 ? (
        <nav
          className="mt-6 flex items-center justify-between text-sm"
          aria-label="Σελίδες"
        >
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="font-medium text-ink hover:underline">
              ← Νεότερες
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-muted">
            Σελίδα {page} από {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className="font-medium text-ink hover:underline">
              Παλαιότερες →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
