/**
 * Where the top bar of the tavern stands: 'top' (as in SillyTavern), 'bottom' (under the chat), 'left' or 'right' (a column at the wall).
 * The bar never lies over anything: the chat, the windows of the extension and the scene rail keep clear of it. The look is in style.css
 * (the classes `ku-bar-bottom` / `ku-bar-left` / `ku-bar-right` on the body and the variables `--ku-bar-top|bottom|left|right` the windows read).
 */
export const BAR_SIDES = Object.freeze(['top', 'bottom', 'left', 'right']);
export const BAR_LABELS = Object.freeze({ top: 'Сверху', bottom: 'Снизу, под чатом', left: 'Слева', right: 'Справа' });

export const normalizeBarSide = value => (BAR_SIDES.includes(value) ? value : 'top');

/** Put the bar on that side (the page is told by a class on the body). Returns the side that was set. */
export function applyBarSide(side, doc = globalThis.document) {
  const value = normalizeBarSide(side);
  try {
    const body = doc?.body;
    if (!body) return value;
    for (const item of BAR_SIDES) body.classList.toggle(`ku-bar-${item}`, item === value);
    // the pieces that count their room by the bar (windows) look at it once more
    doc.defaultView?.dispatchEvent?.(new doc.defaultView.Event('resize'));
  } catch (error) { console.warn('[Zakulisie] The place of the top bar could not be set.', error); }
  return value;
}

/** What the bar takes away from each edge of the window, by the real boxes: { top, bottom, left, right } in pixels. */
export function barInsets(doc = globalThis.document) {
  const none = { top: 0, bottom: 0, left: 0, right: 0 };
  try {
    const view = doc.defaultView;
    const bar = doc.getElementById('top-bar')?.getBoundingClientRect();
    if (!bar) return none;
    const side = BAR_SIDES.find(item => item !== 'top' && doc.body.classList.contains(`ku-bar-${item}`)) ?? 'top';
    if (side === 'bottom') return { ...none, bottom: Math.max(0, view.innerHeight - bar.top) };
    if (side === 'left') return { ...none, left: Math.max(0, bar.right) };
    if (side === 'right') return { ...none, right: Math.max(0, view.innerWidth - bar.left) };
    return { ...none, top: Math.max(0, bar.bottom) };
  } catch { return none; }
}
