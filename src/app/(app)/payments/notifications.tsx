"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { PaymentAlerts, type AlertSetup } from "@/components/app/payment-alerts";
import { markNotifications } from "./actions";

type Notice={id:string;paymentId:string;message:string;readAt:string|null;createdAt:string};
export function PaymentNotifications({items,unread,alerts}:{items:Notice[];unread:number;alerts:AlertSetup|null}){
  const router=useRouter(),[pending,start]=useTransition(),[error,setError]=useState("");
  return <details className="pay-notifications"><summary className="button button--quiet"><Bell size={17}/> Notifications {unread>0&&<span className="pay-notification-count">{unread}</span>}</summary><div className="card pay-notification-list"><div className="pay-panel-head"><strong>Notifications</strong><button type="button" className="link" disabled={pending||unread===0} onClick={()=>start(async()=>{const r=await markNotifications();if(r.error)setError(r.error);else router.refresh();})}>Mark all read</button></div>{alerts&&<PaymentAlerts {...alerts}/>}{error&&<p role="alert" className="form__error">{error}</p>}{items.length?items.map(n=><Link key={n.id} href={`/payments/${n.paymentId}`} className={n.readAt?"":"pay-unread"}>{n.message}<small>{new Date(n.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</small></Link>):<p className="hint">No notifications.</p>}</div></details>;
}
