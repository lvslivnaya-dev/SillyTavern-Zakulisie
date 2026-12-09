// Справочник расширения как заметки для хранилища Obsidian: заметка на карточку, страница на раздел, общий указатель.
// Над карточками раздела лежит подробный рассказ о разделе: он написан руками в tools/help-guides/<id раздела>.md.
// В тексте рассказа ссылка на карточку пишется {{card:id|слова}}, на раздел {{cat:id|слова}}.
//
// Запуск: node tools/export-help.mjs [--vault "D:/путь/к/хранилищу/"] [--dry] [--force]
//   --dry    только показать, что будет записано;
//   --force  заменить уже существующую папку «Справочник» (удаляются только файлы, которые сам этот скрипт и создал: с типом «справочник…»;
//            если в папке лежит что-то ещё, скрипт останавливается и называет такие файлы, ничего не трогая).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const code = path.resolve(here, '..') + '/';
const argValue = name => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : ''; };
const vault = (argValue('--vault') || 'D:/Ролевые/PR LOVE/').replace(/\\/g, '/').replace(/\/?$/, '/');
const outRel = '100_my_developments/Закулисье/Справочник';
const outDir = vault + outRel;
const dry = process.argv.includes('--dry');
const force = process.argv.includes('--force');

const { helpCategories } = await import(pathToFileURL(code + 'src/ui/pages/help-content.js').href);
const { TYPE_LABELS, GROUP_LABELS } = await import(pathToFileURL(code + 'src/ui/pages/encyclopedia.js').href);
const { ENTRY_GROUPS } = await import(pathToFileURL(code + 'src/core/worlds.js').href);
const categories = helpCategories({ typeLabels: TYPE_LABELS, groupLabels: GROUP_LABELS, entryGroups: ENTRY_GROUPS });

const guideOf = id => {
  const file = path.join(here, 'help-guides', `${id}.md`);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim() : '';
};

if (fs.existsSync(outDir) && !force) { console.log('Папка уже есть, ничего не делаю (добавьте --force, чтобы заменить):', outDir); process.exit(1); }

/** Files of the old copy: all must be ours (a note of the help), otherwise nothing is touched. */
function oldFiles(dir) {
  const result = { ours: [], foreign: [] };
  const walk = folder => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      const head = entry.name.endsWith('.md') ? fs.readFileSync(full, 'utf8').slice(0, 200) : '';
      (/^---\r?\nтип: справочник/.test(head) ? result.ours : result.foreign).push(full);
    }
  };
  walk(dir);
  return result;
}

const safe = text => String(text ?? '').replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 90);
const q = value => JSON.stringify(String(value ?? ''));
const yq = value => String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

// names of the notes first (links between cards need them)
const names = new Map();   // card id → note name
const used = new Set();
const folders = new Map(); // category id → folder name
categories.forEach((category, index) => {
  folders.set(category.id, `${String(index + 1).padStart(2, '0')} ${safe(category.title)}`);
  for (const section of category.sections) for (const card of section.cards) {
    let name = safe(`${card.cover} ${card.title}`);
    if (used.has(name.toLowerCase())) name = safe(`${name} (${card.id})`);
    used.add(name.toLowerCase());
    names.set(card.id, name);
  }
});

// the page of a category is named after it; when a card already has that name the page says so
const pageNames = new Map();
for (const category of categories) {
  let name = safe(`${category.icon} ${category.title}`);
  if (used.has(name.toLowerCase())) name = safe(`${name} (раздел)`);
  used.add(name.toLowerCase());
  pageNames.set(category.id, name);
}

/** The marks of the help text → markdown: links inside the extension become links between notes (or plain words when they lead to a button or a window). */
function convert(text) {
  // «[[…]]» in the text of the help is an example of Obsidian writing, not a link: it is shown as it is (except inside `code`, where it is shown anyway)
  let out = String(text ?? '').split(/(`[^`]*`)/).map((piece, index) => (index % 2 ? piece : piece.replaceAll('[[', '\\[\\[').replaceAll(']]', '\\]\\]'))).join('');
  out = out.replace(/\[([^\]]+)\]\(go:([a-z]+):([^)]*)\)/g, (_, word, kind, id) => (kind === 'card' && names.has(id) ? `[[${names.get(id)}|${word}]]` : word));
  const lines = out.split('\n').map(line => line.replace(/^(\s*)(#{1,6})\s/, (_, space) => `${space}### `));
  const result = [];
  const isList = line => /^\s*([-*]|\d+\.)\s/.test(line);
  lines.forEach((line, index) => {
    result.push(line);
    const next = lines[index + 1];
    if (next !== undefined && !(isList(line) && isList(next)) && line.trim() !== '' && next.trim() !== '') result.push('');
  });
  return result.join('\n').trim();
}

/** The hand-written guide: {{card:id|words}} and {{cat:id|words}} become links; an unknown id stops the work (a typo would be a dead link). */
const missing = [];
function guideLinks(text) {
  return text
    .replace(/\{\{card:([^|}]+)\|([^}]+)\}\}/g, (_, id, words) => { if (!names.has(id)) { missing.push(`card:${id}`); return words; } return `[[${names.get(id)}|${words}]]`; })
    .replace(/\{\{cat:([^|}]+)\|([^}]+)\}\}/g, (_, id, words) => { if (!pageNames.has(id)) { missing.push(`cat:${id}`); return words; } return `[[${pageNames.get(id)}|${words}]]`; });
}

function stepsMarkdown(steps) {
  const lines = [];
  steps.forEach((step, index) => {
    const [text, , inner] = step;
    lines.push(`${index + 1}. ${convert(text).replace(/\n+/g, ' ')}`);
    for (const sub of inner ?? []) lines.push(`    - ${convert(sub[0]).replace(/\n+/g, ' ')}`);
  });
  return lines.join('\n');
}

