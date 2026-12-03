"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { TiktokPreview } from "@/lib/tiktok";
import { TiktokVideoCard } from "./tiktok-video-card";

/**
 * How much video this device should play on its own:
 * - full: every video in view plays (muted, looping), paused off-screen;
 * - lite: weak device or slow network: only the most visible video has a
 *   player at all, the others stay posters;
 * - tap: the visitor asked for less (reduced motion, data saver): nothing
 *   plays until tapped.
 */
type Tier = "full" | "lite" | "tap";

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

function readTier(): Tier {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: NetworkInfo;
  };
  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    nav.connection?.saveData
  ) {
    return "tap";
  }
  const slowNetwork = ["slow-2g", "2g", "3g"].includes(
    nav.connection?.effectiveType ?? ""
  );
  const lowMemory = (nav.deviceMemory ?? 8) <= 4;
  const fewCores = (nav.hardwareConcurrency ?? 8) <= 4;
  return slowNetwork || lowMemory || fewCores ? "lite" : "full";
}

function subscribeTier(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** null on the server and during hydration: only posters, no players. */
function useTier(): Tier | null {
  return useSyncExternalStore(subscribeTier, readTier, () => null);
}

const PLAY_RATIO = 0.6;

type Props = {
  previews: TiktokPreview[];
  posterFallback: string | null;
  productName: string;
  playLabel: string;
  viewOnTiktok: string;
};

export function TiktokVideoRail({
  previews,
  posterFallback,
  productName,
  playLabel,
  viewOnTiktok,
}: Props) {
  const tier = useTier();
  const listRef = useRef<HTMLUListElement>(null);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [tapped, setTapped] = useState<string | null>(null);

  useEffect(() => {
    const items = listRef.current?.querySelectorAll<HTMLElement>("[data-tt]");
    if (!items?.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        setRatios((prev) => {
          const next = { ...prev };
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.tt!;
            next[id] = e.isIntersecting ? e.intersectionRatio : 0;
          }
          return next;
        });
        setSeen((prev) => {
          let next = prev;
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.tt!;
            if (e.intersectionRatio >= PLAY_RATIO && !prev[id]) {
              next = next === prev ? { ...prev } : next;
              next[id] = true;
            }
          }
          return next;
        });
      },
      { threshold: [0, 0.25, PLAY_RATIO, 0.85, 1] }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [previews]);

  // The one video lite devices play: the most visible, or the one tapped.
  let liteId: string | null = null;
  if (tapped && (ratios[tapped] ?? 0) > 0) {
    liteId = tapped;
  } else {
    let best = 0;
    for (const p of previews) {
      const r = ratios[p.id] ?? 0;
      if (r >= PLAY_RATIO && r > best) {
        best = r;
        liteId = p.id;
      }
    }
  }

  function state(id: string): { mounted: boolean; playing: boolean } {
    const visible = (ratios[id] ?? 0) >= PLAY_RATIO;
    if (tier === "full") {
      const mounted = Boolean(seen[id]) || tapped === id;
      return { mounted, playing: mounted && (visible || tapped === id) };
    }
    if (tier === "lite") {
      const on = liteId === id;
      return { mounted: on, playing: on };
    }
    // "tap", or not yet known (server render, hydration).
    const on = tapped === id;
    return { mounted: on, playing: on };
  }

  return (
    <ul
      ref={listRef}
      className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
    >
      {previews.map((p) => {
        const s = state(p.id);
        return (
          <li key={p.id} data-tt={p.id} className="w-[15.5rem] shrink-0 snap-start">
            <TiktokVideoCard
              id={p.id}
              url={p.url}
              author={p.author}
              caption={p.title}
              thumbnailUrl={p.thumbnailUrl}
              posterFallback={posterFallback}
              productName={productName}
              playLabel={playLabel}
              viewOnTiktok={viewOnTiktok}
              mounted={s.mounted}
              playing={s.playing}
              onTap={() => setTapped(p.id)}
            />
          </li>
        );
      })}
    </ul>
  );
}
