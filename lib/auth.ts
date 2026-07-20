// Shared secret check for the broadcast endpoints (/api/send, /api/cron).
//
// Vercel Cron automatically sends `Authorization: Bearer <CRON_SECRET>` when the
// CRON_SECRET env var is set. An external cron (e.g. cron-job.org) can send the
// same header. This guards the endpoints so they can't be triggered by anyone.

export function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;

  // If no secret is configured, fail closed (never leave broadcasts wide open).
  if (!secret) return false;

  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}
