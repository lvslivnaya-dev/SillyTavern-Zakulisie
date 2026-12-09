/**
 * How an uploaded picture sits in its card. A small button appears over a picture under the pointer; it opens
 * a frame of the same shape where the picture is dragged, zoomed or shown whole.
 *
 * What is chosen belongs to the file (its address), so every card, face and window that shows it follows:
 * the choice is one CSS rule per picture, put into the page and into every shadow root that was attached.
 * The pages that draw the cards know nothing about it.
 */

export const FIT_LIMITS = Object.freeze({ zoom: 4, entries: 2000, small: 56 });
/** In the page itself only the pictures of this extension follow (never the faces of the chat). */
const SCOPE = ':is([id^="ku-"], [class*="ku-"], [class*="pud-"])';

const clamp = (value, low, high, fallback) => (Number.isFinite(Number(value)) ? Math.max(low, Math.min(high, Number(value))) : fallback);
const round = value => Math.round(value * 10) / 10;

export function normalizeFit(raw) {
  return { x: round(clamp(raw?.x, 0, 100, 50)), y: round(clamp(raw?.y, 0, 100, 50)), z: Math.round(clamp(raw?.z, 1, FIT_LIMITS.zoom, 1) * 100) / 100, ...(raw?.whole ? { whole: true } : {}) };
}

/** May this address be moved: a file the tavern serves, not an asset of an extension and not a picture held in the text itself. */
export const movable = src => typeof src === 'string' && src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/scripts/') && !src.startsWith('/img/') && src.length < 600;

/** The address a choice is kept under: a «fresh copy» stamp (?t=…) is not another picture. */
export const fitKey = src => (typeof src === 'string' ? src.replace(/\?t=\d+$/, '') : src);

