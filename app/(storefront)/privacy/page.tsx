import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Πολιτική απορρήτου",
  description: "Πώς το SoYoung συλλέγει και προστατεύει τα προσωπικά σας δεδομένα.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return <LegalPage slug="privacy" />;
}
