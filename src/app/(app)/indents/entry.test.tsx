import { renderToStaticMarkup } from "react-dom/server";
import { describe,it,expect,vi } from "vitest";
import { IndentEntry, IndentEntryRow } from "./entry";
import { EditIndentForm } from "./[id]/edit/edit-form";
import { ServiceEntry } from "../service/entry";
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}));
vi.mock("./actions",()=>({saveIndents:vi.fn(),purchaseIndent:vi.fn(),correctIndent:vi.fn()}));
const sites=[{id:1,name:"Araku"}],today="2026-12-30";
describe("record entry layouts",()=>{
  it("uses site master, date, supplier suggestions, searchable description and UOM",()=>{
    const html=renderToStaticMarkup(<IndentEntry sites={sites} today={today} firstId="first" suppliers={["DCM"]}/>);
    for(const name of ["Date","Site","Subcontractor","Description","UOM","Quantity","Supplier","Add Item","Save requests"])expect(html).toContain(name);
    expect(html).toContain("Araku");
    expect(html).toContain("DCM");
    expect(html).toContain('value="2026-12-30"');
    expect(html).toContain("No.");
    expect(html).toContain("Set");
    expect(html).toContain('<option value="Barrel">Barrel</option>');
    expect(html).toContain('<option value="Mtr">Mtr.</option>');
    expect(html.indexOf(">Site<select")).toBeLessThan(html.indexOf(">Subcontractor<select"));
    expect(html.indexOf(">Subcontractor<select")).toBeLessThan(html.indexOf(">Description<input"));
    for(const [value,label] of [["SMR","SMR"],["Rockteck","Rocktec"],["Balaji","Balaji"],["MSR","N/A"]]) {
      expect(html).toContain(`<option value="${value}">${label}</option>`);
    }
    expect(html).not.toContain('>MSR</option>');
    expect(html).not.toContain('>Rockteck</option>');
  });
  it("renders live history below the item fields without saving",()=>{
    const html=renderToStaticMarkup(<IndentEntryRow row={{id:"item",date:today,siteId:1,subcontract:"Rockteck",description:"Hydraulic Oil",uom:"L",quantity:"",supplier:""}} index={0} sites={sites} today={today} supplierList="suppliers" busy={false} canRemove={false} change={()=>{}} remove={()=>{}}/>);
    expect(html.indexOf("Previous purchase history")).toBeGreaterThan(html.indexOf("Supplier"));
    expect(html).toContain("Araku · Hydraulic Oil");
    expect(html).toContain('<option value="Rockteck" selected="">Rocktec</option>');
    expect(html).toContain("Searching previous purchases");
  });
  it("prefills a purchased indent with both purchase fields and new UOM choices",()=>{
    const html=renderToStaticMarkup(<EditIndentForm item={{id:"existing",revision:1,date:today,siteId:1,subcontract:null,description:"Hydraulic Oil",uom:"Barrel",quantity:"2.000",supplier:"DCM",purchaseDate:today,purchaseSupplier:"Purchased supplier"}} sites={sites} today={today} suppliers={["DCM"]}/>);
    for(const label of ["Correct confirmed purchase","Purchase date","Purchase supplier","Reason for correction","Save changes","Cancel","Not set (legacy)","Mtr."])expect(html).toContain(label);
    expect(html).toContain('value="Barrel" selected=""');
    expect(html).toContain('value="Hydraulic Oil"');
    expect(html).toContain('value="Purchased supplier"');
  });
  it("does not expose purchase confirmation fields when editing an unconfirmed request",()=>{
    const html=renderToStaticMarkup(<EditIndentForm item={{id:"existing",revision:0,date:today,siteId:1,subcontract:"SMR",description:"Cable",uom:"Mtr",quantity:"2.000",supplier:"DCM",purchaseDate:null,purchaseSupplier:null}} sites={sites} today={today} suppliers={[]}/>);
    expect(html).toContain('value="Mtr" selected=""');
    expect(html).not.toContain("Purchase supplier");
    expect(html).not.toContain("Purchase date");
  });
  it("includes site-dependent machine and vehicle search, unit and one invoice picker",()=>{
    const html=renderToStaticMarkup(<ServiceEntry sites={sites} today={today} firstId="first"/>);
    for(const name of ["Site","Machine Type","Search vehicle","Vehicle No.","Service Reading","Hours","KM","Upload service invoice","Save service"])expect(html).toContain(name);
    expect(html.indexOf("Search vehicle")).toBeLessThan(html.indexOf("Machine Type"));
    expect(html.indexOf("Machine Type")).toBeLessThan(html.indexOf("Vehicle No."));
    expect(html).toContain('class="service-search"');
    expect(html).toContain('capture="environment"');
    expect(html).toContain("Browse Files");
    expect(html).toContain("Gallery");
  });
});
