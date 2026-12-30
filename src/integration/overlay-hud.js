/**
 * The frame of the scene HUD around the chat (2026-12-17). It only places nodes that chat-overlay.js builds:
 *   - the cast bar (small faces of the heroes) right above the input field,
 *   - the one-shot buttons left of the input field (kick-button.js) and two columns right of it: the pages (chronicle book, secrets, quests, settings)
 *     and the kind of scene with the heat meter,
 *   - the dock at the left wall: the scene card (time, date, weather, place) with the drawers glued above it (a new frame, between them, canon),
 *     and under it a strip of the same width: the kind of scene (calm, fight, intimate) and the heat meter,
 *   - one popover (a hero's menu, the heat menu) and the chronicle window that stays until the book is pressed again.
 * All text is set with textContent; actions are the data-ku-action buttons that chat-overlay.js already handles.
 */
const IDS = { cast: 'ku-cast', left: 'ku-hud-left', right: 'ku-hud-right', dock: 'ku-dock', modes: 'ku-modes', pop: 'ku-pop', book: 'ku-book' };
const BOOK_KEY = 'zakulisie-book-geometry';

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

const byId = id => document.getElementById(id);

function readGeometry() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOOK_KEY) ?? '{}');
    const number = (value, fallback) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback);
    return { left: number(raw.left, 120), top: number(raw.top, 70), width: number(raw.width, 520), height: number(raw.height, 520) };
  } catch { return { left: 120, top: 70, width: 520, height: 520 }; }
}

