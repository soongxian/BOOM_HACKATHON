import { useId, type ReactNode, type ComponentType } from "react";
import type { OriginalBom, PartRow } from "../../configureSupport";
type ModelProps = { paint: (key: string) => string; spec: (key: string) => string };
import { productParts } from "../utils/productInteraction";

const finishes: [RegExp, string][] = [
  [/tan-wall/i, "#aa8055"], [/ceramic/i, "#d8dad4"],
  [/cork/i, "#ba8e5d"],
  [/gold|titanium-nitride/i, "#c8993a"], [/black steel|carbon/i, "#37404b"],
  [/titanium/i, "#9588ab"], [/double-wall/i, "#566774"], [/aluminium/i, "#9cafbb"],
  [/stainless|nickel|metal zip/i, "#a8b9bf"], [/steel roller/i, "#607681"],
  [/painted steel/i, "#ab593e"], [/steel|zinc/i, "#485b60"],
  [/birch/i, "#dec393"], [/rubberwood|solid wood/i, "#b68855"], [/fibreboard/i, "#a47b59"],
  [/leather upholstery/i, "#966e53"], [/gel/i, "#51667d"], [/saddle/i, "#714c3e"],
  [/recycled/i, "#789d85"], [/ripstop/i, "#5d8292"], [/woven/i, "#658993"],
  [/latex/i, "#d2af77"], [/polyurethane/i, "#768599"], [/rubber/i, "#434c54"],
  [/polycarbonate/i, "#7897b8"], [/polypropylene/i, "#759c9a"], [/ABS/i, "#546d84"],
  [/high-efficiency/i, "#b4763e"], [/copper/i, "#996342"], [/nylon/i, "#53606f"],
  [/polyester/i, "#74809c"], [/disc/i, "#899fa6"],
];

