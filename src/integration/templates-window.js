/**
 * The window «Шаблоны»: one place to keep the ready phrases of the intimacy dice (Близость) and the saved sets of tastes (Вкусы).
 * Близость: for every group of the dice, take a ready variant away (it can be brought back), delete her own, add a new one.
 * Вкусы: delete a saved set, make a new one from scratch (a name and the tastes in it).
 * Opened from the dice panel of the dock and from the page «Вкусы». textContent only.
 */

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
  const ui = { tab: 'dice', group: '', view: { groups: [], sets: [] }, showHidden: false, texts: {}, draft: { text: '' }, naming: false, setName: '', openSet: '' };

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

    const field = node('input', 'text_pole ku-tpl-input');
    field.type = 'text';
    field.placeholder = 'Свой вариант: например, «под дождём»';
    field.setAttribute('aria-label', 'Свой вариант');
    field.value = ui.texts[group.id] ?? '';
    field.addEventListener('input', () => { ui.texts[group.id] = field.value; });
    const add = () => { const text = (ui.texts[group.id] ?? '').trim(); if (!text) return; delete ui.texts[group.id]; patch({ group: group.id, addCustom: text }, 'Вариант добавлен.'); };
    field.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); add(); } });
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
      const name = node('input', 'text_pole ku-tpl-input');
      name.type = 'text';
      name.placeholder = 'Имя набора, например «Покорный»';
      name.setAttribute('aria-label', 'Имя набора');
      name.value = ui.setName;
      name.addEventListener('input', () => { ui.setName = name.value; });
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
      name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); make(); } });
      naming.append(name, button('Создать', 'ku-lg-btn ku-lg-main', make), button('Отмена', 'ku-lg-btn', () => { ui.naming = false; paint(); }));
      page.append(naming);
    }

    const list = node('div', 'ku-tpl-list');
    for (const set of sets) {
      const row = node('div', 'ku-tpl-row');
      const tick = node('input');
      tick.type = 'checkbox';
      tick.checked = ticked.has(set.id);
      tick.setAttribute('aria-label', `Отметить: ${set.name}`);
      tick.addEventListener('change', () => { if (tick.checked) ticked.add(set.id); else ticked.delete(set.id); paint(); });
      row.append(tick);
      const single = set.items.length === 1;
      if (single) {
        row.append(node('span', 'ku-tpl-text', set.items[0].text));
      } else {
        const open = ui.openSet === set.id;
        row.append(button(`${open ? '▾' : '▸'} Набор «${set.name}» · ${set.items.length}`, 'ku-lg-btn ku-tpl-grow', () => { ui.openSet = open ? '' : set.id; paint(); }));
      }
      row.append(button('🗑', 'ku-lg-btn ku-lg-del', () => act('onTaste', { action: 'removeSet', id: set.id }, 'Удалено.'), 'Удалить'));
      list.append(row);
      if (!single && ui.openSet === set.id) for (const item of set.items) list.append(node('div', 'ku-tpl-sub', item.text));
    }
    if (!sets.length) list.append(node('div', 'ku-lg-note', 'Пока пусто: добавьте первый вкус ниже.'));
    page.append(list);

    const make = node('div', 'ku-tpl-make');
    make.append(node('b', null, 'Новый вкус'));
    const text = node('textarea', 'text_pole ku-tpl-area');
    text.rows = 2;
    text.placeholder = 'Например: когда держат за запястья';
    text.setAttribute('aria-label', 'Вкус');
    text.value = ui.draft.text;
    text.addEventListener('input', () => { ui.draft.text = text.value; });
    make.append(text);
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

  function paint() {
    if (!box || !body) return;
    for (const tab of box.querySelectorAll('[data-tpl-tab]')) tab.classList.toggle('ku-lg-main', tab.dataset.tplTab === ui.tab);
    const top = body.scrollTop;
    body.replaceChildren(ui.tab === 'tastes' ? tastesTab() : diceTab());
    body.scrollTop = top;
  }

  function open(tab = 'dice') {
    close();
    ui.tab = tab === 'tastes' ? 'tastes' : 'dice';
    box = node('div', 'ku-cw ku-tpl');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Шаблоны');
    const head = node('div', 'ku-cw-head');
    head.append(node('b', null, 'Шаблоны'), button('✕', 'ku-lg-btn ku-lg-del', close, 'Закрыть'));
    const bar = node('div', 'ku-cw-bar');
    for (const [id, label] of [['dice', '🎲 Близость'], ['tastes', '🔥 Вкусы']]) {
      const tabButton = button(label, 'ku-lg-btn', () => { ui.tab = id; paint(); });
      tabButton.dataset.tplTab = id;
      bar.append(tabButton);
    }
    body = node('div', 'ku-tpl-body');
    box.append(head, bar, body);
    document.body.append(box);
    paint();
    load();
  }

  return { open, close, isOpen: () => Boolean(box) };
}
