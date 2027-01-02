import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/app/auto-form";
import { ReportDownloads } from "@/components/app/report-downloads";
import { activityChoices, described, listActivity } from "@/features/audit/application/log";
import { words } from "@/features/audit/domain/describe";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { one } from "../analytics/filters";
import { refusable } from "../analytics/refusal";
import { CheckLog } from "./check-log";
import { filterFrom, when } from "./shared";

export const metadata: Metadata = { title: "Activity log" };

export default async function Activity({ searchParams }: PageProps<"/activity">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("audit.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const chosen = filterFrom((name) => one(query, name));
  const [sites, choices, result] = await Promise.all([
    listSites(db(), scope),
    activityChoices(db(), scope),
    refusable(() => listActivity(db(), scope, chosen)),
  ]);
  const names = new Map(sites.map((s) => [s.id, s.name]));
  const siteName = (id: number) => names.get(id) ?? `Site ${id}`;
  const kept = Object.fromEntries(Object.entries(query).filter((pair): pair is [string, string] => typeof pair[1] === "string" && pair[1] !== "" && pair[0] !== "page"));
  const link = (page: number) => ({ pathname: "/activity" as const, query: { ...kept, page } });

  return (
    <>
      <h1>Activity log</h1>
      <AutoForm action="/activity" className="form card filters" label="Filter the log" values={{ q: chosen.search, from: chosen.from, to: chosen.to, person: chosen.actorId, action: chosen.action, site: chosen.siteId ? String(chosen.siteId) : "" }}>
        <label>Search<input type="search" enterKeyHint="search" name="q" maxLength={100} placeholder="Code, supplier…" title="Payment code, supplier, vehicle, person or any other words in an entry" defaultValue={chosen.search} /></label>
        <label>From<input type="date" name="from" defaultValue={chosen.from} /></label>
        <label>To<input type="date" name="to" defaultValue={chosen.to} /></label>
        <label>Person<select name="person" defaultValue={chosen.actorId ?? ""}><option value="">Anyone</option>{choices.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Action<select name="action" defaultValue={chosen.action ?? ""}><option value="">Anything</option>{choices.actions.map((a) => <option key={a} value={a}>{words(a)}</option>)}</select></label>
        <label>Site<select name="site" defaultValue={chosen.siteId ?? ""}><option value="">All</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </AutoForm>
      <p className="panel__actions"><ReportDownloads href={`/activity/excel?${new URLSearchParams(kept)}`} /></p>
      {scope.sites === "all" && <CheckLog />}

      {result.problem && <p role="alert" className="form__error">{result.problem}</p>}
      {result.data && (
        <>
          {result.data.entries.length === 0 && <p>Nothing matches.</p>}
          {result.data.entries.map((e) => {
            const { action, subject, link: target, changes } = described(e, siteName);
            return (
              <article key={String(e.id)} className="card">
                <p><strong>{action}</strong> · {e.actorName}</p>
                <p>{target ? <Link href={target} prefetch={false}>{subject}</Link> : subject}{e.siteId ? ` · ${siteName(e.siteId)}` : ""}</p>
                <p className="hint">{[when.format(e.at), e.device, e.address, `entry ${e.id}`].filter(Boolean).join(" · ")}</p>
                {changes.length > 0 && <ul className="history">{changes.map((line) => <li key={line}>{line}</li>)}</ul>}
                {e.subjectId.length > 8 && <p><Link className="link" href={{ pathname: "/activity", query: { q: e.subjectId } }} prefetch={false}>Everything about this</Link></p>}
              </article>
            );
          })}
          <p className="panel__actions">
            {result.data.page > 1 && <Link className="button button--quiet" href={link(result.data.page - 1)}>Newer</Link>}
            {result.data.more && <Link className="button button--quiet" href={link(result.data.page + 1)}>Older</Link>}
          </p>
        </>
      )}
    </>
  );
}
