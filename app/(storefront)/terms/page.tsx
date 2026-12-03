import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Όροι χρήσης",
  description: "Όροι χρήσης και αγορών του καταστήματος κορεάτικων καλλυντικών SoYoung.",
  alternates: { canonical: "/terms" },
};

export default function Page() {
  return <LegalPage slug="terms" />;
}
