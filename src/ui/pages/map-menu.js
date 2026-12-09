/**
 * The menu of the right mouse button over a map: a small floating list that stands where the button was pressed (inside the box of the
 * map), closes by Esc, by a press elsewhere, or after a choice.
 *
 * item = { title }                          a small heading
 *      | { sep: true }                      a line
 *      | { label, onClick, danger?, hint? } a choice
 *      | { row: [{ label, onClick, hint?, icon? }], squares? }  several short choices side by side; with squares, a button is a picture and its label the hint
 *      | { node }                           any element (a search field and a list, a form)
 */
import { element } from '../helpers.js';
import { icon } from '../icons.js';

export function createMapMenu(box) {
  const node = element('div', { className: 'ke-ctx', role: 'menu', hidden: true });
  box.append(node);
  const close = () => { node.hidden = true; node.replaceChildren(); };
  const choice = (item, wrap) => {
    const control = element('button', { type: 'button', className: `ke-ctx-item${item.danger ? ' danger' : ''}`, role: 'menuitem', text: item.icon ? '' : item.label, title: item.hint ?? (item.icon ? item.label : '') });
    if (item.icon) { control.setAttribute('aria-label', item.label); control.append(icon(item.icon)); }
    control.addEventListener('click', event => { event.stopPropagation(); if (wrap !== false) close(); item.onClick?.(event); });
    return control;
  };
  function open(x, y, items) {
    const rows = items.map(item => {
      if (item.sep) return element('div', { className: 'ke-ctx-sep', role: 'separator' });
      if (item.title) return element('div', { className: 'ke-ctx-title', text: item.title });
      if (item.node) return item.node;
      if (item.row) return element('div', { className: `ke-ctx-row${item.squares ? ' squares' : ''}` }, item.row.map(part => choice(part)));
      return choice(item);
    });
    node.replaceChildren(...rows);
    node.hidden = false;
    node.style.left = '0px';
    node.style.top = '0px';
    const room = box.getBoundingClientRect();
    const width = node.offsetWidth || 240;
    const height = node.offsetHeight || 300;
    node.style.left = `${Math.max(4, Math.min(x, (room.width || 800) - width - 4))}px`;
    node.style.top = `${Math.max(4, Math.min(y, (room.height || 500) - height - 4))}px`;
    node.querySelector('input')?.focus();
  }
  return { node, open, close, isOpen: () => !node.hidden };
}
