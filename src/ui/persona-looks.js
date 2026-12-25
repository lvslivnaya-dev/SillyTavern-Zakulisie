import { element } from './helpers.js';

/**
 * The look of a persona inside her «Внешность» section: who has already seen her as she is now, and, if she looked different
 * once, how she looked and who remembers her so. Only characters of the library are chosen (never typed names): the model
 * must not be able to understand it otherwise. `looks` is the draft's own object (core/persona-card.js looksToDraft), edited in place;
 * `cards` = the characters of the card's world [{ id, name }]; `redraw` draws the window again.
 */
export function renderPersonaLooks({ looks, cards = [], redraw }) {
  const nameOf = new Map(cards.map(card => [card.id, card.name]));
  /** Characters of the world: chips with their names and a list to add one more. */
  const tied = (owner, key, label) => {
    const ids = owner[key] ?? (owner[key] = []);
    const add = element('select', { 'aria-label': `${label}: добавить героя` }, [
      element('option', { value: '', text: cards.length ? 'добавить героя…' : 'в этом мире нет карточек героев' }),
      ...cards.filter(card => !ids.includes(card.id)).map(card => element('option', { value: card.id, text: card.name })),
    ]);
    add.addEventListener('change', () => { if (add.value) { ids.push(add.value); redraw(); } });
    return element('div', { className: 'ku-row' }, [
      ...ids.map(id => {
        const chip = element('button', { type: 'button', className: 'ku-chip told', text: `${nameOf.get(id) ?? 'карточка удалена'} ×`, title: 'Убрать' });
        chip.addEventListener('click', () => { owner[key] = ids.filter(item => item !== id); redraw(); });
        return chip;
      }),
      add,
    ]);
  };
  const field = (label, node) => element('label', { className: 'field' }, [element('span', { className: 'muted ku-small', text: label }), node]);
  const then = looks.then;
  const text = element('textarea', { rows: 4, value: then.text, 'aria-label': 'Какой была', placeholder: 'Например: худенькая девочка лет десяти, русые косички, щербатая улыбка' });
  text.addEventListener('input', () => { then.text = text.value; });
  const recognize = element('input', { type: 'text', value: then.recognize, 'aria-label': 'По чему можно узнать', placeholder: 'например: глаза, родинка у виска, голос, привычка теребить рукав' });
  recognize.addEventListener('input', () => { then.recognize = recognize.value; });
  return element('div', { className: 'ku-fld' }, [
    element('div', { className: 'ku-prec' }, [
      element('strong', { text: 'Кто уже видел её такой, как сейчас' }),
      element('p', { className: 'ku-hint', text: 'Выберите героев мира этой карточки. Остальные, кто помнит её прежней (ниже), не знают, как она выглядит сейчас.' }),
      tied(looks, 'seenByIds', 'Кто уже видел её нынешней'),
    ]),
    element('div', { className: 'ku-prec' }, [
      element('strong', { text: 'Какой была раньше (необязательно)' }),
      element('p', { className: 'ku-hint', text: 'Те, кто помнит её такой и ещё не видел нынешней, говорят и думают о ней по прежнему виду. Но узнать её они могут: впишите, по чему.' }),
      text,
      field('По чему можно узнать', recognize),
      element('span', { className: 'muted ku-small', text: 'Кто её такой помнит' }),
      tied(then, 'byIds', 'Кто помнит её прежней'),
    ]),
  ]);
}
