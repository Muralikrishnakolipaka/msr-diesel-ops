import { FileSpreadsheet, FileText } from "lucide-react";

/** Keep the current filter query identical for both file formats. */
export function ReportDownloads({href,compact=false}:{href:string;compact?:boolean}){
  const pdfHref=href+(href.includes("?")?"&":"?")+"format=pdf";
  return <span className="report-downloads">
    <a className={`button button--quiet report-download--excel${compact?" button--small":""}`} href={href} aria-label="Download Excel"><FileSpreadsheet size={17} aria-hidden="true"/>{compact?"Excel":"Download Excel"}</a>
    <a className={`button button--quiet report-download--pdf${compact?" button--small":""}`} href={pdfHref} aria-label="Download PDF"><FileText size={17} aria-hidden="true"/>{compact?"PDF":"Download PDF"}</a>
  </span>;
}
