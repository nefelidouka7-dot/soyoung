import type { Session } from "next-auth";
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "@/db/prisma";

export type ActivityEntity =
  | "product"
  | "order"
  | "brand"
  | "category"
  | "skin"
  | "coupon"
  | "review"
  | "googleReview"
  | "hero"
  | "inventory"
  | "settings"
  | "auth";

export type ActivityChange = { field: string; from: string; to: string };

export type ActivityEntry = {
  action: string;
  entity: ActivityEntity;
  entityId?: string | null;
  label?: string | null;
  summary: string;
  changes?: ActivityChange[];
};

type Actor = { id: string; name?: string | null; email: string; role?: Role | null };

/**
 * Records an admin action for the activity history. Never throws: a failed log
 * must not undo or block the change the admin just made.
 */
export async function logActivity(
  actor: Session | Actor,
  entry: ActivityEntry
): Promise<void> {
  const user = "user" in actor ? actor.user : actor;
  try {
    await prisma.adminActivity.create({
      data: {
        userId: user.id,
        actorName: user.name?.trim() || user.email,
        actorRole: user.role ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        label: entry.label ?? null,
        summary: entry.summary,
        details: entry.changes?.length
          ? ({ changes: entry.changes } satisfies Prisma.InputJsonValue)
          : undefined,
      },
    });
  } catch (error) {
    console.error("[admin-activity] Failed to record:", error);
  }
}

type Comparable = string | number | boolean | null | undefined;

/** Field-by-field differences, for edit entries. `fields` maps key → Greek label. */
export function diffFields<T extends Record<string, Comparable>>(
  before: T,
  after: T,
  fields: Partial<Record<keyof T, string>>,
  format: (key: keyof T, value: Comparable) => string = (_k, v) => showValue(v)
): ActivityChange[] {
  const changes: ActivityChange[] = [];
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const a = before[key];
    const b = after[key];
    if (normalize(a) === normalize(b)) continue;
    changes.push({ field: fields[key]!, from: format(key, a), to: format(key, b) });
  }
  return changes;
}

function normalize(v: Comparable) {
  if (v == null || v === "") return "";
  if (typeof v === "number") return v.toFixed(2);
  return String(v);
}

export function showValue(v: Comparable): string {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Ναι" : "Όχι";
  return String(v);
}

export function euro(v: Comparable): string {
  if (v == null || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n)
    ? new Intl.NumberFormat("el-GR", { style: "currency", currency: "EUR" }).format(n)
    : String(v);
}

export const PRODUCT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Ενεργό",
  DRAFT: "Πρόχειρο",
  ARCHIVED: "Αρχειοθετημένο",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: "Εκκρεμεί",
  PAID: "Πληρώθηκε",
  PROCESSING: "Σε επεξεργασία",
  SHIPPED: "Απεστάλη",
  DELIVERED: "Παραδόθηκε",
  CANCELLED: "Ακυρώθηκε",
  REFUNDED: "Επιστροφή χρημάτων",
};
