/**
 * Whose sheets the writer of a card gets, so that nobody has to explain again who is who. A card with linked cards («Связанные
 * карточки», its own links and the cards that linked it) reads those and no other people; a card with none — the people its material
 * names. Records of the encyclopedia go by name; never a sexual, hidden or secret section.
 * Pure: no DOM, no SillyTavern.
 */
import { filledSections, sectionText } from './character-cards.js';
import { folderPath } from './location-library.js';
import { liveData } from './worlds.js';
import { circleOf } from './world-cards.js';

export const MENTION_LIMITS = Object.freeze({ people: 8, linked: 16, records: 10, person: 2200, record: 700, total: 16000, race: 5000, raceParent: 3500 });
const ORDER = ['basic', 'character', 'relationships', 'other', 'visual', 'voice', 'skills', 'daily'];
const HIDDEN_TITLE = /тайн|секрет|скрыт/i;
const lower = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');

/** The capitalised words of the text, and the whole text for names of several words. */
function reader(text) {
  const whole = lower(text);
  const words = [...new Set((String(text).match(/\p{Lu}[\p{L}\p{M}'’-]+/gu) ?? []).map(lower))];
  // a name stands in any of its cases: «Дракеном», «в Тосве»
  const one = name => {
    if (name.length < 3) return false;
    if (words.includes(name)) return true;
    const stem = name.length >= 4 ? name.slice(0, -1) : name;
    return words.some(word => word.startsWith(stem) && word.length <= name.length + 2);
  };
  return name => {
    const wanted = lower(name).trim();
    if (!/\s/.test(wanted)) return one(wanted);
    if (whole.includes(wanted)) return true;
    // a name of several words in a case: every word of it stands in the text
    const parts = wanted.split(/\s+/);
    return parts.every(part => one(part));
  };
}

function personText(card, limit = MENTION_LIMITS.person, tie = '') {
  const rank = section => { const at = ORDER.indexOf(section.kind); return at < 0 ? ORDER.indexOf('other') : at; };
  const head = `## ${[card.name, ...(card.aliases ?? []).slice(0, 3)].join(' / ')}${tie ? `\n${tie}` : ''}`;
  let room = limit - head.length;
  const lines = [];
  for (const section of filledSections(card).filter(item => !['nsfw', 'private'].includes(item.kind) && !HIDDEN_TITLE.test(item.title)).sort((a, b) => rank(a) - rank(b))) {
    const text = `### ${section.title}\n${sectionText(section)}`;
    const fits = text.length < room ? text : lines.length ? '' : `${text.slice(0, room)}…`;
    if (!fits) continue;
    room -= fits.length + 1;
    lines.push(fits);
  }
  return lines.length ? `${head}\n${lines.join('\n')}` : tie ? head : '';
}

function recordText(entry) {
  const text = openSections(entry).map(section => section.text.trim()).join('\n');
  return text ? `## ${entry.name}\n${text.length > MENTION_LIMITS.record ? `${text.slice(0, MENTION_LIMITS.record)}…` : text}` : '';
}

const openSections = entry => entry.sections.filter(section => section.when !== 'secret' && section.kind !== 'secret' && !HIDDEN_TITLE.test(section.title ?? '') && String(section.text ?? '').trim());

/**
 * The race set on the card, and the races it is a branch of: their records with the titles of the sections, whole sections as long as
 * they fit. → { block, names, ids }
 */
export function raceSheet(raceId, data) {
  const out = { block: '', names: [], ids: [] };
  if (!raceId || !data) return out;
  const byId = new Map(liveData(data).entries.map(entry => [entry.id, entry]));
  const parts = [];
  for (let entry = byId.get(raceId); entry && ['race', 'folk'].includes(entry.type) && !out.ids.includes(entry.id) && out.ids.length < 3; entry = byId.get(entry.parentId)) {
    const head = `## ${entry.name}${out.ids.length ? ' (the race the one above is a branch of; where they differ, the branch is right)' : ''}`;
    let room = out.ids.length ? MENTION_LIMITS.raceParent : MENTION_LIMITS.race;
    const lines = [];
    for (const section of openSections(entry)) {
      const text = `### ${section.title}\n${section.text.trim()}`;
      if (text.length > room) continue;
      room -= text.length + 1;
      lines.push(text);
    }
    out.ids.push(entry.id);
    out.names.push(entry.name);
    if (lines.length) parts.push([head, ...lines].join('\n'));
  }
  out.block = parts.join('\n\n');
  return out;
}

/**
 * The cards tied to this one: its own links first (the unsaved ones of the open card count), then the cards that linked it.
 * → [{ card, tie }]
 */
function linkedPeople(self, library) {
  const cards = library?.characters ?? [];
  const byId = new Map(cards.map(card => [card.id, card]));
  const own = self.links ?? byId.get(self.id)?.links ?? [];
  const found = new Map();
  for (const link of own) {
    const card = byId.get(link.id);
    if (card && card.id !== self.id) found.set(card.id, { card, tie: link.note ? `To ${self.name || 'the character'} this person is: ${link.note}` : '' });
  }
  for (const card of self.id ? cards : []) {
    const back = card.id === self.id ? null : (card.links ?? []).find(link => link.id === self.id);
    if (!back) continue;
    const tie = back.note ? `To ${card.name}, ${self.name || 'the character'} is: ${back.note}` : '';
    const had = found.get(card.id);
    if (!had) found.set(card.id, { card, tie });
    else if (tie) had.tie = [had.tie, tie].filter(Boolean).join('\n');
  }
  return [...found.values()];
}

/**
 * text — everything the writer is given about the card; self — { id, folderId, name, links? } of the card itself; library — the library;
 * data — the worlds; worldIds — the worlds to prefer. → { block, names }
 */
export function mentionedRecords({ text, self = {}, library = null, data = null, worldIds = [] }) {
  const mineCard = (library?.characters ?? []).find(card => card.id === self.id) ?? null;
  // the race chosen on the card (an unsaved choice counts) goes with every request, whatever the material says
  const race = raceSheet(self.raceId ?? mineCard?.raceId, data);
  const nothing = { block: '', names: race.names, ...(race.block ? { race: race.block } : {}) };
  const linked = linkedPeople(self, library).slice(0, MENTION_LIMITS.linked);
  if (!String(text ?? '').trim() && !linked.length) return nothing;
  const named = reader(text ?? '');
  const mine = folderPath(library ?? { folders: [] }, self.folderId).map(folder => folder.id);
  const near = card => {
    if (card.folderId === self.folderId) return 3;
    const path = folderPath(library, card.folderId).map(folder => folder.id);
    return mine.length && path[0] === mine[0] ? 2 : 1;
  };
  const hits = [];
  // by name only those the card may know: its own world, or its own fandom outside the worlds
  const knows = circleOf(library, { ...mineCard, ...self, worldId: mineCard?.worldId ?? self.worldId });
  for (const card of linked.length ? [] : (library?.characters ?? []).filter(knows)) {
    if (card.id === self.id || (self.name && lower(card.name) === lower(self.name))) continue;
    const by = [card.name, ...(card.aliases ?? [])].filter(named).map(lower);
    if (by.length) hits.push({ card, by, near: near(card) });
  }
  // of two who answer to one name the one from the nearer folder is meant
  const best = new Map();
  for (const hit of hits) for (const name of hit.by) best.set(name, Math.max(best.get(name) ?? 0, hit.near));
  const people = hits.filter(hit => hit.by.some(name => best.get(name) === hit.near)).sort((a, b) => b.near - a.near || a.card.name.localeCompare(b.card.name, 'ru')).slice(0, MENTION_LIMITS.people);

  const records = [];
  if (data) {
    const folders = new Set(folderPath(library ?? { folders: [] }, self.folderId).map(folder => lower(folder.name)));
    const home = mineCard?.worldId ?? self.worldId;
    // a card of a world reads the records of that world alone
    const own = new Set(home ? [home] : [...worldIds, ...data.worlds.filter(world => folders.has(lower(world.name))).map(world => world.id)]);
    const taken = new Set([...people.flatMap(hit => hit.by), ...linked.map(item => lower(item.card.name))]);
    for (const entry of liveData(data).entries) {
      if ((own.size && !own.has(entry.worldId)) || records.length >= MENTION_LIMITS.records || taken.has(lower(entry.name)) || race.ids.includes(entry.id)) continue;
      if ([entry.name, ...(entry.aliases ?? [])].some(named)) records.push(entry);
    }
  }
  const names = [];
  const parts = [];
  let room = MENTION_LIMITS.total;
  // many linked cards share the room: each gets less rather than the last ones nothing
  const each = linked.length ? Math.max(700, Math.min(MENTION_LIMITS.person, Math.floor((MENTION_LIMITS.total - 3000) / linked.length))) : MENTION_LIMITS.person;
  const sheets = linked.length ? linked.map(item => [item.card.name, personText(item.card, each, item.tie)]) : people.map(hit => [hit.card.name, personText(hit.card)]);
  for (const [name, block] of [...sheets, ...records.map(entry => [entry.name, recordText(entry)])]) {
    if (!block || block.length > room) continue;
    room -= block.length;
    names.push(name);
    parts.push(block);
  }
  return parts.length ? { ...nothing, block: parts.join('\n\n'), names: [...race.names, ...names] } : nothing;
}
