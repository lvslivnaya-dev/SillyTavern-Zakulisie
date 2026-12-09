/**
 * «Паспорт мира»: what kind of world it is, how deep it is written, where its making has stopped. It is for the one who writes the world
 * (a person and an AI); the narrator of a chat never gets it. The AU of a fandom world (au-notes.js) is the other part of the same window.
 *
 * lacks («Чего здесь нет») and laws («Следствия») are read by the check of slips (world-analysis.js), never by the narrator.
 *
 * world.passport = { about, lacks, laws, depth: 'brief'|'medium'|'detailed', plan: { <part>: status }, queue: [{ name, kind, where, why }], recent: [text] }
 * A part of the plan is a subcategory (a type of card, or «characters») or a part with no cards of its own (NOTE_PARTS).
 * The stages are the blocks of the skeleton of a world (set/skills/mir/karkas.md), in the same order and under the same numbers.
 * How many cards a part has is never stored: it is counted from the encyclopedia, so it cannot go stale.
 *
 * Pure: no DOM, no SillyTavern.
 */
export const PASSPORT_LIMITS = Object.freeze({ about: 6000, memo: 10000, queue: 300, recent: 10, line: 300, name: 120 });

/** The order in which a new world is made: every stage stands on the ones before it. */
export const STAGES = Object.freeze([
  { id: 'base', title: 'Замысел', parts: ['base'] },
  { id: 'cosmos', title: 'Мироздание', parts: ['system'] },
  { id: 'powers', title: 'Магия и технологии', parts: ['magic', 'technology'] },
  { id: 'lands', title: 'Земли крупно', parts: ['continent', 'country', 'region', 'object'] },
  { id: 'nature', title: 'Живой мир', parts: ['ecosystem', 'flora', 'fauna', 'creature'] },
  { id: 'peoples', title: 'Расы и народы', parts: ['race', 'folk'] },
  { id: 'history', title: 'История', parts: ['event'] },
  { id: 'faith', title: 'Вера', parts: ['religion'] },
  { id: 'power', title: 'Власть, право и война', parts: ['law'] },
  { id: 'economy', title: 'Хозяйство и пути', parts: ['currency', 'resource', 'infrastructure'] },
  { id: 'body', title: 'Здоровье и тело', parts: ['health', 'disease'] },
  { id: 'life', title: 'Быт и мода', parts: ['daily', 'clothing', 'expression'] },
  { id: 'clans', title: 'Роды и гербы', parts: ['clan', 'house'] },
  { id: 'orgs', title: 'Организации', parts: ['organization'] },
  { id: 'things', title: 'Предметы и оружие', parts: ['item'] },
  { id: 'places', title: 'Места подробно', parts: ['city', 'village', 'district', 'room'] },
  { id: 'people', title: 'Люди и компаньоны', parts: ['characters', 'companion'] },
  { id: 'check', title: 'Сверка', parts: ['check'] },
]);

/** The parts that are not a kind of card: nothing to count in them. */
export const NOTE_PARTS = Object.freeze(['base', 'health', 'daily', 'check']);

export const PART_LABELS = Object.freeze({
  base: 'Основа', health: 'Лечение и тело', daily: 'Повседневность', religion: 'Религии', expression: 'Выражения', system: 'Правила мира', continent: 'Континенты', country: 'Страны', region: 'Регионы', object: 'Природные объекты',
  event: 'События', magic: 'Магия', technology: 'Технологии', disease: 'Болезни', race: 'Расы', folk: 'Народы', ecosystem: 'Экосистемы', flora: 'Флора', fauna: 'Фауна', creature: 'Магические существа',
  organization: 'Организации', law: 'Право', currency: 'Валюты', house: 'Дома и гербы', clothing: 'Одежда', resource: 'Ресурсы', item: 'Предметы и оружие',
  city: 'Города', village: 'Деревни', district: 'Районы', infrastructure: 'Инфраструктура', room: 'Помещения', clan: 'Роды и семьи', characters: 'Персонажи', companion: 'Компаньоны', check: 'Сверка',
});

