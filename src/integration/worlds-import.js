import { MEMBER_TYPES, ENTRY_GROUPS, addEntries, addLinks, addMember, updateEntry } from '../core/worlds.js';
import { ruleForTitle } from '../core/worlds-templates.js';
import { uniqueId } from '../core/ids.js';
import { markdownToText, readFrontMatter } from './location-import.js';
import { readKeys, readNames, readRule, readWords, takeSettings } from './worlds-note-format.js';

/**
 * Obsidian notes → cards of the encyclopedia (a folder picked in the browser, like the old library import). Pure: reading the files is the caller's job.
 *
 * A note becomes a card when its front matter has a `тип:` we know. The name is the file name, «Базовая информация» is the `кратко` field (the same
 * text as the «## Кратко» section, which is therefore not repeated), every other «## …» section becomes a section of the card with
 * its text as it is (only links and markup are made plain). Empty sections and the author's own service sections are left out.
 * `регион` / `страна` / `континент` give the place it sits in (when that note is imported too); the other plain fields are kept on the card.
 * Everything else a card has in words: `название` (when it differs from the file name), `теги`, `внутри` (any card inside any card),
 * `склонения`, `кратко_когда` / `кратко_слова` / `кратко_знают`, `язык`, and under a heading the lines `когда:`, `слова:`, `знают:`.
 * `алиасы` and the words of a `%% основные: слово, слово %%` line are other names; `родитель` is the place it sits in; `разновидность_от` is the species a
 * variant belongs to; `связи` are ties, each «[[Имя]] — слово»; `члены` of a clan are «Имя — роль — ветвь». The section «Общеизвестное» (once «Для лорбука», still read) is the part every resident knows.
 * Nothing is overwritten: a card with the same name and type in the world is skipped, so the import can be repeated.
 */
export const NOTE_TYPES = Object.freeze({
  континент: 'continent', страна: 'country', регион: 'region', город: 'city', деревня: 'village', район: 'district',
  инфраструктурный_объект: 'infrastructure', помещение: 'room', квартира: 'room', комната: 'room', географический_объект: 'object',
  флора: 'flora', фауна: 'fauna', магическое_существо: 'creature', экосистема: 'ecosystem', компаньон: 'companion',
  раса: 'race', подраса: 'race', народ: 'folk', род: 'clan', семья: 'clan',
  организация: 'organization', правовое_правило: 'law', валюта: 'currency', геральдика: 'house', одежда: 'clothing', ресурс: 'resource', система_мира: 'system', религия: 'religion', выражение: 'expression', магия: 'magic', технология: 'technology', технологии: 'technology', болезнь: 'disease',
  историческое_событие: 'event', предмет: 'item', оружие: 'item', артефакт: 'item',
});

/** Notes that are not cards: other kinds, or kinds that live elsewhere. */
const LEFT_OUT_TYPES = Object.freeze({
  персонаж: 'персонажи живут в карточках персонажей', персона: 'персоны живут в карточках персонажей',
  маршрут: 'маршруты станут дорогами позже (шаг «Атлас и путь»)', маршрутная_сеть_handoff: 'маршруты станут дорогами позже (шаг «Атлас и путь»)',
  раздел: 'служебная страница', заготовка: 'заготовка', реестр_имён: 'служебная страница', фандом: 'страница мира',
});
const LEFT_OUT_FOLDERS = Object.freeze({ 'Шаблоны': 'шаблоны', 'Templates': 'шаблоны', '99_Templates': 'шаблоны', 'ИИ': 'инструкции для ИИ', 'Архив': 'архив', '.trash': 'корзина', 'Медиа': 'картинки', 'Разделы': 'служебная папка', 'Заготовки': 'заготовки', 'Персонажи': 'персонажи живут в карточках персонажей' });

export { ruleForTitle };

/** Author's service sections: not part of the card. («Кратко» goes to the essence.) */
const SKIP_HEADINGS = /^(кратко|навигация|изображение|связанные сущности|непроработанное|не определено|теги|журнал изменений|неблокирующее будущее углубление)$/i;

