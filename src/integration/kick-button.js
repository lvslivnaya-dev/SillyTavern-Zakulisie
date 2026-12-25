/**
 * The column of one-shot buttons left of the input field, icons only: «🤬 Обматюкать» (with a window for a word of her own),
 * «📍 Расставь по местам», «⏭ Продвинь сцену», «не повторяйся» (a struck-through word), «🎬 Он сам» (a choice of who makes the first move)
 * and «📏 Длина» (how the length limit of the preset is changed). Everything pressed is armed for ONE next generation
 * (a reply, a swipe, a regeneration); index.js releases it afterwards. The nodes live in SillyTavern's DOM; all text is set with textContent.
 */
import { LENGTH_MODES, ONE_SHOTS } from '../core/turn-extras.js';

const COLUMN_ID = 'ku-kick';
const NOTE_ID = 'ku-kick-note';
const STATUS_ID = 'ku-kick-status';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function fillSelect(select, first, options, value) {
  select.replaceChildren();
  select.append(new Option(first, ''));
  for (const [id, label] of options) select.append(new Option(label, id));
  select.value = options.some(([id]) => id === value) ? value : '';
}

/**
 * onToggle(id) flips a button; onHero(id) / onLength(id) choose from the lists ('' clears); onNote(text) keeps her own words for «Обматюкать»;
 * heroOptions() gives [[id, name], ...] of whoever is on stage right now.
 * update({ show, armed: Set, hero, length, note }) draws the state.
 */
