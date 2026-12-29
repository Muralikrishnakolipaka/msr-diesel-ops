import { createHash } from "node:crypto";
import sharp from "sharp";
import { Refused } from "@/features/identity/domain/access";
import type { ValidatedInvoice } from "@/features/payments/application/payments";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";

/** Re-encode images, reject unsupported data, and retain PDF bytes for native browser viewing. */
export async function validateInvoice(name: string, input: Uint8Array<ArrayBuffer>): Promise<ValidatedInvoice> {
  const refusal = new Refused("Use a valid JPEG, PNG, WebP or PDF invoice of at most 5 MB.");
  if (!input.length || input.length > MAX_INVOICE_BYTES) throw refusal;
  let bytes: Uint8Array<ArrayBuffer>, contentType: ValidatedInvoice["contentType"], extension: string;
  const raw=Buffer.from(input);
  if (raw.subarray(0,5).toString("ascii")==="%PDF-") {
    // A structural sanity check, not a malware scanner. PDF is never served as executable HTML.
    if (!/^%PDF-1\.[0-9]|^%PDF-2\.0/.test(raw.subarray(0,12).toString("ascii")) || !raw.subarray(-1024).toString("latin1").includes("%%EOF")) throw refusal;
    bytes=new Uint8Array(raw);contentType="application/pdf";extension="pdf";
  } else {
    try {
      const image=sharp(raw,{limitInputPixels:40_000_000,failOn:"error"});
      const meta=await image.metadata();
      if (!["jpeg","png","webp"].includes(meta.format??"") || (meta.pages??1)>1) throw refusal;
      // Preserve legibility, strip metadata/active content and bound stored size.
      bytes=new Uint8Array(await image.rotate().resize({width:3000,height:3000,fit:"inside",withoutEnlargement:true}).flatten({background:"#ffffff"}).jpeg({quality:88}).toBuffer());
      contentType="image/jpeg";extension="jpg";
    } catch { throw refusal; }
  }
  if (!bytes.length || bytes.length>MAX_INVOICE_BYTES) throw refusal;
  const stem=name.replace(/\.[^.]*$/,"").replace(/[\u0000-\u001f\u007f/\\]/g," ").trim().slice(0,150)||"invoice";
  return { filename:`${stem}.${extension}`, bytes, contentType, sha256:createHash("sha256").update(bytes).digest("hex") };
}
