/**
 * A field that finds a card while it is typed: the letters narrow the list, the list is sorted into groups (the category and subcategory
 * of the cards), an arrow and Enter or a click chooses. Used for «Входит в» of a card.
 *
 * options: [{ id, name, path (the places above it, «Страна › Регион › Город»), group (heading), find (more words to match: other names) }]
 *          in the order they must stand; a heading is printed when `group` changes
 * deps:    { value (id or ''), emptyLabel, ariaLabel, onPick(id) }
 */
import { element } from './helpers.js';
import { ENTRY_GROUPS, pathOf } from '../core/worlds.js';
import { GROUP_LABELS, TYPE_LABELS } from '../core/entry-labels.js';

const SHOWN = 80;
const norm = text => String(text ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');

export function entryPicker(options, { value = '', emptyLabel = '— сама по себе (верхний уровень)', ariaLabel = 'Найти карточку', onPick }) {
  const current = options.find(item => item.id === value);
  const text = () => (current ? current.path || current.name : '');
  const input = element('input', { type: 'text', className: 'ke-find-input', value: text(), placeholder: emptyLabel, 'aria-label': ariaLabel, autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false' });
  const list = element('div', { className: 'ke-find-list', role: 'listbox', hidden: true });
  const wrap = element('div', { className: 'ke-find' }, [input, list]);
  let rows = []; // what is shown now: [{ id, node }]
  let at = 0;
  let typed = false; // the letters in the field are a question now, not the name of the chosen card

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.value = text(); typed = false; };
  const choose = id => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); typed = false; if (id !== value) onPick(id); else input.value = text(); };
  const light = () => rows.forEach((row, i) => { row.node.classList.toggle('on', i === at); if (i === at) row.node.scrollIntoView?.({ block: 'nearest' }); });

  function fill() {
    const word = typed ? norm(input.value).trim() : '';
    const found = [];
    for (const item of options) {
      if (!word) { found.push({ item, rank: 2 }); continue; }
      const name = norm(item.name);
      const rank = name.startsWith(word) ? 0 : name.includes(word) ? 1 : norm(`${item.find ?? ''} ${item.path}`).includes(word) ? 3 : -1;
      if (rank >= 0) found.push({ item, rank });
    }
    // the best matches first inside every heading (the headings keep their order)
    const shown = found.slice(0, 4000).sort((a, b) => (a.item.groupIndex - b.item.groupIndex) || (a.rank - b.rank) || (a.item.order - b.item.order)).slice(0, SHOWN);
    const nodes = [];
    rows = [];
    const add = (id, node) => { node.addEventListener('mousedown', event => { event.preventDefault(); choose(id); }); rows.push({ id, node }); nodes.push(node); };
    if (!word) add('', element('div', { className: `ke-find-item top${value === '' ? ' chosen' : ''}`, role: 'option', text: emptyLabel }));
    let heading = null;
    for (const { item } of shown) {
      if (item.group !== heading) { heading = item.group; nodes.push(element('div', { className: 'ke-find-group', text: heading })); }
      add(item.id, element('div', { className: `ke-find-item${item.id === value ? ' chosen' : ''}`, role: 'option' }, [
        element('span', { className: 'ke-find-name', text: item.name }),
        ...(item.path && item.path !== item.name ? [element('span', { className: 'ke-find-path muted ku-small', text: item.path.split(' › ').slice(0, -1).join(' › ') })] : []),
      ]));
    }
    if (!shown.length) nodes.push(element('div', { className: 'ke-find-none muted ku-small', text: 'Ничего не нашлось: проверьте буквы.' }));
    if (found.length > SHOWN) nodes.push(element('div', { className: 'ke-find-none muted ku-small', text: `Показано ${SHOWN} из ${found.length}: допишите несколько букв.` }));
    list.replaceChildren(...nodes);
    at = 0;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    light();
  }

  input.addEventListener('focus', () => { input.select(); fill(); });
  input.addEventListener('input', () => { typed = true; fill(); });
  input.addEventListener('blur', () => close());
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (list.hidden) fill(); else { at = Math.min(rows.length - 1, at + 1); light(); } }
    else if (event.key === 'ArrowUp') { event.preventDefault(); at = Math.max(0, at - 1); light(); }
    else if (event.key === 'Enter') { event.preventDefault(); if (!list.hidden && rows[at]) choose(rows[at].id); }
    else if (event.key === 'Escape') { event.stopPropagation(); close(); input.blur(); }
  });
  return wrap;
}

/** The options of the field for some records: sorted into the groups and subcategories of the cards («Локации › Город», «Локации › Район»…). */
export function entryOptions(data, entries) {
  const groups = Object.keys(ENTRY_GROUPS);
  return entries.map((entry, order) => {
    const group = groups.find(key => ENTRY_GROUPS[key].includes(entry.type)) ?? 'place';
    const title = ENTRY_GROUPS[group].length > 1 ? `${GROUP_LABELS[group]} › ${TYPE_LABELS[entry.type] ?? entry.type}` : GROUP_LABELS[group];
    return {
      id: entry.id, name: entry.name, path: pathOf(data, entry.id).map(step => step.name).join(' › '), group: title, order,
      groupIndex: groups.indexOf(group) * 100 + Math.max(0, ENTRY_GROUPS[group].indexOf(entry.type)), find: (entry.aliases ?? []).join(' '),
    };
  });
}

/** A field with a label above it that is not a <label>: the list of the finder must not take the presses of a label. */
export const finderField = (label, control, className = 'ke-field', labelClass = 'ke-lbl') => element('div', { className }, [element('span', { className: labelClass, text: label }), control]);
