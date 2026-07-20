// ─────────────────────────────────────────────────────────────────────────────
// /api/subscribe — save or remove a browser's Push Subscription.
//
// POST   { subscription }  → store it so the server can push to this browser later.
// DELETE { endpoint }      → remove it (on unsubscribe).
// ─────────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import type { PushSubscription } from "web-push";
import { addSubscription, removeSubscription, countSubscriptions } from "@/lib/store";

// web-push (used elsewhere) needs Node APIs, and the store talks to Redis —
// so pin these routes to the Node.js runtime, not the Edge runtime.
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { subscription } = (await request.json()) as { subscription?: PushSubscription };

    if (!subscription || !subscription.endpoint) {
      return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });
    }

    await addSubscription(subscription);
    return NextResponse.json({ ok: true, count: await countSubscriptions() });
  } catch (err) {
    console.error("subscribe POST failed:", err);
    return NextResponse.json({ error: "Failed to save subscription" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { endpoint } = (await request.json()) as { endpoint?: string };

    if (!endpoint) {
      return NextResponse.json({ error: "Missing endpoint" }, { status: 400 });
    }

    await removeSubscription(endpoint);
    return NextResponse.json({ ok: true, count: await countSubscriptions() });
  } catch (err) {
    console.error("subscribe DELETE failed:", err);
    return NextResponse.json({ error: "Failed to remove subscription" }, { status: 500 });
  }
}