const nav = '> [!nav]\n> [[Справочник|📚 Справочник]]  [[Закулисье|← Закулисье]]  [[Разработки|🛠 Разработки]]';
const files = [];
let order = 0;
const total = categories.reduce((sum, category) => sum + category.sections.reduce((s, section) => s + section.cards.length, 0), 0);
let guided = 0;

for (const category of categories) {
  const folder = folders.get(category.id);
  const folderRel = `${outRel}/${folder}`;
  const pageName = pageNames.get(category.id);
  const blocks = [];
  const guide = guideLinks(guideOf(category.id));
  if (guide) guided += 1;
  const single = category.sections.length === 1 && category.sections[0].title === category.title;
  for (const section of category.sections) {
    const base = [
      '```base', 'filters:', '  and:', `    - file.folder == "${yq(folderRel)}"`, '    - тип == "справочник"', `    - раздел == "${yq(section.title)}"`,
      'views:', '  - type: cards', `    name: "${yq(section.title)}"`, '    order:', '      - file.name', '      - кратко', '    sort:', '      - property: порядок', '        direction: ASC', '    cardSize: 250', '```',
    ].join('\n');
    blocks.push([...(single ? [] : [`## ${section.title}`, '']), ...(section.note ? [`*${section.note}*`, ''] : []), base].join('\n'));
    for (const card of section.cards) {
      order += 1;
      const body = [];
      for (const part of card.parts) {
        const [label, text, , steps] = part;
        if (label) body.push(`## ${label}`);
        if (text) body.push(convert(text));
        if (steps?.length) body.push(stepsMarkdown(steps));
      }
      const note = [
        '---', 'тип: справочник', `категория: ${q(category.title)}`, `раздел: ${q(section.title)}`, `значок: ${q(card.cover)}`, `кратко: ${q(card.summary)}`,
        ...(card.badge ? [`метка: ${q(card.badge)}`] : []), `порядок: ${order}`, `id: ${q(card.id)}`, 'cssclasses:', '  - garden', '---', '',
        `> [!nav]\n> [[Справочник|📚 Справочник]]  [[${pageName}|← ${category.title}]]`, '',
        `# ${card.cover} ${card.title}`, '', ...(card.summary && !body.join(' ').replace(/\s+/g, ' ').startsWith(card.summary.replace(/…$/, '').replace(/\s+/g, ' ').slice(0, 60)) ? [`> ${card.summary}`, ''] : []), body.join('\n\n'), '',
      ].join('\n');
      files.push({ path: `${folderRel}/${names.get(card.id)}.md`, text: note });
    }
  }
  const cardsHead = guide ? ['## Карточки раздела', '', 'Каждая карточка — отдельная заметка: коротко и с подробностями по частям. Ниже они в том же порядке, что и в окне «Справочник».', ''] : [];
  const page = [
    '---', 'тип: справочник-раздел', `порядок: ${files.length}`, `значок: ${q(category.icon)}`, 'cssclasses:', '  - garden', '---', '', nav, '',
    `# ${category.icon} ${category.title}`, '', ...(guide ? [guide, ''] : []), ...cardsHead, blocks.join('\n\n'), '',
  ].join('\n');
  files.push({ path: `${folderRel}/${pageName}.md`, text: page });
}

const index = [
  '---', 'тип: справочник-страница', 'cssclasses:', '  - garden', '---', '',
  '> [!nav]\n> [[Закулисье|← Закулисье]]  [[Разработки|🛠 Разработки]]  [[Главная|🏠 Главная]]', '',
  '# 📚 Справочник Закулисья', '',
  `Копия справочника из расширения (карточек: ${total}) и подробный рассказ о каждом разделе: опора, пока справочник переписывается по-своему. Страница раздела начинается рассказом (что это, где открыть, как устроено, пошагово, на что смотреть), ниже идут карточки раздела в том же порядке, что и в окне «Справочник». Каждая карточка лежит заметкой: значок, название и короткая строка наверху, дальше части с заголовками. Поле \`id\` у карточки — её имя внутри расширения. Копия собирается скриптом \`tools/export-help.mjs\` из кода расширения; правки, сделанные здесь руками, при следующей сборке пропадут, поэтому свой справочник пишите в других заметках.`, '',
  '```base', 'filters:', '  and:', `    - file.folder.startsWith("${yq(outRel)}/")`, '    - тип == "справочник-раздел"',
  'views:', '  - type: cards', '    name: Разделы', '    order:', '      - file.name', '    sort:', '      - property: порядок', '        direction: ASC', '    cardSize: 240', '```', '',
  ...categories.map(category => `- [[${pageNames.get(category.id)}]] — ${category.sections.reduce((sum, section) => sum + section.cards.length, 0)}`), '',
].join('\n');
files.push({ path: `${outRel}/Справочник.md`, text: index });

if (missing.length) console.warn('В рассказах есть ссылки на то, чего больше нет (остались словами):', [...new Set(missing)].join(', '));
console.log('files', files.length, 'cards', total, 'guides', guided, 'of', categories.length);
if (dry) { console.log(files.slice(0, 2).map(file => file.path + '\n' + file.text.slice(0, 1500)).join('\n=====\n')); process.exit(0); }

if (fs.existsSync(outDir)) {
  const old = oldFiles(outDir);
  if (old.foreign.length) { console.error('В старой папке есть чужие файлы, ничего не удаляю:\n' + old.foreign.join('\n')); process.exit(3); }
  fs.rmSync(outDir, { recursive: true, force: true });
}
for (const file of files) {
  const target = vault + file.path;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, file.text, 'utf8');
}
console.log('written to', outDir);
