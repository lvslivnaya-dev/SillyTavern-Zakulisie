/**
 * The picture of the help seen big: over the whole window, zoomed with the wheel (to the place under the pointer) or with the buttons, moved by
 * the hand, «1:1» shows the real pixels, the arrows go through the pictures of the card. A gif plays as it is. Esc, ✕ or a click beside the picture closes it.
 * It stands in the root the page is in (a shadow root of the extension or the page itself), so it works in a window taken out to another screen too.
 * The colours are the theme tokens of the extension (--k-*), set on the host of the shadow root.
 */
const STYLE = `
.ke-lb{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:color-mix(in srgb,var(--k-bg) 93%,transparent);color:var(--k-text);font:14px/1.3 system-ui,sans-serif;touch-action:none;user-select:none}
.ke-lb *{box-sizing:border-box}
.ke-lb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:var(--k-panel);border-bottom:1px solid var(--k-line)}
.ke-lb-bar .sp{flex:1 1 auto}
.ke-lb-count{opacity:.8;min-width:48px}
.ke-lb button{-webkit-appearance:none;appearance:none;min-width:36px;height:36px;padding:0 12px;border:1px solid var(--k-line);border-radius:10px;background:var(--k-inset);color:var(--k-text);font:inherit;cursor:pointer}
.ke-lb button:hover:not(:disabled){border-color:var(--k-accent)}
.ke-lb button:disabled{opacity:.35;cursor:default}
.ke-lb-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;display:grid;place-items:center;cursor:grab}
.ke-lb-stage.grab{cursor:grabbing}
.ke-lb-img{max-width:96%;max-height:96%;object-fit:contain;transform-origin:50% 50%;will-change:transform;-webkit-user-drag:none;user-select:none;pointer-events:auto}
.ke-lb-nav{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:72px;font-size:28px;padding:0!important}
.ke-lb-nav.prev{left:12px}.ke-lb-nav.next{right:12px}
.ke-lb-cap{padding:8px 16px;text-align:center;background:var(--k-panel);border-top:1px solid var(--k-line);min-height:34px}
.ke-lb-hint{opacity:.7;font-size:12px}
`;

const MIN = 0.25;
const MAX = 24;

/** items: [{ src, alt }], start: index to open at. → { close } */
export function openLightbox(anchor, items, start = 0) {
  const doc = anchor.ownerDocument;
  const list = items.filter(item => item?.src);
  if (!list.length) return null;
  const root = anchor.getRootNode?.();
  const parent = root && root.nodeType === 11 ? root : doc.body;
  let at = Math.max(0, Math.min(list.length - 1, start));
  let scale = 1; let tx = 0; let ty = 0;

  const make = (tag, props = {}, kids = []) => {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...kids);
    return node;
  };
  const btn = (text, title, run, cls = '') => {
    const node = make('button', { type: 'button', title, 'aria-label': title, text, ...(cls ? { class: cls } : {}) });
    node.addEventListener('click', event => { event.stopPropagation(); run(); });
    node.addEventListener('pointerdown', event => event.stopPropagation());
    return node;
  };

  const img = make('img', { class: 'ke-lb-img', alt: '', draggable: 'false' });
  const stage = make('div', { class: 'ke-lb-stage' }, [img]);
  const count = make('span', { class: 'ke-lb-count' });
  const cap = make('div', { class: 'ke-lb-cap' });
  const zoomText = make('span', { class: 'ke-lb-count' });
  const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; zoomText.textContent = `${Math.round(scale * 100)}%`; };
  const reset = () => { scale = 1; tx = 0; ty = 0; apply(); };
  /** Zoom by `factor` around the point (px, py) counted from the centre of the stage (the point under the pointer stays where it is). */
  const zoomAt = (factor, px = 0, py = 0) => {
    const next = Math.max(MIN, Math.min(MAX, scale * factor));
    const k = next / scale;
    tx = px - k * (px - tx);
    ty = py - k * (py - ty);
    scale = next;
    if (scale <= 1.001 && scale >= 0.999) { tx = 0; ty = 0; }
    apply();
  };
  /** The real pixels: the picture as big as it is in the file. */
  const actual = () => {
    const shown = img.getBoundingClientRect().width / scale;
    if (!shown || !img.naturalWidth) { zoomAt(2); return; }
    const target = Math.max(MIN, Math.min(MAX, img.naturalWidth / shown));
    tx = 0; ty = 0; scale = 1; zoomAt(target);
  };

  const prev = btn('‹', 'Предыдущая картинка (←)', () => go(-1), 'ke-lb-nav prev');
  const next = btn('›', 'Следующая картинка (→)', () => go(1), 'ke-lb-nav next');
  function show() {
    const item = list[at];
    img.src = item.src;
    img.alt = item.alt || '';
    count.textContent = list.length > 1 ? `${at + 1} / ${list.length}` : '';
    cap.textContent = item.alt || '';
    cap.hidden = !item.alt;
    prev.hidden = next.hidden = list.length < 2;
    reset();
  }
  function go(step) { if (list.length < 2) return; at = (at + step + list.length) % list.length; show(); }

  const bar = make('div', { class: 'ke-lb-bar' }, [
    count,
    btn('−', 'Уменьшить (−)', () => zoomAt(1 / 1.5)),
    zoomText,
    btn('+', 'Увеличить (+)', () => zoomAt(1.5)),
    btn('1:1', 'Настоящий размер картинки', actual),
    btn('По окну', 'Вписать в окно (0)', reset),
    make('span', { class: 'sp' }),
    make('span', { class: 'ke-lb-hint', text: 'колесо — приближение, мышь — двигать, Esc — закрыть' }),
    btn('✕', 'Закрыть (Esc)', () => close()),
  ]);
  const box = make('div', { class: 'ke-lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Просмотр картинки' }, [make('style', { text: STYLE }), bar, stage, cap]);
  stage.append(prev, next);

  // the wheel zooms to the place under the pointer
  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    zoomAt(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  }, { passive: false });
  // the hand moves the picture; a click beside the picture (without moving) closes the view
  let drag = null;
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, tx, ty, moved: false, onImage: event.target === img };
    try { stage.setPointerCapture(event.pointerId); } catch { /* a synthetic event has no pointer to capture */ }
    stage.classList.add('grab');
  });
  stage.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x; const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    tx = drag.tx + dx; ty = drag.ty + dy; apply();
  });
  const endDrag = event => {
    if (!drag) return;
    const was = drag; drag = null;
    stage.classList.remove('grab');
    try { stage.releasePointerCapture(event.pointerId); } catch { /* nothing held */ }
    if (!was.moved && !was.onImage) close();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  // a double click: close up, and back
  img.addEventListener('dblclick', event => {
    const rect = stage.getBoundingClientRect();
    if (scale > 1.05) reset(); else zoomAt(2.5, event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  });

  const onKey = event => {
    const key = event.key;
    if (!['Escape', 'ArrowLeft', 'ArrowRight', '+', '=', '-', '_', '0'].includes(key)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (key === 'Escape') close();
    else if (key === 'ArrowLeft') go(-1);
    else if (key === 'ArrowRight') go(1);
    else if (key === '+' || key === '=') zoomAt(1.5);
    else if (key === '-' || key === '_') zoomAt(1 / 1.5);
    else reset();
  };
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    doc.removeEventListener('keydown', onKey, true);
    box.remove();
  }
  // in the capture phase: Esc closes the picture, not the window under it
  doc.addEventListener('keydown', onKey, true);
  parent.append(box);
  show();
  return { close, element: box };
}
