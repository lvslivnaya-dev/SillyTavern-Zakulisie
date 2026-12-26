/**
 * Two buttons of the drawer, «Между ними» (pairs and companies) and «Канон» (heroes and the world),
 * and one tab of «Отношения» with all three pages.
 * «Пары»: the living card of a pair or company (now, habits, course, hooks, tensions, what was).
 * «Герои»: the facts that came out in the story, each with its own list of those who know it.
 * Also draws the plaque «after the chapter» with a tick for every change. textContent only.
 */
import { cardOf, groupKey, milestonesOf, WORLD_KINDS } from '../core/between.js';
import { BOND_KINDS, standingOf } from '../core/standing.js';
import { TASTE_AWARE, TASTE_KINDS, listTastes, tasteKey } from '../core/tastes.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(label, className, onClick, title = '') {
  const element = node('button', `ku-lg-btn ${className}`.trim(), label);
  element.type = 'button';
  if (title) element.title = title;
  element.addEventListener('click', event => { event.preventDefault(); onClick(); });
  return element;
}

const TEMPOS = [['slow', 'медленно'], ['normal', 'обычно'], ['fast', 'быстро']];
const STATUS = { forming: 'складывается', broken: 'нарушено' };
const NEXT_STATUS = { '': 'forming', forming: 'broken', broken: '' };

/** Rows of the list and the search; the drawer and the window both read it. */
const LIST_STYLE = `.ku-btw-row{display:flex;min-width:0;border:1px solid color-mix(in srgb,var(--SmartThemeQuoteColor,#c66) 40%,transparent);border-left:3px solid var(--SmartThemeQuoteColor,#c66);border-radius:8px;flex:none}
.ku-btw-row button{font:inherit;color:inherit;background:transparent;border:0;margin:0;cursor:pointer;width:auto}
.ku-btw-row .ku-btw-open{flex:1 1 auto;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:1px;text-align:left;padding:6px 8px}
.ku-btw-open>*{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ku-btw-row .ku-btw-side{padding:0 7px;opacity:.45}.ku-btw-row .ku-btw-side:hover,.ku-btw-row .ku-btw-side.on{opacity:1}
.ku-btw-back{font-weight:700;font-size:.95em!important;padding:5px 14px!important;border-width:2px!important}
.ku-btw-list{display:flex;flex-direction:column;gap:4px}
.ku-btw-fold{display:flex;justify-content:space-between;width:100%;margin:4px 0 0;padding:2px 0 3px;font:inherit;font-weight:700;color:inherit;background:transparent;border:0;border-bottom:1px solid color-mix(in srgb,var(--SmartThemeQuoteColor,#c66) 45%,transparent);cursor:pointer}
.ku-bc{display:flex;flex-direction:column;min-width:0;border:1px solid color-mix(in srgb,var(--SmartThemeBodyColor,#ccc) 16%,transparent);border-radius:14px;overflow:hidden;background:color-mix(in srgb,var(--SmartThemeBodyColor,#ccc) 5%,transparent)}
.ku-bc.top{border-color:var(--SmartThemeQuoteColor,#c66)}.ku-bc.stage{box-shadow:inset 3px 0 0 var(--SmartThemeQuoteColor,#c66)}
.ku-bc-main{display:flex;align-items:stretch;min-width:0}
.ku-bc button{font:inherit;color:inherit;background:transparent;border:0;margin:0;cursor:pointer;width:auto}
.ku-bc-face{position:relative;flex:0 0 104px;height:86px;overflow:hidden;background:color-mix(in srgb,var(--SmartThemeBodyColor,#ccc) 10%,transparent)}
.ku-bc-face.tall{flex:none;width:100%;height:120px;border-radius:12px}
.ku-cc{display:flex;gap:10px;align-items:flex-start}.ku-cc>.ku-bc-face{border-radius:12px}.ku-cc-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:8px}
.ku-bc-slice{position:absolute;top:0;bottom:0;overflow:hidden}
.ku-bc-slice img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.ku-bc-letter{position:absolute;inset:0;display:grid;place-items:center;font-size:1.6em;font-weight:700;opacity:.7;background:color-mix(in srgb,var(--SmartThemeQuoteColor,#c66) 22%,transparent)}
.ku-bc-more{position:absolute;right:4px;bottom:3px;padding:0 6px;border-radius:9px;font-size:.78em;background:color-mix(in srgb,var(--SmartThemeBlurTintColor,#222) 80%,transparent)}
.ku-bc .ku-bc-open{flex:1 1 auto;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);align-content:center;gap:2px;text-align:left;padding:8px 10px}
.ku-bc-open>*{overflow:hidden;text-overflow:ellipsis}.ku-bc-open b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ku-bc-open .ku-lg-note{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal}
.ku-bc-tools{display:flex;flex-direction:column;justify-content:center;padding:0 4px}
.ku-bc-tools button{padding:2px 6px!important;opacity:.45}.ku-bc-tools button:hover,.ku-bc-tools button.on{opacity:1}
.ku-bc-tune{display:grid;gap:6px;padding:8px 10px 10px;border-top:1px dashed color-mix(in srgb,var(--SmartThemeBodyColor,#ccc) 25%,transparent)}
.ku-bc-tune label{display:grid;grid-template-columns:5.5em minmax(0,1fr);align-items:center;gap:8px;font-size:.88em}.ku-bc-tune input[type=range]{width:100%;margin:0}
.ku-bc-tune .ku-lg-acts{gap:5px}
.ku-bc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}`;

const FOLD_KEY = 'zakulisie-between-folds';
function readFolds() { try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY)) ?? []); } catch { return new Set(); } }

/** The same page inside the big window, where the drawer's stylesheet does not reach. */
const WINDOW_STYLE = `.ku-bw{display:grid;gap:8px;max-width:760px}.ku-bw .ku-lg-card{display:grid;gap:6px;padding:10px 12px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-inset)}
.ku-bw .ku-lg-acts,.ku-bw .ku-lg-head{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.ku-bw .ku-lg-btn{font:inherit;color:inherit;background:transparent;border:1px solid var(--rs-line);border-radius:8px;padding:3px 10px;cursor:pointer}
.ku-bw .ku-lg-main{border-color:var(--rs-accent);color:var(--rs-accent)}.ku-bw .ku-lg-note{font-size:12px;color:var(--rs-muted)}.ku-bw .ku-lg-badge,.ku-bw .ku-lg-who{font-size:11px;border:1px solid var(--rs-line);border-radius:999px;padding:0 8px}
.ku-bw .ku-lg-title{font-weight:700;margin-top:6px}.ku-bw .closed{opacity:.55}.ku-bw textarea,.ku-bw input,.ku-bw select{width:100%;box-sizing:border-box}`;

/**
 * @param deps { panes, rerender(), view() → { enabled, state, present: Set, personaId, review, bonds, cards: Map(entityId → cardId) },
 *   call(op, payload), chatKey(), openStudio(), notify(text, danger) }
 */