const quoted = text => text.replace(/["\\\n\r]/g, char => `\\${char.charCodeAt(0).toString(16)} `);

/** The look of one choice: the declarations of its CSS rule. */
function look(raw) {
  const fit = normalizeFit(raw);
  if (fit.whole) return 'object-fit: contain !important; object-position: 50% 50% !important; object-view-box: none !important;';
  // a zoom is a part of the picture cut out (Chrome, Edge): the same point stays under the same share of the frame
  const cut = 100 - 100 / fit.z;
  const box = fit.z > 1 ? `inset(${round(cut * fit.y / 100)}% ${round(cut * (1 - fit.x / 100))}% ${round(cut * (1 - fit.y / 100))}% ${round(cut * fit.x / 100)}%)` : 'none';
  return `object-fit: cover !important; object-position: ${fit.x}% ${fit.y}% !important; object-view-box: ${box} !important;`;
}

/**
 * The faces of the tavern that follow a card: [{ avatar (persona file), image (the card's picture) }]. Wherever the tavern
 * shows that persona (posts, the field of input), the picture of the card stands in, framed the way it was in the card.
 */
export function faceCss(faces, entries) {
  return (faces ?? []).map(({ avatar, image }) => {
    const file = encodeURIComponent(String(avatar ?? ''));
    const source = fitKey(image || `/User Avatars/${file}`);
    const raw = entries?.[source];
    if (!file || !raw || !movable(source)) return '';
    const selector = [`img[src*="type=persona&file=${quoted(file)}"]`, `img[src*="User Avatars/${quoted(file)}"]`]
      .map(item => `${item}:not(.zoomed_avatar_img)`).join(', ');
    return `${selector} { content: url("${quoted(source)}"); ${look(raw)} }`;
  }).filter(Boolean).join('\n');
}

/** The CSS of all the choices; `scope`: what the pictures must stand in ('' inside a shadow root). */
export function fitCss(entries, scope = '') {
  return Object.entries(entries ?? {}).filter(([src]) => movable(src)).map(([src, raw]) => {
    const key = quoted(fitKey(src));
    const images = [`img[src="${key}"]`, `img[src^="${key}?t="]`];
    const selector = images.map(image => (scope ? `${scope} ${image}, ${image}${scope}` : image)).join(', ');
    return `${selector} { ${look(raw)} }`;
  }).join('\n');
}

/** The place after the picture was dragged by (dx, dy) pixels in a frame of this size. */
export function dragged(fit, { dx, dy, frameWidth, frameHeight, width, height }) {
  const scale = Math.max(frameWidth / (width || frameWidth), frameHeight / (height || frameHeight)) * fit.z;
  const overX = (width || frameWidth) * scale - frameWidth;
  const overY = (height || frameHeight) * scale - frameHeight;
  return normalizeFit({ ...fit, x: overX > 1 ? fit.x - dx / overX * 100 : fit.x, y: overY > 1 ? fit.y - dy / overY * 100 : fit.y });
}

const LOOK = `
.ku-fit-btn { position: fixed; z-index: 2147483600; width: 28px; height: 28px; padding: 0; margin: 0; display: grid; place-items: center; cursor: pointer; font-size: 15px; line-height: 1; border-radius: 50%; color: var(--k-text, var(--SmartThemeBodyColor)); background: var(--k-panel, var(--SmartThemeBlurTintColor)); border: 1px solid var(--k-accent, var(--SmartThemeQuoteColor)); }
.ku-fit-back { position: fixed; inset: 0; z-index: 2147483601; display: grid; place-items: center; padding: 16px; backdrop-filter: blur(6px); background: color-mix(in srgb, var(--k-bg, var(--SmartThemeBlurTintColor)) 70%, transparent); }
.ku-fit-box { display: flex; flex-direction: column; align-items: center; gap: 10px; max-width: 100%; max-height: 100%; overflow: auto; padding: 16px; border-radius: 16px; color: var(--k-text, var(--SmartThemeBodyColor)); background: var(--k-panel, var(--SmartThemeBlurTintColor)); border: 1px solid var(--k-accent, var(--SmartThemeQuoteColor)); font: 14px/1.4 system-ui, sans-serif; }
.ku-fit-frame { position: relative; overflow: hidden; cursor: grab; touch-action: none; border: 2px dashed var(--k-accent, var(--SmartThemeQuoteColor)); background: color-mix(in srgb, var(--k-text, var(--SmartThemeBodyColor)) 8%, transparent); }
.ku-fit-frame:active { cursor: grabbing; }
.ku-fit-frame img { display: block; width: 100%; height: 100%; margin: 0; max-width: none; max-height: none; object-fit: cover; user-select: none; pointer-events: none; }
.ku-fit-box label { display: flex; align-items: center; gap: 8px; }
.ku-fit-box input[type="range"] { width: 200px; margin: 0; }
.ku-fit-row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.ku-fit-row button { cursor: pointer; font: inherit; padding: 5px 14px; border-radius: 999px; color: inherit; background: transparent; border: 1px solid var(--k-accent, var(--SmartThemeQuoteColor)); }
.ku-fit-row button:hover { background: color-mix(in srgb, var(--k-accent, var(--SmartThemeQuoteColor)) 25%, transparent); }
`;

let store = { read: () => ({}), write: () => {} };
const roots = new Map();

const styleText = root => `${LOOK}\n${fitCss(store.read(), root.nodeType === 9 ? SCOPE : '')}${root.nodeType === 9 ? `\n${faceCss(store.faces?.(), store.read())}` : ''}`;

export function refreshPictures() {
  for (const [root, held] of roots) {
    const text = styleText(root);
    if (held.style.textContent !== text) held.style.textContent = text;
  }
}

/** Where the choices are kept: read() → { src: fit }, write(next); faces() → see faceCss. */
export function configurePictureFit(next) {
  store = next;
  refreshPictures();
}

export function setFit(address, fit) {
  const src = fitKey(address);
  const all = { ...store.read() };
  delete all[src];
  if (fit) all[src] = normalizeFit(fit);
  store.write(Object.fromEntries(Object.entries(all).slice(-FIT_LIMITS.entries)));
  refreshPictures();
}

function make(doc, tag, className, text) {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

/** The frame with the picture: drag to move, a slider to zoom, «Показать целиком», «Сбросить». */
function openEditor(root, image, src) {
  const doc = image.ownerDocument;
  const view = doc.defaultView;
  const shown = image.getBoundingClientRect();
  const ratio = shown.width && shown.height ? shown.width / shown.height : 1;
  const frameWidth = Math.round(Math.min(360, (view?.innerWidth ?? 400) - 64, 420 * ratio));
  const frameHeight = Math.round(frameWidth / ratio);
  const computed = view?.getComputedStyle?.(image).objectPosition?.match(/^([\d.]+)% ([\d.]+)%$/);
  const kept = store.read()[fitKey(src)];
  let fit = normalizeFit(kept ?? (computed ? { x: computed[1], y: computed[2] } : {}));
  const had = Boolean(kept);

  const back = make(doc, 'div', 'ku-fit-back');
  const box = make(doc, 'div', 'ku-fit-box');
  const frame = make(doc, 'div', 'ku-fit-frame');
  frame.style.width = `${frameWidth}px`;
  frame.style.height = `${frameHeight}px`;
  // the shape of the card the picture was taken from (a round face stays round)
  frame.style.borderRadius = view?.getComputedStyle?.(image).borderRadius?.includes('%') ? '50%' : '14px';
  const picture = make(doc, 'img');
  picture.src = src;
  picture.alt = '';
  frame.append(picture);

  const zoomRow = make(doc, 'label');
  const zoom = make(doc, 'input');
  Object.assign(zoom, { type: 'range', min: '1', max: String(FIT_LIMITS.zoom), step: '0.05' });
  zoomRow.append(make(doc, 'span', '', 'Ближе'), zoom);
  const wholeRow = make(doc, 'label');
  const whole = make(doc, 'input');
  whole.type = 'checkbox';
  wholeRow.append(whole, make(doc, 'span', '', 'Показать целиком'));

  let touched = false;
  const apply = next => { fit = normalizeFit(next); touched = true; setFit(src, fit); paint(); };
  const paint = () => { zoom.value = String(fit.z); zoom.disabled = Boolean(fit.whole); whole.checked = Boolean(fit.whole); };
  zoom.addEventListener('input', () => apply({ ...fit, z: zoom.value }));
  whole.addEventListener('change', () => apply({ ...fit, whole: whole.checked }));

  let last = null;
  frame.addEventListener('pointerdown', event => {
    event.preventDefault();
    last = { x: event.clientX, y: event.clientY };
    try { frame.setPointerCapture(event.pointerId); } catch { /* an old browser */ }
  });
  frame.addEventListener('pointermove', event => {
    if (!last || fit.whole) return;
    const next = dragged(fit, { dx: event.clientX - last.x, dy: event.clientY - last.y, frameWidth, frameHeight, width: picture.naturalWidth, height: picture.naturalHeight });
    last = { x: event.clientX, y: event.clientY };
    apply(next);
  });
  for (const name of ['pointerup', 'pointercancel']) frame.addEventListener(name, () => { last = null; });
  frame.addEventListener('wheel', event => {
    event.preventDefault();
    if (!fit.whole) apply({ ...fit, z: fit.z + (event.deltaY < 0 ? 0.1 : -0.1) });
  }, { passive: false });

  const close = () => back.remove();
  const row = make(doc, 'div', 'ku-fit-row');
  const button = (label, onClick) => {
    const element = make(doc, 'button', '', label);
    element.type = 'button';
    element.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); onClick(); });
    row.append(element);
  };
  button('Готово', close);
  button('Как было', () => { setFit(src, null); close(); });
  box.append(make(doc, 'b', '', 'Картинка в карточке'), frame, make(doc, 'span', '', 'Потяните картинку мышью. Колесо или ползунок приближают.'), zoomRow, wholeRow, row);
  back.append(box);
  back.addEventListener('click', event => { event.stopPropagation(); if (event.target === back) close(); });
  (image.closest('dialog') ?? (root.nodeType === 9 ? root.body : root)).append(back);
  paint();
  // opening alone changes nothing: a picture that was never moved keeps its own place
  if (!had && !touched) refreshPictures();
}

