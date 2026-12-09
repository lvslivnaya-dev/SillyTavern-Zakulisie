import { MEMBER_TYPES, ENTRY_GROUPS, addLinks, addMember, cleanWords, entriesOfWorld, essenceOf, makeEntrySection, updateEntry } from '../core/worlds.js';
import { RESOURCE_FIELD, resourceKinds } from '../core/resource-kinds.js';
import { KIN_TYPES } from '../core/worlds-hints.js';
import { importNotes, keyOf, parseNote } from './worlds-import.js';
import { ruleName, wordLines } from './worlds-note-format.js';
import { IMPORTANCE } from '../core/world-passport.js';

/**
 * Notes of a folder → what differs from the world of the encyclopedia: the other way round from the export, for the notes that were
 * written or corrected in Obsidian (by a person or by an AI). Pure: reading the files and showing the differences is the caller's job.
 *
 * A note is matched to a card by its type and name, like the import does. What the note has and the card does not is offered; what differs is
 * shown side by side. Only what a note can carry is compared: the essence («кратко»), the other names, the tags, the forms of the names, the
 * sections (by their title) with the settings the note writes, the card it sits in, the species it varies, the ties, the members of a clan.
 * What a note leaves unsaid and what it cannot carry (pictures, roads) is never touched. What is in the encyclopedia and not in the folder
 * stays: nothing is deleted.
 *
 * compareNotes → { worldId, added, changed, same, onlyHere, skipped, duplicates }; applySync applies the chosen part.
 */
