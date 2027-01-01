/**
 * The window «Шаблоны»: her permanent variants for the fields of the page «Интим», the saved sets of fetishes,
 * and the texts for «Своими словами». Opened from the page «Интим» and from «Вкусы». textContent only.
 */

import { INTIM_FIELDS, ORIENTATIONS } from '../core/intim.js';
import { namedByText } from '../core/tastes.js';
import { growField } from '../ui/grow-field.js';
import { tasteHint } from '../ui/taste-hint.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(text, className, onClick, title) {
  const element = node('button', className, text);
  element.type = 'button';
  if (title) element.title = title;
  element.addEventListener('click', onClick);
  return element;
}

/**
 * @param deps { call(op, payload) → promise, notify(text, danger), changed?() }
 * @returns { open(tab?), close(), isOpen() }
 */
export function createTemplatesWindow({ call, notify, changed }) {
  let box = null;
  let body = null;
  const ui = { tab: 'tastes', view: { sets: [] }, texts: {}, draft: { text: '' }, naming: false, setName: '', openSet: '', renaming: '', textName: '', textBody: '', orientName: '', orientText: '', variantText: {} };

  function close() {
    box?.remove();
    box = null;
    body = null;
  }

  async function load() {
    try { ui.view = await call('onTemplatesView', {}); } catch (error) { notify?.(error?.message || String(error), true); }
    paint();
  }

  async function act(op, payload, done) {
    try {
      await call(op, payload);
      if (done) notify?.(done);
      changed?.();
    } catch (error) { notify?.(error?.message || String(error), true); }
    await load();
  }


  const ticked = new Set();

  function tastesTab() {
    const page = node('div', 'ku-tpl-page');
    const sets = ui.view.sets ?? [];
    for (const id of [...ticked]) if (!sets.some(set => set.id === id)) ticked.delete(id);
    page.append(node('div', 'ku-lg-note', 'Сохранённые фетиши и наборы. Фетиш создаётся отдельно; отметьте несколько галочками и соберите из них набор. Вид («нравится…») и «знает ли о себе» выбираются, когда его включают герою в окне «Интим».'));

    const bar = node('div', 'ku-tpl-chips');
    bar.append(button(`Создать набор${ticked.size ? ` (${ticked.size})` : ''}`, 'ku-lg-btn ku-lg-main', () => {
      if (!ticked.size) { notify?.('Отметьте галочками фетиши для набора.', true); return; }
      ui.naming = !ui.naming;
      paint();
    }, 'Собрать набор из отмеченных фетишей'));
    if (ticked.size) bar.append(button('Снять галочки', 'ku-lg-btn', () => { ticked.clear(); ui.naming = false; paint(); }));
    page.append(bar);

    if (ui.naming && ticked.size) {
      const naming = node('div', 'ku-tpl-add');
      const name = growField({ value: ui.setName, label: 'Имя набора', placeholder: 'Имя набора, например «Покорный»', onInput: value => { ui.setName = value; }, submit: () => make() });
      const make = async () => {
        const items = sets.filter(set => ticked.has(set.id)).flatMap(set => set.items);
        try {
          await call('onTasteSetMake', { name: ui.setName, items });
          notify?.('Набор создан.');
          ticked.clear();
          ui.naming = false;
          ui.setName = '';
          changed?.();
        } catch (error) { notify?.(error?.message || String(error), true); }
        await load();
      };
      naming.append(name, button('Создать', 'ku-lg-btn ku-lg-main', make), button('Отмена', 'ku-lg-btn', () => { ui.naming = false; paint(); }));
      page.append(naming);
    }

    // small cards of one size: a name (or the whole text, when the taste has no separate name) and a few lines of text; the rest opens under the card
    const list = node('div', 'ku-tpl-list ku-tpl-cards');
    for (const set of sets) {
      const open = ui.openSet === set.id;
      const single = set.items.length === 1;
      const bare = single && namedByText(set.name, set.items[0].text); // named by its own text: nothing more to show
      const full = set.items.map(item => item.text).join('\n');
      const row = node('div', `ku-tpl-row ku-tpl-card${open ? ' ku-on' : ''}`);
      const top = node('div', 'ku-tpl-card-top');
      const tick = node('input');
      tick.type = 'checkbox';
      tick.checked = ticked.has(set.id);
      tick.setAttribute('aria-label', `Отметить: ${set.name}`);
      tick.addEventListener('change', () => { if (tick.checked) ticked.add(set.id); else ticked.delete(set.id); paint(); });
      top.append(tick, node('span', 'ku-tpl-card-count', single ? '' : `${set.items.length} ${set.items.length < 5 ? 'фетиша' : 'фетишей'}`));
      top.append(button('✎', 'ku-lg-btn', () => { ui.renaming = set.id; ui.editText = set.items.map(item => item.text).join('\n'); paint(); }, 'Изменить текст и название'),
        button('🗑', 'ku-lg-btn ku-lg-del', () => act('onTaste', { action: 'removeSet', id: set.id }, 'Удалено.'), 'Удалить'));
      row.append(top);

      if (ui.renaming === set.id) {
        const input = node('input', 'ku-tpl-rename');
        input.type = 'text';
        input.maxLength = 80;
        input.value = bare ? '' : set.name;
        input.placeholder = 'Короткое название';
        input.setAttribute('aria-label', 'Название шаблона');
        const before = set.items.map(item => item.text).join('\n');
        const save = () => {
          ui.renaming = '';
          if (ui.editText.trim() === before) { act('onTaste', { action: 'renameSet', id: set.id, name: input.value }, 'Переименовано.'); return; }
          act('onTaste', { action: 'editSet', id: set.id, text: ui.editText, name: input.value }, 'Сохранено.');
        };
        const words = growField({ value: ui.editText, rows: single ? 3 : set.items.length + 1, label: 'Текст фетиша', placeholder: single ? '' : 'Каждый фетиш с новой строки', onInput: value => { ui.editText = value; } });
        row.classList.add('ku-tpl-editing');
        input.addEventListener('keydown', event => {
          if (event.key === 'Enter') { event.preventDefault(); save(); }
          if (event.key === 'Escape') { ui.renaming = ''; paint(); }
        });
        row.append(words, input, button('Сохранить', 'ku-lg-btn ku-lg-main', save));
        queueMicrotask(() => words.focus?.());
      } else {
        const main = button('', 'ku-tpl-card-main', () => { ui.openSet = open ? '' : set.id; paint(); }, full);
        main.append(node('span', `ku-tpl-card-title${bare ? ' ku-tpl-card-long' : ''}`, bare ? set.items[0].text : set.name));
        if (!bare) main.append(node('span', 'ku-tpl-card-body', single ? set.items[0].text : set.items.map(item => item.text).join(' · ')));
        row.append(main);
      }
      list.append(row);
      if (open) {
        const detail = node('div', 'ku-tpl-card-open');
        for (const item of set.items) detail.append(node('div', 'ku-tpl-sub', item.text));
        list.append(detail);
      }
    }
    if (!sets.length) list.append(node('div', 'ku-lg-note', 'Пока пусто: добавьте первый фетиш ниже.'));
    page.append(list);

    const make = node('div', 'ku-tpl-make');
    const head = node('div', 'ku-hint-head');
    const field = growField({ value: ui.draft.text, rows: 3, label: 'Фетиш', placeholder: 'Например: когда держат за запястья', onInput: value => { ui.draft.text = value; } });
    const hint = tasteHint(ui);
    head.append(node('b', null, 'Новый фетиш'), hint.mark);
    make.append(head, hint.panel, field);
    make.append(button('＋ Добавить фетиш', 'ku-lg-btn ku-lg-main', async () => {
      const value = ui.draft.text.trim();
      if (!value) { notify?.('Впишите фетиш.', true); return; }
      try {
        await call('onTasteSetMake', { name: value, items: [{ text: value }] });
        notify?.('Фетиш сохранён.');
        ui.draft.text = '';
        changed?.();
      } catch (error) { notify?.(error?.message || String(error), true); }
      await load();
    }));
    page.append(make);
    return page;
  }

  /** Ready texts about the intimate side, put into a hero from the window «Интим». */
  function textsTab() {
    const page = node('div', 'ku-tpl-page');
    const texts = ui.view.texts ?? [];
    page.append(node('div', 'ku-lg-note', 'Готовые тексты для поля «Своими словами». Вставляются в карточку героя в окне «Интим».'));
    const list = node('div', 'ku-tpl-list');
    for (const item of texts) {
      const row = node('div', 'ku-tpl-row');
      const open = ui.openSet === item.id;
      row.append(button(`${open ? '▾' : '▸'} ${item.name}`, 'ku-lg-btn ku-tpl-grow', () => { ui.openSet = open ? '' : item.id; paint(); }),
        button('🗑', 'ku-lg-btn ku-lg-del', () => act('onIntimSetRemove', { id: item.id }, 'Удалено.'), 'Удалить'));
      list.append(row);
      if (open) list.append(node('div', 'ku-tpl-sub', item.text));
    }
    if (!texts.length) list.append(node('div', 'ku-lg-note', 'Пока пусто: добавьте первый шаблон ниже.'));
    page.append(list);

    const make = node('div', 'ku-tpl-make');
    make.append(node('b', null, 'Новый шаблон'));
    const name = growField({ value: ui.textName, label: 'Название шаблона', placeholder: 'Название, например «Нетерпеливый»', onInput: value => { ui.textName = value; }, submit: () => text.focus() });
    const text = growField({ value: ui.textBody, rows: 10, label: 'Текст шаблона', placeholder: 'Как ведёт себя в близости и на подступах к ней', onInput: value => { ui.textBody = value; } });
    make.append(name, text, button('＋ Добавить шаблон', 'ku-lg-btn ku-lg-main', async () => {
      try {
        await call('onIntimSetMake', { name: ui.textName, text: ui.textBody });
        notify?.('Шаблон сохранён.');
        ui.textName = '';
        ui.textBody = '';
        changed?.();
      } catch (error) { notify?.(error?.message || String(error), true); }
      await load();
    }));
    page.append(make);
    return page;
  }

  /** The variants that come with the extension, shown for reference: they cannot be removed. */
  function readyList(names, own = [], remove) {
    const line = node('div', 'ku-tpl-chips');
    for (const name of names) line.append(node('span', 'ku-in-ready', name));
    // her own stand in the same row and look the same, with a cross at the end
    for (const item of own) {
      const chip = node('span', 'ku-in-ready ku-in-mine', item.name);
      if (item.text) chip.title = item.text;
      const cross = button('✕', 'ku-in-cross', () => remove(item.id), `Удалить «${item.name}»`);
      chip.append(cross);
      line.append(chip);
    }
    return line;
  }

  /** The card of orientations: the ready ones, then her own with what each means. */
  function orientCard() {
    const card = node('div', 'ku-tpl-make ku-in-field');
    card.dataset.variantField = 'orientation';
    card.append(node('b', null, 'Ориентация'), readyList(ORIENTATIONS.map(item => item.name), ui.view.orientations ?? [],
      id => act('onOrientationSetRemove', { id }, 'Удалено.')));
    const name = growField({ value: ui.orientName, label: 'Название ориентации', placeholder: 'Название, например «демисексуал»', onInput: value => { ui.orientName = value; }, submit: () => text.focus() });
    const text = growField({ value: ui.orientText, rows: 4, label: 'Описание ориентации', placeholder: 'Что это значит для героя', onInput: value => { ui.orientText = value; } });
    card.append(name, text, button('＋ Добавить ориентацию', 'ku-lg-btn ku-lg-main', async () => {
      try {
        await call('onOrientationSetMake', { name: ui.orientName, text: ui.orientText });
        notify?.('Сохранено.');
        ui.orientName = '';
        ui.orientText = '';
        changed?.();
      } catch (error) { notify?.(error?.message || String(error), true); }
      await load();
    }));
    return card;
  }

  /** Her permanent variants: one card per field of the page «Интим»; they stand in the list in every chat. */
  function variantsTab() {
    const page = node('div', 'ku-tpl-page');
    page.append(node('div', 'ku-lg-note', 'Сверху в каждой карточке готовые варианты, ниже твои. Свой вариант появится кнопкой у всех героев и во всех чатах.'));
    page.append(orientCard());
    const grid = node('div', 'ku-in-cols');
    for (const field of INTIM_FIELDS) {
      const card = node('div', 'ku-tpl-make ku-in-field');
      card.dataset.variantField = field.id;
      card.append(node('b', null, field.label));
      const own = (ui.view.variants ?? []).filter(entry => entry.field === field.id);
      if (field.options.length || own.length) card.append(readyList(field.options.map(([, name]) => name), own, id => act('onIntimVariantRemove', { id }, 'Удалено.')));
      const add = () => {
        const name = (ui.variantText[field.id] ?? '').trim();
        if (!name) { notify?.('Впишите вариант.', true); return; }
        delete ui.variantText[field.id];
        act('onIntimVariantMake', { field: field.id, name }, 'Сохранено.');
      };
      const line = node('div', 'ku-tpl-add');
      line.append(growField({ value: ui.variantText[field.id] ?? '', label: field.label, placeholder: 'Новый вариант', onInput: value => { ui.variantText[field.id] = value; }, submit: add }),
        button('＋', 'ku-lg-btn ku-lg-main', add, 'Добавить'));
      card.append(line);
      grid.append(card);
    }
    page.append(grid);
    return page;
  }

  function paint() {
    if (!box || !body) return;
    for (const tab of box.querySelectorAll('[data-tpl-tab]')) {
      tab.classList.toggle('ku-on', tab.dataset.tplTab === ui.tab);
      tab.setAttribute('aria-pressed', String(tab.dataset.tplTab === ui.tab));
    }
    const top = body.scrollTop;
    body.replaceChildren((TABS[ui.tab] ?? tastesTab)());
    body.scrollTop = top;
  }

  function open(tab = 'tastes') {
    close();
    ui.tab = TABS[tab] ? tab : 'tastes';
    box = node('div', 'ku-cw ku-tpl');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Шаблоны');
    const head = node('div', 'ku-cw-head');
    head.append(node('b', null, 'Шаблоны'), button('✕', 'ku-lg-btn ku-lg-del', close, 'Закрыть'));
    const bar = node('div', 'ku-tabs');
    for (const [id, label] of [['variants', '🧩 Карточки «Интим»'], ['tastes', '💋 Фетиши'], ['texts', '📝 Своими словами']]) {
      const tabButton = button(label, 'ku-tab', () => { ui.tab = id; paint(); });
      tabButton.dataset.tplTab = id;
      bar.append(tabButton);
    }
    body = node('div', 'ku-tpl-body');
    box.append(head, bar, body);
    document.body.append(box);
    paint();
    load();
  }

  const TABS = { variants: variantsTab, tastes: tastesTab, texts: textsTab };

  return { open, close, isOpen: () => Boolean(box) };
}
