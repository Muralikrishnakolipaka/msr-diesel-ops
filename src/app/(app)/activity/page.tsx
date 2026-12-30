import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/app/auto-form";
import { activityChoices, listActivity } from "@/features/audit/application/log";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { one } from "../analytics/filters";
import { refusable } from "../analytics/refusal";

export const metadata: Metadata = { title: "Activity log" };

const words = (action: string) => action.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());
const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const show = (value: unknown) => (value === undefined || value === null || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value));
const fields = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

function Change({ before, after }: { before: unknown; after: unknown }) {
  if (before === null && after === null) return null;
  const [old, now] = [fields(before), fields(after)];
  if ((before !== null && !old) || (after !== null && !now)) return <p>{show(before)} → {show(after)}</p>;
  // With both sides known, list only what differs.
  const names = [...new Set([...Object.keys(old ?? {}), ...Object.keys(now ?? {})])]
    .filter((name) => !old || !now || show(old[name]) !== show(now[name]));
  return (
    <ul className="history">
      {names.map((name) => (
        <li key={name}>{name}: {old && now ? `${show(old[name])} → ${show(now[name])}` : show((old ?? now)![name])}</li>
      ))}
    </ul>
  );
}

export default async function Activity({ searchParams }: PageProps<"/activity">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("audit.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const chosen = {
    from: one(query, "from"), to: one(query, "to"), actorId: one(query, "person"), action: one(query, "action"),
    siteId: Number(one(query, "site")) || undefined,
  };
  const [sites, choices, result] = await Promise.all([
    listSites(db(), scope),
    activityChoices(db(), scope),
    refusable(() => listActivity(db(), scope, { ...chosen, page: Number(one(query, "page")) })),
  ]);
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  const link = (page: number) => ({
    pathname: "/activity" as const,
    query: { ...Object.fromEntries(Object.entries(query).filter(([, v]) => v)), page },
  });

  return (
    <>
      <h1>Activity log</h1>
      <AutoForm action="/activity" className="form card filters" label="Filter the log" values={{ from: chosen.from, to: chosen.to, person: chosen.actorId, action: chosen.action, site: chosen.siteId ? String(chosen.siteId) : "" }}>
        <label>From<input type="date" name="from" defaultValue={chosen.from} /></label>
        <label>To<input type="date" name="to" defaultValue={chosen.to} /></label>
        <label>Person<select name="person" defaultValue={chosen.actorId ?? ""}><option value="">Anyone</option>{choices.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Action<select name="action" defaultValue={chosen.action ?? ""}><option value="">Anything</option>{choices.actions.map((a) => <option key={a} value={a}>{words(a)}</option>)}</select></label>
        <label>Site<select name="site" defaultValue={chosen.siteId ?? ""}><option value="">All</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </AutoForm>

      {result.problem && <p role="alert" className="form__error">{result.problem}</p>}
      {result.data && (
        <>
          {result.data.entries.length === 0 && <p>Nothing matches.</p>}
          {result.data.entries.map((e) => (
            <article key={String(e.id)} className="card">
              <p><strong>{words(e.action)}</strong> · {e.actorName}</p>
              <p className="hint">{when.format(e.at)} · {e.subjectType.replace(/_/g, " ")} {e.subjectId}{e.siteId ? ` · ${siteName.get(e.siteId) ?? `site ${e.siteId}`}` : ""}</p>
              <Change before={e.before} after={e.after} />
            </article>
          ))}
          <p className="panel__actions">
            {result.data.page > 1 && <Link className="button button--quiet" href={link(result.data.page - 1)}>Newer</Link>}
            {result.data.more && <Link className="button button--quiet" href={link(result.data.page + 1)}>Older</Link>}
          </p>
        </>
      )}
    </>
  );
}
