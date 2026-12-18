/**
 * «Не всё дошло до модели»: what was cut or left out of the prompt because a volume of the settings was too small,
 * and the strip above the chat that says so (no need to open a window to find out).
 *
 * The strip lives in SillyTavern's DOM (styled by style.css with theme variables only); all text is set with textContent.
 * A note: { id, title, text, section, field? } — `section` and `field` say where the volume is set.
 */
const BANNER_ID = 'ku-shortage';

const linesOf = block => String(block ?? '').split('\n').filter(line => line.trim());

/**
 * Compares a block as it goes with the same block built with room to spare.
 * → null when nothing is lost, else { lines: whole lines gone or shortened, characters: how much is missing }.
 */
export function lostBetween(sent, full) {
  const whole = String(full ?? '');
  const gone = String(sent ?? '');
  if (whole.length <= gone.length) return null;
  const have = new Set(linesOf(gone));
  const lines = linesOf(whole).filter(line => !have.has(line)).length;
  return lines ? { lines, characters: whole.length - gone.length } : null;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/**
 * The strip above the chat. update(notes) shows it, or takes it away when there is nothing to say; «×» hides it until
 * something else stops fitting (the same shortage with other numbers does not bring it back).
 */
export function mountShortageBanner({ onOpen }) {
  let dismissed = '';
  let shown = '';
  const remove = () => { document.getElementById(BANNER_ID)?.remove(); shown = ''; };
  return {
    update(notes = []) {
      const chat = document.getElementById('chat');
      const signature = notes.map(note => note.id).sort().join('|');
      if (!signature) { dismissed = ''; remove(); return; }
      if (!chat?.parentElement || signature === dismissed) { remove(); return; }
      const content = JSON.stringify(notes);
      if (content === shown && document.getElementById(BANNER_ID)) return;
      remove();
      shown = content;
      const banner = node('div');
      banner.id = BANNER_ID;
      banner.setAttribute('role', 'status');
      const head = node('div', 'ku-short-head');
      head.append(node('b', null, '⚠ Не всё дошло до модели'));
      const close = node('button', 'ku-short-close', '×');
      close.type = 'button';
      close.title = 'Скрыть, пока не перестанет влезать что-то ещё';
      close.setAttribute('aria-label', close.title);
      close.addEventListener('click', () => { dismissed = signature; remove(); });
      head.append(close);
      banner.append(head);
      for (const note of notes) {
        const row = node('div', 'ku-short-row');
        const words = node('span', 'ku-short-text');
        words.append(node('b', null, `${note.title}: `), note.text);
        row.append(words);
        if (note.section) {
          const open = node('button', 'ku-short-open', note.button || 'Настроить');
          open.type = 'button';
          open.addEventListener('click', () => onOpen(note));
          row.append(open);
        }
        banner.append(row);
      }
      chat.parentElement.insertBefore(banner, chat);
    },
    unmount: remove,
  };
}
