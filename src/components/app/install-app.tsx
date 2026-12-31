"use client";

import { useEffect, useSyncExternalStore } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

// The browser offers once, possibly before any screen that shows the button, so the offer is kept here.
let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
function setOffer(next: InstallPrompt | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setOffer(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => setOffer(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function howToInstall(): "button" | "share" | "dock" | "none" {
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "none";
  if (offer) return "button";
  const agent = navigator.userAgent;
  // An iPad calls itself a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "share";
  if (/Macintosh/.test(agent) && /Version\/.*Safari/.test(agent)) return "dock";
  return "none";
}

/** Shown only where the app can be installed and is not already running installed. */
export function InstallApp() {
  const how = useSyncExternalStore(subscribe, howToInstall, () => "none" as const);
  if (how === "none") return null;
  if (how === "button") {
    async function install() {
      const current = offer;
      // An offer can be used once, whatever the answer.
      setOffer(null);
      await current?.prompt();
    }
    return <button type="button" className="install" onClick={install}>Install app</button>;
  }
  return (
    <details className="install-help">
      <summary className="install">Install app</summary>
      <p className="hint">{how === "share" ? "Press Share in your browser, then Add to Home Screen." : "In Safari, open the File menu and choose Add to Dock."}</p>
    </details>
  );
}

/** The worker only shows the no-connection page (public/sw.js). Left out of development, where ports are shared. */
export function RegisterWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
  return null;
}
