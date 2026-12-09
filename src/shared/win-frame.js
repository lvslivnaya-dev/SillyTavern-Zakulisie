/**
 * Общая рамка окон Закулисья: окна Пудреницы (справочник, персоны…) и окно самого Закулисья ведут себя одинаково:
 * лежат одно поверх другого по очереди «последнее нажатое сверху», двигаются за шапку и меняют размер за любой край и любой угол.
 * Чистая логика здесь, DOM берёт только то, что ему передали.
 */

export const MIN_W = 360;
export const MIN_H = 240;
export const MARGIN = 8;

export const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Держит прямоугольник окна внутри экрана и вне верхней панели, где бы она ни стояла: viewport.top / bottom / left / right это то, что она занимает
 * с каждого края (по умолчанию ничего), чтобы шапку всегда можно было схватить и панель ничего не перекрывало.
 * viewport.minWidth / minHeight: наименьший размер окна (по умолчанию MIN_W × MIN_H).
 */
export function fitRect(rect, viewport) {
  const top0 = (viewport.top ?? 0) + MARGIN;
  const bottom0 = (viewport.bottom ?? 0) + MARGIN;
  const left0 = (viewport.left ?? 0) + MARGIN;
  const right0 = (viewport.right ?? 0) + MARGIN;
  const width = clamp(rect.width, viewport.minWidth ?? MIN_W, viewport.width - left0 - right0);
  const height = clamp(rect.height, viewport.minHeight ?? MIN_H, viewport.height - top0 - bottom0);
  return {
    width,
    height,
    left: clamp(rect.left, left0, viewport.width - width - right0),
    top: clamp(rect.top, top0, viewport.height - height - bottom0),
  };
}

/** Один счётчик на все окна: нажатое окно встаёт поверх остальных, в каком бы слое оно ни лежало. Выше таверны (шапка, меню) и ниже её диалогов. */
const Z_BASE = 3001;
const Z_LIMIT = 3900;
const Z_KEY = '__zakulisieWindowZ';
export function nextZ(scope = globalThis) {
  const current = Number(scope[Z_KEY]);
  const next = Number.isFinite(current) && current >= Z_BASE ? current + 1 : Z_BASE;
  scope[Z_KEY] = Math.min(next, Z_LIMIT);
  return scope[Z_KEY];
}

/**
 * Новый прямоугольник, когда тянут за край или угол. edge: сочетание n, s, e, w (например «se» — правый нижний угол).
 * Окно не уходит за экран и не становится меньше минимума: при упоре в минимум противоположный край стоит на месте.
 */
export function resizeRect(start, edge, dx, dy, viewport) {
  const minW = viewport.minWidth ?? MIN_W;
  const minH = viewport.minHeight ?? MIN_H;
  const left0 = (viewport.left ?? 0) + MARGIN;
  const top0 = (viewport.top ?? 0) + MARGIN;
  const right0 = viewport.width - (viewport.right ?? 0) - MARGIN;
  const bottom0 = viewport.height - (viewport.bottom ?? 0) - MARGIN;
  let { left, top } = start;
  let right = start.left + start.width;
  let bottom = start.top + start.height;
  if (edge.includes('w')) left = clamp(start.left + dx, left0, right - minW);
  if (edge.includes('e')) right = clamp(right + dx, left + minW, right0);
  if (edge.includes('n')) top = clamp(start.top + dy, top0, bottom - minH);
  if (edge.includes('s')) bottom = clamp(bottom + dy, top + minH, bottom0);
  return { left, top, width: right - left, height: bottom - top };
}

const EDGES = [
  ['n', 'ns-resize', 'top:0;left:14px;right:14px;height:7px'],
  ['s', 'ns-resize', 'bottom:0;left:14px;right:14px;height:7px'],
  ['w', 'ew-resize', 'left:0;top:14px;bottom:14px;width:7px'],
  ['e', 'ew-resize', 'right:0;top:14px;bottom:14px;width:7px'],
  ['nw', 'nwse-resize', 'top:0;left:0;width:16px;height:16px'],
  ['ne', 'nesw-resize', 'top:0;right:0;width:16px;height:16px'],
  ['sw', 'nesw-resize', 'bottom:0;left:0;width:16px;height:16px'],
  ['se', 'nwse-resize', 'bottom:0;right:0;width:16px;height:16px'],
];

/**
 * Восемь ручек по краям и углам окна. Стили на самих ручках, чтобы работало и внутри теневого DOM.
 * options: getRect() → { left, top, width, height }; getViewport() → то, что принимает fitRect; setRect(rect); onEnd(); onStart()
 * Возвращает { handles (элементы, их кладут в окно после каждой перерисовки), destroy() }.
 */
export function createResizeHandles(doc, options) {
  const handles = EDGES.map(([edge, cursor, place]) => {
    const handle = doc.createElement('div');
    handle.className = `zk-resize zk-resize-${edge}`;
    handle.dataset.edge = edge;
    handle.setAttribute('aria-hidden', 'true');
    handle.style.cssText = `position:absolute;${place};cursor:${cursor};z-index:6;touch-action:none;background:transparent`;
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      options.onStart?.();
      const start = { ...options.getRect() };
      const from = { x: event.clientX, y: event.clientY };
      handle.setPointerCapture?.(event.pointerId);
      const move = ev => options.setRect(resizeRect(start, edge, ev.clientX - from.x, ev.clientY - from.y, options.getViewport()));
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        options.onEnd?.();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    return handle;
  });
  return { handles, destroy: () => handles.forEach(handle => handle.remove()) };
}

/**
 * Перетаскивание окна за шапку (не за кнопки в ней).
 * options: getRect(), getViewport(), setRect(rect), onStart(), onEnd(), enabled() → false, если сейчас не тянется (окно вынесено, телефон…),
 *          accepts(event) → false, если нажатие не в шапке (когда слушатель стоит на всём окне)
 */
export function attachDrag(head, options) {
  head.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest?.('button, input, select, textarea, a') || options.enabled?.() === false || options.accepts?.(event) === false) return;
    options.onStart?.();
    const start = { ...options.getRect() };
    const from = { x: event.clientX, y: event.clientY };
    head.setPointerCapture?.(event.pointerId);
    const move = ev => options.setRect(fitRect({ ...start, left: start.left + ev.clientX - from.x, top: start.top + ev.clientY - from.y }, options.getViewport()));
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      options.onEnd?.();
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  });
}
