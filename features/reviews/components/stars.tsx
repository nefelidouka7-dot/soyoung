import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only star rating; fractions fill the last star partly. */
export function Stars({
  rating,
  className,
  size = "h-4 w-4",
  label,
}: {
  rating: number;
  className?: string;
  size?: string;
  /** Accessible text, e.g. "4.5 από 5 αστέρια". */
  label?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center gap-0.5", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {Array.from({ length: 5 }).map((_, i) => {
        const fill = Math.max(0, Math.min(1, rating - i));
        return (
          <span key={i} className={cn("relative inline-block", size)}>
            <Star className={cn("absolute inset-0 text-oak", size)} strokeWidth={1.5} />
            {fill > 0 ? (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className={cn("fill-coral text-coral", size)} strokeWidth={1.5} />
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}
