import { prisma } from "@/db/prisma";
import { sendNewOrderNotification } from "@/emails/send";
import { absoluteUrl } from "@/lib/utils";
import { getOrderNotificationRecipients } from "@/server/repositories/shop-options.repository";

const DELIVERY_LABELS: Record<string, string> = {
  delivery: "Αποστολή με courier",
  pickup: "Παραλαβή από το κατάστημα",
  boxnow: "BOX NOW locker",
};

/**
 * Email the shop about a new order. Call it once per order: right after a
 * cash-on-delivery or pickup order is placed, or when a card order is first
 * marked paid. Never throws, so it cannot break checkout.
 */
export async function notifyStoreOfNewOrder(orderId: string) {
  try {
    const [order, to] = await Promise.all([
      prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true, payment: { select: { method: true, status: true } } },
      }),
      getOrderNotificationRecipients(),
    ]);
    if (!order) return;
    if (to.length === 0) {
      console.warn("[order-notify] no recipient — set one in Admin → Ρυθμίσεις", {
        orderNumber: order.orderNumber,
      });
      return;
    }

    const address = [
      order.shippingLine1,
      order.shippingLine2,
      [order.shippingPostal, order.shippingCity].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join(", ");
    const method = order.payment?.method ?? "";
    const paymentLabel =
      method === "cod"
        ? order.shippingMethod === "pickup"
          ? "Πληρωμή στο κατάστημα"
          : "Αντικαταβολή"
        : order.paymentStatus === "PAID"
          ? "Κάρτα (πληρώθηκε)"
          : "Κάρτα";

    await sendNewOrderNotification({
      to,
      orderNumber: order.orderNumber,
      adminUrl: absoluteUrl(`/admin/orders/${order.id}`),
      createdAt: order.createdAt,
      customerName: order.shippingName?.trim() || order.email,
      email: order.email,
      phone: order.phone ?? order.shippingPhone,
      deliveryLabel: DELIVERY_LABELS[order.shippingMethod] ?? order.shippingMethod,
      deliveryDetail: order.shippingMethod === "pickup" ? null : address || null,
      paymentLabel,
      couponCode: order.couponCode,
      total: Number(order.total),
      notes: order.notes,
      items: order.items.map((i) => ({
        name: [i.brandName, i.productName].filter(Boolean).join(" "),
        variant: i.variantName,
        quantity: i.quantity,
        lineTotal: Number(i.totalPrice),
      })),
    });
  } catch (error) {
    console.error("[order-notify] failed", { orderId, error });
  }
}
