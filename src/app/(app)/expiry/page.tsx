import type { Metadata } from "next";
import { ChartCard, Donut, RankBars } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { Tile } from "@/components/charts/tile";
import { expiringDocuments } from "@/features/plant/application/assets";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Expiring documents" };

export default async function Expiry() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const due = await expiringDocuments(db(), scope);
  const { warningDays } = await getSettings(db());
  const expired = due.filter((d) => d.expired);
  const soon = due.filter((d) => !d.expired);
  const count = (items: typeof due, key: (d: (typeof due)[number]) => string) =>
    [...Map.groupBy(items, key)].map(([label, members]) => ({ label, value: members.length })).sort((a, b) => b.value - a.value);
  return (
    <>
      <h1>Documents</h1>
      <div className="tiles">
        <Tile label="Expired" value={expired.length} icon="alert" />
        <Tile label={`Due in ${warningDays} days`} value={soon.length} icon="paper" />
        <Tile label="Machines affected" value={new Set(due.map((d) => d.asset.id)).size} icon="machine" />
      </div>
      <div className="board">
        <ChartCard title="By document"><Donut data={count(due, (d) => d.document)} unit="papers" /></ChartCard>
        <ChartCard title="By site"><RankBars data={count(due, (d) => d.asset.site || "No site")} /></ChartCard>
      </div>
      <DataTable
        noun="paper"
        sort={{ column: 4 }}
        columns={[{ label: "Number" }, { label: "Document" }, { label: "Type" }, { label: "Site" }, { label: "Date" }, { label: "State" }]}
        rows={due.map((d) => ({
          id: `${d.asset.id}-${d.document}`,
          href: `/assets/${d.asset.id}`,
          cells: [d.asset.registration || d.asset.chassis || "No number", d.document, d.asset.type, d.asset.site, d.date, d.expired ? "Expired" : "Due soon"],
        }))}
      />
    </>
  );
}
