import type { CellObject, FileContent, Row, Sheet } from "write-excel-file/node";
import type { PaymentView } from "./payments";
import { STATUS_LABEL } from "../domain/payment";

const columns = [
  ["Supplier", 30], ["Amount (INR)", 18], ["Site", 22], ["Subcontract", 16],
  ["Purpose", 50], ["Reference", 30], ["Invoice", 26], ["Status", 22],
  ["Entered by", 20], ["Submitted at (UTC)", 28], ["Decision at (UTC)", 28],
  ["Director", 20], ["Director remarks", 40],
] as const;
const border = { borderStyle: "thin", borderColor: "#B7C6D6" } as const;
const base = { ...border, fontFamily: "Calibri", fontSize: 11, alignVertical: "center", wrap: true } as const;
const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export function paymentDateHeading(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}-${months[Number(month)-1]}-${year}`;
}
function selectedHeading(from: string, to: string) {
  if (from && from === to) return paymentDateHeading(from);
  if (from && to) return `${paymentDateHeading(from)} to ${paymentDateHeading(to)}`;
  if (from) return `From ${paymentDateHeading(from)}`;
  if (to) return `Through ${paymentDateHeading(to)}`;
  return "All dates";
}

function makeSheet(payments: PaymentView[], heading: string, name: string): Sheet<FileContent> {
  const title = (value: string, fontSize: number): Row => [
    { ...base, value, type: String, fontSize, fontWeight: "bold", backgroundColor: "#C4D7EB", textColor: "#000000", borderColor: "#242424", align: "center", height: 29, columnSpan: columns.length },
    ...Array<null>(columns.length - 1).fill(null),
  ];
  const rows: Row[] = [
    title("M.S.R. Projects & Minerals (P) Ltd.", 18),
    title("HO, Hyderabad", 17),
    title(`Payment Proposal Sheet ${heading}`, 18),
    columns.map(([value]) => ({ ...base, value, type: String, fontWeight: "bold", backgroundColor: "#DCE8F4", align: "center", height: 25 })),
  ];

  for (const [index, p] of payments.entries()) {
    const values = [p.supplier, p.amount ? Number(p.amount) : "", p.site, p.subcontract ?? "", p.purpose, p.reference, p.invoice?.filename ?? "", STATUS_LABEL[p.status], p.creator, p.submittedAt ?? "", p.decidedAt ?? "", p.decidedBy, p.directorRemarks];
    // Explicit row height keeps long wrapped descriptions readable in Excel.
    const lines = Math.max(...values.map((v, i) => String(v).split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / (columns[i][1] - 3))), 0)));
    const height = Math.min(400, Math.max(22, 15 * lines + 8));
    rows.push(values.map((value): CellObject => {
      const style = { ...base, height, backgroundColor: index % 2 ? "#F4F7FA" : "#FFFFFF" };
      return typeof value === "number"
        ? { ...style, value, type: Number, format: "#,##0.00", align: "right" }
        : { ...style, value, type: String, align: "left" };
    }));
  }
  return { sheet: name, data: rows, columns: columns.map(([,width]) => ({width})), stickyRowsCount: 4, showGridLines: false, orientation: "landscape" };
}

/** A separate sheet per business date preserves date attribution without a date column. */
export function paymentWorkbook(payments: PaymentView[], from = "", to = ""): Sheet<FileContent>[] {
  const grouped = new Map<string, PaymentView[]>();
  for (const payment of payments) {
    const day = grouped.get(payment.date) ?? [];
    day.push(payment);
    grouped.set(payment.date, day);
  }
  if (!grouped.size) return [makeSheet([], selectedHeading(from, to), "Payments")];
  return [...grouped.entries()].sort(([a], [b]) => b.localeCompare(a))
    .map(([date, values]) => makeSheet(values, paymentDateHeading(date), paymentDateHeading(date)));
}
