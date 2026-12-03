"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import { useCartStore } from "@/features/cart/store";
import { formatPrice, cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n/use-translation";
import { useCommerceSettings } from "@/lib/commerce-settings";

export default function CartPage() {
  const { dict, t } = useTranslation();
  const { freeShippingThreshold } = useCommerceSettings();
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore((s) => s.subtotal);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const remaining = Math.max(0, freeShippingThreshold - subtotal);
  const progress = Math.min(100, (subtotal / freeShippingThreshold) * 100);
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);

  if (items.length === 0) {
    return (
      <div className="container-page py-16 lg:py-24">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-oak-soft/60">
            <ShoppingBag className="h-6 w-6 text-ink-muted" strokeWidth={1.25} />
          </div>
          <h1 className="mt-8 font-serif text-3xl text-ink sm:text-4xl">
            {dict.cart.emptyTitle}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            {dict.cart.emptyDescription}
          </p>
          <Link
            href="/skincare"
            className="mt-8 inline-flex h-12 items-center rounded-full bg-coral px-8 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
          >
            {dict.cart.shopSkincare}
          </Link>
          <Link
            href="/"
            className="mt-4 text-xs uppercase tracking-wide text-ink-muted transition-colors hover:text-ink"
          >
            {dict.checkout.continueShopping}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-20 lg:pb-28">
      <div className="container-page pt-8 lg:pt-12">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">
            {dict.cart.yourBag}
          </h1>
          <span className="inline-flex h-7 items-center rounded-full bg-oak-soft/70 px-3 text-[12px] tabular-nums text-ink-muted">
            {t((d) => d.cart.itemsCount, { count: itemCount })}
          </span>
        </div>
      </div>

      <div className="container-page mt-6 grid items-start gap-10 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)] lg:gap-14">
        <div>
          <div className="rounded-2xl bg-oak-soft/45 px-4 py-3.5 sm:px-5">
            {remaining > 0 ? (
              <>
                <div className="flex items-center gap-2.5 text-[13px] text-ink">
                  <Truck className="h-4 w-4 shrink-0 text-coral-dark" strokeWidth={1.75} />
                  <span>
                    {t((d) => d.cart.awayFromFree, {
                      amount: formatPrice(remaining),
                    })}
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                  <div
                    className="h-full rounded-full bg-coral transition-[width] duration-500 ease-out"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2.5 text-[13px] text-ink">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage text-white">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                {dict.cart.unlockedFree}
              </div>
            )}
          </div>

          <ul className="divide-y divide-oak/30">
            {items.map((item) => (
              <li
                key={`${item.productId}-${item.variantId}`}
                className="flex gap-4 py-6 sm:gap-6"
              >
                <Link
                  href={`/product/${item.slug}`}
                  className="relative block h-[7.5rem] w-[6.25rem] shrink-0 overflow-hidden rounded-xl bg-oak-soft/45 sm:h-36 sm:w-[7.5rem]"
                >
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    className="object-contain p-2 mix-blend-multiply"
                    sizes="120px"
                  />
                </Link>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
                        {item.brand}
                      </p>
                      <Link
                        href={`/product/${item.slug}`}
                        className="mt-1 block font-serif text-lg leading-snug text-ink transition-opacity hover:opacity-65"
                      >
                        {item.name}
                      </Link>
                      {item.variantName ? (
                        <span className="mt-1.5 inline-block rounded-full bg-oak-soft/70 px-2.5 py-0.5 text-[11px] text-ink-muted">
                          {item.variantName}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label={`${dict.cart.remove}: ${item.name}`}
                      className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-oak-soft/70 hover:text-ink"
                      onClick={() => removeItem(item.productId, item.variantId)}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                    <div className="inline-flex h-10 items-center rounded-full border border-oak/70 bg-white/60">
                      <button
                        type="button"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink transition-opacity hover:opacity-55"
                        aria-label={dict.cart.decreaseQty}
                        onClick={() =>
                          updateQuantity(
                            item.productId,
                            Math.max(1, item.quantity - 1),
                            item.variantId
                          )
                        }
                      >
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <span className="w-8 text-center text-sm tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink transition-opacity hover:opacity-55"
                        aria-label={dict.cart.increaseQty}
                        onClick={() =>
                          updateQuantity(
                            item.productId,
                            Math.min(item.maxStock, item.quantity + 1),
                            item.variantId
                          )
                        }
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="text-right">
                      {item.quantity > 1 ? (
                        <p className="text-[11px] tabular-nums text-ink-muted">
                          {item.quantity} × {formatPrice(item.price)}
                        </p>
                      ) : null}
                      <p className="text-base font-medium tabular-nums text-ink">
                        {formatPrice(item.price * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <Link
            href="/skincare"
            className="mt-3 inline-flex text-[13px] text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            {dict.checkout.continueShopping}
          </Link>
        </div>

        <aside className="rounded-2xl bg-white/70 p-6 ring-1 ring-oak/35 lg:sticky lg:top-24">
          <h2 className="font-serif text-xl text-ink">{dict.cart.summary}</h2>

          <div className="mt-6 space-y-3 border-b border-oak/35 pb-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted">{dict.cart.subtotal}</span>
              <span className="tabular-nums text-ink">
                {formatPrice(subtotal)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted">{dict.checkout.shipping}</span>
              <span
                className={cn(
                  "tabular-nums",
                  remaining > 0 ? "text-ink-muted" : "text-sage-dark"
                )}
              >
                {remaining > 0
                  ? dict.cart.shippingAtCheckout
                  : dict.checkout.freeShipping}
              </span>
            </div>
          </div>

          <div className="mt-5 flex items-baseline justify-between gap-4">
            <span className="text-sm text-ink">{dict.checkout.total}</span>
            <span className="font-serif text-2xl tabular-nums text-ink">
              {formatPrice(subtotal)}
            </span>
          </div>

          <Link
            href="/checkout"
            className="group mt-6 flex h-[3.25rem] items-center justify-center gap-2 rounded-full bg-coral text-[12px] font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_-18px_rgba(217,119,87,0.9)] transition-colors hover:bg-coral-dark"
          >
            {dict.cart.checkout}
            <ArrowRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
              strokeWidth={2}
            />
          </Link>
        </aside>
      </div>
    </div>
  );
}
