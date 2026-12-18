/**
 * The names over a built town map (streets along their lines, districts across): their size stays the same on the screen, and a name
 * is written only where it fits and lies on no other. Laid anew at every change of the view.
 */
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, String(value)); return n; };
let run = 0;

/** u: units of the picture in a pixel of the screen; view: { x, y, w, h } */
export function mapLabels(labels, u, view) {
  const root = node('g', { class: 'ke-citynames', 'pointer-events': 'none' });
  const taken = [];
  const free = box => !taken.some(t => box[0] < t[2] && t[0] < box[2] && box[1] < t[3] && t[1] < box[3]);
  const seen = ([x, y]) => x > view.x - view.w * 0.2 && x < view.x + view.w * 1.2 && y > view.y - view.h * 0.2 && y < view.y + view.h * 1.2;
  const look = (size, halo) => ({ 'font-size': size.toFixed(2), fill: '#4c3b25', stroke: '#fff8e6', 'stroke-width': (halo * u).toFixed(2), 'paint-order': 'stroke', 'text-anchor': 'middle' });
  run += 1;
  for (const item of labels.filter(label => label.k === 'district')) {
    const [x, y] = item.p[0];
    const size = 17 * u;
    const half = (item.t.length * size * 0.45);
    const box = [x - half, y - size, x + half, y + size * 0.4];
    if (!seen([x, y]) || !free(box)) continue;
    taken.push(box);
    const text = node('text', { ...look(size, 4), x, y, 'font-family': 'Georgia,serif', 'font-weight': 700, 'letter-spacing': (3 * u).toFixed(2) });
    text.textContent = item.t.toLocaleUpperCase('ru');
    root.append(text);
  }
  labels.forEach((item, index) => {
    if (item.k !== 'street' || item.p.length < 2 || !item.p.some(seen)) return;
    const points = item.p[0][0] <= item.p.at(-1)[0] ? item.p : [...item.p].reverse();
    const lengths = points.map((p, i) => (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0));
    const total = lengths.reduce((a, b) => a + b, 0);
    const size = 12 * u;
    const need = item.t.length * size * 0.58;
    if (total < need) return;
    const at = distance => {
      let left = distance;
      for (let i = 1; i < points.length; i += 1) {
        if (left <= lengths[i] || i === points.length - 1) { const t = lengths[i] ? left / lengths[i] : 0; return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t]; }
        left -= lengths[i];
      }
      return points[0];
    };
    for (const share of [0.5, 0.3, 0.7, 0.18, 0.82]) {
      const from = total * share - need / 2;
      if (from < 0 || from + need > total) continue;
      const boxes = [];
      for (let d = from; d <= from + need; d += size) { const [x, y] = at(d); boxes.push([x - size * 0.6, y - size * 0.6, x + size * 0.6, y + size * 0.6]); }
      if (!boxes.every(free) || !seen(at(total * share))) continue;
      taken.push(...boxes);
      const id = `kl-${run}-${index}`;
      const way = node('path', { id, d: `M${points.map(p => p.join(' ')).join('L')}`, fill: 'none', stroke: 'none' });
      const text = node('text', { ...look(size, 3), 'font-weight': 600, dy: (size * 0.35).toFixed(2) });
      const along = node('textPath', { href: `#${id}`, startOffset: (total * share).toFixed(1) });
      along.textContent = item.t;
      text.append(along);
      root.append(way, text);
      break;
    }
  });
  return root;
}
