import Link from "next/link";
import {
  FolderTree,
  Images,
  LogIn,
  MessageSquareQuote,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Tags,
  TicketPercent,
  type LucideIcon,
} from "lucide-react";
import type { AdminActivity } from "@prisma/client";
import type { ActivityChange } from "@/lib/admin-activity";
import { STORE_TIME_ZONE } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const ACTIVITY_ENTITIES: Record<string, { label: string; icon: LucideIcon }> = {
  product: { label: "Προϊόντα", icon: Package },
  order: { label: "Παραγγελίες", icon: ShoppingBag },
  category: { label: "Κατηγορίες", icon: FolderTree },
  brand: { label: "Brands", icon: Tags },
  skin: { label: "Στόχοι επιδερμίδας", icon: Sparkles },
  coupon: { label: "Κουπόνια", icon: TicketPercent },
  review: { label: "Αξιολογήσεις", icon: Star },
  googleReview: { label: "Κριτικές Google", icon: MessageSquareQuote },
  hero: { label: "Slides αρχικής", icon: Images },
  settings: { label: "Ρυθμίσεις", icon: Settings },
  auth: { label: "Συνδέσεις", icon: LogIn },
};

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super admin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  EDITOR: "Editor",
  CUSTOMER_SUPPORT: "Υποστήριξη",
};

type Entry = Pick<
  AdminActivity,
  | "id"
  | "actorName"
  | "actorRole"
  | "action"
  | "entity"
  | "entityId"
  | "label"
  | "summary"
  | "details"
  | "createdAt"
>;

function entityHref(entry: Entry): string | null {
  if (entry.action === "delete") return null;
  const id = entry.entityId;
  switch (entry.entity) {
    case "product":
      return id ? `/admin/products/${id}` : null;
    case "order":
      return id ? `/admin/orders/${id}` : null;
    case "hero":
      return id ? `/admin/hero/${id}` : "/admin/hero";
    case "brand":
      return "/admin/brands";
    case "category":
      return "/admin/categories";
    case "skin":
      return "/admin/skin";
    case "coupon":
      return "/admin/discounts";
    case "review":
      return "/admin/reviews";
    case "googleReview":
      return "/admin/google-reviews";
    case "settings":
      return "/admin/settings";
    default:
      return null;
  }
}

function changesOf(entry: Entry): ActivityChange[] {
  const details = entry.details as { changes?: ActivityChange[] } | null;
  return Array.isArray(details?.changes) ? details.changes : [];
}

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: STORE_TIME_ZONE });
const dayTitle = new Intl.DateTimeFormat("el-GR", {
  timeZone: STORE_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("el-GR", {
  timeZone: STORE_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

function dayLabel(date: Date) {
  const key = dayKey.format(date);
  const today = dayKey.format(new Date());
  const yesterday = dayKey.format(new Date(Date.now() - 86_400_000));
  if (key === today) return "Σήμερα";
  if (key === yesterday) return "Χθες";
  const text = dayTitle.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function initials(name: string) {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

function ChangeList({ changes }: { changes: ActivityChange[] }) {
  if (!changes.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {changes.map((c, i) => (
        <li
          key={i}
          className="inline-flex max-w-full flex-wrap items-center gap-x-1 rounded-md bg-ink/[0.04] px-2 py-1 text-xs text-ink-muted"
        >
          <span className="font-medium text-ink">{c.field}</span>
          {c.from || c.to ? (
            <>
              <span className="break-words line-through decoration-ink/30">{c.from}</span>
              <span aria-hidden>→</span>
              <span className="break-words font-medium text-ink">{c.to}</span>
            </>
          ) : (
            <span>άλλαξε</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The activity history: grouped by day, newest first. */
export function ActivityFeed({
  entries,
  showEntity = true,
}: {
  entries: Entry[];
  /** Hide the item name, e.g. on the item's own page. */
  showEntity?: boolean;
}) {
  const days: { label: string; items: Entry[] }[] = [];
  for (const entry of entries) {
    const label = dayLabel(entry.createdAt);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(entry);
    else days.push({ label, items: [entry] });
  }

  return (
    <div className="space-y-6">
      {days.map((day) => (
        <section key={day.label}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {day.label}
          </h2>
          <ol className="divide-y divide-ink/[0.06] rounded-xl border border-ink/[0.08] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            {day.items.map((entry) => {
              const meta = ACTIVITY_ENTITIES[entry.entity];
              const Icon = meta?.icon ?? Package;
              const href = entityHref(entry);
              return (
                <li key={entry.id} className="flex gap-3 px-4 py-3.5">
                  <span
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-[11px] font-semibold text-ink"
                    title={entry.actorName}
                    aria-hidden
                  >
                    {initials(entry.actorName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-relaxed text-ink">
                      <span className="font-semibold">{entry.actorName}</span>{" "}
                      <span className="text-ink-muted">
                        {entry.summary.charAt(0).toLowerCase() + entry.summary.slice(1)}
                      </span>
                      {showEntity && entry.label ? (
                        <>
                          {" "}
                          {href ? (
                            <Link
                              href={href}
                              className="font-medium text-ink underline decoration-ink/20 underline-offset-2 hover:decoration-ink"
                            >
                              {entry.label}
                            </Link>
                          ) : (
                            <span className="font-medium">{entry.label}</span>
                          )}
                        </>
                      ) : null}
                    </p>
                    <ChangeList changes={changesOf(entry)} />
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs tabular-nums text-ink-muted">
                      {timeFormat.format(entry.createdAt)}
                    </p>
                    {showEntity ? (
                      <p
                        className={cn(
                          "mt-1 hidden items-center justify-end gap-1 text-[11px] text-ink-muted/80 sm:flex"
                        )}
                      >
                        <Icon className="h-3 w-3" aria-hidden />
                        {meta?.label ?? entry.entity}
                      </p>
                    ) : entry.actorRole ? (
                      <p className="mt-1 text-[11px] text-ink-muted/80">
                        {ROLE_LABEL[entry.actorRole] ?? entry.actorRole}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
