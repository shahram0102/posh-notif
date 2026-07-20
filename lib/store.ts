// ─────────────────────────────────────────────────────────────────────────────
// Subscription store (durable) — backed by Upstash Redis / Vercel KV.
//
// Vercel serverless functions are STATELESS: an in-memory variable is wiped on
// cold starts and is NOT shared between the request that saved a subscription
// and the Cron invocation that later sends notifications. So we persist every
// PushSubscription in Redis, keyed by its unique `endpoint`.
// ─────────────────────────────────────────────────────────────────────────────

import { Redis } from "@upstash/redis";
import type { PushSubscription } from "web-push";

// A single Redis hash holds all subscriptions: field = endpoint, value = subscription.
const HASH_KEY = "push:subscriptions";

// Lazily create the client (at request time, not module load) so the build doesn't
// warn/fail when env vars are absent. Accepts EITHER naming convention:
//   • KV_REST_API_URL / KV_REST_API_TOKEN            (Vercel KV)
//   • UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (native Upstash)
// so it works whichever the integration injects.
let client: Redis | null = null;
function redis(): Redis {
  if (!client) {
    const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) {
      throw new Error(
        "Missing Redis credentials. Set KV_REST_API_URL/KV_REST_API_TOKEN " +
          "(or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN). See README."
      );
    }
    client = new Redis({ url, token });
  }
  return client;
}

/** Save (or overwrite) a subscription, keyed by its endpoint. */
export async function addSubscription(sub: PushSubscription): Promise<void> {
  await redis().hset(HASH_KEY, { [sub.endpoint]: JSON.stringify(sub) });
}

/** Remove a subscription by its endpoint (e.g. on unsubscribe or when expired). */
export async function removeSubscription(endpoint: string): Promise<void> {
  await redis().hdel(HASH_KEY, endpoint);
}

/** Return every stored subscription. */
export async function getAllSubscriptions(): Promise<PushSubscription[]> {
  const all = await redis().hgetall<Record<string, unknown>>(HASH_KEY);
  if (!all) return [];

  return Object.values(all).map((value) =>
    // @upstash/redis may auto-parse JSON values, so handle both string & object.
    typeof value === "string" ? (JSON.parse(value) as PushSubscription) : (value as PushSubscription)
  );
}

/** Number of stored subscriptions (used by the UI / responses). */
export async function countSubscriptions(): Promise<number> {
  return (await redis().hlen(HASH_KEY)) ?? 0;
}
