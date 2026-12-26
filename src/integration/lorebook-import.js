import { uniqueId } from '../core/ids.js';
import { ENTRY_TYPES, addEntries, updateWorld } from '../core/worlds.js';
import { keyOf } from './worlds-import.js';

/**
 * A lorebook of classic SillyTavern → cards of the encyclopedia. Pure: reading the file is the caller's job.
 *
 * Three file shapes are read: a World Info file (`entries` is an object «0», «1»…), the lorebook inside a character card
 * (`data.character_book.entries`, a list) and a bare list of entries.
 *
 * Each entry becomes a card whose «Базовая информация» is the entry text. Where it goes and when it reaches the model is
 * decided by `planLorebook`, the person can change every choice before anything is added:
 *   - «constant» (always on) → rule «Всегда»;
 *   - keys that are the entry's own names → rule «Когда упомянут»; the keys stay on the card as its other names;
 *   - keys that are only trigger words («tea», «ceremony» for the entry «Tea rites»), regular expressions, entries with a second
 *     key list («AND») and general rules of the world → they stay on the keys: rule «По ключевым словам» with the original keys;
 *   - the original keys are kept in the section in every case, so the person can switch to them later.
 * The tab «История» takes the entries about events (wars, eras, chronology). People are not cards of the encyclopedia: they are
 * listed and left out by default (a character has a card of their own).
 */

const PERSON = 'person';
const TEXT_LIMIT = 12000;

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

function keyList(raw) {
  const list = Array.isArray(raw) ? raw : String(raw ?? '').split(',');
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = String(item ?? '').trim();
    const id = norm(key);
    if (!key || seen.has(id)) continue;
    seen.add(id);
    out.push(key);
  }
  return out;
}

/** The file text → { name, entries: [{ uid, title, keys, secondary, content, constant, disabled, order }], skipped }. */
export function readLorebook(text) {
  let json;
  try { json = JSON.parse(String(text ?? '').replace(/^\uFEFF/, '')); } catch { throw new Error('Это не лорбук: файл не читается как JSON.'); }
  const book = json?.data?.character_book ?? json?.character_book ?? json;
  const raw = Array.isArray(book) ? book : book?.entries;
  if (!raw || typeof raw !== 'object') throw new Error('В файле нет записей лорбука (поля entries).');
  const list = Array.isArray(raw) ? raw : Object.values(raw);
  const entries = [];
  let skipped = 0;
  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') { skipped += 1; return; }
    const content = String(item.content ?? '').replace(/\r\n?/g, '\n').trim();
    const keys = keyList(item.key ?? item.keys);
    const title = String(item.comment ?? item.name ?? '').trim() || keys[0] || content.split('\n')[0].slice(0, 60).trim();
    if (!content || !title) { skipped += 1; return; }
    entries.push({
      uid: String(item.uid ?? item.id ?? index),
      title: title.slice(0, 120),
      keys,
      secondary: keyList(item.keysecondary ?? item.secondary_keys),
      content,
      constant: Boolean(item.constant),
      disabled: item.disable === true || item.enabled === false,
      order: Number(item.order ?? item.insertion_order ?? 0) || 0,
    });
  });
  if (!entries.length) throw new Error('В лорбуке нет ни одной записи с текстом.');
  return { name: String(book?.name ?? json?.name ?? '').trim(), entries, skipped };
}

/* ---------------------------------------------------------------- what an entry is about */

/** Stems of Russian words (a beginning of a word) and whole English words in one pattern. */
function pattern(ru, en) {
  const parts = [];
  if (ru) parts.push(`(?<!\\p{L})(?:${ru})`);
  if (en) parts.push(`(?<!\\p{L})(?:${en})(?!\\p{L})`);
  return new RegExp(parts.join('|'), 'iu');
}

