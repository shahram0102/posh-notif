# 🔔 Web Push Demo (Next.js + VAPID + Vercel)

A **minimal, educational** Next.js app that demonstrates **real Web Push notifications**
using the standard **Web Push protocol with VAPID** — no Firebase, OneSignal, Pusher, or
any third-party push service.

The whole point: notifications arrive **even when the browser is completely closed**,
because they are delivered by the browser vendor's push service to a **Service Worker**,
triggered by a **scheduled server job** — never by a page timer.

---

## How it works

```
Browser subscribes ──► Push Subscription (endpoint + keys)
        │                        │
        ▼                        ▼ stored in
   Service Worker          Upstash Redis (Vercel KV)
   (public/sw.js)                 ▲
        ▲                         │ reads all subs
        │  push delivered by      │
   Vendor Push Service ◄──────────┤ web-push (VAPID-signed)  ── lib/webpush.ts
   (Google/Mozilla/Apple)         │
                            Vercel Cron  ──OR──  external cron (cron-job.org)
                            hits /api/cron every minute
```

| Piece | File | Role |
| --- | --- | --- |
| Service Worker | `public/sw.js` | Receives `push` events & shows notifications (works while browser closed) |
| Subscribe flow | `utils/push-client.ts` | Registers SW, subscribes via Push API, syncs with backend |
| UI (one page) | `app/page.tsx` | Permission status, subscribe/unsubscribe, send-test button |
| Save/remove subs | `app/api/subscribe/route.ts` | Stores each `PushSubscription` in Redis |
| Manual broadcast | `app/api/send/route.ts` | "Send test" button → push to all (demo-open) |
| Scheduled broadcast | `app/api/cron/route.ts` | Secret-protected; the closed-browser proof |
| VAPID + sending | `lib/webpush.ts` | Signs & sends pushes, prunes dead subscriptions |
| Durable store | `lib/store.ts` | Upstash Redis / Vercel KV subscription store |
| Schedule config | `vercel.json` | Vercel Cron entry hitting `/api/cron` |

---

## 1. Generate VAPID keys

VAPID keys identify your server to the push services. Generate a pair once:

```bash
npx web-push generate-vapid-keys
```

This prints a **Public Key** and a **Private Key**. You'll paste them into env vars below.
The public key is shared with browsers; the private key stays secret on the server.

---

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in:

| Variable | Description |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Public VAPID key (server side) |
| `VAPID_PRIVATE_KEY` | Private VAPID key — **keep secret** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Same as `VAPID_PUBLIC_KEY`, exposed to the browser so it can subscribe |
| `VAPID_SUBJECT` | Contact URI, e.g. `mailto:you@example.com` |
| `KV_REST_API_URL` | Upstash Redis / Vercel KV REST URL |
| `KV_REST_API_TOKEN` | Upstash Redis / Vercel KV REST token |
| `CRON_SECRET` | Random secret guarding `/api/cron`. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

> **Storage:** create a free **Upstash Redis** database (or add the Upstash/KV integration
> on Vercel) and copy its REST URL + token. Subscriptions must live in durable storage so
> the Cron job can find them — a serverless in-memory variable would be wiped between calls.

---

## 3. Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open **http://localhost:3000**.

- Web Push requires a **secure context**: `http://localhost` is allowed, and any deployed
  site must be **HTTPS** (Vercel is HTTPS by default).
- Click **Subscribe** → allow notifications → click **Send test notification**. A system
  notification should appear.
- Prove the closed-browser path locally: **close the tab**, then trigger the scheduled route:

  ```bash
  curl -X POST http://localhost:3000/api/cron \
    -H "Authorization: Bearer <your CRON_SECRET>"
  ```

  The notification still arrives.

---

## 4. Deploy on Vercel

1. Push this repo to GitHub and **import it into Vercel**.
2. In **Project → Settings → Environment Variables**, add every variable from the table above.
3. Add an **Upstash Redis / KV store** to the project (Storage tab) — this injects
   `KV_REST_API_URL` / `KV_REST_API_TOKEN`.
4. Deploy. `vercel.json` registers a Cron job that calls `/api/cron` on a schedule.
   Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` to that route.

---

## 5. Scheduling: Vercel Cron vs. external cron

`vercel.json` schedules `/api/cron` every minute (`* * * * *`).

- **Vercel Pro/Enterprise:** per-minute schedules run as configured.
- **Vercel Hobby (free):** Cron jobs run at most **once per day** and only *near* the
  scheduled time — so the every-minute demo won't work on Hobby via Vercel Cron alone.

**Free workaround for minute-by-minute delivery** — use an external cron service:

1. Sign up at a free cron service (e.g. **cron-job.org**).
2. Create a job that requests your deployed URL every minute:
   - URL: `https://<your-app>.vercel.app/api/cron`
   - Method: `GET` (or `POST`)
   - Add header: `Authorization: Bearer <your CRON_SECRET>`

This hits the same secured route and broadcasts to all subscribers every minute.

---

## 6. Test on Android

1. Deploy to Vercel (HTTPS).
2. On your Android phone, open the site in **Chrome** and tap **Subscribe** → allow notifications.
3. **Close Chrome completely** (swipe it away from recents).
4. Wait for the scheduler (or hit `/api/cron` from your computer with the Bearer secret).
5. The notification appears in the Android notification shade **with Chrome closed** — because
   Android's push service woke the Service Worker.

---

## 7. Why notifications keep working after the browser is closed

- When you subscribe, the browser hands you a **Push Subscription**: an endpoint on the
  **vendor's push service** (Google FCM transport for Chrome, Mozilla autopush for Firefox,
  Apple for Safari) plus encryption keys. We store it on our server.
- Our server sends a **VAPID-signed** message to that endpoint via the `web-push` library.
- The **operating system**, not the browser window, maintains a connection to the push service.
  It receives the message and wakes our **Service Worker**, which calls `showNotification()`.
- No page, tab, or JavaScript timer is involved — that's why closing the browser doesn't stop it.
  (This is fundamentally different from the `Notification` API or `setTimeout`, which need an open page.)

---

## 8. Browser support & limitations

| Browser | Desktop | Mobile |
| --- | --- | --- |
| Chrome | ✅ | ✅ (Android) |
| Edge | ✅ | ✅ (Android) |
| Firefox | ✅ | ✅ (Android) |
| Safari | ✅ (macOS 13+ / Safari 16+) | ⚠️ iOS 16.4+ **only if installed to Home Screen as a PWA** |

- **iOS/iPadOS:** Web Push works only when the site is **added to the Home Screen** (installed
  as a PWA) on iOS 16.4+. Push in a regular Safari tab is not supported. That's why this project
  ships `public/manifest.webmanifest`.
- **Permission required:** every browser needs the user to grant Notification permission.
- **Secure context:** HTTPS (or `localhost`) is mandatory.
- **`userVisibleOnly: true`** is required by Chrome — every push must result in a visible notification.

---

## 9. Vercel Cron limitations (summary)

- **Hobby plan:** at most **one Cron run per day**, executed within roughly an hour of the
  scheduled time. Not suitable for minute-level demos → use the external-cron workaround above.
- **Pro/Enterprise:** finer schedules (down to per-minute) and more Cron jobs.
- Cron invocations are subject to normal **serverless function timeouts**.
- Timing is **best-effort**, not real-time-precise.

---

## Project scripts

```bash
npm run dev              # local dev server
npm run build            # production build (type-checks everything)
npm run start            # run the production build
npm run generate-vapid   # print a fresh VAPID key pair
```
