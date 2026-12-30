"use client";
import { useEffect,useState } from "react";
export function useRecordQuery<T>(url:string|null){
  const [result,setResult]=useState<{url:string;value:T}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const abort=new AbortController();
    const timer=setTimeout(async()=>{
      setResult(null);setError("");setBusy(!!url);
      if(!url)return;
      try{const r=await fetch(url,{signal:abort.signal,credentials:"same-origin",cache:"no-store"}),j=await r.json();if(!r.ok||j.error)throw Error(j.error??"Unable to load records.");if(!abort.signal.aborted)setResult({url,value:j.value});}
      catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:"Unable to load records.");}
      finally{if(!abort.signal.aborted)setBusy(false);}
    },220);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[url]);
  return {data:result?.url===url?result.value:null,error,busy};
}
