"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "@/lib/i18n/use-translation";

import { COOKIE_CONSENT_EVENT, COOKIE_CONSENT_KEY as STORAGE_KEY } from "@/lib/analytics";

type Consent = "accepted" | "rejected";

export function CookieBanner() {
  const { dict } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored !== "accepted" && stored !== "rejected") {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  function choose(value: Consent) {
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
      window.dispatchEvent(
        new CustomEvent(COOKIE_CONSENT_EVENT, { detail: value })
      );
    } catch {
      /* ignore */
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    // A small card in the corner rather than a full-width bar, so it never
    // hides the checkout or the add-to-bag button while the visitor decides.
    <div
      className="fixed inset-x-3 bottom-3 z-[60] rounded-2xl border border-oak/40 bg-bg/95 p-4 shadow-[0_12px_40px_-12px_rgba(43,41,39,0.28)] backdrop-blur-sm sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[23rem] sm:p-5"
      role="dialog"
      aria-label={dict.cookies.title}
    >
      <p className="font-serif text-base text-ink sm:text-lg">{dict.cookies.title}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
        {dict.cookies.body}{" "}
        <Link href="/cookies" className="underline underline-offset-2">
          {dict.cookies.learnMore}
        </Link>
      </p>
      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose("rejected")}
          className="inline-flex h-10 items-center justify-center rounded-full border border-ink/20 px-4 text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink/40"
        >
          {dict.cookies.reject}
        </button>
        <button
          type="button"
          onClick={() => choose("accepted")}
          className="inline-flex h-10 items-center justify-center rounded-full bg-coral px-4 text-[11px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
        >
          {dict.cookies.accept}
        </button>
      </div>
    </div>
  );
}
