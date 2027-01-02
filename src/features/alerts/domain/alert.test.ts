import { describe, expect, it } from "vitest";
import { approvalAlert, decisionAlert, deliveryOf, isPushService } from "./alert";

describe("payment alerts", () => {
  it("opens the payment when there is one, and the list when there are more", () => {
    expect(approvalAlert({ count: 1, only: "p1" })).toMatchObject({ body: "A payment is waiting for your approval.", url: "/payments/p1" });
    expect(approvalAlert({ count: 3, only: null })).toMatchObject({ body: "3 payments are waiting for your approval.", url: "/payments?tab=director" });
    expect(decisionAlert({ count: 2, only: null })).toMatchObject({ url: "/payments?tab=history", tag: "decision" });
    expect(approvalAlert({ count: 0, only: null })).toBeNull();
  });

  it("posts only to the browser makers' push services", () => {
    for (const good of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-pn1p.notify.windows.com/w/?token=x"]) {
      expect(isPushService(good), good).toBe(true);
    }
    for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://evilpush.apple.com/x", "https://127.0.0.1/x", "https://mysql:3306/", "nonsense"]) {
      expect(isPushService(bad), bad).toBe(false);
    }
  });

  it("knows a device that is gone from a service that is busy", () => {
    expect([201, 404, 410, 403, 429, 503, undefined].map(deliveryOf)).toEqual(["sent", "gone", "gone", "refused", "later", "later", "later"]);
  });
});
