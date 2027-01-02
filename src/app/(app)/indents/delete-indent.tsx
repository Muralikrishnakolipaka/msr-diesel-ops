"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { removeIndent } from "./actions";

export function DeleteIndent({id,revision,description,purchased}:{id:string;revision:number;description:string;purchased:boolean}){
  const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function remove(){
    if(busy)return;
    const detail=purchased?"This confirmed purchase will be removed from purchase history and reports.":"This request will be removed from records and reports.";
    if(!window.confirm(`Delete "${description}"? ${detail} The original record and audit history will be retained.`))return;
    setBusy(true);setError("");
    try{
      const result=await removeIndent({id,revision});
      if(result.error)setError(result.error);
      else router.refresh();
    }catch{setError("Unable to delete. Refresh the records and try again.");}
    finally{setBusy(false);}
  }
  return <><button type="button" className="button button--quiet button--small indent-delete-icon" title="Delete" aria-label={`Delete ${description}`} disabled={busy} onClick={()=>void remove()}><Trash2 size={18} aria-hidden="true"/></button>{error&&<p role="alert" className="form__error indent-delete-error">{error}</p>}</>;
}
