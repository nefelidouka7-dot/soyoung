"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCartStore, type CartLine } from "@/features/cart/store";

/**
 * Puts the reminder email's bag back in the browser and continues to checkout.
 * Waits for the saved bag to load first, or loading it would undo this.
 */
export function ResumeCart({ lines }: { lines: CartLine[] }) {
  const router = useRouter();
  const hydrated = useCartStore((s) => s.hydrated);
  const done = useRef(false);

  useEffect(() => {
    if (!hydrated || done.current) return;
    done.current = true;
    useCartStore.getState().setFromServer(lines);
    router.replace("/checkout");
  }, [hydrated, lines, router]);

  return null;
}
