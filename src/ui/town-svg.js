/**
 * A drawn map as a picture: land, water, fields, woods, roads and houses. «Карта» of the encyclopedia lays its pins over it
 * (townPicture); «Локации» of the drawer shows it with numbered places (townSvg). The map keeps its own paper colours in every
 * theme; the style sits inside the picture, because the window of the encyclopedia is a shadow root.
 */
import { TOWN, townLayout } from '../core/town-plan.js';
import { compassRose } from './map-compass.js';

const NS = 'http://www.w3.org/2000/svg';

export const TOWN_SVG_STYLE = `
.ku-town { display: block; width: 100%; height: auto; margin: 0 auto; border-radius: 10px; user-select: none; }
.ku-town-land { fill: #ded7c3; }
.ku-town-field { fill: #d3c995; stroke: #a89d6c; stroke-width: 1; }
.ku-town-furrow { stroke: #b3a770; stroke-width: 1.4; fill: none; }
.ku-town-park { fill: #b9c79a; stroke: #8da072; stroke-width: 1.2; }
.ku-town-tree { fill: #8aa271; stroke: #5f7850; stroke-width: 1; }
.ku-town-water { fill: #93b4bd; stroke: #53808c; stroke-width: 2.5; stroke-linejoin: round; }
.ku-town-surf { fill: none; stroke: #b9d0d4; stroke-width: 2; }
.ku-town-pier { stroke: #6e5c49; stroke-width: 5; fill: none; }
.ku-town-roadedge { stroke: #8f8571; fill: none; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-road { stroke: #f3eede; fill: none; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-square { fill: #efe8d5; stroke: #8f8571; stroke-width: 1.5; }
.ku-town-houses { fill: #a4907b; stroke: #4a4037; stroke-width: 1.1; stroke-linejoin: round; }
.ku-town-compass-ring { fill: #efe8d5; fill-opacity: .82; stroke: #8f8571; stroke-width: 1.2; }
.ku-town-compass-spike { fill: #5c5348; }
.ku-town-compass-north { fill: #a1442f; }
.ku-town-compass-label { fill: #4a4037; font-family: serif; font-weight: 600; paint-order: stroke; stroke: #ded7c3; stroke-width: 2.5px; }
.ku-town-tall { fill: #6f6a72; stroke: #35313a; stroke-width: 1.4; stroke-linejoin: round; }
.ku-town-shadow { fill: #4a4037; opacity: .28; }
.ku-town-bank { fill: none; stroke: #53808c; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-river { fill: none; stroke: #93b4bd; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-wall { fill: none; stroke: #5c5348; stroke-width: 6; stroke-linejoin: round; }
.ku-town-gatetower { fill: #7d7264; stroke: #3f382f; stroke-width: 1.5; }
.ku-town-island { fill: #b9c79a; stroke: #8f8571; stroke-width: 1.5; }
.ke-drawn .ke-mpin-dot { fill: #3f5f78; stroke: #fff8e8; }
.ke-drawn .ke-mpin-text { fill: #231e19; stroke: #f6f0df; stroke-width: 4px; }
.ke-drawn .ke-street { stroke: #fffaf0; }
.ke-drawn .ke-street.foot { stroke: #7a6a55; }
.ke-drawn .ke-streetedge { stroke: #7d705c; }
.ke-drawn .ke-streetname { fill: #3a3128; stroke: #f6f0df; }
.ke-drawn .ke-routeline { stroke: #b4442f; }
.ku-town-street { fill: none; stroke: #fffaf0; stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-street.foot { stroke: #7a6a55; stroke-width: 3; stroke-dasharray: 2 7; }
.ku-town-streetname { fill: #3a3128; font: italic 22px serif; stroke: #f6f0df; stroke-width: 6; paint-order: stroke; }
.ku-town-route { fill: none; stroke: #b4442f; stroke-width: 8; stroke-dasharray: 14 9; stroke-linecap: round; stroke-linejoin: round; }
.ku-town-spot { cursor: pointer; outline: none; }
.ku-town-spot circle { fill: #3f5f78; stroke: #fff8e8; stroke-width: 2.5; }
.ku-town-spot .num { fill: #fff8e8; font: 700 22px sans-serif; pointer-events: none; }
.ku-town-spot .name { fill: #231e19; font: 600 28px sans-serif; stroke: #f6f0df; stroke-width: 8; stroke-linejoin: round; paint-order: stroke; pointer-events: none; }
.ku-town-spot.on circle, .ku-town-spot:focus-visible circle { stroke: #e0a321; stroke-width: 5; }
.ku-town-spot.here circle { fill: #b4442f; }
.ku-town-spot.going circle { fill: #b4442f; stroke-dasharray: 6 4; stroke-width: 4; }
`;

