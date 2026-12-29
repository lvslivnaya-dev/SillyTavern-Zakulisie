/**
 * «Суфлёр»: the rules by which the sections of a character go out to the narrator, and the words they are found by.
 *
 * The rules (always / on entrance / pair / fight / intimacy / by keys / never, for someone on stage and for someone who is not) are the same
 * for every section of a card (card-prompt.js).
 *
 * Pure: no DOM, no SillyTavern.
 */

export const SCENE_MODE_LABELS = Object.freeze({ calm: 'Быт и разговор', fight: 'Бой', intim: 'Близость' });

/** Sections of a character sheet, by the words of the entry title after the dash. */
export const GATE_SECTIONS = Object.freeze({
  basic: { label: 'Базовая информация', match: /^(basic|базов|основн|общ)/i },
  character: { label: 'Характер и психология', match: /^(character|psycholog|personality|характер|психолог|личност)/i },
  voice: { label: 'Голос', match: /^(voice|speech|голос|речь)/i },
  visual: { label: 'Внешность', match: /^(visual|appearance|looks|внешн)/i },
  relationships: { label: 'Отношения', match: /^(relationship|relations|отношен|связи)/i },
  skills: { label: 'Навыки: боевые', match: /^(skill|abilit|combat|power|навык|способност|умени|боев)/i },
  daily: { label: 'Навыки: бытовые', match: /^(daily|everyday|household|бытов)/i },
  nsfw: { label: 'Интим (NSFW)', match: /(nsfw|intima|sexual|18\+|интим|близост)/i },
  other: { label: 'Остальные разделы (биография, публичная информация…)', match: null },
});

/** «📖 Сверь с карточками»: for one reply every section of those on stage goes; only the intimate one keeps its own rule (close scenes). */
export function fullGate(raw) {
  const gate = normalizeGate(raw);
  for (const [id, rule] of Object.entries(gate.sections)) if (id !== 'nsfw') gate.sections[id] = { ...rule, when: 'always' };
  return gate;
}

/** When a section of someone ON STAGE is sent. */
export const GATE_WHEN = Object.freeze({
  always: 'всегда, пока на сцене',
  entrance: 'при выходе на сцену и раз в N ходов',
  pair: 'если второй тоже в сцене или назван',
  fight: 'только в бою',
  intim: 'только в близости',
  keys: 'по ключам, как раньше',
  never: 'никогда',
});

/** What happens to a section of someone who is NOT on stage. */
export const GATE_ABSENT = Object.freeze({ keys: 'по ключам, как раньше', never: 'не отправлять' });

/**
 * What happens to the sheet of someone who is NOT on stage but acts nearby: named in the user's
 * fresh post, or in several sentences of the last reply (a voice behind the door, a call).
 * One passing mention in the reply is not enough: that is how half the cast got in before.
 */
export const GATE_NAMED = Object.freeze({
  core: 'основное: разделы с правилом «всегда, пока на сцене»',
  stage: 'всё, как будто он на сцене',
  absent: 'ничего особенного: как для тех, кого нет',
});

export const DEFAULT_GATE = Object.freeze({
  visualEvery: 6,
  named: 'core',
  sections: Object.freeze({
    basic: { when: 'always', absent: 'keys' },
    character: { when: 'always', absent: 'never' },
    voice: { when: 'always', absent: 'never' },
    visual: { when: 'always', absent: 'never' },
    relationships: { when: 'pair', absent: 'never' },
    skills: { when: 'fight', absent: 'never' },
    daily: { when: 'always', absent: 'never' },
    nsfw: { when: 'intim', absent: 'never' },
    other: { when: 'keys', absent: 'keys' },
  }),
});

export function normalizeGate(raw) {
  const sections = {};
  for (const [id, fallback] of Object.entries(DEFAULT_GATE.sections)) {
    const own = raw?.sections?.[id] ?? {};
    sections[id] = {
      when: Object.hasOwn(GATE_WHEN, own.when) ? own.when : fallback.when,
      absent: Object.hasOwn(GATE_ABSENT, own.absent) ? own.absent : fallback.absent,
    };
  }
  const every = Math.round(Number(raw?.visualEvery));
  return {
    visualEvery: Number.isFinite(every) ? Math.max(1, Math.min(50, every)) : DEFAULT_GATE.visualEvery,
    named: Object.hasOwn(GATE_NAMED, raw?.named) ? raw.named : DEFAULT_GATE.named,
    sections,
  };
}

/** «[ Manjiro Sano ] - Public Info» → { name: 'Manjiro Sano', tail: 'Public Info', section: 'other' }; null for any other title (the English part of a questionnaire note is written so). */
export function splitGateTitle(comment) {
  const found = /^\s*\[\s*([^\]]+?)\s*\]\s*[-–—:]\s*(.+?)\s*$/.exec(String(comment ?? ''));
  if (!found) return null;
  const tail = found[2];
  const section = Object.entries(GATE_SECTIONS).find(([, item]) => item.match?.test(tail))?.[0] ?? 'other';
  return { name: found[1], tail, section };
}

const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU');

/** A lorebook key as SillyTavern writes it: «/regex/flags» or plain words. */
function keyTest(key) {
  const text = String(key ?? '').trim();
  if (!text) return null;
  const regex = /^\/(.+)\/([a-z]*)$/s.exec(text);
  if (regex) {
    try { const pattern = new RegExp(regex[1], regex[2]); return source => pattern.test(source); } catch { return null; }
  }
  const word = lower(text);
  return source => lower(source).includes(word);
}

