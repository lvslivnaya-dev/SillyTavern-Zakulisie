import { MEMBER_TYPES, entriesOfWorld, essenceOf } from '../core/worlds.js';
import { KIN_TYPES, PLACE_TYPES, TYPE_INFO } from '../core/worlds-hints.js';
import { ruleForTitle } from '../core/worlds-templates.js';
import { ruleName, settingLines, wordLines } from './worlds-note-format.js';
import { IMPORTANCE } from '../core/world-passport.js';

/**
 * A world of the encyclopedia → notes for Obsidian: the other way of worlds-import.js, in the same shape the templates of the set have
 * (`тип`, `название`, `алиасы`, `теги`, `родитель` / `внутри`, `разновидность_от`, `члены`, `склонения`, `связи`, `кратко`, then the sections
 * as «## …» with their settings). What was imported can be written back, and an AI that reads it sees the whole world.
 * Pure: the caller writes the files.
 *
 * Not carried (the file of a whole world carries it, worlds-file.js): pictures and maps, roads, the AU of the world,
 * the link of a member to a card of the characters (the note carries the name of the card).
 */
const FOLDERS = Object.freeze({
  continent: 'Локации/Континенты', country: 'Локации/Страны', region: 'Локации/Регионы', city: 'Локации/Города', village: 'Локации/Деревни', district: 'Локации/Районы',
  room: 'Локации/Помещения', object: 'Локации/Географические объекты', infrastructure: 'Пути',
  flora: 'Живой мир/Флора', fauna: 'Живой мир/Фауна', creature: 'Живой мир/Магические существа', ecosystem: 'Живой мир/Экосистемы', companion: 'Живой мир/Компаньоны',
  race: 'Народы и рода/Расы', folk: 'Народы и рода/Народы', clan: 'Народы и рода/Рода',
  organization: 'Общество/Организации', law: 'Общество/Право', currency: 'Общество/Валюты', house: 'Общество/Дома и гербы', clothing: 'Общество/Одежда', resource: 'Общество/Ресурсы', religion: 'Общество/Религия', expression: 'Общество/Выражения', item: 'Общество/Предметы и оружие',
  magic: 'Системы мира/Магия', technology: 'Системы мира/Технологии', disease: 'Системы мира/Болезни', system: 'Системы мира', event: 'История',
});
/**
 * The folder of a card of this type inside the folder of a world: the sections of the encyclopedia (Локации, Живой мир, Народы и рода, Общество,
 * Системы мира, История, Пути) and a folder for each type in them. The export lays the notes this way; the skills, the guide and the Obsidian templates say the same.
 */
export const folderOf = type => FOLDERS[type] ?? 'Разное';

const quote = value => JSON.stringify(String(value ?? ''));
const link = name => `[[${String(name).replace(/[\]\[|#]/g, ' ').trim()}]]`;
const safeFile = name => String(name ?? '').replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Без названия';
const list = (key, items) => (items.length ? [`${key}:`, ...items.map(item => `  - ${quote(item)}`)] : []);

/** One card → the text of its note. `nameOf(id)` gives the name of another card of the world. */
export function entryNote(data, entry, nameOf, cardNames = {}, fileName = entry.name) {
  const front = ['---', `тип: ${TYPE_INFO[entry.type]?.key ?? 'предмет'}`];
  if (fileName !== entry.name) front.push(`название: ${quote(entry.name)}`);
  front.push(...list('алиасы', entry.aliases ?? []), ...list('теги', entry.tags ?? []));
  const parent = entry.parentId ? nameOf(entry.parentId) : '';
  const parentType = data.entries.find(item => item.id === entry.parentId)?.type;
  if (parent) front.push(`${PLACE_TYPES.includes(entry.type) && PLACE_TYPES.includes(parentType) ? 'родитель' : 'внутри'}: ${quote(link(parent))}`);
  const kin = entry.kinOf ? nameOf(entry.kinOf) : '';
  if (kin && KIN_TYPES.includes(entry.type)) front.push(`разновидность_от: ${quote(link(kin))}`);
  if (MEMBER_TYPES.includes(entry.type)) {
    // «Имя — роль — ветвь»; a branch without a role gets «-» in the place of the role
    // a member bound to a card of the characters is written by the name of the card (`cardNames`: cardId → name); the note holds names only
    front.push(...list(entry.type === 'companion' ? 'хозяева' : 'члены', (data.members ?? []).filter(member => member.clanId === entry.id).map(member => ({ ...member, name: member.cardId ? cardNames[member.cardId] : member.name })).filter(member => member.name)
      .map(member => (member.branch ? `${member.name} — ${member.role || '-'} — ${member.branch}` : member.role ? `${member.name} — ${member.role}` : member.name))));
  }
  front.push(...list('склонения', wordLines(entry.words)));
  if (entry.lang === 'en') front.push('язык: en');
  if (entry.importance) front.push(`важность: ${IMPORTANCE[entry.importance]}`);
  const ties = (data.links ?? []).filter(item => item.fromId === entry.id).map(item => ({ name: nameOf(item.toId), rel: item.rel })).filter(item => item.name);
  front.push(...list('связи', ties.map(item => (item.rel ? `${link(item.name)} — ${item.rel}` : link(item.name)))));
  const essence = essenceOf(entry)?.text?.trim() ?? '';
  const own = essenceOf(entry);
  if (own && own.when !== 'mention') front.push(`кратко_когда: ${quote(ruleName(own.when))}`);
  front.push(...list('кратко_слова', own?.keys ?? []), ...list('кратко_знают', own?.knows ?? []));
  for (const [key, value] of Object.entries(entry.fields ?? {})) front.push(...(Array.isArray(value) ? list(key, value) : [`${key}: ${quote(value)}`]));
  front.push(`кратко: ${quote(essence.replace(/\s+/g, ' '))}`, '---');
  const body = entry.sections.filter(section => section.kind !== 'essence' && section.text.trim())
    .map(section => `## ${section.title || 'Раздел'}\n${[...settingLines(section, ruleForTitle(section.title || 'Раздел')), section.text.trim()].join('\n')}\n`);
  return `${front.join('\n')}\n${body.length ? `\n${body.join('\n')}` : ''}`;
}

/** The world → [{ path, text }]: `<Мир>/<группа>/<название>.md`; two cards of one name get «(2)». */
export function exportWorldNotes(data, worldId, { cardNames = {} } = {}) {
  const world = data.worlds.find(item => item.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  const entries = entriesOfWorld(data, worldId);
  const names = new Map(entries.map(entry => [entry.id, entry.name]));
  const nameOf = id => names.get(id) ?? '';
  const used = new Set();
  const files = [];
  for (const entry of entries) {
    const folder = `${safeFile(world.name)}/${folderOf(entry.type)}`;
    let file = safeFile(entry.name);
    for (let n = 2; used.has(`${folder}/${file}`.toLocaleLowerCase('ru')); n += 1) file = `${safeFile(entry.name)} (${n})`;
    used.add(`${folder}/${file}`.toLocaleLowerCase('ru'));
    files.push({ path: `${folder}/${file}.md`, text: entryNote(data, entry, nameOf, cardNames, file) });
  }
  return files;
}
