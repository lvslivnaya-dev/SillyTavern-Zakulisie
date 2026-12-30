import { element } from './helpers.js';

/**
 * The three looks inside the section «Внешность» of a card, each in a card of its own with «who has seen it»: the ordinary one
 * (`main` — the text of the section), the look in the past and the look after a change. Only cards of the library are chosen
 * (never typed names). `looks` is the draft's own object (core/persona-card.js looksToDraft), edited in place; `cards` = the other
 * cards of the card's world [{ id, name }]; `redraw` draws the window again.
 */
export function renderLooks({ looks, cards = [], redraw, main }) {
  const nameOf = new Map(cards.map(card => [card.id, card.name]));
  const then = looks.then;
  const after = looks.after ?? (looks.after = { text: '', byIds: [] });
  /** Who knows this look: chips with the names and a list to add one more. */
  const who = (owner, key, label) => {
    const ids = owner[key] ?? (owner[key] = []);
    const add = element('select', { 'aria-label': `${label}: добавить` }, [
      element('option', { value: '', text: cards.length ? '+ добавить…' : 'в этом мире нет других карточек' }),
      ...cards.filter(card => !ids.includes(card.id)).map(card => element('option', { value: card.id, text: card.name })),
    ]);
    add.addEventListener('change', () => { if (add.value) { ids.push(add.value); redraw(); } });
    return element('div', { className: 'ku-lookwho' }, [
      element('span', { className: 'ku-lookwho-title', text: label }),
      element('div', { className: 'ku-row' }, [
        ...ids.map(id => {
          const chip = element('button', { type: 'button', className: 'ku-chip told', text: `${nameOf.get(id) ?? 'карточка удалена'} ×`, title: 'Убрать' });
          chip.addEventListener('click', () => { owner[key] = ids.filter(item => item !== id); redraw(); });
          return chip;
        }),
        add,
      ]),
      ...(ids.length ? [] : [element('span', { className: 'muted ku-small', text: 'Никто не отмечен: персонажи об этом не знают, если в их карточках не сказано иное.' })]),
    ]);
  };
  const area = (owner, label, placeholder) => {
    const node = element('textarea', { rows: 4, value: owner.text, 'aria-label': label, placeholder });
    node.addEventListener('input', () => { owner.text = node.value; });
    return node;
  };
  const box = (number, title, hint, children) => element('section', { className: 'ku-lookcard' }, [
    element('header', {}, [element('span', { className: 'ku-looknum', text: String(number) }), element('strong', { text: title })]),
    element('p', { className: 'ku-hint', text: hint }),
    ...children,
  ]);
  const recognize = element('input', { type: 'text', value: then.recognize, 'aria-label': 'По чему можно узнать', placeholder: 'например: глаза, родинка у виска, голос, привычка теребить рукав' });
  recognize.addEventListener('input', () => { then.recognize = recognize.value; });
  return element('div', { className: 'ku-tri' }, [
    box(1, 'Обычная внешность', 'Основное описание.', [main, who(looks, 'seenByIds', 'Кто уже видел обычную')]),
    box(2, 'Внешность в прошлом', 'Как было раньше. Можно оставить пустым.', [
      area(then, 'Внешность в прошлом', 'Например: худенькая девочка лет десяти, русые косички, щербатая улыбка'),
      element('label', { className: 'field' }, [element('span', { className: 'muted ku-small', text: 'По чему можно узнать' }), recognize]),
      who(then, 'byIds', 'Кто помнит прежнюю'),
    ]),
    box(3, 'Внешность после смены облика', 'Новый облик: если заполнено, сейчас выглядит так. Можно оставить пустым.', [
      area(after, 'Внешность после смены облика', 'Например: коротко остриженные белые волосы, строгий костюм вместо худи'),
      who(after, 'byIds', 'Кто уже видел новую'),
    ]),
  ]);
}

export const LOOKS_STYLE = `
.ku-tri{display:flex;flex-direction:column;gap:14px}
.ku-lookcard{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--rs-line);border-left:4px solid var(--rs-accent);border-radius:12px;background:var(--rs-inset)}
.ku-lookcard>header{display:flex;align-items:center;gap:8px}
.ku-looknum{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1px solid var(--rs-accent);color:var(--rs-accent);font-size:12px}
.ku-lookcard p{margin:0}
.ku-lookcard textarea,.ku-lookcard input[type=text]{width:100%}
.ku-lookwho{display:flex;flex-direction:column;gap:4px;padding-top:8px;border-top:1px dashed var(--rs-line)}
.ku-lookwho-title{font-weight:600;font-size:13px}
`;
