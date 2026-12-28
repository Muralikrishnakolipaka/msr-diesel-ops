import { ActionForm } from "@/components/app/action-form";
import type { requestsFor } from "@/features/operations/application/requests";
import { decideRequest } from "../../actions";
import { Where } from "./where";

type Request = Awaited<ReturnType<typeof requestsFor>>[number];

/** Change requests for this day: what each asks, and for the office, the decision. */
export function Requests({ requests, canDecide }: { requests: Request[]; canDecide: boolean }) {
  if (requests.length === 0) return null;
  return (
    <section>
      <h2>Change requests</h2>
      {requests.map((r) => (
        <div key={r.id} className="card">
          <p><span className="badge">{r.status}</span> {r.by}: {r.reason}</p>
          {r.place && <Where place={r.place} />}
          {r.decidedBy && <p className="hint">Decided by {r.decidedBy}{r.note ? `: ${r.note}` : ""}</p>}
          {r.changes.length > 0 && <ul>{r.changes.map((c) => <li key={c.label}>{c.label}: {c.from} → {c.to}</li>)}</ul>}
          {r.status === "pending" && canDecide && (
            <>
              <ActionForm action={decideRequest.bind(null, r.id, true)} submit="Approve">
                <label>Note (optional)<input name="note" maxLength={300} /></label>
              </ActionForm>
              <ActionForm action={decideRequest.bind(null, r.id, false)} submit="Reject" quiet>
                <label>Why not (optional)<input name="note" maxLength={300} /></label>
              </ActionForm>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
