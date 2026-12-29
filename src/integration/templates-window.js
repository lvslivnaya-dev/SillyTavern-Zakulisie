/**
 * The window «Шаблоны»: one place to keep the ready phrases of the intimacy dice (Близость), the saved sets of fetishes and the texts of the intimate side.
 * Близость: for every group of the dice, take a ready variant away (it can be brought back), delete her own, add a new one.
 * Вкусы: delete a saved set, make a new one from scratch (a name and the tastes in it).
 * Opened from the dice panel of the dock and from the page «Вкусы». textContent only.
 */

import { ORIENTATIONS } from '../core/intim.js';
import { growField } from '../ui/grow-field.js';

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
  const ui = { tab: 'dice', group: '', view: { groups: [], sets: [] }, showHidden: false, texts: {}, draft: { text: '' }, naming: false, setName: '', openSet: '', renaming: '', textName: '', textBody: '', orientName: '', orientText: '' };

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

  const patch = (value, done) => act('onDiceSettings', { patch: value }, done);

  function diceTab() {
    const page = node('div', 'ku-tpl-page');
    const groups = ui.view.groups ?? [];
    if (!groups.length) { page.append(node('div', 'ku-lg-note', 'Групп пока нет.')); return page; }
    if (!groups.some(group => group.id === ui.group)) ui.group = groups[0].id;
    const tabs = node('div', 'ku-tpl-chips');
    for (const group of groups) {
      tabs.append(button(`${group.icon} ${group.label}`, `ku-lg-btn${ui.group === group.id ? ' ku-lg-main' : ''}`, () => { ui.group = group.id; paint(); }));
    }
    page.append(tabs);
    const group = groups.find(item => item.id === ui.group);
    const live = group.options.filter(option => !option.hidden);
    const gone = group.options.filter(option => option.hidden);

    page.append(node('div', 'ku-lg-note', `${group.label}: ${live.length} ${live.length === 1 ? 'вариант' : 'вариантов'}. Корзина убирает вариант из кубика; готовые можно вернуть ниже, свои удаляются насовсем.`));
    const list = node('div', 'ku-tpl-list');
    for (const option of live) {
      const row = node('div', 'ku-tpl-row');
      row.append(node('span', 'ku-tpl-text', option.text));
      if (option.custom) row.append(node('span', 'ku-lg-badge', 'своё'));
      row.append(button('🗑', 'ku-lg-btn ku-lg-del', () => patch(option.custom ? { group: group.id, removeCustom: option.id } : { group: group.id, option: option.id, hidden: true }), option.custom ? 'Удалить насовсем' : 'Убрать из кубика'));
      list.append(row);
    }
    if (!live.length) list.append(node('div', 'ku-lg-note', 'В этой группе ничего не осталось: добавьте своё или верните готовое.'));
    page.append(list);

    const field = growField({ value: ui.texts[group.id] ?? '', label: 'Свой вариант', placeholder: 'Свой вариант: например, «под дождём»', onInput: value => { ui.texts[group.id] = value; }, submit: () => add() });
    const add = () => { const text = (ui.texts[group.id] ?? '').trim(); if (!text) return; delete ui.texts[group.id]; patch({ group: group.id, addCustom: text }, 'Вариант добавлен.'); };
    page.append(node('div', 'ku-tpl-add', null));
    page.lastChild.append(field, button('＋ Добавить', 'ku-lg-btn ku-lg-main', add));

    if (gone.length) {
      const head = button(`${ui.showHidden ? '▾' : '▸'} Убранные готовые · ${gone.length}`, 'ku-lg-btn', () => { ui.showHidden = !ui.showHidden; paint(); });
      page.append(head);
      if (ui.showHidden) {
        const back = node('div', 'ku-tpl-list');
        for (const option of gone) {
          const row = node('div', 'ku-tpl-row ku-tpl-off');
          row.append(node('span', 'ku-tpl-text', option.text), button('↩ Вернуть', 'ku-lg-btn', () => patch({ group: group.id, option: option.id, hidden: false })));
          back.append(row);
        }
        page.append(back);
      }
    }
    return page;
  }

  const ticked = new Set();

  /** The tastes as the list shows them: one taste is a set of one, a set of several opens to its tastes. */
  function tastesTab() {
    const page = node('div', 'ku-tpl-page');
    const sets = ui.view.sets ?? [];
    for (const id of [...ticked]) if (!sets.some(set => set.id === id)) ticked.delete(id);
    page.append(node('div', 'ku-lg-note', 'Сохранённые вкусы и наборы. Вкус создаётся отдельно; отметьте несколько галочками и соберите из них набор. Вид («нравится…») и «знает ли о себе» выбираются, когда шаблон вставляют в чей-то вкус, на странице «Вкусы».'));

    const bar = node('div', 'ku-tpl-chips');
    bar.append(button(`Создать набор${ticked.size ? ` (${ticked.size})` : ''}`, 'ku-lg-btn ku-lg-main', () => {
      if (!ticked.size) { notify?.('Отметьте галочками вкусы для набора.', true); return; }
      ui.naming = !ui.naming;
      paint();
    }, 'Собрать набор из отмеченных вкусов'));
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
      const bare = single && set.items[0].text === set.name; // named by its own text: nothing more to show
      const full = set.items.map(item => item.text).join('\n');
      const row = node('div', `ku-tpl-row ku-tpl-card${open ? ' ku-on' : ''}`);
      const top = node('div', 'ku-tpl-card-top');
      const tick = node('input');
      tick.type = 'checkbox';
      tick.checked = ticked.has(set.id);
      tick.setAttribute('aria-label', `Отметить: ${set.name}`);
      tick.addEventListener('change', () => { if (tick.checked) ticked.add(set.id); else ticked.delete(set.id); paint(); });
      top.append(tick, node('span', 'ku-tpl-card-count', single ? '' : `${set.items.length} ${set.items.length < 5 ? 'вкуса' : 'вкусов'}`));
      top.append(button('✎', 'ku-lg-btn', () => { ui.renaming = set.id; paint(); }, 'Дать короткое название'),
        button('🗑', 'ku-lg-btn ku-lg-del', () => act('onTaste', { action: 'removeSet', id: set.id }, 'Удалено.'), 'Удалить'));
      row.append(top);

      if (ui.renaming === set.id) {
        const input = node('input', 'ku-tpl-rename');
        input.type = 'text';
        input.maxLength = 80;
        input.value = bare ? '' : set.name;
        input.placeholder = 'Короткое название';
        input.setAttribute('aria-label', 'Название шаблона');
        const save = () => { ui.renaming = ''; act('onTaste', { action: 'renameSet', id: set.id, name: input.value }, 'Переименовано.'); };
        input.addEventListener('keydown', event => {
          if (event.key === 'Enter') { event.preventDefault(); save(); }
          if (event.key === 'Escape') { ui.renaming = ''; paint(); }
        });
        row.append(input, button('Сохранить', 'ku-lg-btn ku-lg-main', save));
        queueMicrotask(() => input.focus?.());
      } else {
        const main = button('', 'ku-tpl-card-main', () => { ui.openSet = open ? '' : set.id; paint(); }, full);
        main.append(node('span', `ku-tpl-card-title${bare ? ' ku-tpl-card-long' : ''}`, set.name));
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
    if (!sets.length) list.append(node('div', 'ku-lg-note', 'Пока пусто: добавьте первый вкус ниже.'));
    page.append(list);

    const make = node('div', 'ku-tpl-make');
    make.append(node('b', null, 'Новый вкус'));
    make.append(growField({ value: ui.draft.text, rows: 3, label: 'Вкус', placeholder: 'Например: когда держат за запястья', onInput: value => { ui.draft.text = value; } }));
    make.append(button('＋ Добавить вкус', 'ku-lg-btn ku-lg-main', async () => {
      const value = ui.draft.text.trim();
      if (!value) { notify?.('Впишите вкус.', true); return; }
      try {
        await call('onTasteSetMake', { name: value, items: [{ text: value }] });
        notify?.('Вкус сохранён.');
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
    page.append(node('div', 'ku-lg-note', 'Готовые тексты об интимной стороне. Вставляются в карточку героя в окне «Интим».'));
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

  /** The ready orientations and her own ones: a name and what it means. */
  function orientTab() {
    const page = node('div', 'ku-tpl-page');
    page.append(node('div', 'ku-lg-note', 'Ориентация выбирается в карточке героя в окне «Интим» и уходит модели.'));
    const list = node('div', 'ku-tpl-list');
    for (const item of ORIENTATIONS) {
      const row = node('div', 'ku-tpl-row');
      row.append(node('span', 'ku-tpl-text', item.name), node('span', 'ku-lg-badge', 'готовая'));
      list.append(row);
    }
    for (const item of ui.view.orientations ?? []) {
      const row = node('div', 'ku-tpl-row');
      row.append(node('span', 'ku-tpl-text', item.text ? `${item.name} — ${item.text}` : item.name),
        button('🗑', 'ku-lg-btn ku-lg-del', () => act('onOrientationSetRemove', { id: item.id }, 'Удалено.'), 'Удалить'));
      list.append(row);
    }
    page.append(list);

    const make = node('div', 'ku-tpl-make');
    make.append(node('b', null, 'Своя ориентация'));
    const name = growField({ value: ui.orientName, label: 'Название ориентации', placeholder: 'Название, например «демисексуал»', onInput: value => { ui.orientName = value; }, submit: () => text.focus() });
    const text = growField({ value: ui.orientText, rows: 4, label: 'Описание ориентации', placeholder: 'Что это значит для героя', onInput: value => { ui.orientText = value; } });
    make.append(name, text, button('＋ Добавить ориентацию', 'ku-lg-btn ku-lg-main', async () => {
      try {
        await call('onOrientationSetMake', { name: ui.orientName, text: ui.orientText });
        notify?.('Сохранено.');
        ui.orientName = '';
        ui.orientText = '';
        changed?.();
      } catch (error) { notify?.(error?.message || String(error), true); }
      await load();
    }));
    page.append(make);
    return page;
  }

  function paint() {
    if (!box || !body) return;
    for (const tab of box.querySelectorAll('[data-tpl-tab]')) {
      tab.classList.toggle('ku-on', tab.dataset.tplTab === ui.tab);
      tab.setAttribute('aria-pressed', String(tab.dataset.tplTab === ui.tab));
    }
    const top = body.scrollTop;
    body.replaceChildren((TABS[ui.tab] ?? diceTab)());
    body.scrollTop = top;
  }

  function open(tab = 'dice') {
    close();
    ui.tab = TABS[tab] ? tab : 'dice';
    box = node('div', 'ku-cw ku-tpl');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Шаблоны');
    const head = node('div', 'ku-cw-head');
    head.append(node('b', null, 'Шаблоны'), button('✕', 'ku-lg-btn ku-lg-del', close, 'Закрыть'));
    const bar = node('div', 'ku-tabs');
    for (const [id, label] of [['dice', '🎲 Близость'], ['tastes', '💋 Фетиши'], ['texts', '📝 Интимная сторона'], ['orient', '🧭 Ориентация']]) {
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

  const TABS = { dice: diceTab, tastes: tastesTab, texts: textsTab, orient: orientTab };

  return { open, close, isOpen: () => Boolean(box) };
}
