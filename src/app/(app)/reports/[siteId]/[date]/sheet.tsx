import { DataTable } from "@/components/charts/data-table";
import type { FieldDefinition } from "@/features/fields/domain/custom";
import type { ReportView } from "@/features/operations/application/reports";
import { drilledFeet, vehicleCategoryLabel } from "@/features/operations/domain/report";

const COLUMNS = ["Vehicle", "Vehicle Category", "HSD", "SMR", "CMR", "Hrs/Km", "Trips", "Tonnage", "Shift", "Remarks"]
  .map((label) => ({ label, plain: true, numeric: ["HSD", "SMR", "CMR", "Trips", "Tonnage"].includes(label) }));

/** The report as the paper sheet lays it out. Used for reading and printing. */
export function Sheet({ report, fields, print }: { report: ReportView; fields: FieldDefinition[]; print?: boolean }) {
  const named = (values: Record<string, string>) => fields.filter((f) => values[f.id]).map((f) => `${f.label}: ${values[f.id]}`);
  const rows = report.lines.map((l) => ({
    id: String(l.id),
    cells: [
      `${l.vehicle} ${l.registration}`,
      vehicleCategoryLabel(l.vehicleCategory),
      l.crusherRole && l.crusherRole !== "fuel" ? "Shared" : l.litres,
      l.startMeter,
      l.closeMeter,
      l.worked === null ? null : `${l.worked} ${l.meterUnit}`,
      l.trips,
      l.tonnage,
      l.shift === "day" ? "Day" : l.shift === "night" ? "Night" : "",
      [l.holes !== null && `${l.holes} holes x ${l.holeDepthFt ?? "?"} ft = ${drilledFeet(l) ?? "?"} ft`, l.breakdown && "Breakdown", l.remarks, ...named(l.custom)].filter(Boolean).join("; "),
    ],
  }));
  return (
    <>
      {print ? (
        <div className="scroll">
          <table className="table">
            <thead><tr>{COLUMNS.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id}>{row.cells.map((cell, i) => <td key={COLUMNS[i].label}>{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <DataTable noun="entry" pageSize={50} columns={COLUMNS} rows={rows} />}
      <dl className="stock card">
        <div><dt>Opening</dt><dd>{report.opening}</dd></div>
        <div><dt>Received</dt><dd>{report.received}</dd></div>
        {report.adjustment !== 0 && <div><dt>Adjustment</dt><dd>{report.adjustment}</dd></div>}
        <div><dt>Used</dt><dd>{report.used}</dd></div>
        <div><dt>Balance</dt><dd>{report.closing}</dd></div>
      </dl>
      <p>Day: {report.tripsDay ?? "—"} trips, {report.tonnageDay ?? "—"} t. Night: {report.tripsNight ?? "—"} trips, {report.tonnageNight ?? "—"} t.</p>
      {report.remarks && <p>Remarks: {report.remarks}</p>}
      {named(report.custom).map((value) => <p key={value}>{value}</p>)}
      {report.adjustments.map((a) => <p key={a.id}>Adjustment {a.litres} L: {a.reason}</p>)}
    </>
  );
}
