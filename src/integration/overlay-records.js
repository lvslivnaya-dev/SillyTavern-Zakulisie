/**
 * «Записи» in the left drawer: the tensions and the headcanons of this chat in one list, newest first,
 * with what the page «Отношения → Записи» can do: add, edit, pin, switch off, «вспомнить сейчас», delete.
 * A record that appears while the drawer is open is marked «новое»: the chronicler's finds are seen as they come.
 * Cards wear the colours of the theme (style.css, .ku-lg-*). textContent only.
 */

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

// Memories are milestones among the events now (core/milestones.js): not a kind of record here.
const TYPES = {
  tension: { label: 'Напряжение', plural: 'Напряжения', mark: '⚡', add: 'onAddTension' },
  headcanon: { label: 'Хедканон', plural: 'Хедканоны', mark: '#', add: 'onAddHeadcanons' },
};
/** How long a new record keeps its mark, and how many show before «Показать ещё». */
const FRESH_MS = 120_000;
const PAGE = 40;

function stamp(item) {
  const time = Date.parse(item.timestamp || item.createdAt || item.date || '');
  return Number.isFinite(time) ? time : 0;
}

/**
 * @param deps { panes, rerender(),
 *   view() → { enabled, people: [{ id, name }], tensions (collectRecords), headcanons: [{ key, ids, items }] },
 *   call(op, payload) → promise|value   (the callbacks of the studio: onAddMemory, onUpdateRecord, onUpdateHeadcanon, …),
 *   chatKey() → string, openStudio(tab), notify(text, danger) }
 * @returns {() => void} the way to take the pane away
 */
