import { button, element } from '../helpers.js';

/**
 * «Блокнот» of a world that got a lorebook: every entry of the lorebook as it was written, in a panel at the side of the encyclopedia.
 * The entries that became cards are muted, the ones that did not come over stand out. Each piece (title, keys, text) copies on a click.
 * Cards or a list; nothing here goes to the model.
 */
export function createNotebookPane({ ctx, enc, setStatus }) {
  const o = { mode: 'cards', query: '', onlyLeft: false };

  /** Copies the text; the clipboard of the browser first, an invisible field when it is not allowed (an old window, no secure context). */
  async function copy(text, what) {
    const value = String(text ?? '');
    try {
      if (globalThis.navigator?.clipboard?.writeText) await globalThis.navigator.clipboard.writeText(value);
      else throw new Error('no clipboard');
    } catch {
      const area = element('textarea', { value, 'aria-hidden': 'true', style: { position: 'fixed', opacity: '0', pointerEvents: 'none' } });
      document.body.append(area);
      area.select();
      try { document.execCommand('copy'); } finally { area.remove(); }
    }
    setStatus(`Скопировано: ${what}`);
  }

  /** One piece of a note: a button, so it can be reached with the keyboard too. */
  function piece(className, text, what) {
    return button(text, `ke-nb-copy ${className}`, () => copy(text, what), `Скопировать: ${what}`);
  }

  function note(item, moved, cardName) {
    const keys = [...item.keys, ...item.secondary];
    return element('article', { className: `ke-nb-note${moved ? ' moved' : ''}` }, [
      element('div', { className: 'ke-nb-head' }, [
        piece('ke-nb-title', item.title, 'название'),
        element('span', { className: 'ke-nb-state', text: moved ? `перенесено${cardName ? `: ${cardName}` : ''}` : 'не перенесено', title: moved ? 'Эта запись уже есть карточкой в мире' : 'Эту запись не удалось или не захотелось переносить: её можно переписать руками' }),
      ]),
      keys.length
        ? piece('ke-nb-keys', keys.join(', '), 'ключевые слова')
        : element('div', { className: 'ke-nb-nokeys muted ku-small', text: 'Ключей нет' }),
      piece('ke-nb-text', item.text, 'текст'),
    ]);
  }

  function render(world, close) {
    const book = world.notebook;
    const data = enc()?.data;
    const cards = new Map((data?.entries ?? []).filter(entry => entry.worldId === world.id).map(entry => [entry.id, entry.name]));
    const all = book?.notes ?? [];
    const isMoved = item => Boolean(item.entryId && cards.has(item.entryId));
    const left = all.filter(item => !isMoved(item)).length;
    const list = element('div', { className: `ke-nb-list ${o.mode}` });
    const fill = () => {
      list.replaceChildren();
      const query = o.query.toLocaleLowerCase('ru');
      const shown = all.filter(item => (!o.onlyLeft || !isMoved(item))
        && (!query || `${item.title} ${item.keys.join(' ')} ${item.text}`.toLocaleLowerCase('ru').includes(query)));
      if (!shown.length) list.append(element('p', { className: 'muted ku-small', text: 'Ничего не нашлось.' }));
      for (const item of shown) list.append(note(item, isMoved(item), cards.get(item.entryId)));
    };
    const find = element('input', { type: 'search', placeholder: 'Найти в блокноте…', 'aria-label': 'Найти в блокноте', className: 'ke-nb-find', value: o.query });
    find.addEventListener('input', () => { o.query = find.value; fill(); });
    const only = element('input', { type: 'checkbox', checked: o.onlyLeft, 'aria-label': 'Только непереносённые' });
    only.addEventListener('change', () => { o.onlyLeft = only.checked; fill(); });
    const mode = (value, label, title) => button(label, `btn small${o.mode === value ? ' primary' : ''}`, () => { o.mode = value; ctx.render(); }, title);
    fill();
    return element('aside', { className: 'ke-notebook', 'aria-label': 'Блокнот лорбука' }, [
      element('div', { className: 'ke-nb-top' }, [
        element('div', {}, [
          element('strong', { text: book?.name ? `Блокнот: ${book.name}` : 'Блокнот лорбука' }),
          element('div', { className: 'muted ku-small', text: `Записей ${all.length}, не перенесено ${left}. Нажмите на название, ключи или текст, чтобы скопировать.` }),
        ]),
        button('✕', 'btn small', close, 'Закрыть блокнот'),
      ]),
      element('div', { className: 'ku-row', style: { gap: '6px', flexWrap: 'wrap', alignItems: 'center' } }, [
        mode('cards', '▦', 'Карточками'),
        mode('list', '☰', 'Списком'),
        find,
        element('label', { className: 'ke-narrator' }, [only, element('span', { text: 'только непереносённые' })]),
      ]),
      list,
    ]);
  }

  return { render, reset() { o.query = ''; o.onlyLeft = false; } };
}

export const NOTEBOOK_STYLE = `
.ke-withnotes{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,38%);gap:12px;align-items:start;min-width:0}
.ke-withnotes>.ke-nb-main{min-width:0}
.ke-notebook{display:flex;flex-direction:column;gap:10px;min-width:0;position:sticky;top:0;max-height:calc(100vh - 150px);overflow:auto;padding:12px;border:1px solid var(--rs-line);border-radius:14px;background:var(--rs-panel);animation:ke-nb-in .22s ease-out}
@keyframes ke-nb-in{from{transform:translateX(28px);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.ke-notebook{animation:none}}
@media (max-width:900px){.ke-withnotes{grid-template-columns:minmax(0,1fr)}.ke-notebook{position:static;max-height:none}}
.ke-nb-top{display:flex;gap:8px;justify-content:space-between;align-items:flex-start}
.ke-nb-find{flex:1 1 140px;min-width:0}
.ke-nb-list{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-nb-note{display:flex;flex-direction:column;gap:6px;min-width:0;padding:10px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-bg);transition:opacity .15s}
.ke-nb-note.moved{opacity:.5}
.ke-nb-note.moved:hover,.ke-nb-note.moved:focus-within{opacity:.9}
.ke-nb-head{display:flex;gap:8px;align-items:baseline;justify-content:space-between;min-width:0}
.ke-nb-state{flex:0 0 auto;font-size:11px;opacity:.75;white-space:nowrap}
.ke-nb-copy{display:block;width:100%;margin:0;padding:6px 8px;text-align:left;font:inherit;color:inherit;background:transparent;border:1px dashed transparent;border-radius:8px;cursor:copy;overflow-wrap:anywhere;white-space:pre-wrap}
.ke-nb-copy:hover,.ke-nb-copy:focus-visible{border-color:var(--rs-line);background:var(--rs-panel)}
.ke-nb-title{font-weight:700;padding-left:0}
.ke-nb-keys{font-size:12.5px;opacity:.8;border-left:3px solid var(--rs-line);border-radius:0 8px 8px 0}
.ke-nb-text{font-size:13px;line-height:1.45}
.ke-nb-list.cards .ke-nb-text{max-height:9.6em;overflow:hidden}
.ke-nb-list.list{gap:0}
.ke-nb-list.list .ke-nb-note{border-radius:0;border-width:0 0 1px;background:transparent}
`;
