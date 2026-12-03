import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Πολιτική cookies",
  description: "Ποια cookies χρησιμοποιεί το SoYoung και πώς τα διαχειρίζεστε.",
  alternates: { canonical: "/cookies" },
};

export default function Page() {
  return <LegalPage slug="cookies" />;
}
