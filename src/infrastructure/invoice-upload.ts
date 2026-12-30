import { Refused } from "@/features/identity/domain/access";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";
const MAX_REQUEST=MAX_INVOICE_BYTES + 512*1024;
// Bound the body even when a client sends no Content-Length or bypasses nginx in dev.
export async function boundedForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) throw new Refused("Choose an invoice.");
  if (Number(request.headers.get("content-length"))>MAX_REQUEST || !request.body) throw new Refused("Invoice must be at most 5 MB.");
  const reader=request.body.getReader(), chunks: Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>MAX_REQUEST) {await reader.cancel();throw new Refused("Invoice must be at most 5 MB.");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try {return await new Response(bytes,{headers:{"Content-Type":request.headers.get("content-type")!}}).formData();}
  catch {throw new Refused("Invalid invoice upload.");}
}
