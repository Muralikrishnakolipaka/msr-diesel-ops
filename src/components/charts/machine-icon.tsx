import type { ReactNode } from "react";

/* Original equipment silhouettes, with typical industrial paint finishes.
   The palette represents equipment categories, not individual fleet paint records. */
function Wheels({xs=[13,47],y=27}:{xs?:number[];y?:number}){
  return <>{xs.map(x=><g key={x}><circle cx={x} cy={y} r="5" fill="var(--machine-tire)"/><circle cx={x} cy={y} r="1.8" fill="var(--machine-metal)"/></g>)}</>;
}
const Track=()=> <g><rect x="7" y="23" width="34" height="9" rx="4.5" fill="var(--machine-tire)"/>{[13,21,29,36].map(x=><circle key={x} cx={x} cy="27.5" r="2.1" fill="var(--machine-metal)"/>)}</g>;
const Cab=()=> <><path d="M9 22V10h12l6 7v5Z"/><path d="M13 12h7l4 6H13z" fill="var(--machine-glass)"/></>;
const TruckBase=()=> <><path d="M5 22h52v4H5z" fill="var(--machine-tire)"/><Cab/><Wheels xs={[13,44,53]}/></>;
export function MachineIcon({category}:{category:string}){
  const t=category.trim().toLowerCase().replace(/[-_]/g," ");
  let art:ReactNode,kind="other";
  if(/rock breaker/.test(t)){kind="breaker";art=<><Track/><path d="M12 22v-9h13l5 9zM16 14v-5h8l4 5zM28 18l14-14 5 2 4 12-5 1-4-9-11 12z"/><path d="M17 10h7l3 4H17Z" fill="var(--machine-glass)"/><path d="M44 18h10v8H44z" fill="var(--machine-metal)"/><path d="M49 26v8" fill="none"/></>;}
  else if(/excavator/.test(t)){kind="excavator";art=<><Track/><path d="M10 23V14h17l5 9zM17 14V6h11l6 8h-8v9h-9z"/><path d="M20 8h7l4 6H20z" fill="var(--machine-glass)"/><path d="M31 15 43 4l4 2 7 16-4 2-8-13-8 9Z"/><path d="M50 22l12 1-3 7h-8l-2-5z" fill="var(--machine-metal)"/></>;}
  else if(/tipper|dump truck/.test(t)){kind="tipper";art=<><TruckBase/><path d="M28 9h32l-3 13H31z" fill="var(--machine-tipper-bed)"/><path d="M30 13h27M38 14v6M47 14v6" fill="none"/></>;}
  else if(/wheel loader/.test(t)){kind="loader";art=<><path d="M7 23V15h9v-7h12l6 15z"/><path d="M20 11h7l4 8H20z" fill="var(--machine-glass)"/><path d="M34 17l13-9 3 3-12 14Z"/><path d="M43 23l17-4-4 11H45z" fill="var(--machine-metal)"/><Wheels xs={[14,34]}/></>;}
  else if(/crusher/.test(t)){kind="crusher";art=<><Track/><path d="M8 22V11h25l7 11zM32 10l12-6h13v4h-9L34 20zM13 6h17l-4 5H17z"/><path d="M42 20h16v4H42z" fill="var(--machine-tire)"/><path d="M57 24v7" fill="none"/></>;}
  else if(/crawler/.test(t)){kind="crawler";art=<><Track/><path d="M12 23V13h25v10zM24 13V5h10l4 8z"/><path d="M27 7h6l3 5h-9z" fill="var(--machine-glass)"/><path d="M40 19h10v5H40z"/></>;}
  else if(/compressor/.test(t)){kind="compressor";art=<><path d="M8 11h40a4 4 0 0 1 4 4v10H8z"/><path d="M12 15h13v6H12z" fill="var(--machine-tire)"/><path d="M31 15h15M31 18h15M31 21h15M52 24h9M5 26h52" fill="none"/><Wheels xs={[20,43]}/></>;}
  else if(/hydra|crane/.test(t)){kind="hydra";art=<><TruckBase/><path d="M29 20v-7h9v7zM34 13 53 2l4 3-17 12z"/><path d="M54 6v12l-3 3-2-2M30 25v7h-7M43 25v7h7" fill="none"/></>;}
  else if(/transit mixer|concrete mixer/.test(t)){kind="mixer";art=<><TruckBase/><path d="M28 14l11-7 14 4 5 7-6 5-15-1z" fill="var(--machine-white)"/><path d="M35 11l13 11M43 9l11 11M53 23l7 6h-6" fill="none" stroke="var(--machine-mixer-stripe)" strokeWidth="2.2"/></>;}
  else if(/trailer/.test(t)){kind="trailer";art=<><Cab/><path d="M5 23h22v3H5z" fill="var(--machine-tire)"/><path d="M28 11h33v12H28z" fill="var(--machine-trailer-bed)"/><path d="M32 23v7M35 30h-6" fill="none"/><Wheels xs={[13,24,46,55]}/></>;}
  else if(/backhoe/.test(t)){kind="backhoe";art=<><path d="M14 22v-8h9V6h12l6 16z"/><path d="M26 9h8l4 9H26z" fill="var(--machine-glass)"/><path d="M42 17l9 4 4 1M14 16 7 8l-3 2v13" fill="none" strokeWidth="3"/><path d="M49 23h13l-3 8h-7zM3 23h9l-3 6H3z" fill="var(--machine-metal)"/><Wheels xs={[20,39]}/></>;}
  else if(/bulldozer|dozer/.test(t)){kind="dozer";art=<><Track/><path d="M9 23V14h13V6h13v17z"/><path d="M25 9h7v9h-7z" fill="var(--machine-glass)"/><path d="M37 18l13 5M42 23l12 2" fill="none" strokeWidth="3"/><path d="M55 12l5 3v16h-5z" fill="var(--machine-metal)"/></>;}
  else if(/generator|^dg$/.test(t)){kind="generator";art=<><rect x="7" y="8" width="50" height="22" rx="3"/><path d="M11 12h16v12H11z" fill="var(--machine-white)"/><path d="M34 13h18M34 17h18M34 21h18M34 25h18M13 30v3M50 30v3M19 13l-4 6h5l-2 5" fill="none"/></>;}
  else if(/diesel bowser|fuel tanker/.test(t)){kind="bowser";art=<><TruckBase/><rect x="28" y="9" width="31" height="13" rx="6" fill="var(--machine-bowser-tank)"/><path d="M38 9V6h7v3M50 13v6M56 22v-7h4v7" fill="none"/></>;}
  else if(/water tanker|water tank/.test(t)){kind="tanker";art=<><TruckBase/><rect x="28" y="8" width="31" height="14" rx="6"/><path d="M41 11c-1 3-4 4-4 6a4 4 0 0 0 8 0c0-2-3-3-4-6z" fill="var(--machine-white)"/><path d="M55 23v4h6M59 30l-1 2M62 30l1 2" fill="none"/></>;}
  else if(/four wheeler|car|camper/.test(t)){kind="car";art=<><path d="M5 23l3-8 10-2 7-8h20l10 10 5 4v7H5z"/><path d="M25 8h9v10H18zM37 8h7l9 10H37z" fill="var(--machine-glass)"/><Wheels xs={[14,49]}/></>;}
  else if(/tractor/.test(t)){kind="tractor";art=<><path d="M23 17V6h13l5 12h13v10H30z"/><path d="M26 10h8l4 10H26z" fill="var(--machine-glass)"/><path d="M45 18v-6h3" fill="none"/><circle cx="20" cy="25" r="9" fill="var(--machine-tire)"/><circle cx="20" cy="25" r="3" fill="var(--machine-metal)"/><Wheels xs={[50]} y={28}/></>;}
  else art=<><TruckBase/><path d="M30 10h27v12H30z"/></>;
  return <svg className="fleet-machine-icon" data-machine={kind} viewBox="0 0 66 36" aria-hidden="true" fill="var(--machine-body)" stroke="var(--machine-outline)" strokeWidth="1.45" strokeLinejoin="round" strokeLinecap="round">{art}</svg>;
}