export function registerRecordsPane({ panes, rerender, view, call, chatKey, openStudio, notify }) {
  const ui = { tab: 'all', person: '', formOpen: false, shown: PAGE };
  const draft = { kind: 'tension', text: '', who: new Set(), intensity: 3 };
  const armed = new Set();
  let edit = null; // { type, id, text, intensity }
  let seen = null;
  let seenKey = '';
  const fresh = new Map();

  async function run(op, payload, done) {
    armed.clear();
    try {
      const result = await call(op, payload);
      if (done) notify?.(typeof done === 'function' ? done(result) : done);
      return true;
    } catch (error) { notify?.(error?.message || String(error), true); return false; } finally { rerender(); }
  }

  /** The three kinds as one list of the same shape. */
  function gather(data) {
    const list = [];
    for (const item of data.tensions ?? []) list.push({ type: 'tension', id: item.id, text: item.text ?? '', who: item.participantIds ?? [], intensity: item.intensity, pinned: Boolean(item.pinned), off: Boolean(item.disabled), time: stamp(item), owner: { kind: 'tension', shared: !item.relationshipId, relationshipId: item.relationshipId ?? undefined, itemId: item.id } });
    for (const line of data.headcanons ?? []) {
      for (const item of line.items ?? []) list.push({ type: 'headcanon', id: item.id, text: item.text ?? '', who: line.ids ?? [], pinned: Boolean(item.pinned), off: item.enabled === false, time: stamp(item), owner: { key: line.key, id: item.id } });
    }
    // newest first; the ones without a date keep the order they were written in, the latest on top
    return list.map((item, order) => ({ ...item, order })).sort((left, right) => right.time - left.time || right.order - left.order);
  }

  function markFresh(list) {
    const key = String(chatKey?.() ?? '');
    if (seen === null || key !== seenKey) { seen = new Set(list.map(item => `${item.type}:${item.id}`)); seenKey = key; fresh.clear(); edit = null; return; }
    const now = Date.now();
    for (const item of list) {
      const mark = `${item.type}:${item.id}`;
      if (!seen.has(mark)) { seen.add(mark); fresh.set(mark, now); }
    }
    for (const [mark, at] of fresh) if (now - at > FRESH_MS) fresh.delete(mark);
  }

  function peopleToggles(data, chosen, onToggle) {
    const row = node('div', 'ku-lg-acts ku-rc-people');
    for (const person of data.people) {
      const on = chosen.has(person.id);
      const toggle = button(person.name, on ? 'ku-lg-main' : '', () => { onToggle(person.id, !on); rerender(); }, on ? 'Убрать из участников' : 'Добавить в участники');
      toggle.setAttribute('aria-pressed', String(on));
      row.append(toggle);
    }
    return row;
  }

  function addForm(data) {
    const box = node('div', 'ku-lg-card ku-rc-form');
    box.append(button(ui.formOpen ? '▾ Новая запись' : '＋ Новая запись', 'ku-lg-fold', () => { ui.formOpen = !ui.formOpen; rerender(); }));
    if (!ui.formOpen) return box;
    const kinds = node('div', 'ku-lg-acts');
    for (const [id, info] of Object.entries(TYPES)) kinds.append(button(`${info.mark} ${info.label}`, draft.kind === id ? 'ku-lg-main' : '', () => { draft.kind = id; rerender(); }));
    box.append(kinds);
    const text = node('textarea', 'text_pole ku-lg-input ku-rc-text');
    text.rows = 3;
    text.value = draft.text;
    text.dataset.kuField = 'rec-text';
    text.placeholder = draft.kind === 'headcanon' ? 'Один факт — один хедканон. Несколько — каждый с новой строки.' : `Опишите: ${TYPES[draft.kind].label.toLowerCase()}…`;
    text.setAttribute('aria-label', 'Текст записи');
    text.addEventListener('input', () => { draft.text = text.value; });
    box.append(text);
    box.append(node('div', 'ku-lg-note', draft.kind === 'headcanon' ? 'Участники: отметьте двоих (пара) или больше (группа).' : 'Участники: никто не отмечен — запись общая для чата.'));
    box.append(peopleToggles(data, draft.who, (id, on) => { if (on) draft.who.add(id); else draft.who.delete(id); }));
    if (draft.kind !== 'headcanon') box.append(intensityRow(draft.intensity, value => { draft.intensity = value; }));
    const add = button('Добавить', 'ku-lg-main', async () => {
      const textValue = draft.text.trim();
      if (!textValue) { notify?.('Сначала напишите текст записи.', true); return; }
      const ids = [...draft.who];
      let ok;
      if (draft.kind === 'headcanon') {
        if (ids.length < 2) { notify?.('Для хедканона отметьте хотя бы двух участников.', true); return; }
        let key = '';
        try { key = await call('onHeadcanonKey', { ids }); } catch (error) { notify?.(error?.message || String(error), true); return; }
        ok = await run('onAddHeadcanons', { key, texts: textValue.split('\n').map(line => line.trim()).filter(Boolean) }, added => (added ? `Добавлено хедканонов: ${added}` : 'Такие хедканоны уже есть'));
      } else {
        ok = await run(TYPES[draft.kind].add, { participantIds: ids, knownBy: ids, text: textValue, intensity: draft.intensity }, 'Запись добавлена');
      }
      if (ok) draft.text = '';
      rerender();
    });
    const row = node('div', 'ku-lg-acts');
    row.append(add);
    box.append(row);
    return box;
  }

  function intensityRow(value, onPick) {
    const row = node('div', 'ku-lg-acts ku-rc-intensity');
    row.append(node('span', 'ku-lg-note', 'Сила:'));
    for (let level = 1; level <= 5; level += 1) {
      const dot = button(String(level), level === value ? 'ku-lg-main' : '', () => { onPick(level); rerender(); }, level === 1 ? '1: фон, почти не влияет' : level === 5 ? '5: определяет поведение' : `Интенсивность ${level}`);
      dot.setAttribute('aria-pressed', String(level === value));
      row.append(dot);
    }
    return row;
  }

  function recordCard(data, item, nameOf) {
    const mark = `${item.type}:${item.id}`;
    const card = node('div', `ku-lg-card ku-rc-card ku-rc-${item.type}${item.off ? ' closed' : ''}${fresh.has(mark) ? ' fresh' : ''}`);
    const head = node('div', 'ku-lg-head');
    head.append(node('span', 'ku-lg-who', `${TYPES[item.type].mark} ${TYPES[item.type].label}`));
    if (!item.who.length) head.append(node('span', 'ku-lg-badge', 'общее'));
    for (const id of item.who) head.append(node('span', 'ku-lg-badge', nameOf(id)));
    if (item.intensity) head.append(node('span', 'ku-lg-badge', `${'●'.repeat(Math.max(0, Math.min(5, Number(item.intensity) || 0)))}`));
    if (fresh.has(mark)) head.append(node('span', 'ku-lg-badge ku-ch-new', 'новое'));
    if (item.pinned) head.append(node('span', 'ku-lg-badge', '📌'));
    if (item.off) head.append(node('span', 'ku-lg-badge', 'выключено'));
    card.append(head);

    if (edit && edit.type === item.type && edit.id === item.id) {
      const text = node('textarea', 'text_pole ku-lg-input ku-rc-text');
      text.rows = 4;
      text.value = edit.text;
      text.dataset.kuField = 'rec-edit';
      text.setAttribute('aria-label', 'Текст записи');
      text.addEventListener('input', () => { edit.text = text.value; });
      card.append(text);
      if (item.type !== 'headcanon') card.append(intensityRow(edit.intensity, value => { edit.intensity = value; }));
      const row = node('div', 'ku-lg-acts');
      row.append(
        button('Сохранить', 'ku-lg-main', async () => {
          const next = edit;
          if (!next.text.trim()) { notify?.('Текст не может быть пустым.', true); return; }
          const ok = item.type === 'headcanon'
            ? await run('onUpdateHeadcanon', { key: item.owner.key, id: item.id, text: next.text }, 'Сохранено')
            : await run('onUpdateRecord', { ...item.owner, changes: { text: next.text.trim(), intensity: next.intensity } }, 'Сохранено');
          if (ok) { edit = null; rerender(); }
        }),
        button('Отмена', '', () => { edit = null; rerender(); }),
      );
      card.append(row);
      return card;
    }

    card.append(node('div', 'ku-lg-text', item.text));
    const row = node('div', 'ku-lg-acts');
    const pin = () => (item.type === 'headcanon'
      ? run('onUpdateHeadcanon', { key: item.owner.key, id: item.id, pinned: !item.pinned })
      : run('onUpdateRecord', { ...item.owner, changes: { pinned: !item.pinned } }));
    const toggle = () => (item.type === 'headcanon'
      ? run('onUpdateHeadcanon', { key: item.owner.key, id: item.id, enabled: item.off })
      : run('onToggleRecord', { ...item.owner, disabled: !item.off }));
    const sure = armed.has(mark);
    row.append(
      button('▶', 'ku-lg-main', () => run('onRecallRecord', { text: item.text }, 'Всплывёт в следующем ответе'), 'Вспомнить сейчас: в следующем ответе это всплывёт в сцене'),
      button(item.pinned ? '📌' : '📍', '', pin, item.pinned ? 'Открепить: снова отбирать по сцене' : 'Закрепить: отправлять всегда, мимо отбора и лимита'),
      button('✎', '', () => { edit = { type: item.type, id: item.id, text: item.text, intensity: Number(item.intensity) || 3 }; rerender(); }, 'Изменить текст'),
      button(item.off ? '○' : '●', '', toggle, item.off ? 'Включить: запись снова пойдёт модели' : 'Выключить: запись не пойдёт модели'),
      button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', () => {
        if (!sure) { armed.clear(); armed.add(mark); rerender(); return; }
        if (item.type === 'headcanon') run('onRemoveHeadcanon', { key: item.owner.key, id: item.id }, 'Удалено');
        else run('onRemoveRecord', item.owner, 'Удалено');
      }, 'Удалить запись'),
    );
    card.append(row);
    return card;
  }

  function render(container) {
    container.replaceChildren();
    const page = node('div', 'ku-lg-page ku-rc-page');
    container.append(page);
    let data = null;
    try { data = view(); } catch (error) { console.error('[Kulisy] The records could not be read.', error); }
    if (!data?.enabled) { page.append(node('div', 'ku-lg-note', 'Закулисье выключено.')); return; }
    const names = new Map(data.people.map(person => [person.id, person.name]));
    const nameOf = id => names.get(id) ?? id;
    const all = gather(data);
    markFresh(all);

    const counts = { all: all.length, tension: 0, headcanon: 0 };
    for (const item of all) counts[item.type] += 1;
    const tabs = node('div', 'ku-lg-acts ku-rc-tabs');
    for (const [id, label] of [['all', 'Все'], ['tension', 'Напряжения'], ['headcanon', 'Хедканоны']]) {
      const tab = button(`${label} · ${counts[id]}`, ui.tab === id ? 'ku-lg-main' : '', () => { ui.tab = id; ui.shown = PAGE; rerender(); });
      tab.setAttribute('aria-pressed', String(ui.tab === id));
      tabs.append(tab);
    }
    page.append(tabs);

    const filter = node('div', 'ku-lg-acts');
    const select = node('select', 'text_pole ku-rc-person');
    select.dataset.kuField = 'rec-person';
    select.setAttribute('aria-label', 'Фильтр по персонажу');
    for (const [value, label] of [['', 'Все персонажи'], ...data.people.map(person => [person.id, person.name])]) {
      const option = node('option', null, label);
      option.value = value;
      select.append(option);
    }
    select.value = data.people.some(person => person.id === ui.person) ? ui.person : '';
    select.addEventListener('change', () => { ui.person = select.value; ui.shown = PAGE; rerender(); });
    filter.append(select, button('В окне ▸', '', () => openStudio?.('headcanons'), 'Большое окно «Записи»: пары, записи библиотеки, перенос'));
    page.append(filter);

    page.append(addForm(data));

    const rows = all.filter(item => (ui.tab === 'all' || item.type === ui.tab)
      && (!ui.person || !item.who.length || item.who.includes(ui.person)));
    page.append(node('div', 'ku-lg-title', `Записи · ${rows.length}`));
    if (!rows.length) page.append(node('div', 'ku-lg-note', all.length ? 'Под этот фильтр ничего не подошло.' : 'Пока записей нет. Они появятся, когда летописец что-то заметит или вы добавите свою.'));
    for (const item of rows.slice(0, ui.shown)) page.append(recordCard(data, item, nameOf));
    if (rows.length > ui.shown) page.append(button(`Показать ещё · ${rows.length - ui.shown}`, 'ku-lg-fold', () => { ui.shown += PAGE; rerender(); }));
  }

  panes.set('records', {
    id: 'records', icon: '🗂', name: 'Записи', title: 'Напряжения и хедканоны этого чата: видно, как они появляются',
    render,
    value: () => {
      try {
        const data = view();
        if (!data?.enabled) return '';
        const total = (data.tensions?.length ?? 0) + (data.headcanons ?? []).reduce((sum, line) => sum + (line.items?.length ?? 0), 0);
        return String(total);
      } catch { return ''; }
    },
  });
  return () => { panes.delete('records'); };
}