// Keep unlisted supplier specifications distinguishable in the illustrative preview.
function finishColor(material: string) {
  const known = finishes.find(([pattern]) => pattern.test(material));
  if (known) return known[1];
  let hash = 0;
  for (const character of material) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 28% 54%)`;
}
const repeat = (n: number, draw: (index: number) => ReactNode) => Array.from({length:n}, (_, i) => draw(i));
function Bicycle({paint, spec}: ModelProps) {
  const cassette = spec("BIKE-GEARS");
  const count = parseInt(cassette, 10) || 7;
  const disc = /disc/i.test(spec("BIKE-BRAKES"));
  return <>
    {[76, 248].map(x => <g key={x}>
      <circle cx={x} cy="157" r="49" fill="none" stroke={spec("BIKE-TYRE") ? paint("BIKE-TYRE") : "#303b41"} strokeWidth="7"/>
      <circle cx={x} cy="157" r="44" fill="none" stroke={paint(spec("BIKE-RIM") ? "BIKE-RIM" : "BIKE-WHEELS")} strokeWidth="4"/>
      {repeat(18,i=><path key={i} d={`M${x} 157l4 -42`} transform={`rotate(${20*i} ${x} 157)`} stroke={paint("BIKE-SPOKE")} strokeWidth=".9"/>)}
      <circle cx={x} cy="157" r="7" fill={paint("BIKE-BEARING")}/>
      <circle cx={x} cy="157" r="3" fill={paint("BIKE-AXLE")}/>
    </g>)}
    <path d="M76 157l48-65 24 68-72-3 48-65 81-8-57 76" stroke={paint("BIKE-FRAME")} strokeWidth="8" fill="none"/>
    <path d="M124 92l-8-23" stroke="#46535b" strokeWidth="5"/>
    <path d="M204 83q12 18 20 39t24 35" stroke={paint("BIKE-FORK")} strokeWidth="7" fill="none"/>
    <path d="m202 83-6-16 13-8q7-4 12-10l9-6m-21 16-13-7-13-1" stroke={paint("BIKE-BAR")} strokeWidth="5" fill="none"/>
    <g stroke={paint("BIKE-GRIPS")} strokeWidth="8">
      <path d="m229 44 15-3"/><path d="m186 52-13-2"/>
    </g>
    <path d="m228 48 8 7m-42 1-6 6" stroke="#485457" strokeWidth="2.5"/>
    <path d="M234 55q30 22 4 44-15 11-11 18M188 62q-9 16 5 22" stroke="#536269" strokeWidth="1.2" fill="none"/>
    <path d="m148 160-21-26" stroke={paint("BIKE-CRANK")} strokeWidth="6"/>
    <rect x="113" y="131" width="24" height="6" rx="2" fill={paint("BIKE-PEDALS")} stroke="#455055"/>

    <path d="M97 65q9-4 20 0l17 1q3 4-6 6l-22 1q-8-1-9-8z" fill={paint("BIKE-SEAT")}/>
    {disc ? <circle cx="248" cy="157" r="15" fill="none" stroke={paint("BIKE-BRAKES")} strokeWidth="5" strokeDasharray="4 2"/> :
      <path d="m218 121 6-9 8 4" stroke={paint("BIKE-BRAKES")} fill="none" strokeWidth="5"/>}
    <circle cx="148" cy="160" r="16" fill={paint("BIKE-CRANK")} stroke="#39474e" strokeWidth="3" strokeDasharray="3 1"/>
    <circle cx="148" cy="160" r="9" fill="#e2e6e1"/>
    {cassette && repeat(count,i=><circle key={i} cx={76+i*.42} cy={157-i*.18} r={count+7-i*.94} fill={paint("BIKE-GEARS")} stroke="#39484f" strokeWidth=".8" strokeDasharray="2 1"/>)}
    {spec("BIKE-CHAIN") && <g fill="none"><path d="M75 144l74 0a16 16 0 0 1 0 32l-75-7a13 13 0 0 1 1-25z" stroke="#3f494a" strokeWidth="4"/><path d="M75 144l74 0a16 16 0 0 1 0 32l-75-7a13 13 0 0 1 1-25z" stroke={paint("BIKE-CHAIN")} strokeWidth="3" strokeDasharray="3 1.6"/></g>}
    <path d="m148 160 24 30" stroke={paint("BIKE-CRANK")} strokeWidth="7"/>
    <circle cx="148" cy="160" r="3" fill="#344046"/>
    <g transform="translate(172 190) rotate(-7)">
      <rect x="-13" y="-4" width="27" height="8" rx="2" fill={paint("BIKE-PEDALS")} stroke="#414b4f"/>
      <path d="M-7-1h4m4 0h4" stroke="#303a3d" strokeWidth="2"/>
      <rect x="6" y="-2" width="5" height="3" rx="1" fill="#e4a53b"/>
    </g>
  </>;
}
function Chair({paint:p}: ModelProps) {
  return <>
    <g fill="none" stroke={p("CHAIR-FRAME")} strokeWidth="8"><path d="M161 139v42m0 0-49 17m49-17 46 15m-46-15 6 27m-6-27 25-11"/><path d="m179 137 11-48"/></g>
    {[[110,201],[167,210],[208,199],[187,172]].map(([x,y])=><rect key={x} x={x-2} y={y-12} width="4" height="10" fill={p("CHAIR-STEM")}/>)}
    {[[110,201],[167,210],[208,199],[187,172]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="7" ry="8" fill={p("CHAIR-WHEELS")}/>)}
    <path d="M109 57q-4-15 12-19l55-9q18-3 21 15l8 52q2 15-14 18l-54 10q-13 2-17-12z" fill={p("CHAIR-SEAT")}/>
    <path d="m118 51 59-11q10-2 12 9l7 47" fill="none" stroke="#fff" strokeOpacity=".52" strokeDasharray="2 2"/>
    <path d="m111 126 62-14q8-1 15 2l27 15q7 5 2 12l-5 5-61 15q-10 2-19-3l-27-15q-12-9 6-17z" fill={p("CHAIR-CUSHION")}/>
    <path d="m108 133 28 16q7 4 15 2l60-14" stroke="white" strokeOpacity=".4" fill="none"/>
    <path d="m112 126-2-18m-9 2 22-4m76 24 1-20m-10 2 23-5" fill="none" stroke={p("CHAIR-FRAME")} strokeWidth="6"/>
  </>;
}
function Suitcase({paint:p}: ModelProps) {
  return <>
    <path d="M142 63V24q0-4 5-4h30q5 0 5 4v39" fill="none" stroke={p("CASE-HANDLE")} strokeWidth="7"/>
    {[126,192].map(x=><rect key={x} x={x} y="192" width="13" height="20" rx="6" fill={p("CASE-WHEELS")}/>)}
    {[132,198].map(x=><circle key={x} cx={x} cy="203" r="2.8" fill={p("CASE-AXLE")}/>)}
    <rect x="105" y="55" width="108" height="143" rx="19" fill={p("CASE-SHELL")}/>
    {[122,136,150,164,178].map(x=><path key={x} d={`M${x} 73v106`} stroke="white" opacity=".32" strokeWidth="3"/>)}
    <path d="M193 57q9 4 9 15v108q0 13-9 17" stroke={p("CASE-LINING")} strokeWidth="5" fill="none"/>
    <path d="m202 99 3 12" stroke="#ddd" strokeWidth="3"/>
  </>;
}
function Table({paint:p}: ModelProps) {
  return <>
    {[[187,70,151],[76,100,184],[245,103,185],[140,138,213]].map(([x,top,bottom]) => (
      <g key={x} transform={`translate(${x} ${top})`}>
        <rect x="-5" width="10" height={bottom-top} rx="1.5" fill={p("TABLE-LEGS")} stroke="#34444a" strokeWidth="1"/>
        <path d={`M2 2v${bottom-top-4}`} stroke="white" strokeOpacity=".4"/>
      </g>
    ))}
    <path d="m60 91 133-39 70 43-128 47-75-44z" fill={p("TABLE-TOP")}/>
    <path d="m60 91 75 43 128-45v9l-128 48-75-47z" fill="#5a4635" opacity=".65"/>
    {[0,1,2,3,4].map(i=><path key={i} d={`M${80+i*10} ${91+i*6}q48-10 119-37`} stroke="#715733" opacity=".3" fill="none"/>)}
    {[146,244].map((x,i)=><g key={x} transform={`translate(${x} ${i?103:139})`}><path d="M-7 0h14L0 10z" fill={p("TABLE-FIXINGS")}/><circle cy="3" r="1.8" fill="#fff"/></g>)}
  </>;
}
function Fan({paint:p}: ModelProps) {
  return <>
    <path d="M151 130h17l4 57 27 10q4 6-5 8h-65q-10-2-5-8l24-10z" fill={p("FAN-HOUSING")}/>
    <circle cx="159" cy="91" r="64" fill="#e4e9e4"/>
    {repeat(4,i=><path key={i} transform={`rotate(${90*i} 159 91)`} d="M157 88q-51-35-16-49 31-12 25 38z" fill={p("FAN-BLADES")}/>)}
    <g fill="none" stroke={p("FAN-GRILLE")}>{[28,42,54,63].map(r=><circle key={r} cx="159" cy="91" r={r} strokeWidth={r===63?4:1.5}/>)}{repeat(12,i=><path key={i} d="M159 91l8-61" transform={`rotate(${30*i} 159 91)`} />)}</g>
    <circle cx="159" cy="91" r="14" fill={p("FAN-MOTOR")}/>
    <circle cx="159" cy="91" r="5" fill={p("FAN-CAP")}/>
  </>;
}
function Backpack({paint:p}: ModelProps) {
  return <>
    <path d="M140 56q-4-41 23-39 19 2 18 33m13 15q35-32 35 26l-3 66q-1 15-18 22" stroke={p("BAG-STRAPS")} strokeWidth="10" fill="none"/>
    <path d="M222 84q5 13 3 42" stroke={p("BAG-PAD")} strokeWidth="5" fill="none"/>
    <path d="M99 100q1-55 61-58 55-3 56 52l-3 92q0 16-19 18l-76 1q-18 0-19-17z" fill={p("BAG-FABRIC")}/>
    <path d="M108 97q2-45 53-47 26-1 37 15" stroke={p("BAG-LINING")} strokeWidth="7" fill="none"/>
    <rect x="112" y="123" width="85" height="65" rx="13" fill={p("BAG-FABRIC")} stroke="#30453f" strokeOpacity=".55"/>
    <path d="m115 138 78-3m-8 1-1 13" stroke={p("BAG-ZIP")} strokeWidth="4"/>
  </>;
}
const models: Record<string, ComponentType<ModelProps>> = { BICYCLE:Bicycle, CHAIR:Chair, LUGGAGE:Suitcase, TABLE:Table, FAN:Fan, BACKPACK:Backpack };
const pins: Record<string, [number, number]> = {
  "BIKE-RIM":[276,190], "BIKE-TYRE":[58,203], "BIKE-SPOKE":[53,132], "BIKE-AXLE":[248,157],
  "BIKE-BAR":[198,66], "BIKE-GRIPS":[242,43], "BIKE-FORK":[244,144], "BIKE-CRANK":[145,157], "BIKE-PEDALS":[175,190],
  "BIKE-FRAME":[160,91], "BIKE-WHEELS":[277,187], "BIKE-BRAKES":[226,121], "BIKE-SEAT":[107,65], "BIKE-GEARS":[76,157], "BIKE-CHAIN":[115,173],
  "CHAIR-SEAT":[153,74], "CHAIR-FRAME":[161,179], "CHAIR-CUSHION":[162,137], "CHAIR-WHEELS":[209,199],
  "CASE-SHELL":[146,111], "CASE-WHEELS":[198,205], "CASE-HANDLE":[163,20], "CASE-LINING":[201,148],
  "TABLE-TOP":[157,87], "TABLE-LEGS":[140,185], "TABLE-FIXINGS":[146,141],
  "FAN-MOTOR":[159,91], "FAN-BLADES":[143,56], "FAN-GRILLE":[217,76], "FAN-HOUSING":[161,173],
  "BAG-FABRIC":[152,99], "BAG-STRAPS":[227,90], "BAG-ZIP":[183,137], "BAG-LINING":[138,54],
};
export function ProductScene({product, parts = [], selected = -1, onSelect, compact = false, disabled = false}: { product: OriginalBom; parts?: PartRow[]; selected?: number; onSelect?: (index: number) => void; compact?: boolean; disabled?: boolean }) {
  const id = useId();
  const Model = models[product?.part_id];
  const rows = compact ? productParts(product) : parts;
  const specs = new Map(rows.map(({node})=>[node.part_id,node.material_spec ?? ""]));
  const spec = (key: string) => specs.get(key) ?? "";
  const paint = (key: string) => specs.has(key) ? `url(#${id}-${key})` : "#8c9999";
  const active = parts[selected]?.node;
  return <><div className={`touch-product-scene vector-product ${compact ? "compact" : ""}`}>
    <svg viewBox="0 0 320 232" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <defs>{Array.from(specs, ([key, material]) => {
        const base = finishColor(material);
        return <linearGradient key={key} id={`${id}-${key}`} x2=".8" y2="1">
          <stop stopColor={base}/><stop offset=".36" stopColor={base}/><stop offset="1" stopColor={`color-mix(in srgb, ${base} 67%, #172725)`}/>
        </linearGradient>;
      })}</defs>
      <ellipse cx="160" cy="214" rx="103" ry="5" fill="#536158" opacity=".09"/>
      {Model ? <Model paint={paint} spec={spec}/> : <path d="m110 95 51-22 52 22v54l-52 23-51-23z" fill="#aeb9b4"/>}
    </svg>
    {!compact && parts.map(({node,path},i)=>{
      const point = pins[node.part_id];
      return point && <button key={path.join(".")} type="button" disabled={disabled}
        className={`product-hotspot ${selected===i?"selected":""}`}
        style={{left:`${point[0]/320*100}%`,top:`${point[1]/232*100}%`}}
        aria-label={`Edit ${node.part_name}`} aria-pressed={selected===i} onClick={()=>onSelect?.(i)}>
        <span>{i+1}</span><small>{node.part_name}</small>
      </button>;
    })}
  </div>
    {!compact && active && <p className="part-finish-caption"><i aria-hidden="true" style={{background:finishColor(active.material_spec ?? "")}}/><span><strong>{active.part_name}</strong> · {active.material_spec}</span></p>}
  </>;
}
