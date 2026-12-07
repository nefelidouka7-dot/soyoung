"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";
import type { BoxNowLocker } from "@/lib/checkout-options";
import type { BoxNowMapLabels } from "@/features/checkout/components/boxnow-map";
import { LockerPhoto } from "@/features/checkout/components/locker-photo";

// Leaflet touches `window`: load the map only in the browser, when opened.
const BoxNowMap = dynamic(() => import("@/features/checkout/components/boxnow-map"), {
  ssr: false,
});

export function BoxNowPicker({
  locker,
  onSelect,
  labels,
}: {
  locker: BoxNowLocker | null;
  onSelect: (locker: BoxNowLocker) => void;
  labels: {
    choose: string;
    change: string;
    selected: string;
    map: BoxNowMapLabels;
  };
}) {
  const [open, setOpen] = useState(false);

  // The map covers the page while open: keep the page behind it still.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="mt-4">
      {locker ? (
        <div className="flex items-start gap-3 rounded-2xl bg-oak-soft/45 p-3 pr-4">
          {locker.image ? (
            <LockerPhoto
              src={locker.image}
              alt={locker.name}
              className="h-[72px] w-[96px] shrink-0 sm:h-[84px] sm:w-[112px]"
            />
          ) : (
            <MapPin className="ml-1 mt-1 h-4 w-4 shrink-0 text-coral-dark" strokeWidth={1.75} />
          )}
          <div className="min-w-0 flex-1 py-0.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-ink-muted">
              {labels.selected}
            </p>
            <p className="mt-1 text-sm font-medium text-ink">{locker.name}</p>
            <p className="text-sm text-ink-muted">
              {locker.address}
              {locker.postalCode ? `, ${locker.postalCode}` : ""}
            </p>
            {locker.note ? (
              <p className="mt-1 text-[12px] italic leading-snug text-ink-muted">{locker.note}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="shrink-0 rounded-full px-3 py-1.5 text-[12px] text-ink-muted transition-colors hover:bg-white/70 hover:text-ink"
          >
            {labels.change}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-ink px-5 text-[13px] font-medium text-ink transition-colors hover:bg-ink hover:text-white"
        >
          <MapPin className="h-4 w-4" strokeWidth={1.75} />
          {labels.choose}
        </button>
      )}

      {/* On <body>: the checkout card animates with a transform, which would
          trap a fixed overlay inside it. */}
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/35 backdrop-blur-[2px] md:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={labels.map.title}
              onClick={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              <div className="h-full w-full md:h-[min(720px,90vh)] md:max-w-[1100px] md:rounded-2xl md:shadow-[0_30px_80px_-30px_rgba(28,27,26,0.6)]">
                <BoxNowMap
                  initialLockerId={locker?.id}
                  labels={labels.map}
                  onClose={() => setOpen(false)}
                  onSelect={(next) => {
                    onSelect(next);
                    setOpen(false);
                  }}
                />
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
