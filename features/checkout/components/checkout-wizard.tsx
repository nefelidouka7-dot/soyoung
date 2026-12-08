"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { toAnalyticsItems, useCartStore } from "@/features/cart/store";
import { trackItems } from "@/lib/analytics";
import {
  placeOrderAction,
  validateCheckoutTotals,
} from "@/features/checkout/actions";
import { loginAction, registerAction } from "@/features/auth/actions";
import {
  paymentMethodsForShipping,
  shippingFeeFor,
  STORE_PICKUP,
  type BoxNowLocker,
  type PaymentMethod,
  type ShippingMethod,
} from "@/lib/checkout-options";
import { BoxNowPicker } from "@/features/checkout/components/boxnow-picker";
import { formatPrice } from "@/lib/utils";
import { useCommerceSettings } from "@/lib/commerce-settings";
import { shakeFieldsById, guardRequiredForm } from "@/lib/field-shake";
import { useTranslation } from "@/lib/i18n/use-translation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

type AccountMode = "guest" | "login" | "register";

/** Checkout steps. Phones start on "bag" (the order itself); from md up the
 * order stays in the sidebar, so the flow starts on "details". */
type Step = "bag" | "details" | "delivery" | "payment";
const FLOW: Step[] = ["bag", "details", "delivery", "payment"];
const DESKTOP_FLOW: Step[] = ["details", "delivery", "payment"];

const fieldClass =
  "mt-1.5 h-12 rounded-xl border-oak/50 bg-white/70 px-4 focus-visible:ring-coral/50";
const panelClass = "py-8";
const sectionTitleClass = "font-serif text-xl text-ink";
const summaryClass =
  "rounded-2xl bg-white/70 p-5 ring-1 ring-oak/35 sm:p-6";
/** Main coral call to action, as in the cart. */
const ctaBase =
  "group h-[3.25rem] whitespace-nowrap w-full items-center justify-center gap-2.5 rounded-full bg-coral px-7 text-[12px] font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_-18px_rgba(217,119,87,0.9)] transition-colors hover:bg-coral-dark disabled:pointer-events-none disabled:opacity-50";
const ctaClass = `${ctaBase} inline-flex`;