/** Plain front matter keys that are already used, or are only for Obsidian: not copied as card fields. */
const SERVICE_KEYS = new Set(['тип', 'мир', 'статус', 'заполнение', 'лорбук_текст', 'обложка', 'кратко', 'связанные_сущности', 'регион', 'страна', 'континент', 'title', 'название', 'aliases', 'alias', 'алиасы', 'теги', 'tags', 'cssclasses', 'разновидность_от', 'члены', 'связи', 'общеизвестное', 'внутри', 'склонения', 'кратко_когда', 'кратко_слова', 'кратко_знают', 'язык', 'хозяева', 'важность']);
const PARENT_KEYS = ['регион', 'страна', 'континент', 'находится в', 'родитель'];
/** Fields that are never ties to other cards (even with a link inside). */
const NOT_TIES = new Set([...SERVICE_KEYS, 'тип', 'мир', ...PARENT_KEYS]);
const WIKI = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;

/** Ties of a note: every [[link]] in its fields except the place it sits in. «связанные_сущности» is a tie with no word, another field gives its name as the word. */
export function relatedOf(data) {
  const out = [];
  const seen = new Set();
  for (const [key, value] of Object.entries(data ?? {})) {
    if (NOT_TIES.has(key) && key !== 'связанные_сущности' && key !== 'связи') continue;
    const own = key === 'связи';
    const rel = key === 'связанные_сущности' || own ? '' : key.replace(/_/g, ' ');
    for (const item of [].concat(value ?? [])) {
      const text = String(item);
      for (const match of text.matchAll(WIKI)) {
        const name = match[1].trim();
        // «связи»: the word of the tie follows the link («[[Рейв]] — торговый соперник»)
        const after = own ? text.slice(match.index + match[0].length).replace(/^\s*[—–:-]+\s*/, '').split(WIKI)[0].trim().slice(0, 80) : '';
        const word = own ? after : rel;
        const mark = `${name.toLocaleLowerCase('ru')}|${word}`;
        if (name && !seen.has(mark)) { seen.add(mark); out.push({ name, rel: word }); }
      }
    }
  }
  return out;
}

const plain = value => markdownToText(Array.isArray(value) ? value.join(', ') : String(value ?? '')).replace(/\s+/g, ' ').trim();
const firstOf = value => plain(Array.isArray(value) ? value[0] : value);
export const keyOf = (type, name) => `${type}|${name.toLocaleLowerCase('ru').replace(/ё/g, 'е')}`;

/** «## Заголовок» parts of a note body: [{ title, text, rule, keys, knows, badRule }]. Text before the first «##» (the navigation block) is not a section. */
export function splitSections(body) {
  const parts = [];
  let current = null;
  for (const line of String(body ?? '').replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n').split('\n')) {
    const heading = /^##[ \t]+(.+?)[ \t]*$/.exec(line);
    if (heading) { current = { title: heading[1].trim(), lines: [] }; parts.push(current); continue; }
    if (current) current.lines.push(line);
  }
  return parts.map(part => {
    const { rest, rule, keys, knows, badRule } = takeSettings(part.lines);
    return { title: part.title, text: markdownToText(rest.join('\n')), rule, keys, knows, badRule };
  });
}

/**
 * The settings of a section as the note says them: `said` marks what is written (only that is compared with a card later).
 * An empty «когда» follows the words (by key words), then the knowers (a secret), otherwise the title.
 */
function ruleSpec(rule, keys, knows, byDefault) {
  const when = rule || (keys.length ? 'keys' : knows.length ? 'secret' : byDefault);
  return { when, keys, knows, said: { when: Boolean(rule || keys.length || knows.length), keys: Boolean(keys.length), knows: Boolean(knows.length) } };
}

