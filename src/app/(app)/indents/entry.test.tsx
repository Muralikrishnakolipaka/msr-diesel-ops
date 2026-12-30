import { renderToStaticMarkup } from "react-dom/server";
import { describe,it,expect,vi } from "vitest";
import { IndentEntry } from "./entry";
import { ServiceEntry } from "../service/entry";
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}));
vi.mock("./actions",()=>({saveIndents:vi.fn(),purchaseIndent:vi.fn()}));
const sites=[{id:1,name:"Araku"}],today="2026-12-30";
describe("record entry layouts",()=>{
  it("uses site master, date, supplier suggestions, searchable description and UOM",()=>{
    const html=renderToStaticMarkup(<IndentEntry sites={sites} today={today} firstId="first" suppliers={["DCM"]}/>);
    for(const name of ["Date","Site","Description","UOM","Quantity","Supplier","Add Item","Save requests"])expect(html).toContain(name);
    expect(html).toContain("Araku");
    expect(html).toContain("DCM");
    expect(html).toContain('value="2026-12-30"');
    expect(html).toContain("No.");
    expect(html).toContain("Set");
  });
  it("includes site-dependent machine and vehicle search, unit and one invoice picker",()=>{
    const html=renderToStaticMarkup(<ServiceEntry sites={sites} today={today} firstId="first"/>);
    for(const name of ["Site","Machine Type","Search vehicle","Vehicle No.","Service Reading","Hours","KM","Upload service invoice","Save service"])expect(html).toContain(name);
    expect(html).toContain('capture="environment"');
    expect(html).toContain("Browse Files");
    expect(html).toContain("Gallery");
  });
});