const norm = name => String(name ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const cleaned = text => String(makeEntrySection({ text }).text ?? '').replace(/\s+/g, ' ').trim();
const isPlace = type => ENTRY_GROUPS.place.includes(type);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ruleText = section => [ruleName(section.when), section.keys?.length ? `слова: ${section.keys.join(', ')}` : '', section.knows?.length ? `знают: ${section.knows.join(', ')}` : ''].filter(Boolean).join('\n');

export function compareNotes(data, files, { worldId }) {
  const entries = entriesOfWorld(data, worldId);
  const byKey = new Map(entries.map(entry => [keyOf(entry.type, entry.name), entry]));
  const byName = new Map();
  const placeByName = new Map();
  for (const entry of entries) {
    if (!byName.has(norm(entry.name))) byName.set(norm(entry.name), entry);
    if (isPlace(entry.type) && !placeByName.has(norm(entry.name))) placeByName.set(norm(entry.name), entry);
  }
  const nameOf = id => entries.find(entry => entry.id === id)?.name ?? '';
  const linkKeys = new Set(data.links.flatMap(link => [`${link.fromId}|${link.toId}|${link.rel}`, `${link.toId}|${link.fromId}|${link.rel}`]));
  const out = { worldId, added: [], changed: [], same: 0, onlyHere: 0, skipped: [], duplicates: 0 };
  const seen = new Set();
  const matched = new Set();
  for (const file of files ?? []) {
    const parsed = parseNote(file.path, file.text);
    if (parsed.skip) { out.skipped.push({ path: file.path, reason: parsed.skip }); continue; }
    const { spec } = parsed;
    const key = keyOf(spec.type, spec.name);
    if (seen.has(key)) { out.duplicates += 1; continue; }
    seen.add(key);
    const entry = byKey.get(key);
    if (!entry) { out.added.push({ id: key, path: file.path, name: spec.name, type: spec.type, sections: spec.sections.filter(section => section.kind !== 'essence').length }); continue; }
    matched.add(entry.id);
    const changes = [];
    const push = change => changes.push({ id: `${entry.id}:${changes.length}`, ...change });

    const essence = essenceOf(entry)?.text ?? '';
    if (spec.essence && cleaned(spec.essence) !== cleaned(essence)) push({ kind: 'essence', title: 'Базовая информация', before: essence, after: spec.essence, value: spec.essence });

    const known = new Set([norm(entry.name), ...entry.aliases.map(norm)]);
    const newAliases = spec.aliases.filter(alias => !known.has(norm(alias)));
    if (newAliases.length) push({ kind: 'aliases', title: 'Другие названия', before: entry.aliases.join(', '), after: [...entry.aliases, ...newAliases].join(', '), value: [...entry.aliases, ...newAliases] });

    const ruleChange = (own, section, title) => {
      if (!own || !section?.said?.when) return;
      const next = makeEntrySection({ ...own, when: section.when, ...(section.said.keys ? { keys: section.keys } : {}), ...(section.said.knows ? { knows: section.knows } : {}) });
      const pickRule = item => ({ when: item.when, keys: item.keys, knows: item.knows });
      if (!equal(pickRule(next), pickRule(own))) push({ kind: 'section-rule', title, sectionId: own.id, before: ruleText(own), after: ruleText(next), value: pickRule(next) });
    };
    ruleChange(essenceOf(entry), spec.sections[0], 'Базовая информация');

    const haveTags = new Set((entry.tags ?? []).map(norm));
    const newTags = (spec.tags ?? []).filter(tag => !haveTags.has(norm(tag)));
    if (newTags.length) push({ kind: 'tags', title: 'Теги', before: (entry.tags ?? []).join(', '), after: [...entry.tags, ...newTags].join(', '), value: [...entry.tags, ...newTags] });

    if (spec.importance && spec.importance !== (entry.importance ?? 'normal')) push({ kind: 'importance', title: 'Важность', before: IMPORTANCE[entry.importance ?? 'normal'], after: IMPORTANCE[spec.importance], value: spec.importance });

    const kinds = resourceKinds(spec);
    const newKinds = kinds.filter(kind => !resourceKinds(entry).includes(kind));
    if (entry.type === 'resource' && newKinds.length) {
      const value = [...resourceKinds(entry), ...newKinds];
      push({ kind: 'resource-kinds', title: 'Разделы ресурса', before: resourceKinds(entry).join(', '), after: value.join(', '), value });
    }

    if (spec.words?.length) {
      const merged = new Map((entry.words ?? []).map(row => [norm(row.word), row]));
      for (const row of spec.words) merged.set(norm(row.word), row);
      const next = cleanWords(entry.name, [...entry.aliases, ...newAliases], [...merged.values()]);
      if (!equal(wordLines(next), wordLines(entry.words))) push({ kind: 'words', title: 'Склонения', before: wordLines(entry.words).join('\n'), after: wordLines(next).join('\n'), value: next });
    }

    // two sections of one title in a note (it happens) are matched in order: the first to the first, the second to the second
    const turn = new Map();
    for (const section of spec.sections.filter(item => item.kind !== 'essence')) {
      const title = norm(section.title);
      const nth = turn.get(title) ?? 0;
      turn.set(title, nth + 1);
      const own = entry.sections.filter(item => item.kind !== 'essence' && norm(item.title) === title)[nth];
      if (!own) push({ kind: 'section-add', title: section.title, nth, before: '', after: section.text, value: section.text, rule: section.when, keys: section.keys, knows: section.knows });
      else {
        if (cleaned(section.text) !== cleaned(own.text)) push({ kind: 'section', title: section.title, sectionId: own.id, before: own.text, after: section.text, value: section.text });
        ruleChange(own, section, section.title);
      }
    }

    const parentName = parsed.insideName || (isPlace(entry.type) ? parsed.parentName : '');
    if (parentName) {
      const parent = (parsed.insideName ? byName : placeByName).get(norm(parentName));
      if (parent && parent.id !== entry.id && parent.id !== entry.parentId) push({ kind: 'parent', title: 'Находится в', before: nameOf(entry.parentId) || '—', after: parent.name, value: parent.id });
    }
    if (KIN_TYPES.includes(entry.type) && parsed.kinName) {
      const base = byName.get(norm(parsed.kinName));
      if (base && base.id !== entry.id && base.id !== entry.kinOf) push({ kind: 'kin', title: 'Разновидность', before: nameOf(entry.kinOf) || '—', after: base.name, value: base.id });
    }

    const ties = [];
    for (const tie of parsed.related ?? []) {
      const target = byName.get(norm(tie.name));
      if (!target || target.id === entry.id || linkKeys.has(`${entry.id}|${target.id}|${tie.rel}`)) continue;
      if (!ties.some(item => item.toId === target.id && item.rel === tie.rel)) ties.push({ toId: target.id, rel: tie.rel, name: target.name });
    }
    if (ties.length) push({ kind: 'links', title: 'Связи', before: '', after: ties.map(tie => (tie.rel ? `${tie.name} — ${tie.rel}` : tie.name)).join('\n'), value: ties.map(({ toId, rel }) => ({ toId, rel })) });

    if (MEMBER_TYPES.includes(entry.type)) {
      const have = new Set(data.members.filter(member => member.clanId === entry.id && !member.cardId).map(member => norm(member.name)));
      const fresh = (parsed.members ?? []).filter(member => !have.has(norm(member.name)));
      if (fresh.length) push({ kind: 'members', title: 'Члены', before: '', after: fresh.map(member => [member.name, member.role, member.branch].filter(Boolean).join(' — ')).join('\n'), value: fresh });
    }

    if (changes.length) out.changed.push({ entryId: entry.id, name: entry.name, type: entry.type, path: file.path, changes });
    else out.same += 1;
  }
  out.onlyHere = entries.length - matched.size;
  return out;
}

function applyChange(data, entryId, change) {
  const entry = data.entries.find(item => item.id === entryId);
  if (!entry) throw new RangeError('Карточка не найдена');
  if (change.kind === 'essence') return updateEntry(data, entryId, { essence: change.value }).data;
  if (change.kind === 'aliases') return updateEntry(data, entryId, { aliases: change.value }).data;
  if (change.kind === 'section') return updateEntry(data, entryId, { sections: entry.sections.map(section => (section.id === change.sectionId ? { ...section, text: change.value } : section)) }).data;
  if (change.kind === 'section-add') {
    // The same new section may wait twice (the AI sent the note again before the first one was taken): the second does not add it
    // once more — it writes into the section that is there by now.
    const there = entry.sections.filter(item => item.kind !== 'essence' && norm(item.title) === norm(change.title))[change.nth ?? 0];
    const sections = there
      ? entry.sections.map(section => (section.id === there.id ? { ...section, text: change.value } : section))
      : [...entry.sections, makeEntrySection({ kind: 'text', title: change.title, text: change.value, when: change.rule, keys: change.keys, knows: change.knows })];
    return updateEntry(data, entryId, { sections }).data;
  }
  if (change.kind === 'section-rule') return updateEntry(data, entryId, { sections: entry.sections.map(section => (section.id === change.sectionId ? { ...section, ...change.value } : section)) }).data;
  if (change.kind === 'tags') return updateEntry(data, entryId, { tags: change.value }).data;
  if (change.kind === 'resource-kinds') return updateEntry(data, entryId, { fields: { ...entry.fields, [RESOURCE_FIELD]: change.value } }).data;
  if (change.kind === 'words') return updateEntry(data, entryId, { words: change.value }).data;
  if (change.kind === 'importance') return updateEntry(data, entryId, { importance: change.value }).data;
  if (change.kind === 'parent') return updateEntry(data, entryId, { parentId: change.value }).data;
  if (change.kind === 'kin') return updateEntry(data, entryId, { kinOf: change.value }).data;
  if (change.kind === 'links') return addLinks(data, change.value.map(tie => ({ fromId: entryId, toId: tie.toId, rel: tie.rel }))).data;
  if (change.kind === 'members') return change.value.reduce((next, member) => addMember(next, entryId, member), data);
  throw new RangeError(`Неизвестное изменение: ${change.kind}`);
}

/**
 * The chosen part of a comparison. `addedIds` and `changeIds` are the ids of the new cards and of the changes to take.
 * → { data, added, applied, failed: [{ name, title, reason }] } — a change that cannot be made (a place that would sit in itself) is told, the rest goes on.
 */
export function applySync(data, files, plan, { addedIds = new Set(), changeIds = new Set() } = {}) {
  let out = data;
  let applied = 0;
  const failed = [];
  for (const card of plan.changed) {
    for (const change of card.changes) {
      if (!changeIds.has(change.id)) continue;
      try { out = applyChange(out, card.entryId, change); applied += 1; } catch (error) { failed.push({ name: card.name, title: change.title, reason: error?.message ?? String(error) }); }
    }
  }
  const chosen = new Set(plan.added.filter(item => addedIds.has(item.id)).map(item => item.path));
  let added = 0;
  if (chosen.size) {
    const result = importNotes(out, (files ?? []).filter(file => chosen.has(file.path)), { worldId: plan.worldId });
    out = result.data;
    added = result.added;
  }
  return { data: out, added, applied, failed };
}
