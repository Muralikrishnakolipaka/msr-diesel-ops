import PdfPrinter from "pdfmake";
import vfs from "pdfmake/build/vfs_fonts";
import type { Content, ContentTable, TableCell, TDocumentDefinitions, TFontDictionary, PredefinedPageSize } from "pdfmake/interfaces";
import type { Cell } from "write-excel-file/node";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReportSheet } from "./report-workbook";

const roboto = vfs as unknown as Record<string,string>;
function font(script:string,weight:number){
  const family=script==="telugu"?"NotoSansTelugu":"NotoSansDevanagari";
  const variant=weight===700?"700Bold":"400Regular";
  return readFileSync(join(process.cwd(),"node_modules","@expo-google-fonts",`noto-sans-${script}`,variant,`${family}_${variant}.ttf`));
}
function printerFonts():TFontDictionary{
  return {
    Roboto:{normal:Buffer.from(roboto["Roboto-Regular.ttf"],"base64"),bold:Buffer.from(roboto["Roboto-Medium.ttf"],"base64"),italics:Buffer.from(roboto["Roboto-Italic.ttf"],"base64"),bolditalics:Buffer.from(roboto["Roboto-MediumItalic.ttf"],"base64")},
    Telugu:{normal:font("telugu",400),bold:font("telugu",700),italics:font("telugu",400),bolditalics:font("telugu",700)},
    Devanagari:{normal:font("devanagari",400),bold:font("devanagari",700),italics:font("devanagari",400),bolditalics:font("devanagari",700)},
  };
}

// Keep Indic word runs together so fontkit can shape conjuncts and vowel signs.
function textRuns(value:string){
  return value.split(/([\u0C00-\u0C7F\u200C\u200D]+|[\u0900-\u097F\u200C\u200D]+)/u).filter(Boolean).map(text=>({
    text,font:/[\u0C00-\u0C7F]/u.test(text)?"Telugu":/[\u0900-\u097F]/u.test(text)?"Devanagari":"Roboto",
  }));
}
const currency = new Intl.NumberFormat("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const numeric = new Intl.NumberFormat("en-IN",{maximumFractionDigits:3});
function cellValue(cell:Cell){
  if(cell==null)return "";
  const c=typeof cell==="object"&&!(cell instanceof Date)?cell:null;
  const value=c?c.value:cell;
  if(value==null)return "";
  if(typeof value==="number")return c?.format?.endsWith(".00")?currency.format(value):numeric.format(value);
  return value instanceof Date?value.toISOString().slice(0,10):String(value);
}
function pdfCell(cell:Cell,fontSize:number):TableCell {
  if(cell==null)return {text:""};
  const c=typeof cell==="object"&&!(cell instanceof Date)?cell:null;
  const value=cellValue(cell);
  return {
    text:textRuns(value),fontSize:c?.columnSpan&&c.columnSpan>1?Math.min(c.fontSize??13,15):Math.min(c?.fontSize??fontSize,fontSize),
    bold:c?.fontWeight==="bold",alignment:c?.align??"left",fillColor:c?.backgroundColor??"#FFFFFF",color:c?.textColor??"#111827",
    ...(c?.columnSpan&&c.columnSpan>1?{colSpan:c.columnSpan}:{}),
    margin:[0,2,0,2],
  };
}

/** Build downloadable, searchable vector-text PDFs from exactly the same worksheet model. */
export function pdfDefinition(sheets:ReportSheet[]):TDocumentDefinitions{
  const widest=Math.max(...sheets.map(s=>s.columns?.length??s.data[0].length));
  const pageSize:PredefinedPageSize=widest>28?"A2":widest>9?"A3":"A4";
  const pageWidth=pageSize==="A2"?1683.78:pageSize==="A3"?1190.55:841.89;
  const content:Content[]=sheets.map((sheet,index):ContentTable=>{
    const count=sheet.columns?.length??sheet.data[0].length;
    const padding=count>18?2:4;
    const weights=Array.from({length:count},(_,i)=>Math.min(48,Math.max(10,sheet.columns?.[i]?.width??16)));
    const width=pageWidth-48-count*(padding*2+0.6)-2;
    const sum=weights.reduce((a,b)=>a+b,0);
    const fontSize=count>18?7.5:count>12?8.5:9.5;
    return {
      ...(index?{pageBreak:"before" as const}:{}),
      table:{
        headerRows:sheet.headerRows,
        keepWithHeaderRows:sheet.data.length>sheet.headerRows?1:0,
        widths:weights.map(w=>width*w/sum),
        body:sheet.data.map(row=>Array.from({length:count},(_,i)=>pdfCell(row[i],fontSize))),
      },
      layout:{
        hLineWidth:()=>0.55,vLineWidth:()=>0.55,hLineColor:()=>"#A9B9CC",vLineColor:()=>"#A9B9CC",
        paddingLeft:()=>padding,paddingRight:()=>padding,paddingTop:()=>2,paddingBottom:()=>2,
      },
    };
  });
  return {
    info:{title:"MSR – Report",author:"M.S.R. Projects & Minerals (P) Ltd."},
    pageSize,pageOrientation:"landscape",pageMargins:[24,22,24,36],
    defaultStyle:{font:"Roboto",fontSize:9.5,color:"#111827"},
    content,footer:(page,pages)=>({text:`Page ${page} of ${pages}`,alignment:"right",fontSize:8,margin:[24,8,24,0],color:"#526275"}),
  };
}
export async function renderReportPdf(sheets:ReportSheet[]):Promise<Buffer>{
  const printer=new PdfPrinter(printerFonts());
  const doc=printer.createPdfKitDocument(pdfDefinition(sheets));
  return new Promise((resolve,reject)=>{
    const chunks:Buffer[]=[];
    doc.on("data",(chunk:Buffer)=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
    doc.end();
  });
}
