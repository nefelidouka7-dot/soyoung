export const SHIPPING_METHODS = ["delivery", "boxnow", "pickup"] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export const PAYMENT_METHODS = ["card", "cod"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const STANDARD_SHIPPING_FEE = 4.9;
export const COD_FEE = 2;
/** Default BOX NOW locker fee until the shop sets its own in Settings. */
export const BOXNOW_FEE = 2.9;

/** Physical store used for pickup orders. */
export const STORE_PICKUP = {
  name: "SoYoung Κοζάνη",
  line1: "Μακεδονομάχων 21",
  line2: undefined as string | undefined,
  city: "Κοζάνη",
  postalCode: "50100",
  country: "GR",
  phone: "+30 2461 025391",
  schedule: [
    {
      dayEl: "Δευτέρα",
      dayEn: "Monday",
      hoursEl: "10:00–14:30",
      hoursEn: "10:00 a.m.–2:30 p.m.",
    },
    {
      dayEl: "Τρίτη",
      dayEn: "Tuesday",
      hoursEl: "10:00–14:00, 17:30–21:00",
      hoursEn: "10:00 a.m.–2:00 p.m., 5:30–9:00 p.m.",
    },
    {
      dayEl: "Τετάρτη",
      dayEn: "Wednesday",
      hoursEl: "10:00–14:30",
      hoursEn: "10:00 a.m.–2:30 p.m.",
    },
    {
      dayEl: "Πέμπτη",
      dayEn: "Thursday",
      hoursEl: "10:00–14:00, 17:30–21:00",
      hoursEn: "10:00 a.m.–2:00 p.m., 5:30–9:00 p.m.",
    },
    {
      dayEl: "Παρασκευή",
      dayEn: "Friday",
      hoursEl: "10:00–14:00, 17:30–21:00",
      hoursEn: "10:00 a.m.–2:00 p.m., 5:30–9:00 p.m.",
    },
    {
      dayEl: "Σάββατο",
      dayEn: "Saturday",
      hoursEl: "10:00–15:00",
      hoursEn: "10:00 a.m.–3:00 p.m.",
    },
    {
      dayEl: "Κυριακή",
      dayEn: "Sunday",
      hoursEl: "Κλειστά",
      hoursEn: "Closed",
    },
  ],
} as const;

/** @deprecated use STORE_PICKUP */
export const STORE_PICKUP_ADDRESS = STORE_PICKUP;

export function isShippingMethod(value: unknown): value is ShippingMethod {
  return (
    typeof value === "string" &&
    (SHIPPING_METHODS as readonly string[]).includes(value)
  );
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (
    typeof value === "string" &&
    (PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

/** COD is paid to the courier or, with BOX NOW, by card at the locker. */
export function paymentMethodsForShipping(
  shippingMethod: ShippingMethod
): PaymentMethod[] {
  if (shippingMethod === "pickup") return ["card"];
  return ["card", "cod"];
}

export function isPaymentAllowed(
  shippingMethod: ShippingMethod,
  paymentMethod: PaymentMethod
): boolean {
  return paymentMethodsForShipping(shippingMethod).includes(paymentMethod);
}

export function isOfflinePayment(method: PaymentMethod): boolean {
  return method === "cod";
}

export function shippingFeeFor(
  shippingMethod: ShippingMethod,
  afterDiscount: number,
  freeThreshold: number,
  standardFee: number = STANDARD_SHIPPING_FEE,
  boxnowFee: number = BOXNOW_FEE
): number {
  if (shippingMethod === "pickup") return 0;
  if (afterDiscount >= freeThreshold) return 0;
  return shippingMethod === "boxnow" ? boxnowFee : standardFee;
}

/** A locker picked on the BOX NOW map. */
export type BoxNowLocker = {
  id: string;
  name: string;
  address: string;
  postalCode: string;
  /** Shown at checkout only; not stored with the order. */
  image?: string | null;
  note?: string | null;
};

/** BOX NOW sends "Street 1, City" style lines; the city is the part after the last comma. */
export function boxnowLockerCity(locker: BoxNowLocker): string {
  const parts = locker.address.split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

/** Most units of one product per order (enforced in the cart and on the server). */
export const MAX_QTY_PER_LINE = 10;