export const STATUSES = Object.freeze({ todo: 'не начато', work: 'в работе', review: 'на проверке', done: 'готово', skip: 'пропустить' });

export const DEPTHS = Object.freeze({ brief: 'краткий', medium: 'средний', detailed: 'подробный' });
export const IMPORTANCE = Object.freeze({ anchor: 'опорная', normal: 'обычная', background: 'фон' });

/**
 * The norm of a card by the depth of the world and the importance of the card: how many signs of text at least, and what share of the
 * sections of its template must be filled («Открытые вопросы» is never asked for).
 */
const CHARS = Object.freeze({ brief: { anchor: 900, normal: 450, background: 150 }, medium: { anchor: 2000, normal: 1000, background: 250 }, detailed: { anchor: 3500, normal: 1800, background: 400 } });
export function normOf(depth, importance) {
  const level = CHARS[depth] ?? CHARS.medium;
  const weight = Object.hasOwn(level, importance) ? importance : 'normal';
  return { chars: level[weight], share: weight === 'anchor' ? 1 : weight === 'normal' ? 0.6 : 0 };
}

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const prose = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
export const passportKey = value => line(value, 200).toLocaleLowerCase('ru').replace(/ё/g, 'е');

/** Loose input → a clean passport; only what is written is kept, an empty one is {}. */
export function normalizePassport(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const about = prose(raw.about, PASSPORT_LIMITS.about);
  if (about) out.about = about;
  for (const id of ['lacks', 'laws']) { const text = prose(raw[id], PASSPORT_LIMITS.memo); if (text) out[id] = text; }
  if (Object.hasOwn(DEPTHS, raw.depth)) out.depth = raw.depth;
  const plan = {};
  for (const [part, status] of Object.entries(raw.plan && typeof raw.plan === 'object' ? raw.plan : {})) {
    if (Object.hasOwn(PART_LABELS, part) && Object.hasOwn(STATUSES, status) && status !== 'todo') plan[part] = status;
  }
  if (Object.keys(plan).length) out.plan = plan;
  const seen = new Set();
  const queue = [];
  for (const item of Array.isArray(raw.queue) ? raw.queue : []) {
    const name = line(item?.name, PASSPORT_LIMITS.name);
    if (!name || seen.has(passportKey(name)) || queue.length >= PASSPORT_LIMITS.queue) continue;
    seen.add(passportKey(name));
    queue.push({ name, kind: line(item.kind, 60), where: line(item.where, PASSPORT_LIMITS.line), why: line(item.why, PASSPORT_LIMITS.line) });
  }
  if (queue.length) out.queue = queue;
  const recent = (Array.isArray(raw.recent) ? raw.recent : []).map(item => line(item, PASSPORT_LIMITS.line)).filter(Boolean).slice(0, PASSPORT_LIMITS.recent);
  if (recent.length) out.recent = recent;
  return out;
}

export const statusOf = (passport, part) => passport?.plan?.[part] ?? 'todo';

/** The status of a whole stage from its parts: all done (or skipped) → done; any started → the «earliest» unfinished one. */
export function stageStatus(passport, stage) {
  const all = stage.parts.map(part => statusOf(passport, part));
  if (all.every(status => status === 'skip')) return 'skip';
  if (all.every(status => status === 'done' || status === 'skip')) return 'done';
  if (all.includes('review')) return 'review';
  return all.every(status => status === 'todo' || status === 'skip') ? 'todo' : 'work';
}

/** The first part that is neither done nor skipped, in the order of the plan, or null when the world is finished. */
export function nextStep(passport) {
  for (const [index, stage] of STAGES.entries()) {
    for (const part of stage.parts) {
      const status = statusOf(passport, part);
      if (status !== 'done' && status !== 'skip') return { stage, number: index, part, status };
    }
  }
  return null;
}

/** The queue without what has been made meanwhile: `names` of the cards and characters of the world. */
export function openQueue(passport, names) {
  const made = new Set([...names].map(passportKey));
  return (passport?.queue ?? []).filter(item => !made.has(passportKey(item.name)));
}
