/**
 * Who one hero is to another, by the word on a linked card («Связанные карточки»), and the feelings a pair starts with.
 * A note of card A about B says who B is to A: `mine` is what A feels toward B, `back` what B feels toward A
 * (used only when B's card says nothing about A).
 */
import { createOperation, applyOperation } from './operations.js';
import { relationshipId, normalizeAlias, uniqueId } from './ids.js';

export const RELATION_KINDS = Object.freeze([
  'брат', 'сестра', 'как брат', 'как сестра', 'отец', 'мать', 'сын', 'дочь', 'муж', 'жена', 'возлюбленный', 'возлюбленная', 'объект влюблённости',
  'друг', 'подруга', 'лучший друг', 'начальник', 'учитель', 'ученик', 'враг', 'раздражающая личность', 'фанатик', 'сталкер',
]);

const FAMILY = { family: 50, affection: 35, trust: 35 };
const LIKE_FAMILY = { family: 40, affection: 35, trust: 30 };
const SPOUSE = { love: 65, attraction: 45, affection: 55, trust: 50, family: 50 };
const LOVER = { love: 45, attraction: 40, affection: 45, trust: 35 };
const word = body => new RegExp(`(?<![а-я])(?:${body})`);

/** [pattern, mine, back] */
const RULES = [
  [word('(?:как|будто)[а-я ]{0,24}?(?:брат|сестр|отец|мать|мама|папа|сын|доч)'), LIKE_FAMILY, LIKE_FAMILY],
  [word('(?:брат|сестр|отец|отца|мать|мама|папа|сын(?![а-я])|сыно|доч)'), FAMILY, FAMILY],
  [word('(?:муж|жена|супруг|супруга)(?![а-я])'), SPOUSE, SPOUSE],
  [word('возлюбленн'), LOVER, LOVER],
  [/влюбл/, { love: 40, attraction: 35, affection: 40 }, null],
  [word('(?:друг|подруга)(?![а-я])'), { friendship: 40, trust: 30, affection: 30 }, { friendship: 40, trust: 30, affection: 30 }],
  [word('лучш[а-я]* (?:друг|подруг)'), { friendship: 70, trust: 65, affection: 50 }, { friendship: 70, trust: 65, affection: 50 }],
  [word('(?:начальни|командир|господин|госпож)'), { respect: 40, trust: 20 }, null],
  [word('(?:враг|недруг)'), { hostility: 50, resentment: 30 }, { hostility: 50, resentment: 30 }],
  [word('раздража'), { hostility: 20 }, null],
  [word('фанат'), null, { approval: 70, affection: 40, dependency: 30 }],
  [word('сталкер'), { fear: 35 }, { attraction: 40, dependency: 50, jealousy: 40 }],
  [word('(?:учител|наставни)'), { respect: 50, trust: 35 }, { affection: 30 }],
  [word('(?:ученик|учениц)'), { affection: 30 }, { respect: 50, trust: 35 }],
];

const strongest = parts => parts.reduce((all, part) => {
  for (const [scale, value] of Object.entries(part ?? {})) all[scale] = Math.max(all[scale] ?? 0, value);
  return all;
}, {});

export function relationSeeds(note) {
  let text = String(note ?? '').toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
  const mine = [];
  const back = [];
  for (const [pattern, forward, reverse] of RULES) {
    if (!pattern.test(text)) continue;
    mine.push(forward);
    back.push(reverse);
    // «как брат» is not also «брат»
    if (forward === LIKE_FAMILY) text = text.replace(new RegExp(pattern.source, 'g'), ' ');
  }
  return { mine: strongest(mine), back: strongest(back) };
}

