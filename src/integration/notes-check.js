import { MEMBER_TYPES, WORLDS_LIMITS } from '../core/worlds.js';
import { SECTION_TEMPLATES } from '../core/worlds-templates.js';
import { KIN_TYPES, PLACE_TYPES, TYPE_INFO } from '../core/worlds-hints.js';
import { keyOf, parseNote } from './worlds-import.js';
import { readFrontMatter } from './location-import.js';

/**
 * A check of notes before they are loaded into the encyclopedia (for a person and for an AI that has just written them): what would not become a card,
 * what would be lost, what does not belong on the card. Uses the real reader of the import, so «it passes here» means «it loads as it should».
 * Pure: the caller reads the files and prints. files: [{ path, text }]; `known`: names of other notes that links may lead to (the files themselves count).
 *
 * → { problems: [{ path, level: 'error' | 'warning', text }], cards: n, byType: { type: n } }
 * Errors: not loaded (no `тип`, unknown type), no «кратко», a link to a note that is not there, two cards of one name and type,
 * key words that the card would cut (too long) or drop (too many).
 * Warnings: a field the card does not have, a section that is not in the template of the type, a place field on a card that is not a place, left-over hints.
 */
const CARD_FIELDS = new Set(['вид_ресурса', 'источник', 'тип', 'название', 'title', 'алиасы', 'aliases', 'alias', 'теги', 'tags', 'родитель', 'внутри', 'разновидность_от', 'члены', 'склонения', 'связи', 'кратко', 'кратко_когда', 'кратко_слова', 'кратко_знают', 'язык', 'хозяева', 'важность']);
const WIKI = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
const norm = name => String(name ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const baseName = path => String(path).split(/[\\/]/).pop().replace(/\.(md|markdown)$/i, '');

export function checkNotes(files, { known = [] } = {}) {
  const named = (files ?? []).map(file => parseNote(file.path, file.text).spec?.name).filter(Boolean);
  const names = new Set([...known.map(norm), ...named.map(norm), ...(files ?? []).map(file => norm(baseName(file.path)))]);
  const problems = [];
  const byType = {};
  const seen = new Map();
  let cards = 0;
  const report = (path, level, text) => problems.push({ path, level, text });
  for (const file of files ?? []) {
    const parsed = parseNote(file.path, file.text);
    if (parsed.skip) { report(file.path, 'error', `не загрузится: ${parsed.skip}`); continue; }
    const { spec } = parsed;
    const type = spec.type;
    cards += 1;
    byType[type] = (byType[type] ?? 0) + 1;
    const key = keyOf(type, spec.name);
    if (seen.has(key)) report(file.path, 'error', `второй раз «${spec.name}» того же типа (первый: ${seen.get(key)})`); else seen.set(key, file.path);
    if (!spec.essence) report(file.path, 'error', 'пустое поле «кратко»: карточка останется без «Базовой информации», а она уходит модели при упоминании');
    const { data, body } = readFrontMatter(file.text);
    for (const field of Object.keys(data)) if (!CARD_FIELDS.has(field)) report(file.path, 'warning', `поле «${field}»: у карточки такого поля нет: его лучше убрать (статусы, версии и источники живут в журнале, а не в карточке)`);
    for (const text of parsed.warnings) report(file.path, 'warning', text);
    for (const section of spec.sections) {
      const title = section.title ?? 'Базовая информация';
      if (section.when === 'keys' && !section.keys.length) report(file.path, 'warning', `раздел «${title}» уходит по словам, а слов нет: он не уйдёт`);
      // the card cuts a long key silently, and a cut regular expression never matches
      for (const word of section.keys.filter(item => item.length > WORLDS_LIMITS.key)) report(file.path, 'error', `раздел «${title}»: ключ длиной ${word.length} знаков, влезает ${WORLDS_LIMITS.key}: обрежется и перестанет срабатывать («${word.slice(0, 40)}…»). Раздели на несколько коротких через запятую`);
      if (section.keys.length > WORLDS_LIMITS.keys) report(file.path, 'error', `раздел «${title}»: ключей ${section.keys.length}, влезает ${WORLDS_LIMITS.keys}: лишние пропадут`);
    }
    if (parsed.parentName && !PLACE_TYPES.includes(type)) report(file.path, 'warning', 'поле «родитель» у карточки, которая не место: оно не читается');
    if (parsed.kinName && !KIN_TYPES.includes(type)) report(file.path, 'warning', 'поле «разновидность_от» не у флоры и не у фауны: оно не читается');
    if (parsed.members.length && !MEMBER_TYPES.includes(type)) report(file.path, 'warning', 'поле «члены» (у компаньона «хозяева») не у рода, организации, помещения или компаньона: оно не читается');
    const allowed = new Set((SECTION_TEMPLATES[type] ?? []).map(norm));
    for (const section of spec.sections.filter(item => item.kind !== 'essence')) {
      if (!allowed.has(norm(section.title)) && !/^(общеизвестное|обзор мира)$/i.test(section.title)) report(file.path, 'warning', `раздел «${section.title}» не из шаблона «${TYPE_INFO[type]?.key ?? type}»: загрузится как свой, с правилом «рядом связанное»`);
    }
    if (/как заполнять|\{\{|<%/i.test(body)) report(file.path, 'warning', 'в тексте остались подсказки шаблона («Как заполнять», {{…}} или <% … %>)');
    const frontText = Object.entries(data).filter(([field]) => ['связи', 'родитель', 'внутри', 'разновидность_от', 'члены', 'хозяева'].includes(field)).flatMap(([, value]) => [].concat(value ?? [])).join('\n');
    const broken = [...new Set([...String(frontText).matchAll(WIKI)].map(match => match[1].trim()).filter(name => name && !names.has(norm(name))))];
    if (broken.length) report(file.path, 'error', `ссылка на карточку, которой нет: ${broken.map(name => `[[${name}]]`).join(', ')}`);
  }
  return { problems, cards, byType };
}
