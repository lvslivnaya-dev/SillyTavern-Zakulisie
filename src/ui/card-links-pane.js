/**
 * «Связанные карточки» of a character card: existing cards of the library tied to this one, each with a word on who they are to its
 * owner. The writer of the card reads exactly these (core/mentions.js).
 */
import { RELATION_KINDS } from '../core/relation-kinds.js';
import { circleOf } from '../core/world-cards.js';
import { button, element } from './helpers.js';

const SHOWN = 60;
const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
const label = card => (card.persona ? `${card.name} (персона)` : card.name);

/**
 * entry — the card; links — the draft's [{ id, note? }], changed in place; cards — every card of the library; gone — ids not offered;
 * pick — { open, query } kept between redraws.
 */
export function renderCardLinks({ entry, name = entry.name, links, folderId, folders = [], cards, gone = new Set(), pathText, pick, redraw }) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const where = card => (card.persona ? '' : pathText(card.folderId));
  const rows = links.filter(link => byId.has(link.id)).map(link => {
    const card = byId.get(link.id);
    const note = element('input', { type: 'text', value: link.note ?? '', maxLength: 80, placeholder: 'брат, враг, начальница…', 'aria-label': `Кто для «${name}» карточка «${card.name}»` });
    note.addEventListener('input', () => { if (note.value.trim()) link.note = note.value; else delete link.note; });
    // the ready words: each is added to the note, several may stand there («возлюбленный, друг»)
    const kinds = element('select', { className: 'ku-link-kind', 'aria-label': `Добавить, кто это: ${card.name}` }, [
      element('option', { value: '', text: '＋ роль' }), ...RELATION_KINDS.map(kind => element('option', { value: kind, text: kind })),
    ]);
    kinds.addEventListener('change', () => {
      const had = note.value.split(',').map(part => part.trim()).filter(Boolean);
      if (kinds.value && !had.includes(kinds.value)) note.value = [...had, kinds.value].join(', ').slice(0, note.maxLength > 0 ? note.maxLength : 80);
      kinds.value = '';
      if (note.value.trim()) link.note = note.value; else delete link.note;
    });
    return element('div', { className: 'ku-link' }, [
      element('span', { className: 'ku-link-name', title: where(card) }, [element('strong', { text: label(card) })]),
      element('span', { className: 'muted ku-small', text: `для «${name}» это` }),
      note,
      kinds,
      button('×', 'btn icon small', () => { links.splice(links.indexOf(link), 1); redraw(); }, `Убрать связь: ${card.name}`),
    ]);
  });
  const back = cards.filter(card => card.id !== entry.id && !links.some(link => link.id === card.id))
    .map(card => ({ card, link: (card.links ?? []).find(link => link.id === entry.id) })).filter(item => item.link);

  const box = element('div', { className: 'ku-fld ku-links' }, [
    element('div', { className: 'ku-row' }, [
      element('span', { className: 'ku-clabel', text: 'Связанные карточки' }),
      element('span', { className: 'ku-push' }),
      button(pick.open ? 'Готово' : '＋ Добавить карточку', 'btn small', () => { pick.open = !pick.open; pick.query = ''; redraw(); }),
    ]),
    // the direction of the word is said outright: it is about the chosen one, seen by the owner of the open card
    ...(rows.length ? [element('p', { className: 'ku-hint keep', text: `Подпись — кто выбранный герой для «${name}». Например, «младшая сестра» значит: выбранный — младшая сестра тому, чью карточку вы сейчас открыли.` })] : []),
    ...rows,
    ...(back.length ? [element('p', { className: 'ku-hint keep', text: `Эту карточку отметили у себя: ${back.map(item => `${label(item.card)}${item.link.note ? ` (там «${name}» подписано как «${item.link.note}»)` : ''}`).join(', ')}. Они тоже читаются.` })] : []),
  ]);

  if (pick.open) {
    const taken = new Set([entry.id, ...links.map(link => link.id)]);
    const near = card => (card.folderId === folderId ? 1 : 0);
    // nobody from other worlds (and, outside the worlds, from other fandoms)
    const knows = circleOf({ folders }, { ...entry, folderId });
    const offered = cards.filter(card => !taken.has(card.id) && !gone.has(card.id) && knows(card)).sort((a, b) => near(b) - near(a) || a.name.localeCompare(b.name, 'ru'));
    const search = element('input', { type: 'search', value: pick.query, placeholder: 'Имя или папка', 'aria-label': 'Найти карточку для связи' });
    const list = element('div', { className: 'ku-link-picks' });
    const fill = () => {
      const wanted = lower(pick.query).trim();
      const found = offered.filter(card => !wanted || lower([card.name, ...(card.aliases ?? []), where(card)].join(' ')).includes(wanted));
      list.replaceChildren(...found.slice(0, SHOWN).map(card => {
        const choose = element('button', { type: 'button', className: 'ku-link-pick' }, [element('strong', { text: label(card) }), element('span', { className: 'muted ku-small', text: where(card) })]);
        choose.addEventListener('click', () => { links.push({ id: card.id }); redraw(); });
        return choose;
      }));
      if (!found.length) list.append(element('p', { className: 'ku-hint', text: offered.length ? 'Ничего не найдено.' : entry.worldId ? 'Других карточек в этом мире нет.' : 'Других карточек в этой папке нет.' }));
      if (found.length > SHOWN) list.append(element('p', { className: 'ku-hint', text: `Показано ${SHOWN} из ${found.length}: уточните поиск.` }));
    };
    search.addEventListener('input', () => { pick.query = search.value; fill(); });
    fill();
    box.append(search, list);
  }

  box.append(element('p', { className: 'ku-hint', text: rows.length || back.length
    ? '«Написать разделы» читает из персонажей только связанных. Изменения связей сохраняются кнопкой «Сохранить».'
    : 'Выберите, с кем связан этот герой: «Написать разделы» будет читать только их. Пока связей нет, читаются те, чьи имена названы в тексте и пожеланиях.' }));
  return box;
}

export const CARD_LINKS_STYLE = `
.ku-link{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ku-link-name{flex:0 1 130px;min-width:0;overflow-wrap:anywhere}
.ku-link input[type=text]{flex:1 1 120px;width:auto;min-width:0}
.ku-link select.ku-link-kind{flex:0 0 104px;width:104px;min-width:0}
.ku-link-picks{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px;max-height:280px;overflow:auto}
.ku-link-pick{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 10px;border:1px solid var(--k-line);border-radius:9px;background:var(--k-inset);color:var(--k-text);font:inherit;font-size:13px;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.ku-link-pick:hover{border-color:var(--k-accent)}
`;
