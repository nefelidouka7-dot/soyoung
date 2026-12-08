/**
 * Google Analytics 4, loaded only after the visitor accepts optional cookies.
 *
 * Events can be sent before GA has loaded (a page's effects run before the
 * layout's): they wait in a queue and go out once GA starts, or are dropped
 * if the visitor never consents.
 */

export const COOKIE_CONSENT_KEY = "soyoung-cookie-consent";
export const COOKIE_CONSENT_EVENT = "soyoung:cookie-consent";

/** A GA4 web stream's measurement ID, e.g. G-AB12CD34EF. */
export const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,16}$/;

export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_variant?: string;
  price: number;
  quantity: number;
};

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

const MAX_QUEUE = 20;
let queue: [string, Record<string, unknown>][] = [];
let started = false;

export function hasAnalyticsConsent() {
  try {
    return window.localStorage.getItem(COOKIE_CONSENT_KEY) === "accepted";
  } catch {
    return false;
  }
}

/** Loads gtag.js once and sends any queued events. */
export function startAnalytics(measurementId: string) {
  if (started || typeof window === "undefined") return;
  if (!GA_MEASUREMENT_ID_PATTERN.test(measurementId)) return;
  started = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js reads the arguments object itself, so push it unchanged.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  // Consent covers analytics only: nothing for ads.
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("js", new Date());
  window.gtag("config", measurementId);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);

  for (const [name, params] of queue) window.gtag("event", name, params);
  queue = [];
}

/** Sends a GA4 event, or queues it until GA has loaded. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  if (started && window.gtag) {
    window.gtag("event", name, params);
  } else if (queue.length < MAX_QUEUE) {
    queue.push([name, params]);
  }
}

/** GA4 ecommerce: value is the items' total, in EUR. */
export function trackItems(
  name: "view_item" | "add_to_cart" | "begin_checkout",
  items: AnalyticsItem[],
  extra: Record<string, unknown> = {}
) {
  const value = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  trackEvent(name, { currency: "EUR", value: Math.round(value * 100) / 100, items, ...extra });
}