/** In order: the first that fits wins. Places come after things and beings, because «Замок Дракона» is a place, but «Меч дракона» is a thing. */
const TYPE_CUES = Object.freeze([
  ['event', pattern('истори|хроник|событи|войн|битв|восстани|катастроф|эпох|революци|переворот|инцидент|осада|турнир', 'history|timeline|chronicle|war|wars|battle|rebellion|catastrophe|era|incident|siege|tournament|event')],
  ['religion', pattern('религи|культ|вероисповед|божеств|пантеон|вера(?!\\p{L})', 'religion|deity|cult|faith|pantheon|god|gods|goddess')],
  ['magic', pattern('магия|магии|магич|заклинан|ритуал|колдовств|рун[аы]|алхими|чары', 'magic|magical|spell|spells|ritual|sorcery|mana|rune|runes|alchemy|enchantment')],
  ['technology', pattern('технологи|устройств|механизм|оборудовани|кибер|нейро|робот|гаджет|транспорт', 'technology|device|machine|gadget|robot|cyber|vehicle')],
  ['disease', pattern('болезн|чума|вирус|инфекци|проклят|яд(?!\\p{L})', 'disease|plague|virus|infection|curse|poison')],
  ['race', pattern('раса|расы|эльф|гном|орк|вампир|оборотн|демон|ангел|гоблин', 'race|species|elf|elves|dwarf|dwarves|orc|orcs|vampire|vampires|werewolf|demon|demons|angel|goblin')],
  ['folk', pattern('народ(?!\\p{L})|народы|племя|племен|этнос|нация|кочевник', 'tribe|tribes|nomads|ethnic')],
  ['currency', pattern('валют|деньги|монет|денежн', 'currency|coin|coins|money')],
  ['item', pattern('меч|клинок|оружи|артефакт|предмет|амулет|кольцо|посох|доспех|оберег|реликви|кинжал|пистолет', 'sword|blade|weapon|weapons|artifact|item|amulet|ring|staff|armor|armour|relic|dagger|gun')],
  ['creature', pattern('монстр|существо|существа|зверь|дракон|призрак|чудовищ|тварь', 'monster|monsters|creature|creatures|beast|dragon|ghost|spirit')],
  ['fauna', pattern('животн|птиц|фауна', 'animal|animals|bird|birds|fish|fauna')],
  ['flora', pattern('растени|дерево|деревья|трава|флора|гриб|цветок|цветы', 'plant|plants|tree|trees|flower|flowers|herb|herbs|flora|mushroom')],
  ['resource', pattern('ресурс|руда|минерал|топливо', 'resource|resources|ore|mineral|minerals|fuel')],
  ['clothing', pattern('одежд|костюм|наряд|платье', 'clothing|outfit|costume|uniform|dress')],
  ['continent', pattern('континент|материк', 'continent')],
  ['country', pattern('страна|страны|королевств|империя|империи|республик|княжеств|государств|царств', 'country|kingdom|empire|republic|nation|realm')],
  ['region', pattern('регион|провинци|област|территори|графств|округ', 'region|province|territory|county')],
  ['city', pattern('город(?!\\p{L}*ск)|столиц|мегаполис', 'city|town|capital|metropolis')],
  ['village', pattern('деревн|посёлок|поселок|селение|хутор', 'village|hamlet|settlement')],
  ['district', pattern('район|квартал|окраин|трущоб', 'district|quarter|slums|neighborhood')],
  ['room', pattern('комнат|спальн|кухн|ванная|гостиная|кабинет|подвал|чердак', 'room|bedroom|kitchen|bathroom|cellar|attic')],
  ['infrastructure', pattern('здани|отель|гостиниц|клуб|ресторан|кафе|таверн|трактир|школ|академи|университет|больниц|тюрьм|банк|магазин|рынок|храм|церковь|замок|крепост|башн|штаб|особняк|пентхаус|лаборатор|офис|завод', 'hotel|bar|club|restaurant|cafe|tavern|inn|school|academy|university|hospital|prison|bank|shop|market|temple|church|castle|fortress|tower|headquarters|mansion|penthouse|laboratory|office|factory|base')],
  ['object', pattern('лес(?!\\p{L})|леса|гора|горы|хребет|река|озеро|море|океан|остров|пустыня|болото|долина|пещера|вулкан', 'forest|mountain|mountains|river|lake|sea|ocean|island|desert|swamp|valley|cave|volcano')],
  ['clan', pattern('династи|семья|семьи|клан', 'dynasty|family|clan|bloodline')],
  ['organization', pattern('организаци|гильди|орден|банда|группировк|фракци|корпораци|агентств|ведомств|армия|синдикат|мафи|секта|партия|совет(?!\\p{L})|корпус|отряд', 'guild|order|faction|gang|syndicate|mafia|company|corporation|agency|army|organization|organisation|party|council|squad|legion')],
  ['law', pattern('закон|кодекс|устав|правил|постановлен|договор', 'law|laws|code|statute|treaty|regulations|rules')],
]);

