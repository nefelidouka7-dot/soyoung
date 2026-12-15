import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendDueCartReminders } from "@/server/services/abandoned-carts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Daily (vercel.json): one reminder per checkout left unfinished. */
export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await sendDueCartReminders();
  console.info("[cron:abandoned-carts]", result);
  return NextResponse.json(result);
}
