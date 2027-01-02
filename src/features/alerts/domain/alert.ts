/** Shown on a locked screen, so it never names a supplier, an amount or a site. */
export interface Alert {
  title: string;
  body: string;
  url: string;
  /** A newer alert with the same tag takes the place of the older one. */
  tag: "approval" | "decision";
}

/** `only` is the one payment to open when there is just one. */
export interface Tally {
  count: number;
  only: string | null;
}

export function approvalAlert({ count, only }: Tally): Alert | null {
  if (count < 1) return null;
  return {
    title: "Payment approval",
    body: count === 1 ? "A payment is waiting for your approval." : `${count} payments are waiting for your approval.`,
    url: count === 1 && only ? `/payments/${only}` : "/payments?tab=director",
    tag: "approval",
  };
}

export function decisionAlert({ count, only }: Tally): Alert | null {
  if (count < 1) return null;
  return {
    title: "Payment reviewed",
    body: count === 1 ? "A payment you submitted has been reviewed." : `${count} payments you submitted have been reviewed.`,
    url: count === 1 && only ? `/payments/${only}` : "/payments?tab=history",
    tag: "decision",
  };
}

const PUSH_SERVICES = ["fcm.googleapis.com", "push.apple.com", "push.services.mozilla.com", "notify.windows.com"];

/** The browser supplies this address and our server posts to it, so only the browser makers' own services are allowed. */
export function isPushService(address: string) {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return PUSH_SERVICES.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

export type Delivery = "sent" | "gone" | "refused" | "later";

/** What a push service's answer means. No answer at all counts as "later". */
export function deliveryOf(status: number | undefined): Delivery {
  if (status === undefined || status === 429 || status >= 500) return "later";
  if (status >= 200 && status < 300) return "sent";
  return status === 404 || status === 410 ? "gone" : "refused";
}
