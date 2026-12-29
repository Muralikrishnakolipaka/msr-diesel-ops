import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { validateInvoice } from "./payment-invoice";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";

describe("private invoice validation",()=>{
  it("decodes an image rather than trusting its extension and re-encodes it",async()=>{
    const image=await sharp({create:{width:20,height:30,channels:3,background:"white"}}).png().toBuffer();
    const result=await validateInvoice("example.pdf",new Uint8Array(image));
    expect(result.contentType).toBe("image/jpeg");
    expect(result.filename).toBe("example.jpg");
    expect((await sharp(result.bytes).metadata()).format).toBe("jpeg");
    expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it("checks PDF structure, normalizes name and preserves the bytes",async()=>{
    const pdf=new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    const r=await validateInvoice("../test.html",pdf);
    expect(r.contentType).toBe("application/pdf");expect(r.filename).not.toContain("/");expect(r.bytes).toEqual(pdf);
  });
  it("rejects unsupported, truncated and oversized uploads",async()=>{
    for(const bytes of [new TextEncoder().encode("<html>evil</html>"),new TextEncoder().encode("%PDF-1.7 incomplete"),new Uint8Array(MAX_INVOICE_BYTES+1)])await expect(validateInvoice("file.pdf",bytes)).rejects.toThrow("valid");
  });
});
