"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";

/** A locker's photo; a soft placeholder while it loads or if it has none. */
export function LockerPhoto({
  src,
  alt,
  loading,
  className,
}: {
  src: string | null;
  alt: string;
  loading?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const show = src && !failed;
  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-oak-soft ${loading ? "animate-pulse" : ""} ${className ?? ""}`}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- BOX NOW's own image host
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : !loading ? (
        <span className="flex h-full w-full items-center justify-center text-ink-muted/60">
          <MapPin className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        </span>
      ) : null}
    </div>
  );
}
