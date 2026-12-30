import type { Row, CellObject } from "write-excel-file/node";
import { Refused } from "@/features/identity/domain/access";
import type { PaymentView } from "./payments";
import { STATUS_LABEL, toPaise } from "../domain/payment";
import { dateHeading, rangeHeading, reportStyle, reportHeading, reportCell, indianCurrencyFormat, type ReportSheet } from "@/features/exports/report-workbook";

const columns = [
  ["Supplier", 30], ["Amount (INR)", 18], ["Site", 22], ["Subcontract", 16],
  ["Purpose", 50], ["Reference", 30], ["Invoice", 26], ["Status", 22],
  ["Entered by", 20], ["Submitted at (UTC)", 28], ["Decision at (UTC)", 28],
  ["Director", 20], ["Director remarks", 40],
] as const;
export const paymentDateHeading = dateHeading;
function total(payments:PaymentView[]){
  const paise=payments.reduce((sum,p)=>sum+(toPaise(p.amount)??BigInt(0)),BigInt(0));
  // Excel stores at most 15 significant digits. Refuse an inexact financial export.
  if(paise>BigInt("999999999999999"))throw new Refused("The total is too large for exact Excel currency formatting. Narrow the dates or site.");
  return Number(paise)/100;
}
const totalStyle = {...reportStyle,backgroundColor:"#DCE8F4",fontWeight:"bold",textColor:"#000000",height:26} as const;

function totalRow(amount:number,count:number,formula?:string):Row {
  return [
    {...totalStyle,value:"TOTAL",type:String,align:"right"},
    {...totalStyle,value:amount,type:Number,format:indianCurrencyFormat(amount),align:"right",...(formula?{formula}:{})},
    ...Array.from({length:count-2},():CellObject=>({...totalStyle,value:"",type:String})),
  ];
}
function makeSheet(payments: PaymentView[], heading: string, name: string): ReportSheet {
  const rows:Row[]=[
    ...reportHeading(`Payment Proposal Sheet ${heading}`,columns.length),
    columns.map(([value]) => ({ ...reportStyle, value, type: String, fontWeight: "bold", backgroundColor: "#DCE8F4", align: "center", height: 25 })),
  ];
  for (const [index,p] of payments.entries()) {
    const values = [p.supplier, p.amount ? Number(p.amount) : "", p.site, p.subcontract ?? "", p.purpose, p.reference, p.invoice?.filename ?? "", STATUS_LABEL[p.status], p.creator, p.submittedAt ?? "", p.decidedAt ?? "", p.decidedBy, p.directorRemarks];
    rows.push(values.map((value,i)=>reportCell(value,columns[i][1],index,i===1)));
  }
  rows.push(totalRow(total(payments),columns.length,payments.length?`SUM(B5:B${4+payments.length})`:undefined));
  return {sheet:name,data:rows,columns:columns.map(([,width])=>({width})),headerRows:4,stickyRowsCount:4,showGridLines:false,orientation:"landscape"};
}

/** A separate sheet per business date preserves date attribution without a date column.
 * A range summary is appended when more than one day is present.
 */
export function paymentWorkbook(payments: PaymentView[], from = "", to = ""): ReportSheet[] {
  const grouped = new Map<string, PaymentView[]>();
  for (const payment of payments) {
    const day = grouped.get(payment.date) ?? [];
    day.push(payment);
    grouped.set(payment.date, day);
  }
  if (!grouped.size) return [makeSheet([],rangeHeading(from,to),"Payments")];
  const ordered=[...grouped.entries()].sort(([a],[b])=>b.localeCompare(a));
  const sheets=ordered.map(([date,values])=>makeSheet(values,dateHeading(date),dateHeading(date)));
  if(ordered.length>1){
    const summaryRows:Row[]=[
      ...reportHeading(`Payment Proposal Sheet ${rangeHeading(from,to)} – Grand Total`,3),
      ["Payment day","Amount (INR)","Payments"].map(value=>({...reportStyle,value,type:String,fontWeight:"bold",backgroundColor:"#DCE8F4",align:"center",height:25})),
      ...ordered.map(([date,values],i)=>[reportCell(dateHeading(date),28,i),reportCell(total(values),20,i,true),reportCell(values.length,14,i)]),
      [{...totalStyle,value:"TOTAL",type:String,align:"right"},{...totalStyle,value:total(payments),type:Number,format:indianCurrencyFormat(total(payments)),align:"right",formula:`SUM(B5:B${4+ordered.length})`},{...totalStyle,value:payments.length,type:Number,align:"right",formula:`SUM(C5:C${4+ordered.length})`}],
    ];
    sheets.push({sheet:"Grand total",data:summaryRows,columns:[{width:36},{width:24},{width:16}],headerRows:4,stickyRowsCount:4,showGridLines:false,orientation:"landscape"});
  }
  return sheets;
}
