"use client";
import { useRef, useId } from "react";
import Image from "next/image";
import { Camera, Images, FolderOpen, Upload, Eye, X, Download } from "lucide-react";

const files="image/jpeg,image/png,image/webp,application/pdf";
export function InvoicePicker({label,disabled,onSelect}:{label:string;disabled?:boolean;onSelect:(file:File)=>void}){
  const browse=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null),id=useId();
  const pick=(ref:React.RefObject<HTMLInputElement|null>)=>{dialog.current?.close();ref.current?.click();};
  const changed=(e:React.ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];e.target.value="";if(file)onSelect(file);};
  return <>
    <button type="button" className="msr-invoice-icon pay-icon-button" disabled={disabled} aria-label={label} title={label} onClick={()=>{if(window.matchMedia("(pointer: coarse)").matches)dialog.current?.showModal();else browse.current?.click();}}><Upload size={20}/></button>
    <input ref={browse} type="file" hidden disabled={disabled} accept={files} onChange={changed} aria-label="Browse files"/>
    <input ref={gallery} type="file" hidden disabled={disabled} accept="image/jpeg,image/png,image/webp" onChange={changed} aria-label="Choose from gallery"/>
    <input ref={camera} type="file" hidden disabled={disabled} accept="image/*" capture="environment" onChange={changed} aria-label="Take invoice photo"/>
    <dialog ref={dialog} className="msr-invoice-dialog" aria-labelledby={id}><div className="msr-dialog-head"><h2 id={id}>Upload invoice</h2><button type="button" className="button button--quiet" aria-label="Close" onClick={()=>dialog.current?.close()}><X size={20}/></button></div><div className="msr-upload-choices">
      <button type="button" className="button button--quiet" onClick={()=>pick(camera)}><Camera size={20}/>Camera</button>
      <button type="button" className="button button--quiet" onClick={()=>pick(gallery)}><Images size={20}/>Gallery</button>
      <button type="button" className="button button--quiet" onClick={()=>pick(browse)}><FolderOpen size={20}/>Browse Files</button>
    </div></dialog>
  </>;
}
export function InvoicePreview({url,contentType,filename}:{url:string;contentType:string;filename:string}){
  const dialog=useRef<HTMLDialogElement>(null),id=useId();
  if(!contentType.startsWith("image/"))return <a className="pay-icon-button pay-invoice-link" href={url} target="_blank" rel="noopener noreferrer" aria-label="Preview invoice" title="Preview invoice"><Eye size={20} aria-hidden="true"/></a>;
  return <><button type="button" className="pay-icon-button pay-invoice-link" aria-label="Preview invoice" title="Preview invoice" onClick={()=>dialog.current?.showModal()}><Eye size={20}/></button><dialog ref={dialog} aria-labelledby={id} className="msr-invoice-dialog msr-preview-dialog"><div className="msr-dialog-head"><h2 id={id}>Invoice</h2><button type="button" className="button button--quiet" aria-label="Close invoice" onClick={()=>dialog.current?.close()}><X size={20}/></button></div><p className="hint">{filename}</p><Image src={url} loading="lazy" alt="Invoice preview" width={900} height={900} unoptimized/><div className="msr-upload-row"><a className="button button--quiet" href={url} target="_blank" rel="noopener noreferrer">Open full size</a><a className="button" href={url+"?download=1"}><Download size={16}/>Download</a></div></dialog></>;
}
