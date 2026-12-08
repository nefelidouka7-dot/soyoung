import {
  COD_FEE,
  STANDARD_SHIPPING_FEE,
  STORE_PICKUP,
  BOXNOW_FEE,
} from "@/lib/checkout-options";
import { FREE_SHIPPING_THRESHOLD, STORE_NAME } from "@/lib/utils";
import { GA_MEASUREMENT_ID_PATTERN } from "@/lib/analytics";

export const STORE_SETTING_KEY = "store";

export type StorePickupSettings = {
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  postalCode: string;
  country: string;
  phone: string;
};

/** Business details shown on the contact page (address/phone come from pickup). */
export type StoreBusinessSettings = {
  email: string;
  /** Επωνυμία */
  legalName: string;
  /** ΑΦΜ */
  vatNumber: string;
  /** ΔΟΥ */
  taxOffice: string;
  /** Αριθμός ΓΕΜΗ */
  gemi: string;
};

/** BOX NOW parcel lockers. Offered at checkout only once a partner ID is set. */
export type StoreBoxNowSettings = {
  partnerId: string;
  fee: number;
};

export type StoreSettings = {
  name: string;
  currency: string;
  freeShippingThreshold: number;
  standardShippingFee: number;
  codFee: number;
  pickup: StorePickupSettings;
  business: StoreBusinessSettings;
  boxnow: StoreBoxNowSettings;
  /** Google Analytics 4 measurement ID (G-…); empty means analytics is off. */
  gaMeasurementId: string;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: STORE_NAME,
  currency: "EUR",
  freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
  standardShippingFee: STANDARD_SHIPPING_FEE,
  codFee: COD_FEE,
  pickup: {
    name: STORE_PICKUP.name,
    line1: STORE_PICKUP.line1,
    line2: STORE_PICKUP.line2 ?? null,
    city: STORE_PICKUP.city,
    postalCode: STORE_PICKUP.postalCode,
    country: STORE_PICKUP.country,
    phone: STORE_PICKUP.phone,
  },
  business: {
    email: "",
    legalName: "",
    vatNumber: "",
    taxOffice: "",
    gemi: "",
  },
  boxnow: {
    partnerId: "",
    fee: BOXNOW_FEE,
  },
  gaMeasurementId: "",
};

function positive(n: unknown, fallback: number) {
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

function str(n: unknown, fallback: string) {
  return typeof n === "string" && n.trim() ? n.trim() : fallback;
}

export function parseStoreSettings(value: unknown): StoreSettings {
  const base = DEFAULT_STORE_SETTINGS;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return base;
  }
  const v = value as Record<string, unknown>;
  const pickupRaw =
    v.pickup && typeof v.pickup === "object" && !Array.isArray(v.pickup)
      ? (v.pickup as Record<string, unknown>)
      : {};
  const boxnowRaw =
    v.boxnow && typeof v.boxnow === "object" && !Array.isArray(v.boxnow)
      ? (v.boxnow as Record<string, unknown>)
      : {};
  const businessRaw =
    v.business && typeof v.business === "object" && !Array.isArray(v.business)
      ? (v.business as Record<string, unknown>)
      : {};

  return {
    name: str(v.name, base.name),
    currency: str(v.currency, base.currency),
    freeShippingThreshold: positive(
      v.freeShippingThreshold,
      base.freeShippingThreshold
    ),
    standardShippingFee: positive(
      v.standardShippingFee,
      base.standardShippingFee
    ),
    codFee: positive(v.codFee, base.codFee),
    pickup: {
      name: str(pickupRaw.name, base.pickup.name),
      line1: str(pickupRaw.line1, base.pickup.line1),
      line2:
        pickupRaw.line2 == null || pickupRaw.line2 === ""
          ? null
          : str(pickupRaw.line2, base.pickup.line2 ?? ""),
      city: str(pickupRaw.city, base.pickup.city),
      postalCode: str(pickupRaw.postalCode, base.pickup.postalCode),
      country: str(pickupRaw.country, base.pickup.country),
      phone: str(pickupRaw.phone, base.pickup.phone),
    },
    business: {
      email: str(businessRaw.email, base.business.email),
      legalName: str(businessRaw.legalName, base.business.legalName),
      vatNumber: str(businessRaw.vatNumber, base.business.vatNumber),
      taxOffice: str(businessRaw.taxOffice, base.business.taxOffice),
      gemi: str(businessRaw.gemi, base.business.gemi),
    },
    boxnow: {
      partnerId:
        typeof boxnowRaw.partnerId === "string" || typeof boxnowRaw.partnerId === "number"
          ? String(boxnowRaw.partnerId).trim()
          : base.boxnow.partnerId,
      fee: positive(boxnowRaw.fee, base.boxnow.fee),
    },
    gaMeasurementId:
      typeof v.gaMeasurementId === "string" && GA_MEASUREMENT_ID_PATTERN.test(v.gaMeasurementId.trim())
        ? v.gaMeasurementId.trim()
        : base.gaMeasurementId,
  };
}
