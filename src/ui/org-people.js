/**
 * «Ключевые лица и управление» of an organization: a list of equal cards, the picture on the left and three blocks on the right
 * (the position; the powers and duties; how subordinates treat the person and what the public knows). A person is a card of
 * «Карточки персонажей» or just a name.
 */
import { button, element } from './helpers.js';
import { icon } from './icons.js';
import { imageUrl } from '../integration/wardrobe-images.js';
import { addMember, tidyMembers, membersOf, removeMember, updateMember } from '../core/worlds.js';
import { cardChoices, personaGone } from '../core/world-cards.js';

const BLOCKS = Object.freeze([
  { key: 'role', label: 'Позиция в организации', hint: 'глава, правая рука, казначей…', max: 120 },
  { key: 'duties', label: 'Полномочия и обязанности', hint: 'что может, какие права, за что отвечает', max: 1500 },
  { key: 'view', label: 'Как к нему относятся', hint: 'отношение подчинённых и что знает общественность', max: 1500 },
]);

/**
 * @param {object} data the encyclopedia
 * @param {object} entry the organization
 * @param {{ characters: object[], avatars: any, apply: (edit: Function, options?: object) => void, redraw: () => void, open: (cardId: string) => void, status: (text: string, bad?: boolean) => void }} deps
 */
export function renderOrgPeople(data, entry, { characters = [], avatars, apply, redraw, open, status }) {
  const byId = new Map(characters.map(card => [card.id, card]));
  const members = membersOf(data, entry.id);
  const keyOf = member => (member.cardId ? { cardId: member.cardId } : { name: member.name });
  const run = (edit, done, again = true, options) => {
    try { apply(edit, options); if (done) status(done); if (again) redraw(); }
    catch (error) { status(error?.message || String(error), true); }
  };

  const rows = members.map(member => {
    const card = member.cardId ? byId.get(member.cardId) : null;
    const name = card?.name ?? member.name ?? 'Карточка удалена';
    const note = member.cardId ? (!card ? 'карточки больше нет' : personaGone(card, avatars) ? 'нет в таверне' : card.persona ? 'персона' : '') : 'без карточки';
    const face = element(card ? 'button' : 'span', { className: 'ke-orgface', ...(card ? { type: 'button', title: `Открыть карточку: ${card.name}` } : {}) },
      card?.image ? [element('img', { src: imageUrl(card.image), alt: card.name, loading: 'lazy' })] : [icon('people')]);
    if (card) face.addEventListener('click', () => open(card.id));
    const blocks = BLOCKS.map(block => {
      const area = element('textarea', { value: member[block.key] ?? '', rows: 4, maxLength: block.max, placeholder: block.hint, 'aria-label': `${block.label}: ${name}` });
      // typing does not redraw the page: the next block keeps the cursor
      area.addEventListener('change', () => run(current => updateMember(current, entry.id, keyOf(member), { [block.key]: area.value }), '', false, { silent: true }));
      return element('label', { className: 'ke-orgblock' }, [element('span', { className: 'ke-orglabel', text: block.label }), area]);
    });
    return element('div', { className: 'ke-orgman' }, [
      element('div', { className: 'ke-orgside' }, [face, element('strong', { text: name }), ...(note ? [element('span', { className: 'muted ku-small', text: note })] : []),
        button('Убрать', 'btn small', () => run(current => removeMember(current, entry.id, keyOf(member)), 'Убран из организации'), 'Убрать из организации: карточка персонажа останется на месте')]),
      element('div', { className: 'ke-orgblocks' }, blocks),
    ]);
  });

  const taken = new Set(members.map(member => member.cardId).filter(Boolean));
  const choices = cardChoices(characters.filter(card => !taken.has(card.id)), data.worlds, entry.worldId, avatars);
  const pick = element('select', { 'aria-label': 'Карточка персонажа' }, [element('option', { value: '', text: choices.some(group => group.cards.length) ? '— выбрать из персонажей —' : '— свободных карточек нет —' })]);
  for (const { label, cards } of choices) pick.append(element('optgroup', { label }, cards.map(card => element('option', { value: card.id, text: card.persona ? `${card.name} (персона)` : card.name }))));
  const bind = () => { if (!pick.value) { status('Выберите персонажа в списке.', true); return; } run(current => tidyMembers(addMember(current, entry.id, { cardId: pick.value }), characters), 'Добавлен в организацию'); };
  const plain = element('input', { type: 'text', maxLength: 120, placeholder: 'имя без карточки', 'aria-label': 'Имя без карточки' });
  const addPlain = () => { const name = plain.value.trim(); if (!name) { status('Впишите имя.', true); return; } run(current => tidyMembers(addMember(current, entry.id, { name }), characters), 'Добавлен в организацию'); };
  plain.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addPlain(); } });

  return element('div', { className: 'ke-orglist' }, [
    ...(rows.length ? rows : [element('p', { className: 'muted ku-small', text: 'Пока никого: добавьте персонажа из карточек или впишите имя.' })]),
    element('div', { className: 'ke-madd' }, [pick, button('＋ Добавить', 'btn small', bind, 'Добавить персонажа из карточек')]),
    element('div', { className: 'ke-madd' }, [plain, button('＋ Без карточки', 'btn small', addPlain, 'Добавить по имени: карточку можно написать позже')]),
  ]);
}
