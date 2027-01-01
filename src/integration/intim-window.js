/**
 * The window «Интим»: a gallery of the heroes of the chat (everyone but the persona), and the intimate page of one of them —
 * orientation, the fields that shape them outside bed too, fetishes, the fields of the intimate scene and a free text,
 * all on one page. On top: who leads in this chat. Pairs and companies keep their fetishes. Opened from the button of the dock. textContent only.
 */
import { INTIM_FIELDS, ORIENTATIONS } from '../core/intim.js';
import { TASTE_AWARE, TASTE_CHOICES, TASTE_FEELS, TASTE_WAYS, choiceOf, namedByText } from '../core/tastes.js';
import { growField } from '../ui/grow-field.js';
import { tasteHint } from '../ui/taste-hint.js';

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

// on a card the three choices stand in one row as signs; the words are in the list that opens and in the tooltip
const SIGNS = {
  kind: { like: '❤️', dislike: '👎', limit: '⛔', ...Object.fromEntries(Object.entries(TASTE_FEELS).map(([id, feel]) => [id, feel.sign])) },
  aware: { known: '👁️', hidden: '🤫', unknown: '❔' },
  way: { '': '↔️', gives: '➡️', takes: '⬅️' },
};

function signSelect(signs, options, current, onPick, label) {
  const box = node('span', 'ku-in-sign');
  const element = select(Object.fromEntries(Object.entries(options).map(([id, name]) => [id, `${signs[id]} ${name}`])), current, onPick, label);
  box.title = `${label}: ${options[current]}`;
  box.addEventListener('click', event => event.stopPropagation());
  box.append(node('span', null, signs[current]), element);
  return box;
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
  const ui = { ids: [], drafts: {}, picking: false, picked: new Set(), view: null, draft: '', kind: 'like', aware: 'known', setId: '', textId: '', texts: {} };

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
    ui.draft = '';
    ui.drafts = {};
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
    page.append(leadBar(view), grid);
    const bar = node('div', 'ku-tpl-chips');
    if (ui.picking) {
      bar.append(button(`Открыть${ui.picked.size > 1 ? ` (${ui.picked.size})` : ''}`, 'ku-lg-main', () => { if (ui.picked.size < 2) { notify?.('Нужно хотя бы двое.', true); return; } go([...ui.picked]); }),
        button('Отмена', '', () => { ui.picking = false; ui.picked.clear(); paint(); }));
    } else bar.append(button('＋ Вдвоём или компания', '', () => { ui.picking = true; paint(); }, 'Что нравится паре или компании, когда они вместе'));
    page.append(bar);
    for (const group of view.groups ?? []) page.append(button(`${group.label} · ${group.count}`, 'ku-in-group', () => go(group.ids)));
    return page;
  }

  /** A choice button of the page: flat, the chosen one is lit (aria-pressed). */
  function choiceButton(name, onClick, title) {
    const element = button(name, '', onClick, title);
    element.className = 'ku-in-opt';
    return element;
  }

  /** «Кто ведёт» of this chat: small round marks beside the name. */
  function leadBar(view) {
    const bar = node('div', 'ku-in-leads');
    bar.append(node('span', 'ku-in-note', 'ведёт'));
    for (const item of [{ id: '', name: 'сами решат' }, { id: 'user', name: 'я' }, ...(view.leads ?? [])]) {
      const mark = button('', '', () => act('onIntimLead', { lead: item.id }), `Кто ведёт в этом чате: ${item.name}`);
      mark.className = 'ku-in-lead';
      mark.setAttribute('aria-label', mark.title);
      mark.setAttribute('aria-pressed', String((view.lead ?? '') === item.id));
      if (!item.id) mark.append(node('i', 'fa-solid fa-shuffle'));
      else if (item.id === 'user') mark.textContent = 'я';
      else if (item.image) { const picture = node('img'); picture.src = item.image; picture.alt = ''; mark.append(picture); }
      else mark.textContent = [...item.name][0] ?? '?';
      bar.append(mark);
    }
    return bar;
  }

  /** One group of fields: ready variants, her permanent ones and the ones typed in this chat, all as buttons. Saved at once. */
  function fieldsBlock(view, group, title, note) {
    const block = node('div', 'ku-in-section ku-in-part');
    block.dataset.sign = { always: '🔥', jealousy: '💔', solo: '🌙', scene: '🛏️' }[group];
    const grid = node('div', `ku-in-cols${group === 'solo' ? ' ku-in-three' : ''}`);
    block.append(node('b', 'ku-in-title', title), node('div', 'ku-lg-note', note), grid);
    const id = view.ids[0];
    for (const field of INTIM_FIELDS.filter(item => item.group === group)) {
      const value = view.fields?.[field.id] ?? {};
      const picks = view.picks?.[field.id] ?? [];
      const send = (action, kind, text) => act('onIntimChoice', { id, field: field.id, action, kind, value: text });
      const row = node('div', 'ku-tpl-make ku-in-field');
      row.dataset.inField = field.id;
      row.append(node('b', null, field.label.replace(/^(?:Наедине|Ревность): (.)/, (match, letter) => letter.toUpperCase())));
      const chips = node('div', 'ku-tpl-chips');
      const chip = (name, on, press) => {
        const element = choiceButton(name, press);
        element.setAttribute('aria-pressed', String(on));
        return element;
      };
      const own = (element, kind, text) => {
        const wrap = node('span', 'ku-in-own');
        const drop = button('✕', '', () => send('drop', kind, text), 'Убрать из списка');
        drop.className = 'ku-in-drop';
        wrap.append(element, drop);
        return wrap;
      };
      for (const [option, name] of field.options) chips.append(chip(name, Boolean(value.on?.includes(option)), () => send('toggle', 'option', option)));
      const saved = (view.variants ?? []).filter(item => item.field === field.id).map(item => item.name);
      // one chosen earlier stays visible even after its template was deleted
      for (const name of new Set([...saved, ...(value.extra ?? [])])) chips.append(chip(name, Boolean(value.extra?.includes(name)), () => send('toggle', 'extra', name)));
      for (const name of view.chatOwn?.[field.id] ?? []) chips.append(own(chip(name, picks.includes(name), () => send('toggle', 'chat', name)), 'chat', name));
      // a line typed before the variants became buttons
      if (value.own) chips.append(own(chip(value.own, true, () => send('drop', 'own', value.own)), 'own', value.own));
      if (chips.childElementCount) row.append(chips);
      const add = () => {
        const text = (ui.drafts[field.id] ?? '').trim();
        if (!text) { notify?.('Впишите свой вариант.', true); return; }
        delete ui.drafts[field.id];
        send('add', 'chat', text);
      };
      const input = growField({ value: ui.drafts[field.id] ?? '', rows: 1, label: field.label, placeholder: field.hint ? `своё: ${field.hint}` : 'своё', onInput: text => { ui.drafts[field.id] = text; }, submit: add });
      input.maxLength = 600;
      const line = node('div', 'ku-tpl-add');
      line.append(input, button('＋', 'ku-lg-main', add, 'Добавить в список (только в этом чате)'));
      row.append(line);
      grid.append(row);
    }
    return block;
  }

  /** The free text of one hero: saved by the button and when the field is left. */
  function textBlock(view) {
    const block = node('div', 'ku-tpl-make ku-in-field ku-in-free');
    block.append(node('b', null, 'Своими словами'), node('div', 'ku-lg-note', view.onCard ? 'Хранится на карточке героя, во всех чатах.' : 'У героя нет карточки: хранится только в этом чате.'));
    const sections = view.sections.length ? view.sections : [{ id: '', text: '', off: false }];
    for (const section of sections) {
      const saved = section.text;
      const area = growField({ value: ui.texts[section.id] ?? saved, rows: 4, label: 'Интимная сторона', placeholder: 'Как ведёт себя в близости и на подступах к ней: что заводит, чего стесняется, как добивается своего', onInput: value => { ui.texts[section.id] = value; } });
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
    const block = node('div', 'ku-tpl-make ku-in-part');
    block.dataset.sign = '💋';
    block.append(node('b', null, 'Фетиши и предпочтения'), node('div', 'ku-lg-note', 'Для этого чата.'));
    const key = view.key;
    // a pair or a company has no «he to the partner»: the choice is for one person
    const single1 = !view.ids || view.ids.length === 1;
    const ways = view.female ? { ...TASTE_WAYS, gives: 'она партнёру', takes: 'партнёр ей' } : TASTE_WAYS;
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
      const mark = entry.id ?? entry.text;
      if (ui.editing === mark) {
        const box = node('div', 'ku-tpl-make ku-tpl-editing');
        const save = () => {
          const value = ui.editText.trim();
          if (!value) { notify?.('Впишите фетиш.', true); return; }
          ui.editing = '';
          act('onTaste', { action: 'editSet', key, ...(entry.id ? { id: entry.id } : { old: entry.text }), text: value }, 'Сохранено.');
        };
        const many = entry.words.length > 1;
        const input = growField({ value: ui.editText, rows: many ? entry.words.length + 1 : 2, label: 'Текст фетиша', placeholder: many ? 'Каждый фетиш с новой строки' : '', onInput: value => { ui.editText = value; }, ...(many ? {} : { submit: save }) });
        const line = node('div', 'ku-tpl-chips');
        line.append(button('Сохранить', 'ku-lg-main', save), button('Отмена', '', () => { ui.editing = ''; paint(); }));
        box.append(input, line);
        queueMicrotask(() => input.focus?.());
        return box;
      }
      const element = node('div', `ku-tpl-card ku-tpl-pick${lit ? ' ku-tpl-lit' : ''}${there.length && !lit ? ' ku-tpl-dim' : ''}`);
      element.tabIndex = 0;
      element.setAttribute('role', 'switch');
      element.setAttribute('aria-checked', String(lit));
      element.title = entry.words.join('\n');
      const flip = () => send({ on: !lit, kind: ui.kind, aware: ui.aware, way: single1 ? ui.way ?? '' : '' });
      element.addEventListener('click', flip);
      element.addEventListener('keydown', event => { if (event.target === element && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); flip(); } });
      const single = entry.words.length === 1;
      const bare = single && namedByText(entry.name, entry.words[0]);
      const top = node('div', 'ku-tpl-card-top');
      top.append(node('span', 'ku-tpl-card-count', lit ? '● включено' : there.length ? '○ выключено' : ''));
      top.append(button('✎', 'ku-lg-del', event => { event.stopPropagation(); ui.editing = mark; ui.editText = entry.words.join('\n'); paint(); }, 'Изменить текст'));
      if (there.length) top.append(button('🗑', 'ku-lg-del', event => { event.stopPropagation(); send({ drop: true }); }, 'Убрать у героя совсем'));
      const main = node('div', 'ku-tpl-card-main');
      main.append(node('span', `ku-tpl-card-title${bare ? ' ku-tpl-card-long' : ''}`, bare ? entry.words[0] : entry.name));
      if (!bare) main.append(node('span', 'ku-tpl-card-body', entry.words.join(' · ')));
      element.append(top, main);
      const foot = node('div', 'ku-tpl-card-foot');
      if (there.length) {
        const first = there[0];
        foot.append(
          signSelect(SIGNS.kind, TASTE_CHOICES, choiceOf(first), value => send({ kind: value }), 'Вид'),
          signSelect(SIGNS.aware, TASTE_AWARE, first.aware ?? 'known', value => send({ aware: value }), 'Знает ли о себе'));
        if (single1) foot.append(signSelect(SIGNS.way, ways, first.way ?? '', value => send({ way: value }), 'Кто кому'));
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
      act('onTaste', { action: 'add', key, text, kind: ui.kind, aware: ui.aware, way: single1 ? ui.way ?? '' : '' });
    };
    const choice = () => [select(Object.fromEntries(Object.entries(TASTE_CHOICES).map(([id, name]) => [id, `${SIGNS.kind[id]} ${name}`])), ui.kind, id => { ui.kind = id; paint(); }, 'Вид'), select(TASTE_AWARE, ui.aware, id => { ui.aware = id; paint(); }, 'Знает ли о себе'),
      ...(single1 ? [select(ways, ui.way ?? '', id => { ui.way = id; paint(); }, 'Кто кому')] : [])];
    const line = node('div', 'ku-tpl-add');
    line.append(field, button('＋ Добавить', 'ku-lg-main', add));
    const marks = node('div', 'ku-tpl-chips');
    const hint = tasteHint(ui);
    marks.append(...choice(), hint.mark);
    block.append(line, marks, hint.panel);
    return block;
  }

  function orientationBlock(view) {
    const block = node('div', 'ku-tpl-make ku-in-part');
    block.dataset.sign = '🧭';
    block.append(node('b', null, 'Ориентация'), node('div', 'ku-lg-note', view.onCard ? 'Хранится на карточке героя, во всех чатах.' : 'У героя нет карточки: хранится только в этом чате.'));
    const now = view.orientation;
    const pick = orientation => act('onIntimOrientation', { id: view.ids[0], orientation });
    const chips = node('div', 'ku-tpl-chips');
    const chip = (label, on, value, title) => {
      const element = choiceButton(label, () => pick(value), title);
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
    if (view.ids.length === 1) head.append(leadBar(view));
    page.append(head);
    if (view.ids.length > 1) { page.append(fetishBlock(view)); return page; }
    const scene = fieldsBlock(view, 'scene', 'Только в интимной сцене', 'Уходит, когда тип сцены «Близость».');
    scene.querySelector('.ku-in-cols').append(textBlock(view));
    page.append(orientationBlock(view),
      fieldsBlock(view, 'always', 'Влияет и вне постели', 'Модель видит это всегда, когда герой в сцене.'),
      fieldsBlock(view, 'jealousy', 'Ревность', 'Модель видит это всегда, когда герой в сцене.'),
      fieldsBlock(view, 'solo', 'Наедине с собой', 'Само действие показывается, только когда герой один; иначе лишь намёками.'),
      fetishBlock(view),
      scene);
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
    tools.append(button('⚙ Шаблоны', '', () => openTemplates?.('variants'), 'Постоянные варианты для карточек, шаблоны фетишей, интимной стороны и ориентации'), button('✕', 'ku-lg-del', close, 'Закрыть'));
    head.append(node('b', null, '💋 Интим'), tools);
    body = node('div', 'ku-tpl-body');
    box.append(head, body);
    document.body.append(box);
    load();
  }

  return { open, close, isOpen: () => Boolean(box), refresh: () => { if (box) load(); } };
}
