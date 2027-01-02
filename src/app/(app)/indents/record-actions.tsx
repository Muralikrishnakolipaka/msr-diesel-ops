import Link from "next/link";
import { Pencil } from "lucide-react";
import { ConfirmPurchase } from "./entry";
import { DeleteIndent } from "./delete-indent";

type RecordActionProps = {
  row: {
    id:string;
    revision:number;
    supplier:string;
    description:string;
    requestDate:string;
    purchaseDate:string|null;
    canEdit:boolean;
  };
  today:string;
  canConfirm:boolean;
};

export function IndentRecordActions({row,today,canConfirm}:RecordActionProps){
  const showConfirm=!row.purchaseDate&&canConfirm;
  return <div className="indent-record-actions">
    {showConfirm&&<ConfirmPurchase key={row.revision} revision={row.revision} id={row.id} today={today} minimum={row.requestDate} supplier={row.supplier}/>}
    {row.canEdit&&<Link href={`/indents/${row.id}/edit`} className="button button--quiet button--small indent-edit-icon" aria-label={`Edit ${row.description}`} title="Edit"><Pencil size={18} aria-hidden="true"/></Link>}
    {row.canEdit&&<DeleteIndent key={row.revision} id={row.id} revision={row.revision} description={row.description} purchased={!!row.purchaseDate}/>}
    {!showConfirm&&!row.canEdit&&"—"}
  </div>;
}
