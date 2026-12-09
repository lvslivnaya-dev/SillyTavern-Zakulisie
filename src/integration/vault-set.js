/**
 * The set of notes for Obsidian («Закулисье-набор»): the templates of every card of the encyclopedia (made from the code, so a template has
 * exactly the sections the card has), the questionnaires, the skills and the prompt for an AI, and the guide. One file holds them all:
 *
 *     === ФАЙЛ: путь/к/файлу.md ===
 *     …text of the file…
 *
 * Pure: no DOM, no file access. tools/build-set.mjs builds the file, the encyclopedia page lays it out in a folder.
 */
import { MEMBER_TYPES } from '../core/worlds.js';
import { SECTION_TEMPLATES } from '../core/worlds-templates.js';
import { ESSENCE_HINT, KIN_TYPES, PLACE_TYPES, SECTION_HINTS, TYPE_INFO } from '../core/worlds-hints.js';
import { folderOf } from './worlds-export.js';
import { ruleForTitle } from '../core/worlds-templates.js';
import { RULE_WORDS, ruleName } from './worlds-note-format.js';

const FILE_MARK = /^=== ФАЙЛ: (.+?) ===$/;

/**
 * Where the files go and how the texts name those places: `refs` are the words inside the texts, the other fields the real paths in the picked folder.
 * Only the general profile lives here; a personal one (the paths of one vault) is read from `tools/profile.<имя>.local.json`, which git does not take (tools/build-set.mjs).
 */
export const PROFILES = Object.freeze({
  generic: Object.freeze({
    name: 'generic',
    refs: {
      ПЕРСОНАЖИ: 'Закулисье/Персонажи', ПЕРСОНЫ: 'Закулисье/Персоны', МИРЫ: 'Закулисье/Миры', ШАБЛОНЫ: 'Закулисье/Шаблоны', ИИ: 'Закулисье/ИИ', ЧИТАЙМЕНЯ: 'Закулисье/ЧИТАЙ-МЕНЯ.md',
      РАСШИРЕНИЕ: 'SillyTavern/public/scripts/extensions/third-party/SillyTavern-Zakulisie',
      ПРОВЕРКА: 'запусти `node <папка расширения Закулисье>/tools/check-notes.mjs <папка или файлы с карточками> --base <папка мира>` (папка расширения: SillyTavern/public/scripts/extensions/third-party/SillyTavern-Zakulisie). Скрипт печатает только ошибки и замечания. Если Node нет, сверь каждую карточку с шаблоном вручную: есть `тип` и `кратко`, заголовки как в шаблоне, ссылки `[[…]]` ведут на карточки, которые есть, лишних полей нет',
    },
    guide: 'Закулисье/ЧИТАЙ-МЕНЯ.md',
    templates: 'Закулисье/Шаблоны',
    chatPrompt: 'Закулисье/ИИ/Один промт для чата.md',
    skills: 'Закулисье/ИИ/skills',
    folders: ['Закулисье/Персонажи', 'Закулисье/Персоны', 'Закулисье/Миры'],
  }),
});

const clean = text => String(text ?? '').replace(/\r\n?/g, '\n');

/** The template of one type of card: the front matter the import reads, and exactly the sections of the card, each with its hint. */
export function entryTemplate(type) {
  const info = TYPE_INFO[type];
  if (!info) throw new RangeError(`Неизвестный тип: ${type}`);
  const front = ['---', `тип: ${info.key}`, 'название: ""', 'алиасы: []', 'теги: []'];
  front.push(PLACE_TYPES.includes(type) ? 'родитель: ""' : 'внутри: ""');
  if (KIN_TYPES.includes(type)) front.push('разновидность_от: ""');
  if (MEMBER_TYPES.includes(type)) front.push(type === 'companion' ? 'хозяева: []' : 'члены: []');
  front.push('важность: ""');
  front.push('склонения: []', 'связи: []', 'кратко: ""', 'кратко_когда: ""', 'кратко_слова: []', 'кратко_знают: []', '---');
  const how = [
    '%%',
    'Как заполнять (подсказки в режиме чтения не видны, их можно не стирать):',
    `- Это ${info.about}. Название карточки = название файла; поле «название» нужно, только если они различаются.`,
    `- кратко: ${ESSENCE_HINT}`,
    '- алиасы: другие названия, прозвища, написание латиницей. Каждое отдельной строкой.',
    '- теги: свои пометки для порядка, модели не уходят.',
    PLACE_TYPES.includes(type) ? '- родитель: ссылка на место, в котором это находится, например `"[[Вольтанес]]"`.' : '- внутри: ссылка на карточку, внутри которой эта лежит (вкладка «Внутри»), например `"[[Академия]]"`.',
    ...(KIN_TYPES.includes(type) ? ['- разновидность_от: ссылка на основной вид, если эта карточка его разновидность.'] : []),
    '- важность: опорная, обычная (пусто) или фон: насколько подробно расписывать.',
    ...(type === 'companion' ? ['- хозяева: имена персонажей или персон, с кем связан компаньон; можно несколько.'] : []),
    ...(MEMBER_TYPES.includes(type) && type !== 'companion' ? [`- члены: по одному на строке: \`"Имя — роль — ${type === 'clan' ? 'ветвь' : type === 'room' ? 'что здесь его' : 'отдел'}"\`.`] : []),
    '- склонения: можно не заполнять, Закулисье подбирает падежи само. Иначе по строке на слово: `"Слово — род, дат, вин, тв, пред"` или `"Слово — не склоняется"`.',
    '- связи: ссылки на другие карточки со словом: `"[[Название]] — слово"`.',
    `- «когда:» под заголовком: когда раздел уходит модели. Значения: ${RULE_WORDS.join(', ')}. Пустое = как сказано в подсказке раздела.`,
    '- «слова:» ключевые слова раздела через запятую (при пустом «когда» раздел уйдёт по ним). «знают:» имена тех, кто знает секрет. Для «Базовой информации» то же: кратко_когда, кратко_слова, кратко_знают.',
    '- Картинку ставят в самом Закулисье.',
    '- Разделы ниже это ровно разделы карточки в Закулисье. Названия не меняй. Раздел, на который нечего сказать, оставь пустым: он не загружается.',
    '%%',
  ];
  const sections = (SECTION_TEMPLATES[type] ?? []).flatMap(title => ['', `## ${title}`, 'когда:', 'слова:', `%% ${SECTION_HINTS[type]?.[title] ?? ''} Пустое «когда» = ${ruleName(ruleForTitle(title))}. %%`]);
  return `${[...front, ...how, ...sections].join('\n')}\n`;
}

