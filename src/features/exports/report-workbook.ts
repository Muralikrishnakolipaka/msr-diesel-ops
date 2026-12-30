import type { CellObject, FileContent, Row, SheetOptions } from "write-excel-file/node";
import type { Cell } from "@/features/operations/application/export";

/** A shared, typed worksheet model used by the Excel and PDF renderers. */
export type ReportSheet = SheetOptions<FileContent> & { sheet: string; data: Row[]; headerRows: number };
export const reportStyle = { fontFamily: "Calibri", fontSize: 11, alignVertical: "center", wrap: true, borderStyle: "thin", borderColor: "#B7C6D6" } as const;
const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export function dateHeading(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}-${months[Number(month)-1]}-${year}`;
}
export function rangeHeading(from = "", to = "") {
  if (from && from === to) return dateHeading(from);
  if (from && to) return `${dateHeading(from)} to ${dateHeading(to)}`;
  if (from) return `From ${dateHeading(from)}`;
  if (to) return `Through ${dateHeading(to)}`;
  return "All dates";
}

/** Use an escaped comma pattern so Excel displays lakh/crore groups even on non-Indian locales.
 * Numeric cells remain numeric, and amounts retain two decimal places.
 */
export function indianCurrencyFormat(value: number) {
  const length = Math.max(1, Math.floor(Math.abs(value)).toString().length);
  if (length <= 5) return "#,##0.00";
  const groups = Math.ceil((length - 3) / 2);
  return ["#0", ...Array<string>(groups - 1).fill("00"), "000"].join("\\,") + ".00";
}
export function reportHeading(title: string, count: number): Row[] {
  const heading = (value: string, fontSize: number): Row => [
    { ...reportStyle, value, type: String, fontSize, fontWeight: "bold", backgroundColor: "#C4D7EB", textColor: "#000000", borderColor: "#242424", align: "center", height: 29, columnSpan: count },
    ...Array<null>(count - 1).fill(null),
  ];
  return [heading("M.S.R. Projects & Minerals (P) Ltd.", 18), heading("HO, Hyderabad", 17), heading(title, 18)];
}
export function reportCell(value: string | number, width: number, index: number, isMoney = false, bold = false): CellObject {
  const height = Math.min(400, Math.max(22, 15 * String(value).split("\n").reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/Math.max(1,width-3))),0)+8));
  const style = { ...reportStyle, height, backgroundColor: index % 2 ? "#F4F7FA" : "#FFFFFF", ...(bold ? {fontWeight:"bold" as const,textColor:"#000000"} : {}) };
  return typeof value === "number"
    ? { ...style, value, type: Number, ...(isMoney?{format:indianCurrencyFormat(value)}:{}), align: "right" }
    : { ...style, value, type: String, align: "left" };
}

export function reportWorkbook({title,heading,rows,metadata=[],name="Report"}:{
  title:string; heading:string; rows:Cell[][]; metadata?:string[]; name?:string;
}):ReportSheet[] {
  const [headers=[],...body]=rows;
  const count=Math.max(1,headers.length,...body.map(r=>r.length));
  const label=(n:number)=>String(headers[n]?.value??"");
  const columns=Array.from({length:count},(_,n)=>{
    const sample=body.slice(0,150).map(r=>String(r[n]?.value??"").length);
    return {width:Math.min(48,Math.max(12,label(n).length+3,...sample.map(l=>Math.min(l+2,42))))};
  });
  const data:Row[]=reportHeading(`${title} ${heading}`,count);
  for(const info of metadata) {
    data.push([{...reportStyle,value:info,type:String,fontWeight:"bold",backgroundColor:"#EAF1F9",columnSpan:count,height:24},...Array<null>(count-1).fill(null)]);
  }
  data.push(Array.from({length:count},(_,n)=>({...reportStyle,value:label(n),type:String,fontWeight:"bold",backgroundColor:"#DCE8F4",align:"center",height:28})));
  const headerRows=data.length;
  for(const [index,row] of body.entries()){
    if(!row.length){data.push(Array<null>(count).fill(null));continue;}
    data.push(Array.from({length:count},(_,n)=>{
      const cell=row[n];
      const bold=!!cell&&"fontWeight" in cell&&cell.fontWeight==="bold";
      return reportCell(cell?.value??"",columns[n].width,index,/₹|\bINR\b/i.test(label(n)),bold);
    }));
  }
  return [{sheet:name,data,columns,headerRows,stickyRowsCount:headerRows,showGridLines:false,orientation:"landscape"}];
}
