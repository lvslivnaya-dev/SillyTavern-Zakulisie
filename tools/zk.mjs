#!/usr/bin/env node
/**
 * The door of an AI into the encyclopedia of «Закулисье». It READS the files of the tavern and writes only the inbox; the encyclopedia itself
 * is written by the extension, which takes the inbox in (new cards at once, changes of cards after the person's word).
 *
 *   node tools/zk.mjs worlds                                   the worlds and how much is in them
 *   reading in steps (printed here):
 *   node tools/zk.mjs passport "<мир>"                         what the world is, the plan with counts, the queue (read first)
 *   node tools/zk.mjs list "<мир>" "<категория>"               the basic information of the top records of a category or subcategory
 *   node tools/zk.mjs card "<мир>" "<название>" [...]          a record in full; what holds it, lies in it and is tied to it in one line each
 *   node tools/zk.mjs branch "<мир>" "<название>" [--out <файл>]   a record with everything inside it, in full
 *   node tools/zk.mjs find "<мир>" "<слово>"                   every mention of a word, one line each
 *   node tools/zk.mjs check "<мир>"                            records thinner than the norm of the world, the queue
 *   node tools/zk.mjs read "<мир>" [--out <файл>]              the whole world into one file (only when really needed)
 *
 *   writing:
 *   node tools/zk.mjs types                                    every type of card, one line each, with its sections
 *   node tools/zk.mjs template "<тип>" [...]                   the template of a note of this type («персонаж», «персона», «календарь» too)
 *   node tools/zk.mjs work "<мир>"                             a new folder for drafts; prints its path
 *   node tools/zk.mjs send <файл.md | папка> [...] --world "<мир>" [--personas]
 *                                                              check the notes and put them into the inbox
 *   node tools/zk.mjs inbox                                    what still waits there
 *   node tools/zk.mjs clean <папка>                            remove a folder of drafts, once the tavern has taken everything
 *
 * --data <папка>: the user folder of the tavern (…/data/default-user); found by itself when the extension lies inside the tavern.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveData, normalizeWorlds } from '../src/core/worlds.js';
import { normalizeLibrary } from '../src/core/location-library.js';
import { characterText, findMentions, peopleOf, readBranch, readCard, readCheck, readList, readPassport } from '../src/integration/world-reading.js';
import { isPassportNote, readPassportNote } from '../src/integration/passport-note.js';
import { exportWorldNotes } from '../src/integration/worlds-export.js';
import { checkNotes } from '../src/integration/notes-check.js';
import { draftFromPersonaNote, draftFromQuestionnaire } from '../src/integration/character-import.js';
import { readFrontMatter } from '../src/integration/location-import.js';
import { entryTemplate, parseSet, serializeSet, typesForPrompt } from '../src/integration/vault-set.js';
import { TYPE_INFO } from '../src/core/worlds-hints.js';
import { INBOX_FILE, INBOX_PARTS } from '../src/integration/inbox.js';
import { genderOf, isCalendarNote, readBirthday, readCalendarNote } from '../src/integration/calendar-note.js';
import { bodyFields } from '../src/core/intim.js';
import { READY_SYSTEMS, normalizeSystems } from '../src/core/calendar-system.js';

const args = process.argv.slice(2);
const fail = text => { console.error(text); process.exit(1); };
/** `--name value` taken out of the arguments (every time it is there). */
function take(name) {
  const values = [];
  for (let at = args.indexOf(name); at >= 0; at = args.indexOf(name)) values.push(args.splice(at, 2)[1] ?? '');
  return values;
}
const has = name => { const at = args.indexOf(name); if (at >= 0) args.splice(at, 1); return at >= 0; };

const dataFlag = take('--data')[0] || process.env.ZAKULISIE_DATA || '';
const worldName = take('--world')[0] || '';
const outFile = take('--out')[0] || '';
const asPersonas = has('--personas');
const [command, ...rest] = args;

