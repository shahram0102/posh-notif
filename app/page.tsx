"use client";

import { useEffect, useState } from "react";
import {
  isPushSupported,
  subscribeUser,
  unsubscribeUser,
  getExistingSubscription,
} from "@/utils/push-client";

type Permission = "default" | "granted" | "denied" | "unsupported";

export default function Home() {
  const [supported, setSupported] = useState(true);
  const [permission, setPermission] = useState<Permission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "info" | "error" } | null>(null);
  const [lastReceived, setLastReceived] = useState<string | null>(null);

  // On load: detect support, current permission, and existing subscription.
  useEffect(() => {
    if (!isPushSupported()) {
      setSupported(false);
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission as Permission);
    getExistingSubscription().then((sub) => setSubscribed(!!sub));

    // Listen for "push received" messages from the Service Worker to show the time.
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "push-received") {
        setLastReceived(new Date(event.data.timestamp).toLocaleTimeString());
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);

  async function handleSubscribe() {
    setBusy(true);
    setMessage(null);
    try {
      await subscribeUser();
      setSubscribed(true);
      setPermission(Notification.permission as Permission);
      setMessage({ text: "Subscribed! You can now receive push notifications.", kind: "info" });
    } catch (err) {
      setPermission(Notification.permission as Permission);
      setMessage({ text: (err as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleUnsubscribe() {
    setBusy(true);
    setMessage(null);
    try {
      await unsubscribeUser();
      setSubscribed(false);
      setMessage({ text: "Unsubscribed. The server will no longer push to this browser.", kind: "info" });
    } catch (err) {
      setMessage({ text: (err as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  // Triggers the backend to broadcast a notification to all subscribers right now.
  async function handleSendTest() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/send", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Send failed");
      setMessage({ text: `Sent to ${data.sent} subscriber(s). Watch for the notification!`, kind: "info" });
    } catch (err) {
      setMessage({ text: (err as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  const permissionBadge =
    permission === "granted"
      ? "green"
      : permission === "denied" || permission === "unsupported"
      ? "red"
      : "gray";

  return (
    <main>
      <h1>🔔 Web Push Demo</h1>
      <p className="subtitle">
        Real Web Push over VAPID. Subscribe, then close the browser completely — the
        scheduled server job still delivers notifications.
      </p>

      <div className="card">
        <div className="row">
          <span className="label">Notification permission</span>
          <span className={`badge ${permissionBadge}`}>{permission}</span>
        </div>
        <div className="row">
          <span className="label">Subscription status</span>
          <span className={`badge ${subscribed ? "green" : "gray"}`}>
            {subscribed ? "subscribed" : "not subscribed"}
          </span>
        </div>
        <div className="row">
          <span className="label">Last notification received</span>
          <span className="badge gray">{lastReceived ?? "—"}</span>
        </div>
      </div>

      {!supported ? (
        <div className="card">
          <p className="message error">
            This browser does not support the Push API / Service Workers.
          </p>
        </div>
      ) : (
        <div className="card">
          <div className="buttons">
            {!subscribed ? (
              <button className="primary" onClick={handleSubscribe} disabled={busy}>
                Subscribe
              </button>
            ) : (
              <button className="secondary" onClick={handleUnsubscribe} disabled={busy}>
                Unsubscribe
              </button>
            )}
            <button className="primary" onClick={handleSendTest} disabled={busy || !subscribed}>
              Send test notification
            </button>
          </div>
          {message && <p className={`message ${message.kind}`}>{message.text}</p>}
        </div>
      )}

      <div className="card explainer">
        <p>
          <strong>Why it works when the browser is closed:</strong> the push is delivered by
          the browser vendor&apos;s push service to a <code>Service Worker</code> registered with
          your OS — not by any open page or timer. The server signs each push with{" "}
          <code>VAPID</code> and sends it to every stored subscription on a schedule
          (<code>/api/cron</code>).
        </p>
      </div>
    </main>
  );
}