export function mountOneShots({ onToggle, onHero, onLength, onNote, onForget, heroOptions }) {
  const options = () => { try { return heroOptions?.() ?? []; } catch { return []; } };
  let last = { hero: '', length: '', note: '' };
  let armedNow = new Set();

  // ---- the column stands outside the input form, on its left, level with its bottom edge
  let placing = null;
  function place() {
    const column = document.getElementById(COLUMN_ID);
    const form = document.getElementById('send_form');
    if (!column || !form) return;
    const box = form.getBoundingClientRect();
    const hidden = box.width === 0 || box.height === 0;
    column.style.visibility = hidden ? 'hidden' : 'visible';
    if (hidden) return;
    column.style.maxHeight = `${Math.round(box.height)}px`;
    const width = column.offsetWidth || 36;
    column.style.left = `${Math.max(4, box.left - width - 6)}px`;
    column.style.bottom = `${Math.max(4, window.innerHeight - box.bottom + 2)}px`;
    // the dock stands left of this column and may have been placed before it appeared (overlay-hud.js)
    window.dispatchEvent(new window.CustomEvent('ku:kick-placed'));
  }
  /** The small plate over the input field: what is armed right now, each chip takes its own button back. */
  function placeStatus(repeat = false) {
    const plate = document.getElementById(STATUS_ID);
    const form = document.getElementById('send_form');
    if (!plate || !form) return;
    const box = form.getBoundingClientRect();
    const hidden = box.width === 0 || box.height === 0;
    plate.style.visibility = hidden ? 'hidden' : 'visible';
    if (hidden) return;
    plate.style.left = `${Math.max(4, box.left)}px`;
    plate.style.maxWidth = `${Math.max(160, box.width)}px`;
    // the faces of the heroes stand right above the field: the plate goes above them, not over them
    let top = box.top;
    try {
      const cast = document.getElementById('ku-cast')?.getBoundingClientRect();
      if (cast && cast.height > 0 && cast.top < top) top = cast.top;
    } catch { /* then it stands over the field, as before */ }
    plate.style.bottom = `${Math.max(4, window.innerHeight - top + 6)}px`;
    // the faces are put in a moment later than the plate: once more on the next frame
    if (!repeat) globalThis.requestAnimationFrame?.(() => placeStatus(true));
  }
  function drawStatus({ armed, hero, length }) {
    const chips = [];
    for (const shot of ONE_SHOTS) if (armed.has(shot.id)) chips.push({ text: shot.label, hold: Boolean(shot.hold), release: () => onToggle(shot.id) });
    if (hero) chips.push({ text: `🎬 Он сам: ${options().find(([id]) => id === hero)?.[1] ?? ''}`.trim(), hold: false, release: () => onHero('') });
    const mode = LENGTH_MODES.find(item => item.id === length);
    if (mode) chips.push({ text: `📏 ${mode.label}`, hold: false, release: () => onLength('') });
    let plate = document.getElementById(STATUS_ID);
    if (!chips.length) { plate?.remove(); return; }
    if (!plate) { plate = node('div', 'ku-kick-status'); plate.id = STATUS_ID; plate.setAttribute('role', 'status'); document.body.append(plate); }
    plate.replaceChildren(node('span', 'ku-kick-status-head', 'Взведено:'));
    for (const chip of chips) {
      const button = node('button', `ku-kick-chip${chip.hold ? ' hold' : ''}`, chip.hold ? `${chip.text} · держится` : `${chip.text} · на один ответ`);
      button.type = 'button';
      button.title = 'Снять';
      button.addEventListener('click', () => { try { chip.release(); } catch (error) { console.warn('[Zakulisie] A shot could not be released.', error); } });
      plate.append(button);
    }
    placeStatus();
  }
  const placeSoon = () => { if (placing) return; placing = globalThis.requestAnimationFrame?.(() => { placing = null; place(); }) ?? null; if (placing == null) place(); };
  window.addEventListener('resize', placeSoon);
  const onResizeStatus = () => placeStatus();
  window.addEventListener('resize', onResizeStatus);

  // ---- the window for her own words to the reprimand
  const noteWindow = () => document.getElementById(NOTE_ID);
  function closeNote() { noteWindow()?.remove(); }
  function openNote(anchor) {
    closeNote();
    const win = node('div', 'ku-win ku-kick-note');
    win.id = NOTE_ID;
    const head = node('div', 'ku-win-head');
    const close = node('button', 'ku-win-close', '✕');
    close.type = 'button';
    close.title = 'Закрыть окно (выговор остаётся взведённым)';
    close.addEventListener('click', closeNote);
    head.append(node('b', 'ku-win-title', '🤬 Обматюкать'), close);
    const body = node('div', 'ku-win-body');
    body.append(node('p', 'ku-win-hint', 'В следующий ответ модель получит жёсткое «перечитай прошлый ответ, ничего не меняй». Если хочешь, скажи, что именно не так: это уйдёт вместе с выговором.'));
    const field = node('textarea');
    field.rows = 4;
    field.maxLength = 500;
    field.placeholder = 'Например: Санзу стоял наверху, а ты поставил его вплотную; карамель стала тарталеткой.';
    field.value = last.note;
    field.setAttribute('aria-label', 'Что именно не так');
    field.addEventListener('input', () => { last.note = field.value; onNote?.(field.value); });
    const row = node('div', 'ku-win-row');
    const release = node('button', 'ku-win-btn', 'Снять выговор');
    release.type = 'button';
    release.addEventListener('click', () => { closeNote(); last.note = ''; onNote?.(''); if (armedNow.has('kick')) onToggle('kick'); });
    const done = node('button', 'ku-win-btn primary', 'Готово');
    done.type = 'button';
    done.addEventListener('click', closeNote);
    row.append(release, done);
    body.append(field, row);
    win.append(head, body);
    document.body.append(win);
    const box = anchor.getBoundingClientRect();
    const width = win.offsetWidth || 340;
    const height = win.offsetHeight || 230;
    win.style.left = `${Math.max(6, Math.min(window.innerWidth - width - 6, box.right + 10))}px`;
    win.style.top = `${Math.max(6, Math.min(window.innerHeight - height - 6, box.bottom - height))}px`;
    field.focus();
  }
  const onOutside = event => {
    const win = noteWindow();
    if (!win || !(event.target instanceof Element)) return;
    if (win.contains(event.target) || event.target.closest(`#${COLUMN_ID} [data-shot="kick"]`)) return;
    closeNote();
  };
  const onEscape = event => { if (event.key === 'Escape' && noteWindow()) closeNote(); };
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onEscape, true);

  function icon(shot) {
    return shot.icon === 'struck' ? node('span', 'ku-struck', 'Аб') : node('span', 'ku-shot-ico', shot.icon);
  }

  function pick(kind, glyph, title) {
    const wrap = node('div', 'ku-hud-btn ku-shot-pick');
    wrap.dataset.pickWrap = kind;
    wrap.title = title;
    const select = node('select');
    select.dataset.pick = kind;
    select.setAttribute('aria-label', title);
    wrap.append(node('span', 'ku-shot-ico', glyph), select);
    return { wrap, select };
  }

  function build() {
    const column = node('div', 'ku-hud-column');
    column.id = COLUMN_ID;
    const makeShot = shot => {
      const button = node('button', `ku-hud-btn ku-shot${shot.hold ? ' ku-shot-hold' : ''}`);
      button.type = 'button';
      button.dataset.shot = shot.id;
      button.title = shot.hold ? `${shot.title}\n\nДержится включённой, пока не нажмёшь ещё раз.` : `${shot.title}\n\nДействует на один следующий ответ.`;
      button.setAttribute('aria-label', shot.label.replace(/^\S+\s/, ''));
      button.setAttribute('aria-pressed', 'false');
      button.append(icon(shot));
      button.addEventListener('click', () => {
        if (shot.id !== 'kick') { onToggle(shot.id); return; }
        // the reprimand: armed by the click and the window opens for her own words; pressed again it shows or hides the window
        if (!armedNow.has('kick')) { onToggle('kick'); openNote(button); } else if (noteWindow()) closeNote(); else openNote(button);
      });
      return button;
    };
    for (const shot of ONE_SHOTS) if (!shot.hold) column.append(makeShot(shot));
    const hero = pick('hero', '🎬', 'Он сам: кто в следующем ответе делает первый шаг сам, а не только реагирует.');
    hero.select.addEventListener('mousedown', () => fillSelect(hero.select, 'Никто', options(), last.hero));
    hero.select.addEventListener('change', () => onHero(hero.select.value));
    const length = pick('length', '📏', 'Длина: один ответ с другим пределом длины. Число токенов из пресета умножается, минимум снимается; сам пресет не меняется.');
    fillSelect(length.select, 'По пресету', LENGTH_MODES.map(mode => [mode.id, mode.label]), '');
    length.select.addEventListener('change', () => onLength(length.select.value));
    column.append(hero.wrap, length.wrap);
    // not a switch: one press clears what the earlier swipes left behind (the frame and the rest stay)
    const forget = node('button', 'ku-hud-btn ku-shot ku-shot-forget');
    forget.type = 'button';
    forget.title = 'Забыть прошлые попытки: стирает то, что записалось с прошлых свайпов и перегенераций. Кадр, планы, сцена, записи и текущие ответы остаются.';
    forget.setAttribute('aria-label', 'Забыть прошлые попытки');
    forget.append(node('span', 'ku-shot-ico', '🧹'));
    forget.addEventListener('click', () => onForget?.());
    column.append(forget);
    // below the line: what stays switched on until it is pressed again
    const held = ONE_SHOTS.filter(shot => shot.hold);
    if (held.length) { column.append(node('div', 'ku-shot-sep')); for (const shot of held) column.append(makeShot(shot)); }
    return column;
  }

  const remove = () => { document.getElementById(COLUMN_ID)?.remove(); document.getElementById(STATUS_ID)?.remove(); closeNote(); };

  return {
    update({ show = false, armed = new Set(), hero = '', length = '', note = '' } = {}) {
      if (!show || !document.getElementById('send_form')) { remove(); return; }
      let column = document.getElementById(COLUMN_ID);
      if (!column) { column = build(); document.body.append(column); }
      last = { hero, length, note };
      armedNow = new Set(armed);
      for (const button of column.querySelectorAll('button[data-shot]')) {
        const on = armed.has(button.dataset.shot);
        button.classList.toggle('on', on);
        button.classList.toggle('ku-shot-armed', on);
        button.setAttribute('aria-pressed', String(on));
      }
      const heroSelect = column.querySelector('select[data-pick="hero"]');
      fillSelect(heroSelect, 'Никто', options(), hero);
      const heroWrap = heroSelect.parentElement;
      heroWrap.classList.toggle('on', Boolean(heroSelect.value));
      heroWrap.classList.toggle('ku-shot-armed', Boolean(heroSelect.value));
      heroWrap.title = heroSelect.value ? `Он сам: первый шаг в следующем ответе делает ${heroSelect.selectedOptions[0]?.textContent ?? ''}` : heroWrap.title;
      const lengthSelect = column.querySelector('select[data-pick="length"]');
      lengthSelect.value = LENGTH_MODES.some(mode => mode.id === length) ? length : '';
      const lengthWrap = lengthSelect.parentElement;
      lengthWrap.classList.toggle('on', Boolean(lengthSelect.value));
      lengthWrap.classList.toggle('ku-shot-armed', Boolean(lengthSelect.value));
      column.classList.toggle('ku-kick-armed', armed.size > 0 || Boolean(hero) || Boolean(length));
      drawStatus({ armed: armedNow, hero, length });
      place();
      placeSoon();
    },
    unmount() {
      window.removeEventListener('resize', placeSoon);
      window.removeEventListener('resize', onResizeStatus);
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onEscape, true);
      remove();
    },
  };
}
