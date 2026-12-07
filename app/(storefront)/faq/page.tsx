import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { getLocale } from "@/lib/i18n/server";
import { faqJsonLd, RETURN_DAYS } from "@/lib/seo";
import type { StoreSettings } from "@/lib/store-settings";
import { formatPrice } from "@/lib/utils";
import { getStoreSettings } from "@/server/repositories/store-settings.repository";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return locale === "en"
    ? {
        title: "FAQ: Korean skincare, shipping and returns",
        description:
          "Answers about Korean skincare routines, shipping across Greece, payment, store pickup in Kozani and returns at SoYoung.",
        alternates: { canonical: "/faq" },
      }
    : {
        title: "Συχνές ερωτήσεις: κορεάτικα καλλυντικά, αποστολές, επιστροφές",
        description:
          "Τι είναι τα κορεάτικα καλλυντικά, πώς φτιάχνεις ρουτίνα K-beauty, κόστος και χρόνοι αποστολής σε όλη την Ελλάδα, πληρωμή, παραλαβή από το κατάστημα στην Κοζάνη και επιστροφές.",
        alternates: { canonical: "/faq" },
      };
}

type Faq = { q: string; a: string; link?: { href: string; label: string } };

function greekFaqs(s: StoreSettings): Faq[] {
  const fee = formatPrice(s.standardShippingFee);
  const free = formatPrice(s.freeShippingThreshold);
  const cod = formatPrice(s.codFee);
  // BOX NOW is offered only once its partner ID is set in Settings.
  const boxnow = s.boxnow.partnerId ? formatPrice(s.boxnow.fee) : null;
  return [
    {
      q: "Τι είναι τα κορεάτικα καλλυντικά (K-beauty);",
      a: "Κορεάτικα καλλυντικά ή K-beauty λέγονται τα προϊόντα περιποίησης και μακιγιάζ από τη Νότια Κορέα. Ξεχωρίζουν για τις ελαφριές υφές, τα ήπια και καταπραϋντικά συστατικά (centella asiatica, νιασιναμίδη, υαλουρονικό οξύ, βλέννα σαλιγκαριού, ρύζι) και για τη φιλοσοφία της πρόληψης: ενυδάτωση, προστασία του φραγμού της επιδερμίδας και καθημερινό αντηλιακό.",
    },
    {
      q: "Πώς φτιάχνω κορεάτικη ρουτίνα περιποίησης;",
      a: "Η κλασική κορεάτικη ρουτίνα έχει διπλό καθαρισμό (λάδι ή balm και μετά gel καθαρισμού), toner, essence ή ορό, κρέμα ενυδάτωσης και, το πρωί, αντηλιακό. Δεν χρειάζεσαι όλα τα βήματα: ξεκίνα με καθαριστικό, κρέμα και αντηλιακό και πρόσθεσε ορό για αυτό που θέλεις να βελτιώσεις.",
      link: { href: "/skincare", label: "Δες την κορεάτικη περιποίηση προσώπου" },
    },
    {
      q: "Ποια προϊόντα ταιριάζουν στον τύπο επιδερμίδας μου;",
      a: "Κάνε το σύντομο quiz επιδερμίδας ή φίλτραρε την περιποίηση προσώπου ανά τύπο επιδερμίδας (λιπαρή, ξηρή, μικτή, κανονική, ευαίσθητη) και ανά ανάγκη (ακμή, ερυθρότητα, ενυδάτωση, λάμψη, αντιγήρανση).",
      link: { href: "/skin-type", label: "Κάνε το quiz επιδερμίδας" },
    },
    {
      q: "Στέλνετε σε όλη την Ελλάδα;",
      a: `Ναι. Το SoYoung είναι online κατάστημα κορεάτικων καλλυντικών και στέλνει με courier σε όλη την Ελλάδα${boxnow ? " ή σε BOX NOW locker της επιλογής σου" : ""}. Για αποστολή σε άλλη χώρα της ΕΕ, επικοινώνησε μαζί μας.`,
    },
    {
      q: "Πόσο κοστίζουν τα μεταφορικά;",
      a: `Τα μεταφορικά είναι ${fee} με courier${boxnow ? ` και ${boxnow} με BOX NOW locker` : ""}. Για παραγγελίες από ${free} και πάνω η αποστολή είναι δωρεάν. Η παραλαβή από το κατάστημα στην ${s.pickup.city} είναι πάντα δωρεάν.`,
    },
    {
      q: "Σε πόσες μέρες θα παραλάβω την παραγγελία μου;",
      a: `Με courier ο συνήθης χρόνος παράδοσης είναι 2–5 εργάσιμες ημέρες εντός Ελλάδας από την επιβεβαίωση της παραγγελίας${boxnow ? ", και με BOX NOW locker 1–3 εργάσιμες" : ""}.`,
      link: { href: "/shipping", label: "Πολιτική αποστολών" },
    },
    {
      q: "Πώς μπορώ να πληρώσω;",
      a: `Με χρεωστική ή πιστωτική κάρτα μέσω της ασφαλούς πλατφόρμας πληρωμών Viva.com, ή με αντικαταβολή (επιβάρυνση ${cod}) για αποστολές με courier${boxnow ? " ή BOX NOW" : ""}.`,
    },
    ...(boxnow
      ? [
          {
            q: "Μπορώ να παραλάβω από BOX NOW locker;",
            a: `Ναι. Στο ταμείο διάλεξε «BOX NOW locker» και βρες στον χάρτη το locker που σε βολεύει, με αναζήτηση ή με «Κοντά μου». Όταν το δέμα φτάσει, το BOX NOW σού στέλνει μήνυμα με τον κωδικό για να ανοίξεις το locker, όποια ώρα θέλεις. Κοστίζει ${boxnow}, δωρεάν για παραγγελίες από ${free}.`,
          },
        ]
      : []),
    {
      q: `Έχετε φυσικό κατάστημα; Μπορώ να παραλάβω από την ${s.pickup.city};`,
      a: `Ναι. Το κατάστημά μας βρίσκεται στην ${s.pickup.city} (${s.pickup.line1}, ${s.pickup.postalCode}). Μπορείς να επιλέξεις «Παραλαβή από το κατάστημα» στο ταμείο, χωρίς μεταφορικά, ή να μας επισκεφθείς για συμβουλή στη ρουτίνα σου. Τηλέφωνο: ${s.pickup.phone}.`,
      link: { href: "/contact", label: "Διεύθυνση & ωράριο" },
    },
    {
      q: "Μπορώ να επιστρέψω ένα προϊόν;",
      a: `Ναι, έχεις δικαίωμα υπαναχώρησης εντός ${RETURN_DAYS} ημερών από την παραλαβή, για αχρησιμοποίητα προϊόντα. Προϊόντα υγιεινής που έχουν αποσφραγιστεί δεν επιστρέφονται, σύμφωνα με τον νόμο.`,
      link: { href: "/returns", label: "Πολιτική επιστροφών" },
    },
  ];
}

