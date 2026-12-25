/**
 * Standing: how people stand in the story right now, changed as the story goes.
 *  - a change of name or surname (a wedding, a pseudonym, a new life): the model is told the new name is the one in use, the old one is remembered;
 *  - statuses between people: dating, engaged, married, divorced, exes. Several at once are allowed.
 * Per chat, state.ui.standing = { names: [{ id, entityId, was, now, day, why }], bonds: [{ id, a, b?, bName?, kind, since, enabled }] }
 * Pure: no DOM, no SillyTavern.
 */
import { uniqueId } from './ids.js';

/** kind → what the first one is to the second; `en` is for the narrator, `group` merges the two spellings of a marriage. */
export const BOND_KINDS = Object.freeze({
  dating: { ru: 'встречается с', en: 'is dating', group: 'dating' },
  engaged: { ru: 'помолвлен(а) с', en: 'is engaged to', group: 'engaged' },
  marriedM: { ru: 'женат на', en: 'is married to', group: 'married' },
  marriedF: { ru: 'замужем за', en: 'is married to', group: 'married' },
  divorced: { ru: 'в разводе с', en: 'is divorced from', group: 'divorced' },
  ex: { ru: 'расстались с', en: 'broke up with', group: 'ex' },
});
/** What the other side of a bond is called in the window. */
const OTHER_RU = Object.freeze({ marriedM: 'в браке с', marriedF: 'в браке с' });
export const MAX_BONDS = 40;
export const MAX_NAME_CHANGES = 40;
const MAX_TEXT = 20000;

const clone = value => JSON.parse(JSON.stringify(value ?? {}));
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
const fold = text => clean(text).toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');

export const bondLabel = (bond, side = 'a') => (side === 'a' ? BOND_KINDS[bond.kind]?.ru : OTHER_RU[bond.kind] ?? BOND_KINDS[bond.kind]?.ru) ?? '';

/** The same two people in any order, or one person and the same free name. */
const sameSides = (left, right) => {
  const key = bond => [bond.a, bond.b || `~${fold(bond.bName)}`].sort().join('|');
  return key(left) === key(right);
};

/** A new standing with the status added. Marriage replaces dating and engagement of the same pair; divorce replaces marriage. */
export function addStatus(state, { a, b = '', bName = '', kind, day = 0 } = {}) {
  const standing = clone(state.ui?.standing);
  standing.bonds ??= [];
  standing.names ??= [];
  if (!Object.hasOwn(BOND_KINDS, kind)) throw new Error('Выберите статус.');
  const other = clean(bName);
  if (!a || !state.entities?.[a]) throw new Error('Выберите персонажа.');
  if (!b && !other) throw new Error('Выберите, с кем.');
  if (b && !state.entities?.[b]) throw new Error('Выберите персонажа.');
  if (b === a) throw new Error('Нужен кто-то другой.');
  const bond = { id: uniqueId('bond'), a, ...(b ? { b } : { bName: other }), kind, since: Math.max(0, Math.floor(Number(day) || 0)), enabled: true };
  if (standing.bonds.some(item => sameSides(item, bond) && item.kind === kind)) throw new Error('Такой статус уже записан.');
  const group = BOND_KINDS[kind].group;
  const replaced = { married: ['dating', 'engaged'], divorced: ['dating', 'engaged', 'married'], ex: ['dating', 'engaged'], engaged: ['dating'] }[group] ?? [];
  standing.bonds = standing.bonds.filter(item => !(sameSides(item, bond) && replaced.includes(BOND_KINDS[item.kind]?.group)));
  standing.bonds.push(bond);
  standing.bonds = standing.bonds.slice(-MAX_BONDS);
  return { standing, id: bond.id };
}

export function updateStatus(state, id, change) {
  const standing = clone(state.ui?.standing);
  standing.bonds ??= [];
  standing.names ??= [];
  const bond = standing.bonds.find(item => item.id === id);
  if (bond) change(bond, standing);
  return standing;
}