/** Watch a page or a shadow root. Returns the way to let it go. */
export function attachPictureRoot(root) {
  if (!root || roots.has(root)) return () => {};
  const doc = root.nodeType === 9 ? root : root.ownerDocument;
  const style = doc.createElement('style');
  style.dataset.kuPictureFit = '';
  (root.nodeType === 9 ? root.head : root).append(style);
  roots.set(root, { style });
  style.textContent = styleText(root);

  let button = null;
  let target = null;
  const hide = () => { button?.remove(); button = null; target = null; };
  const show = (image, src) => {
    if (target === image && button?.isConnected) return;
    hide();
    const rect = image.getBoundingClientRect();
    if (rect.width < FIT_LIMITS.small || rect.height < FIT_LIMITS.small) return;
    target = image;
    button = make(image.ownerDocument, 'button', 'ku-fit-btn', '✥');
    button.type = 'button';
    button.title = 'Подвинуть картинку в карточке';
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); const picked = target; hide(); openEditor(root, picked, src); });
    (image.closest('dialog') ?? (root.nodeType === 9 ? root.body : root)).append(button);
    const left = rect.left + 4;
    const top = rect.top + 4;
    button.style.left = `${left}px`;
    button.style.top = `${top}px`;
    // inside a moved window «fixed» counts from the window: put the button back where the picture is
    const real = button.getBoundingClientRect();
    if (real.width && (Math.abs(real.left - left) > 1 || Math.abs(real.top - top) > 1)) {
      button.style.left = `${2 * left - real.left}px`;
      button.style.top = `${2 * top - real.top}px`;
    }
  };
  const over = event => {
    const found = event.target;
    if (!found || found === button) return;
    if (found.tagName === 'IMG' && !found.closest('.ku-fit-back') && (root.nodeType !== 9 || found.closest(SCOPE))) {
      const src = found.getAttribute('src');
      if (movable(src)) { show(found, src); return; }
    }
    // layers lying over the picture keep the button while the pointer is within it
    if (button && target) {
      const rect = target.getBoundingClientRect();
      if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) return;
    }
    hide();
  };
  root.addEventListener('pointerover', over, true);
  root.addEventListener('scroll', hide, true);
  return () => {
    hide();
    root.removeEventListener('pointerover', over, true);
    root.removeEventListener('scroll', hide, true);
    style.remove();
    roots.delete(root);
  };
}