function englishFaqs(s: StoreSettings): Faq[] {
  const fee = formatPrice(s.standardShippingFee);
  const free = formatPrice(s.freeShippingThreshold);
  const cod = formatPrice(s.codFee);
  const boxnow = s.boxnow.partnerId ? formatPrice(s.boxnow.fee) : null;
  return [
    {
      q: "What is K-beauty?",
      a: "K-beauty is skincare and makeup from South Korea, known for light textures, gentle soothing ingredients (centella asiatica, niacinamide, hyaluronic acid, snail mucin, rice) and a focus on hydration, a healthy skin barrier and daily sunscreen.",
    },
    {
      q: "How do I build a Korean skincare routine?",
      a: "A classic routine is a double cleanse (oil or balm, then a gel cleanser), toner, essence or serum, moisturizer and, in the morning, sunscreen. Start with cleanser, moisturizer and sunscreen, then add a serum for what you want to improve.",
      link: { href: "/skincare", label: "Shop Korean skincare" },
    },
    {
      q: "Do you ship across Greece?",
      a: `Yes. SoYoung ships by courier across Greece${boxnow ? ", or to a BOX NOW locker of your choice" : ""}. For delivery to another EU country, contact us.`,
    },
    {
      q: "How much is shipping?",
      a: `Shipping is ${fee} by courier${boxnow ? ` and ${boxnow} to a BOX NOW locker` : ""}, and free on orders from ${free}. Store pickup in ${s.pickup.city} is always free.`,
    },
    {
      q: "How long does delivery take?",
      a: `By courier, usually 2–5 business days within Greece after your order is confirmed${boxnow ? "; to a BOX NOW locker, 1–3 business days" : ""}.`,
    },
    {
      q: "How can I pay?",
      a: `By debit or credit card through Viva.com, or cash on delivery (${cod} fee) for courier${boxnow ? " or BOX NOW" : ""} orders.`,
    },
    ...(boxnow
      ? [
          {
            q: "Can I collect from a BOX NOW locker?",
            a: `Yes. At checkout choose “BOX NOW locker” and find a convenient locker on the map, by search or “Near me”. When your parcel arrives, BOX NOW messages you the code to open the locker whenever you like. It costs ${boxnow}, free on orders from ${free}.`,
          },
        ]
      : []),
    {
      q: `Do you have a store in ${s.pickup.city}?`,
      a: `Yes, at ${s.pickup.line1}, ${s.pickup.postalCode} ${s.pickup.city}. Choose store pickup at checkout, or visit us for routine advice. Phone: ${s.pickup.phone}.`,
      link: { href: "/contact", label: "Address & hours" },
    },
    {
      q: "Can I return a product?",
      a: `Yes, within ${RETURN_DAYS} days of delivery for unused products. Opened hygiene products can't be returned, as the law allows.`,
      link: { href: "/returns", label: "Returns policy" },
    },
  ];
}

export default async function FaqPage() {
  const [locale, settings] = await Promise.all([getLocale(), getStoreSettings()]);
  const faqs = locale === "en" ? englishFaqs(settings) : greekFaqs(settings);

  return (
    <div className="container-page py-14 lg:py-20">
      <JsonLd data={faqJsonLd(faqs)} />
      <h1 className="font-serif text-3xl text-ink sm:text-4xl">
        {locale === "en" ? "Frequently asked questions" : "Συχνές ερωτήσεις"}
      </h1>
      <dl className="mt-10 max-w-2xl divide-y divide-oak/30 border-y border-oak/30">
        {faqs.map((f) => (
          <div key={f.q} className="py-6">
            <dt className="font-serif text-xl text-ink">{f.q}</dt>
            <dd className="mt-3 text-[15px] leading-[1.75] text-ink-muted">
              {f.a}
              {f.link ? (
                <>
                  {" "}
                  <Link
                    href={f.link.href}
                    className="whitespace-nowrap text-ink underline underline-offset-4 hover:text-coral"
                  >
                    {f.link.label} →
                  </Link>
                </>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
