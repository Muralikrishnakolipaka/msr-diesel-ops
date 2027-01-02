"use client";

import { Check, Pause, MessageCircleQuestion } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { money, type Decision } from "@/features/payments/domain/payment";
import { decide } from "./actions";

const choices = [
  { status: "approved", label: "Approve", heading: "Approve payment", Icon: Check },
  { status: "held", label: "Hold", heading: "Put payment on hold", Icon: Pause },
  { status: "clarification", label: "Clarification", heading: "Request clarification", Icon: MessageCircleQuestion },
] as const;

export function DirectorRowActions({ id, version, supplier, amount, site }: {
  id: string; version: number; supplier: string; amount: string; site: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId(), summaryId = useId();
  const router = useRouter();
  const [choice, setChoice] = useState<Decision | null>(null);
  const [remark, setRemark] = useState(""), [error, setError] = useState("");
  const [busy, start] = useTransition();
  const selected = choices.find(c => c.status === choice);
  const requiresRemarks = choice === "held" || choice === "clarification";

  function open(status: Decision) {
    if (busy || dialog.current?.open) return;
    setChoice(status);
    setRemark("");
    setError("");
    dialog.current?.showModal();
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || busy) return;
    if (requiresRemarks && !remark.trim()) {
      setError("Director remarks are required.");
      return;
    }
    start(async () => {
      try {
        const result = await decide({ id, version, decision: choice, remark: remark.trim() });
        if (result.error) { setError(result.error); return; }
        dialog.current?.close();
        router.refresh();
      } catch {
        setError("Connection interrupted. Reload the payment to check its status before trying again.");
      }
    });
  }

  return <div className="pay-row-actions" role="group" aria-label="Director actions">
    {choices.map(({ status, label, Icon }) => <button
      key={status} type="button" className={`pay-icon-button pay-status--${status}`}
      aria-label={label} title={label} aria-haspopup="dialog" disabled={busy}
      onClick={() => open(status)}
    ><Icon size={20} strokeWidth={2.3} aria-hidden="true" /></button>)}
    <dialog ref={dialog} className="pay-decision-dialog" aria-labelledby={headingId} aria-describedby={summaryId}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { setChoice(null); setRemark(""); setError(""); }}
    >
      <form className="form pay-dialog-form" onSubmit={confirm}>
        <h2 id={headingId}>{selected?.heading ?? "Director decision"}</h2>
        <div className="pay-dialog-summary" id={summaryId}>
          <div><strong>{supplier}</strong><small>{site || "—"}</small></div>
          <strong>{money(amount || null)}</strong>
        </div>
        <label>Director remarks {requiresRemarks ? "*" : "(optional)"}
          <textarea rows={3} maxLength={1000} required={requiresRemarks} value={remark}
            disabled={busy} onChange={e => { setRemark(e.target.value); setError(""); }}
            placeholder={requiresRemarks ? "Enter the reason" : "Add a comment"} />
        </label>
        <p className="hint">{requiresRemarks ? "Remarks will be shared with the payment creator." : "Approval locks this payment. Only a Director can change it afterwards."}</p>
        {error && <p className="form__error" role="alert">{error}</p>}
        <div className="pay-dialog-buttons">
          <button type="button" className="button button--quiet" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className={`pay-decision-confirm pay-status--${choice ?? "approved"}`} disabled={busy || !choice}>
            {busy ? "Saving…" : choice === "approved" ? "Confirm approval" : choice === "held" ? "Confirm hold" : "Request clarification"}
          </button>
        </div>
      </form>
    </dialog>
  </div>;
}