export function createHud({ onClosePopover, bind }) {
  let placing = null;

  function ensureBody(id, className) {
    let box = byId(id);
    if (!box) { box = el('div', className); box.id = id; document.body.append(box); }
    return box;
  }

  /** The columns stand just outside the input form, on its left and right, level with its bottom edge. */
  /** A column never stands taller than the input field: its top and bottom are the field's, the rest of the buttons wrap into one more row. */
  function fitColumn(column, height) {
    const rows = Math.max(2, Math.floor((height + 6) / 42));
    column.style.maxHeight = `${Math.round(height)}px`;
    column.style.setProperty('--ku-rows', String(rows));
    column.style.setProperty('--ku-col-h', `${Math.round(height)}px`);
  }
  function place() {
    const form = byId('send_form');
    const left = byId(IDS.left);
    const right = byId(IDS.right);
    if (!form) return;
    const box = form.getBoundingClientRect();
    const hidden = box.width === 0 || box.height === 0;
    for (const [column, side] of [[left, 'left'], [right, 'right']]) {
      if (!column) continue;
      column.style.visibility = hidden ? 'hidden' : 'visible';
      if (hidden) continue;
      fitColumn(column, box.height);
      const width = column.offsetWidth || 36;
      const x = side === 'left' ? box.left - width - 6 : box.right + 6;
      column.style.left = `${Math.max(4, Math.min(window.innerWidth - width - 4, x))}px`;
      column.style.bottom = `${Math.max(4, window.innerHeight - box.bottom + 2)}px`;
    }
    placeDock();
  }
  /** The dock hugs the left column of buttons (or the input field) from the left, level with the input's bottom edge. */
  function placeDock() {
    const dock = byId(IDS.dock);
    const form = byId('send_form');
    if (!dock || !form) return;
    const box = form.getBoundingClientRect();
    const hidden = box.width === 0 || box.height === 0;
    dock.style.visibility = hidden ? 'hidden' : 'visible';
    const hiddenStrip = byId(IDS.modes);
    if (hidden && hiddenStrip) hiddenStrip.style.visibility = 'hidden';
    if (hidden) return;
    // the one-shot buttons (kick-button.js) stand left of the input: the dock ends where they begin
    const column = byId(IDS.left) ?? byId('ku-kick');
    // a wrapped column may be wider than it says: the leftmost button is what counts
    const lefts = [...(column?.children ?? [])].map(child => child.getBoundingClientRect()).filter(rect => rect.width).map(rect => rect.left - 6);
    const edge = column?.offsetWidth ? Math.min(box.left - column.offsetWidth - 6, ...lefts) : box.left;
    const width = Math.max(210, Math.min(340, edge - 16));
    dock.style.width = `${width}px`;
    dock.style.left = `${Math.max(6, edge - width - 8)}px`;
    const bottom = Math.max(4, window.innerHeight - box.bottom + 2);
    // the strip of the scene kind and the heat stands right under the dock, level with the input's bottom edge; the dock rises above it
    const strip = byId(IDS.modes);
    let lift = 0;
    if (strip) {
      strip.style.width = `${width}px`;
      strip.style.left = dock.style.left;
      strip.style.bottom = `${bottom}px`;
      strip.style.visibility = 'visible';
      lift = (strip.offsetHeight || 46) + 6;
    }
    dock.style.bottom = `${bottom + lift}px`;
    // The dock grows upward from its bottom edge, so what does not fit would climb out of the window and take the top with it.
    // The room is counted by what is really there: the screen above the dock's foot, minus everything in the dock that is not the open drawer's scroll.
    const reach = Math.max(120, window.innerHeight - bottom - lift - 8);
    dock.style.maxHeight = `${reach}px`;
    const openInner = dock.querySelector('.ku-dk-drawer.open .ku-dk-inner');
    const chrome = openInner ? Math.max(0, dock.scrollHeight - openInner.offsetHeight) : 0;
    dock.style.setProperty('--ku-dock-room', `${Math.max(120, reach - chrome - 2)}px`);
  }

  function renderDock(nodes) {
    const dock = byId(IDS.dock);
    if (!nodes?.length) { dock?.remove(); return; }
    const target = dock ?? ensureBody(IDS.dock, 'ku-dock');
    if (!dock) bind?.(target);
    // a drawer she is typing in comes back as the same element: it stays in place, so it never loses the focus
    const kept = nodes.find(node => node.parentElement === target);
    if (!kept) { target.replaceChildren(...nodes); return; }
    for (const child of [...target.children]) if (child !== kept) child.remove();
    const at = nodes.indexOf(kept);
    for (const node of nodes.slice(0, at)) target.insertBefore(node, kept);
    target.append(...nodes.slice(at + 1));
  }

  const placeSoon = () => { if (placing) return; placing = globalThis.requestAnimationFrame?.(() => { placing = null; place(); }) ?? null; if (placing == null) place(); };
  window.addEventListener('resize', placeSoon);
  window.addEventListener('ku:kick-placed', placeSoon);
  try { if (typeof ResizeObserver === 'function' && byId('send_form')) new ResizeObserver(placeSoon).observe(byId('send_form')); } catch { /* the columns are placed at every draw anyway */ }

  function renderCast(node) {
    // the faces stand right above the input field, under the chat
    const anchor = byId('send_form') ?? byId('chat');
    let bar = byId(IDS.cast);
    if (!node || !anchor?.parentElement) { bar?.remove(); return; }
    if (!bar) { bar = el('div'); bar.id = IDS.cast; }
    if (bar.nextElementSibling !== anchor) anchor.parentElement.insertBefore(bar, anchor);
    bar.replaceChildren(node);
  }

  function renderColumn(id, nodes) {
    const column = byId(id);
    if (!nodes?.length) { column?.remove(); return; }
    const target = column ?? ensureBody(id, 'ku-hud-column');
    target.replaceChildren(...nodes);
  }

  /** The strip under the dock: built once, placed by placeDock (hidden until it has a place). */
  function renderModes(nodes) {
    const strip = byId(IDS.modes);
    if (!nodes?.length) { strip?.remove(); return; }
    let target = strip;
    if (!target) { target = ensureBody(IDS.modes, 'ku-modes'); target.style.visibility = 'hidden'; }
    target.replaceChildren(...nodes);
  }

  /** The popover stands at the given point, kept inside the window. */
  let popKeep = null;
  function renderPopover(node, at, title) {
    let pop = byId(IDS.pop);
    if (!node) { popKeep?.disconnect?.(); popKeep = null; pop?.remove(); return; }
    if (!pop) { pop = el('div', 'ku-win ku-pop'); pop.id = IDS.pop; document.body.append(pop); bind?.(pop); }
    const head = el('div', 'ku-win-head');
    const close = el('button', 'ku-win-close', '✕');
    close.type = 'button';
    close.title = 'Закрыть';
    close.setAttribute('aria-label', 'Закрыть окно');
    close.addEventListener('click', () => onClosePopover?.());
    head.append(el('b', 'ku-win-title', title || ''), close);
    const body = el('div', 'ku-win-body');
    body.append(node);
    pop.replaceChildren(head, body);
    // the page inside unfolds after it is put in (it grows for a moment), so the place is kept inside the window at every size
    const point = { x: at?.x ?? 80, y: at?.y ?? 80 };
    const keep = () => {
      // the strip of the page buttons under the input stays free: the window ends above it
      const floor = window.innerHeight - 76;
      pop.style.maxHeight = `${Math.max(160, floor - 6)}px`;
      const width = pop.offsetWidth || 320;
      const height = pop.offsetHeight || 200;
      pop.style.left = `${Math.max(6, Math.min(window.innerWidth - width - 6, point.x))}px`;
      pop.style.top = `${Math.max(6, Math.min(floor - height, point.y))}px`;
    };
    keep();
    popKeep?.disconnect?.();
    try {
      if (typeof ResizeObserver === 'function') { popKeep = new ResizeObserver(keep); popKeep.observe(pop); popKeep.observe(body); }
    } catch { popKeep = null; }
  }

  /** The chronicle window: opened and closed only by the book; she can drag it by the head and stretch it by the corner. */
  function renderBook({ open, body, title }) {
    let book = byId(IDS.book);
    if (!open || !body) { book?.remove(); return; }
    if (!book) {
      const geometry = readGeometry();
      book = el('div', 'ku-win ku-book');
      book.id = IDS.book;
      Object.assign(book.style, { left: `${geometry.left}px`, top: `${geometry.top}px`, width: `${geometry.width}px`, height: `${geometry.height}px` });
      const head = el('div', 'ku-win-head ku-book-head');
      head.append(el('b', 'ku-win-title', title || '📖 Хроника'), el('span', 'ku-book-hint', 'закроется, когда снова нажмёшь на книжечку'));
      const content = el('div', 'ku-win-body ku-book-body');
      book.append(head, content);
      document.body.append(book);
      bind?.(book);
      const save = () => {
        try { localStorage.setItem(BOOK_KEY, JSON.stringify({ left: book.offsetLeft, top: book.offsetTop, width: book.offsetWidth, height: book.offsetHeight })); } catch { /* the place is not worth an error */ }
      };
      let drag = null;
      head.addEventListener('pointerdown', event => { drag = { x: event.clientX - book.offsetLeft, y: event.clientY - book.offsetTop }; head.setPointerCapture?.(event.pointerId); });
      head.addEventListener('pointermove', event => {
        if (!drag) return;
        book.style.left = `${Math.max(0, Math.min(window.innerWidth - 80, event.clientX - drag.x))}px`;
        book.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, event.clientY - drag.y))}px`;
      });
      head.addEventListener('pointerup', () => { if (drag) { drag = null; save(); } });
      try { if (typeof ResizeObserver === 'function') new ResizeObserver(save).observe(book); } catch { /* size is kept at the next move */ }
    }
    const content = book.querySelector('.ku-book-body');
    // typing in the window is never interrupted by a redraw: the new page is put in when the field is let go
    // (only a field she types in: a ticked box or a pressed button keeps the focus too, and then the window never showed what she pressed)
    if (content.contains(document.activeElement) && document.activeElement !== content && document.activeElement.matches?.('textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"])')) return;
    const scroll = content.scrollTop;
    content.replaceChildren(body);
    content.scrollTop = scroll;
  }

  const onOutside = event => {
    const pop = byId(IDS.pop);
    if (!pop || !(event.target instanceof Element)) return;
    if (pop.contains(event.target) || event.target.closest('[data-ku-menu]') || event.target.closest('[data-ku-action="dir-pop-others"]')) return;
    onClosePopover?.();
  };
  document.addEventListener('pointerdown', onOutside, true);
  const onEscape = event => { if (event.key === 'Escape' && byId(IDS.pop)) onClosePopover?.(); };
  document.addEventListener('keydown', onEscape, true);

  function removeAll() {
    for (const id of Object.values(IDS)) byId(id)?.remove();
  }

  return {
    render({ show, cast, left, right, dock, modes, popover, popAt, popTitle, book }) {
      if (!show) { removeAll(); return; }
      renderCast(cast);
      renderColumn(IDS.left, left);
      renderColumn(IDS.right, right);
      renderModes(modes);
      renderDock(dock);
      renderPopover(popover, popAt, popTitle);
      renderBook(book ?? { open: false });
      place();
      placeSoon();
    },
    unmount() {
      window.removeEventListener('resize', placeSoon);
      window.removeEventListener('ku:kick-placed', placeSoon);
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onEscape, true);
      removeAll();
    },
  };
}
