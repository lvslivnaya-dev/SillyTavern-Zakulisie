// helpers shared by the screenshot steps: find a control through shadow roots, press it, put numbered marks and save a webp
import { writeFileSync, mkdirSync } from 'node:fs';

export const OUT = new URL('../../assets/help/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').split('/').map(decodeURIComponent).join('/');
const ROOTS = `const roots = [document]; for (let i = 0; i < roots.length; i++) roots[i].querySelectorAll('*').forEach(n => { if (n.shadowRoot) roots.push(n.shadowRoot); });
  const seen = n => { const b = n.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(n).visibility !== 'hidden'; };`;

/** target: 'css:<selector>' | text of a control | [x, y, w, h]. Returns the rectangle of the last (topmost) visible match. */
export async function rect(api, target) {
  if (Array.isArray(target)) return target;
  const css = target.startsWith('css:') ? target.slice(4) : '';
  return api.run(`${ROOTS}
    let list;
    if (${JSON.stringify(css)}) list = roots.flatMap(r => [...r.querySelectorAll(${JSON.stringify(css || '*')})]).filter(seen);
    else {
      const want = ${JSON.stringify(target)};
      list = roots.flatMap(r => [...r.querySelectorAll('button,[role=button],[role=tab],a,li,div,span,summary,label,h2,h3,h4,select')]).filter(n => n.textContent.replace(/\\s+/g, ' ').trim() === want && seen(n));
      // the innermost of nested matches, then the smallest control around it
      list = list.filter(n => !list.some(m => m !== n && n.contains(m)));
      list = list.map(n => n.closest('button,[role=button],[role=tab],.menu_button') ?? n);
    }
    const n = list.at(-1); if (!n) return null; const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height];`);
}
export async function press(api, target) {
  const box = await rect(api, target);
  if (!box) throw new Error(`no control: ${target}`);
  await api.click([box[0] + box[2] / 2, box[1] + box[3] / 2]);
}
export const start = async api => { await api.open('http://127.0.0.1:8123/'); await api.sleep(9000); const closed = await api.run(`const b = document.querySelector('#pud-close-chat'); if (b && b.getBoundingClientRect().width) { document.querySelector('#option_close_chat').click(); return true; } return false;`); if (closed) await api.sleep(3000); await api.run(`document.querySelector('#toast-container')?.remove()`); };

/**
 * One picture. marks: [target | { t: target, n: label, side: 'top'|'bottom'|'left'|'right' }]; numbered in the order given.
 * clip: [x, y, w, h] | { around: [targets], pad } | nothing (the whole page).
 */
export async function picture(api, name, { marks = [], clip } = {}) {
  const drawn = [];
  for (let i = 0; i < marks.length; i += 1) {
    const mark = typeof marks[i] === 'string' || Array.isArray(marks[i]) ? { t: marks[i] } : marks[i];
    const box = await rect(api, mark.t);
    if (!box) throw new Error(`${name}: nothing to mark: ${mark.t}`);
    drawn.push({ box, n: mark.n ?? String(i + 1), side: mark.side ?? 'left' });
  }
  await api.run(`document.querySelector('#zk-marks')?.remove(); document.querySelectorAll('#toast-container').forEach(n => n.remove());
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'zk-marks';
    svg.setAttribute('style', 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;margin:0;padding:0;border:0;background:transparent;max-width:none;max-height:none;overflow:visible');
    let body = '';
    for (const { box: [x, y, w, h], n, side } of ${JSON.stringify(drawn)}) {
      const px = 4, L = Math.max(2, x - px), T = Math.max(2, y - px), W = w + px * 2, H = h + px * 2;
      body += '<rect x="' + L + '" y="' + T + '" width="' + W + '" height="' + H + '" rx="10" fill="none" stroke="#d6004f" stroke-width="3"/>';
      if (!n) continue;
      const at = { left: [L - 15, T + H / 2], right: [L + W + 15, T + H / 2], top: [L + W / 2, T - 15], bottom: [L + W / 2, T + H + 15], corner: [L + W, T] }[side];
      const cx = Math.min(Math.max(at[0], 15), innerWidth - 15), cy = Math.min(Math.max(at[1], 15), innerHeight - 15);
      body += '<circle cx="' + cx + '" cy="' + cy + '" r="14" fill="#d6004f" stroke="#fff" stroke-width="2"/><text x="' + cx + '" y="' + (cy + 5.5) + '" text-anchor="middle" font-family="Arial" font-weight="700" font-size="16" fill="#fff">' + n + '</text>';
    }
    svg.innerHTML = body;
    const top = [...document.querySelectorAll('dialog[open]')].at(-1);
    (top ?? document.documentElement).append(svg);`);
  await api.sleep(400);
  let area = clip;
  if (clip && !Array.isArray(clip)) {
    const boxes = [];
    for (const target of clip.around) { const box = await rect(api, target); if (!box) throw new Error(`${name}: nothing to cut around: ${target}`); boxes.push(box); }
    const pad = clip.pad ?? 16;
    const x = Math.max(0, Math.min(...boxes.map(b => b[0])) - pad), y = Math.max(0, Math.min(...boxes.map(b => b[1])) - pad);
    area = [x, y, Math.min(1600, Math.max(...boxes.map(b => b[0] + b[2])) + pad) - x, Math.min(1000, Math.max(...boxes.map(b => b[1] + b[3])) + pad) - y];
  }
  const data = await api.send('Page.captureScreenshot', { format: 'webp', quality: 82, ...(area ? { clip: { x: area[0], y: area[1], width: area[2], height: area[3], scale: 1 } } : {}) });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}.webp`, Buffer.from(data.data, 'base64'));
  await api.run(`document.querySelector('#zk-marks')?.remove()`);
  console.log('shot', name);
}
