// ─────────────────────────────────────────────────────────────────────────────
// /api/send — manually broadcast a test notification to all subscribers.
//
// This powers the "Send test notification" button in the UI, so it is callable
// from the browser and is intentionally NOT secret-protected (the browser can't
// safely hold CRON_SECRET). It's a demo convenience to verify delivery on demand.
// In a real app you'd protect this or scope it to the current user.
//
// The AUTOMATED, closed-browser proof lives in /api/cron, which IS secret-protected.
// ─────────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { sendToAll } from "@/lib/webpush";

export const runtime = "nodejs";

export async function POST() {
  const result = await sendToAll({
    title: "🔔 Test notification",
    body: `Manual push sent at ${new Date().toLocaleTimeString()}`,
    url: "/",
    tag: "manual",
  });

  return NextResponse.json({ ok: true, ...result });
}