/** «Карточка страны.md» → the name of the file of a type. */
export const templateFileName = type => `Карточка ${TYPE_INFO[type].file}.md`;

/** The table of the types for the guide. */
export function typesTable() {
  const rows = Object.entries(TYPE_INFO).map(([type, info]) => `| \`${info.key}\` | ${folderOf(type)} | ${info.about} | ${(SECTION_TEMPLATES[type] ?? []).join(', ')} |`);
  return ['| `тип:` | Папка внутри папки мира | Что это | Разделы (как в шаблоне) |', '|---|---|---|---|', ...rows].join('\n');
}

/** For the prompt of a chat: every type with its sections. */
export function typesForPrompt() {
  const lines = ['### Типы карточек, их папки и разделы', '', 'Заметка лежит в `<папка мира>/<папка типа>/Название.md`.', ''];
  for (const [type, info] of Object.entries(TYPE_INFO)) lines.push(`- \`${info.key}\` (${info.about}; папка «${folderOf(type)}»): ${(SECTION_TEMPLATES[type] ?? []).join(' · ')}`);
  return lines.join('\n');
}

const fill = (text, refs, extra = {}) => {
  let out = clean(text);
  for (const [key, value] of Object.entries({ ...refs, ...extra })) out = out.split(`{{${key}}}`).join(value);
  return out;
};

/**
 * sources = { guide, character, persona, chatPrompt, skills: { name: text } } → [{ path, text, skill? }] for the profile.
 * Skills carry `skill: true`: a profile with `skillsOutside` installs them into the folder of the skills of the AI tool, not into the vault.
 */
export function buildSetFiles(sources, profile) {
  const refs = profile.refs;
  const files = [];
  files.push({ path: profile.guide, text: fill(sources.guide, refs, { ТИПЫ: typesTable() }) });
  files.push({ path: `${profile.templates}/Анкета персонажа.md`, text: clean(sources.character) });
  files.push({ path: `${profile.templates}/Анкета персоны.md`, text: clean(sources.persona) });
  for (const type of Object.keys(TYPE_INFO)) files.push({ path: `${profile.templates}/Энциклопедия/${templateFileName(type)}`, text: entryTemplate(type) });
  files.push({ path: profile.chatPrompt, text: fill(sources.chatPrompt, refs, { КАРТОЧКИ: typesForPrompt() }) });
  for (const [name, text] of Object.entries(sources.skills ?? {})) files.push({ path: `${profile.skills}/${name}/SKILL.md`, text: fill(text, refs), skill: true });
  for (const [path, text] of Object.entries(sources.skillFiles ?? {})) files.push({ path: `${profile.skills}/${path}`, text: fill(text, refs), skill: true });
  return files;
}

/** The files as one text: a short word to the reader, then every file after its mark. */
export function serializeSet(files, intro = SET_INTRO) {
  const head = [intro].flat().join('\n');
  const body = files.map(file => `=== ФАЙЛ: ${file.path} ===\n${clean(file.text).replace(/\n+$/, '')}\n`).join('\n');
  return `${head}\n\n${body}`;
}

const SET_INTRO = [
  '# Закулисье: набор для Obsidian',
  '',
  'Это один файл со всей системой: структура папок, шаблоны карточек, анкеты, промты для ИИ и инструкция. Его читает человек, его читает ИИ.',
  '',
  'Как поставить: в Справочнике открой «Obsidian и ИИ», блок «Файлы» → «Установить набор в папку» и выбери папку своего хранилища: файлы разложатся сами. Это работает только в Chrome и Edge; в других браузерах (и если ты читаешь этот файл) раскладывай руками: каждый блок ниже начинается строкой `=== ФАЙЛ: путь ===`, всё до следующей такой строки это содержимое файла по этому пути.',
  '',
  'Прочти сначала файл `ЧИТАЙ-МЕНЯ.md`: там всё главное.',
];

/** The text of a set (or of a folder exported from the encyclopedia) → [{ path, text }]. A path with «..» or an absolute one is refused. */
export function parseSet(text) {
  const files = [];
  let current = null;
  for (const line of clean(text).split('\n')) {
    const mark = FILE_MARK.exec(line);
    if (mark) { current = { path: mark[1].trim(), lines: [] }; files.push(current); continue; }
    current?.lines.push(line);
  }
  return files
    .map(file => ({ path: file.path.replace(/\\/g, '/'), text: `${file.lines.join('\n').replace(/\n+$/, '')}\n` }))
    .filter(file => file.path && !file.path.startsWith('/') && !/^[A-Za-z]:/.test(file.path) && !file.path.split('/').includes('..'));
}
