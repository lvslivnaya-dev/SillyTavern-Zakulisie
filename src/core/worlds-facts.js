/**
 * Facts about places that the story has already shown («the bathroom is at the end of the corridor»). The person asks for them: the model reads the last
 * posts and proposes new facts about the places of the scene, the person answers «Принять» / «Нет» for each, and an accepted one goes into the card of the
 * place, into the section «Установлено в истории» (rule: when the place is the scene), so the next replies keep to it. Pure: no DOM, no model here.
 */
import { ENTRY_GROUPS, makeEntrySection, updateEntry } from './worlds.js';
import { LAYOUT_TITLE } from './worlds-layout.js';
import { activeEntries } from './worlds-chat.js';
import { nameMatchers, narratorAllowed } from './worlds-prompt.js';

export const FACTS_TITLE = 'Установлено в истории';
export const FACT_LIMITS = Object.freeze({ places: 25, fact: 240, proposals: 12, known: 700 });
const placeTypes = new Set(ENTRY_GROUPS.place);
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim();

/**
 * Every place of the worlds that are on in the chat, as the chronicler is told about them, so that the scene gets the name
 * of the record and not a made-up one. Houses and lands first, then what stands in them.
 * → [{ id, name, aliases, parentId, about }]
 */
export function placesForChronicle(data, selection, narratorIds = []) {
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const places = activeEntries(data, selection)
    .filter(entry => placeTypes.has(entry.type) && narratorAllowed(worlds.get(entry.worldId)?.narrators, narratorIds) && narratorAllowed(entry.narrators, narratorIds));
  const ids = new Set(places.map(entry => entry.id));
  return places
    .map(entry => ({
      id: entry.id, name: entry.name, aliases: entry.aliases ?? [], parentId: ids.has(entry.parentId) ? entry.parentId : '',
      about: oneLine(entry.sections.find(section => section.kind === 'essence')?.text),
    }))
    .sort((left, right) => Number(Boolean(left.parentId)) - Number(Boolean(right.parentId)));
}

export const RULES_LIMIT = 24000;

/**
 * What the check of slips holds a reply against, besides the state of the scene: of every world that is on in the chat, the memos of its
 * passport («Чего здесь нет», «Следствия») and «Чего нет» of its AU. → a text, '' when nothing is written.
 */
export function rulesForChronicle(data, selection, narratorIds = []) {
  const on = new Set(activeEntries(data, selection).map(entry => entry.worldId));
  return data.worlds
    .filter(world => on.has(world.id) && narratorAllowed(world.narrators, narratorIds))
    .map(world => {
      const lines = [
        world.passport?.lacks ? `Does NOT exist here (and what is used instead): ${world.passport.lacks}` : '',
        world.au?.absent ? `Removed from the canon in this world: ${world.au.absent}` : '',
        world.passport?.laws ? `Always true here: ${world.passport.laws}` : '',
      ].filter(Boolean);
      return lines.length ? [`World «${world.name}»`, ...lines].join('\n') : '';
    })
    .filter(Boolean).join('\n').slice(0, RULES_LIMIT);
}

/**
 * The places the model is asked about: the place of the scene and the places named in the last posts, what holds them (the building of the room) and what stands in them,
 * at most FACT_LIMITS.places. scene: { messages, place, narratorIds }. → [{ id, name, type, known }] (known: what the card already says about it, cut short).
 */
export function placesForFacts(data, selection, scene = {}) {
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const places = activeEntries(data, selection)
    .filter(entry => placeTypes.has(entry.type) && narratorAllowed(worlds.get(entry.worldId)?.narrators, scene.narratorIds) && narratorAllowed(entry.narrators, scene.narratorIds));
  const byId = new Map(places.map(entry => [entry.id, entry]));
  const recent = norm((scene.messages ?? []).slice(-8).join('\n'));
  const placeText = norm(scene.place);
  const here = [];
  const named = [];
  for (const entry of places) {
    const matchers = nameMatchers(entry);
    if (placeText && matchers.some(re => re.test(placeText))) here.push(entry);
    else if (recent && matchers.some(re => re.test(recent))) named.push(entry);
  }
  const picked = [];
  const take = entry => { if (entry && !picked.some(item => item.id === entry.id)) picked.push(entry); };
  here.forEach(take);
  named.forEach(take);
  for (const entry of [...here, ...named]) for (let cursor = byId.get(entry.parentId), guard = 0; cursor && guard < 8; cursor = byId.get(cursor.parentId), guard += 1) take(cursor);
  for (const entry of [...here, ...named]) places.filter(child => child.parentId === entry.id).forEach(take);
  return picked.slice(0, FACT_LIMITS.places).map(entry => {
    const known = entry.sections.filter(section => section.title === FACTS_TITLE || section.title === LAYOUT_TITLE).map(section => section.text).join(' ');
    return { id: entry.id, name: entry.name, type: entry.type, known: oneLine(known).slice(0, FACT_LIMITS.known) };
  });
}

/** The answer of the model → [{ entryId, fact }]: only ids of the list, one short sentence each, no repeats of one fact, the first FACT_LIMITS.proposals. */
export function parseFacts(raw, allowedIds) {
  const allowed = new Set(allowedIds);
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(raw?.facts) ? raw.facts : []) {
    const entryId = String(item?.id ?? '');
    const fact = oneLine(item?.fact).slice(0, FACT_LIMITS.fact);
    const key = `${entryId}|${norm(fact)}`;
    if (!allowed.has(entryId) || fact.length < 6 || seen.has(key)) continue;
    seen.add(key);
    out.push({ entryId, fact });
    if (out.length >= FACT_LIMITS.proposals) break;
  }
  return out;
}

/** Add a fact to the section «Установлено в истории» of a place card (made when missing); a fact already there is not written twice. → { data, added } */
export function addFact(data, entryId, fact) {
  const entry = data.entries.find(item => item.id === entryId);
  if (!entry) throw new RangeError('Запись не найдена');
  const line = `- ${oneLine(fact).slice(0, FACT_LIMITS.fact)}`;
  const section = entry.sections.find(item => item.title === FACTS_TITLE);
  if (section?.text.split('\n').some(existing => norm(existing) === norm(line))) return { data, added: false };
  const text = section?.text.trim() ? `${section.text.trim()}\n${line}` : line;
  if (text.length > 12000) throw new RangeError(`Раздел «${FACTS_TITLE}» полон: уберите лишнее.`);
  const sections = section
    ? entry.sections.map(item => (item === section ? { ...item, text } : item))
    : [...entry.sections, makeEntrySection({ kind: 'text', title: FACTS_TITLE, text, when: 'scene' })];
  return { data: updateEntry(data, entryId, { sections }).data, added: true };
}
