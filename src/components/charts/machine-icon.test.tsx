import { renderToStaticMarkup } from "react-dom/server";
import { describe,expect,it } from "vitest";
import { MachineIcon } from "./machine-icon";
describe("equipment icons",()=>it("renders a distinct equipment drawing for each register category",()=>{
 const categories=["Excavator","Tipper","Wheel Loader","Crusher","Crawler","Compressor","Hydra","Transit Mixer","Trailer","Backhoe Loader","Bulldozer","DG","Diesel Bowser","Four Wheeler","Rock Breaker","Water tanker","Tractor"];
 const icons=categories.map(category=>renderToStaticMarkup(<MachineIcon category={category}/>));
 expect(new Set(icons).size).toBe(categories.length);
 expect(icons.every(i=>i.includes('viewBox="0 0 66 36"'))).toBe(true);
}));
