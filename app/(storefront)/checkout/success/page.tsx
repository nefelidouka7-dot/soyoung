import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Package, Store, Truck } from "lucide-react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";
import { prisma } from "@/db/prisma";
import { getLocale, getServerDictionary } from "@/lib/i18n/server";
import { formatPrice } from "@/lib/utils";
import { getStoreSettings } from "@/server/repositories/store-settings.repository";
import {
  isVivaConfigured,
  retrieveVivaTransaction,
  vivaAmountMatchesPayment,
} from "@/lib/payments";
import { markOrderPaidByProviderId } from "@/server/services/checkout.service";
import { sendOrderConfirmationEmail } from "@/emails/send";
import { notifyStoreOfNewOrder } from "@/server/services/order-notifications";
import { TrackPurchase } from "@/components/track-purchase";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getServerDictionary();
  return { title: dict.checkout.success.title, robots: NO_INDEX };
}

type OrderWithRelations = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.order.findFirst<{
        include: { payment: true; items: true };
      }>
    >
  >
>;

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [dict, store] = await Promise.all([
    getServerDictionary(),
    getStoreSettings(),
  ]);
  const sp = await searchParams;
  const orderNumberParam = typeof sp.order === "string" ? sp.order : null;
  const accessToken = typeof sp.token === "string" ? sp.token : null;
  // Viva Smart Checkout appends t (transaction id) + s (order code)
  const transactionId = typeof sp.t === "string" ? sp.t : null;
  const vivaOrderCode = typeof sp.s === "string" ? sp.s : null;

  let order: OrderWithRelations | null = null;

  // 1) Opaque token path (COD / mock / our redirect) — orderNumber alone is not enough.
  if (accessToken && accessToken.length >= 10) {
    order = await prisma.order.findFirst({
      where: {
        accessToken,
        ...(orderNumberParam ? { orderNumber: orderNumberParam } : {}),
      },
      include: { payment: true, items: true },
    });
  }

  // 2) Viva return path — capability is a real paid transaction (re-verified via API).
  if (
    !order &&
    transactionId &&
    vivaOrderCode &&
    isVivaConfigured()
  ) {
    try {
      const tx = await retrieveVivaTransaction(transactionId);
      if (String(tx.orderCode) === vivaOrderCode && tx.statusId === "F") {
        const payment = await prisma.payment.findFirst({
          where: { providerPaymentId: vivaOrderCode },
          include: { order: { include: { payment: true, items: true } } },
        });
        if (
          payment?.order &&
          vivaAmountMatchesPayment(tx.amount, Number(payment.amount))
        ) {
          order = payment.order;
          if (order.paymentStatus !== "PAID") {
            const paid = await markOrderPaidByProviderId(vivaOrderCode, {
              transactionId,
              note: `Payment confirmed via Viva.com (${transactionId})`,
            });
            if (paid?.newlyPaid) {
              await sendOrderConfirmationEmail({
                to: order.email,
                orderNumber: order.orderNumber,
                total: Number(order.total),
                items: order.items.map((item) => ({
                  productName: item.productName,
                  quantity: item.quantity,
                  howToUse: item.howToUse,
                })),
              });
              await notifyStoreOfNewOrder(order.id);
            }
            if (paid) {
              order = await prisma.order.findUnique({
                where: { id: order.id },
                include: { payment: true, items: true },
              });
            }
          }
        } else if (payment && !vivaAmountMatchesPayment(tx.amount, Number(payment.amount))) {
          console.error("[checkout:success] amount mismatch", {
            viva: tx.amount,
            expected: Math.round(Number(payment.amount) * 100),
          });
        }
      }
    } catch (err) {
      console.error("[checkout:success] viva verify failed", err);
    }
  }

  if (!order) {
    notFound();
  }

  const paymentMethod = order.payment?.method ?? "card";
  const isPickup = order.shippingMethod === "pickup";
  const isBoxNow = order.shippingMethod === "boxnow";
  const orderNumber = order.orderNumber;
  const s = dict.checkout.success;
  const locale = await getLocale();
  const placedAt = new Intl.DateTimeFormat(locale === "el" ? "el-GR" : "en-GB", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Athens",
  }).format(order.createdAt);

  const subtotal = Number(order.subtotal);
  const discount = Number(order.discountAmount);
  const total = Number(order.total);
  // The order stores the cash-on-delivery fee inside shippingAmount and
  // notes it as "COD fee €x"; split it back out for display.
  const codFeeMatch = order.notes?.match(/COD fee €(\d+(?:\.\d+)?)/);
  const paymentFee = codFeeMatch ? Number(codFeeMatch[1]) : 0;
  const shipping = Math.max(0, Number(order.shippingAmount) - paymentFee);
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  const steps = [
    {
      title: s.stepConfirmed,
      body: placedAt,
      done: true,
    },
    {
      title: s.stepPreparing,
      body: paymentMethod === "card" ? s.cardPaid : s.stepPreparingDesc,
      done: false,
    },
    {
      title: isPickup ? s.stepPickup : isBoxNow ? s.stepBoxnow : s.stepShipping,
      body: isPickup
        ? s.pickupNext
        : isBoxNow
          ? paymentMethod === "cod"
            ? s.boxnowCodNext
            : s.boxnowNext
          : paymentMethod === "cod"
            ? s.codNext
            : s.deliveryNext,
      done: false,
    },
  ];

  const deliveryLines = isPickup
    ? [
        store.pickup.name,
        `${store.pickup.line1}, ${store.pickup.postalCode} ${store.pickup.city}`,
      ]
    : isBoxNow
      ? [
          order.shippingName,
          order.shippingLine1,
          [order.shippingLine2, order.shippingPostal].filter(Boolean).join(", "),
        ].filter((l): l is string => Boolean(l && l.trim()))
      : [
        order.shippingName,
        [order.shippingLine1, order.shippingLine2].filter(Boolean).join(", "),
        [order.shippingPostal, order.shippingCity].filter(Boolean).join(" "),
      ].filter((l): l is string => Boolean(l && l.trim()));

  const cardClass = "rounded-2xl bg-white/70 p-5 ring-1 ring-oak/35 sm:p-6";

  return (
    <div className="container-page py-12 sm:py-16 lg:py-20">
      <TrackPurchase
        orderNumber={orderNumber}
        value={total}
        shipping={Number(order.shippingAmount)}
        coupon={order.couponCode}
        items={order.items.map((item) => ({
          item_id: item.variantId ?? item.productId ?? item.sku ?? item.id,
          item_name: item.productName,
          ...(item.brandName ? { item_brand: item.brandName } : {}),
          ...(item.variantName ? { item_variant: item.variantName } : {}),
          price: Number(item.unitPrice),
          quantity: item.quantity,
        }))}
      />
      <header className="mx-auto flex max-w-xl flex-col items-center text-center">
        <span className="relative inline-flex h-16 w-16 items-center justify-center">
          <span
            className="absolute inset-0 animate-ping rounded-full bg-sage/25 [animation-iteration-count:2] motion-reduce:hidden"
            aria-hidden
          />
          <span className="relative inline-flex h-16 w-16 animate-cart-bump items-center justify-center rounded-full bg-sage text-white shadow-[0_14px_30px_-16px_rgba(84,110,84,0.9)]">
            <Check className="h-7 w-7" strokeWidth={2.25} aria-hidden />
          </span>
        </span>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-coral">
          {s.thanks}
        </p>
        <h1 className="mt-2 font-serif text-[2rem] leading-tight text-ink sm:text-[2.6rem]">
          {s.title}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
          {s.emailSentTo.replace("{email}", order.email)}
        </p>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-oak-soft/60 py-1.5 pl-4 pr-1.5 text-[13px] text-ink-muted">
          {s.orderNumber}
          <span className="rounded-full bg-ink px-3 py-1 text-[12px] font-semibold tracking-wide text-white">
            {orderNumber}
          </span>
        </p>
      </header>

      <div className="mx-auto mt-10 grid max-w-5xl items-start gap-6 sm:mt-12 md:grid-cols-[minmax(0,1fr)_18.5rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-6">
          <section className={cardClass}>
            <h2 className="font-serif text-xl text-ink">{s.nextSteps}</h2>
            <ol className="mt-6">
              {steps.map((step, i) => (
                <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < steps.length - 1 ? (
                    <span
                      className={`absolute left-[0.9375rem] top-9 bottom-1 w-px ${
                        step.done ? "bg-sage/50" : "bg-oak/50"
                      }`}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums ${
                      step.done
                        ? "bg-sage text-white"
                        : "bg-oak-soft/70 text-ink-muted"
                    }`}
                  >
                    {step.done ? (
                      <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                    ) : i === 1 ? (
                      <Package className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    ) : isPickup ? (
                      <Store className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    ) : (
                      <Truck className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 pt-1">
                    <p className="text-[15px] font-medium text-ink">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={`${cardClass} grid gap-5 sm:grid-cols-2`}>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                {isPickup
                  ? dict.checkout.pickup
                  : isBoxNow
                    ? dict.checkout.boxnow
                    : dict.checkout.delivery}
              </p>
              <div className="mt-2 space-y-0.5 text-sm leading-relaxed text-ink">
                {deliveryLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                {dict.checkout.selectedPayment}
              </p>
              <p className="mt-2 text-sm text-ink">
                {paymentMethod === "cod"
                  ? dict.checkout.cashOnDelivery
                  : dict.checkout.payByCard}
              </p>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                {dict.checkout.contact}
              </p>
              <p className="mt-2 break-words text-sm text-ink">{order.email}</p>
              {order.phone ? (
                <p className="text-sm text-ink">{order.phone}</p>
              ) : null}
            </div>
          </section>
        </div>

        <aside className={`${cardClass} md:sticky md:top-24`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-xl text-ink">
              {dict.checkout.orderSummary}
            </h2>
            <span className="text-xs tabular-nums text-ink-muted">
              {dict.checkout.itemsCount.replace("{count}", String(itemCount))}
            </span>
          </div>
          <ul className="mt-5 space-y-4">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 text-sm">
                <span className="relative h-16 w-14 shrink-0">
                  <span className="absolute inset-0 overflow-hidden rounded-xl bg-oak-soft/45">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        className="object-contain p-1.5 mix-blend-multiply"
                        sizes="56px"
                      />
                    ) : null}
                  </span>
                  <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold tabular-nums text-white">
                    {item.quantity}
                  </span>
                </span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="line-clamp-2 font-serif text-[15px] text-ink">
                    {item.productName}
                  </span>
                  {item.variantName ? (
                    <span className="mt-0.5 block text-xs text-ink-muted">
                      {item.variantName}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums text-ink">
                  {formatPrice(Number(item.totalPrice))}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-2 border-t border-oak/40 pt-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">{dict.checkout.subtotal}</dt>
              <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">
                  {dict.checkout.discount}
                  {order.couponCode ? ` · ${order.couponCode}` : ""}
                </dt>
                <dd className="tabular-nums text-sage-dark">
                  −{formatPrice(discount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">{dict.checkout.shipping}</dt>
              <dd className="tabular-nums">
                {shipping === 0 ? dict.checkout.free : formatPrice(shipping)}
              </dd>
            </div>
            {paymentFee > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">{dict.checkout.codFee}</dt>
                <dd className="tabular-nums">{formatPrice(paymentFee)}</dd>
              </div>
            ) : null}
            <div className="!mt-4 flex items-baseline justify-between gap-3 border-t border-oak/40 pt-4">
              <dt className="text-ink">{dict.checkout.total}</dt>
              <dd className="text-xl font-semibold leading-none tabular-nums text-ink">
                {formatPrice(total)}
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      <div className="mx-auto mt-10 flex max-w-md flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
        <Link
          href="/"
          className="group inline-flex h-[3.25rem] items-center justify-center gap-2 rounded-full bg-coral px-8 text-[12px] font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_-18px_rgba(217,119,87,0.9)] transition-colors hover:bg-coral-dark"
        >
          {s.continueShopping}
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
            strokeWidth={2}
          />
        </Link>
        {order.userId ? (
          <Link
            href="/account/orders"
            className="inline-flex h-[3.25rem] items-center justify-center rounded-full border border-oak/70 bg-white/60 px-8 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
          >
            {s.viewOrders}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
