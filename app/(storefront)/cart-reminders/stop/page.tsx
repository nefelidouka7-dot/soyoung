import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { optOutOfCartReminders } from "@/server/services/abandoned-carts";
import { getLocale } from "@/lib/i18n/server";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Cart reminders", robots: NO_INDEX };

async function stopReminders(formData: FormData) {
  "use server";
  const token = String(formData.get("c") ?? "");
  if (token && token.length <= 64) await optOutOfCartReminders(token);
  redirect("/cart-reminders/stop?done=1");
}

/**
 * Unsubscribe link of the cart reminder email. A button, not an automatic
 * opt-out on visit: mail scanners open links and would unsubscribe people.
 */
export default async function StopCartRemindersPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; done?: string }>;
}) {
  const [{ c, done }, locale] = await Promise.all([searchParams, getLocale()]);
  const el = locale === "el";

  return (
    <div className="container-page flex flex-col items-center py-20 text-center">
      <h1 className="font-serif text-2xl text-ink sm:text-3xl">
        {el ? "Υπενθυμίσεις καλαθιού" : "Cart reminders"}
      </h1>
      {done ? (
        <p className="mt-3 max-w-md text-sm text-ink-muted">
          {el
            ? "Έγινε. Δεν θα λάβεις άλλες υπενθυμίσεις για το καλάθι σου."
            : "Done. You won't get any more cart reminders."}
        </p>
      ) : c ? (
        <form
          action={stopReminders}
          className="mt-6 flex flex-col items-center gap-4"
        >
          <p className="max-w-md text-sm text-ink-muted">
            {el
              ? "Θέλεις να σταματήσεις τα emails που σου θυμίζουν ένα καλάθι που άφησες;"
              : "Stop the emails that remind you about a bag you left?"}
          </p>
          <input type="hidden" name="c" value={c} />
          <button
            type="submit"
            className="inline-flex h-12 items-center rounded-full bg-ink px-7 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-ink/85"
          >
            {el ? "Να μη λαμβάνω υπενθυμίσεις" : "Stop reminders"}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-ink-muted">
          {el ? "Ο σύνδεσμος δεν είναι έγκυρος." : "This link isn't valid."}
        </p>
      )}
      <Link href="/" className="mt-8 text-sm text-ink underline underline-offset-4">
        {el ? "Στην αρχική" : "Back to the shop"}
      </Link>
    </div>
  );
}