/** Whether any primary key of the entry is found in the text. */
export function entryKeysHit(entry, text) {
  const source = String(text ?? '');
  if (!source) return false;
  return (Array.isArray(entry?.key) ? entry.key : []).some(key => { const test = keyTest(key); return test ? test(source) : false; });
}

/** In how many sentences of the text each character is named: Map id → count. */
export function namedSentences(text, people, present = new Set()) {
  const counts = new Map();
  for (const sentence of String(text ?? '').split(/(?<=[.!?…])\s+|\n+/)) {
    for (const id of namedInText(sentence, people, present)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/**
 * Who the text names. Whole capitalised words only, so «Ран» is not found in «охраны» or «рано»;
 * a Russian case ending is allowed («Рана», «Риндо», «Какучо» → «с Раном»).
 */
export function namedInText(text, people, present = new Set()) {
  const source = String(text ?? '');
  const found = new Set();
  if (!source.trim()) return found;
  const whole = lower(source);
  const words = new Set((source.match(/\p{Lu}[\p{L}\p{M}]+/gu) ?? []).map(lower));
  const hit = name => {
    if (name.length < 3) return false;
    if (/\s/.test(name)) return whole.includes(name);
    if (words.has(name)) return true;
    const stem = name.length >= 4 ? name.slice(0, -1) : name;
    for (const word of words) if (word.startsWith(stem) && word.length >= name.length - 1 && word.length <= name.length + 2) return true;
    return false;
  };
  // A name two characters share (a surname, a nickname): it names whoever of them is on stage. With none on stage it names nobody, so the sheet of a namesake
  // who is not in the chat does not come along just because the other one was written about.
  const owners = new Map();
  const namesOf = entity => [...new Set([entity.name, ...(entity.aliases ?? [])].map(lower))];
  for (const entity of people) for (const name of namesOf(entity)) owners.set(name, (owners.get(name) ?? 0) + 1);
  const here = present instanceof Set ? present : new Set(present);
  for (const entity of people) {
    if (namesOf(entity).some(name => hit(name) && ((owners.get(name) ?? 0) < 2 || here.has(entity.id)))) found.add(entity.id);
  }
  return found;
}

/**
 * What happens to one section of one character, by its rule (the same for a lorebook entry and a library card).
 *   rule   — { when, absent } (GATE_WHEN / GATE_ABSENT);
 *   ctx    — onStage, isNamed (named in the posts, not on stage), mode, entranceDue, ago (turns since the last «entrance»),
 *            partner() → whether the second one of a pair is in play.
 * → { action: 'force' | 'drop' | 'keep', why, entrance } — `entrance`: this send counts as the character's entrance.
 */
export function decideSection(rule, { onStage, isNamed, mode, entranceDue, ago, partner }) {
  if (!onStage) {
    if (isNamed && rule.when === 'always') return { action: 'force', why: '', entrance: false };
    if (rule.absent === 'never') return { action: 'drop', why: isNamed ? 'только назван' : 'не на сцене', entrance: false };
    return { action: 'keep', why: '', entrance: false };
  }
  switch (rule.when) {
    case 'always': return { action: 'force', why: '', entrance: false };
    case 'never': return { action: 'drop', why: 'выключено правилом', entrance: false };
    case 'fight':
    case 'intim':
      return mode === rule.when
        ? { action: 'force', why: '', entrance: false }
        : { action: 'drop', why: rule.when === 'fight' ? 'не бой' : 'не близость', entrance: false };
    case 'entrance':
      return entranceDue
        ? { action: 'force', why: '', entrance: true }
        : { action: 'drop', why: `было ${ago} ход. назад`, entrance: false };
    case 'pair':
      return partner()
        ? { action: 'force', why: '', entrance: false }
        : { action: 'drop', why: 'второго нет в сцене', entrance: false };
    default: return { action: 'keep', why: '', entrance: false };
  }
}

/**
 * The words by which each person who is in play (on stage, named in the post, in several sentences of the reply)
 * can be found in a text: Map entityId → [words]. `extraNames(id)` adds more names, e.g. the title names of a sheet.
 */
export function buildAround(people, present, named, inReply, extraNames = () => []) {
  const around = new Map();
  for (const entity of people) {
    if (!present.has(entity.id) && !named.has(entity.id) && !inReply.has(entity.id)) continue;
    const words = new Set([entity.name, ...(entity.aliases ?? [])].map(lower).filter(word => word.length >= 3));
    for (const titleName of extraNames(entity.id)) {
      for (const word of lower(titleName).split(/\s+/)) if (word.length >= 3) words.add(word);
    }
    around.set(entity.id, [...words]);
  }
  return around;
}

// A card translated into English calls «Зарил» «Zaril», and the model spells one name differently («Lewi», «Lewy», «Lui»): both sides are brought to one rough form.
const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia' };

export function roughName(word) {
  return [...word].map(char => LATIN[char] ?? char).join('')
    .replace(/sch/g, 'sh').replace(/zh|gh/g, 'j').replace(/age$/, 'aj').replace(/ph/g, 'f').replace(/c(?!h)/g, 'k')
    .replace(/y/g, 'i').replace(/ew|ou|iu/g, 'u').replace(/ie/g, 'i').replace(/(.)\1+/g, '$1').replace(/(?<=..[^aeiou])e$/, '');
}

/** Whether the lower-cased text names anybody in `around` other than `selfId`: as written, or in Latin letters (whole words). */
export function partnerNamed(content, selfId, around) {
  const latin = new Set((content.match(/[a-z]{3,}/g) ?? []).map(roughName));
  return [...around].some(([otherId, words]) => otherId !== selfId && words.some(word => content.includes(word)
    || (/^[а-яё]{3,}$/.test(word) && latin.has(roughName(word)))));
}
