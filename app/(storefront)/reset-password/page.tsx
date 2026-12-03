import { Suspense } from "react";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";
import ResetPasswordClient from "./reset-password-client";

export const metadata: Metadata = { robots: NO_INDEX };

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="container-page py-16 text-center text-sm text-ink-muted">
          …
        </div>
      }
    >
      <ResetPasswordClient />
    </Suspense>
  );
}
