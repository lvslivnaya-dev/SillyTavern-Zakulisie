import { normalizeAlias } from './ids.js';
import { activeEntries } from './worlds-chat.js';

/**
 * The companions whose owner is on stage, for the drawer (the same «owner is here» rule as in worlds-prompt.js).
 * cards: library cards [{ id, name, aliases }]; present: names and aliases of those on stage;
 * persona: names of the player's hero — their companions are with them whether or not the chronicle listed them.
 * → [{ id, name, image, owners: [name] }]
 */
export function companionsOnStage(data, selection, { cards = [], present = [], persona = [] } = {}) {
  const here = new Set([...present, ...persona].map(normalizeAlias).filter(Boolean));
  if (!here.size) return [];
  const byCard = new Map(cards.map(card => [card.id, card]));
  const ownerName = member => {
    if (!member.cardId) return here.has(normalizeAlias(member.name)) ? member.name : '';
    const card = byCard.get(member.cardId);
    return card && [card.name, ...(card.aliases ?? [])].some(name => here.has(normalizeAlias(name))) ? card.name : '';
  };
  return activeEntries(data, selection).filter(entry => entry.type === 'companion' && !entry.archived).flatMap(entry => {
    const owners = (data.members ?? []).filter(member => member.clanId === entry.id).map(ownerName).filter(Boolean);
    return owners.length ? [{ id: entry.id, name: entry.name, image: entry.image ?? '', owners }] : [];
  });
}
