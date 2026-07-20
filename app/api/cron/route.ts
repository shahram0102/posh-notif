// ─────────────────────────────────────────────────────────────────────────────
// /api/cron — the SCHEDULED broadcast. This is what proves push works while the
// browser is closed: no page is open, a scheduler hits this route, and the server
// pushes to every stored subscription via the vendor push service.
//
// Triggered by:
//   • Vercel Cron (see vercel.json) — sends `Authorization: Bearer <CRON_SECRET>`
//     automatically. On the Hobby plan Cron runs ~once/day; per-minute needs Pro.
//   • An external cron (e.g. cron-job.org) calling this URL every minute with the
//     same Bearer header — the free way to demo minute-by-minute delivery.
// ─────────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { isAuthorized } from "@/lib/auth";
import { sendToAll } from "@/lib/webpush";

export const runtime = "nodejs";
// Never cache a scheduled job.
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const result = await sendToAll({
    title: "⏰ Scheduled push",
    body: `Automatic notification at ${now.toLocaleTimeString()}`,
    url: "/",
    tag: "scheduled",
  });

  return NextResponse.json({ ok: true, ranAt: now.toISOString(), ...result });
}

// Vercel Cron issues GET requests; allow POST too for external triggers/tools.
export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
