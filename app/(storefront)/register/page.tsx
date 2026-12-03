import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";
import { redirect } from "next/navigation";
import { RegisterPageView } from "@/features/auth/components/register-form";
import { auth } from "@/lib/auth";
import { getServerDictionary } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getServerDictionary();
  return { title: dict.auth.createAccount, robots: NO_INDEX };
}

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user) redirect("/account");

  return <RegisterPageView />;
}
