import type { ReactNode } from "react";

function Wheels({xs=[13,47],y=27}:{xs?:number[];y?:number}){return <>{xs.map(x=><g key={x}><circle cx={x} cy={y} r="5" fill="currentColor" fillOpacity=".2"/><circle cx={x} cy={y} r="1.6" fill="currentColor"/></g>)}</>;}
const Track=()=> <g><rect x="7" y="23" width="34" height="9" rx="4.5"/>{[13,21,29,36].map(x=><circle key={x} cx={x} cy="27.5" r="2.1"/>)}</g>;
const Cab=()=> <path d="M9 22V10h12l6 7v5M13 12h7l4 6H13z"/>;
const TruckBase=()=> <><path d="M5 22h52v4H5z"/><Cab/><Wheels xs={[13,44,53]}/></>;
export function MachineIcon({category}:{category:string}){
  const t=category.trim().toLowerCase().replace(/[-_]/g," ");
  let art:ReactNode;
  if(/rock breaker/.test(t))art=<><Track/><path d="M12 22v-9h13l5 9M16 14v-5h8l4 5M28 18l14-14 5 2 4 12M44 18h10v8H44zM49 26v8"/></>;
  else if(/excavator/.test(t))art=<><Track/><path d="M10 23V14h17l5 9M17 14V6h11l6 8h-8v9M31 15 43 4l4 2 7 16-4 2-8-13-8 9M50 22l12 1-3 7h-8l-2-5z"/></>;
  else if(/tipper|dump truck/.test(t))art=<><TruckBase/><path d="M28 9h32l-3 13H31zM30 13h27M38 14v6M47 14v6"/></>;
  else if(/wheel loader/.test(t))art=<><Wheels xs={[14,34]}/><path d="M7 23V15h9v-7h12l6 15zM20 11h7l4 8H20zM34 17l13-9 3 3-12 14M43 23l17-4-4 11H45z"/></>;
  else if(/crusher/.test(t))art=<><Track/><path d="M8 22V11h25l7 11M32 10l12-6h13v4h-9L34 20M13 6h17l-4 5H17zM42 20h16v4H42M57 24v7"/></>;
  else if(/crawler/.test(t))art=<><Track/><path d="M12 23V13h25v10M24 13V5h10l4 8M27 7h6l3 5h-9zM40 19h10v5H40z"/></>;
  else if(/compressor/.test(t))art=<><path d="M8 11h40a4 4 0 0 1 4 4v10H8zM12 15h13v6H12zM31 15h15M31 18h15M31 21h15M52 24h9M5 26h52"/><Wheels xs={[20,43]}/></>;
  else if(/hydra|crane/.test(t))art=<><TruckBase/><path d="M29 20v-7h9v7M34 13 53 2l4 3-17 12M54 6v12l-3 3-2-2M30 25v7h-7M43 25v7h7"/></>;
  else if(/transit mixer|concrete mixer/.test(t))art=<><TruckBase/><path d="M28 14l11-7 14 4 5 7-6 5-15-1zM35 11l13 11M43 9l11 11M53 23l7 6h-6"/></>;
  else if(/trailer/.test(t))art=<><Cab/><path d="M5 23h22v3H5zM28 11h33v12H28zM32 23v7M35 30h-6"/><Wheels xs={[13,24,46,55]}/></>;
  else if(/backhoe/.test(t))art=<><Wheels xs={[20,39]}/><path d="M14 22v-8h9V6h12l6 16zM26 9h8l4 9H26zM42 17l9 4 4 1M49 23h13l-3 8h-7zM14 16 7 8l-3 2v13M3 23h9l-3 6H3z"/></>;
  else if(/bulldozer|dozer/.test(t))art=<><Track/><path d="M9 23V14h13V6h13v17M25 9h7v9h-7zM37 18l13 5M42 23l12 2M55 12l5 3v16h-5z"/></>;
  else if(/generator|^dg$/.test(t))art=<><rect x="7" y="8" width="50" height="22" rx="3"/><path d="M11 12h16v12H11zM34 13h18M34 17h18M34 21h18M34 25h18M13 30v3M50 30v3"/><path d="M19 13l-4 6h5l-2 5" strokeWidth="2"/></>;
  else if(/diesel bowser|fuel tanker/.test(t))art=<><TruckBase/><rect x="28" y="9" width="31" height="13" rx="6"/><path d="M38 9V6h7v3M50 13v6M56 22v-7h4v7"/></>;
  else if(/water tanker|water tank/.test(t))art=<><TruckBase/><rect x="28" y="8" width="31" height="14" rx="6"/><path d="M41 11c-1 3-4 4-4 6a4 4 0 0 0 8 0c0-2-3-3-4-6zM55 23v4h6M59 30l-1 2M62 30l1 2"/></>;
  else if(/four wheeler|car|camper/.test(t))art=<><path d="M5 23l3-8 10-2 7-8h20l10 10 5 4v7H5zM25 8h9v10H18zM37 8h7l9 10H37z"/><Wheels xs={[14,49]}/></>;
  else if(/tractor/.test(t))art=<><circle cx="20" cy="25" r="9"/><circle cx="20" cy="25" r="3"/><path d="M23 17V6h13l5 12h13v10H30M26 10h8l4 10H26zM45 18v-6h3"/><Wheels xs={[50]} y={28}/></>;
  else art=<><TruckBase/><path d="M30 10h27v12H30z"/></>;
  return <svg className="fleet-machine-icon" viewBox="0 0 66 36" aria-hidden="true" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">{art}</svg>;
}