const PERSON_CUES = [
  /(?:^|\n)\s*(?:name|age|gender|personality|appearance|occupation|имя|возраст|пол|характер|внешность|род занятий)\s*[:：]/iu,
  /\[\s*(?:character|персонаж)\s*\(/iu,
];

/** What an entry is: its title first, then the beginning of its text (a whole text mentions too many other things). */
export function guessType(title, content) {
  const head = String(content ?? '').trim();
  if (PERSON_CUES.some(cue => cue.test(head.slice(0, 600)))) return { type: PERSON, from: 'по анкете в тексте' };
  for (const [type, cue] of TYPE_CUES) if (cue.test(title)) return { type, from: 'по названию' };
  const first = head.split(/(?<=[.!?])\s/u)[0].slice(0, 200);
  for (const [type, cue] of TYPE_CUES) if (cue.test(first)) return { type, from: 'по началу текста' };
  return { type: 'system', from: 'тип не распознан, записано как «Системы мира»' };
}

const isRegexKey = key => /^\/.+\/[a-z]*$/s.test(String(key).trim());

/** Keys that are the entry's own names (a key inside the title or the title inside the key). */
export function ownNames(title, keys) {
  const name = norm(title);
  return keys.filter(key => {
    if (isRegexKey(key)) return false;
    const word = norm(key);
    return word.length >= 3 && name && (word === name || name.includes(word) || word.includes(name));
  });
}

/** When the entry goes to the model: the rule and why. */
export function guessRule(entry, type) {
  if (entry.constant) return { rule: 'always', why: 'в лорбуке стоит «всегда включена»' };
  if (!entry.keys.length) return { rule: 'mention', why: 'ключей нет: уходит, когда назовут по названию' };
  if (entry.keys.some(isRegexKey)) return { rule: 'keys', why: 'ключи — регулярные выражения: остались на ключах' };
  if (entry.secondary.length) return { rule: 'keys', why: 'есть вторые ключи («и»): остались на ключах, вторые учтены как обычные' };
  if (type === 'system') return { rule: 'keys', why: 'общая запись о мире: оставлена на ключах' };
  if (!ownNames(entry.title, entry.keys).length) return { rule: 'keys', why: 'ключи не похожи на название: это слова-триггеры, оставлены на ключах' };
  return { rule: 'mention', why: 'ключи — имена записи: уходит, когда назовут' };
}

/** The plan: one row for each entry, everything in it can be changed by the person before the import. */
export function planLorebook(parsed) {
  return parsed.entries.map(entry => {
    const guessed = guessType(entry.title, entry.content);
    const rule = guessRule(entry, guessed.type);
    const warnings = [];
    if (entry.content.length > TEXT_LIMIT) warnings.push(`текст ${entry.content.length} знаков, влезет ${TEXT_LIMIT}: хвост обрежется`);
    if (entry.disabled) warnings.push('в лорбуке выключена');
    const person = guessed.type === PERSON;
    return {
      uid: entry.uid,
      title: entry.title,
      keys: entry.keys,
      secondary: entry.secondary,
      content: entry.content,
      constant: entry.constant,
      type: guessed.type,
      rule: person ? 'mention' : rule.rule,
      include: !person && !entry.disabled,
      why: `${guessed.from}${person ? '; персонажам нужна карточка персонажа, не запись энциклопедии' : ''} · ${rule.why}`,
      warnings,
    };
  });
}

/* ---------------------------------------------------------------- adding */

/** Everything ticked in the plan → cards of the world. A card with the same name and type that is already there is skipped (the import can be repeated). */
export function importLorebook(data, plan, { worldId, tag = 'лорбук', name: bookName = '', file = '' } = {}) {
  const known = new Map(data.entries.filter(entry => entry.worldId === worldId).map(entry => [keyOf(entry.type, entry.name), entry.id]));
  const placed = new Map(); // entry of the lorebook → the card it became (or the card that was already there)
  const specs = [];
  const skipped = [];
  let duplicates = 0;
  const taken = new Map();
  for (const item of plan ?? []) {
    if (!item.include) continue;
    if (!ENTRY_TYPES.includes(item.type)) { skipped.push(item.title); continue; }
    // two entries of one name stay two cards: «Магия», «Магия (2)»
    const base = item.title.trim().slice(0, 110);
    const count = (taken.get(keyOf(item.type, base)) ?? 0) + 1;
    taken.set(keyOf(item.type, base), count);
    const name = count > 1 ? `${base} (${count})` : base;
    if (known.has(keyOf(item.type, name))) { duplicates += 1; placed.set(item.uid, known.get(keyOf(item.type, name))); continue; }
    const names = item.keys.filter(key => !isRegexKey(key) && key.length <= 40 && norm(key) !== norm(name));
    // the keys of an entry on the rule «По ключевым словам» stay only keys: as names they would call the card in the wrong scenes
    const aliases = item.rule === 'keys' ? [] : names;
    // the original keys stay in the section whatever the rule is: the person may switch to them later
    const keys = [...item.keys, ...item.secondary];
    const id = uniqueId('entry');
    placed.set(item.uid, id);
    specs.push({
      id,
      type: item.type,
      name,
      aliases,
      essence: item.content,
      sections: [{ kind: 'essence', when: item.rule, keys }],
      tags: [tag],
      worldId,
    });
  }
  const result = specs.length ? addEntries(data, specs) : { data, entries: [] };
  const world = result.data.worlds.find(item => item.id === worldId);
  const notebook = world ? mergeNotebook(world.notebook, plan, placed, { name: bookName, file }) : null;
  const out = notebook ? updateWorld(result.data, worldId, { notebook }).data : result.data;
  return { data: out, added: result.entries.length, duplicates, skipped };
}

/**
 * Every entry of the lorebook goes to the notebook of the world, ticked or not, so the person can read and copy what did not come over.
 * A second load of the same lorebook updates the notes that are there (the same id) and keeps the card they became.
 */
export function mergeNotebook(current, plan, placed, { name = '', file = '' } = {}) {
  const notes = new Map((current?.notes ?? []).map(note => [note.id, note]));
  for (const item of plan ?? []) {
    const id = `${item.uid}:${norm(item.title)}`;
    const entryId = placed.get(item.uid) ?? notes.get(id)?.entryId;
    notes.set(id, { id, title: item.title, keys: item.keys, secondary: item.secondary, text: item.content, ...(entryId ? { entryId } : {}) });
  }
  return { name: name || current?.name || '', file: file || current?.file || '', notes: [...notes.values()] };
}
