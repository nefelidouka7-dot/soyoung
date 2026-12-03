import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Αποστολές & χρόνοι παράδοσης",
  description: "Αποστολή κορεάτικων καλλυντικών σε όλη την Ελλάδα σε 2–5 εργάσιμες, δωρεάν πάνω από το όριο δωρεάν αποστολής, αντικαταβολή και παραλαβή από το κατάστημα στην Κοζάνη.",
  alternates: { canonical: "/shipping" },
};

export default function Page() {
  return <LegalPage slug="shipping" />;
}
