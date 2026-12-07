"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/db/prisma";
import { signIn, signOut } from "@/lib/auth";
import { logActivity } from "@/lib/admin-activity";
import { AuthError } from "next-auth";
import { sendPasswordResetEmail } from "@/emails/send";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { absoluteUrl } from "@/lib/utils";
import { ADMIN_ROLES } from "@/lib/admin-access";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
} from "@/lib/password-reset-token";

export type AuthErrorCode =
  | "invalidCredentials"
  | "checkDetails"
  | "emailExists"
  | "createdSignIn"
  | "invalidEmail"
  | "tooManyRequests";

export type AuthActionState = { error?: AuthErrorCode } | null;

/** bcrypt ignores everything past 72 bytes, so longer passwords are rejected. */
const MAX_PASSWORD_BYTES = 72;
const passwordTooLong = (password: string) =>
  Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES;

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).refine((p) => !passwordTooLong(p)),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
});

function isFailedSignInUrl(url: string): boolean {
  return (
    url.includes("error=") ||
    url.includes("CredentialsSignin") ||
    url.includes("/api/auth/signin")
  );
}

export async function registerAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const h = await headers();
  const ip = clientIpFromHeaders(h);
  if (!rateLimit(`register:${ip}`, 5, 60_000).ok) {
    return { error: "tooManyRequests" };
  }

  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
  });
  if (!parsed.success) {
    return { error: "checkDetails" };
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { error: "emailExists" };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      name: `${parsed.data.firstName} ${parsed.data.lastName}`,
      role: "CUSTOMER",
      wishlist: { create: {} },
      cart: { create: {} },
    },
  });

  const callbackUrl = safeCallbackUrl(
    String(formData.get("callbackUrl") ?? "/account")
  );

  try {
    const result = await signIn("credentials", {
      email,
      password: parsed.data.password,
      redirectTo: callbackUrl,
      redirect: false,
    });

    const url = typeof result === "string" ? result : "";
    if (!url || isFailedSignInUrl(url)) {
      return { error: "createdSignIn" };
    }
  } catch (e) {
    if (e instanceof AuthError) return { error: "createdSignIn" };
    throw e;
  }

  redirect(callbackUrl);
}

export async function loginAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const h = await headers();
  const ip = clientIpFromHeaders(h);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (
    !rateLimit(`login:${ip}`, 20, 15 * 60_000).ok ||
    !rateLimit(`login:${ip}:${email}`, 10, 60_000).ok
  ) {
    return { error: "tooManyRequests" };
  }

  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "invalidCredentials" };
  }

  const callbackUrl = safeCallbackUrl(
    String(formData.get("callbackUrl") ?? "/account")
  );

  try {
    const result = await signIn("credentials", {
      email,
      password,
      redirectTo: callbackUrl,
      redirect: false,
    });

    const url = typeof result === "string" ? result : "";
    if (!url || isFailedSignInUrl(url)) {
      return { error: "invalidCredentials" };
    }
  } catch (e) {
    // Wrong credentials throw AuthError when using the server signIn helper.
    if (e instanceof AuthError) return { error: "invalidCredentials" };
    throw e;
  }

  // Staff land in the admin panel (or the admin page they were sent from),
  // not on the customer account page.
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, role: true },
  });
  if (user && ADMIN_ROLES.includes(user.role)) {
    await logActivity(user, {
      action: "login",
      entity: "auth",
      summary: "Συνδέθηκε στο admin",
    });
    redirect(callbackUrl.startsWith("/admin") ? callbackUrl : "/admin");
  }

  redirect(callbackUrl);
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

export async function requestPasswordResetAction(formData: FormData) {
  const h = await headers();
  const ip = clientIpFromHeaders(h);
  const email = String(formData.get("email") ?? "").toLowerCase();
  if (!rateLimit(`reset-request:${ip}:${email}`, 3, 60_000).ok) {
    return { error: "tooManyRequests" as const };
  }
  if (!email.includes("@")) return { error: "invalidEmail" as const };

  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    await prisma.passwordResetToken.deleteMany({ where: { email } });
    const { raw, hash } = createPasswordResetToken();
    const expires = new Date(Date.now() + 1000 * 60 * 60);
    await prisma.passwordResetToken.create({
      data: { email, token: hash, expires },
    });
    // absoluteUrl falls back to the Vercel URL when NEXT_PUBLIC_APP_URL is unset.
    const resetUrl = absoluteUrl(`/reset-password?token=${encodeURIComponent(raw)}`);
    try {
      await sendPasswordResetEmail(email, resetUrl);
    } catch {
      console.error("[auth] password reset email failed");
    }
  }
  return { success: true as const };
}

export async function resetPasswordAction(formData: FormData) {
  const h = await headers();
  const ip = clientIpFromHeaders(h);
  if (!rateLimit(`reset-complete:${ip}`, 10, 60_000).ok) {
    return { error: "tooManyRequests" as const };
  }

  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (!token) return { error: "invalidToken" as const };
  if (password.length < 8) return { error: "passwordTooShort" as const };
  if (passwordTooLong(password)) return { error: "passwordTooLong" as const };
  if (password !== confirm) return { error: "passwordMismatch" as const };

  const tokenHash = hashPasswordResetToken(token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { token: tokenHash },
  });
  if (!record || record.expires < new Date()) {
    return { error: "invalidToken" as const };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const consumed = await prisma.$transaction(async (tx) => {
    // Consume the token first: of two concurrent requests only one gets count 1.
    const used = await tx.passwordResetToken.deleteMany({
      where: { token: tokenHash, expires: { gt: new Date() } },
    });
    if (used.count !== 1) return false;
    await tx.user.update({
      where: { email: record.email },
      data: { passwordHash, passwordChangedAt: new Date() },
    });
    await tx.passwordResetToken.deleteMany({ where: { email: record.email } });
    return true;
  });
  if (!consumed) return { error: "invalidToken" as const };

  return { success: true as const };
}
