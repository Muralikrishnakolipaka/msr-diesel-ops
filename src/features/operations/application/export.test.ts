// What someone types must reach the spreadsheet as text, never as a formula.
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";

/** The XML of every sheet inside an .xlsx (a zip file). */
function sheets(file: Buffer) {
  let xml = "";
  for (let at = file.indexOf("PK\x01\x02"); at !== -1; at = file.indexOf("PK\x01\x02", at + 4)) {
    const method = file.readUInt16LE(at + 10);
    const size = file.readUInt32LE(at + 20);
    const local = file.readUInt32LE(at + 42);
    const name = file.toString("utf8", at + 46, at + 46 + file.readUInt16LE(at + 28));
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + size);
    if (name.startsWith("xl/worksheets/")) xml += (method === 8 ? inflateRawSync(data) : data).toString("utf8");
  }
  return xml;
}

describe("spreadsheet text", () => {
  it("writes a value that looks like a formula as text", async () => {
    const xml = sheets(await writeExcelFile([[{ value: '=HYPERLINK("x")', type: String }]]).toBuffer());
    expect(xml).toContain("<c ");
    expect(xml).not.toContain("<f>");
    expect(xml).not.toContain('t="str"');
  });
});
