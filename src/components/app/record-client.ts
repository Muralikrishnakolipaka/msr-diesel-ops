"use client";
import { useEffect,useState } from "react";
export function useRecordQuery<T>(url:string|null){
  const [result,setResult]=useState<{url:string;value:T|null;error:string}|null>(null);
  useEffect(()=>{
    if(!url)return;
    const abort=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const r=await fetch(url,{signal:abort.signal,credentials:"same-origin",cache:"no-store"}),j=await r.json();
        if(!r.ok||j.error)throw Error(j.error??"Unable to load records.");
        if(!abort.signal.aborted)setResult({url,value:j.value,error:""});
      }catch(e){
        if(!abort.signal.aborted)setResult({url,value:null,error:e instanceof Error?e.message:"Unable to load records."});
      }
    },220);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[url]);
  const current=url&&result?.url===url?result:null;
  return {data:current?.value??null,error:current?.error??"",busy:!!url&&!current};
}
