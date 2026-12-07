"use server";

import { revalidatePath, updateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/storefront-cache";
import { z } from "zod";
import { OrderStatus } from "@prisma/client";
import { prisma } from "@/db/prisma";
import { requireAdmin, OPERATIONS_ROLES } from "@/lib/admin";
import { logActivity, ORDER_STATUS_LABEL } from "@/lib/admin-activity";
import {
  cancelOrderAndRelease,
  FINAL_ORDER_STATUSES,
} from "@/server/services/checkout.service";

const statusSchema = z.enum([
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
]);

export async function updateOrderStatus(orderId: string, formData: FormData) {
  const session = await requireAdmin(OPERATIONS_ROLES);
  const parsed = statusSchema.safeParse(formData.get("status"));
  if (!parsed.success) return;

  const status = parsed.data as OrderStatus;
  const note = String(formData.get("note") ?? "").trim() || null;

  const before = await prisma.order.findUnique({
    where: { id: orderId },
    select: { orderNumber: true, status: true },
  });
  const logChange = () =>
    before && before.status !== status
      ? logActivity(session, {
          action: "status",
          entity: "order",
          entityId: orderId,
          label: before.orderNumber,
          summary: `Άλλαξε την κατάσταση της παραγγελίας${note ? ` (σημείωση: ${note})` : ""}`,
          changes: [
            {
              field: "Κατάσταση",
              from: ORDER_STATUS_LABEL[before.status] ?? before.status,
              to: ORDER_STATUS_LABEL[status] ?? status,
            },
          ],
        })
      : Promise.resolve();

  // Cancelling or refunding also gives back reserved stock and the coupon use.
  if (status === "CANCELLED" || status === "REFUNDED") {
    if (await cancelOrderAndRelease(orderId, note, status)) await logChange();
    updateTag(STOREFRONT_TAG);
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${orderId}`);
    return;
  }

  const data: {
    status: OrderStatus;
    shippedAt?: Date | null;
    deliveredAt?: Date | null;
    cancelledAt?: Date | null;
  } = { status };

  if (status === "SHIPPED") data.shippedAt = new Date();
  if (status === "DELIVERED") data.deliveredAt = new Date();

  // Cancelled/refunded orders are final: their stock and coupon were already
  // released, so reopening them would let a second cancel release them again.
  const changed = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: { notIn: FINAL_ORDER_STATUSES } },
      data,
    });
    if (updated.count === 0) return false;
    await tx.orderTimeline.create({
      data: { orderId, status, note },
    });
    return true;
  });
  if (changed) await logChange();

  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
}
