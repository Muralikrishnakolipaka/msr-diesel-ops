import type { FieldDefinition } from "@/features/fields/domain/custom";
import type { ReportView } from "@/features/operations/application/reports";
import { drilledFeet, vehicleCategoryLabel } from "@/features/operations/domain/report";

/** The report as the paper sheet lays it out. Used for reading and printing. */
export function Sheet({ report, fields }: { report: ReportView; fields: FieldDefinition[] }) {
  const named = (values: Record<string, string>) => fields.filter((f) => values[f.id]).map((f) => `${f.label}: ${values[f.id]}`);
  return (
    <>
      <div className="scroll">
        <table className="table">
          <thead>
            <tr><th>Vehicle</th><th>Vehicle Category</th><th>HSD</th><th>SMR</th><th>CMR</th><th>Hrs/Km</th><th>Trips</th><th>Tonnage</th><th>Shift</th><th>Remarks</th></tr>
          </thead>
          <tbody>
            {report.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.vehicle} {l.registration}</td>
                <td>{vehicleCategoryLabel(l.vehicleCategory)}</td>
                <td>{l.crusherRole && l.crusherRole !== "fuel" ? "Shared" : l.litres}</td>
                <td>{l.startMeter}</td>
                <td>{l.closeMeter}</td>
                <td>{l.worked !== null && `${l.worked} ${l.meterUnit}`}</td>
                <td>{l.trips}</td>
                <td>{l.tonnage}</td>
                <td>{l.shift === "day" ? "Day" : l.shift === "night" ? "Night" : ""}</td>
                <td>{[l.holes !== null && `${l.holes} holes x ${l.holeDepthFt ?? "?"} ft = ${drilledFeet(l) ?? "?"} ft`, l.breakdown && "Breakdown", l.remarks, ...named(l.custom)].filter(Boolean).join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
