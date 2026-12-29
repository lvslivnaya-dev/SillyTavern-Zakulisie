/**
 * The window «Интим»: a gallery of the heroes of the chat (everyone but the persona), and the intimate card of one of them —
 * the free text about the intimate side and the fetishes (what draws them, what they dislike, the hard «no»).
 * Pairs and companies keep their fetishes too. Opened from the button of the dock. textContent only.
 */
import { ORIENTATIONS } from '../core/intim.js';
import { TASTE_AWARE, TASTE_KINDS } from '../core/tastes.js';
import { growField } from '../ui/grow-field.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(text, className, onClick, title) {
  const element = node('button', `ku-lg-btn${className ? ` ${className}` : ''}`, text);
  element.type = 'button';
  if (title) element.title = title;
  element.addEventListener('click', onClick);
  return element;
}

function select(options, current, onPick, label) {
  const element = node('select', 'text_pole ku-in-select');
  element.setAttribute('aria-label', label);
  for (const [id, name] of Object.entries(options)) {
    const option = node('option', null, name);
    option.value = id;
    element.append(option);
  }
  element.value = current;
  element.addEventListener('change', () => onPick(element.value));
  return element;
}

const NEXT_KIND = { like: 'dislike', dislike: 'limit', limit: 'like' };

/**
 * @param deps { call(op, payload) → promise, notify(text, danger), openTemplates(tab) }
 * @returns { open(), close(), isOpen(), refresh() }
 */