function MethodRow({
  selected,
  title,
  description,
  priceLabel,
  onSelect,
}: {
  selected: boolean;
  title: string;
  description: string;
  priceLabel?: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] ${
        selected
          ? "border-ink bg-white/80 shadow-[0_10px_30px_-22px_rgba(28,27,26,0.5)]"
          : "border-oak/45 bg-white/40 hover:border-oak"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          selected ? "border-ink bg-ink text-white" : "border-oak bg-white"
        }`}
        aria-hidden
      >
        {selected ? <Check className="h-3 w-3" strokeWidth={2.5} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-medium text-ink">{title}</span>
          {priceLabel ? (
            <span className="shrink-0 tabular-nums text-sm text-ink">
              {priceLabel}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-sm text-ink-muted">{description}</span>
      </span>
    </button>
  );
}

export function CheckoutWizard({
  defaultEmail,
  isAuthenticated = false,
  defaultName,
}: {
  defaultEmail?: string | null;
  isAuthenticated?: boolean;
  defaultName?: string | null;
}) {
  const router = useRouter();
  const { dict, t, locale } = useTranslation();
  const {
    freeShippingThreshold,
    standardShippingFee,
    codFee,
    pickup,
    boxnow,
  } = useCommerceSettings();
  const boxnowEnabled = Boolean(boxnow.partnerId);
  const items = useCartStore((s) => s.items);
  const clear = useCartStore((s) => s.clear);
  const [step, setStep] = useState<Step>("bag");
  const topRef = useRef<HTMLDivElement>(null);
  const checkoutTracked = useRef(false);
  useEffect(() => {
    // Once per visit, as soon as the saved bag has loaded.
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    trackItems("begin_checkout", toAnalyticsItems(items));
  }, [items]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [couponPending, setCouponPending] = useState(false);
  const [shippingMethod, setShippingMethod] =
    useState<ShippingMethod>("delivery");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [boxnowLocker, setBoxnowLocker] = useState<BoxNowLocker | null>(null);
  const [accountMode, setAccountMode] = useState<AccountMode>("guest");
  const [authPending, setAuthPending] = useState(false);
  const [authError, setAuthError] = useState<
    | "invalidCredentials"
    | "checkDetails"
    | "emailExists"
    | "createdSignIn"
    | "invalidEmail"
    | "tooManyRequests"
    | null
  >(null);
  const [serverTotals, setServerTotals] = useState<{
    subtotal: number;
    discountAmount: number;
    shippingAmount: number;
    paymentFee: number;
    total: number;
  } | null>(null);

  const nameParts = (defaultName ?? "").trim().split(/\s+/);
  const [form, setForm] = useState({
    email: defaultEmail ?? "",
    phone: "",
    firstName: nameParts[0] && nameParts[0] !== "" ? nameParts[0] : "",
    lastName: nameParts.length > 1 ? nameParts.slice(1).join(" ") : "",
    line1: "",
    line2: "",
    city: "",
    postalCode: "",
    country: "GR",
  });

  const clientSubtotal = useMemo(
    () => items.reduce((n, i) => n + i.price * i.quantity, 0),
    [items]
  );

  const availablePayments = paymentMethodsForShipping(shippingMethod);
  const needsAddress = shippingMethod === "delivery";

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function messageForField(id: string) {
    if (id === "email") return dict.checkout.invalidEmail;
    if (id === "phone") return dict.checkout.phoneNeeded;
    if (id === "firstName") return dict.checkout.firstNameNeeded;
    if (id === "lastName") return dict.checkout.lastNameNeeded;
    if (id === "line1") return dict.checkout.addressNeeded;
    if (id === "city") return dict.checkout.cityNeeded;
    if (id === "postalCode") return dict.checkout.postalNeeded;
    return dict.checkout.completeAddress;
  }

  function showMissingFields(ids: string[]) {
    const next: Record<string, string> = {};
    for (const id of ids) next[id] = messageForField(id);
    setFieldErrors(next);
    setError(null);
    shakeFieldsById(ids);
  }

  function selectShipping(method: ShippingMethod) {
    setShippingMethod(method);
    const allowed = paymentMethodsForShipping(method);
    const nextPayment = allowed.includes(paymentMethod)
      ? paymentMethod
      : (allowed[0] ?? "card");
    if (nextPayment !== paymentMethod) {
      setPaymentMethod(nextPayment);
    }

    // Optimistic fees so pickup→courier doesn't flash “δωρεάν” from stale server totals.
    setServerTotals((prev) => {
      const subtotal = prev?.subtotal ?? clientSubtotal;
      const discountAmount = prev?.discountAmount ?? 0;
      const afterDiscount = Math.max(0, subtotal - discountAmount);
      const shippingAmount = shippingFeeFor(
        method,
        afterDiscount,
        freeShippingThreshold,
        standardShippingFee,
        boxnow.fee
      );
      const paymentFee = nextPayment === "cod" ? codFee : 0;
      return {
        subtotal,
        discountAmount,
        shippingAmount,
        paymentFee,
        total: afterDiscount + shippingAmount + paymentFee,
      };
    });
  }

  function couponRejectionText(
    rejection: {
      reason: string;
      minOrderAmount?: number;
    } | null
  ) {
    if (!rejection) return dict.checkout.couponInvalid;
    switch (rejection.reason) {
      case "expired":
        return dict.checkout.couponExpired;
      case "not_started":
        return dict.checkout.couponNotStarted;
      case "usage_limit":
        return dict.checkout.couponUsageLimit;
      case "min_order":
        return t((d) => d.checkout.couponMinOrder, {
          amount: formatPrice(rejection.minOrderAmount ?? 0),
        });
      default:
        return dict.checkout.couponInvalid;
    }
  }

  async function refreshTotals(opts?: { fromCouponApply?: boolean }) {
    const code = couponCode.trim() || undefined;
    const res = await validateCheckoutTotals({
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      couponCode: code,
      shippingMethod,
      paymentMethod,
    });
    if (res.ok) {
      setServerTotals({
        subtotal: res.totals.subtotal,
        discountAmount: res.totals.discountAmount,
        shippingAmount: res.totals.shippingAmount,
        paymentFee: res.totals.paymentFee,
        total: res.totals.total,
      });
      setError(null);

      if (code) {
        if (res.totals.couponCode && res.totals.discountAmount > 0) {
          setAppliedCoupon(res.totals.couponCode);
          setCouponMessage({
            tone: "ok",
            text: t((d) => d.checkout.discountApplied, {
              amount: formatPrice(res.totals.discountAmount),
            }),
          });
        } else if (opts?.fromCouponApply || appliedCoupon) {
          setAppliedCoupon(null);
          setCouponMessage({
            tone: "error",
            text: couponRejectionText(res.totals.couponRejection),
          });
        }
      } else {
        setAppliedCoupon(null);
        if (!opts?.fromCouponApply) setCouponMessage(null);
      }

      return true;
    }
    setError(res.error);
    return false;
  }

  async function applyCoupon() {
    setCouponPending(true);
    await refreshTotals({ fromCouponApply: true });
    setCouponPending(false);
  }

  function removeCoupon() {
    setCouponCode("");
    setAppliedCoupon(null);
    setCouponMessage(null);
    void validateCheckoutTotals({
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      shippingMethod,
      paymentMethod,
    }).then((res) => {
      if (res.ok) {
        setServerTotals({
          subtotal: res.totals.subtotal,
          discountAmount: res.totals.discountAmount,
          shippingAmount: res.totals.shippingAmount,
          paymentFee: res.totals.paymentFee,
          total: res.totals.total,
        });
      }
    });
  }

  useEffect(() => {
    if (items.length === 0) return;
    void refreshTotals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, shippingMethod, paymentMethod]);

  function missingContactFields() {
    const missing: string[] = [];
    if (!form.email.includes("@")) missing.push("email");
    if (!form.firstName.trim()) missing.push("firstName");
    if (!form.lastName.trim()) missing.push("lastName");
    if (!form.phone.trim()) missing.push("phone");
    return missing;
  }

  function missingAddressFields() {
    if (!needsAddress) return [];
    const missing: string[] = [];
    if (!form.line1.trim()) missing.push("line1");
    if (!form.city.trim()) missing.push("city");
    if (!form.postalCode.trim()) missing.push("postalCode");
    return missing;
  }

  function validateDetails(): string | null {
    if (!form.email.includes("@")) return dict.checkout.invalidEmail;
    if (!form.firstName || !form.lastName) return dict.checkout.completeContact;
    if (!form.phone.trim()) return dict.checkout.phoneNeeded;
    if (needsAddress && (!form.line1 || !form.city || !form.postalCode)) {
      return dict.checkout.completeAddress;
    }
    return null;
  }

  function goTo(next: Step) {
    setError(null);
    setStep(next);
    // Bring the top of the new step into view if the visitor scrolled down.
    requestAnimationFrame(() => {
      const el = topRef.current;
      if (el && el.getBoundingClientRect().top < 0) {
        el.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
  }

  function goToDelivery() {
    setError(null);
    const missing = missingContactFields();
    if (missing.length > 0) {
      showMissingFields(missing);
      return;
    }
    setFieldErrors({});
    goTo("delivery");
  }

  async function goToPayment() {
    setError(null);
    if (shippingMethod === "boxnow" && !boxnowLocker) {
      setError(dict.checkout.boxnowPick);
      return;
    }
    const missing = missingAddressFields();
    if (missing.length > 0) {
      showMissingFields(missing);
      return;
    }
    setFieldErrors({});
    const ok = await refreshTotals();
    if (ok) goTo("payment");
  }

  async function placeOrder() {
    setPending(true);
    setError(null);
    const contactMissing = missingContactFields();
    const addressMissing = missingAddressFields();
    if (shippingMethod === "boxnow" && !boxnowLocker) {
      setPending(false);
      goTo("delivery");
      window.setTimeout(() => setError(dict.checkout.boxnowPick), 50);
      return;
    }
    const detailsError = validateDetails();
    if (detailsError) {
      setPending(false);
      if (addressMissing.length > 0) {
        goTo("delivery");
        window.setTimeout(() => showMissingFields(addressMissing), 50);
      } else if (contactMissing.length > 0) {
        goTo("details");
        window.setTimeout(() => showMissingFields(contactMissing), 50);
      }
      return;
    }
    setFieldErrors({});

    const res = await placeOrderAction({
      ...form,
      couponCode: couponCode || undefined,
      shippingMethod,
      paymentMethod,
      boxnowLocker: shippingMethod === "boxnow" ? boxnowLocker : null,
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
      })),
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (paymentMethod === "card" && !res.mock && res.checkoutUrl) {
      clear();
      window.location.assign(res.checkoutUrl);
      return;
    }

    clear();
    const token = res.accessToken
      ? `&token=${encodeURIComponent(res.accessToken)}`
      : "";
    router.push(`/checkout/success?order=${res.orderNumber}${token}`);
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-oak-soft/60">
          <ShoppingBag className="h-6 w-6 text-ink-muted" strokeWidth={1.25} />
        </span>
        <p className="mt-6 font-serif text-2xl text-ink">{dict.checkout.emptyBag}</p>
        <Link
          href="/skincare"
          className="mt-7 inline-flex h-12 items-center rounded-full bg-coral px-7 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
        >
          {dict.checkout.continueShopping}
        </Link>
      </div>
    );
  }

  const fallbackShipping = shippingFeeFor(
    shippingMethod,
    clientSubtotal,
    freeShippingThreshold,
    standardShippingFee,
    boxnow.fee
  );
  const fallbackFee = paymentMethod === "cod" ? codFee : 0;
  const totals = serverTotals ?? {
    subtotal: clientSubtotal,
    discountAmount: 0,
    shippingAmount: fallbackShipping,
    paymentFee: fallbackFee,
    total: clientSubtotal + fallbackShipping + fallbackFee,
  };

  const afterDiscount = Math.max(0, totals.subtotal - totals.discountAmount);
  const remainingForFree = Math.max(
    0,
    freeShippingThreshold - afterDiscount
  );
  // Always price the courier option for delivery — never reuse pickup's €0 fee.
  const courierFee = shippingFeeFor(
    "delivery",
    afterDiscount,
    freeShippingThreshold,
    standardShippingFee,
    boxnow.fee
  );
  const courierPriceLabel =
    courierFee === 0 ? dict.checkout.free : formatPrice(standardShippingFee);
  const boxnowPriceLabel =
    courierFee === 0 || boxnow.fee === 0 ? dict.checkout.free : formatPrice(boxnow.fee);

  const resolvedShipping = shippingFeeFor(
    shippingMethod,
    afterDiscount,
    freeShippingThreshold,
    standardShippingFee,
    boxnow.fee
  );
  const shippingLabel =
    shippingMethod === "pickup"
      ? dict.checkout.free
      : resolvedShipping === 0
        ? dict.checkout.freeShipping
        : formatPrice(resolvedShipping);

  const deliveryTitle =
    shippingMethod === "pickup"
      ? dict.checkout.pickup
      : shippingMethod === "boxnow"
        ? dict.checkout.boxnow
        : dict.checkout.delivery;

  const paymentTitle =
    paymentMethod === "cod"
      ? dict.checkout.cashOnDelivery
      : dict.checkout.payByCard;

  const showAddressForm = isAuthenticated || accountMode === "guest";
  const itemCount = items.reduce((n, i) => n + i.quantity, 0);
  const stepLabels: Record<Step, string> = {
    bag: dict.checkout.stepBag,
    details: dict.checkout.stepDetails,
    delivery: dict.checkout.stepDelivery,
    payment: dict.checkout.stepPayment,
  };
  const mobileIndex = FLOW.indexOf(step);
  const deskIndex = Math.max(0, DESKTOP_FLOW.indexOf(step));

  return (
    <div ref={topRef} className="mx-auto w-full max-w-5xl scroll-mt-28">
      <header className="flex flex-col md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-x-6 md:gap-y-4">
        <h1 className="font-serif text-3xl text-ink sm:text-4xl">
          {dict.checkout.title}
        </h1>
        <div className="mt-5 md:hidden">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-semibold text-ink">{stepLabels[step]}</span>
            <span className="tabular-nums text-ink-muted">
              {t((d) => d.checkout.stepOf, {
                current: mobileIndex + 1,
                total: FLOW.length,
              })}
            </span>
          </div>
          <div
            className="mt-2.5 grid grid-cols-4 gap-1.5"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={FLOW.length}
            aria-valuenow={mobileIndex + 1}
            aria-label={stepLabels[step]}
          >
            {FLOW.map((s, i) => (
              <span key={s} className="h-1.5 overflow-hidden rounded-full bg-oak-soft">
                <span
                  className={`block h-full rounded-full bg-coral transition-[width] duration-500 ease-out ${
                    i <= mobileIndex ? "w-full" : "w-0"
                  }`}
                />
              </span>
            ))}
          </div>
        </div>
        <ol className="hidden items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] md:flex">
          {DESKTOP_FLOW.map((s, i) => {
            const done = i < deskIndex;
            const current = i === deskIndex;
            return (
              <li key={s} className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!done}
                  onClick={() => goTo(s)}
                  aria-current={current ? "step" : undefined}
                  className={`inline-flex h-8 items-center gap-2 rounded-full pl-1 pr-3.5 transition-colors ${
                    current
                      ? "bg-ink text-white"
                      : done
                        ? "bg-sage/15 text-sage-dark hover:bg-sage/25"
                        : "bg-oak-soft/60 text-ink-muted"
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full tabular-nums ${
                      current ? "bg-white/15" : "bg-white/70"
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" strokeWidth={2.5} /> : i + 1}
                  </span>
                  {stepLabels[s]}
                </button>
                {i < DESKTOP_FLOW.length - 1 ? (
                  <span
                    className={`h-px w-6 transition-colors ${done ? "bg-sage" : "bg-oak/60"}`}
                    aria-hidden
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      </header>

      <div className="mt-7 grid items-start gap-8 md:mt-10 md:grid-cols-[minmax(0,1fr)_18.5rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14">
        <div
          className={`@container min-w-0 ${step === "bag" ? "hidden md:block" : ""}`}
        >
          {step !== "bag" ? (
            <details className="group mb-7 rounded-2xl bg-white/70 ring-1 ring-oak/35 md:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex -space-x-3">
                  {items.slice(0, 3).map((i) => (
                    <span
                      key={`${i.productId}-${i.variantId}`}
                      className="relative h-10 w-10 overflow-hidden rounded-full bg-oak-soft ring-2 ring-[#fbf6f1]"
                    >
                      <Image
                        src={i.image}
                        alt=""
                        fill
                        className="object-contain p-1 mix-blend-multiply"
                        sizes="40px"
                      />
                    </span>
                  ))}
                </span>
                <span className="min-w-0 flex-1 text-sm text-ink">
                  {dict.checkout.orderSummary}
                  <span className="ml-1.5 text-ink-muted tabular-nums">({itemCount})</span>
                </span>
                <span className="text-[15px] font-semibold tabular-nums text-ink">
                  {formatPrice(totals.total)}
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-300 group-open:rotate-180"
                  strokeWidth={1.75}
                />
              </summary>
              <div className="border-t border-oak/30 px-4 pb-5 pt-1">
                <ul className="mt-5 space-y-4">
                  {items.map((i) => (
                    <li
                      key={`${i.productId}-${i.variantId}`}
                      className="flex items-center gap-3 text-sm"
                    >
                      <span className="relative h-16 w-14 shrink-0">
                        <span className="absolute inset-0 overflow-hidden rounded-xl bg-oak-soft/45">
                          <Image
                            src={i.image}
                            alt=""
                            fill
                            className="object-contain p-1.5 mix-blend-multiply"
                            sizes="56px"
                          />
                        </span>
                        <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold tabular-nums text-white">
                          {i.quantity}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="line-clamp-2 font-serif text-[15px] text-ink">
                          {i.name}
                        </span>
                        {i.variantName ? (
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {i.variantName}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 tabular-nums text-ink">
                        {formatPrice(i.price * i.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 border-t border-oak/40 pt-4">
                  <dl className="space-y-2 text-sm">
                    {step === "delivery" || step === "payment" ? (
                      <div className="grid grid-cols-[1fr_auto] gap-3">
                        <dt className="text-ink-muted">
                          {dict.checkout.selectedDelivery}
                        </dt>
                        <dd className="text-right text-ink">{deliveryTitle}</dd>
                      </div>
                    ) : null}
                    {step === "payment" ? (
                      <div className="grid grid-cols-[1fr_auto] gap-3">
                        <dt className="text-ink-muted">
                          {dict.checkout.selectedPayment}
                        </dt>
                        <dd className="text-right text-ink">{paymentTitle}</dd>
                      </div>
                    ) : null}
                    <div className="grid grid-cols-[1fr_auto] gap-3">
                      <dt className="text-ink-muted">{dict.checkout.subtotal}</dt>
                      <dd className="tabular-nums">{formatPrice(totals.subtotal)}</dd>
                    </div>
                    {totals.discountAmount > 0 ? (
                      <div className="grid grid-cols-[1fr_auto] gap-3">
                        <dt className="text-ink-muted">{dict.checkout.discount}</dt>
                        <dd className="tabular-nums">
                          −{formatPrice(totals.discountAmount)}
                        </dd>
                      </div>
                    ) : null}
                    <div className="grid grid-cols-[1fr_auto] gap-3">
                      <dt className="text-ink-muted">{dict.checkout.shipping}</dt>
                      <dd className="tabular-nums text-right">{shippingLabel}</dd>
                    </div>
                    {totals.paymentFee > 0 ? (
                      <div className="grid grid-cols-[1fr_auto] gap-3">
                        <dt className="text-ink-muted">{dict.checkout.codFee}</dt>
                        <dd className="tabular-nums">
                          {formatPrice(totals.paymentFee)}
                        </dd>
                      </div>
                    ) : null}
                    <div className="!mt-4 grid grid-cols-[1fr_auto] items-baseline gap-3 border-t border-oak/40 pt-4">
                      <dt className="text-ink">{dict.checkout.total}</dt>
                      <dd className="text-xl font-semibold leading-none tabular-nums text-ink">
                        {formatPrice(totals.total)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </details>
          ) : null}
          {error ? (
            <p
              className="mb-5 rounded-2xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral-dark"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <div
            key={step === "bag" ? "details" : step}
            className="animate-soft-enter md:rounded-2xl md:bg-white/70 md:px-8 md:pb-7 md:pt-8 md:ring-1 md:ring-oak/35 lg:px-10"
          >
            {step === "bag" || step === "details" ? (
              <>
                <div className="divide-y divide-oak/30">
                {isAuthenticated ? (
                  <div className={`${panelClass} text-sm leading-relaxed text-ink-muted first:pt-0`}>
                    {dict.checkout.signedInAs}{" "}
                    <span className="font-medium text-ink">{defaultEmail}</span>.{" "}
                    {dict.checkout.savedToAccount}
                  </div>
                ) : (
                  <section className={`${panelClass} first:pt-0`}>
                    <h2 className={sectionTitleClass}>{dict.checkout.account}</h2>
                    <p className="mt-2 text-sm text-ink-muted">
                      {dict.checkout.accountHint}
                    </p>
                    <div
                      className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-oak-soft/60 p-1"
                      role="tablist"
                      aria-label={dict.checkout.account}
                    >
                      {(
                        [
                          ["guest", dict.checkout.guest],
                          ["login", dict.checkout.signIn],
                          ["register", dict.checkout.register],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          role="tab"
                          aria-selected={accountMode === mode}
                          onClick={() => {
                            setAccountMode(mode);
                            setAuthError(null);
                          }}
                          className={`h-10 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors ${
                            accountMode === mode
                              ? "bg-ink font-bold text-white shadow-[0_6px_16px_-10px_rgba(28,27,26,0.7)]"
                              : "text-ink hover:bg-white/70"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {accountMode === "login" ? (
                      <form
                        className="mt-5 space-y-4 border-t border-oak/30 pt-5"
                        noValidate
                        onSubmit={guardRequiredForm}
                        action={async (fd) => {
                          setAuthPending(true);
                          setAuthError(null);
                          const res = await loginAction(null, fd);
                          if (res?.error) setAuthError(res.error);
                          setAuthPending(false);
                        }}
                      >
                        <input type="hidden" name="callbackUrl" value="/checkout" />
                        <div className="grid gap-4 @md:grid-cols-2">
                          <div className="@md:col-span-2">
                            <Label htmlFor="login-email">
                              {dict.checkout.email}
                            </Label>
                            <Input
                              id="login-email"
                              name="email"
                              type="email"
                              required
                              className={fieldClass}
                              autoComplete="email"
                            />
                          </div>
                          <div className="@md:col-span-2">
                            <Label htmlFor="login-password">
                              {dict.checkout.password}
                            </Label>
                            <Input
                              id="login-password"
                              name="password"
                              type="password"
                              required
                              className={fieldClass}
                              autoComplete="current-password"
                            />
                          </div>
                        </div>
                        {authError ? (
                          <p className="text-sm text-coral">
                            {dict.auth.errors[authError]}
                          </p>
                        ) : null}
                        <Button
                          type="submit"
                          className="h-12 w-full rounded-full px-7 sm:w-auto"
                          disabled={authPending}
                        >
                          {authPending
                            ? dict.checkout.signingIn
                            : dict.checkout.signInContinue}
                        </Button>
                      </form>
                    ) : null}

                    {accountMode === "register" ? (
                      <form
                        className="mt-5 space-y-4 border-t border-oak/30 pt-5"
                        noValidate
                        onSubmit={guardRequiredForm}
                        action={async (fd) => {
                          setAuthPending(true);
                          setAuthError(null);
                          const res = await registerAction(null, fd);
                          if (res?.error) setAuthError(res.error);
                          setAuthPending(false);
                        }}
                      >
                        <input type="hidden" name="callbackUrl" value="/checkout" />
                        <div className="grid gap-4 @md:grid-cols-2">
                          <div>
                            <Label htmlFor="reg-firstName">
                              {dict.checkout.firstName}
                            </Label>
                            <Input
                              id="reg-firstName"
                              name="firstName"
                              required
                              className={fieldClass}
                            />
                          </div>
                          <div>
                            <Label htmlFor="reg-lastName">
                              {dict.checkout.lastName}
                            </Label>
                            <Input
                              id="reg-lastName"
                              name="lastName"
                              required
                              className={fieldClass}
                            />
                          </div>
                          <div className="@md:col-span-2">
                            <Label htmlFor="reg-email">
                              {dict.checkout.email}
                            </Label>
                            <Input
                              id="reg-email"
                              name="email"
                              type="email"
                              required
                              className={fieldClass}
                            />
                          </div>
                          <div className="@md:col-span-2">
                            <Label htmlFor="reg-password">
                              {dict.checkout.password}
                            </Label>
                            <Input
                              id="reg-password"
                              name="password"
                              type="password"
                              required
                              minLength={8}
                              className={fieldClass}
                            />
                            <p className="mt-1 text-xs text-ink-muted">
                              {dict.checkout.passwordHint}
                            </p>
                          </div>
                        </div>
                        {authError ? (
                          <p className="text-sm text-coral">
                            {dict.auth.errors[authError]}
                          </p>
                        ) : null}
                        <Button
                          type="submit"
                          className="h-12 w-full rounded-full px-7 sm:w-auto"
                          disabled={authPending}
                        >
                          {authPending
                            ? dict.checkout.creating
                            : dict.checkout.createContinue}
                        </Button>
                      </form>
                    ) : null}
                  </section>
                )}

                {showAddressForm ? (
                  <section className={panelClass}>
                    <h2 className={sectionTitleClass}>
                      {dict.checkout.contactDetails}
                    </h2>
                    {!isAuthenticated && accountMode === "guest" ? (
                      <p className="mt-2 text-sm text-ink-muted">
                        {dict.checkout.guestHint}
                      </p>
                    ) : null}

                    <div className="mt-5 grid gap-4 @md:grid-cols-2">
                      <div>
                        <Label htmlFor="email">{dict.checkout.email}</Label>
                        <Input
                          id="email"
                          type="email"
                          value={form.email}
                          onChange={(e) => update("email", e.target.value)}
                          className={fieldClass}
                          autoComplete="email"
                          aria-invalid={Boolean(fieldErrors.email)}
                          aria-describedby={
                            fieldErrors.email ? "email-error" : undefined
                          }
                        />
                        {fieldErrors.email ? (
                          <p
                            id="email-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.email}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <Label htmlFor="phone">{dict.checkout.phoneRequired}</Label>
                        <Input
                          id="phone"
                          value={form.phone}
                          onChange={(e) => update("phone", e.target.value)}
                          className={fieldClass}
                          autoComplete="tel"
                          required
                          aria-invalid={Boolean(fieldErrors.phone)}
                          aria-describedby={
                            fieldErrors.phone ? "phone-error" : undefined
                          }
                        />
                        {fieldErrors.phone ? (
                          <p
                            id="phone-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.phone}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <Label htmlFor="firstName">{dict.checkout.firstName}</Label>
                        <Input
                          id="firstName"
                          value={form.firstName}
                          onChange={(e) => update("firstName", e.target.value)}
                          className={fieldClass}
                          autoComplete="given-name"
                          aria-invalid={Boolean(fieldErrors.firstName)}
                          aria-describedby={
                            fieldErrors.firstName ? "firstName-error" : undefined
                          }
                        />
                        {fieldErrors.firstName ? (
                          <p
                            id="firstName-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.firstName}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <Label htmlFor="lastName">{dict.checkout.lastName}</Label>
                        <Input
                          id="lastName"
                          value={form.lastName}
                          onChange={(e) => update("lastName", e.target.value)}
                          className={fieldClass}
                          autoComplete="family-name"
                          aria-invalid={Boolean(fieldErrors.lastName)}
                          aria-describedby={
                            fieldErrors.lastName ? "lastName-error" : undefined
                          }
                        />
                        {fieldErrors.lastName ? (
                          <p
                            id="lastName-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.lastName}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </section>
                ) : null}
                </div>
                {showAddressForm ? (
                  <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end md:mt-0 md:border-t md:border-oak/30 md:pt-6">
                    <button
                      type="button"
                      onClick={() => goTo("bag")}
                      className="inline-flex h-11 items-center justify-center gap-2 self-center rounded-full px-4 text-[13px] text-ink-muted transition-colors hover:bg-oak-soft/60 hover:text-ink sm:mr-auto md:hidden"
                    >
                      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                      {dict.checkout.back}
                    </button>
                    <button
                      type="button"
                      onClick={goToDelivery}
                      className={`${ctaClass} sm:w-auto sm:min-w-[16rem]`}
                    >
                      {dict.checkout.continueDelivery}
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5"
                        strokeWidth={2}
                      />
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}
            {step === "delivery" ? (
              <>
                <div className="divide-y divide-oak/30">
                <section className={`${panelClass} first:pt-0`}>
                  <h2 className={sectionTitleClass}>
                    {dict.checkout.shippingMethod}
                  </h2>
                  <div className="mt-5 space-y-2">
                    <MethodRow
                      selected={shippingMethod === "pickup"}
                      title={dict.checkout.pickup}
                      description={`${dict.checkout.pickupDesc} · ${dict.checkout.pickupReady}`}
                      priceLabel={dict.checkout.free}
                      onSelect={() => selectShipping("pickup")}
                    />
                    <MethodRow
                      selected={shippingMethod === "delivery"}
                      title={dict.checkout.delivery}
                      description={`${dict.checkout.deliveryDesc} · ${dict.checkout.deliveryEta}`}
                      priceLabel={courierPriceLabel}
                      onSelect={() => selectShipping("delivery")}
                    />
                    {boxnowEnabled ? (
                      <MethodRow
                        selected={shippingMethod === "boxnow"}
                        title={dict.checkout.boxnow}
                        description={`${dict.checkout.boxnowDesc} · ${dict.checkout.boxnowEta}`}
                        priceLabel={boxnowPriceLabel}
                        onSelect={() => selectShipping("boxnow")}
                      />
                    ) : null}
                  </div>
                  {shippingMethod === "boxnow" && boxnowEnabled ? (
                    <BoxNowPicker
                      locker={boxnowLocker}
                      onSelect={(next) => {
                        setBoxnowLocker(next);
                        setError(null);
                      }}
                      labels={{
                        choose: dict.checkout.boxnowChoose,
                        change: dict.checkout.boxnowChange,
                        selected: dict.checkout.boxnowSelected,
                        map: {
                          title: dict.checkout.boxnowMapTitle,
                          search: dict.checkout.boxnowSearch,
                          nearMe: dict.checkout.boxnowNearMe,
                          select: dict.checkout.boxnowSelect,
                          close: dict.checkout.boxnowClose,
                          zoomHint: dict.checkout.boxnowZoomHint,
                          noResults: dict.checkout.boxnowNoResults,
                          loading: dict.checkout.boxnowLoading,
                          loadError: dict.checkout.boxnowLoadError,
                          retry: dict.checkout.boxnowRetry,
                        },
                      }}
                    />
                  ) : null}
                  {shippingMethod !== "pickup" && remainingForFree > 0 ? (
                    <div className="mt-5 rounded-2xl bg-oak-soft/45 px-4 py-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="flex items-center gap-2 text-[13px] text-ink">
                          <Truck className="h-4 w-4 shrink-0 text-coral-dark" strokeWidth={1.75} />
                          {dict.checkout.freeShippingProgress}
                        </p>
                        <p className="text-xs tabular-nums text-ink-muted">
                          {formatPrice(afterDiscount)} /{" "}
                          {formatPrice(freeShippingThreshold)}
                        </p>
                      </div>
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                        <div
                          className="h-full rounded-full bg-coral transition-[width] duration-500 ease-out"
                          style={{
                            width: `${Math.min(
                              100,
                              (afterDiscount / freeShippingThreshold) * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <p className="mt-2.5 text-sm text-ink">
                        {t((d) => d.checkout.addMoreToUnlock, {
                          amount: formatPrice(remainingForFree),
                        })}
                      </p>
                    </div>
                  ) : null}
                  {shippingMethod !== "pickup" && remainingForFree === 0 ? (
                    <div className="mt-5 flex items-start gap-3 rounded-2xl bg-oak-soft/45 px-4 py-3.5">
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage text-white"
                        aria-hidden
                      >
                        <Check className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                          {dict.checkout.unlocked}
                        </p>
                        <p className="mt-1 text-sm leading-snug text-ink">
                          {dict.checkout.freeOnOrder}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {dict.checkout.freeOnOrderHint}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {shippingMethod === "pickup" ? (
                    <div className="mt-4 space-y-3 text-sm text-ink-muted">
                      <p>
                        {pickup.line1}, {pickup.postalCode} {pickup.city}
                        {" · "}
                        <a
                          href={`tel:${pickup.phone.replace(/\s/g, "")}`}
                          className="text-ink underline-offset-2 hover:underline"
                        >
                          {pickup.phone}
                        </a>
                      </p>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          {dict.checkout.pickupHours}
                        </p>
                        <dl className="mt-2 space-y-1">
                          {STORE_PICKUP.schedule.map((row) => (
                            <div
                              key={row.dayEn}
                              className="grid grid-cols-[6.5rem_1fr] gap-3 sm:grid-cols-[7.5rem_1fr]"
                            >
                              <dt className="text-ink">
                                {locale === "el" ? row.dayEl : row.dayEn}
                              </dt>
                              <dd>
                                {locale === "el" ? row.hoursEl : row.hoursEn}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </div>
                  ) : null}
                </section>
                {needsAddress ? (
                  <section className={panelClass}>
                    <h2 className={sectionTitleClass}>
                      {dict.checkout.contactShipping}
                    </h2>
                    <div className="mt-5 grid gap-4 @md:grid-cols-2">
                      <div className="@md:col-span-2">
                        <Label htmlFor="line1">{dict.checkout.address}</Label>
                        <Input
                          id="line1"
                          value={form.line1}
                          onChange={(e) => update("line1", e.target.value)}
                          className={fieldClass}
                          autoComplete="address-line1"
                          aria-invalid={Boolean(fieldErrors.line1)}
                          aria-describedby={
                            fieldErrors.line1 ? "line1-error" : undefined
                          }
                        />
                        {fieldErrors.line1 ? (
                          <p
                            id="line1-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.line1}
                          </p>
                        ) : null}
                      </div>
                      <div className="@md:col-span-2">
                        <Label htmlFor="line2">{dict.checkout.apartment}</Label>
                        <Input
                          id="line2"
                          value={form.line2}
                          onChange={(e) => update("line2", e.target.value)}
                          className={fieldClass}
                          autoComplete="address-line2"
                        />
                      </div>
                      <div>
                        <Label htmlFor="city">{dict.checkout.city}</Label>
                        <Input
                          id="city"
                          value={form.city}
                          onChange={(e) => update("city", e.target.value)}
                          className={fieldClass}
                          autoComplete="address-level2"
                          aria-invalid={Boolean(fieldErrors.city)}
                          aria-describedby={
                            fieldErrors.city ? "city-error" : undefined
                          }
                        />
                        {fieldErrors.city ? (
                          <p
                            id="city-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.city}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <Label htmlFor="postalCode">
                          {dict.checkout.postalCode}
                        </Label>
                        <Input
                          id="postalCode"
                          value={form.postalCode}
                          onChange={(e) =>
                            update("postalCode", e.target.value)
                          }
                          className={fieldClass}
                          autoComplete="postal-code"
                          aria-invalid={Boolean(fieldErrors.postalCode)}
                          aria-describedby={
                            fieldErrors.postalCode
                              ? "postalCode-error"
                              : undefined
                          }
                        />
                        {fieldErrors.postalCode ? (
                          <p
                            id="postalCode-error"
                            className="mt-1.5 text-sm text-coral"
                            role="alert"
                          >
                            {fieldErrors.postalCode}
                          </p>
                        ) : null}
                      </div>
                      <div className="@md:col-span-2">
                        <Label htmlFor="country">{dict.checkout.country}</Label>
                        <Input
                          id="country"
                          value={form.country}
                          onChange={(e) => update("country", e.target.value)}
                          className={fieldClass}
                          autoComplete="country"
                        />
                      </div>
                    </div>
                  </section>
                ) : null}
                </div>
                <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end md:mt-0 md:border-t md:border-oak/30 md:pt-6">
                  <button
                    type="button"
                    onClick={() => goTo("details")}
                    className="inline-flex h-11 items-center justify-center gap-2 self-center rounded-full px-4 text-[13px] text-ink-muted transition-colors hover:bg-oak-soft/60 hover:text-ink sm:mr-auto "
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                    {dict.checkout.back}
                  </button>
                  <button
                    type="button"
                    onClick={() => void goToPayment()}
                    className={`${ctaClass} sm:w-auto sm:min-w-[16rem]`}
                  >
                    {dict.checkout.continuePayment}
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5"
                      strokeWidth={2}
                    />
                  </button>
                </div>
              </>
            ) : null}
            {step === "payment" ? (
              <>
                <div className="divide-y divide-oak/30">
                <section className={`${panelClass} first:pt-0`}>
                  <dl className="divide-y divide-oak/30 rounded-2xl bg-white/70 px-4 ring-1 ring-oak/35 md:bg-oak-soft/35 md:ring-0">
                    {(
                      [
                        {
                          key: "details" as const,
                          label: dict.checkout.contact,
                          value: `${form.firstName} ${form.lastName} · ${form.email} · ${form.phone}`,
                        },
                        {
                          key: "delivery" as const,
                          label: deliveryTitle,
                          value: needsAddress
                            ? `${form.line1}${form.line2 ? `, ${form.line2}` : ""}, ${form.postalCode} ${form.city}`
                            : shippingMethod === "boxnow" && boxnowLocker
                              ? `${boxnowLocker.name}, ${boxnowLocker.address}`
                              : `${pickup.line1}, ${pickup.postalCode} ${pickup.city}`,
                        },
                      ]
                    ).map((row) => (
                      <div key={row.key} className="flex items-start gap-3 py-3.5">
                        <div className="min-w-0 flex-1">
                          <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                            {row.label}
                          </dt>
                          <dd className="mt-1 break-words text-sm text-ink">{row.value}</dd>
                        </div>
                        <button
                          type="button"
                          onClick={() => goTo(row.key)}
                          className="shrink-0 rounded-full px-3 py-1.5 text-[12px] text-ink-muted underline-offset-4 transition-colors hover:bg-oak-soft/60 hover:text-ink"
                        >
                          {dict.checkout.edit}
                        </button>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className={panelClass}>
                  <h2 className={sectionTitleClass}>
                    {dict.checkout.paymentMethod}
                  </h2>
                  <div className="mt-5 space-y-2">
                    {availablePayments.includes("cod") ? (
                      <MethodRow
                        selected={paymentMethod === "cod"}
                        title={dict.checkout.cashOnDelivery}
                        description={
                          shippingMethod === "boxnow"
                            ? dict.checkout.boxnowCodDesc
                            : dict.checkout.cashOnDeliveryDesc
                        }
                        priceLabel={`+${formatPrice(codFee)}`}
                        onSelect={() => setPaymentMethod("cod")}
                      />
                    ) : null}
                    {availablePayments.includes("card") ? (
                      <MethodRow
                        selected={paymentMethod === "card"}
                        title={dict.checkout.payByCard}
                        description={dict.checkout.payByCardDesc}
                        onSelect={() => setPaymentMethod("card")}
                      />
                    ) : null}
                  </div>

                  {paymentMethod === "card" ? (
                    <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                      {dict.checkout.paymentSecure}
                    </p>
                  ) : null}

                  <p className="mt-5 border-t border-oak/30 pt-4 text-xs leading-relaxed text-ink-muted">
                    {dict.checkout.agreeTerms}
                  </p>
                </section>
                </div>
                <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end md:mt-0 md:border-t md:border-oak/30 md:pt-6">
                  <button
                    type="button"
                    onClick={() => goTo("delivery")}
                    className="inline-flex h-11 items-center justify-center gap-2 self-center rounded-full px-4 text-[13px] text-ink-muted transition-colors hover:bg-oak-soft/60 hover:text-ink sm:mr-auto "
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                    {dict.checkout.back}
                  </button>
                  <button
                    type="button"
                    onClick={() => void placeOrder()}
                    disabled={pending}
                    className={`${ctaClass} sm:w-auto sm:min-w-[16rem]`}
                  >
                    {pending ? (
                      dict.checkout.placingOrder
                    ) : (
                      <>
                        {dict.checkout.placeOrder}
                        <span className="font-normal opacity-80 md:max-lg:hidden">
                        · {formatPrice(totals.total)}
                      </span>
                      </>
                    )}
                    {!pending ? (
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5"
                        strokeWidth={2}
                      />
                    ) : null}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>

        <aside
          className={`md:sticky md:top-24 ${step === "bag" ? "animate-soft-enter md:animate-none" : "hidden md:block"}`}
        >
          <div className={summaryClass}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className={sectionTitleClass}>{dict.checkout.orderSummary}</h2>
              <span className="text-xs tabular-nums text-ink-muted">
                {t((d) => d.checkout.itemsCount, { count: itemCount })}
              </span>
            </div>
            <ul className="mt-5 space-y-4">
              {items.map((i) => (
                <li
                  key={`${i.productId}-${i.variantId}`}
                  className="flex items-center gap-3 text-sm"
                >
                  <span className="relative h-16 w-14 shrink-0">
                    <span className="absolute inset-0 overflow-hidden rounded-xl bg-oak-soft/45">
                      <Image
                        src={i.image}
                        alt=""
                        fill
                        className="object-contain p-1.5 mix-blend-multiply"
                        sizes="56px"
                      />
                    </span>
                    <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold tabular-nums text-white">
                      {i.quantity}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="line-clamp-2 font-serif text-[15px] text-ink">
                      {i.name}
                    </span>
                    {i.variantName ? (
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {i.variantName}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink">
                    {formatPrice(i.price * i.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-oak/40 pt-5">
              <div className="flex items-stretch gap-2">
                <Input
                  id="coupon"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    setCouponMessage(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void applyCoupon();
                    }
                  }}
                  placeholder={dict.checkout.enterCode}
                  className="h-11 min-w-0 flex-1 rounded-full border-oak/50 bg-white/70 px-5 uppercase focus-visible:ring-coral/50"
                  aria-label={dict.checkout.coupon}
                  autoComplete="off"
                />
                {appliedCoupon ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 shrink-0 rounded-full px-5"
                    onClick={removeCoupon}
                  >
                    {dict.checkout.removeCoupon}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 shrink-0 rounded-full px-5"
                    disabled={couponPending || !couponCode.trim()}
                    onClick={() => void applyCoupon()}
                  >
                    {dict.checkout.apply}
                  </Button>
                )}
              </div>
              {couponMessage ? (
                <p
                  className={`mt-3 text-sm ${
                    couponMessage.tone === "ok"
                      ? "text-sage-dark"
                      : "text-coral"
                  }`}
                  role="status"
                >
                  {couponMessage.text}
                </p>
              ) : null}
            </div>
            <div className="mt-5 border-t border-oak/40 pt-4">
              <dl className="space-y-2 text-sm">
                {step === "delivery" || step === "payment" ? (
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <dt className="text-ink-muted">
                      {dict.checkout.selectedDelivery}
                    </dt>
                    <dd className="text-right text-ink">{deliveryTitle}</dd>
                  </div>
                ) : null}
                {step === "payment" ? (
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <dt className="text-ink-muted">
                      {dict.checkout.selectedPayment}
                    </dt>
                    <dd className="text-right text-ink">{paymentTitle}</dd>
                  </div>
                ) : null}
                <div className="grid grid-cols-[1fr_auto] gap-3">
                  <dt className="text-ink-muted">{dict.checkout.subtotal}</dt>
                  <dd className="tabular-nums">{formatPrice(totals.subtotal)}</dd>
                </div>
                {totals.discountAmount > 0 ? (
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <dt className="text-ink-muted">{dict.checkout.discount}</dt>
                    <dd className="tabular-nums">
                      −{formatPrice(totals.discountAmount)}
                    </dd>
                  </div>
                ) : null}
                <div className="grid grid-cols-[1fr_auto] gap-3">
                  <dt className="text-ink-muted">{dict.checkout.shipping}</dt>
                  <dd className="tabular-nums text-right">{shippingLabel}</dd>
                </div>
                {totals.paymentFee > 0 ? (
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <dt className="text-ink-muted">{dict.checkout.codFee}</dt>
                    <dd className="tabular-nums">
                      {formatPrice(totals.paymentFee)}
                    </dd>
                  </div>
                ) : null}
                <div className="!mt-4 grid grid-cols-[1fr_auto] items-baseline gap-3 border-t border-oak/40 pt-4">
                  <dt className="text-ink">{dict.checkout.total}</dt>
                  <dd className="text-xl font-semibold leading-none tabular-nums text-ink">
                    {formatPrice(totals.total)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
          {step === "bag" ? (
            <button
              type="button"
              onClick={() => goTo("details")}
              className={`${ctaClass} mt-5 md:hidden`}
            >
              {dict.checkout.continueToDetails}
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5"
                strokeWidth={2}
              />
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
