/**
 * Pages of the drawer for what the story remembers (core/ledger.js):
 *   «Слухи» as a page of its own, and the agreements, the consequences ahead and the first
 *   times under «Нити». Cards take the colours of the theme (style.css, .ku-lg-*). textContent only.
 */
import { TRUTHS } from '../core/ledger.js';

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

const CLOSED_LABEL = { kept: '✓ сдержано', broken: '✗ нарушено', cancelled: 'отменено', done: '✓ аукнулось', gone: 'затих' };

/**
 * @param deps { panes, sections (the Нити section hook), rerender(),
 *   view() → { enabled, config, lists, nameOf, personaId, present },
 *   act(op, payload) → promise, notify(text, danger) }
 * @returns {() => void} the way to take the pages away
 */
export function registerLedgerPanes({ panes, sections, rerender, view, act, notify }) {
  const opened = new Set();
  const drafts = { deals: '', echoes: '', rumors: '' };

  async function run(op, payload) {
    try { await act(op, payload); } catch (error) { notify?.(error?.message || String(error), true); }
    rerender();
  }

  const switchRow = (data, key, label) => {
    const row = node('label', 'ku-lg-switch');
    const box = node('input');
    box.type = 'checkbox';
    box.checked = Boolean(data.config[key]);
    box.addEventListener('change', () => run('config', { [key]: box.checked }));
    row.append(box, node('span', null, label));
    return row;
  };

  function addRow(kind, placeholder) {
    const row = node('div', 'ku-lg-add');
    const field = node('input', 'text_pole ku-lg-input');
    field.type = 'text';
    field.placeholder = placeholder;
    field.value = drafts[kind];
    field.dataset.kuField = `ledger-${kind}`;
    const add = () => {
      const text = field.value.trim();
      if (!text) return;
      drafts[kind] = '';
      run('add', { kind, text });
    };
    field.addEventListener('input', () => { drafts[kind] = field.value; });
    field.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); add(); } });
    row.append(field, button('+', 'ku-lg-plus', add, 'Добавить'));
    return row;
  }

  function itemCard(data, kind, item) {
    const closed = item.status !== 'open';
    const card = node('div', `ku-lg-card ku-lg-${kind}${closed ? ' closed' : ''}`);
    const head = node('div', 'ku-lg-head');
    const names = (item.who ?? []).map(data.nameOf).filter(Boolean);
    for (const name of names) head.append(node('span', 'ku-lg-who', name));
    if (kind === 'rumors') head.append(node('span', `ku-lg-badge truth-${item.truth}`, TRUTHS[item.truth] ?? TRUTHS.distorted));
    if (item.due) head.append(node('span', 'ku-lg-badge', `⏰ ${item.due}`));
    if (closed) head.append(node('span', 'ku-lg-badge', CLOSED_LABEL[item.status] ?? item.status));
    if (head.childElementCount) card.append(head);
    card.append(node('div', 'ku-lg-text', item.text));
    if (item.where) card.append(node('div', 'ku-lg-note', `Говорят: ${item.where}`));
    const row = node('div', 'ku-lg-acts');
    const mark = (status, label, title) => button(label, '', () => run('status', { id: item.id, status }), title);
    if (!closed) {
      if (kind === 'deals') row.append(
        button('▶ Пора', 'ku-lg-main', () => run('cue', { kind, id: item.id }), 'Со следующим ответом договорённость напомнит о себе'),
        mark('kept', '✓', 'Сдержано'), mark('broken', '✗', 'Нарушено'));
      if (kind === 'echoes') row.append(
        button('▶ Пусть аукнется', 'ku-lg-main', () => run('cue', { kind, id: item.id }), 'Последствие придёт со следующим ответом'),
        mark('done', '✓', 'Уже аукнулось'));
      if (kind === 'rumors') row.append(
        button('▶ Пусть дойдёт', 'ku-lg-main', () => run('cue', { kind, id: item.id }), 'Слух доберётся до сцены со следующим ответом'),
        mark('gone', 'Затих', 'Больше не обсуждают'));
    } else row.append(mark('open', '↩ Вернуть', 'Снова открыто'));
    row.append(button('✕', 'ku-lg-del', () => run('status', { id: item.id, status: 'removed' }), 'Убрать совсем'));
    card.append(row);
    return card;
  }

  /** The open ones, newest first, and the closed ones folded. */
  function group(data, kind, empty) {
    const box = node('div', 'ku-lg-group');
    const all = [...(data.lists[kind] ?? [])].reverse();
    const open = all.filter(item => item.status === 'open');
    const past = all.filter(item => item.status !== 'open');
    if (!open.length) box.append(node('div', 'ku-lg-note', empty));
    for (const item of open) box.append(itemCard(data, kind, item));
    if (past.length) {
      const shown = opened.has(kind);
      box.append(button(`${shown ? '▾' : '▸'} Прошедшие · ${past.length}`, 'ku-lg-fold', () => { if (shown) opened.delete(kind); else opened.add(kind); rerender(); }));
      if (shown) for (const item of past.slice(0, 30)) box.append(itemCard(data, kind, item));
    }
    return box;
  }

  const title = text => node('div', 'ku-lg-title', text);

  /** Under «Нити». */
  function renderThreads(container) {
    const data = view();
    if (!data.enabled) return;
    const page = node('div', 'ku-lg-page');
    page.append(title('🤝 Договорённости'), switchRow(data, 'deals', 'Летописец записывает сам'), group(data, 'deals', 'Открытых нет.'), addRow('deals', 'Например: заберу после пар'));
    page.append(title('⚖️ Ещё аукнется'), switchRow(data, 'echoes', 'Летописец записывает сам'), group(data, 'echoes', 'Пока всё отозвалось.'), addRow('echoes', 'Например: прогуляла пару'));
    page.append(title('✨ Первые разы'), switchRow(data, 'firsts', 'Летописец записывает сам; годовщины идут в календарь'));
    const firsts = [...data.lists.firsts].reverse();
    if (!firsts.length) page.append(node('div', 'ku-lg-note', 'Пока ничего.'));
    for (const item of firsts) {
      const card = node('div', 'ku-lg-card ku-lg-firsts');
      const row = node('div', 'ku-lg-line');
      const names = (item.who ?? []).map(data.nameOf).filter(Boolean).join(', ');
      row.append(node('span', 'ku-lg-text', item.text), button('✕', 'ku-lg-del', () => run('status', { id: item.id, status: 'removed' }), 'Убрать'));
      card.append(row);
      const note = [names, item.date ? item.date.split('-').reverse().join('.') : ''].filter(Boolean).join(' · ');
      if (note) card.append(node('div', 'ku-lg-note', note));
      page.append(card);
    }
    container.append(page);
  }

  function renderRumors(container) {
    container.replaceChildren();
    const data = view();
    const page = node('div', 'ku-lg-page');
    container.append(page);
    if (!data.enabled) { page.append(node('div', 'ku-lg-note', 'Закулисье выключено.')); return; }
    page.append(switchRow(data, 'rumors', 'Слухи рождаются сами'));
    const often = node('label', 'ku-lg-switch');
    const number = node('input', 'text_pole ku-lg-number');
    number.type = 'number';
    number.min = '0';
    number.max = '99';
    number.value = String(data.config.rumorEvery);
    number.dataset.kuField = 'ledger-every';
    number.addEventListener('change', () => run('config', { rumorEvery: number.value }));
    often.append(node('span', null, 'Не чаще раза в'), number, node('span', null, 'ответов'));
    page.append(often, node('div', 'ku-lg-note', 'Столько же ответов проходит и между случаями, когда рассказчик сам может принести слух в сцену. 0: только по кнопке «Пусть дойдёт».'));
    page.append(group(data, 'rumors', 'Тихо: пока никто ничего не обсуждает.'), addRow('rumors', 'Пустить свой слух'));
  }

  panes.set('rumors', { id: 'rumors', icon: '🗣', name: 'Слухи', title: 'Что говорят люди', render: renderRumors });
  sections.render = renderThreads;
  // «Нити» of its own belong to the other half of the extension; without it the page still has to be there.
  const own = panes.has('threads') ? null : { id: 'threads', icon: '🧵', name: 'Нити', title: 'Договорённости, последствия и первые разы', render: box => box.replaceChildren() };
  if (own) panes.set('threads', own);
  return () => {
    if (own && panes.get('threads') === own) panes.delete('threads');
    panes.delete('rumors');
    if (sections.render === renderThreads) sections.render = null;
  };
}