function dataDir() {
  if (dataFlag) return resolve(dataFlag);
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let step = 0; step < 12; step += 1, dir = dirname(dir)) {
    if (existsSync(join(dir, 'user', 'files'))) return dir; // an extension of one user: it lies inside the user folder
    if (existsSync(join(dir, 'data', 'default-user', 'user', 'files'))) return join(dir, 'data', 'default-user');
  }
  return fail('Не нашёл папку данных таверны. Укажите: --data <SillyTavern/data/default-user>');
}
// the templates need no data of the tavern
const DATA = command === 'types' || command === 'template' ? '' : dataDir();
const FILES = join(DATA, 'user', 'files');
const readText = path => readFileSync(path, 'utf8').replace(/^﻿/, '');

function load() {
  const worldsFile = join(FILES, 'zakulisie-worlds.json');
  const data = existsSync(worldsFile) ? normalizeWorlds(JSON.parse(readText(worldsFile))) : normalizeWorlds(null);
  const settingsFile = join(DATA, 'settings.json');
  const settings = existsSync(settingsFile) ? JSON.parse(readText(settingsFile)) : {};
  // the people of the worlds live in the encyclopedia's file; an old tavern that did not move them yet has them in the settings
  const inFile = existsSync(worldsFile) ? JSON.parse(readText(worldsFile)).library : null;
  return { data: liveData(data), library: normalizeLibrary(inFile ?? settings.extension_settings?.kulisy?.locationLibrary), calendars: normalizeSystems(settings.extension_settings?.kulisy?.calendarSystems) };
}
const CALENDAR_TEMPLATE = [
  '---', 'тип: календарь', '---',
  '%% Календарь мира: уходит в библиотеку календарей и становится календарём мира, если у мира его ещё нет. Дни рождения в анкетах мира',
  'пишутся по нему («5 Тающих льдов»). weekdays: 2–14; months: 1–36, days 1–99, of — форма после числа; season — id из seasons;',
  'kinds — погода: clear, cloudy, rain, storm, snow, fog, wind, heat (вес 1–100); holidays: date «MM-DD», intensity 1–3. %%',
  '```json',
  JSON.stringify({ name: 'Название', era: 'эры …', startWeekday: 1, weekdays: [{ name: 'Первый день' }, { name: 'Второй день' }],
    seasons: [{ id: 'winter', name: 'Зима', min: -15, max: 0, kinds: { snow: 40, clear: 30, cloudy: 30 } }],
    months: [{ name: 'Месяц', of: 'месяца', days: 30, season: 'winter' }], holidays: [{ title: 'Праздник', date: '01-01', intensity: 2 }] }, null, 2),
  '```',
].join('\n');
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const findWorld = (data, name) => data.worlds.find(world => norm(world.name) === norm(name) && !world.archived) ?? null;

/** The whole world as one text: the passport, every record, every character, the roads. */
function wholeText(ctx) {
  const { data, library, world } = ctx;
  const nameOf = id => data.entries.find(entry => entry.id === id)?.name ?? '';
  const roads = data.edges.filter(edge => edge.worldId === world.id).map(edge => `- ${nameOf(edge.fromId)} — ${nameOf(edge.toId)}${edge.km != null ? `, ${edge.km} км` : ''}${edge.hazards.length ? `; опасности: ${edge.hazards.join(', ')}` : ''}`);
  const notes = exportWorldNotes(data, world.id, { cardNames: Object.fromEntries((library.characters ?? []).map(card => [card.id, card.name])) });
  return [readPassport(ctx), ...(roads.length ? ['', '## Дороги', ...roads] : []), '', serializeSet(notes, '## Записи целиком (в форме заметок)'),
    ...[['Персонажи', false], ['Персоны', true]].flatMap(([title, persona]) => (peopleOf(ctx, persona).length ? ['', `## ${title} целиком`, '', peopleOf(ctx, persona).map(card => characterText(ctx, card)).join('\n\n')] : []))].join('\n');
}

