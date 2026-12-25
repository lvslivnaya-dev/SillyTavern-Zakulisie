/**
 * «Хроника» in the right drawer: the summaries of the scenes, chapters and arcs as the chronicle writes them,
 * with everything the page of the window can do: run now, pin, edit, unfold, delete, compress the ticked ones,
 * rebuild a stale one, clear the refusals. A summary that appears while the drawer is open is marked «новое».
 * Cards wear the colours of the theme (style.css, .ku-lg-*). textContent only.
 */

import { createChronicleBook } from './chronicle-book.js';
import { createChronicleWindow } from './chronicle-window.js';
import { createArcSplitWindow } from './arc-split-window.js';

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

const LEVELS = ['Сцена', 'Глава', 'Арка'];
const VIEW_KEY = 'ku-chronicle-view';
/** How long a new summary keeps its mark. */
const FRESH_MS = 120_000;

/**
 * @param deps { panes, rerender(),
 *   get() → { config, stats, chronicle: { summaries }, refused: [id], running } | null   (onChronicleGet),
 *   call(op, payload) → promise   (the callbacks of the chronicle: onChroniclePin, onChronicleEdit, …),
 *   chatKey() → string, nextText(stats) → string, openSettings(), notify(text, danger) }
 * @returns {() => void} the way to take the pane away
 */
