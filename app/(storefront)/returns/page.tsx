import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Επιστροφές & υπαναχώρηση",
  description: "Επιστροφές προϊόντων εντός 14 ημερών από την παραλαβή: διαδικασία, προϋποθέσεις και επιστροφή χρημάτων στο SoYoung.",
  alternates: { canonical: "/returns" },
};

export default function Page() {
  return <LegalPage slug="returns" />;
}