function context(name) {
  const { data, library } = load();
  const world = findWorld(data, name ?? '');
  if (!world) fail(`Мир не найден. Есть: ${data.worlds.map(item => item.name).join(', ') || 'ни одного'}`);
  return { data, library, world };
}

const DRAFTS = join(tmpdir(), 'zakulisie');
function writeOut(text, fallback) {
  const target = resolve(outFile || join(DRAFTS, fallback));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text, 'utf8');
  console.log(`Записано в файл: ${target}\nЗнаков: ${text.length}, строк: ${text.split('\n').length}. Прочитайте его целиком (большой — по частям).`);
}
const fileName = name => String(name).replace(/[\\/:*?"<>|]/g, ' ').trim() || 'мир';

function walk(path, out = []) {
  if (!existsSync(path)) fail(`Нет такого пути: ${path}`);
  if (statSync(path).isFile()) { if (/\.(md|markdown)$/i.test(path)) out.push(path); return out; }
  for (const name of readdirSync(path)) if (!name.startsWith('.')) walk(join(path, name), out);
  return out;
}

const inboxPath = join(FILES, INBOX_FILE);
const inboxBlocks = () => (existsSync(inboxPath) ? parseSet(readText(inboxPath)) : []);

if (command === 'worlds') {
  const { data, library } = load();
  if (!data.worlds.length) console.log('Миров нет.');
  for (const world of data.worlds.filter(item => !item.archived)) {
    const cards = (library.characters ?? []).filter(card => card.worldId === world.id);
    console.log(`${world.name} — записей: ${data.entries.filter(entry => entry.worldId === world.id).length}, персонажей: ${cards.filter(card => !card.persona).length}, персон: ${cards.filter(card => card.persona).length}`);
  }
} else if (command === 'types') {
  console.log(typesForPrompt());
} else if (command === 'template') {
  if (!rest.length) fail('Использование: node tools/zk.mjs template "<тип>" [...] (типы: node tools/zk.mjs types)');
  for (const word of rest) {
    if (norm(word) === 'календарь') { console.log(CALENDAR_TEMPLATE); continue; }
    if (['персонаж', 'персона'].includes(norm(word))) {
      console.log(readText(join(dirname(fileURLToPath(import.meta.url)), '..', 'set', 'templates', norm(word) === 'персона' ? 'Анкета персоны.md' : 'Анкета персонажа.md')));
      continue;
    }
    const type = Object.keys(TYPE_INFO).find(id => id === norm(word) || norm(TYPE_INFO[id].key) === norm(word));
    console.log(type ? entryTemplate(type) : `Не знаю тип «${word}». Список: node tools/zk.mjs types`);
  }
} else if (command === 'passport') {
  console.log(readPassport(context(rest[0] ?? worldName)));
} else if (command === 'list') {
  const ctx = context(rest[0]);
  if (rest.length < 2) fail('Использование: node tools/zk.mjs list "<мир>" "<категория или подкатегория>"');
  for (const what of rest.slice(1)) console.log(`## ${what}\n${readList(ctx, what)}`);
} else if (command === 'card') {
  const ctx = context(rest[0]);
  if (rest.length < 2) fail('Использование: node tools/zk.mjs card "<мир>" "<название>" [...]');
  for (const name of rest.slice(1)) console.log(readCard(ctx, name));
} else if (command === 'branch') {
  const ctx = context(rest[0]);
  if (rest.length < 2) fail('Использование: node tools/zk.mjs branch "<мир>" "<название>"');
  const text = readBranch(ctx, rest[1]);
  if (outFile || text.length > 20000) writeOut(text, `${fileName(rest[1])}.md`); else console.log(text);
} else if (command === 'find') {
  const ctx = context(rest[0]);
  if (rest.length < 2) fail('Использование: node tools/zk.mjs find "<мир>" "<слово>" [...]');
  for (const query of rest.slice(1)) console.log(`## «${query}»\n${findMentions(ctx, query)}`);
} else if (command === 'check') {
  console.log(readCheck(context(rest[0] ?? worldName)));
} else if (command === 'read') {
  const ctx = context(rest[0] ?? worldName);
  writeOut(wholeText(ctx), `${fileName(ctx.world.name)}.md`);
} else if (command === 'work') {
  mkdirSync(DRAFTS, { recursive: true });
  console.log(mkdtempSync(join(DRAFTS, 'work-')));
} else if (command === 'clean') {
  // only a folder this tool has made can be removed, and only when nothing waits in the inbox
  const target = resolve(rest[0] ?? '');
  const inside = relative(DRAFTS, target);
  if (!rest[0] || !inside.startsWith('work-') || inside.includes(sep)) fail(`Убираю только папки черновиков, созданные командой work (внутри ${DRAFTS}).`);
  if (inboxBlocks().length) fail('Во входящих ещё лежат заметки: таверна их не забрала. Черновики оставлены.');
  rmSync(target, { recursive: true, force: true });
  for (const file of existsSync(DRAFTS) ? readdirSync(DRAFTS) : []) if (/\.md$/i.test(file)) rmSync(join(DRAFTS, file), { force: true });
  console.log('Черновики и выгрузки удалены.');
} else if (command === 'send') {
  if (!worldName || !rest.length) fail('Использование: node tools/zk.mjs send <файл.md | папка> [...] --world "<мир>" [--personas]');
  const { data, library, calendars } = load();
  const world = findWorld(data, worldName);
  const files = rest.flatMap(item => walk(resolve(item))).map(path => ({ path, text: readText(path) }));
  if (!files.length) fail('Заметок .md не нашлось.');
  // `в_архив: да`: the card or the record of that name goes to the Archive (after the person's word); the folder says which it is
  const archives = files.filter(file => /^(да|yes|true|1|\+)$/i.test(String([].concat(readFrontMatter(file.text).data['в_архив'] ?? [])[0] ?? '').trim()));
  files.splice(0, files.length, ...files.filter(file => !archives.includes(file)));
  const passports = files.filter(file => isPassportNote(file.text));
  const calendarNotes = files.filter(file => isCalendarNote(file.text));
  const cards = files.filter(file => !passports.includes(file) && !calendarNotes.includes(file) && readFrontMatter(file.text).data['тип']);
  const people = files.filter(file => !cards.includes(file) && !passports.includes(file) && !calendarNotes.includes(file));
  const queued = inboxBlocks();
  const known = [...(world ? data.entries.filter(entry => entry.worldId === world.id).map(entry => entry.name) : []),
    ...queued.filter(file => norm(file.path.split('/')[0]) === norm(worldName)).map(file => basename(file.path, '.md'))];
  const errors = [];
  if (cards.length) {
    for (const item of checkNotes(cards, { known }).problems) {
      console.log(`${item.level === 'error' ? 'ОШИБКА' : 'замечание'}  ${item.path}\n    ${item.text}`);
      if (item.level === 'error') errors.push(item);
    }
  }
  const title = world?.name ?? worldName.replace(/[\\/]/g, ' ').trim();
  const blocks = cards.map(file => ({ path: `${title}/${INBOX_PARTS.cards}/${basename(file.path)}`, text: file.text }));
  for (const file of archives) {
    const folders = file.path.split(/[\\/]/);
    const part = folders.includes(INBOX_PARTS.cards) ? INBOX_PARTS.cards : asPersonas || folders.includes(INBOX_PARTS.personas) ? INBOX_PARTS.personas : INBOX_PARTS.characters;
    blocks.push({ path: `${title}/${part}/${basename(file.path)}`, text: file.text });
  }
  if (passports.length > 1) fail('Паспорт у мира один: отправляйте один файл паспорта.');
  for (const file of passports) {
    const problems = readPassportNote(file.text).problems;
    for (const reason of problems) console.log(`ОШИБКА  ${file.path}\n    ${reason}`);
    if (problems.length) errors.push(file);
    // each sending of the passport is its own block: a second one must not eat the lines of the first, not yet taken
    blocks.push({ path: `${title}/${INBOX_PARTS.passport}/паспорт-${Date.now()}.md`, text: file.text });
  }
  // the calendar the birthdays are told in: the world's own, or the one sent now to a world that has none
  let sentCalendar = null;
  for (const file of calendarNotes) {
    const note = readCalendarNote(file.text);
    for (const reason of note.problems) console.log(`ОШИБКА  ${file.path}\n    ${reason}`);
    if (!note.system) { errors.push(file); continue; }
    sentCalendar ??= note.system;
    blocks.push({ path: `${title}/${INBOX_PARTS.calendar}/${basename(file.path)}`, text: file.text });
  }
  const worldCalendarId = world?.calendarId || sentCalendar?.id || '';
  const birthSystem = !worldCalendarId || worldCalendarId === 'earth' ? null : [...READY_SYSTEMS, ...calendars, ...(sentCalendar ? [sentCalendar] : [])].find(item => item.id === worldCalendarId);
  for (const file of people) {
    const persona = asPersonas || file.path.split(/[\\/]/).includes(INBOX_PARTS.personas);
    const person = (persona ? draftFromPersonaNote : draftFromQuestionnaire)(file.path, file.text);
    if (person?.genderText && !genderOf(person.genderText)) { console.log(`ОШИБКА  ${file.path}\n    пол «${person.genderText}»: нужно «м» или «ж»`); errors.push(file); continue; }
    const badBody = person?.bodyText ? Object.entries(person.bodyText).find(([key, value]) => !bodyFields({ [key]: value })[key]) : null;
    if (badBody) { console.log(`ОШИБКА  ${file.path}\n    ${{ age: 'возраст', height: 'рост', weight: 'вес' }[badBody[0]]} «${badBody[1]}»: нужно число (рост в сантиметрах, вес в килограммах)`); errors.push(file); continue; }
    if (person?.birthdayText && birthSystem !== undefined && !readBirthday(person.birthdayText, birthSystem)) {
      console.log(`ОШИБКА  ${file.path}\n    день рождения «${person.birthdayText}» не день календаря ${birthSystem ? `«${birthSystem.name}» (месяцы: ${birthSystem.months.map(month => month.of || month.name).join(', ')})` : 'земного'}`);
      errors.push(file); continue;
    }
    if (!person) { console.log(`ОШИБКА  ${file.path}\n    нет «тип» (карточка) и ни одного заполненного раздела «###» (анкета)`); errors.push(file); continue; }
    blocks.push({ path: `${title}/${persona ? INBOX_PARTS.personas : INBOX_PARTS.characters}/${basename(file.path)}`, text: file.text });
  }
  if (errors.length) fail(`Ничего не отправлено: ошибок ${errors.length}. Исправьте и отправьте снова.`);
  const paths = new Set(blocks.map(block => norm(block.path)));
  if (paths.size !== blocks.length) fail('Ничего не отправлено: два файла с одним именем.');
  // the same card sent again replaces what still waits
  const all = [...inboxBlocks().filter(block => !paths.has(norm(block.path))), ...blocks];
  mkdirSync(FILES, { recursive: true });
  writeFileSync(`${inboxPath}.tmp`, serializeSet(all, '# Входящие Закулисья: сюда пишет ИИ (tools/zk.mjs), Закулисье забирает.'), 'utf8');
  renameSync(`${inboxPath}.tmp`, inboxPath);
  console.log(`Отправлено во входящие: ${blocks.length} (мир «${title}»${world ? '' : ', будет создан'}). Закулисье заберёт их, когда окно таверны получит фокус или обновится: новое добавится само, изменения дождутся решения пользователя.`);
} else if (command === 'inbox') {
  const blocks = inboxBlocks();
  console.log(blocks.length ? `Во входящих: ${blocks.length}\n${blocks.map(block => `- ${block.path}`).join('\n')}` : 'Входящие пусты: всё забрано.');
} else fail('Команды: worlds · passport · list · card · branch · find · check · read (все с названием мира) · work · send <пути> --world "<мир>" [--personas] · inbox · clean <папка>');
