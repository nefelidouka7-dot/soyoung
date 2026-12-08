"use client";

import { useEffect } from "react";
import { useCommerceSettings } from "@/lib/commerce-settings";
import {
  COOKIE_CONSENT_EVENT,
  hasAnalyticsConsent,
  startAnalytics,
} from "@/lib/analytics";

/** Starts GA4 when a measurement ID is set in Settings and the visitor has accepted cookies. */
export function GoogleAnalytics() {
  const { gaMeasurementId } = useCommerceSettings();

  useEffect(() => {
    if (!gaMeasurementId) return;
    if (hasAnalyticsConsent()) {
      startAnalytics(gaMeasurementId);
      return;
    }
    const onConsent = (e: Event) => {
      if ((e as CustomEvent).detail === "accepted") startAnalytics(gaMeasurementId);
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent);
  }, [gaMeasurementId]);

  return null;
}
