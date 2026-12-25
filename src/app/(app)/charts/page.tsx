import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/app/action-form";
import { ChartView } from "@/components/app/chart-view";
import { listCharts, listDashboards, runChart } from "@/features/analytics/application/charts";
import { chartInput, GROUPS, MEASURES, OPS, PERIODS, SHAPES, SOURCES, type Source, usableFields } from "@/features/analytics/domain/chart";
import { listFields } from "@/features/fields/application/fields";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { one } from "../analytics/filters";
import { refusable } from "../analytics/refusal";
import { archiveChart, saveChart, saveDashboard } from "./actions";

export const metadata: Metadata = { title: "Charts" };

const options = (entries: Record<string, string>) => Object.entries(entries).map(([k, v]) => <option key={k} value={k}>{v}</option>);

export default async function Charts({ searchParams }: PageProps<"/charts">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("chart.manage")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const [charts, dashboards, fields, roles] = await Promise.all([
    listCharts(db(), scope),
    listDashboards(db(), scope),
    listFields(db()),
    db().role.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const editing = charts.find((c) => c.id === Number(one(query, "edit")));
  const source = (Object.hasOwn(SOURCES, one(query, "source") ?? "") ? one(query, "source") : (editing?.definition.source ?? "lines")) as Source;
  const saved = editing?.definition.source === source ? editing.definition : undefined;
  const custom = (use: "measure" | "group") => Object.fromEntries(usableFields(fields.filter((f) => !f.archived), source, use).map((f) => [`field:${f.id}`, f.label]));
  const measures = { ...MEASURES[source], ...custom("measure") };
  const groups = { ...GROUPS[source], ...custom("group") };

  const asked = one(query, "measure")
    ? { source, op: one(query, "op"), measure: one(query, "measure"), group: one(query, "group"), shape: one(query, "shape"), days: one(query, "days") }
    : saved;
  const definition = asked ? chartInput.safeParse(asked) : null;
  const preview = definition?.success ? await refusable(() => runChart(db(), scope, definition.data)) : null;
  const value = (key: "op" | "measure" | "group" | "shape" | "days", first: string) => String(one(query, key) ?? saved?.[key] ?? first);

  return (
    <>
      <h1>Charts</h1>
      {one(query, "saved") && <p className="form__done" role="status">Chart saved. Add it to a dashboard below.</p>}

      <h2>{editing ? `Change “${editing.name}”` : "Build a chart"}</h2>
      <nav className="tabs" aria-label="Data">
        {Object.entries(SOURCES).map(([k, v]) => (
          <Link key={k} href={{ pathname: "/charts", query: { source: k, ...(editing && { edit: editing.id }) } }} aria-current={k === source ? "page" : undefined}>{v}</Link>
        ))}
      </nav>
      <form className="form card grid2" method="get" key={`${source}-${editing?.id ?? 0}`}>
        <input type="hidden" name="source" value={source} />
        {editing && <input type="hidden" name="edit" value={editing.id} />}
        <label>Measure<select name="measure" defaultValue={value("measure", Object.keys(measures)[0])}>{options(measures)}</select></label>
        <label>Worked out as<select name="op" defaultValue={value("op", "sum")}>{options(OPS)}</select></label>
        <label>Grouped by<select name="group" defaultValue={value("group", source === "stock" ? "day" : "type")}>{options(groups)}</select></label>
        <label>Shown as<select name="shape" defaultValue={value("shape", source === "stock" ? "line" : "bar")}>{options(SHAPES)}</select></label>
        {source !== "assets" && <label>Period<select name="days" defaultValue={value("days", "30")}>{options(PERIODS)}</select></label>}
        {source === "assets" && <input type="hidden" name="days" value="30" />}
        <button className="button">Preview</button>
      </form>

      {preview?.problem && <p role="alert" className="form__error">{preview.problem}</p>}
      {preview?.data && definition?.success && (
        <>
          <ChartView name="Preview" definition={definition.data} {...preview.data} />
          <div className="card">
            <ActionForm action={saveChart.bind(null, editing?.id ?? null, definition.data)} submit={editing ? "Save changes" : "Save chart"}>
              <label>Name<input name="name" required maxLength={80} defaultValue={editing?.name} autoComplete="off" /></label>
            </ActionForm>
          </div>
        </>
      )}

      <h2>Saved charts</h2>
      <ul className="rows">
        {charts.map((c) => (
          <li key={c.id}>
            <Link href={`/charts?edit=${c.id}`}>{c.name}{c.archived && " (archived)"}</Link>
            <form action={archiveChart.bind(null, c.id, !c.archived)}><button className="link">{c.archived ? "Restore" : "Archive"}</button></form>
          </li>
        ))}
      </ul>

      <h2>Dashboards</h2>
      {[...dashboards, null].map((d) => (
        <details key={d?.id ?? "new"} className="panel">
          <summary><strong>{d?.name ?? "New dashboard"}</strong></summary>
          <ActionForm action={saveDashboard.bind(null, d?.id ?? null)} submit="Save dashboard">
            <label>Name<input name="name" required maxLength={80} defaultValue={d?.name} /></label>
            <fieldset>
              <legend>Charts</legend>
              {charts.filter((c) => !c.archived).map((c) => (
                <label key={c.id} className="check"><input type="checkbox" name="chart" value={c.id} defaultChecked={d?.chartIds.includes(c.id)} />{c.name}</label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Shown to (none ticked means everyone)</legend>
              {roles.map((r) => (
                <label key={r.id} className="check"><input type="checkbox" name="role" value={r.id} defaultChecked={d?.roleIds.includes(r.id)} />{r.name}</label>
              ))}
            </fieldset>
          </ActionForm>
        </details>
      ))}
    </>
  );
}