export function registerChroniclePane({ panes, rerender, get, call, chatKey, nextText, openSettings, notify, hooks = {} }) {
  const book = createChronicleBook({ get, call, notify, changed: () => rerender() });
  const chapterWindow = createChronicleWindow({ call, notify, changed: () => { range.from = ''; range.to = ''; picked.clear(); rerender(); book.refresh(); }, openBook: () => book.open(), openSplit: item => arcSplitWindow.open(item) });
  hooks.openWindow = options => chapterWindow.open(options);
  const arcSplitWindow = createArcSplitWindow({ call, notify, changed: () => rerender() });
  hooks.openBook = () => book.open();
  const picked = new Set();
  let view = 'list';
  try { if (globalThis.localStorage?.getItem(VIEW_KEY) === 'cards') view = 'cards'; } catch { /* the usual list */ }
  const unfolded = new Set();
  const armed = new Set();
  let edit = null; // { id, text }
  let seen = null; // ids of the summaries already shown in this chat
  let seenKey = '';
  const fresh = new Map(); // id → the time it was first seen
  // manual mode: the range she types (or ✂ under a message sets), her copy of the list, the summary she edits
  const range = { from: '', to: '' };

  async function run(op, payload, done) {
    armed.clear();
    try {
      const result = await call(op, payload);
      if (done) notify?.(typeof done === 'function' ? done(result) : done);
    } catch (error) { notify?.(error?.message || String(error), true); }
    rerender();
  }

  function markFresh(summaries) {
    const key = String(chatKey?.() ?? '');
    if (seen === null || key !== seenKey) { seen = new Set(summaries.map(item => item.id)); seenKey = key; fresh.clear(); picked.clear(); unfolded.clear(); edit = null; range.from = ''; range.to = ''; return; }
    const now = Date.now();
    for (const item of summaries) if (!seen.has(item.id)) { seen.add(item.id); fresh.set(item.id, now); }
    for (const [id, at] of fresh) if (now - at > FRESH_MS) fresh.delete(id);
  }

  let ranges = {}; // id → { from, to }: the messages a summary was written from

  function summaryCard(item, byId, refused, nested = false) {
    const card = node('div', `ku-lg-card ku-ch-card${item.pinned ? ' pinned' : ''}${nested ? ' nested' : ''}${fresh.has(item.id) ? ' fresh' : ''}`);
    const head = node('div', 'ku-lg-head');
    if (!nested) {
      const box = node('input');
      box.type = 'checkbox';
      box.checked = picked.has(item.id);
      box.title = 'Отметить для сжатия';
      box.setAttribute('aria-label', 'Отметить для сжатия');
      box.addEventListener('change', () => { if (box.checked) picked.add(item.id); else picked.delete(item.id); rerender(); });
      head.append(box);
    }
    head.append(node('span', 'ku-lg-who', LEVELS[item.level] ?? 'Сцена'));
    head.append(node('span', 'ku-lg-badge', item.childIds ? `из ${item.childIds.length}` : `${item.messageCount ?? '?'} сообщ.`));
    const where = ranges?.[item.id];
    if (where) {
      const badge = node('span', 'ku-lg-badge ku-ch-range-badge', where.from === where.to ? `#${where.from}` : `#${where.from}–#${where.to}`);
      badge.title = 'Номера сообщений в чате, по которым написана сводка';
      head.append(badge);
    }
    if (fresh.has(item.id)) head.append(node('span', 'ku-lg-badge ku-ch-new', 'новое'));
    if (item.pinned) head.append(node('span', 'ku-lg-badge', '📌 закреплена'));
    if (item.off) head.append(node('span', 'ku-lg-badge ku-ch-stale', 'выключена: модели не идёт'));
    if (item.when || item.place) head.append(node('span', 'ku-lg-badge', [item.when, item.place].filter(Boolean).join(' · ')));
    if (item.stale) head.append(node('span', 'ku-lg-badge ku-ch-stale', 'устарела — модели идут сами сообщения'));
    if (item.gaps?.length) head.append(node('span', 'ku-lg-badge ku-ch-stale', `не упомянуты: ${item.gaps.join(', ')}`));
    if (item.cast?.length) head.append(node('span', 'ku-lg-badge', `были: ${item.cast.join(', ')}`));
    if (item.away?.length) head.append(node('span', 'ku-lg-badge ku-ch-stale', `не было: ${item.away.join(', ')}`));
    if (item.items?.length) head.append(node('span', 'ku-lg-badge', `событий: ${item.items.filter(entry => entry.on !== false).length}`));
    if (refused.has(item.id)) head.append(node('span', 'ku-lg-badge', 'отказ модели'));
    if (item.edited) head.append(node('span', 'ku-lg-badge', 'правлена'));
    card.append(head);

    if (edit?.id === item.id) {
      const text = node('textarea', 'text_pole ku-lg-input ku-ch-edit');
      text.rows = 6;
      text.value = edit.text;
      text.dataset.kuField = 'chron-edit';
      text.setAttribute('aria-label', 'Текст сводки');
      text.addEventListener('input', () => { edit.text = text.value; });
      const row = node('div', 'ku-lg-acts');
      row.append(
        button('Сохранить', 'ku-lg-main', () => { const next = edit; edit = null; run('onChronicleEdit', { id: next.id, text: next.text }, 'Сводка сохранена'); }),
        button('Отмена', '', () => { edit = null; rerender(); }),
      );
      card.append(text, row);
    } else {
      card.append(node('div', 'ku-lg-text', item.text));
      const row = node('div', 'ku-lg-acts');
      if (item.stale || (refused.has(item.id) && item.level === 0 && !item.childIds)) {
        row.append(button('Пересобрать', 'ku-lg-main', () => run('onChronicleRebuild', { id: item.id }, item.childIds ? 'Пересобрано' : 'Сцена пересобрана'), item.childIds ? 'Написать заново по частям, как они сейчас (одна из них изменилась)' : 'Написать сводку заново по сообщениям, как они сейчас'));
      }
      row.append(
        button(item.off ? '🔕' : '🔔', '', () => run('onChronicleOff', { id: item.id, off: !item.off }), item.off ? 'Включить: запись снова пойдёт модели' : 'Выключить: запись не пойдёт модели'),
        button(item.pinned ? '📌' : '📍', '', () => run('onChroniclePin', { id: item.id, pinned: !item.pinned }), item.pinned ? 'Открепить: можно сжимать' : 'Закрепить: не сжимать'),
        button('✎', '', () => { edit = { id: item.id, text: item.text }; rerender(); }, 'Изменить текст'),
        button('⤢', '', () => run('onChronicleUnfold', { id: item.id }), item.childIds ? 'Развернуть на части' : 'Развернуть в сообщения: они снова пойдут модели целиком'),
      );
      const sure = armed.has(item.id);
      row.append(button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
        if (!sure) { armed.clear(); armed.add(item.id); rerender(); return; }
        run('onChronicleRemove', { id: item.id }, removed => (removed ? 'Сводка удалена' : 'Не удалено'));
      }, item.childIds ? 'Удалить вместе с частями' : 'Удалить сводку'));
      card.append(row);
    }

    if (item.childIds?.length) {
      const shown = unfolded.has(item.id);
      card.append(button(`${shown ? '▾' : '▸'} Части · ${item.childIds.length}`, 'ku-lg-fold', () => { if (shown) unfolded.delete(item.id); else unfolded.add(item.id); rerender(); }));
      if (shown) {
        const inner = node('div', 'ku-lg-group');
        for (const childId of item.childIds) { const child = byId.get(childId); if (child) inner.append(summaryCard(child, byId, refused, true)); }
        card.append(inner);
      }
    }
    return card;
  }

  /** ✂ under a message: «по #» becomes that message (and «с #» the first one not recorded, if empty). */
  function cutAt(index) {
    range.to = String(index);
    rerender();
  }

  function modeRow(mode) {
    const row = node('div', 'ku-lg-acts ku-ch-mode');
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', 'Режим хроники');
    for (const [value, label, title] of [
      ['auto', 'Авто', 'Хроника сама режет сцены (по месту, дню, времени, не больше N сообщений) и сама пересобирает устаревшие. Для коротких постов.'],
      ['manual', 'Вручную', 'Сцену закрываете вы: номерами или ✂ под сообщением. Модель сама пишет сводку, вы правите и жмёте «Принять». Без «Принять» ничего не скрывается от модели.'],
    ]) {
      const choice = button(label, mode === value ? 'ku-lg-main' : '', () => { if (mode !== value) run('onChronicleMode', { mode: value }, value === 'manual' ? 'Хроника: вручную' : 'Хроника: авто'); }, title);
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-checked', String(mode === value));
      row.append(choice);
    }
    return row;
  }

  function board(span) {
    if (!span) return node('div', 'ku-lg-note', 'Всё записано в хронику.');
    const level = span.characters > 60000 ? ' danger' : span.characters > 30000 ? ' warn' : '';
    const box = node('div', `ku-lg-card ku-ch-board${level}`);
    box.append(node('div', 'ku-lg-text', `Не записано: ${span.count} сообщ. (#${span.from}–#${span.to}) · ≈${span.characters.toLocaleString('ru-RU')} знаков`));
    if (level) box.append(node('div', 'ku-lg-note', level === ' danger' ? 'Много несжатого текста: самое старое может не влезть в память модели. Сделайте главу.' : 'Пора сделать главу, пока всё помещается.'));
    return box;
  }

  function numberField(label, key, placeholder) {
    const wrap = node('label', 'ku-ch-num');
    wrap.append(node('span', null, label));
    const input = node('input', 'text_pole');
    input.type = 'number';
    input.min = '0';
    input.value = range[key];
    input.placeholder = placeholder;
    input.dataset.kuField = `chron-${key}`;
    input.setAttribute('aria-label', `${label} номер сообщения`);
    input.addEventListener('input', () => { range[key] = input.value; });
    wrap.append(input);
    return wrap;
  }

  /** The newest free chapter's end + 1: where the next chapter starts. */
  function nextFrom(summaries, span) {
    const ends = summaries.filter(item => item.level === 0 && !item.childIds).map(item => ranges[item.id]?.to).filter(Number.isInteger);
    const from = ends.length ? Math.max(...ends) + 1 : span?.from;
    return span && from != null && from <= span.to ? from : (span?.from ?? '');
  }

  /** A chapter or an arc in the drawer: title, text, ✎ and 🗑. A chapter has a tick for the arc. */
  function manualCard(item, byId) {
    const isArc = Boolean(item.childIds);
    const card = node('div', `ku-lg-card ku-ch-card${fresh.has(item.id) ? ' fresh' : ''}`);
    const head = node('div', 'ku-lg-head');
    head.append(node('span', 'ku-lg-who', isArc ? 'Арка' : 'Глава'));
    const where = ranges?.[item.id];
    head.append(node('span', 'ku-lg-badge', isArc ? `из ${item.childIds.length} глав` : (where ? (where.from === where.to ? `#${where.from}` : `#${where.from}–#${where.to}`) : `${item.messageCount ?? '?'} сообщ.`)));
    if (fresh.has(item.id)) head.append(node('span', 'ku-lg-badge ku-ch-new', 'новое'));
    if (item.stale) head.append(node('span', 'ku-lg-badge ku-ch-stale', 'устарела: сообщения изменились, откройте ✎ и нажмите «свайп»'));
    for (const tag of item.tags ?? []) head.append(node('span', 'ku-lg-badge', `#${tag}`));
    card.append(head);
    if (item.title) card.append(node('div', 'ku-ch-title', item.title));
    card.append(node('div', 'ku-lg-text', item.text));
    const row = node('div', 'ku-lg-acts');
    row.append(button('✎', '', () => hooks.openWindow?.({ kind: isArc ? 'arc' : 'chapter', id: item.id, from: where?.from, to: where?.to, title: item.title ?? '', text: item.text }), 'Править: название и текст'));
    row.append(button('✂ В записи', '', () => arcSplitWindow.open({ id: item.id, title: item.title ?? '', label: isArc ? 'Арка' : 'Глава' }), 'Разобрать на короткие записи «Между ними» и «Канона»: вы увидите, что куда пойдёт, и сможете поправить'));
    const sure = armed.has(item.id);
    row.append(button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
      if (!sure) { armed.clear(); armed.add(item.id); rerender(); return; }
      run(isArc ? 'onChronicleUnfold' : 'onChronicleRemove', { id: item.id }, isArc ? 'Арка удалена, главы вернулись в шторку' : removed => (removed ? 'Глава удалена' : 'Не удалено'));
    }, isArc ? 'Удалить арку: главы останутся' : 'Удалить главу: её сообщения снова пойдут модели'));
    card.append(row);
    return card;
  }

  /** A chapter or an arc as a card: only the name; a press opens the record in the window. */
  function tile(item) {
    const isArc = Boolean(item.childIds);
    const where = ranges?.[item.id];
    const numbers = where ? (where.from === where.to ? `#${where.from}` : `#${where.from}–#${where.to}`) : '';
    const name = item.title || (isArc ? 'Арка без названия' : `Глава ${numbers || 'без названия'}`);
    const card = button('', `ku-ch-tile${fresh.has(item.id) ? ' fresh' : ''}${item.stale ? ' stale' : ''}`, () => hooks.openWindow?.({ kind: isArc ? 'arc' : 'chapter', id: item.id, from: where?.from, to: where?.to, title: item.title ?? '', text: item.text }), 'Открыть и прочитать');
    card.append(node('span', 'ku-ch-tile-name', name), node('span', 'ku-lg-badge', isArc ? `арка · ${item.childIds.length} глав` : (numbers || `${item.messageCount ?? '?'} сообщ.`)));
    if (item.stale) card.append(node('span', 'ku-lg-badge ku-ch-stale', 'устарела'));
    if (item.off) card.append(node('span', 'ku-lg-badge ku-ch-stale', 'выключена'));
    const sure = armed.has(item.id);
    const acts = node('div', 'ku-ch-tile-acts');
    acts.append(
      button(item.off ? '🔕' : '🔔', '', () => run('onChronicleOff', { id: item.id, off: !item.off }), item.off ? 'Включить: запись снова пойдёт модели' : 'Выключить: запись не пойдёт модели'),
      button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
        if (!sure) { armed.clear(); armed.add(item.id); rerender(); return; }
        run('onChronicleRemove', { id: item.id }, removed => (removed ? 'Сводка удалена' : 'Не удалено'));
      }, isArc ? 'Удалить вместе с частями' : 'Удалить сводку'),
    );
    const box = node('div', `ku-ch-tilebox${item.off ? ' off' : ''}`);
    box.append(card, acts);
    return box;
  }

  /** The manual mode: «с #», «по #», «Глава», «Арка», the book; below, the chapters and arcs the model remembers. */
  function renderManual(page, info, summaries, byId) {
    const { span } = info;
    page.append(board(span));
    if (!range.from) range.from = String(nextFrom(summaries, span));
    // the end is offered by the size of a scene from the settings (not the end of the chat); she may write any number
    if (!range.to && span) range.to = String(span.to);
    const pick = node('div', 'ku-lg-acts ku-ch-range');
    pick.append(numberField('с #', 'from', ''), numberField('по #', 'to', ''));
    page.append(pick);
    const top = summaries.filter(item => !item.parentId).sort((left, right) => left.seq - right.seq);
    const free = top.filter(item => !item.childIds);
    for (const id of [...picked]) if (!free.some(item => item.id === id)) picked.delete(id);
    const acts = node('div', 'ku-lg-acts ku-ch-actions');
    const chapter = button('Глава', 'ku-lg-main', () => {
      const from = Number(range.from);
      const to = Number(range.to);
      if (!range.from || !range.to || !Number.isInteger(from) || !Number.isInteger(to) || to < from) { notify?.('Укажите, с какого и по какое сообщение: «с #» не больше «по #».', true); return; }
      hooks.openWindow?.({ kind: 'chapter', from, to });
    }, 'Откроется окно главы: выберите объём и нажмите «Написать», текст можно поправить');
    const book = button('📖', '', () => hooks.openBook?.(), 'Книга: все главы и арки, поиск и теги');
    acts.append(chapter, book);
    page.append(acts);
    const titleRow = node('div', 'ku-ch-headrow');
    titleRow.append(node('div', 'ku-lg-title', `Хроника · ${top.length}`));
    const views = node('div', 'ku-lg-acts ku-ch-views');
    views.setAttribute('role', 'group');
    views.setAttribute('aria-label', 'Вид хроники');
    for (const [id, label, hint] of [['list', 'Список', 'Каждая запись с текстом'], ['cards', 'Карточки', 'Только названия: нажмите на карточку, чтобы открыть запись']]) {
      const chip = button(label, id === view ? 'ku-lg-main' : '', () => { view = id; try { globalThis.localStorage?.setItem(VIEW_KEY, id); } catch { /* the choice lives until the page is reloaded */ } rerender(); }, hint);
      chip.setAttribute('aria-pressed', String(id === view));
      views.append(chip);
    }
    titleRow.append(views);
    page.append(titleRow);
    if (!top.length) page.append(node('div', 'ku-lg-note', 'Глав пока нет: выберите сообщения и нажмите «Глава».'));
    if (view === 'cards') {
      const grid = node('div', 'ku-ch-tiles');
      for (const item of [...top].reverse()) grid.append(tile(item));
      page.append(grid);
    } else for (const item of [...top].reverse()) page.append(manualCard(item, byId));
  }

  function restartBlock(page) {
    const again = node('details', 'ku-ch-restart');
    again.append(node('summary', null, 'Начать хронику заново…'));
    again.append(node('div', 'ku-lg-note', 'Все записи удаляются, сообщения снова идут модели целиком; потом хронику можно собрать заново (лучше в режиме «Вручную»). Старые события разбора ответов (дубли, вехи не на тех) можно убрать вместе с ними — события с вашими правками останутся.'));
    const acts = node('div', 'ku-lg-acts');
    acts.append(
      button('Заново: только записи', '', () => run('onChronicleRestart', { dropReplyEvents: false }, result => (result ? `Записей удалено: ${result.summaries}` : 'Отменено'))),
      button('Заново: записи и старые события', 'ku-lg-del', () => run('onChronicleRestart', { dropReplyEvents: true }, result => (result ? `Записей удалено: ${result.summaries}, событий: ${result.events}` : 'Отменено'))),
    );
    again.append(acts);
    page.append(again);
  }

  function render(container) {
    container.replaceChildren();
    const page = node('div', 'ku-lg-page ku-ch-page');
    container.append(page);
    let info = null;
    try { info = get(); } catch (error) { console.error('[Kulisy] The chronicle could not be read.', error); }
    if (!info) { page.append(node('div', 'ku-lg-note', 'Хроника недоступна.')); return; }
    const { config, stats, chronicle } = info;
    const summaries = chronicle?.summaries ?? [];
    markFresh(summaries);
    ranges = info.ranges ?? {};
    const byId = new Map(summaries.map(item => [item.id, item]));
    const refused = new Set(info.refused ?? []);

    const mode = info.mode === 'manual' ? 'manual' : 'auto';
    const headRow = node('div', 'ku-ch-headrow');
    const switchRow = node('button', 'ku-ch-switch' + (config.enabled ? ' on' : ''));
    switchRow.type = 'button';
    switchRow.setAttribute('role', 'switch');
    switchRow.setAttribute('aria-checked', String(Boolean(config.enabled)));
    switchRow.title = config.enabled ? 'Хроника пишется: нажми, чтобы выключить' : 'Хроника выключена: нажми, чтобы включить';
    switchRow.append(node('span', 'ku-ch-switch-knob'), node('span', 'ku-ch-switch-text', config.enabled ? 'Хроника пишется' : 'Хроника выключена'));
    switchRow.addEventListener('click', () => { const next = !config.enabled; run('onChronicleSettings', { changes: { enabled: next } }, next ? 'Хроника включена' : 'Хроника выключена'); });
    headRow.append(switchRow, button('⚙', 'ku-ch-gear', () => openSettings?.(), 'Настройки хроники: как часто писать сводки и сколько сообщений оставлять целиком'));
    page.append(headRow);
    // the price of the chronicle, on top: no need to scroll past the chapters to see it
    if (config.enabled && info.tokens) {
      const { sent = 0, full = 0 } = info.tokens;
      const line = node('div', 'ku-lg-note ku-ch-tokens', sent ? `Хроника в запросе: ≈ ${sent.toLocaleString('ru-RU')} токенов` : 'Хроника в запросе: пока ничего не уходит');
      line.setAttribute('role', 'status');
      if (full > sent) line.textContent += ` · вся целиком ≈ ${full.toLocaleString('ru-RU')}, не влезает в объём`;
      page.append(line);
    }
    if (config.enabled) page.append(modeRow(mode));

    if (mode === 'manual') {
      const chapters = summaries.filter(item => item.level === 0 && !item.childIds).length;
      const arcs = summaries.filter(item => item.childIds).length;
      page.append(node('div', 'ku-lg-note', `${stats.messages} сообщ. → ${chapters} глав → ${arcs} арок`));
    } else {
      page.append(node('div', 'ku-lg-note', `${stats.messages} сообщ. → ${stats.scenes} сцен → ${stats.chapters} глав → ${stats.arcs} арок · ждут: ${stats.pending}`));
      if (config.enabled && stats.untilNext) page.append(node('div', 'ku-lg-note', nextText?.(stats) ?? ''));
    }
    if (!config.enabled) page.append(node('div', 'ku-lg-note', 'Хроника выключена: сводки не пишутся и не уходят модели.'));

    if (refused.size) {
      const warn = node('div', 'ku-lg-card');
      warn.setAttribute('role', 'alert');
      warn.append(node('div', 'ku-lg-text', `Модель отказалась писать сводки: ${refused.size}. Вместо пересказа в них ответ фильтра или ошибка, и он уходит модели как «история».`));
      const row = node('div', 'ku-lg-acts');
      row.append(button('Удалить все отказы', 'ku-lg-main', () => run('onChronicleRemoveRefused', {}, count => (count ? `Удалено сводок: ${count}` : 'Ничего не удалено')), 'Сообщения этих сцен снова пойдут модели целиком'));
      warn.append(row);
      page.append(warn);
    }

    if (config.enabled && mode === 'manual') {
      renderManual(page, info, summaries, byId);
      if (summaries.length) restartBlock(page);
      return;
    }

    const staleCount = summaries.filter(item => item.stale).length;
    if (staleCount) {
      const warn = node('div', 'ku-lg-card ku-ch-board danger');
      warn.setAttribute('role', 'alert');
      warn.append(node('div', 'ku-lg-text', `Устарело сводок: ${staleCount}. Их сообщения изменились (правка, свайп, удаление) — пока сводку не пересоберут, модель получает сами сообщения, а не старый пересказ.`));
      page.append(warn);
    }
    if (mode === 'auto') {
      const top = node('div', 'ku-lg-acts');
      const now = button(info.running ? 'Сжимаю…' : 'Сжать сейчас', 'ku-lg-main', () => run('onChronicleRun', {}, result => `Новых сцен: ${result?.scenes ?? 0}, сжатий: ${result?.merges ?? 0}`), 'Записать всё, что накопилось');
      now.disabled = Boolean(info.running) || !stats.pending;
      top.append(now);
      page.append(top);
    }
    if (config.enabled && summaries.length) restartBlock(page);

    const active = summaries.filter(item => !item.parentId).sort((left, right) => left.seq - right.seq);
    for (const id of [...picked]) if (!byId.get(id) || byId.get(id).parentId) picked.delete(id);
    const chosen = [...picked].map(id => byId.get(id));
    page.append(node('div', 'ku-lg-title', `Сводки · ${active.length}`));
    if (active.length) {
      const compress = button(`Сжать выбранные (${chosen.length})`, '', async () => { await run('onChronicleCompress', { ids: chosen.map(item => item.id) }, 'Сжато'); picked.clear(); rerender(); }, 'Две сводки и больше одного уровня: в одну сводку выше');
      compress.disabled = chosen.length < 2 || chosen.some(item => item.level !== chosen[0].level);
      page.append(compress);
    } else page.append(node('div', 'ku-lg-note', 'Сводок пока нет.'));
    // the newest on top: that is where the news appears
    for (const item of [...active].reverse()) page.append(summaryCard(item, byId, refused));
  }

  hooks.cutAt = cutAt;
  panes.set('chronicle', {
    id: 'chronicle', icon: '📜', name: 'Хроника', title: 'Сводки сцен, глав и арок: что уже сжато и что модель помнит пересказом', render,
    value: () => { try { const info = get(); return info ? String((info.chronicle?.summaries ?? []).filter(item => !item.parentId).length) : ''; } catch { return ''; } },
  });
  return () => { panes.delete('chronicle'); chapterWindow.close(); book.close(); };
}