/** One note → a spec for addEntries (+ the names of the place it sits in), or { skip: reason }. */
export function parseNote(path, text) {
  const parts = String(path ?? '').split(/[\\/]/).filter(Boolean);
  const file = parts.pop() ?? '';
  if (!/\.(md|markdown)$/i.test(file)) return { skip: 'не заметка' };
  const leftOut = parts.find(part => Object.hasOwn(LEFT_OUT_FOLDERS, part));
  if (leftOut) return { skip: LEFT_OUT_FOLDERS[leftOut] };
  const { data, body } = readFrontMatter(text);
  const raw = String(data['тип'] ?? '').trim().toLowerCase();
  if (!raw) return { skip: 'нет поля «тип»' };
  const type = NOTE_TYPES[raw];
  if (!type) return { skip: LEFT_OUT_TYPES[raw] ?? `неизвестный тип «${raw}»` };
  const name = plain(data.title) || plain(data['название']) || plain(file.replace(/\.(md|markdown)$/i, ''));
  if (!name) return { skip: 'нет названия' };
  const sections = splitSections(body);
  const essence = plain(data['кратко']) || sections.find(section => /^кратко$/i.test(section.title))?.text || '';
  // the old «Для лорбука» is the well-known part of the card now
  const rest = sections.filter(section => !SKIP_HEADINGS.test(section.title) && section.text)
    .map(section => {
      const title = /^для лорбука$/i.test(section.title) ? 'Общеизвестное' : section.title;
      return { kind: 'text', title, text: section.text, ...ruleSpec(section.rule, section.keys, section.knows, ruleForTitle(title)) };
    });
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (SERVICE_KEYS.has(key) || value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
    fields[key] = Array.isArray(value) ? value.map(plain).filter(Boolean) : plain(value);
  }
  const parentName = PARENT_KEYS.map(key => firstOf(data[key])).find(Boolean) ?? '';
  // names written for the old lorebook keys: «%% основные: слово, слово %%»
  const keyNames = [...String(body ?? '').matchAll(/%%\s*(?:основные|алиасы)\s*:([^%]*)%%/gi)].flatMap(match => match[1].split(/[,;]/)).map(plain)
    .filter(word => word && word.length <= 60 && !/название|латиницей|прозвища|слова, которые|через запятую/i.test(word));
  const aliases = [...new Set([...[].concat(data.aliases ?? data.alias ?? data['алиасы'] ?? []).map(plain).filter(Boolean), ...keyNames].filter(alias => alias.toLocaleLowerCase('ru') !== name.toLocaleLowerCase('ru')))];
  const kinName = firstOf(data['разновидность_от']);
  const members = [].concat(data['члены'] ?? [], data['хозяева'] ?? []).map(item => {
    const [who, role = '', branch = ''] = String(item).split(/\s+[—–]\s+/);
    return { name: plain(who), role: /^[-–—]$/.test(plain(role)) ? '' : plain(role).slice(0, 80), branch: plain(branch).slice(0, 80) };
  }).filter(member => member.name);
  const own = ruleSpec(readRule(firstOf(data['кратко_когда'])), readKeys(data['кратко_слова'] ?? []), readNames(data['кратко_знают'] ?? []), 'mention');
  const tags = [].concat(data['теги'] ?? data.tags ?? []).map(tag => plain(tag).replace(/^#/, '')).filter(Boolean);
  const words = readWords(data['склонения']);
  const lang = /^(en|английский)$/i.test(firstOf(data['язык'])) ? 'en' : '';
  const warnings = sections.filter(section => section.badRule).map(section => `раздел «${section.title}»: не понял «когда: ${section.badRule}», строка останется в тексте`);
  const badOwn = firstOf(data['кратко_когда']);
  if (badOwn && !readRule(badOwn)) warnings.push(`не понял «кратко_когда: ${badOwn}»`);
  const weight = firstOf(data['важность']).toLowerCase();
  const importance = weight === 'опорная' ? 'anchor' : weight === 'фон' ? 'background' : weight === 'обычная' ? 'normal' : '';
  if (weight && !importance) warnings.push(`не понял «важность: ${weight}»: нужно опорная, обычная или фон`);
  const spec = { type, name, aliases, essence, sections: [{ kind: 'essence', ...own }, ...rest], fields, ...(tags.length ? { tags } : {}), ...(words.length ? { words } : {}), ...(lang ? { lang } : {}), ...(importance ? { importance } : {}) };
  return { spec, parentName, insideName: firstOf(data['внутри']), kinName, members, related: relatedOf(data), warnings };
}

/**
 * files: [{ path, text }] → { data, added, links, skipped: [{ path, reason }], duplicates }. `links`: ties from the fields with [[links]] (also for cards that were already there, so a second run adds what is missing).
 * New cards go into the world `worldId`; their places are linked by name (a parent that is not in the notes or in the world is simply left unset).
 */
export function importNotes(data, files, { worldId }) {
  const skipped = [];
  const norm = name => String(name).toLocaleLowerCase('ru').replace(/ё/g, 'е');
  const isPlace = type => ENTRY_GROUPS.place.includes(type);
  const known = new Map(data.entries.filter(entry => entry.worldId === worldId).map(entry => [keyOf(entry.type, entry.name), entry]));
  // «родитель» of a place leads to a place; «внутри» (any card inside any card) leads to a card of any type.
  const placeIds = new Map();
  const anyIds = new Map();
  for (const entry of known.values()) {
    if (isPlace(entry.type)) placeIds.set(norm(entry.name), entry.id);
    if (!anyIds.has(norm(entry.name))) anyIds.set(norm(entry.name), entry.id);
  }
  const fresh = [];
  const parsedAll = [];
  let duplicates = 0;
  for (const file of files ?? []) {
    const parsed = parseNote(file.path, file.text);
    if (parsed.skip) { skipped.push({ path: file.path, reason: parsed.skip }); continue; }
    const key = keyOf(parsed.spec.type, parsed.spec.name);
    parsedAll.push({ key, ...parsed });
    if (known.has(key) || fresh.some(item => item.key === key)) { duplicates += 1; continue; }
    fresh.push({ key, id: uniqueId('entry'), ...parsed });
  }
  for (const item of fresh) {
    if (isPlace(item.spec.type) && !placeIds.has(norm(item.spec.name))) placeIds.set(norm(item.spec.name), item.id);
    if (!anyIds.has(norm(item.spec.name))) anyIds.set(norm(item.spec.name), item.id);
  }
  // Parents first (addEntries needs them earlier in the list); a loop of places (A in B, B in A) is cut where it closes.
  const byId = new Map(fresh.map(item => [item.id, item]));
  const ordered = [];
  const state = new Map(); // 1 = being placed, 2 = placed
  const visit = item => {
    if (state.has(item.id)) return;
    state.set(item.id, 1);
    const parentId = (item.insideName ? anyIds.get(norm(item.insideName)) : '') || (item.parentName && isPlace(item.spec.type) ? placeIds.get(norm(item.parentName)) : '') || '';
    const parent = byId.get(parentId);
    if (parentId === item.id || (parent && state.get(parent.id) === 1)) item.parentId = '';
    else { if (parent) visit(parent); item.parentId = parentId; }
    state.set(item.id, 2);
    ordered.push(item);
  };
  for (const item of fresh) visit(item);
  const result = addEntries(data, ordered.map(item => ({ ...item.spec, id: item.id, worldId, ...(item.parentId ? { parentId: item.parentId } : {}) })));
  // ties: by the name of the card they point at (any type); two cards of one name: the first
  const byName = new Map();
  const byKey = new Map();
  for (const entry of result.data.entries) {
    if (entry.worldId !== worldId) continue;
    if (!byName.has(norm(entry.name))) byName.set(norm(entry.name), entry.id);
    byKey.set(keyOf(entry.type, entry.name), entry.id);
  }
  const specs = [];
  for (const parsed of parsedAll) {
    const fromId = byKey.get(parsed.key);
    for (const tie of parsed.related ?? []) { const toId = byName.get(norm(tie.name)); if (fromId && toId) specs.push({ fromId, toId, rel: tie.rel }); }
  }
  const linked = addLinks(result.data, specs);
  let out = linked.data;
  // variants of a species and members of a clan: only for the cards that came now (a second run changes nothing)
  for (const item of ordered) {
    const id = item.id;
    if (item.kinName && byName.has(norm(item.kinName)) && byName.get(norm(item.kinName)) !== id) {
      try { out = updateEntry(out, id, { kinOf: byName.get(norm(item.kinName)) }).data ?? out; } catch { /* the base is in another world or would make a loop: left unset */ }
    }
    if (MEMBER_TYPES.includes(item.spec.type)) for (const member of item.members ?? []) out = addMember(out, id, member);
  }
  return { data: out, added: result.entries.length, links: linked.added, skipped, duplicates };
}
