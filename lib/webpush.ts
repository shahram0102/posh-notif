// ─────────────────────────────────────────────────────────────────────────────
// Web Push sending — configures the `web-push` library with our VAPID keys and
// broadcasts a notification to every stored subscription.
//
// VAPID (Voluntary Application Server Identification) lets our server prove to the
// browser vendor's push service that *we* are the legitimate sender for these
// subscriptions — using a public/private key pair, no third-party service needed.
// ─────────────────────────────────────────────────────────────────────────────

import webpush from "web-push";
import { getAllSubscriptions, removeSubscription } from "./store";

let vapidConfigured = false;

// Configure web-push lazily, on the first send (at request time) — NOT at module
// load. web-push validates the keys here and throws if they're missing/invalid,
// so doing it lazily keeps the build (and unrelated routes) from breaking.
// Tell web-push who we are (VAPID_SUBJECT) and which key pair to sign with:
// the browser stored our PUBLIC key at subscribe time; we sign with the PRIVATE key.
function ensureVapidConfigured() {
  if (vapidConfigured) return;

  const { VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    throw new Error(
      "Missing VAPID keys. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (see README)."
    );
  }

  webpush.setVapidDetails(
    VAPID_SUBJECT || "mailto:you@example.com",
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
  vapidConfigured = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  timestamp?: number;
}

export interface SendResult {
  total: number;
  sent: number;
  removed: number;
}

/**
 * Send a notification to ALL stored subscriptions.
 * Automatically prunes subscriptions the push service reports as gone (404/410).
 */
export async function sendToAll(payload: PushPayload): Promise<SendResult> {
  ensureVapidConfigured();

  const subscriptions = await getAllSubscriptions();
  const body = JSON.stringify({ timestamp: Date.now(), ...payload });

  let sent = 0;
  let removed = 0;

  // Fire all pushes in parallel; each is independent.
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, body);
        sent++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        // 404 Not Found / 410 Gone = the subscription is dead → clean it up.
        if (statusCode === 404 || statusCode === 410) {
          await removeSubscription(sub.endpoint);
          removed++;
        } else {
          console.error("Push send failed:", statusCode, (err as Error).message);
        }
      }
    })
  );

  return { total: subscriptions.length, sent, removed };
}
