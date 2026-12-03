"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Minus, Plus, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useUIStore } from "@/lib/ui-store";
import { useCartStore } from "@/features/cart/store";
import { formatPrice } from "@/lib/utils";
import { useCommerceSettings } from "@/lib/commerce-settings";
import { useTranslation } from "@/lib/i18n/use-translation";

const ANIM_MS = 320;

export function CartDrawer() {
  const { dict, t } = useTranslation();
  const { freeShippingThreshold } = useCommerceSettings();
  const open = useUIStore((s) => s.cartOpen);
  const close = useUIStore((s) => s.closeCart);
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore((s) => s.subtotal);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(id);
    }

    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), ANIM_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mounted]);

  useEffect(() => {
    if (!open) return;
    // Keep the open cart above toasts / cookie prompts.
    toast.dismiss();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const remaining = Math.max(0, freeShippingThreshold - subtotal);
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);
  const progress = Math.min(100, (subtotal / freeShippingThreshold) * 100);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-[120]">
      <button
        type="button"
        className={`absolute inset-0 bg-ink/25 backdrop-blur-[1px] transition-opacity duration-300 ease-out ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={close}
        aria-label={dict.cart.closeCart}
      />
      <aside
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-oak/40 bg-[#fff8f3] text-ink shadow-[-12px_0_40px_rgba(43,41,39,0.08)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          visible ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={dict.cart.yourBag}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-[1.4rem] leading-none text-ink">
              {dict.cart.yourBag}
            </h2>
            {itemCount > 0 ? (
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-2 text-[11px] font-semibold tabular-nums text-bg">
                {itemCount}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={close}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-oak-soft/70 hover:text-ink"
            aria-label={dict.cart.closeCart}
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {items.length > 0 ? (
          <div className="shrink-0 px-5 pb-2">
            <div className="rounded-2xl bg-oak-soft/45 px-4 py-3.5">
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
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {items.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-oak-soft/60">
                <ShoppingBag className="h-6 w-6 text-ink-muted" strokeWidth={1.25} />
              </span>
              <p className="mt-6 font-serif text-[1.4rem] text-ink">
                {dict.cart.emptyTitle}
              </p>
              <p className="mt-2 text-sm text-ink-muted">
                {dict.cart.emptyDescription}
              </p>
              <Link
                href="/skincare"
                onClick={close}
                className="mt-7 inline-flex h-12 items-center rounded-full bg-coral px-7 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
              >
                {dict.cart.shopSkincare}
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-oak/30">
              {items.map((item) => (
                <li
                  key={`${item.productId}-${item.variantId ?? "d"}`}
                  className="flex gap-4 py-5 first:pt-1 last:pb-1"
                >
                  <Link
                    href={`/product/${item.slug}`}
                    onClick={close}
                    className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-oak-soft/45"
                  >
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      className="object-contain p-2 mix-blend-multiply"
                      sizes="96px"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
                          {item.brand}
                        </p>
                        <Link
                          href={`/product/${item.slug}`}
                          onClick={close}
                          className="mt-1 line-clamp-2 font-serif text-[1.05rem] leading-snug text-ink hover:text-coral-dark"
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
                        className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-oak-soft/70 hover:text-ink"
                        onClick={() =>
                          removeItem(item.productId, item.variantId)
                        }
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>

                    <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                      <div className="inline-flex h-9 items-center rounded-full border border-oak/70 bg-white/60">
                        <button
                          type="button"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink transition-opacity hover:opacity-60"
                          aria-label={dict.cart.decreaseQty}
                          onClick={() =>
                            updateQuantity(
                              item.productId,
                              item.quantity - 1,
                              item.variantId
                            )
                          }
                        >
                          <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                        <span className="w-6 text-center text-sm tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink transition-opacity hover:opacity-60"
                          aria-label={dict.cart.increaseQty}
                          onClick={() =>
                            updateQuantity(
                              item.productId,
                              item.quantity + 1,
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
                        <p className="text-[15px] font-medium tabular-nums text-ink">
                          {formatPrice(item.price * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 ? (
          <div className="shrink-0 border-t border-oak/30 bg-[#fff8f3] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-sm text-ink-muted">{dict.cart.subtotal}</span>
              <span className="font-serif text-[1.5rem] leading-none tabular-nums text-ink">
                {formatPrice(subtotal)}
              </span>
            </div>
            <p
              className={`mt-1.5 text-xs ${remaining > 0 ? "text-ink-muted" : "text-sage-dark"}`}
            >
              {remaining > 0
                ? dict.cart.shippingAtCheckout
                : dict.checkout.freeShipping}
            </p>
            <Link
              href="/checkout"
              onClick={close}
              className="group mt-4 flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-coral text-[12px] font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_-18px_rgba(217,119,87,0.9)] transition-colors hover:bg-coral-dark"
            >
              {dict.cart.checkout}
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                strokeWidth={2}
              />
            </Link>
            <Link
              href="/cart"
              onClick={close}
              className="mt-1.5 flex h-10 w-full items-center justify-center text-[12px] text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              {dict.cart.viewBag}
            </Link>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
