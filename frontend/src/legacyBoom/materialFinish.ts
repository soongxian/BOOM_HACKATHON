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
export function finishColor(material: string) {
  const known = finishes.find(([pattern]) => pattern.test(material));
  if (known) return known[1];
  let hash = 0;
  for (const character of material) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 28% 54%)`;
}

export function materialLabel(partId: string, spec: string) {
  return partId === "BIKE-FRAME" && spec.startsWith("Non-structural cardboard")
    ? "Cardboard Bicycle Frame"
    : spec;
}