export function createBetween({ panes, rerender, view, call, chatKey, openStudio, openTemplates, notify }) {
  const ui = { tab: 'pairs', canon: 'open', mode: '', key: '', who: new Set(), text: '', edit: '', drafts: {}, adding: false, more: false, search: '', folded: readFolds(), kind: 'place', everyone: true };
  ui.faceEdit = '';
  ui.faceWho = '';
  ui.heights = {};
  ui.setPick = {};
  let lastChat = '';
  let windowBox = null;

  const redraw = () => { rerender(); if (windowBox?.isConnected) renderInto(windowBox, 'window'); };

  let lastContainer = null;
  /** Scroll positions of the container and everything above it, by depth: a redraw rebuilds the page and would throw the reader to the top. */
  const scrollChain = () => {
    const chain = [];
    for (let element = lastContainer; element; element = element.parentElement) chain.push(element);
    return chain;
  };
  const keepScroll = () => {
    const saved = scrollChain().map(element => element.scrollTop);
    return () => scrollChain().forEach((element, index) => { if (saved[index] && element.scrollTop !== saved[index]) element.scrollTop = saved[index]; });
  };

  const redrawKeep = () => { const restore = keepScroll(); redraw(); restore(); };

  async function run(op, payload, done) {
    const restore = keepScroll();
    try {
      await call(op, payload);
      if (done) notify?.(done);
      return true;
    } catch (error) { notify?.(error?.message || String(error), true); return false; } finally { redraw(); restore(); }
  }

  const nameOf = (data, id) => data.state.entities?.[id]?.name ?? id;
  // the persona always stands first; the stored key is sorted by ids and means nothing by its order
  const members = (data, key) => key.split('|').sort((left, right) => Number(right === data.personaId) - Number(left === data.personaId));
  const label = (data, key) => members(data, key).map(id => nameOf(data, id)).join(' · ');
  const shortLabel = (data, key) => {
    const ids = members(data, key);
    return ids.length > 3 ? `${ids.length} чел.: ${ids.map(id => nameOf(data, id)).join(', ')}` : label(data, key);
  };

  /* ------------------------------------------------ faces: the heroes of a pair cut on the slant */

  const FACE_KEY = 'zakulisie-between-faces';
  const faceSettings = () => { try { return JSON.parse(localStorage.getItem(FACE_KEY)) ?? {}; } catch { return {}; } };
  function saveFace(key, patch) {
    const all = faceSettings();
    all[key] = { ...(all[key] ?? {}), ...patch };
    try { localStorage.setItem(FACE_KEY, JSON.stringify(all)); } catch { /* the taste just will not survive a reload */ }
  }
  const portraitOf = (data, id) => data.portraits?.[id] ?? data.state.entities?.[id]?.avatar ?? '';

  /** The faces of the pair (up to four) as slices cut on the slant; her own shift, zoom and slope of every pair are remembered. */
  function faceStrip(data, key, tall = false) {
    const ids = members(data, key);
    const set = faceSettings()[key] ?? {};
    const slant = Number.isFinite(set.slant) ? Math.max(0, Math.min(40, set.slant)) : 16;
    const shown = (set.flip ? [...ids.slice(0, 4)].reverse() : ids.slice(0, 4));
    const count = shown.length;
    const box = node('div', `ku-bc-face${tall ? ' tall' : ''}`);
    box.dataset.key = key;
    const cut = index => (index <= 0 ? [0, 0] : index >= count ? [100, 100] : [(index * 100) / count + slant / 2, (index * 100) / count - slant / 2]);
    const gap = 0.8;
    shown.forEach((id, index) => {
      const [top0, bottom0] = cut(index);
      const [top1, bottom1] = cut(index + 1);
      const topLeft = index ? top0 + gap : top0;
      const bottomLeft = index ? bottom0 + gap : bottom0;
      const topRight = index < count - 1 ? top1 - gap : top1;
      const bottomRight = index < count - 1 ? bottom1 - gap : bottom1;
      const left = Math.min(topLeft, bottomLeft);
      const width = Math.max(topRight, bottomRight) - left;
      const local = value => ((value - left) / width * 100).toFixed(2);
      const slice = node('div', 'ku-bc-slice');
      slice.title = nameOf(data, id);
      Object.assign(slice.style, { left: `${left}%`, width: `${width}%`, clipPath: `polygon(${local(topLeft)}% 0, ${local(topRight)}% 0, ${local(bottomRight)}% 100%, ${local(bottomLeft)}% 100%)` });
      const url = portraitOf(data, id);
      const mine = set.who?.[id] ?? {};
      if (url) {
        const picture = node('img');
        picture.src = url;
        picture.alt = '';
        picture.draggable = false;
        const x = Number.isFinite(mine.x) ? mine.x : 50;
        const y = Number.isFinite(mine.y) ? mine.y : 20;
        const zoom = Number.isFinite(mine.zoom) ? mine.zoom : 100;
        Object.assign(picture.style, { objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, transform: `scale(${zoom / 100})` });
        slice.append(picture);
      } else slice.append(node('span', 'ku-bc-letter', (nameOf(data, id) || '?').slice(0, 1).toUpperCase()));
      box.append(slice);
    });
    if (ids.length > 4) box.append(node('span', 'ku-bc-more', `+${ids.length - 4}`));
    return box;
  }

  const refreshFace = (data, key) => {
    for (const old of document.querySelectorAll('.ku-bc-face')) if (old.dataset.key === key) old.replaceWith(faceStrip(data, key, old.classList.contains('tall')));
  };

  /** The sliders under a card: where the face of each hero sits in its slice, how big it is, how steep the cut is. */
  function faceTuner(data, key) {
    const set = faceSettings()[key] ?? {};
    const ids = members(data, key).slice(0, 4);
    const chosen = ids.includes(ui.faceWho) ? ui.faceWho : ids[0];
    const wrap = node('div', 'ku-bc-tune');
    wrap.append(row(...ids.map(id => { const pick = button(nameOf(data, id), id === chosen ? 'ku-lg-main' : '', () => { ui.faceWho = id; redraw(); }); pick.setAttribute('aria-pressed', String(id === chosen)); return pick; })));
    const slider = (text, min, max, value, onInput) => {
      const label = node('label');
      const range = node('input');
      range.type = 'range';
      range.min = String(min);
      range.max = String(max);
      range.value = String(value);
      range.addEventListener('input', () => { onInput(Number(range.value)); refreshFace(data, key); });
      label.append(node('span', 'ku-lg-note', text), range);
      return label;
    };
    const mine = () => (faceSettings()[key]?.who?.[chosen] ?? {});
    const setMine = patch => saveFace(key, { who: { ...(faceSettings()[key]?.who ?? {}), [chosen]: { ...mine(), ...patch } } });
    wrap.append(
      slider('Влево–вправо', 0, 100, Number.isFinite(mine().x) ? mine().x : 50, value => setMine({ x: value })),
      slider('Вверх–вниз', 0, 100, Number.isFinite(mine().y) ? mine().y : 20, value => setMine({ y: value })),
      slider('Крупнее', 100, 300, Number.isFinite(mine().zoom) ? mine().zoom : 100, value => setMine({ zoom: value })),
      slider('Наклон среза', 0, 40, Number.isFinite(set.slant) ? set.slant : 16, value => saveFace(key, { slant: value })),
      row(button('⇄ Поменять местами', '', () => { saveFace(key, { flip: !faceSettings()[key]?.flip }); redraw(); }, 'Первый станет последним'),
        button('Сбросить', '', () => { const all = faceSettings(); delete all[key]; try { localStorage.setItem(FACE_KEY, JSON.stringify(all)); } catch { /* nothing to keep */ } redraw(); }, 'Вернуть лица как были')));
    return wrap;
  }

  function searchBox(page) {
    const field = node('input', 'text_pole ku-lg-input');
    field.type = 'search';
    field.value = ui.search;
    field.placeholder = 'Поиск по именам и тексту';
    field.dataset.kuField = 'btw-search';
    field.setAttribute('aria-label', field.placeholder);
    field.addEventListener('input', () => { ui.search = field.value; filter(page); });
    return field;
  }

  /** Hides what does not match, without redrawing: the typing keeps its place. A search opens the folded sections. */
  function filter(page) {
    const words = ui.search.trim().toLowerCase();
    for (const item of page.querySelectorAll('[data-find]')) item.style.display = !words || item.dataset.find.includes(words) ? '' : 'none';
    for (const list of page.querySelectorAll('.ku-btw-section')) {
      const rows = [...list.querySelectorAll('[data-find]')];
      list.style.display = words && !rows.some(item => item.style.display !== 'none') ? 'none' : '';
      list.querySelector('.ku-btw-list').style.display = words || !ui.folded.has(list.dataset.fold) ? '' : 'none';
    }
  }

  /** Every fact of the chat, by shelf: habits of pairs, and what came out. */
  function items(data) {
    return Object.entries(data.state.ui?.headcanons ?? {})
      .filter(([key]) => key.split('|').every(id => data.state.entities?.[id]))
      .flatMap(([key, entry]) => (entry.items ?? []).map(item => ({ key, item })));
  }

  function input(field, value, placeholder, rows = 0) {
    const element = node(rows ? 'textarea' : 'input', 'text_pole ku-lg-input');
    if (rows) element.rows = rows; else element.type = 'text';
    element.value = ui.drafts[field] ?? value;
    element.placeholder = placeholder;
    element.dataset.kuField = `btw-${field}`;
    element.setAttribute('aria-label', placeholder);
    element.addEventListener('input', () => { ui.drafts[field] = element.value; });
    // the field grows with the text; a height she stretched by its corner is kept when the page is drawn again, and the text never gets shorter than it
    if (rows) {
      if (ui.heights[field]) element.style.height = ui.heights[field];
      const fit = () => {
        if (!element.isConnected || !element.scrollHeight) return;
        const stretched = Number.parseFloat(ui.heights[field]) || 0;
        element.style.height = 'auto';
        const need = element.scrollHeight + 2;
        element.style.height = `${Math.max(need, stretched)}px`;
      };
      element.addEventListener('input', fit);
      element.addEventListener('pointerup', () => { if (element.style.height) ui.heights[field] = element.style.height; });
      (globalThis.requestAnimationFrame ?? setTimeout)(fit);
    }
    return element;
  }

  const taken = field => { const value = String(ui.drafts[field] ?? '').trim(); delete ui.drafts[field]; return value; };

  function selectOf(options, current, onPick, title) {
    const select = node('select', 'text_pole');
    select.title = title;
    select.setAttribute('aria-label', title);
    for (const [id, name] of Object.entries(options)) { const option = node('option', null, name); option.value = id; select.append(option); }
    select.value = current;
    select.addEventListener('change', () => onPick(select.value));
    return select;
  }

  function row(...children) {
    const element = node('div', 'ku-lg-acts');
    element.append(...children.filter(Boolean));
    return element;
  }

  function box(title, ...children) {
    const element = node('div', 'ku-lg-card');
    if (title) element.append(node('div', 'ku-lg-title', title));
    element.append(...children.filter(Boolean));
    return element;
  }

  function peopleToggles(data, chosen, onToggle) {
    return row(...Object.values(data.state.entities ?? {}).map(entity => {
      const on = chosen.has(entity.id);
      const toggle = button(entity.name, on ? 'ku-lg-main' : '', () => { onToggle(entity.id, !on); redraw(); });
      toggle.setAttribute('aria-pressed', String(on));
      return toggle;
    }));
  }

  /* ------------------------------------------------ wants: what each hero is after right now */

  function renderWants(data, page) {
    page.append(node('div', 'ku-lg-note', 'Чего герой хочет сейчас: одна живая цель. Пока он на сцене, модель получает её и сама двигает историю: ведёт разговор, делает ход, ищет случай. Персоны здесь нет: её цели твои.'));
    const heroes = Object.values(data.state.entities ?? {}).filter(entity => entity.id !== data.personaId)
      .sort((left, right) => Number(data.present.has(right.id)) - Number(data.present.has(left.id)));
    if (!heroes.length) { page.append(node('div', 'ku-lg-note', 'Героев пока нет.')); return; }
    for (const hero of heroes) {
      const now = data.state.ui?.wants?.[hero.id]?.text ?? '';
      page.append(box(`${hero.name}${data.present.has(hero.id) ? ' · на сцене' : ''}`,
        input(`want-${hero.id}`, now, 'Например: добиться прощения, выведать, что скрывает Рин'),
        row(button(now ? 'Сохранить' : '＋ Записать', 'ku-lg-main', () => run('onWant', { id: hero.id, text: ui.drafts[`want-${hero.id}`] ?? now })),
          now ? button('Убрать', 'ku-lg-del', () => { delete ui.drafts[`want-${hero.id}`]; run('onWant', { id: hero.id, text: '' }); }) : null)));
    }
  }

  /* ------------------------------------------------ tastes: likes, dislikes and the flat «no» of a person, a pair or a company */

  const NEXT_AWARE = { known: 'hidden', hidden: 'unknown', unknown: 'known' };
  const NEXT_KIND = { like: 'dislike', dislike: 'limit', limit: 'like' };

  function renderTastes(data, page) {
    const chosen = [...ui.who].filter(id => data.state.entities?.[id]);
    page.append(node('div', 'ku-lg-note', 'Что нравится, не нравится и недопустимо. Выберите одного человека, пару или компанию. Модель видит это в любой сцене, где они вместе, и это одна из причин, почему может завязаться близость.'));
    page.append(peopleToggles(data, ui.who, (id, on) => { if (on) ui.who.add(id); else ui.who.delete(id); }));
    if (openTemplates) page.append(row(button('⚙ Шаблоны', '', () => openTemplates('tastes'), 'Свои наборы вкусов и варианты кубика близости')));
    if (!chosen.length) {
      const all = listTastes(data.state);
      page.append(box(`Уже записано · ${all.length}`, ...(all.length ? all.map(subject => button(`${subject.label} · ${subject.items.length}`, '', () => { ui.who = new Set(subject.ids); redraw(); })) : [node('div', 'ku-lg-note', 'Пока пусто.')])));
      return;
    }
    const key = tasteKey(chosen);
    const names = chosen.map(id => nameOf(data, id)).join(' & ');
    const mine = (data.state.ui?.tastes?.[key]?.items ?? []);
    for (const [kind, title] of Object.entries(TASTE_KINDS)) {
      const list = mine.filter(item => item.kind === kind);
      page.append(box(`${names}: ${title} · ${list.length}`, ...list.map(item => {
        const element = node('div', 'ku-rc-fact' + (item.enabled === false ? ' closed' : ''));
        element.append(node('div', 'ku-lg-text', item.text), row(
          button(TASTE_AWARE[item.aware ?? 'known'], 'ku-lg-badge', () => run('onTaste', { action: 'set', key, id: item.id, aware: NEXT_AWARE[item.aware ?? 'known'] }), 'Знает ли человек это о себе; нажмите, чтобы сменить'),
          button('↻ ' + TASTE_KINDS[NEXT_KIND[kind]], '', () => run('onTaste', { action: 'set', key, id: item.id, kind: NEXT_KIND[kind] }), 'Перенести в другой список'),
          button(item.enabled === false ? '○ выкл' : '● вкл', '', () => run('onTaste', { action: 'toggle', key, id: item.id }), 'Не отправлять модели, но хранить'),
          button('🗑', 'ku-lg-del', () => run('onTaste', { action: 'remove', key, id: item.id })),
        ));
        return element;
      })));
    }
    ui.tasteKind ??= 'like';
    ui.tasteAware ??= 'known';
    const kindRows = () => [
      row(...Object.entries(TASTE_KINDS).map(([id, name]) => button(name, ui.tasteKind === id ? 'ku-lg-main' : '', () => { ui.tasteKind = id; redrawKeep(); }))),
      row(...Object.entries(TASTE_AWARE).map(([id, name]) => button(name, ui.tasteAware === id ? 'ku-lg-main' : '', () => { ui.tasteAware = id; redrawKeep(); }))),
    ];
    page.append(box('Добавить',
      input('taste', '', 'Например: когда его держат за запястья'),
      ...kindRows(),
      row(button('＋ Добавить', 'ku-lg-main', () => { const text = taken('taste'); if (text) run('onTaste', { action: 'add', key, text, kind: ui.tasteKind, aware: ui.tasteAware }); }))));
    const seen = new Set(mine.map(item => String(item.text).replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU')));
    const done = set => set.items.length > 0 && set.items.every(item => seen.has(String(item.text).replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU')));
    const allSets = data.tasteSets ?? [];
    const sets = allSets.filter(set => !done(set));
    page.append(box(`Шаблоны вкусов · ${sets.length}${allSets.length > sets.length ? ` (уже вставлено: ${allSets.length - sets.length})` : ''}`,
      node('div', 'ku-lg-note', 'У каждого шаблона свой выбор: вид и знание, потом «Применить»; вставленный шаблон из списка уходит. Набор вкусов под именем, не привязанный к чату: сохраните его с выбранного героя или пары и вставьте кому угодно, в том числе в другом чате. Уже записанное не затрается.'),
      ...sets.map(set => {
        const element = node('div', 'ku-rc-fact');
        const pick = (ui.setPick[set.id] ??= { kind: 'like', aware: 'known' });
        element.append(node('div', 'ku-lg-text', set.items.length === 1 ? set.items[0].text : `Набор «${set.name}» · ${set.items.length}`), ...(set.items.length > 1 ? [node('div', 'ku-lg-note', set.items.map(item => item.text).join('; '))] : []), row(
          selectOf(TASTE_KINDS, pick.kind, id => { pick.kind = id; }, 'Вид'),
          selectOf(TASTE_AWARE, pick.aware, id => { pick.aware = id; }, 'Знает ли о себе'),
          button('Применить к: ' + names, 'ku-lg-main', () => run('onTaste', { action: 'applySet', key, id: set.id, kind: pick.kind, aware: pick.aware }, 'Вкусы добавлены.'), set.items.map(item => item.text).join('; ')),
          button('🗑', 'ku-lg-del', () => run('onTaste', { action: 'removeSet', id: set.id }))));
        return element;
      }),
      mine.length ? input('tasteSet', '', 'Имя шаблона, например «Покорный»') : null,
      mine.length ? row(button('Сохранить вкусы: ' + names, '', () => { const name = taken('tasteSet'); if (name) run('onTaste', { action: 'saveSet', key, name }, 'Шаблон сохранён.'); })) : null));
  }

  /* ------------------------------------------------ standing: a changed name, dating, marriage */

  function renderStanding(data, page) {
    page.append(node('div', 'ku-lg-note', 'Что поменялось по ходу игры. Новое имя или фамилия: модель начнёт звать героя так, а старое запомнит. Статусы (встречается, женат, замужем…): можно несколько, они видны модели, когда один из двоих на сцене.'));
    const heroes = Object.values(data.state.entities ?? {})
      .sort((left, right) => Number(right.id === data.personaId) - Number(left.id === data.personaId) || Number(data.present.has(right.id)) - Number(data.present.has(left.id)));
    if (!heroes.length) { page.append(node('div', 'ku-lg-note', 'Героев пока нет.')); return; }
    if (!heroes.some(hero => hero.id === ui.stHero)) ui.stHero = heroes[0].id;
    page.append(row(...heroes.map(hero => button(hero.name, ui.stHero === hero.id ? 'ku-lg-main' : '', () => { ui.stHero = hero.id; ui.stWith = ''; redraw(); }))));
    const hero = data.state.entities[ui.stHero];
    const mine = standingOf(data.state, hero.id);

    page.append(box(`Имя · ${hero.name}`,
      ...mine.names.map(item => node('div', 'ku-lg-text', `${item.was} → ${item.now}${item.day ? ` · день ${item.day}` : ''}${item.why ? ` · ${item.why}` : ''}`)),
      input('st-name', '', 'Новое имя или фамилия целиком, например: Анна Петрова'),
      input('st-why', '', 'Почему (можно пусто): вышла замуж, взяла псевдоним'),
      row(button('Сменить имя', 'ku-lg-main', () => { const name = taken('st-name'); if (name) run('onStanding', { action: 'rename', entityId: hero.id, name, why: taken('st-why') }); }, 'Старое имя останется как другое, модель будет звать по-новому'))));

    page.append(box(`Статусы · ${hero.name} · ${mine.bonds.length}`,
      ...mine.bonds.map(bond => {
        const element = node('div', 'ku-rc-fact' + (bond.enabled === false ? ' closed' : ''));
        element.append(node('div', 'ku-lg-text', `${hero.name} ${bond.label} ${bond.other}${bond.since ? ` · с дня ${bond.since}` : ''}`));
        if (bond.side === 'a') {
          const kinds = Object.keys(BOND_KINDS);
          const nextKind = kinds[(kinds.indexOf(bond.kind) + 1) % kinds.length];
          element.append(row(
            button('↻ ' + BOND_KINDS[nextKind].ru, '', () => run('onStanding', { action: 'set', id: bond.id, kind: nextKind }), 'Сменить статус на следующий'),
            button(bond.enabled === false ? '○ выкл' : '● вкл', '', () => run('onStanding', { action: 'toggle', id: bond.id }), 'Не отправлять модели, но хранить'),
            button('🗑', 'ku-lg-del', () => run('onStanding', { action: 'remove', id: bond.id }))));
        } else element.append(node('div', 'ku-lg-note', 'Записано со стороны другого героя.'));
        return element;
      })));

    ui.stKind ??= 'dating';
    const others = heroes.filter(one => one.id !== hero.id);
    page.append(box('Добавить статус',
      row(...Object.entries(BOND_KINDS).map(([id, kind]) => button(kind.ru, ui.stKind === id ? 'ku-lg-main' : '', () => { ui.stKind = id; redraw(); }))),
      row(...others.map(one => button(one.name, ui.stWith === one.id ? 'ku-lg-main' : '', () => { ui.stWith = ui.stWith === one.id ? '' : one.id; redraw(); }))),
      input('st-other', '', 'Или имя того, кого нет среди героев'),
      row(button(`＋ ${hero.name} ${BOND_KINDS[ui.stKind].ru} …`, 'ku-lg-main', () => {
        const free = taken('st-other');
        run('onStanding', { action: 'add', a: hero.id, b: free ? '' : ui.stWith, bName: free, kind: ui.stKind });
      }, 'Можно записать несколько разных статусов подряд'))));
  }

  /* ------------------------------------------------ the list of pairs */

  function keysOf(data) {
    const keys = new Set(Object.keys(data.state.ui?.between ?? {}));
    for (const { key, item } of items(data)) if (item.shelf !== 'open' && key.includes('|')) keys.add(key);
    for (const line of Object.values(data.state.relationships ?? {})) {
      if (line.factors?.length || line.tensions?.length || Object.values(line.scales ?? {}).some(value => Math.abs(value) >= 10)) keys.add([line.from, line.to].sort().join('|'));
    }
    return [...keys].filter(key => key.split('|').every(id => data.state.entities?.[id]));
  }

  function renderList(data, page) {
    const all = items(data);
    const onStage = key => key.split('|').filter(id => id !== data.personaId).some(id => data.present.has(id));
    const keys = keysOf(data);
    const top = (data.state.ui?.betweenTop ?? []).filter(key => key.split('|').every(id => data.state.entities?.[id]));
    const habits = key => all.filter(entry => entry.key === key && entry.item.shelf !== 'open' && entry.item.enabled !== false);
    const filled = key => Number(Boolean(cardOf(data.state, key).now || habits(key).length));
    const order = list => list.sort((left, right) => Number(onStage(right)) - Number(onStage(left)) || filled(right) - filled(left) || label(data, left).localeCompare(label(data, right), 'ru'));

    const rowOf = (key, isTop) => {
      const card = cardOf(data.state, key);
      const preview = card.now || habits(key).at(-1)?.item.text || '';
      const meta = [onStage(key) ? '● на сцене' : '', habits(key).length ? `заведено ${habits(key).length}` : '', card.hooks.length ? `зацепок ${card.hooks.length}` : ''].filter(Boolean).join(' · ');
      const element = node('div', `ku-bc${isTop || top.includes(key) ? ' top' : ''}${onStage(key) ? ' stage' : ''}`);
      element.dataset.find = [label(data, key), preview, card.course, ...habits(key).map(entry => entry.item.text)].join(' ').toLowerCase();
      const main = node('div', 'ku-bc-main');
      const open = node('button', 'ku-bc-open');
      open.type = 'button';
      open.title = label(data, key);
      open.append(node('b', null, shortLabel(data, key)), ...(preview ? [node('span', 'ku-lg-note', preview)] : [node('span', 'ku-lg-note', 'пока без записей')]), ...(meta ? [node('span', 'ku-lg-note', meta)] : []));
      open.addEventListener('click', () => { ui.key = key; ui.edit = ''; ui.drafts = {}; redraw(); });
      const tools = node('div', 'ku-bc-tools');
      const side = (icon, title, onClick, on = false) => {
        const tool = node('button', on ? 'on' : '', icon);
        tool.type = 'button';
        tool.title = title;
        tool.setAttribute('aria-label', title);
        tool.addEventListener('click', onClick);
        return tool;
      };
      if (isTop && top.indexOf(key) > 0) tools.append(side('↑', 'Выше', () => run('onBetweenTop', { key, move: 'up' })));
      tools.append(side('📌', top.includes(key) ? 'Убрать из главных' : 'Наверх, в главные', () => run('onBetweenTop', { key, move: 'toggle' }), top.includes(key)),
        side('🖼', 'Поправить лица: сдвиг, размер, наклон среза', () => { ui.faceEdit = ui.faceEdit === key ? '' : key; redraw(); }, ui.faceEdit === key));
      main.append(faceStrip(data, key), open, tools);
      element.append(main);
      if (ui.faceEdit === key) element.append(faceTuner(data, key));
      return element;
    };

    const section = (id, title, list, isTop = false) => {
      if (!list.length) return;
      const element = node('div', 'ku-btw-section');
      element.dataset.fold = id;
      const head = node('button', 'ku-btw-fold');
      head.type = 'button';
      head.setAttribute('aria-expanded', String(!ui.folded.has(id)));
      head.append(node('span', null, `${ui.folded.has(id) ? '▸' : '▾'} ${title}`), node('span', 'ku-lg-note', list.length));
      head.addEventListener('click', () => {
        if (ui.folded.has(id)) ui.folded.delete(id); else ui.folded.add(id);
        try { localStorage.setItem(FOLD_KEY, JSON.stringify([...ui.folded])); } catch { /* the fold just will not survive a reload */ }
        redraw();
      });
      const rows = node('div', 'ku-btw-list ku-bc-grid');
      rows.append(...list.map(key => rowOf(key, isTop)));
      element.append(head, rows);
      page.append(element);
    };

    if (keys.length) page.append(searchBox(page));
    const rest = keys.filter(key => !top.includes(key));
    const pairs = rest.filter(key => key.split('|').length === 2);
    section('top', 'Главные', top, true);
    section('persona', 'С персоной', order(pairs.filter(key => key.split('|').includes(data.personaId))));
    section('heroes', 'Между героями', order(pairs.filter(key => !key.split('|').includes(data.personaId))));
    section('groups', 'Компании', order(rest.filter(key => key.split('|').length > 2)));
    if (!keys.length) page.append(node('div', 'ku-lg-note', 'Пока пусто. Карточки появятся сами, или добавьте пару.'));
    const add = box('', button(ui.adding ? '▾ Пара или компания' : '＋ Пара или компания', 'ku-lg-fold', () => { ui.adding = !ui.adding; ui.who.clear(); redraw(); }));
    if (ui.adding) {
      add.append(peopleToggles(data, ui.who, (id, on) => { if (on) ui.who.add(id); else ui.who.delete(id); }), row(button('Открыть', 'ku-lg-main', () => {
        if (ui.who.size < 2) { notify?.('Отметьте двоих или больше.', true); return; }
        ui.key = groupKey([...ui.who]); ui.adding = false; redraw();
      })));
    }
    page.append(add);
    filter(page);
  }

  /* ------------------------------------------------ the world: places, rules, reputation */

  function renderWorld(data, page) {
    const notes = data.state.ui?.worldNotes ?? [];
    const places = node('datalist');
    places.id = 'ku-btw-places';
    places.append(...(data.places ?? []).map(name => { const option = node('option'); option.value = name; return option; }));
    const about = input('about', '', 'О чём: корабль, комната, команда…');
    about.setAttribute('list', places.id);
    page.append(box('Что изменилось в мире',
      row(...Object.entries(WORLD_KINDS).map(([id, name]) => button(name, ui.kind === id ? 'ku-lg-main' : '', () => { ui.kind = id; redraw(); }))),
      about, places,
      input('world', '', 'Например: в трюме теперь оранжерея', 2),
      row(node('span', 'ku-lg-note', 'Знают:'), button('все', ui.everyone ? 'ku-lg-main' : '', () => { ui.everyone = true; ui.who.clear(); redraw(); }), button('не все', ui.everyone ? '' : 'ku-lg-main', () => { ui.everyone = false; redraw(); })),
      ui.everyone ? null : peopleToggles(data, ui.who, (id, on) => { if (on) ui.who.add(id); else ui.who.delete(id); }),
      row(button('＋ Добавить', 'ku-lg-main', async () => {
        const text = String(ui.drafts.world ?? '').trim();
        if (!text) { notify?.('Напишите, что изменилось.', true); return; }
        if (await run('onWorldNote', { text, about: String(ui.drafts.about ?? ''), kind: ui.kind, knowers: ui.everyone ? [] : [...ui.who] })) { delete ui.drafts.world; delete ui.drafts.about; ui.who.clear(); redraw(); }
      }))));
    if (notes.length) page.append(searchBox(page));
    for (const note of [...notes].reverse()) {
      const change = patch => run('onWorldNote', { id: note.id, ...patch });
      const editing = ui.edit === note.id;
      const sure = ui.edit === `del-${note.id}`;
      const known = (note.knowers ?? []).filter(id => data.state.entities[id]).map(id => nameOf(data, id)).join(', ');
      const card = box('',
        node('div', 'ku-lg-note', [WORLD_KINDS[note.kind], note.about, known ? `знают: ${known}` : ''].filter(Boolean).join(' · ')),
        editing ? input(note.id, note.text, 'Текст', 2) : node('div', 'ku-lg-text', note.text),
        row(
          editing ? button('Сохранить', 'ku-lg-main', () => { ui.edit = ''; change({ text: taken(note.id) }); }) : button('✎', '', () => { ui.edit = note.id; redraw(); }, 'Изменить'),
          button(note.pinned ? '📌' : '📍', '', () => change({ pinned: !note.pinned }), 'Важное: уходит модели первым'),
          button(note.enabled === false ? '○' : '●', '', () => change({ enabled: note.enabled === false }), 'Выключить или включить'),
          button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
            if (!sure) { ui.edit = `del-${note.id}`; redraw(); return; }
            ui.edit = ''; change({ remove: true });
          }, 'Удалить'),
        ));
      if (note.enabled === false) card.classList.add('closed');
      card.dataset.find = `${note.about} ${note.text} ${WORLD_KINDS[note.kind]}`.toLowerCase();
      page.append(card);
    }
    if (!notes.length) page.append(node('div', 'ku-lg-note', 'Сюда — перемены мест, правила и репутация. Модель получает их как более новые, чем карточки; сами карточки не меняются.'));
    filter(page);
  }

  /* ------------------------------------------------ one card */

  function textField(data, key, field, title, value, placeholder) {
    const editing = ui.edit === field;
    const save = () => { ui.edit = ''; run('onBetweenCard', { key, patch: { [field]: taken(field) } }); };
    return box(title, editing ? input(field, value, placeholder, 3) : node('div', value ? 'ku-lg-text' : 'ku-lg-note', value || placeholder),
      row(editing ? button('Сохранить', 'ku-lg-main', save) : button('✎', '', () => { ui.edit = field; delete ui.drafts[field]; redraw(); }, 'Изменить')));
  }

  function factRow(data, { key, item }, { habit = false } = {}) {
    const element = node('div', `ku-rc-fact${item.enabled === false ? ' closed' : ''}`);
    const change = patch => run('onUpdateHeadcanon', { key, id: item.id, ...patch });
    const editing = ui.edit === item.id;
    element.append(editing ? input(item.id, item.text, 'Текст', 2) : node('div', 'ku-lg-text', `${item.hidden ? '🔒 ' : ''}${item.text}`));
    if (!habit) {
      const knowers = item.knowers ?? [];
      element.append(node('div', 'ku-lg-note', knowers.length ? `знают: ${knowers.filter(id => data.state.entities[id]).map(id => nameOf(data, id)).join(', ')}` : 'пока никто не знает'));
    }
    const sure = ui.edit === `del-${item.id}`;
    const acts = row(
      editing ? button('Сохранить', 'ku-lg-main', () => { ui.edit = ''; change({ text: taken(item.id) }); }) : button('✎', '', () => { ui.edit = item.id; redraw(); }, 'Изменить текст'),
      habit ? button(STATUS[item.status] ?? 'заведено', item.status ? 'ku-lg-main' : '', () => change({ status: NEXT_STATUS[item.status ?? ''] }), 'Заведено → складывается → нарушено') : null,
      habit ? null : button('кто знает', '', () => { ui.edit = ui.edit === `who-${item.id}` ? '' : `who-${item.id}`; redraw(); }),
      habit ? null : button(item.hidden ? '🔒' : '🔓', '', () => change({ hidden: !item.hidden }), 'Намеренно скрывает: модель знает, что это тайна'),
      button(item.pinned ? '📌' : '📍', '', () => change({ pinned: !item.pinned }), 'Закрепить: отправлять всегда, когда знающий на сцене'),
      button(item.enabled === false ? '○' : '●', '', () => change({ enabled: item.enabled === false }), 'Выключить или включить'),
      button(habit ? '→ открылось' : '→ заведено', '', () => change({ shelf: habit ? 'open' : 'habit' }), 'Переложить на другую полку'),
      button('→ в мир', '', () => run('onHeadcanonToWorld', { key, id: item.id }, 'Переложено в «Мир»'), 'Это про место, корабль, правила или репутацию'),
      !habit && key.split('|').every(id => data.cards.has(id)) ? button('в карточку навсегда', '', () => run('onFactForever', { key, id: item.id }, 'Теперь это будет во всех чатах с этой карточкой'), 'Сама карточка не переписывается: факт хранится рядом с ней') : null,
      button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
        if (!sure) { ui.edit = `del-${item.id}`; redraw(); return; }
        ui.edit = ''; run('onRemoveHeadcanon', { key, id: item.id });
      }, 'Удалить'),
    );
    element.append(acts);
    if (!habit && ui.edit === `who-${item.id}`) {
      const chosen = new Set(item.knowers ?? []);
      element.append(peopleToggles(data, chosen, (id, on) => { if (on) chosen.add(id); else chosen.delete(id); change({ knowers: [...chosen] }); }),
        row(button('Все свои', '', () => change({ knowers: Object.keys(data.state.entities) })), button('Никто', '', () => change({ knowers: [] }))));
    }
    return element;
  }

  function tensionsOf(data, ids) {
    const inside = list => (list ?? []).every(id => ids.includes(id)) && (list ?? []).length > 1;
    const shared = (data.state.records?.tensions ?? []).filter(item => inside(item.participantIds)).map(item => ({ item, owner: { kind: 'tension', shared: true, itemId: item.id } }));
    const lines = Object.values(data.state.relationships ?? {}).filter(line => ids.length === 2 && ids.includes(line.from) && ids.includes(line.to))
      .flatMap(line => (line.tensions ?? []).map(item => ({ item, owner: { kind: 'tension', shared: false, relationshipId: line.id, itemId: item.id } })));
    return [...shared, ...lines];
  }

  function renderCard(data, page) {
    const key = ui.key;
    const ids = key.split('|');
    const card = cardOf(data.state, key);
    page.append(row(button('‹ Все пары', 'ku-lg-main ku-btw-back', () => { ui.key = ''; ui.edit = ''; redraw(); }), node('b', null, label(data, key))));
    page.append(faceStrip(data, key, true));
    page.append(textField(data, key, 'now', 'Сейчас', card.now, 'Как у них обстоят дела: пару строк'));

    const habits = items(data).filter(entry => entry.key === key && entry.item.shelf !== 'open');
    const shown = ui.more ? habits : habits.slice(-5);
    page.append(box(`Заведено · ${habits.length}`, ...shown.map(entry => factRow(data, entry, { habit: true })),
      habits.length > 5 ? button(ui.more ? 'свернуть' : `ещё ${habits.length - 5}`, 'ku-lg-fold', () => { ui.more = !ui.more; redraw(); }) : null,
      input('habit', '', 'Новая привычка, шутка, негласное правило'),
      row(button('＋ Добавить', '', () => { const text = taken('habit'); if (text) run('onAddFact', { ids, text }); }))));

    const course = textField(data, key, 'course', 'Куда идёт', card.course, 'Ваше направление, например: пусть влюбится, но долго не признаётся');
    course.append(row(node('span', 'ku-lg-note', 'Темп:'), ...TEMPOS.map(([id, name]) => button(name, card.tempo === id ? 'ku-lg-main' : '', () => run('onBetweenCard', { key, patch: { tempo: id } })))));
    course.append(input('avoid', card.avoid, '⛔ Только не это'), row(button('Записать запрет', '', () => run('onBetweenCard', { key, patch: { avoid: taken('avoid') } }))));
    page.append(course);

    const hooks = card.hooks.map(hook => {
      const element = node('div', 'ku-rc-fact');
      element.append(node('div', 'ku-lg-text', `✦ ${hook.text}`), row(
        button('▶ сейчас', 'ku-lg-main', () => run('onRecallRecord', { text: hook.text }, 'Случится в следующем ответе')),
        button(hook.pinned ? '📌' : '📍', '', () => run('onBetweenCard', { key, pinHook: hook.id }), 'Закреплённую не заменит новая'),
        button('сыграла', '', () => run('onBetweenCard', { key, playHook: hook.id }), 'Уходит в «Было»'),
        button('🗑', 'ku-lg-del', () => run('onBetweenCard', { key, removeHook: hook.id })),
      ));
      return element;
    });
    page.append(box('Зацепки', ...hooks, input('hook', '', 'Своя: «Соуя видит, как она плачет»'), row(
      button('＋ своя', '', () => { const text = taken('hook'); if (text) run('onBetweenCard', { key, addHook: text }); }),
      button('🎲 придумать', '', () => { notify?.('Придумываю зацепки…'); run('onBetweenHooks', { key }); }, 'Модель предложит зацепки под ваше «Куда идёт»'),
    )));

    const open = tensionsOf(data, ids).map(({ item, owner }) => {
      const element = node('div', `ku-rc-fact${item.disabled ? ' closed' : ''}`);
      element.append(node('div', 'ku-lg-text', `⚡ ${item.text}`), row(
        button(item.disabled ? 'вернуть' : 'разрешилось', '', () => run('onToggleRecord', { ...owner, disabled: !item.disabled })),
        button('🗑', 'ku-lg-del', () => run('onRemoveRecord', owner)),
      ));
      return element;
    });
    page.append(box('Не решено', ...open, input('tension', '', 'Что висит между ними'), row(button('＋ Добавить', '', () => {
      const text = taken('tension');
      if (text) run('onAddTension', { participantIds: ids, knownBy: ids, text, intensity: 3 });
    }))));

    const was = [...milestonesOf(data.state, key).map(event => ({ text: `🔖 ${event.text}` })), ...card.past];
    page.append(box(`Было · ${was.length}`,
      node('div', 'ku-lg-note', 'Общее прошлое: ситуация или воспоминание, которое с ними правда случилось. Модель знает о нём, когда они вместе в сцене.'),
      ...was.map(entry => row(node('span', 'ku-lg-text', entry.text), entry.id ? button('🗑', 'ku-lg-del', () => run('onBetweenCard', { key, removePast: entry.id })) : null)),
      input('past', '', 'Например: в детстве вместе сбежали из приюта', 2),
      row(button('＋ Добавить', '', () => {
        const text = taken('past');
        if (text) run('onBetweenCard', { key, addPast: text });
      }))));
  }

  /* ------------------------------------------------ what came out */

  function renderOpen(data, page) {
    const add = box('Новый факт', input('fact', '', 'Например: она любит баблти', 2), node('div', 'ku-lg-note', 'О ком это? По умолчанию знает только тот, о ком факт.'),
      peopleToggles(data, ui.who, (id, on) => { if (on) ui.who.add(id); else ui.who.delete(id); }),
      row(button('＋ Добавить', 'ku-lg-main', async () => {
        const text = String(ui.drafts.fact ?? '').trim();
        if (!text || !ui.who.size) { notify?.('Напишите факт и отметьте, о ком он.', true); return; }
        if (await run('onAddFact', { ids: [...ui.who], text, shelf: 'open' })) { delete ui.drafts.fact; ui.who.clear(); redraw(); }
      })));
    page.append(add);
    const facts = items(data).filter(entry => entry.item.shelf === 'open');
    if (facts.length) page.append(searchBox(page));
    // «Канон» is about heroes: one card for each hero, with every fact that touches them. A fact about several people stands under each of them
    // and says with whom (the pairs and companies live in «Между ними»).
    const heroes = [...new Set(facts.flatMap(entry => members(data, entry.key)))];
    for (const hero of heroes) {
      const own = facts.filter(entry => members(data, entry.key).includes(hero));
      const card = box('', node('div', 'ku-cc'));
      const wrap = card.querySelector('.ku-cc');
      const main = node('div', 'ku-cc-main');
      main.append(node('div', 'ku-lg-title', label(data, hero)));
      for (const entry of own) {
        const others = members(data, entry.key).filter(id => id !== hero);
        if (others.length) main.append(node('div', 'ku-lg-note', 'вместе с: ' + others.map(id => label(data, id)).join(', ')));
        main.append(factRow(data, entry));
      }
      wrap.append(faceStrip(data, hero), main);
      card.dataset.find = [label(data, hero), ...own.map(entry => entry.item.text)].join(' ').toLowerCase();
      page.append(card);
    }
    filter(page);
    if (!facts.length) page.append(node('div', 'ku-lg-note', 'Пока ничего не открылось. Карточки героев эти факты не меняют и живут только в этом чате.'));
    if (data.bonds.length) {
      page.append(box('Во всех чатах с этими карточками', ...data.bonds.map(bond => row(
        node('span', 'ku-lg-text', `${bond.names}: ${bond.text}`), button('🗑', 'ku-lg-del', () => run('onBondRemove', { id: bond.id }))))));
    }
  }

  /* ------------------------------------------------ what the latest posts changed */

  function reviewBox(data) {
    const review = data.review;
    if (!review?.changes?.length) return null;
    const element = box('💞 Между ними кое-что изменилось');
    for (const change of review.changes) {
      const line = node('label', 'ku-lg-acts');
      line.style.cssText = 'display:flex;gap:6px;align-items:flex-start;flex-wrap:nowrap';
      const tick = node('input');
      tick.type = 'checkbox';
      tick.checked = change.on;
      tick.style.width = 'auto';
      tick.addEventListener('change', () => { change.on = tick.checked; });
      line.append(tick, node('span', 'ku-lg-badge', change.tag), node('span', 'ku-lg-text', change.label));
      element.append(line);
    }
    element.append(row(
      button('Принять отмеченное', 'ku-lg-main', () => run('onBetweenApply', { ids: review.changes.filter(change => change.on).map(change => change.id) }, 'Записано')),
      button('Не сейчас', '', () => run('onBetweenDismiss', {})),
    ));
    return element;
  }

  /** «Что устарело?»: what the model thinks the story has left behind; every note has its own choice. */
  const STALE_TAGS = { hook: 'зацепка', tension: 'не решено', fact: 'факт', habit: 'привычка', world: 'мир' };
  function staleBox(data) {
    const stale = data.stale;
    if (!stale?.items?.length) return null;
    const signature = stale.items.map(item => item.id).join();
    if (ui.staleFor !== signature) { ui.staleFor = signature; ui.stale = {}; }
    const element = box(`🧹 Что устарело · ${stale.items.length} из ${stale.checked ?? stale.items.length}`,
      node('div', 'ku-lg-note', 'Модель прошла по записям и считает эти ушедшими вперёд, остальные актуальны. Выбери, что сделать с каждой: «отключить» можно вернуть позже, «удалить» насовсем.'));
    for (const item of stale.items) {
      const chosen = ui.stale[item.id] ?? item.action;
      const options = [['keep', 'Оставить'], item.kind === 'hook' ? ['played', 'В «Было»'] : ['off', 'Отключить'], ['remove', 'Удалить']];
      const line = node('div', 'ku-rc-fact');
      line.append(
        row(node('span', 'ku-lg-badge', STALE_TAGS[item.kind] ?? item.kind), node('span', 'ku-lg-badge', item.verdict === 'done' ? 'уже сыграло' : 'устарело'), item.who ? node('b', null, item.who) : null),
        node('div', 'ku-lg-text', item.text),
        item.why ? node('div', 'ku-lg-note', item.why) : null,
        row(...options.map(([id, name]) => button(name, chosen === id ? (id === 'remove' ? 'ku-lg-main ku-lg-del' : 'ku-lg-main') : '', () => { ui.stale[item.id] = id; redraw(); }))),
      );
      element.append(line);
    }
    element.append(row(
      button('Применить выбранное', 'ku-lg-main', () => { const choices = Object.fromEntries(stale.items.map(item => [item.id, ui.stale[item.id] ?? item.action])); ui.stale = {}; run('onStaleApply', { choices }, 'Записи обновлены'); }),
      button('Закрыть', '', () => { ui.stale = {}; run('onStaleDismiss', {}); }),
    ));
    return element;
  }

  function everyPicker(data) {
    const line = node('label', 'ku-lg-acts');
    const input = node('input');
    input.type = 'number';
    input.min = '0';
    input.max = '200';
    input.step = '1';
    input.value = String(data.every ?? 5);
    input.title = 'Любое число от 1 до 200; 0 — только по кнопке «Что изменилось?»';
    input.style.cssText = 'width:70px;margin:0';
    input.addEventListener('change', () => run('onBetweenEvery', { every: input.value.trim() === '' ? NaN : Number(input.value) }));
    line.append(node('span', 'ku-lg-note', 'Предлагать перемены каждые'), input, node('span', 'ku-lg-note', 'постов (0 — только по кнопке)'));
    return line;
  }

  /** mode: 'pairs' — «Между ними», 'canon' — «Канон», 'window' — all three together. */
  function renderPage(data, page, mode) {
    const chat = String(chatKey?.() ?? '');
    if (chat !== lastChat) { lastChat = chat; ui.key = ''; ui.edit = ''; ui.drafts = {}; ui.who.clear(); ui.search = ''; }
    const review = reviewBox(data);
    if (review) page.append(review);
    const stale = staleBox(data);
    if (stale) page.append(stale);
    if (ui.mode !== mode) { ui.mode = mode; ui.search = ''; ui.who.clear(); ui.edit = ''; }
    const shown = mode === 'pairs' ? 'pairs' : mode === 'canon' ? ui.canon : ui.tab;
    const all = { pairs: 'Пары', open: 'Герои', world: 'Мир', tastes: 'Вкусы', wants: 'Цели', standing: 'Статусы' };
    const offered = mode === 'pairs' ? [] : mode === 'canon' ? ['open', 'world', 'tastes', 'wants', 'standing'] : Object.keys(all);
    const tabs = row(...offered.map(id => button(all[id], shown === id ? 'ku-lg-main' : '', () => { if (mode === 'canon') ui.canon = id; else ui.tab = id; ui.who.clear(); ui.search = ''; ui.edit = ''; redraw(); })),
      button('Что изменилось?', '', () => { notify?.('Смотрю, что изменилось…'); run('onBetweenReview', {}); }, 'Пройти по последним постам прямо сейчас'),
      button('🧹 Что устарело?', '', () => { notify?.('Сверяю записи с историей…'); run('onStaleCheck', {}); }, 'Модель сверит зацепки, «не решено», факты, привычки и перемены в мире с хроникой и последними постами и покажет те, что история уже оставила позади'));
    page.append(tabs);
    if (shown !== 'tastes' && shown !== 'wants' && shown !== 'standing') page.append(everyPicker(data));
    if (shown === 'standing') renderStanding(data, page);
    else if (shown === 'wants') renderWants(data, page);
    else if (shown === 'tastes') renderTastes(data, page);
    else if (shown === 'world') renderWorld(data, page);
    else if (shown === 'open') renderOpen(data, page);
    else if (ui.key && ui.key.split('|').every(id => data.state.entities?.[id])) renderCard(data, page);
    else renderList(data, page);
  }

  function renderInto(container, mode = 'pairs') {
    const inWindow = mode === 'window';
    lastContainer = container;
    container.replaceChildren();
    const page = node('div', inWindow ? 'ku-bw' : 'ku-lg-page ku-rc-page');
    if (inWindow) { windowBox = container; container.append(node('style', null, WINDOW_STYLE)); }
    else if (openStudio) page.append(row(button('В окне ▸', '', () => openStudio(), 'Те же карточки в большом окне')));
    container.append(node('style', null, LIST_STYLE), page);
    let data = null;
    try { data = view(); } catch (error) { console.error('[Kulisy] «Между ними» could not be read.', error); }
    if (!data?.enabled) { page.append(node('div', 'ku-lg-note', 'Закулисье выключено.')); return; }
    renderPage(data, page, mode);
  }

  panes.set('records', {
    id: 'records', icon: '💞', name: 'Между ними', head: 'Между ними', title: 'Пары и компании: как у них сейчас, что заведено, куда идёт',
    render: container => renderInto(container),
    value: () => {
      try { const data = view(); return data?.review?.changes?.length ? 'перемены' : String(data?.enabled ? keysOf(data).length : ''); } catch { return ''; }
    },
  });

  panes.set('canon', {
    id: 'canon', icon: '📖', name: 'Канон', head: 'Канон', title: 'Что стало правдой в этой истории: факты о героях и перемены в мире',
    render: container => renderInto(container, 'canon'),
    value: () => {
      try { const data = view(); return data?.enabled ? String(items(data).filter(entry => entry.item.shelf === 'open').length + (data.state.ui?.worldNotes ?? []).length) : ''; } catch { return ''; }
    },
  });

  return {
    renderWindow: container => renderInto(container, 'window'),
    /** The plaque under the last reply while a review waits for her answer. */
    renderPlaque() {
      for (const old of document.querySelectorAll('#chat .ku-between-plaque')) old.remove();
      let data = null;
      try { data = view(); } catch { return; }
      const review = data?.enabled && data.review?.changes?.length;
      const recap = data?.enabled && data.recap?.length;
      const block = review || recap ? [...document.querySelectorAll('#chat .mes .mes_block')].at(-1) : null;
      if (!block) return;
      const plaque = node('div', 'ku-between-plaque ku-lg-page');
      if (recap) {
        const card = box('📖 В прошлый раз', ...data.recap.map(part => { const line = node('div', 'ku-lg-text'); line.append(node('b', null, `${part.title}: `), document.createTextNode(part.text)); return line; }),
          row(button('Понятно', 'ku-lg-main', () => run('onRecapDismiss', {}))));
        plaque.append(card);
      }
      if (review) plaque.append(reviewBox(data));
      block.append(plaque);
    },
    dispose: () => { panes.delete('records'); panes.delete('canon'); },
  };
}