export function createIntimWindow({ call, notify, openTemplates }) {
  let box = null;
  let body = null;
  // ids — who is open (empty: the gallery); picking — ticking several for a pair or a company
  const ui = { ids: [], picking: false, picked: new Set(), view: null, section: 'text', draft: '', kind: 'like', aware: 'known', setId: '', textId: '', texts: {} };

  const fail = error => notify?.(error?.message || String(error), true);

  function close() {
    box?.remove();
    box = null;
    body = null;
  }

  async function load() {
    const asked = ui.ids.join('|');
    let view = null;
    try { view = await call('onIntimView', { ids: ui.ids }); } catch (error) { fail(error); ui.ids = []; try { view = await call('onIntimView', { ids: [] }); } catch { return; } }
    if (asked && asked !== ui.ids.join('|') && ui.ids.length) return; // another card was opened meanwhile
    ui.view = view;
    paint();
  }

  async function act(op, payload, done) {
    try {
      await call(op, payload);
      if (done) notify?.(done);
    } catch (error) { fail(error); }
    await load();
  }

  function go(ids) {
    ui.ids = ids;
    ui.view = null;
    ui.picking = false;
    ui.picked.clear();
    ui.section = ids.length > 1 ? 'tastes' : 'text';
    ui.draft = '';
    ui.texts = {};
    load();
  }

  function face(hero) {
    if (hero.image) {
      const picture = node('img', 'ku-in-face');
      picture.src = hero.image;
      picture.alt = '';
      picture.loading = 'lazy';
      return picture;
    }
    return node('span', 'ku-in-face ku-in-letter', [...hero.name][0] ?? '?');
  }

  function gallery(view) {
    const page = node('div', 'ku-tpl-page');
    page.append(node('div', 'ku-lg-note', ui.picking ? 'Отметьте двоих или больше и нажмите «Открыть».' : 'Нажмите на героя, чтобы открыть его интимную карточку.'));
    const grid = node('div', 'ku-in-grid');
    for (const hero of view.heroes ?? []) {
      const marked = ui.picked.has(hero.id);
      const tile = button('', `ku-in-tile${marked ? ' ku-lg-main' : ''}`, () => {
        if (!ui.picking) { go([hero.id]); return; }
        if (marked) ui.picked.delete(hero.id); else ui.picked.add(hero.id);
        paint();
      });
      tile.disabled = Boolean(hero.minor);
      tile.append(face(hero), node('span', 'ku-in-name', hero.name),
        node('span', 'ku-in-note', hero.minor ? 'младше 18' : [hero.present ? 'на сцене' : '', hero.hasText ? '✎' : '', hero.count ? `♥ ${hero.count}` : ''].filter(Boolean).join(' · ')));
      grid.append(tile);
    }
    if (!(view.heroes ?? []).length) grid.append(node('div', 'ku-lg-note', 'В этом чате пока нет героев, кроме персоны.'));
    page.append(grid);
    const bar = node('div', 'ku-tpl-chips');
    if (ui.picking) {
      bar.append(button(`Открыть${ui.picked.size > 1 ? ` (${ui.picked.size})` : ''}`, 'ku-lg-main', () => { if (ui.picked.size < 2) { notify?.('Нужно хотя бы двое.', true); return; } go([...ui.picked]); }),
        button('Отмена', '', () => { ui.picking = false; ui.picked.clear(); paint(); }));
    } else bar.append(button('＋ Вдвоём или компания', '', () => { ui.picking = true; paint(); }, 'Что нравится паре или компании, когда они вместе'));
    page.append(bar);
    for (const group of view.groups ?? []) page.append(button(`${group.label} · ${group.count}`, 'ku-in-group', () => go(group.ids)));
    return page;
  }

  /** The free text of one hero: saved by the button and when the field is left. */
  function textBlock(view) {
    const block = node('div', 'ku-tpl-make');
    block.append(node('b', null, 'Интимная сторона'), node('div', 'ku-lg-note', view.onCard ? 'Хранится на карточке героя, во всех чатах.' : 'У героя нет карточки: хранится только в этом чате.'));
    const sections = view.sections.length ? view.sections : [{ id: '', text: '', off: false }];
    for (const section of sections) {
      const saved = section.text;
      const area = growField({ value: ui.texts[section.id] ?? saved, rows: 10, label: 'Интимная сторона', placeholder: 'Как ведёт себя в близости и на подступах к ней: что заводит, чего стесняется, как добивается своего', onInput: value => { ui.texts[section.id] = value; } });
      area.maxLength = 8000;
      const save = async () => {
        const value = area.value;
        if (value === saved) return;
        try {
          await call('onIntimText', { id: view.ids[0], sectionId: section.id, text: value });
          delete ui.texts[section.id];
          notify?.('Сохранено.');
        } catch (error) { fail(error); return; }
        await load();
      };
      area.addEventListener('change', save);
      block.append(area);
      const bar = node('div', 'ku-tpl-chips');
      bar.append(button('Сохранить', 'ku-lg-main', save));
      if (section.id || !view.onCard) bar.append(button(section.off ? '○ модели не уходит' : '● уходит модели', '', () => act('onIntimText', { id: view.ids[0], sectionId: section.id, off: !section.off })));
      if (view.texts.length) {
        const pick = view.texts.find(item => item.id === ui.textId) ?? view.texts[0];
        bar.append(select(Object.fromEntries(view.texts.map(item => [item.id, item.name])), pick.id, id => { ui.textId = id; }, 'Шаблон интимной стороны'),
          button('Вставить шаблон', '', async () => {
            const chosen = view.texts.find(item => item.id === ui.textId) ?? view.texts[0];
            if (area.value.includes(chosen.text)) { notify?.('Этот шаблон уже вставлен.', true); return; }
            area.value = [area.value.trim(), chosen.text].filter(Boolean).join('\n');
            ui.texts[section.id] = area.value;
            await save();
          }));
      }
      block.append(bar);
    }
    return block;
  }

  function fetishBlock(view) {
    const block = node('div', 'ku-tpl-make');
    block.append(node('b', null, 'Фетиши и предпочтения'), node('div', 'ku-lg-note', 'Для этого чата.'));
    const key = view.key;
    // one grid of cards that stay where they are: a lit card goes to the model, a dim one does not; the click only switches it
    const words = text => String(text ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU');
    const mine = view.items ?? [];
    const entries = (view.sets ?? []).map(set => ({ id: set.id, name: set.name, words: (set.items ?? []).map(item => item.text) }));
    const known = new Set(entries.flatMap(entry => entry.words.map(words)));
    const own = [...new Map(mine.filter(item => !known.has(words(item.text))).map(item => [words(item.text), { text: item.text, name: item.text, words: [item.text] }])).values()];
    const cardOf = entry => {
      const there = mine.filter(item => entry.words.some(word => words(word) === words(item.text)));
      const lit = entry.words.length > 0 && entry.words.every(word => there.some(item => words(item.text) === words(word) && item.enabled !== false));
      const base = entry.id ? { id: entry.id } : { text: entry.text };
      const send = (extra, done) => act('onTaste', { action: 'switchSet', key, ...base, ...extra }, done);
      const element = node('div', `ku-tpl-card ku-tpl-pick${lit ? ' ku-tpl-lit' : ''}${there.length && !lit ? ' ku-tpl-dim' : ''}`);
      element.tabIndex = 0;
      element.setAttribute('role', 'switch');
      element.setAttribute('aria-checked', String(lit));
      element.title = entry.words.join('\n');
      const flip = () => send({ on: !lit, kind: ui.kind, aware: ui.aware });
      element.addEventListener('click', flip);
      element.addEventListener('keydown', event => { if (event.target === element && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); flip(); } });
      const single = entry.words.length === 1;
      const bare = single && entry.words[0] === entry.name;
      const top = node('div', 'ku-tpl-card-top');
      top.append(node('span', 'ku-tpl-card-count', lit ? '● включено' : there.length ? '○ выключено' : ''));
      if (there.length) top.append(button('🗑', 'ku-lg-del', event => { event.stopPropagation(); send({ drop: true }); }, 'Убрать у героя совсем'));
      const main = node('div', 'ku-tpl-card-main');
      main.append(node('span', `ku-tpl-card-title${bare ? ' ku-tpl-card-long' : ''}`, entry.name));
      if (!bare) main.append(node('span', 'ku-tpl-card-body', entry.words.join(' · ')));
      element.append(top, main);
      const foot = node('div', 'ku-tpl-card-foot');
      if (there.length) {
        const first = there[0];
        const kind = select(TASTE_KINDS, first.kind, value => send({ kind: value }), 'Вид');
        kind.addEventListener('click', event => event.stopPropagation());
        const aware = select(TASTE_AWARE, first.aware ?? 'known', value => send({ aware: value }), 'Знает ли о себе');
        aware.addEventListener('click', event => event.stopPropagation());
        foot.append(kind, aware);
      }
      element.append(foot);
      return element;
    };
    block.append(node('div', 'ku-lg-note', 'Нажмите на карточку: она включится и пойдёт модели, повторное нажатие выключит. Вид и «знает ли о себе» для новых выбираются ниже.'));
    if (entries.length) {
      block.append(node('div', 'ku-in-kind', `Шаблоны · ${entries.length}`));
      const grid = node('div', 'ku-tpl-cards');
      for (const entry of entries) grid.append(cardOf(entry));
      block.append(grid);
    }
    if (own.length) {
      block.append(node('div', 'ku-in-kind', `Свои · ${own.length}`));
      const grid = node('div', 'ku-tpl-cards');
      for (const entry of own) grid.append(cardOf(entry));
      block.append(grid);
    }
    const field = growField({ value: ui.draft, label: 'Новый фетиш или предпочтение', placeholder: 'Например: когда его держат за запястья', onInput: value => { ui.draft = value; }, submit: () => add() });
    const add = () => {
      const text = ui.draft.trim();
      if (!text) { notify?.('Впишите, что добавить.', true); return; }
      ui.draft = '';
      act('onTaste', { action: 'add', key, text, kind: ui.kind, aware: ui.aware });
    };
    const choice = () => [select(TASTE_KINDS, ui.kind, id => { ui.kind = id; paint(); }, 'Вид'), select(TASTE_AWARE, ui.aware, id => { ui.aware = id; paint(); }, 'Знает ли о себе')];
    const line = node('div', 'ku-tpl-add');
    line.append(field, button('＋ Добавить', 'ku-lg-main', add));
    const marks = node('div', 'ku-tpl-chips');
    marks.append(...choice());
    block.append(line, marks);
    return block;
  }

  function orientationBlock(view) {
    const block = node('div', 'ku-tpl-make');
    block.append(node('b', null, 'Ориентация'), node('div', 'ku-lg-note', view.onCard ? 'Хранится на карточке героя, во всех чатах.' : 'У героя нет карточки: хранится только в этом чате.'));
    const now = view.orientation;
    const pick = orientation => act('onIntimOrientation', { id: view.ids[0], orientation });
    const chips = node('div', 'ku-tpl-chips');
    const chip = (label, on, value, title) => {
      const element = button(label, on ? 'ku-lg-main' : '', () => pick(value), title);
      element.setAttribute('aria-pressed', String(on));
      chips.append(element);
    };
    chip('не указана', !now, null);
    for (const item of ORIENTATIONS) chip(item.name, now?.id === item.id, { id: item.id });
    const own = [...(view.orientations ?? [])];
    // the one chosen earlier stays visible even after its template was deleted
    if (now?.name && !own.some(item => item.name === now.name && item.text === now.text)) own.push(now);
    for (const item of own) chip(item.name, now?.name === item.name && now?.text === item.text, { name: item.name, text: item.text }, item.text);
    block.append(chips);
    if (now?.text) block.append(node('div', 'ku-tpl-sub', now.text));
    block.append(node('div', 'ku-lg-note', 'Свой вариант с описанием добавляется в «⚙ Шаблоны».'));
    return block;
  }

  function card(view) {
    const page = node('div', 'ku-tpl-page');
    const head = node('div', 'ku-in-head');
    head.append(button('← Все герои', '', () => go([])), node('b', null, view.name));
    page.append(head);
    if (view.ids.length > 1) { page.append(fetishBlock(view)); return page; }
    const tabs = node('div', 'ku-tabs');
    for (const [id, label] of [['text', '📝 Интимная сторона'], ['tastes', '💋 Фетиши'], ['orient', '🧭 Ориентация']]) {
      const tab = node('button', `ku-tab${ui.section === id ? ' ku-on' : ''}`, label);
      tab.type = 'button';
      tab.dataset.inTab = id;
      tab.setAttribute('aria-pressed', String(ui.section === id));
      tab.addEventListener('click', () => { ui.section = id; paint(); });
      tabs.append(tab);
    }
    page.append(tabs, ui.section === 'tastes' ? fetishBlock(view) : ui.section === 'orient' ? orientationBlock(view) : textBlock(view));
    return page;
  }

  function paint() {
    if (!box || !body || !ui.view) return;
    const top = body.scrollTop;
    body.replaceChildren(ui.ids.length ? card(ui.view) : gallery(ui.view));
    body.scrollTop = top;
  }

  function open() {
    close();
    ui.ids = [];
    ui.view = null;
    ui.picking = false;
    ui.picked.clear();
    box = node('div', 'ku-cw ku-tpl ku-in');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Интим');
    const head = node('div', 'ku-cw-head');
    const tools = node('div', 'ku-tpl-chips');
    tools.append(button('⚙ Шаблоны', '', () => openTemplates?.(!ui.ids.length || ui.section === 'tastes' ? 'tastes' : ui.section === 'orient' ? 'orient' : 'texts'), 'Шаблоны фетишей, интимной стороны и ориентации'), button('✕', 'ku-lg-del', close, 'Закрыть'));
    head.append(node('b', null, '💋 Интим'), tools);
    body = node('div', 'ku-tpl-body');
    box.append(head, body);
    document.body.append(box);
    load();
  }

  return { open, close, isOpen: () => Boolean(box), refresh: () => { if (box) load(); } };
}