/** Each hero of the chat with their library card (by name or another name): Map entityId → card. */
export function cardsOfHeroes(state, cards) {
  const cardOf = new Map();
  for (const entity of Object.values(state.entities ?? {})) {
    const names = new Set([entity.name, ...(entity.aliases ?? [])].map(normalizeAlias));
    const found = (cards ?? []).filter(card => !card.archived && names.has(normalizeAlias(card.name)));
    const card = found.find(item => item.links?.length || relationsText(item)) ?? found[0];
    if (card) cardOf.set(entity.id, card);
  }
  return cardOf;
}

/** The text of the card's «Отношения» section ('' when there is none). */
export function relationsText(card) {
  return (Array.isArray(card?.sections) ? card.sections : [])
    .filter(section => section?.kind === 'relationships' || /отношени|relationship/i.test(String(section?.title ?? '')))
    .map(section => String(section.text ?? '').trim()).filter(Boolean).join('\n');
}

/**
 * Write starting feelings into the state. proposals: [{ from, to, scales: { id: value }, note }].
 * A scale only moves toward the card's value (up for a positive one, down for a negative one), and never one the person
 * set by hand, never a hidden one; the persona feels nothing here. The writes are not «by hand»: a later look at the cards
 * may still raise them.
 * → { state, applied: [{ from, to, note, scales }] }
 */
export function applySeeds(state, proposals, { reason = 'Из карточек' } = {}) {
  const persona = state.ui?.personaId || '';
  const byHand = new Set((state.operations ?? []).filter(op => op.type === 'scale.set' && String(op.transactionId ?? '').startsWith('manual'))
    .map(op => `${op.payload.relationshipId}|${op.payload.scaleId}`));
  const known = new Set((state.config?.scales ?? []).map(scale => scale.id));
  const transactionId = uniqueId('cards');
  const applied = [];
  let next = state;
  for (const { from, to, scales, note = '' } of proposals ?? []) {
    if (!from || !to || from === to || from === persona || !next.entities?.[from] || !next.entities?.[to]) continue;
    const id = relationshipId(from, to);
    const relation = next.relationships[id];
    const wanted = Object.entries(scales ?? {}).filter(([scale, value]) => {
      if (!known.has(scale) || !Number.isFinite(value) || !value || byHand.has(`${id}|${scale}`) || (relation?.hiddenScales ?? []).includes(scale)) return false;
      const current = Number(relation?.scales?.[scale] ?? 0);
      return value > 0 ? current >= 0 && current < value : current <= 0 && current > value;
    });
    if (!wanted.length) continue;
    const meta = () => ({ id: uniqueId('cards'), transactionId, reason: note ? `${reason}: «${note}»` : reason, timestamp: new Date().toISOString() });
    if (!relation) next = applyOperation(next, createOperation('relationship.upsert', { from, to }, meta()));
    for (const [scale, value] of wanted) next = applyOperation(next, createOperation('scale.set', { relationshipId: id, scaleId: scale, value }, meta()));
    applied.push({ from, to, note, scales: Object.fromEntries(wanted) });
  }
  return { state: next, applied };
}

/**
 * The starting feelings by the words of «Связанные карточки» alone (no model): the fallback when the model is not at hand.
 * only: a set of relationship ids to look at (the pairs that have just appeared); without it, every pair of the chat's heroes.
 * → { state, applied: [{ from, to, note, scales }] }
 */
export function seedFromCards(state, cards, { only = null } = {}) {
  const cardOf = cardsOfHeroes(state, cards);
  const proposals = [];
  for (const [from, own] of cardOf) {
    for (const [to, other] of cardOf) {
      if (from === to || own.id === other.id) continue;
      if (only && !only.has(relationshipId(from, to))) continue;
      const said = (own.links ?? []).find(link => link.id === other.id)?.note;
      const note = said ?? (other.links ?? []).find(link => link.id === own.id)?.note;
      if (!note) continue;
      proposals.push({ from, to, note, scales: relationSeeds(note)[said ? 'mine' : 'back'] });
    }
  }
  return applySeeds(state, proposals, { reason: 'Из связей карточки' });
}
