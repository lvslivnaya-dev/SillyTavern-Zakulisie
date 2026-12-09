/**
 * «Книга» of the chronicle: every chapter and arc, those folded into an arc as well, in a window with room to read.
 * Here she rereads and edits them, marks who was there / was not / knows / does not, gives tags, and finds a record
 * by its title or text, by meaning (the embeddings of «Смысловой поиск»), or by tag.
 * textContent only.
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

const PEOPLE = [['cast', 'Были'], ['away', 'Не было'], ['knows', 'Знают'], ['unaware', 'Не знают']];
const namesOf = value => (Array.isArray(value) ? value.join(', ') : '');
const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');

/**
 * @param deps { get() → { chronicle: { summaries }, ranges, cast: [names] } | null,
 *   call(op, payload) → promise, notify(text, danger), changed(), editInWindow(options) }
 * @returns { open(), close(), isOpen(), refresh() }
 */
export function createChronicleBook({ get, call, notify, changed }) {
  let box = null;
  let listBox = null;
  let tagBox = null;
  let queryInput = null;
  let editing = null; // { id, title, tags, text, cast, away, knows, unaware }
  let found = null; // { ids: [id in the order of meaning] } after a search by meaning
  let armed = '';
  const state = { query: '', sense: false, tags: new Set(), open: new Set() };

  const records = () => {
    const info = get();
    return { items: [...(info?.chronicle?.summaries ?? [])].sort((left, right) => left.seq - right.seq), ranges: info?.ranges ?? {}, cast: info?.cast ?? [], manual: info?.mode === 'manual' };
  };

  function close() { box?.remove(); box = null; listBox = null; editing = null; }

  async function act(op, payload, done) {
    try {
      const result = await call(op, payload);
      if (done) notify?.(done);
      changed?.();
      refresh();
      return result;
    } catch (error) { notify?.(error?.message || String(error), true); return null; }
  }

  function matches(item) {
    if (state.tags.size && ![...state.tags].every(tag => item.tags?.includes(tag))) return false;
    if (state.query && !state.sense) {
      const needle = lower(state.query);
      return lower(`${item.title ?? ''} ${item.text} ${[...(item.cast ?? []), ...(item.knows ?? [])].join(' ')}`).includes(needle);
    }
    return true;
  }

  async function searchBySense() {
    const { items } = records();
    if (!state.query.trim()) { found = null; refresh(); return; }
    try {
      const scores = await call('onSenseSearch', { query: state.query.trim(), texts: items.map(item => `${item.title ? `${item.title}. ` : ''}${item.text}`) });
      found = { ids: items.map((item, index) => ({ id: item.id, score: scores[index] ?? -1 })).sort((left, right) => right.score - left.score).slice(0, 12).map(entry => entry.id) };
    } catch (error) { found = null; notify?.(error?.message || String(error), true); }
    refresh();
  }

  function peopleBlock(draft, cast) {
    const grid = node('div', 'ku-bk-people');
    const list = node('datalist');
    list.id = 'ku-bk-names';
    for (const name of cast) { const option = node('option'); option.value = name; list.append(option); }
    grid.append(list);
    for (const [field, label] of PEOPLE) {
      const wrap = node('label', 'ku-bk-field');
      wrap.append(node('span', null, label));
      const input = node('input', 'text_pole');
      input.value = draft[field];
      input.placeholder = 'через запятую';
      input.setAttribute('list', 'ku-bk-names');
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => { draft[field] = input.value; });
      wrap.append(input);
      grid.append(wrap);
    }
    return grid;
  }

  function editor(item, cast) {
    const draft = editing;
    const wrap = node('div', 'ku-bk-edit');
    const title = node('input', 'text_pole');
    title.value = draft.title;
    title.placeholder = 'Название';
    title.setAttribute('aria-label', 'Название');
    title.addEventListener('input', () => { draft.title = title.value; });
    const tags = node('input', 'text_pole');
    tags.value = draft.tags;
    tags.placeholder = 'Теги через запятую';
    tags.setAttribute('aria-label', 'Теги');
    tags.addEventListener('input', () => { draft.tags = tags.value; });
    const text = node('textarea', 'text_pole ku-bk-text');
    text.value = draft.text;
    text.setAttribute('aria-label', 'Текст');
    text.addEventListener('input', () => { draft.text = text.value; });
    const row = node('div', 'ku-lg-acts');
    const reread = button('Перечитать', '', async () => {
      reread.disabled = true;
      try {
        const result = await call('onChronicleRead', { id: item.id });
        if (result?.text) { draft.text = result.text; text.value = result.text; if (result.title && !draft.title) { draft.title = result.title; title.value = result.title; } }
      } catch (error) { notify?.(error?.message || String(error), true); }
      reread.disabled = false;
    }, 'Прочитать заново то, из чего сделана запись, и написать текст заново; запишется, когда нажмёте «Сохранить»');
    row.append(
      button('Сохранить', 'ku-lg-main', async () => {
        const saved = { id: item.id, title: draft.title, tags: draft.tags, text: draft.text };
        for (const [field] of PEOPLE) saved[field] = draft[field];
        editing = null;
        await act('onChronicleMeta', saved, 'Сохранено');
      }),
      reread,
      button('Отмена', '', () => { editing = null; refresh(); }),
    );
    wrap.append(title, tags, text, peopleBlock(draft, cast), row);
    return wrap;
  }

  function card(item, ctx, nested = false) {
    const root = node('div', `ku-lg-card ku-bk-card${nested ? ' nested' : ''}`);
    const head = node('div', 'ku-lg-head');
    head.append(node('span', 'ku-lg-who', ctx.manual ? (item.level === 0 ? 'Глава' : 'Арка') : ['Сцена', 'Глава', 'Арка'][item.level] ?? 'Сцена'));
    head.append(node('b', 'ku-bk-title', item.title || 'Без названия'));
    const range = ctx.ranges[item.id];
    if (range) head.append(node('span', 'ku-lg-badge', range.from === range.to ? `#${range.from}` : `#${range.from}–#${range.to}`));
    if (item.parentId) head.append(node('span', 'ku-lg-badge', `в арке «${ctx.items.find(other => other.id === item.parentId)?.title || 'без названия'}»`));
    if (item.stale) head.append(node('span', 'ku-lg-badge ku-ch-stale', 'устарела'));
    for (const tag of item.tags ?? []) head.append(node('span', 'ku-lg-badge ku-bk-tag', `#${tag}`));
    root.append(head);
    if (editing?.id === item.id) { root.append(editor(item, ctx.cast)); return root; }
    const people = PEOPLE.filter(([field]) => item[field]?.length).map(([field, label]) => `${label.toLowerCase()}: ${item[field].join(', ')}`);
    if (people.length) root.append(node('div', 'ku-lg-note', people.join(' · ')));
    const long = item.text.length > 360;
    const opened = state.open.has(item.id);
    root.append(node('div', 'ku-lg-text ku-bk-body', long && !opened ? `${item.text.slice(0, 360).trimEnd()}…` : item.text));
    const row = node('div', 'ku-lg-acts');
    if (long) row.append(button(opened ? 'Свернуть' : 'Читать целиком', '', () => { if (opened) state.open.delete(item.id); else state.open.add(item.id); refresh(); }));
    row.append(button('✎ Править', '', () => {
      editing = { id: item.id, title: item.title ?? '', tags: (item.tags ?? []).join(', '), text: item.text, ...Object.fromEntries(PEOPLE.map(([field]) => [field, namesOf(item[field])])) };
      refresh();
    }));
    const isArc = Boolean(item.childIds);
    const sure = armed === item.id;
    row.append(button(sure ? 'Точно удалить?' : '🗑', 'ku-lg-del', async () => {
      if (!sure) { armed = item.id; refresh(); return; }
      armed = '';
      // an arc goes without its chapters; a chapter gives its messages back to the model (asked first)
      await act(isArc ? 'onChronicleUnfold' : 'onChronicleRemove', { id: item.id }, 'Удалено');
    }, isArc ? 'Удалить арку: главы останутся' : 'Удалить главу: её сообщения снова пойдут модели'));
    root.append(row);
    return root;
  }

  function renderTags(items) {
    tagBox.replaceChildren();
    const all = [...new Set(items.flatMap(item => item.tags ?? []))].sort((left, right) => left.localeCompare(right, 'ru'));
    if (!all.length) { tagBox.append(node('span', 'ku-lg-note', 'Тегов пока нет: их пишут в «✎ Править».')); return; }
    for (const tag of all) {
      const on = state.tags.has(tag);
      tagBox.append(button(`#${tag}`, on ? 'ku-lg-main' : '', () => { if (on) state.tags.delete(tag); else state.tags.add(tag); refresh(); }, 'Показать только записи с этим тегом'));
    }
    if (state.tags.size) tagBox.append(button('сбросить', '', () => { state.tags.clear(); refresh(); }));
  }

  function refresh() {
    if (!box) return;
    const ctx = records();
    renderTags(ctx.items);
    listBox.replaceChildren();
    const byId = new Map(ctx.items.map(item => [item.id, item]));
    let shown;
    const filtering = Boolean(state.query.trim() || state.tags.size);
    if (state.sense && found) shown = found.ids.map(id => byId.get(id)).filter(item => item && matches(item));
    else if (filtering) shown = ctx.items.filter(matches);
    else shown = ctx.items.filter(item => !item.parentId);
    if (!shown.length) { listBox.append(node('div', 'ku-lg-note', ctx.items.length ? 'Ничего не нашлось.' : 'Записей пока нет.')); return; }
    const ordered = state.sense && found ? shown : [...shown].reverse();
    for (const item of ordered) {
      listBox.append(card(item, ctx));
      // an arc shows the chapters it is made of, when it is not a search
      if (!filtering && item.childIds?.length) {
        const inner = node('div', 'ku-bk-children');
        for (const childId of item.childIds) { const child = byId.get(childId); if (child) inner.append(card(child, ctx, true)); }
        listBox.append(inner);
      }
    }
  }

  function open() {
    if (box) { refresh(); return; }
    box = node('div', 'ku-bk');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Книга: главы и арки');
    const head = node('div', 'ku-cw-head');
    head.append(node('b', null, '📖 Книга'));
    head.append(button('✕', 'ku-lg-del', close, 'Закрыть'));

    const tools = node('div', 'ku-cw-bar');
    queryInput = node('input', 'text_pole');
    queryInput.placeholder = 'Поиск по названию и тексту';
    queryInput.setAttribute('aria-label', 'Поиск');
    queryInput.addEventListener('input', () => { state.query = queryInput.value; found = null; if (!state.sense) refresh(); });
    queryInput.addEventListener('keydown', event => { if (event.key === 'Enter' && state.sense) searchBySense(); });
    const mode = node('select', 'text_pole');
    mode.setAttribute('aria-label', 'Как искать');
    for (const [value, label] of [['text', 'по словам'], ['sense', 'по смыслу']]) {
      const option = node('option', null, label);
      option.value = value;
      option.selected = (value === 'sense') === state.sense;
      mode.append(option);
    }
    mode.addEventListener('change', () => { state.sense = mode.value === 'sense'; found = null; queryInput.placeholder = state.sense ? 'Опишите, что искать, и нажмите Enter' : 'Поиск по названию и тексту'; refresh(); });
    tools.append(queryInput, mode, button('Найти', '', () => { if (state.sense) searchBySense(); else refresh(); }));
    tagBox = node('div', 'ku-lg-acts ku-bk-tags');
    listBox = node('div', 'ku-bk-list');
    box.append(head, tools, tagBox, listBox);
    document.body.append(box);
    queryInput.value = state.query;
    refresh();
  }

  return { open, close, isOpen: () => Boolean(box), refresh };
}
