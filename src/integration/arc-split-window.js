/**
 * The window «Арка → записи»: the model has read an arc and proposes short records of «Между ними» and «Канон».
 * Each one can be ticked off, rewritten, sent to another place (Было / Открылось / Привычка / Мир), given other
 * people and, for a fact, other knowers. «Записать» writes the ticked ones; nothing is written before.
 * textContent only.
 */
import { ARC_KINDS, arcRecordProblem } from './arc-split.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/**
 * @param deps { call(op, payload) → promise, notify(text, danger), changed() }
 * @returns { open({ id, title }), close(), isOpen() }
 */
export function createArcSplitWindow({ call, notify, changed }) {
  let box = null;
  let win = null;
  const fields = {};

  function close() {
    box?.remove();
    box = null;
    win = null;
  }

  const nameOf = id => win?.people.find(person => person.id === id)?.name ?? id;

  /** A row of people: the chosen ones as chips (a press takes one away) and a list to add more. */
  function peopleRow(label, record, field, hint) {
    const row = node('div', 'ku-as-people');
    row.append(node('span', 'ku-lg-note', label));
    for (const id of record[field]) {
      const chip = node('button', 'ku-lg-badge ku-as-chip', `${nameOf(id)} ✕`);
      chip.type = 'button';
      chip.title = `Убрать: ${nameOf(id)}`;
      chip.addEventListener('click', () => { record[field] = record[field].filter(other => other !== id); if (field === 'ids' && record.kind === 'fact') record.knowers = record.knowers.filter(who => who !== id || record.ids.includes(who)); paint(); });
      row.append(chip);
    }
    const free = win.people.filter(person => !record[field].includes(person.id));
    if (free.length) {
      const select = node('select', 'text_pole ku-as-add');
      select.setAttribute('aria-label', `${label}: добавить`);
      select.append(new Option('＋ добавить', ''));
      for (const person of free) select.append(new Option(person.persona ? `${person.name} (вы)` : person.name, person.id));
      select.addEventListener('change', () => { if (select.value) { record[field] = [...record[field], select.value]; paint(); } });
      row.append(select);
    }
    if (hint) row.append(node('span', 'ku-lg-note', hint));
    return row;
  }

  function recordCard(record) {
    const card = node('div', `ku-lg-card ku-as-card${record.on ? '' : ' ku-as-off'}`);
    const head = node('div', 'ku-lg-head');
    const tick = node('input');
    tick.type = 'checkbox';
    tick.checked = record.on;
    tick.setAttribute('aria-label', 'Записать эту запись');
    tick.addEventListener('change', () => { record.on = tick.checked; paint(); });
    const kind = node('select', 'text_pole ku-as-kind');
    kind.setAttribute('aria-label', 'Куда записать');
    for (const [id, label] of ARC_KINDS) kind.append(new Option(label, id));
    kind.value = record.kind;
    kind.addEventListener('change', () => { record.kind = kind.value; if (kind.value === 'fact' && !record.ids.length) record.ids = [...record.knowers]; paint(); });
    head.append(tick, kind);
    const problem = record.on ? arcRecordProblem(record) : '';
    if (problem) head.append(node('span', 'ku-lg-badge ku-ch-stale', problem));
    card.append(head);

    const text = node('textarea', 'text_pole ku-as-text');
    text.value = record.text;
    text.rows = 2;
    text.setAttribute('aria-label', 'Текст записи');
    text.addEventListener('input', () => { record.text = text.value; paintFoot(); });
    text.addEventListener('change', paint);
    card.append(text);

    if (record.kind === 'world') {
      const about = node('input', 'text_pole');
      about.placeholder = 'О чём (место, группа, вещь)';
      about.value = record.about;
      about.setAttribute('aria-label', 'О чём запись о мире');
      about.addEventListener('input', () => { record.about = about.value; });
      card.append(about);
    } else if (record.kind === 'fact') {
      card.append(peopleRow('О ком', record, 'ids'), peopleRow('Знают', record, 'knowers', record.knowers.length ? 'остальные не знают' : 'пока не знает никто'));
    } else {
      card.append(peopleRow(record.kind === 'past' ? 'Кто участвовал' : 'У кого', record, 'ids', record.kind === 'past' && record.ids.length === 1 ? 'один человек: запись пойдёт в «Канон» героя' : ''));
    }
    return card;
  }

  function paintFoot() {
    if (!win || !fields.save) return;
    const ready = win.records.filter(record => record.on && !arcRecordProblem(record)).length;
    fields.save.textContent = ready ? `Записать (${ready})` : 'Записать';
    fields.save.disabled = Boolean(win.busy) || !ready;
  }

  function paint() {
    if (!win) return;
    fields.list.replaceChildren();
    if (!win.records.length && !win.busy) fields.list.append(node('div', 'ku-lg-note', win.failed ? '' : 'В этой арке нет ничего, что стоило бы записать отдельно.'));
    for (const record of win.records) fields.list.append(recordCard(record));
    paintFoot();
  }

  function setBusy(label) {
    win.busy = label;
    fields.status.textContent = label;
    fields.swipe.disabled = Boolean(label);
    paintFoot();
  }

  async function read() {
    const current = win;
    current.failed = '';
    setBusy('Читаю и разбираю на записи…');
    try {
      const result = await call('onArcSplitRead', { id: current.id });
      if (win !== current) return;
      current.people = result?.people ?? [];
      current.records = result?.records ?? [];
    } catch (error) {
      current.failed = error?.message || String(error);
      notify?.(current.failed, true);
    } finally {
      if (win === current) { setBusy(''); fields.status.textContent = current.failed; paint(); }
    }
  }

  async function save() {
    const current = win;
    const chosen = current.records.filter(record => record.on && !arcRecordProblem(record));
    if (!chosen.length) return;
    setBusy('Записываю…');
    try {
      const result = await call('onArcSplitApply', { records: chosen, id: current.id });
      notify?.(`Записано: ${result?.written ?? chosen.length}${result?.skipped ? `, пропущено (повторы): ${result.skipped}` : ''}`);
      close();
      changed?.();
    } catch (error) {
      notify?.(error?.message || String(error), true);
      if (win === current) setBusy('');
    }
  }

  function open({ id, title = '', label = 'Глава' } = {}) {
    close();
    win = { id, label, records: [], people: [], busy: '', failed: '' };
    box = node('div', 'ku-cw ku-as');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', `${label} в записи`);

    const head = node('div', 'ku-cw-head');
    head.append(node('b', null, `${label} в записи${title ? ` · ${title}` : ''}`));
    const closer = node('button', 'ku-lg-btn ku-lg-del', '✕');
    closer.type = 'button';
    closer.title = 'Закрыть без записи';
    closer.addEventListener('click', close);
    head.append(closer);

    const bar = node('div', 'ku-cw-bar');
    bar.append(node('span', 'ku-lg-note', 'Проверьте записи: можно поменять текст, место и людей. Сама запись хроники останется как есть.'));
    fields.swipe = node('button', 'ku-lg-btn ku-lg-main', 'свайп');
    fields.swipe.type = 'button';
    fields.swipe.title = 'Прочитать заново: правки в списке пропадут';
    fields.swipe.addEventListener('click', read);
    bar.append(fields.swipe);

    fields.list = node('div', 'ku-as-list');
    const foot = node('div', 'ku-cw-foot');
    fields.status = node('span', 'ku-lg-note');
    fields.save = node('button', 'ku-lg-btn ku-lg-main', 'Записать');
    fields.save.type = 'button';
    fields.save.addEventListener('click', save);
    foot.append(fields.status, fields.save);

    box.append(head, bar, fields.list, foot);
    document.body.append(box);
    read();
  }

  return { open, close, isOpen: () => Boolean(box) };
}
