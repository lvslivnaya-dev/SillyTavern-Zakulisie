/**
 * A compass rose: north is up (the picture of every map of «Карта» is drawn north up). Eight winds named by their first letters.
 * Colours come from the classes (the window theme for a map with a picture; the paper colours for a drawn town).
 * → an <svg> of 96 × 96 units, class `${prefix}` with parts `${prefix}-ring`, `${prefix}-spike`, `${prefix}-north`, `${prefix}-label`
 */
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs = {}, text = null) => {
  const item = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, String(value));
  if (text != null) item.textContent = text;
  return item;
};

const WINDS = [['С', 0, true], ['СВ', 45, false], ['В', 90, true], ['ЮВ', 135, false], ['Ю', 180, true], ['ЮЗ', 225, false], ['З', 270, true], ['СЗ', 315, false]];

export function compassRose(prefix = 'ke-compass', { x = null, y = null } = {}) {
  const root = node('svg', { class: prefix, viewBox: '0 0 96 96', role: 'img', 'aria-label': 'Стороны света: север вверху' });
  const at = (angle, far) => [48 + Math.sin((angle * Math.PI) / 180) * far, 48 - Math.cos((angle * Math.PI) / 180) * far];
  root.append(node('circle', { class: `${prefix}-ring`, cx: 48, cy: 48, r: 30 }));
  for (const [, angle, main] of WINDS) {
    const [tipX, tipY] = at(angle, main ? 29 : 20);
    const [aX, aY] = at(angle - 90, main ? 6 : 3.5);
    const [bX, bY] = at(angle + 90, main ? 6 : 3.5);
    root.append(node('polygon', { class: `${prefix}-spike${angle === 0 ? ` ${prefix}-north` : ''}`, points: `${tipX},${tipY} ${aX},${aY} 48,48 ${bX},${bY}` }));
  }
  for (const [label, angle, main] of WINDS) {
    const [lx, ly] = at(angle, main ? 41 : 39);
    root.append(node('text', { class: `${prefix}-label${main ? ' main' : ''}`, x: lx, y: ly, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': main ? 13 : 8.5 }, label));
  }
  if (x !== null && y !== null) { root.setAttribute('x', x); root.setAttribute('y', y); root.setAttribute('width', 110); root.setAttribute('height', 110); }
  return root;
}
