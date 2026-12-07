// Selected design D. Private integration prototype; not wired to product.
// 22px SVG inside existing 44px button. No fixed palette or image assets.
const NS = "http://www.w3.org/2000/svg";
export function createCardEntryIcon(doc = document) {
  const svg = doc.createElementNS(NS, "svg");
  for (const [key, value] of Object.entries({
    viewBox: "0 0 24 24", width: "22", height: "22",
    "aria-hidden": "true", focusable: "false",
    fill: "none", stroke: "currentColor", "stroke-width": "1.55",
    "stroke-linecap": "round", "stroke-linejoin": "round"
  })) svg.setAttribute(key, value);
  const rear = doc.createElementNS(NS, "rect");
  for (const [k,v] of Object.entries({x:2.8,y:4.5,width:11.8,height:16,rx:1.8,transform:"rotate(-15 8.7 12.5)"})) rear.setAttribute(k,String(v));
  rear.setAttribute("fill","var(--card, white)");
  const front = doc.createElementNS(NS, "rect");
  for (const [k,v] of Object.entries({x:9,y:4.5,width:11.8,height:16,rx:1.8,transform:"rotate(12 14.9 12.5)"})) front.setAttribute(k,String(v));
  front.setAttribute("fill","var(--card, white)");
  const mark = doc.createElementNS(NS, "path");
  mark.setAttribute("d", "M14.8 9.5 L17.5 12.6 L14.8 15.7 L12.1 12.6 Z");
  mark.setAttribute("fill", "currentColor");
  mark.setAttribute("stroke", "none");
  // CSS in the host currently applies fill:none/stroke:currentColor to svg.
  // Child overrides preserve the diamond's solid fill.
  svg.append(rear, front, mark);
  return svg;
}
export function cardEntryLabel(unread = 0) {
  return Number.isSafeInteger(unread) && unread > 0
    ? "カード図鑑、未確認のカード" + unread + "枚"
    : "カード図鑑";
}
// Integration: replace only icon("cards") at kdEntry. Keep badge, event handler,
// 44px target, keyboard focus. Use existing theme --accent-strong/currentColor.
// Do not rename storage keys, feature flag, or card IDs.
// Hide user-facing 「言霊の系譜」 branding for now; keep internal name.
// Use 「カード図鑑」 for dialog heading and accessible names.
