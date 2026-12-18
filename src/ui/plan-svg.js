/**
 * One floor of a house plan as a picture: rooms, corridor, stairs, doors. Used by the card of a house (rooms can be dragged and
 * resized) and by «Локации» of the drawer (a tap picks a room). Colours come from style.css.
 */
import { doorsOf, holderOf, isOpen, sharedWall, shortRoom, wallLines } from '../core/house-plan.js';
import { ITEM_LIMITS, OPENINGS, SIDES, addCorner, boundsOf, cornersOf, fitPart, labelSpot, moveCorner, moveParts, outline, nearestWall, openingSpot, stretchOpening } from '../core/furniture.js';

const NS = 'http://www.w3.org/2000/svg';
const PX = 20; // pixels of the picture for a metre
const PAD = 1;

export const PLAN_SVG_STYLE = `
.ku-plan { display: block; width: 100%; height: auto; margin: 0 auto; color: var(--SmartThemeBodyColor); user-select: none; }
.ku-plan.editable { touch-action: none; }
.ku-plan-room { cursor: pointer; outline: none; }
.ku-plan.editable .ku-plan-room { cursor: move; }
.ku-plan-room rect { fill: color-mix(in srgb, var(--SmartThemeQuoteColor) 14%, transparent); stroke: none; }
/* a room inside a room hides what lies on the floor of the big one */
.ku-plan-room.inner rect { fill: color-mix(in srgb, var(--SmartThemeBlurTintColor) 68%, var(--SmartThemeEmColor)); }
.ku-plan-room.corridor rect { fill: color-mix(in srgb, currentColor 6%, transparent); }
.ku-plan-wall { stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; pointer-events: none; }
.ku-plan-room.balcony rect { fill: color-mix(in srgb, currentColor 4%, transparent); }
.ku-plan-wall.rail { stroke-width: 1.5; stroke-dasharray: 2 5; }
.ku-plan .ku-plan-end { fill: currentColor; stroke: var(--SmartThemeQuoteColor); stroke-width: 2; }
.ku-plan .ku-plan-end.flat { cursor: ew-resize; }
.ku-plan .ku-plan-end.upright { cursor: ns-resize; }
.ku-plan-room.stairs rect { fill: color-mix(in srgb, currentColor 10%, transparent); }
.ku-plan-room.on rect, .ku-plan-room:focus-visible rect { stroke: var(--SmartThemeQuoteColor); stroke-width: 4; }
.ku-plan-room.here rect { fill: color-mix(in srgb, var(--SmartThemeQuoteColor) 55%, transparent); }
.ku-plan-room.going rect { stroke: var(--SmartThemeQuoteColor); stroke-dasharray: 7 4; stroke-width: 4; }
.ku-plan-room text { fill: currentColor; font-size: calc(11px * var(--ku-k, 1)); pointer-events: none; }
.ku-plan-step { stroke: currentColor; stroke-width: 0.8; opacity: .45; pointer-events: none; }
.ku-plan-door { stroke: var(--SmartThemeQuoteColor); stroke-width: 6; stroke-linecap: round; pointer-events: none; }
.ku-plan-wallhit { stroke: transparent; stroke-width: 12; stroke-linecap: round; pointer-events: stroke; cursor: pointer; outline: none; }
.ku-plan-wallhit.open { stroke: currentColor; stroke-width: 2; stroke-dasharray: 3 7; opacity: .5; }
.ku-plan-wallhit:hover, .ku-plan-wallhit:focus-visible { stroke: var(--SmartThemeQuoteColor); stroke-width: 9; stroke-dasharray: none; opacity: .75; }
.ku-plan .ku-plan-handle { fill: var(--SmartThemeQuoteColor); cursor: nwse-resize; }
.ku-plan .ku-plan-move { fill: var(--SmartThemeBlurTintColor); stroke: var(--SmartThemeQuoteColor); stroke-width: 3; cursor: move; }
.ku-plan-room.stairs.under rect { fill: color-mix(in srgb, currentColor 5%, transparent); stroke: currentColor; stroke-width: 1.5; stroke-dasharray: 5 4; }
.ku-plan-below { pointer-events: none; }
.ku-plan-ghost { fill: color-mix(in srgb, currentColor 5%, transparent); stroke: currentColor; stroke-width: 1.5; stroke-dasharray: 6 5; opacity: .38; }
.ku-plan-ghost.corridor { fill: color-mix(in srgb, currentColor 3%, transparent); stroke-dasharray: 2 5; }
.ku-plan-ghost-name { fill: currentColor; font-size: calc(10px * var(--ku-k, 1)); opacity: .4; }
.ku-plan-room.stairs.under.on rect { stroke: var(--SmartThemeQuoteColor); stroke-width: 4; }
.ku-plan-up { fill: none; stroke: var(--SmartThemeQuoteColor); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
.ku-plan-item { cursor: pointer; outline: none; opacity: .9; }
.ku-plan.editable .ku-plan-item { cursor: grab; }
.ku-plan-edge * { fill: none; stroke: currentColor; stroke-width: 3; stroke-linejoin: round; }
.ku-plan-body * { fill: color-mix(in srgb, var(--SmartThemeQuoteColor) 45%, var(--SmartThemeEmColor)); stroke: none; }
.ku-plan-item.rug .ku-plan-body * { fill: color-mix(in srgb, var(--SmartThemeQuoteColor) 18%, var(--SmartThemeEmColor)); }
.ku-plan-item.rug .ku-plan-edge * { stroke-dasharray: 2 3; stroke-width: 5; }
.ku-plan-item.rug { opacity: .65; }
.ku-plan-item.rug.on { opacity: .85; }
.ku-plan-item.hidden { opacity: .6; }
.ku-plan-item.hidden .ku-plan-edge * { stroke-dasharray: 4 3; }
.ku-plan-item.on .ku-plan-edge *, .ku-plan-item:focus-visible .ku-plan-edge * { stroke: var(--SmartThemeQuoteColor); stroke-width: 6; }
.ku-plan-part { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-dasharray: 3 2; pointer-events: none; }
.ku-plan-item text, .ku-plan text.ku-plan-name { fill: var(--SmartThemeBodyColor); stroke: var(--SmartThemeBlurTintColor); stroke-width: 3; paint-order: stroke; pointer-events: none; }
.ku-plan-item text { font-size: calc(9px * var(--ku-k, 1)); }
.ku-plan text.ku-plan-name { font-size: calc(11px * var(--ku-k, 1)); }
.ku-plan-window { stroke: currentColor; stroke-width: 9; stroke-linecap: butt; pointer-events: none; }
.ku-plan-glass { stroke: var(--SmartThemeBlurTintColor); stroke-width: 4; pointer-events: none; }
.ku-plan-opening { cursor: pointer; outline: none; }
.ku-plan.editable .ku-plan-opening { cursor: grab; }
.ku-plan-opening .ku-plan-grip { stroke: transparent; stroke-width: 12; pointer-events: stroke; }
.ku-plan-opening.on .ku-plan-grip, .ku-plan-opening:focus-visible .ku-plan-grip { stroke: currentColor; stroke-width: 11; opacity: .45; }
.ku-plan-put { stroke: var(--SmartThemeQuoteColor); stroke-width: 10; opacity: .3; pointer-events: stroke; cursor: copy; }
.ku-plan-put:hover { opacity: .8; }
.ku-plan.placing .ku-plan-item { pointer-events: none; }
/* close to one room: lines and letters keep their size on the screen */
.ku-plan.zoomed line, .ku-plan.zoomed rect, .ku-plan.zoomed ellipse, .ku-plan.zoomed polygon, .ku-plan.zoomed path, .ku-plan.zoomed text { vector-effect: non-scaling-stroke; }
.ku-plan.zoomed .ku-plan-item text, .ku-plan.zoomed text.ku-plan-name { stroke-width: 3; }
.ku-plan.editable.zoomed .ku-plan-room.focus { cursor: default; }
.ku-plan .ku-plan-vertex { fill: var(--SmartThemeQuoteColor); stroke: currentColor; stroke-width: 1.5; cursor: grab; outline: none; }
.ku-plan .ku-plan-vertex.on { fill: currentColor; stroke: var(--SmartThemeQuoteColor); stroke-width: 3; }
.ku-plan .ku-plan-middle { fill: var(--SmartThemeBlurTintColor); stroke: var(--SmartThemeQuoteColor); stroke-width: 1.5; cursor: copy; }
.ku-plan-draw { fill: transparent; pointer-events: all; cursor: crosshair; }
.ku-plan .ku-plan-sketch { fill: color-mix(in srgb, var(--SmartThemeQuoteColor) 30%, transparent); stroke: var(--SmartThemeQuoteColor); stroke-width: 2; pointer-events: none; }
.ku-plan .ku-plan-grid { stroke: currentColor; stroke-width: 1; opacity: .16; pointer-events: none; }
`;