function svg(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

const at = p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
const closed = polygon => `M${polygon.map(at).join('L')}Z`;
const open = line => `M${line.map(at).join('L')}`;

/** The name of a street along it, at its middle, never upside down. */
export function streetName(street, className, size = 0) {
  const i = Math.max(1, Math.floor(street.points.length / 2));
  const a = street.points[i - 1];
  const b = street.points[i];
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180; else if (angle < -90) angle += 180;
  const text = svg('text', { class: className, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${angle.toFixed(1)})`, ...(size ? { 'font-size': size } : {}) });
  text.textContent = street.name;
  return text;
}

/** town: { seed, size, sea, lake } → a sheet 1000 × 700 points big, cut at its edges. */
export function townPicture(town) {
  const layout = townLayout(town);
  const root = svg('svg', { class: 'ku-town-picture', x: 0, y: 0, width: TOWN.w, height: TOWN.h, viewBox: `0 0 ${TOWN.w} ${TOWN.h}`, overflow: 'hidden' });
  const style = svg('style');
  style.textContent = TOWN_SVG_STYLE;
  root.append(style, svg('rect', { class: 'ku-town-land', x: 0, y: 0, width: TOWN.w, height: TOWN.h }));
  const path = (className, d, attrs = {}) => { if (d) root.append(svg('path', { class: className, d, ...attrs })); };

  path('ku-town-field', layout.fields.map(field => closed(field.polygon)).join(''));
  path('ku-town-furrow', layout.fields.flatMap(field => field.rows.map(open)).join(''));
  path('ku-town-park', layout.parks.map(closed).join(''));
  for (const water of [layout.sea, layout.lake].filter(Boolean)) path('ku-town-water', closed(water.polygon));
  if (layout.sea) {
    const shift = { east: [14, 0], west: [-14, 0], north: [0, -14], south: [0, 14] }[town.sea];
    for (const step of [1, 2]) path('ku-town-surf', open(layout.sea.coast.map(p => ({ x: p.x + shift[0] * step, y: p.y + shift[1] * step }))), { opacity: 0.8 / step });
  }
  if (layout.river) {
    path('ku-town-bank', open(layout.river.line), { 'stroke-width': layout.river.width + 5 });
    path('ku-town-river', open(layout.river.line), { 'stroke-width': layout.river.width });
  }
  path('ku-town-pier', layout.piers.map(open).join(''));
  if (layout.wall) path('ku-town-wall', layout.walls.map(open).join(''));
  // roads over the water and through the wall (bridges and gates): the edges first, then the paving, so that crossings run together
  const circle = c => `M${(c.x - c.r).toFixed(1)} ${c.y.toFixed(1)}a${c.r.toFixed(1)} ${c.r.toFixed(1)} 0 1 0 ${(c.r * 2).toFixed(1)} 0a${c.r.toFixed(1)} ${c.r.toFixed(1)} 0 1 0 ${(-c.r * 2).toFixed(1)} 0Z`;
  const streets = [...layout.roads.map(road => ({ d: open(road.line), w: layout.width })), ...layout.rings.map(line => ({ d: open(line), w: layout.width * 0.8 })),
    ...layout.lanes.map(line => ({ d: open(line), w: layout.width * 0.6 })), ...layout.circles.map(c => ({ d: circle(c), w: layout.width * 0.85 }))];
  for (const street of streets) path('ku-town-roadedge', street.d, { 'stroke-width': street.w + 3 });
  for (const street of streets) path('ku-town-road', street.d, { 'stroke-width': street.w });
  path('ku-town-island', layout.circles.map(c => circle({ ...c, r: Math.max(4, c.r - layout.width * 0.75) })).join(''));
  if (layout.square.length) path('ku-town-square', closed(layout.square));
  path('ku-town-houses', layout.buildings.map(closed).join(''));
  path('ku-town-shadow', layout.towers.map(house => closed(house.map(p => ({ x: p.x + 4, y: p.y + 5 })))).join(''));
  path('ku-town-tall', layout.towers.map(closed).join(''));
  path('ku-town-tree', layout.trees.map(t => circle({ x: t.x, y: t.y, r: t.r })).join(''));
  if (layout.wall) path('ku-town-gatetower', layout.wall.filter(p => layout.walls.some(part => part.includes(p)) && !layout.roads.some(road => road.line.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 30))).map(p => circle({ ...p, r: 7 })).join(''));
  root.append(compassRose('ku-town-compass', { x: 14, y: 14 }));
  return root;
}

/**
 * The map with its numbered places; names only by the picked and the marked ones.
 * plan: { seed, size, sea, lake, spots, streets? }, options: { selected (spot id), marks: { [spotId]: 'here' | 'going' }, route: [point], party: point (the heroes on their way), onPick(spotId) }
 */
export function townSvg(plan, { selected = '', marks = {}, route = null, party = null, onPick } = {}) {
  const root = svg('svg', { class: 'ku-town', viewBox: `0 0 ${TOWN.w} ${TOWN.h}`, role: 'group', 'aria-label': 'Карта' });
  root.append(townPicture(plan));
  for (const street of plan.streets ?? []) root.append(svg('path', { class: `ku-town-street ${street.kind}`, d: open(street.points) }));
  for (const street of plan.streets ?? []) root.append(streetName(street, 'ku-town-streetname'));
  if (route?.length > 1) root.append(svg('path', { class: 'ku-town-route', d: open(route) }));
  plan.spots.forEach((spot, index) => {
    const mark = marks[spot.id] ?? '';
    const group = svg('g', { class: `ku-town-spot${spot.id === selected ? ' on' : ''}${mark ? ` ${mark}` : ''}`, tabindex: '0', role: 'button', 'aria-label': spot.name, transform: `translate(${spot.x} ${spot.y})` });
    const title = svg('title');
    title.textContent = spot.name;
    const number = svg('text', { class: 'num', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    number.textContent = String(index + 1);
    group.append(title, svg('circle', { r: 19 }), number);
    if (spot.id === selected || mark) {
      const short = spot.name.split('(')[0].trim() || spot.name;
      // a name by the edge turns towards the middle
      const name = svg('text', { class: 'name', y: 47, 'text-anchor': spot.x < 180 ? 'start' : spot.x > TOWN.w - 180 ? 'end' : 'middle' });
      name.textContent = short.length > 26 ? `${short.slice(0, 25)}…` : short;
      group.append(name);
    }
    group.addEventListener('click', () => onPick?.(spot.id));
    group.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPick?.(spot.id); } });
    root.append(group);
  });
  if (party) {
    const mark = svg('text', { class: 'ku-town-party', x: party.x, y: party.y, 'font-size': 42, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    mark.textContent = '🧭';
    root.append(mark);
  }
  return root;
}
