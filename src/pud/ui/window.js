/**
 * Окна Пудреницы: стеклянные, таскаются за шапку, меняют размер за уголок, сворачиваются в док внизу экрана.
 * Закрываются только крестиком: клик мимо и Esc их не трогают. Позиция и размер запоминаются.
 */
import { icon } from './icons.js';
import { barInsets } from '../../integration/bar-position.js';
import { openPopout, popoutSupported } from '../../shared/popout.js';
import { createResizeHandles, fitRect, nextZ } from '../../shared/win-frame.js';

export const LAYER_ID = 'pud-layer';
export const DOCK_ID = 'pud-dock';

export { clamp, fitRect } from '../../shared/win-frame.js';

function layer(doc) {
  let root = doc.getElementById(LAYER_ID);
  if (!root) {
    root = doc.createElement('div');
    root.id = LAYER_ID;
    root.innerHTML = `<div id="${DOCK_ID}"></div>`;
    doc.body.append(root);
  }
  return root;
}

/**
 * @param {Document} doc
 * @param {{ id: string, title: string, icon: string, width?: number, height?: number, store?: object, save?: () => void, onToggle?: (open: boolean) => void }} options
 */
export function createWindow(doc, options) {
  const view = doc.defaultView;
  const root = layer(doc);
  const dock = root.querySelector(`#${DOCK_ID}`);
  const store = options.store ?? {};
  const save = options.save ?? (() => {});

  const win = doc.createElement('section');
  win.className = 'pud-win';
  win.dataset.win = options.id;
  win.hidden = true;
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', options.title);
  win.innerHTML = `
    <header class="pud-win-head">
      <span class="pud-win-grip" aria-hidden="true"></span>
      ${icon(options.icon, 'pud-win-icon')}
      <h2 class="pud-win-title"></h2>
      <div class="pud-win-actions"></div>
      <button type="button" class="pud-win-pop" title="Вынести в отдельное окно браузера: его можно унести на другой экран. Ещё раз — вернуть">${icon('popout')}</button>
      <button type="button" class="pud-win-min" title="Свернуть">${icon('min')}</button>
      <button type="button" class="pud-win-close" title="Закрыть">${icon('x')}</button>
    </header>
    <div class="pud-win-body"></div>`;
  win.querySelector('.pud-win-title').textContent = options.title;
  root.append(win);

  // окна лежат под верхней панелью таверны, поэтому их верх не поднимается выше её края
  const viewport = () => ({ width: view.innerWidth, height: view.innerHeight, ...barInsets(doc) });
  const saved = store[options.id];
  const startW = saved?.width ?? options.width ?? 860;
  const startH = saved?.height ?? options.height ?? Math.round(viewport().height * 0.8);
  let rect = fitRect({
    width: startW,
    height: startH,
    left: saved?.left ?? (viewport().width - startW) / 2,
    top: saved?.top ?? (viewport().height - startH) / 2,
  }, viewport());

  const apply = () => {
    rect = fitRect(rect, viewport());
    Object.assign(win.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  };
  // Настройки таверны целиком уходят на сервер при каждом сохранении (у меня 12 МБ), поэтому не сохраняем то, что не изменилось:
  // иначе каждое открытие окна (размер 0 → размер) заканчивалось бы тяжёлой записью и подвисанием.
  const remember = () => {
    const next = { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
    const old = store[options.id];
    if (old && ['left', 'top', 'width', 'height'].every(key => Math.round(old[key]) === next[key])) return;
    store[options.id] = next;
    save();
  };
  const front = () => { if (!popped) win.style.zIndex = String(nextZ(view)); };
  /** The window carried out to a window of the browser of its own (shared/popout.js), or null. */
  let popped = null;

  // перетаскивание за шапку
  const head = win.querySelector('.pud-win-head');
  head.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button, input, select, a') || popped) return;
    front();
    const start = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    head.setPointerCapture?.(event.pointerId);
    win.classList.add('pud-dragging');
    const move = ev => { rect.left = start.left + ev.clientX - start.x; rect.top = start.top + ev.clientY - start.y; apply(); };
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      win.classList.remove('pud-dragging');
      remember();
      options.onDragEnd?.();
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  });
  win.addEventListener('pointerdown', front);

  // размер: родной уголок resize, запоминаем после отпускания
  let resizeTimer = null;
  const resizeObserver = view.ResizeObserver ? new view.ResizeObserver(() => {
    if (win.hidden || popped || win.classList.contains('pud-dragging')) return;
    const box = win.getBoundingClientRect();
    if (!box.width || !box.height) return;
    rect.width = box.width; rect.height = box.height;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(remember, 300);
  }) : null;
  resizeObserver?.observe(win);
  const onViewport = () => { if (!win.hidden) apply(); };
  view.addEventListener('resize', onViewport);

  // размер: восемь ручек по краям и углам (родной уголок resize тянулся только за правый нижний и плохо ловился)
  const grip = createResizeHandles(doc, {
    getRect: () => rect,
    getViewport: viewport,
    setRect: next => { rect = next; apply(); },
    onStart: front,
    onEnd: () => { remember(); options.onDragEnd?.(); },
  });
  win.append(...grip.handles);

  // док для свёрнутого окна
  const pill = doc.createElement('button');
  pill.type = 'button';
  pill.className = 'pud-dock-pill';
  pill.hidden = true;
  pill.innerHTML = `${icon(options.icon)}<span></span>`;
  pill.querySelector('span').textContent = options.title;
  dock.append(pill);

  const api = {
    element: win,
    body: win.querySelector('.pud-win-body'),
    actions: win.querySelector('.pud-win-actions'),
    get isOpen() { return !win.hidden; },
    /** Where the window is now (a copy). */
    get rect() { return { ...rect }; },
    /** Put the window somewhere (kept inside the screen); the place is not remembered, the user's own drag is. */
    place(next) { rect = { ...rect, ...next }; if (!win.hidden) apply(); },
    get viewport() { return viewport(); },
    get isPopped() { return Boolean(popped); },
    /** Carry the window out into a window of the browser (to another screen); called again it brings the window back. */
    popOut() {
      if (popped) { popped.close(); return true; }
      if (win.hidden || !popoutSupported(doc)) return false;
      const box = win.getBoundingClientRect();
      const result = openPopout(win, {
        title: options.title, width: box.width, height: box.height,
        onBack: () => { popped = null; win.classList.remove('pud-popped'); grip.handles.forEach(handle => { handle.hidden = false; }); popButton.classList.remove('on'); if (!win.hidden) apply(); },
      });
      if (!result) { globalThis.toastr?.warning?.('Браузер не открыл новое окно: разрешите всплывающие окна для таверны и нажмите ещё раз.', 'Закулисье'); return false; }
      popped = result;
      win.classList.add('pud-popped');
      grip.handles.forEach(handle => { handle.hidden = true; });
      popButton.classList.add('on');
      return true;
    },
    open() {
      pill.hidden = true;
      if (popped) { try { popped.window.focus(); } catch { /* the window is gone */ } return; }
      if (win.hidden) { win.hidden = false; apply(); options.onToggle?.(true); }
      front();
    },
    minimize() {
      if (win.hidden) return;
      popped?.close();
      win.hidden = true;
      pill.hidden = false;
      options.onToggle?.(false);
    },
    close() {
      pill.hidden = true;
      popped?.close();
      if (win.hidden) return;
      win.hidden = true;
      options.onToggle?.(false);
    },
    toggle() { if (win.hidden) api.open(); else api.close(); },
    destroy() {
      popped?.close();
      resizeObserver?.disconnect();
      clearTimeout(resizeTimer);
      view.removeEventListener('resize', onViewport);
      win.remove();
      pill.remove();
      if (!root.querySelector('.pud-win')) root.remove();
    },
  };
  const popButton = win.querySelector('.pud-win-pop');
  popButton.addEventListener('click', () => { try { api.popOut(); } catch (error) { console.error('[Закулисье] Окно не вынесено.', error); } });
  win.querySelector('.pud-win-min').addEventListener('click', () => api.minimize());
  win.querySelector('.pud-win-close').addEventListener('click', () => api.close());
  pill.addEventListener('click', () => api.open());
  return api;
}
