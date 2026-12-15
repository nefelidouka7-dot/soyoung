import type { Metadata } from "next";
import Link from "next/link";
import { cartLinesForToken } from "@/server/services/abandoned-carts";
import { ResumeCart } from "@/features/checkout/components/resume-cart";
import { getLocale } from "@/lib/i18n/server";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Checkout", robots: NO_INDEX };

/** "Complete your order" link from the cart reminder email. */
export default async function ResumeCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const [{ c }, locale] = await Promise.all([searchParams, getLocale()]);
  const lines = c && c.length <= 64 ? await cartLinesForToken(c) : null;
  const el = locale === "el";

  if (lines && lines.length > 0) {
    return (
      <div className="container-page py-20 text-center text-sm text-ink-muted">
        <ResumeCart lines={lines} />
        {el ? "Φόρτωση του καλαθιού σου…" : "Loading your bag…"}
      </div>
    );
  }

  return (
    <div className="container-page flex flex-col items-center py-20 text-center">
      <h1 className="font-serif text-2xl text-ink sm:text-3xl">
        {el ? "Το καλάθι δεν είναι πια διαθέσιμο" : "This bag is no longer available"}
      </h1>
      <p className="mt-3 max-w-md text-sm text-ink-muted">
        {el
          ? "Τα προϊόντα του εξαντλήθηκαν ή ο σύνδεσμος έληξε. Ρίξε μια ματιά στις νέες παραλαβές."
          : "Its products sold out or the link has expired. Have a look at what's new."}
      </p>
      <Link
        href="/new-in"
        className="mt-7 inline-flex h-12 items-center rounded-full bg-coral px-7 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
      >
        {el ? "Νέες παραλαβές" : "New in"}
      </Link>
    </div>
  );
}
