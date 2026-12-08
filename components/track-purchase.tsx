"use client";

import { useEffect } from "react";
import { trackEvent, type AnalyticsItem } from "@/lib/analytics";

const SENT_KEY = "soyoung-ga-purchases";

/** Sends GA4's purchase event once per order, even if the page is reloaded. */
export function TrackPurchase({
  orderNumber,
  value,
  shipping,
  coupon,
  items,
}: {
  orderNumber: string;
  value: number;
  shipping: number;
  coupon: string | null;
  items: AnalyticsItem[];
}) {
  useEffect(() => {
    let sent: string[] = [];
    try {
      sent = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]");
      if (!Array.isArray(sent)) sent = [];
    } catch {
      sent = [];
    }
    if (sent.includes(orderNumber)) return;

    trackEvent("purchase", {
      transaction_id: orderNumber,
      currency: "EUR",
      value,
      shipping,
      ...(coupon ? { coupon } : {}),
      items,
    });
    try {
      window.localStorage.setItem(SENT_KEY, JSON.stringify([...sent, orderNumber].slice(-20)));
    } catch {
      /* private mode: GA also de-duplicates by transaction_id */
    }
  }, [orderNumber, value, shipping, coupon, items]);

  return null;
}
