/**
 * Quotes around the selected words of a post being written: select a piece in the input line (or in the editor of a message)
 * and press «ёлочки», кавычки or *мысли*. Pressing the same mark again takes it off.
 *
 * Lives in SillyTavern's DOM (styled by style.css with theme variables only).
 */
const CHIP_ID = 'ku-quote-chip';
const FIELDS = '#send_textarea, #curEditTextarea';

export const MARKS = Object.freeze([
  { id: 'chevrons', label: '«ёлочки»', open: '«', close: '»' },
  { id: 'quotes', label: '"кавычки"', open: '"', close: '"' },
  { id: 'thought', label: '*мысли*', open: '*', close: '*' },
]);

/**
 * The selected piece wrapped in a mark, or freed of it when it already has it. Spaces at its ends stay outside.
 * → { from, to, text: what goes in place of value[from…to], select: [start, end] of the result }, or null when nothing but spaces is selected.
 */
export function markSelection(value, start, end, { open, close }) {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(value[from])) from += 1;
  while (to > from && /\s/.test(value[to - 1])) to -= 1;
  if (from >= to) return null;
  const piece = value.slice(from, to);
  if (piece.length >= open.length + close.length && piece.startsWith(open) && piece.endsWith(close)) {
    const bare = piece.slice(open.length, piece.length - close.length);
    return { from, to, text: bare, select: [from, from + bare.length] };
  }
  // the marks stand just outside the selection: take them off
  if (value.slice(from - open.length, from) === open && value.slice(to, to + close.length) === close) {
    return { from: from - open.length, to: to + close.length, text: piece, select: [from - open.length, from - open.length + piece.length] };
  }
  const text = `${open}${piece}${close}`;
  return { from, to, text, select: [from, from + text.length] };
}

export function mountQuoteChip() {
  let field = null;
  const chip = document.createElement('div');
  chip.id = CHIP_ID;
  chip.hidden = true;

  const hide = () => { chip.hidden = true; field = null; };

  function apply(mark) {
    if (!field?.isConnected) return hide();
    const change = markSelection(field.value, field.selectionStart, field.selectionEnd, mark);
    if (!change) return;
    const target = field;
    target.focus();
    target.setSelectionRange(change.from, change.to);
    // typed in as by hand, so Ctrl+Z takes it back; where the browser refuses, written directly
    if (!document.execCommand?.('insertText', false, change.text)) {
      target.setRangeText(change.text);
      target.dispatchEvent(new window.Event('input', { bubbles: true }));
    }
    target.setSelectionRange(...change.select);
    field = target;
    chip.hidden = false;
  }

  for (const mark of MARKS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = mark.label;
    button.title = `Взять выделенное в ${mark.label} (повторное нажатие снимает)`;
    button.dataset.mark = mark.id;
    // the selection of the field must survive the press
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); apply(mark); });
    chip.append(button);
  }
  document.body.append(chip);

  function place(target) {
    const box = target.getBoundingClientRect();
    chip.hidden = false;
    field = target;
    const height = chip.offsetHeight || 34;
    chip.style.left = `${Math.max(8, box.left)}px`;
    chip.style.top = `${Math.max(8, box.top - height - 6)}px`;
  }

  function look() {
    const active = document.activeElement;
    if (active && chip.contains(active)) return;
    if (!active?.matches?.(FIELDS) || active.selectionStart === active.selectionEnd) return hide();
    place(active);
  }

  const events = ['selectionchange', 'mouseup', 'keyup', 'focusout', 'input'];
  for (const type of events) document.addEventListener(type, look, true);
  // after sending, the field empties without any event
  document.addEventListener('click', look);

  return {
    unmount() {
      for (const type of events) document.removeEventListener(type, look, true);
      document.removeEventListener('click', look);
      chip.remove();
    },
  };
}