function svg(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** The name in up to three lines that fit the width of the room. */
function lines(name, width, k = 1) {
  const fit = Math.max(5, Math.floor(width * PX / (6.5 * k)));
  const out = [];
  for (const word of String(name).split(/\s+/)) {
    const last = out.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= fit) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.slice(0, 3).map(line => (line.length > fit ? `${line.slice(0, fit - 1)}…` : line));
}

/** The steps of stairs and the arrow that shows where they go up (turn 0: to the right, then quarter turns). */
function stairMarks(box, turn = 0) {
  const flat = turn % 2 === 0;
  const out = [];
  for (let step = 1; step < (flat ? box.w : box.h) * 2; step += 1) {
    const at = ((flat ? box.x : box.y) + step / 2) * PX;
    out.push(svg('line', { class: 'ku-plan-step', ...(flat ? { x1: at, x2: at, y1: box.y * PX, y2: (box.y + box.h) * PX } : { y1: at, y2: at, x1: box.x * PX, x2: (box.x + box.w) * PX }) }));
  }
  const cx = (box.x + box.w / 2) * PX;
  const cy = (box.y + box.h / 2) * PX;
  const reach = ((flat ? box.w : box.h) * PX) / 2 - 3;
  // along the lower edge (the right one when upright), so the name stays readable
  const shift = Math.max(0, ((flat ? box.h : box.w) * PX) / 2 - 8);
  const sign = turn < 2 ? 1 : -1;
  const point = (along, aside) => (flat ? `${cx + along * sign},${cy + shift + aside}` : `${cx + shift + aside},${cy + along * sign}`);
  out.push(svg('path', { class: 'ku-plan-up', d: `M${point(-reach, 0)} L${point(reach, 0)} M${point(reach - 7, -5)} L${point(reach, 0)} L${point(reach - 7, 5)}` }));
  return out;
}

/** The picture of one shape; x, y — the corner of its room in metres. */
function shapeNode(part, x, y) {
  const [left, top, w, h] = [(x + part.x) * PX, (y + part.y) * PX, part.w * PX, part.h * PX];
  if (part.shape === 'circle') return svg('ellipse', { cx: left + w / 2, cy: top + h / 2, rx: w / 2, ry: h / 2 });
  if (part.shape === 'tri') {
    const corners = [[left, top], [left + w, top], [left + w, top + h], [left, top + h]];
    // the right angle: lower left, upper left, upper right, lower right
    const skip = [1, 2, 3, 0][part.turn ?? 0];
    return svg('polygon', { points: corners.filter((_, index) => index !== skip).map(point => point.join(',')).join(' ') });
  }
  if (part.shape === 'poly') return svg('polygon', { points: outline(part).map(([px, py]) => `${(x + px) * PX},${(y + py) * PX}`).join(' ') });
  return svg('rect', { x: left, y: top, width: w, height: h });
}

/**
 * options: { house, selected (room id), marks: { [roomId]: 'here' | 'going' }, onPick(roomId),
 *            onChange(roomId, { x, y, w, h }) — given: rooms are dragged by their body and resized by the corner,
 *            canvas: { w, h } — the ground in metres the editor draws on (it does not shrink, so a moved room does not rescale it),
 *            onWall(roomId, otherId) — given: a press on the wall between two rooms takes it down or puts it back,
 *            pickedItem (id), pickedPart (number), separate — shapes of the picked piece are moved one by one,
 *            onItem(roomId, itemId, part) — a press on a piece, onParts(roomId, itemId, parts, part) — given: pieces are dragged and stretched,
 *            pickedOpening (id), onOpening(roomId, id) — a press on a window or door, onOpeningMove(roomId, id, { side, at }),
 *            onPlace(roomId, side, at) — given: the walls wait for a new window or door,
 *            focus (room id) — the picture shows this room close, with a grid of half metres; the room is not dragged away,
 *            corners — the corners of the picked shape are dragged (a dot between two adds one), pickedCorner (number),
 *            onCorner(roomId, itemId, part, corner) — a press on a corner, onShape(roomId, itemId, part, shape, corner),
 *            draw: { roomId, points } — a shape is being drawn point by point, onDraw(x, y) metres of the room, onDrawEnd() }
 */
export function planSvg(floor, options = {}) {
  const { house = '', selected = '', marks = {}, onPick, onChange, onWall, canvas, pickedItem = '', pickedPart = 0, separate = false, onItem, onParts, pickedOpening = '', onOpening, onOpeningMove, onPlace, focus = '', corners = false, pickedCorner = -1, onCorner, onShape, draw = null, onDrawEnd, onDraw, below = null } = options;
  const right = Math.max(10, canvas?.w ?? 0, ...floor.rooms.map(room => room.x + room.w));
  const bottom = Math.max(6, canvas?.h ?? 0, ...floor.rooms.map(room => room.y + room.h));
  const editable = Boolean(onChange);
  const root = svg('svg', { class: `ku-plan${editable ? ' editable' : ''}${onPlace || draw ? ' placing' : ''}`, viewBox: `${-PAD * PX} ${-PAD * PX} ${(right + PAD * 2) * PX} ${(bottom + PAD * 2) * PX}`, role: 'group', 'aria-label': 'План этажа' });
  if (!canvas) {
    root.style.minWidth = `${Math.round((right + PAD * 2) * 12)}px`;
    root.style.maxWidth = `${Math.round((right + PAD * 2) * 30)}px`; // a small house is not blown up over the whole window
  }
  // close to a room: the picture keeps its shape, so nothing under it jumps
  const near = floor.rooms.find(room => room.id === focus) ?? null;
  let k = 1; // how much smaller a line of text is in the units of the picture
  if (near) {
    const ratio = (right + PAD * 2) / (bottom + PAD * 2);
    let [w, h] = [near.w + 1.2, near.h + 1.2];
    if (w / h < ratio) w = h * ratio; else h = w / ratio;
    k = Math.min(1, w / (right + PAD * 2));
    root.setAttribute('viewBox', `${(near.x + near.w / 2 - w / 2) * PX} ${(near.y + near.h / 2 - h / 2) * PX} ${w * PX} ${h * PX}`);
    root.classList.add('zoomed');
    root.style.setProperty('--ku-k', String(Math.round(k * 1000) / 1000));
  }
  const style = svg('style');
  style.textContent = PLAN_SVG_STYLE;
  root.append(style);

  /** A drag in metres of the plan: move(dx, dy) while it goes, done(whether anything moved) at the end. */
  const drag = (event, move, done) => {
    event.preventDefault();
    const scale = root.getScreenCTM?.()?.a || (root.getBoundingClientRect?.().width || 0) / ((right + PAD * 2) * PX) || 1;
    const start = { x: event.clientX, y: event.clientY };
    let dragged = false;
    const moving = moved => {
      const dx = (moved.clientX - start.x) / scale;
      const dy = (moved.clientY - start.y) / scale;
      if (!dragged && Math.hypot(dx, dy) < 3) return;
      dragged = true;
      move(dx / PX, dy / PX);
    };
    // the window of the page the picture stands in now: in a window carried out to another screen the events go to that one
    const view = root.ownerDocument?.defaultView ?? window;
    const up = () => {
      view.removeEventListener('pointermove', moving);
      view.removeEventListener('pointerup', up);
      view.removeEventListener('pointercancel', up);
      done(dragged);
    };
    view.addEventListener('pointermove', moving);
    view.addEventListener('pointerup', up);
    view.addEventListener('pointercancel', up);
  };
  /** The place of the pointer in metres of the plan, or null. */
  const pointAt = event => {
    const matrix = root.getScreenCTM?.();
    return matrix?.a ? { x: (event.clientX - matrix.e) / matrix.a / PX, y: (event.clientY - matrix.f) / matrix.d / PX } : null;
  };
  const keys = (node, run) => node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(); } });
  const handleAt = (handle, box) => { handle.setAttribute('cx', (box.x + box.w) * PX - 6 * k); handle.setAttribute('cy', (box.y + box.h) * PX - 6 * k); };

  /** Where the name of a room stands: its middle, or beside the rooms inside it. */
  const nameSpot = (room, box) => {
    const inner = floor.rooms.filter(other => holderOf(floor, other)?.id === room.id)
      .map(other => ({ ...other, x: other.x + box.x - room.x, y: other.y + box.y - room.y }));
    const free = ([u, v]) => !inner.some(other => Math.abs(box.x + u * box.w - other.x - other.w / 2) < other.w / 2 + 1.8 && Math.abs(box.y + v * box.h - other.y - other.h / 2) < other.h / 2 + 0.3);
    const [u, v] = [[0.5, 0.5], [0.5, 0.82], [0.5, 0.18], [0.25, 0.5], [0.75, 0.5], [0.25, 0.82], [0.75, 0.82]].find(free) ?? [0.5, 0.5];
    return { x: box.x + u * box.w, y: box.y + v * box.h };
  };
  const place = (group, rect, text, box, room) => {
    rect.setAttribute('x', box.x * PX);
    rect.setAttribute('y', box.y * PX);
    rect.setAttribute('width', box.w * PX);
    rect.setAttribute('height', box.h * PX);
    const rows = lines(group.dataset.label, box.w, k);
    const middle = nameSpot(room, box);
    text.replaceChildren(...rows.map((row, index) => {
      const span = svg('tspan', { x: middle.x * PX, y: middle.y * PX + (index - (rows.length - 1) / 2) * 13 * k });
      span.textContent = row;
      return span;
    }));
  };
  const follow = new Map(); // what moves along with a room while it is dragged: { [roomId]: [show(box)] }
  const along = (id, show) => follow.set(id, [...(follow.get(id) ?? []), show]);
  const names = []; // names of furnished rooms lie over the furniture
  let handle = null;
  let mover = null; // the dot the picked room is dragged by, however much stands over it
  const groups = new Map();
  const furnished = new Map();
  let redraw = () => {};
  // the corridor under the rooms, stairs one walks under over them
  const depth = room => { const holder = holderOf(floor, room); return holder ? 1 + depth(holder) : 0; };
  const layer = room => (room.under ? 100 : room.kind === 'corridor' ? 0 : 1 + depth(room));
  // the picked room over the others of its layer
  const ordered = [...floor.rooms].sort((a, b) => layer(a) - layer(b) || Number(a.id === selected) - Number(b.id === selected));
  // the floor under this one, faint: to build the upper one over the lower
  if (below?.rooms?.length) {
    const ghost = svg('g', { class: 'ku-plan-below', 'aria-hidden': 'true' });
    for (const room of below.rooms) {
      ghost.append(svg('rect', { class: `ku-plan-ghost ${room.kind}`, x: room.x * PX, y: room.y * PX, width: room.w * PX, height: room.h * PX }));
      if (room.kind === 'room' || room.kind === 'stairs') {
        const label = svg('text', { class: 'ku-plan-ghost-name', x: (room.x + room.w / 2) * PX, y: (room.y + room.h / 2) * PX, 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
        label.textContent = room.kind === 'stairs' ? 'лестница' : shortRoom(room.name, house);
        ghost.append(label);
      }
    }
    root.append(ghost);
  }
  for (const room of ordered) {
    const mark = marks[room.id] ?? '';
    const group = svg('g', { class: `ku-plan-room ${room.kind}${room.under ? ' under' : ''}${room.id === selected ? ' on' : ''}${room === near ? ' focus' : ''}${holderOf(floor, room) ? ' inner' : ''}${mark ? ` ${mark}` : ''}`, tabindex: '0', role: 'button', 'aria-label': room.name });
    group.dataset.roomId = room.id;
    group.dataset.label = `${mark === 'here' ? '● ' : mark === 'going' ? '➜ ' : ''}${shortRoom(room.name, house)}`;
    const title = svg('title');
    title.textContent = room.name;
    const rect = svg('rect', { rx: 3 });
    const text = svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
    group.append(title, rect);
    const stairs = room.kind === 'stairs' ? svg('g') : null;
    if (stairs) group.append(stairs);
    // while a furnished room is being edited its name is out of the way (it stands in the field under the plan)
    if (!room.items?.length) group.append(text);
    else if (!(editable && room.id === selected)) { text.setAttribute('class', 'ku-plan-name'); names.push(text); }
    const show = box => { place(group, rect, text, box, room); stairs?.replaceChildren(...stairMarks(box, room.turn)); };
    show(room);
    along(room.id, show);
    const start = (event, resizing) => {
      let box = { x: room.x, y: room.y, w: room.w, h: room.h };
      const snap = value => Math.round(value * 2) / 2;
      drag(event, (x, y) => {
        const [dx, dy] = [snap(x), snap(y)];
        box = resizing ? { x: room.x, y: room.y, w: Math.max(1, room.w + dx), h: Math.max(1, room.h + dy) } : { x: Math.max(0, room.x + dx), y: Math.max(0, room.y + dy), w: room.w, h: room.h };
        redraw({ id: room.id, ...box });
      }, () => {
        if (box.x !== room.x || box.y !== room.y || box.w !== room.w || box.h !== room.h) onChange(room.id, box);
        else onPick?.(room.id);
      });
    };
    keys(group, () => onPick?.(room.id));
    if (!editable) group.addEventListener('click', () => onPick?.(room.id));
    else group.addEventListener('pointerdown', event => (room === near ? onPick?.(room.id) : start(event, false)));
    // the corner a room is stretched by lies over everything
    if (editable && room.id === selected && !onPlace && !draw && !pickedItem && !pickedOpening) {
      handle = svg('circle', { class: 'ku-plan-handle', r: 7 * k });
      handleAt(handle, room);
      along(room.id, box => handleAt(handle, box));
      handle.addEventListener('pointerdown', event => start(event, true));
      if (room !== near) {
        mover = svg('circle', { class: 'ku-plan-move', r: 7 * k });
        const title = svg('title');
        title.textContent = 'Передвинуть комнату';
        mover.append(title);
        const put = box => { mover.setAttribute('cx', box.x * PX + 8 * k); mover.setAttribute('cy', box.y * PX + 8 * k); };
        put(room);
        along(room.id, put);
        mover.addEventListener('pointerdown', event => start(event, false));
      }
    }
    groups.set(room.id, group);
    root.append(group);
  }
  const walls = svg('g', { class: 'ku-plan-walls' });
  const innerWalls = new Map(); // the walls of a room inside a room lie over what stands in the big one
  for (const room of ordered) if (holderOf(floor, room)) innerWalls.set(room.id, svg('g', { class: 'ku-plan-walls' }));
  const drawWalls = (moved = null) => {
    const now = moved ? { ...floor, rooms: floor.rooms.map(room => (room.id === moved.id ? { ...room, ...moved } : room)) } : floor;
    // railings first: a wall of the house lies over them
    const railed = [...now.rooms].sort((a, b) => Number(b.kind === 'balcony') - Number(a.kind === 'balcony'));
    const linesOf = room => wallLines(now, room).map(([x1, y1, x2, y2]) => svg('line', { class: `ku-plan-wall${room.kind === 'balcony' ? ' rail' : ''}`, x1: x1 * PX, y1: y1 * PX, x2: x2 * PX, y2: y2 * PX }));
    walls.replaceChildren(...railed.filter(room => !innerWalls.has(room.id)).flatMap(linesOf));
    for (const [id, group] of innerWalls) { const room = now.rooms.find(item => item.id === id); if (room) group.replaceChildren(...linesOf(room)); }
  };
  drawWalls();
  if (near) {
    for (let x = 0.5; x < near.w; x += 0.5) root.append(svg('line', { class: 'ku-plan-grid', x1: (near.x + x) * PX, x2: (near.x + x) * PX, y1: near.y * PX, y2: (near.y + near.h) * PX }));
    for (let y = 0.5; y < near.h; y += 0.5) root.append(svg('line', { class: 'ku-plan-grid', y1: (near.y + y) * PX, y2: (near.y + y) * PX, x1: near.x * PX, x2: (near.x + near.w) * PX }));
  }
  root.append(walls);
  if (onWall && !onPlace) {
    floor.rooms.forEach((a, index) => floor.rooms.slice(index + 1).forEach(b => {
      const wall = sharedWall(a, b);
      if (!wall || a.under || b.under) return;
      const [from, to] = wall.upright ? [Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)] : [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
      // the ends are left to the neighbouring walls and to the rooms themselves
      const [start, end] = [from + 0.4, to - 0.4];
      const gone = isOpen(floor, a.id, b.id);
      const label = `${gone ? 'Вернуть стену' : 'Убрать стену'}: «${shortRoom(a.name, house)}» и «${shortRoom(b.name, house)}»`;
      const line = svg('line', { class: `ku-plan-wallhit${gone ? ' open' : ''}`, tabindex: '0', role: 'button', 'aria-label': label, x1: (wall.upright ? wall.x : start) * PX, x2: (wall.upright ? wall.x : end) * PX, y1: (wall.upright ? start : wall.y) * PX, y2: (wall.upright ? end : wall.y) * PX });
      const title = svg('title');
      title.textContent = label;
      line.append(title);
      line.addEventListener('click', () => onWall(a.id, b.id));
      keys(line, () => onWall(a.id, b.id));
      root.append(line);
    }));
  }

  // the furniture
  const dots = []; // the corners of the shape being changed
  let partHandle = null;
  for (const room of floor.rooms) {
    // rugs lie under everything else
    for (const item of [...(room.items ?? [])].sort((a, b) => Number(Boolean(b.rug)) - Number(Boolean(a.rug)))) {
      const on = item.id === pickedItem;
      const label = `${item.name}${item.note ? `: ${item.note}` : ''}${item.hidden ? ' (спрятано)' : ''}`;
      const group = svg('g', { class: `ku-plan-item${item.rug ? ' rug' : ''}${item.hidden ? ' hidden' : ''}${on ? ' on' : ''}`, tabindex: '0', role: 'button', 'aria-label': label });
      group.dataset.itemId = item.id;
      const title = svg('title');
      title.textContent = label;
      const edge = svg('g', { class: 'ku-plan-edge' });
      const body = svg('g', { class: 'ku-plan-body' });
      const text = svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      group.append(title, edge, body, text);
      // the shape that is stretched: the only one, or the picked one when they are moved apart
      const stretched = on && onParts && !onPlace && !corners && !draw ? (item.parts.length === 1 ? 0 : separate ? Math.min(pickedPart, item.parts.length - 1) : -1) : -1;
      const mark = stretched >= 0 && item.parts.length > 1 ? svg('g') : null;
      if (mark) group.append(mark);
      let parts = item.parts;
      let at = room;
      const show = box => {
        at = box;
        // the shapes join into one outline: first all edges, then all insides over them
        edge.replaceChildren(...parts.map(part => shapeNode(part, box.x, box.y)));
        body.replaceChildren(...parts.map((part, index) => { const node = shapeNode(part, box.x, box.y); node.dataset.part = index; return node; }));
        const largest = parts.reduce((best, part) => (part.w * part.h > best.w * best.h ? part : best), parts[0]);
        const whole = boundsOf(parts);
        const fit = Math.floor(whole.w * PX / (5 * k));
        const spot = labelSpot(largest);
        text.setAttribute('x', (box.x + spot.x) * PX);
        text.setAttribute('y', (box.y + spot.y) * PX);
        text.textContent = fit < 4 ? '' : item.name.length > fit ? `${item.name.slice(0, fit - 1)}…` : item.name;
        if (mark) { const node = shapeNode(parts[stretched], box.x, box.y); node.setAttribute('class', 'ku-plan-part'); mark.replaceChildren(node); }
        if (stretched >= 0 && partHandle) handleAt(partHandle, { ...parts[stretched], x: box.x + parts[stretched].x, y: box.y + parts[stretched].y });
      };
      along(room.id, show);
      const pick = index => (onItem ? onItem(room.id, item.id, index) : onPick?.(room.id));
      const save = index => dragged => {
        if (dragged) onParts(room.id, item.id, parts, index);
        else pick(index);
      };
      keys(group, () => pick(0));
      if (!onParts) group.addEventListener('click', () => pick(0));
      else group.addEventListener('pointerdown', event => {
        const index = Number(event.target?.dataset?.part ?? 0);
        drag(event, (dx, dy) => {
          parts = separate && on ? item.parts.map((part, i) => (i === index ? moveParts([part], dx, dy, room)[0] : part)) : moveParts(item.parts, dx, dy, room);
          show(at);
        }, save(index));
      });
      if (stretched >= 0) {
        partHandle = svg('circle', { class: 'ku-plan-handle', r: 6 * k });
        handleAt(partHandle, { ...item.parts[stretched], x: room.x + item.parts[stretched].x, y: room.y + item.parts[stretched].y });
        partHandle.addEventListener('pointerdown', event => {
          const was = item.parts[stretched];
          drag(event, (dx, dy) => {
            const wide = { ...was, w: Math.min(room.w - was.x, Math.max(ITEM_LIMITS.step, was.w + dx)), h: Math.min(room.h - was.y, Math.max(ITEM_LIMITS.step, was.h + dy)) };
            parts = item.parts.map((part, i) => (i === stretched ? fitPart(wide, room) : part));
            show(at);
          }, save(stretched));
        });
      }
      show(room);
      furnished.set(room.id, [...(furnished.get(room.id) ?? []), group]);
      root.append(group);
      const shaped = on && corners && onShape && !onPlace && !draw ? Math.min(pickedPart, item.parts.length - 1) : -1;
      if (shaped >= 0 && cornersOf(item.parts[shaped])) {
        const base = item.parts[shaped];
        const points = cornersOf(base);
        const dot = (x, y, className, radius, label, begin) => {
          const node = svg('circle', { class: className, r: radius * k, cx: (room.x + x) * PX, cy: (room.y + y) * PX, tabindex: '0', role: 'button', 'aria-label': label });
          node.addEventListener('pointerdown', event => begin(event, node));
          dots.push(node);
          return node;
        };
        /** Drags a corner of `shape`; a press without moving picks it. */
        const pull = (event, node, shape, index, fresh) => {
          const [fromX, fromY] = cornersOf(shape)[index];
          let next = shape;
          drag(event, (dx, dy) => {
            next = moveCorner(shape, index, fromX + dx, fromY + dy, room);
            parts = item.parts.map((part, i) => (i === shaped ? next : part));
            node.setAttribute('cx', (room.x + fromX + dx) * PX);
            node.setAttribute('cy', (room.y + fromY + dy) * PX);
            show(at);
          }, dragged => {
            if (dragged || fresh) onShape(room.id, item.id, shaped, next, index);
            else onCorner?.(room.id, item.id, shaped, index);
          });
        };
        points.forEach(([x, y], index) => {
          const [nx, ny] = points[(index + 1) % points.length];
          const middle = [(x + nx) / 2, (y + ny) / 2];
          if (points.length < ITEM_LIMITS.points) dot(...middle, 'ku-plan-middle', 4, 'Добавить угол', (event, node) => {
            const shape = addCorner(base, index, ...middle, room);
            // on a very short side there is no room for one more corner
            if (shape !== base && cornersOf(shape).length > points.length) pull(event, node, shape, index + 1, true);
          });
        });
        points.forEach(([x, y], index) => {
          const node = dot(x, y, `ku-plan-vertex${index === pickedCorner ? ' on' : ''}`, 6, `Угол ${index + 1}`, (event, circle) => pull(event, circle, base, index, false));
          keys(node, () => onCorner?.(room.id, item.id, shaped, index));
        });
      }
    }
  }
  // a room inside a room lies over the furniture of the big one, with its own walls and furniture over it
  for (const room of ordered) {
    if (innerWalls.has(room.id)) root.append(groups.get(room.id), innerWalls.get(room.id), ...(furnished.get(room.id) ?? []));
  }
  root.append(...names);

  // windows and doors, on the walls
  const ends = []; // the two dots the picked one is stretched by
  for (const room of floor.rooms) {
    const own = (room.openings ?? []).map(item => ({ ...openingSpot(room, item), id: item.id, kind: item.kind, note: item.note }));
    const doors = doorsOf(floor).filter(door => door.roomId === room.id && door.auto).map(door => ({ ...door, kind: 'door' }));
    for (const opening of [...doors, ...own]) {
      const label = `${OPENINGS[opening.kind][1]}${opening.note ? `: ${opening.note}` : ''} («${shortRoom(room.name, house)}»)`;
      const group = svg('g', { class: `ku-plan-opening ${opening.kind}${opening.id === pickedOpening ? ' on' : ''}`, ...(onOpening && !onPlace ? { tabindex: '0', role: 'button', 'aria-label': label } : {}) });
      group.dataset.openingId = opening.id;
      const title = svg('title');
      title.textContent = label;
      const grip = svg('line', { class: 'ku-plan-grip' });
      const main = svg('line', { class: opening.kind === 'door' ? 'ku-plan-door' : 'ku-plan-window' });
      const glass = opening.kind === 'window' ? svg('line', { class: 'ku-plan-glass' }) : null;
      group.append(title, grip, main, ...(glass ? [glass] : []));
      const draw = spot => {
        const half = spot.w / 2;
        const line = { x1: (spot.x - (spot.upright ? 0 : half)) * PX, x2: (spot.x + (spot.upright ? 0 : half)) * PX, y1: (spot.y - (spot.upright ? half : 0)) * PX, y2: (spot.y + (spot.upright ? half : 0)) * PX };
        for (const node of [grip, main, glass].filter(Boolean)) for (const [key, value] of Object.entries(line)) node.setAttribute(key, value);
      };
      draw(opening);
      // a door that came by itself is found again by the walls; one put by hand keeps its share of the wall
      const stored = (room.openings ?? []).find(item => item.id === opening.id);
      if (stored) along(room.id, box => draw(openingSpot(box, stored)));
      else along(room.id, box => draw({ ...opening, x: opening.x + box.x - room.x, y: opening.y + box.y - room.y }));
      if (onOpening && !onPlace) {
        const pick = () => onOpening(room.id, opening.id);
        keys(group, pick);
        if (!onOpeningMove) group.addEventListener('click', pick);
        else group.addEventListener('pointerdown', event => {
          let spot = null;
          drag(event, (dx, dy) => {
            spot = nearestWall(room, opening.x + dx, opening.y + dy);
            draw(openingSpot(room, { ...spot, w: opening.w }));
          }, dragged => (dragged && spot ? onOpeningMove(room.id, opening.id, spot) : pick()));
        });
      }
      root.append(group);
      if (opening.id === pickedOpening && onOpeningMove && !onPlace) {
        const own = stored ?? { ...nearestWall(room, opening.x, opening.y), w: opening.w };
        for (const end of [-1, 1]) {
          const dot = svg('circle', { class: `ku-plan-end ${opening.upright ? 'upright' : 'flat'}`, r: 5 * k });
          const put = spot => { dot.setAttribute('cx', (spot.x + (spot.upright ? 0 : end * spot.w / 2)) * PX); dot.setAttribute('cy', (spot.y + (spot.upright ? end * spot.w / 2 : 0)) * PX); };
          put(opening);
          dot.addEventListener('pointerdown', event => {
            let next = null;
            drag(event, (dx, dy) => {
              next = stretchOpening(room, own, end, opening.upright ? dy : dx);
              const spot = openingSpot(room, { ...own, ...next });
              draw(spot);
              put(spot);
            }, dragged => { if (dragged && next) onOpeningMove(room.id, opening.id, next); });
          });
          ends.push(dot);
        }
      }
    }
  }
  if (onPlace) {
    // the picked room last, so a wall it shares gives the new opening to it
    for (const room of [...floor.rooms].sort((a, b) => Number(a.id === selected) - Number(b.id === selected))) {
      if (room.under) continue;
      for (const side of SIDES) {
        const flat = side === 'top' || side === 'bottom';
        const wallX = side === 'right' ? room.x + room.w : room.x;
        const wallY = side === 'bottom' ? room.y + room.h : room.y;
        const label = `Поставить сюда: «${shortRoom(room.name, house)}», ${{ top: 'верхняя', bottom: 'нижняя', left: 'левая', right: 'правая' }[side]} стена`;
        const line = svg('line', { class: 'ku-plan-put', tabindex: '0', role: 'button', 'aria-label': label, x1: (flat ? room.x + 0.3 : wallX) * PX, x2: (flat ? room.x + room.w - 0.3 : wallX) * PX, y1: (flat ? wallY : room.y + 0.3) * PX, y2: (flat ? wallY : room.y + room.h - 0.3) * PX });
        const title = svg('title');
        title.textContent = label;
        line.append(title);
        line.addEventListener('click', event => {
          const point = pointAt(event);
          const at = point ? (flat ? (point.x - room.x) / room.w : (point.y - room.y) / room.h) : 0.5;
          onPlace(room.id, side, at);
        });
        keys(line, () => onPlace(room.id, side, 0.5));
        root.append(line);
      }
    }
  }
  root.append(...ends);
  root.append(...dots);
  const sheet = draw && floor.rooms.find(room => room.id === draw.roomId);
  if (sheet) {
    const area = svg('rect', { class: 'ku-plan-draw', x: sheet.x * PX, y: sheet.y * PX, width: sheet.w * PX, height: sheet.h * PX });
    area.addEventListener('click', event => { const point = pointAt(event); if (point) onDraw?.(point.x - sheet.x, point.y - sheet.y); });
    root.append(area);
    const spots = draw.points.map(([x, y]) => [(sheet.x + x) * PX, (sheet.y + y) * PX]);
    if (spots.length > 1) root.append(svg(spots.length > 2 ? 'polygon' : 'polyline', { class: 'ku-plan-sketch', points: spots.map(spot => spot.join(',')).join(' ') }));
    spots.forEach(([x, y], index) => {
      const close = index === 0 && spots.length > 2;
      const node = svg('circle', { class: `ku-plan-vertex${close ? ' on' : ''}`, cx: x, cy: y, r: (close ? 7 : 4) * k, ...(close ? { tabindex: '0', role: 'button', 'aria-label': 'Замкнуть фигуру' } : {}) });
      if (close) { node.addEventListener('click', () => onDrawEnd?.()); keys(node, () => onDrawEnd?.()); }
      root.append(node);
    });
  }
  if (partHandle) root.append(partHandle);
  if (handle) root.append(handle);
  if (mover) root.append(mover);
  redraw = moved => {
    drawWalls(moved);
    for (const show of follow.get(moved.id) ?? []) show(moved);
  };
  return root;
}
