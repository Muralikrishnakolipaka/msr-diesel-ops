"use client";

import { useEffect, useState } from "react";
import { startAlerts, stopAlerts } from "@/app/(app)/alerts";

export interface AlertSetup {
  publicKey: string;
  userId: string;
}
type State = "checking" | "unavailable" | "install" | "blocked" | "off" | "on";

// Who turned alerts on in this browser. The browser's own permission outlives a sign-out, so without this the
// next person to sign in here would be given alerts they never asked for.
const OWNER = "payment-alerts-for";

async function worker() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return null;
  // `ready` never settles where no worker is registered, as in development.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]);
}

const text = (key: ArrayBuffer | null | undefined) =>
  key ? btoa(String.fromCharCode(...new Uint8Array(key))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "") : "";

async function subscribe(registration: ServiceWorkerRegistration, publicKey: string) {
  const existing = await registration.pushManager.getSubscription();
  if (existing && text(existing.options.applicationServerKey) === publicKey) return existing;
  // Made for an older server key, which can no longer send to it.
  await existing?.unsubscribe();
  // The browser asks its maker's service for an address, which took half a minute in a
  // new browser. Where a network blocks it there is never an answer.
  return Promise.race([
    registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("No answer from the push service.")), 60_000)),
  ]);
}

async function connect(registration: ServiceWorkerRegistration, publicKey: string) {
  const { endpoint, keys } = (await subscribe(registration, publicKey)).toJSON();
  return startAlerts({ endpoint: endpoint ?? "", keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" } });
}

const wanted = (userId: string) => localStorage.getItem(OWNER) === userId && Notification.permission === "granted";

/** A new sign-in or a changed password is a new session, and a browser may renew its address: link them again. */
export function KeepAlerts({ publicKey, userId }: AlertSetup) {
  useEffect(() => {
    void (async () => {
      const registration = await worker();
      if (registration && wanted(userId)) await connect(registration, publicKey);
      // Nothing to tell the person here: the in-app list is complete without alerts, and the next page load tries again.
    })().catch(() => undefined);
  }, [publicKey, userId]);
  return null;
}

async function look(userId: string): Promise<State> {
  const registration = await worker();
  if (!registration) return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "install" : "unavailable";
  if (Notification.permission === "denied") return "blocked";
  return wanted(userId) && (await registration.pushManager.getSubscription()) ? "on" : "off";
}

export function PaymentAlerts({ publicKey, userId }: AlertSetup) {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let left = false;
    look(userId).catch(() => "unavailable" as const).then((found) => { if (!left) setState(found); });
    return () => { left = true; };
  }, [userId]);

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch {
      setError("That did not work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const turnOn = () => attempt(async () => {
    // First, and before anything is awaited: Safari only asks in direct answer to a press.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState(permission === "denied" ? "blocked" : "off");
    const registration = await worker();
    if (!registration) return setState("unavailable");
    const reply = await connect(registration, publicKey);
    if (reply.error) return setError(reply.error);
    localStorage.setItem(OWNER, userId);
    setState("on");
    await registration.showNotification("Alerts are on", { body: "Payment alerts will appear like this.", icon: "/images/app-icon-192.png", tag: "approval" });
  });

  const turnOff = () => attempt(async () => {
    const reply = await stopAlerts();
    if (reply.error) return setError(reply.error);
    localStorage.removeItem(OWNER);
    setState("off");
    await (await (await worker())?.pushManager.getSubscription())?.unsubscribe();
  });

  if (state === "checking" || state === "unavailable") return null;
  return (
    <div className="pay-alerts">
      {state === "install" && <p className="hint">To get alerts on this device, press Share, then Add to Home Screen, and open the app from there.</p>}
      {state === "blocked" && <p className="hint">Alerts are blocked on this device. Allow notifications for this app in the browser or phone settings, then open this page again.</p>}
      {state === "off" && <><span>Get alerts on this device</span><button type="button" className="button button--quiet" disabled={busy} onClick={turnOn}>{busy ? "Working…" : "Turn on"}</button></>}
      {state === "on" && <><span>Alerts are on for this device</span><button type="button" className="button button--quiet" disabled={busy} onClick={turnOff}>{busy ? "Working…" : "Turn off"}</button></>}
      {error && <p role="alert" className="form__error">{error}</p>}
    </div>
  );
}