/** The name written down: { standing, name, aliases } for a hero who now goes by `now`; the old one stays as another name. */
export function renameWithMemory(state, entityId, now, { day = 0, why = '' } = {}) {
  const entity = state.entities?.[entityId];
  const value = clean(now);
  if (!entity) throw new Error('Персонаж не найден.');
  if (!value) throw new Error('Напишите новое имя.');
  if (fold(value) === fold(entity.name)) throw new Error('Это имя уже главное.');
  if (Object.values(state.entities).some(other => other.id !== entityId && fold(other.name) === fold(value))) throw new Error('Так уже зовут другого героя.');
  const standing = clone(state.ui?.standing);
  standing.names ??= [];
  standing.bonds ??= [];
  standing.names.push({ id: uniqueId('rename'), entityId, was: entity.name, now: value, day: Math.max(0, Math.floor(Number(day) || 0)), why: clean(why) });
  standing.names = standing.names.slice(-MAX_NAME_CHANGES);
  const aliases = [entity.name, ...(entity.aliases ?? [])].filter(alias => fold(alias) !== fold(value));
  return { standing, name: value, aliases };
}

/** Everything about one hero for a list: their name changes and their bonds with the other side's name. */
export function standingOf(state, entityId) {
  const standing = state.ui?.standing ?? {};
  const nameOf = bond => (bond.b ? state.entities?.[bond.b]?.name : bond.bName) ?? '';
  const mine = (standing.bonds ?? []).filter(bond => bond.a === entityId && (bond.b ? state.entities?.[bond.b] : bond.bName)).map(bond => ({ ...bond, side: 'a', other: nameOf(bond), label: bondLabel(bond, 'a') }));
  const theirs = (standing.bonds ?? []).filter(bond => bond.b === entityId && state.entities?.[bond.a]).map(bond => ({ ...bond, side: 'b', other: state.entities[bond.a].name, label: bondLabel(bond, 'b') }));
  return { names: (standing.names ?? []).filter(item => item.entityId === entityId), bonds: [...mine, ...theirs] };
}

export const STANDING_RULE = 'Name changes and statuses above are facts of the story now: use the new name in narration and speech; the old name is used only by those who knew the person before, or on purpose. Show a status through manner and small things, never by announcing it.';

/**
 * The lines for the prompt. `present` — ids of those on stage (the persona counts): a name change is told for them,
 * a status when one of its two sides is on stage.
 */
export function standingLines(state, present, { maxCharacters = 1200, today = 0 } = {}) {
  const standing = state.ui?.standing ?? {};
  const lines = [];
  const latest = new Map();
  for (const item of standing.names ?? []) latest.set(item.entityId, item);
  for (const item of latest.values()) {
    if (!state.entities?.[item.entityId] || !present?.has?.(item.entityId)) continue;
    const former = (standing.names ?? []).filter(one => one.entityId === item.entityId).map(one => one.was);
    const ago = today && item.day ? today - item.day : -1;
    lines.push(`name change: ${item.now} was called ${[...new Set(former)].join(' / ')} before${item.why ? ` (${item.why})` : ''}; now everyone goes by "${item.now}"${ago >= 0 && ago <= 30 ? '; the change is recent, people may still slip into the old name or remark on the new one' : ''}`);
  }
  for (const bond of standing.bonds ?? []) {
    if (bond.enabled === false) continue;
    const first = state.entities?.[bond.a];
    const second = bond.b ? state.entities?.[bond.b] : null;
    if (!first || (bond.b && !second)) continue;
    if (!present?.has?.(bond.a) && !(bond.b && present?.has?.(bond.b))) continue;
    const since = bond.since && today >= bond.since ? ` (for ${today - bond.since} day(s))` : '';
    lines.push(`status: ${first.name} ${BOND_KINDS[bond.kind].en} ${second ? second.name : bond.bName}${since}`);
  }
  const out = [];
  let size = 0;
  for (const line of lines) { size += line.length + 1; if (size > maxCharacters) break; out.push(line); }
  return out;
}
