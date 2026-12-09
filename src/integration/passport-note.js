/**
 * The passport of a world as a note (how an AI reads it and sends changes into it) and back.
 *
 *     ---
 *     тип: паспорт
 *     вид: фандом
 *     глубина: средний
 *     ---
 *     ## О мире
 *     ## Чего здесь нет       ## Следствия          (read by the check of slips)
 *     ## Момент канона        ## Что иначе в мире        ## Что меняется у героев        ## Чего нет
 *     ## План                 - Земли крупно: в работе            - Города: на проверке
 *     ## Очередь              - Название | тип | где упомянуто | зачем нужно
 *     ## Убрать из очереди    - Название
 *     ## Недавно              - Что сделано
 *
 * Only what the note writes is changed. The plan, the queue and «Недавно» (the state of the work) are taken at once; «О мире», the two memos,
 * the depth and the AU wait for the word of the person when there is something to lose.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { DEPTHS, PART_LABELS, STAGES, STATUSES, normalizePassport, passportKey, statusOf } from '../core/world-passport.js';
import { AU_FIELDS, normalizeAu } from '../core/au-notes.js';
import { updateWorld } from '../core/worlds.js';
import { readFrontMatter } from './location-import.js';

export const PASSPORT_TYPE = 'паспорт';
export const isPassportNote = text => String(readFrontMatter(text).data['тип'] ?? '').trim().toLowerCase() === PASSPORT_TYPE;

const KINDS = Object.freeze({ original: 'оригинальный', fandom: 'фандом' });
/** The two memos of the passport: the id and the title of its section. */
export const MEMOS = Object.freeze([['lacks', 'Чего здесь нет'], ['laws', 'Следствия']]);
/** Stages of the former plan: a note written by them is still understood. */
const OLD_STAGES = Object.freeze({ 'силы': ['magic', 'technology'], 'народы': ['race', 'folk'], 'общество': ['organization', 'law', 'currency', 'house', 'clothing'], 'вещи': ['resource', 'item'], 'люди': ['clan', 'characters', 'companion'] });
const bullets = lines => lines.map(item => item.replace(/^\s*[-*+]\s+/, '').trim()).filter(Boolean);
const byWord = (table, word) => Object.entries(table).find(([id, text]) => passportKey(text) === passportKey(word) || id === passportKey(word))?.[0] ?? '';

/** The text of a note → { kind?, depth?, about?, au: {}, plan: {}, queue: [], drop: [], recent: [], problems: [] }. */
export function readPassportNote(text) {
  const { data, body } = readFrontMatter(text);
  const out = { au: {}, plan: {}, queue: [], drop: [], recent: [], problems: [] };
  const first = value => String([].concat(value ?? [])[0] ?? '').trim();
  const kind = first(data['вид']);
  if (kind) { const found = /^оригинал|^свой|original/i.test(kind) ? 'original' : /^фандом|fandom/i.test(kind) ? 'fandom' : ''; if (found) out.kind = found; else out.problems.push(`вид «${kind}»: нужен «оригинальный» или «фандом»`); }
  const depth = first(data['глубина']);
  if (depth) { const found = byWord(DEPTHS, depth); if (found) out.depth = found; else out.problems.push(`глубина «${depth}»: нужно ${Object.values(DEPTHS).join(', ')}`); }

  const parts = [];
  for (const row of String(body ?? '').replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n').split('\n')) {
    const heading = /^##[ \t]+(.+?)[ \t]*$/.exec(row);
    if (heading) parts.push({ title: passportKey(heading[1]), lines: [] });
    else parts.at(-1)?.lines.push(row);
  }
  for (const { title, lines } of parts) {
    const whole = lines.join('\n').trim();
    const au = AU_FIELDS.find(field => passportKey(field.label) === title);
    if (au) { if (whole) out.au[au.id] = whole; continue; }
    if (title === 'о мире') { if (whole) out.about = whole; continue; }
    const memo = MEMOS.find(([, label]) => passportKey(label) === title);
    if (memo) { if (whole) out[memo[0]] = whole; continue; }
    if (title === 'очередь') {
      for (const item of bullets(lines)) { const [name, kindWord = '', where = '', why = ''] = item.split('|').map(piece => piece.trim()); if (name) out.queue.push({ name, kind: kindWord, where, why }); }
      continue;
    }
    if (title === 'убрать из очереди') { out.drop.push(...bullets(lines)); continue; }
    if (title === 'недавно') { out.recent.push(...bullets(lines)); continue; }
    if (title === 'план') {
      for (const item of bullets(lines)) {
        const match = /^(.+?)\s*:\s*(.+?)(?:\s+[—–]\s.*)?$/.exec(item);
        const status = match ? byWord(STATUSES, match[2]) : '';
        const label = match ? passportKey(match[1].replace(/^\d+\.\s*/, '')) : '';
        // a subcategory first: «Основа» and «Сверка» are both a stage and a part
        const part = Object.keys(PART_LABELS).find(id => passportKey(PART_LABELS[id]) === label);
        const stage = STAGES.find(entry => passportKey(entry.title) === label) ?? (OLD_STAGES[label] ? { parts: OLD_STAGES[label] } : undefined);
        if (!status || (!part && !stage)) { out.problems.push(`план: не понял строку «${item}»`); continue; }
        for (const id of part ? [part] : stage.parts) out.plan[id] = status;
      }
      continue;
    }
    out.problems.push(`в паспорте нет раздела «${title}»`);
  }
  return out;
}

/** The world → the note of its passport (every part of the plan is written, so the one who reads sees all of it). */
export function passportText(world) {
  const passport = world.passport ?? {};
  const out = ['---', `тип: ${PASSPORT_TYPE}`, `вид: ${KINDS[world.kind] ?? KINDS.fandom}`, `глубина: ${DEPTHS[passport.depth] ?? ''}`, '---'];
  if (passport.about) out.push('', '## О мире', passport.about);
  for (const [id, label] of MEMOS) if (passport[id]) out.push('', `## ${label}`, passport[id]);
  for (const field of AU_FIELDS) if (world.au?.[field.id]) out.push('', `## ${field.label}`, world.au[field.id]);
  out.push('', '## План', ...STAGES.flatMap(stage => stage.parts.map(part => `- ${PART_LABELS[part]}: ${STATUSES[statusOf(passport, part)]}`)));
  if (passport.queue?.length) out.push('', '## Очередь', ...passport.queue.map(item => `- ${[item.name, item.kind, item.where, item.why].join(' | ')}`));
  if (passport.recent?.length) out.push('', '## Недавно', ...passport.recent.map(item => `- ${item}`));
  return `${out.join('\n')}\n`;
}

/**
 * Put a read note into a world: the state of the work at once; the rest at once only where there was nothing (or the world is new), otherwise
 * it comes back as changes for the person: { data, changes: [{ id, kind: 'passport', title, before, after, value }], applied }.
 */
export function takePassport(data, worldId, note, { isNew = false } = {}) {
  const world = data.worlds.find(item => item.id === worldId);
  const old = world.passport ?? {};
  const dropped = new Set(note.drop.map(passportKey));
  const queue = new Map((old.queue ?? []).map(item => [passportKey(item.name), item]));
  for (const item of note.queue) queue.set(passportKey(item.name), item);
  const next = {
    ...old,
    plan: { ...(old.plan ?? {}), ...note.plan },
    queue: [...queue.values()].filter(item => !dropped.has(passportKey(item.name))),
    // the newest lines first, no line twice
    recent: [...new Set([...note.recent, ...(old.recent ?? [])])],
  };
  const direct = {};
  const changes = [];
  const offer = (title, before, after, value) => changes.push({ id: `passport:${worldId}:${changes.length}`, kind: 'passport', title, before, after, value });
  if (note.kind && note.kind !== world.kind) { if (isNew) direct.kind = note.kind; else offer('Вид мира', KINDS[world.kind], KINDS[note.kind], { kind: note.kind }); }
  if (note.depth && note.depth !== old.depth) { if (isNew || !old.depth) next.depth = note.depth; else offer('Глубина', DEPTHS[old.depth], DEPTHS[note.depth], { depth: note.depth }); }
  if (note.about && normalizePassport({ about: note.about }).about !== old.about) { if (isNew || !old.about) next.about = note.about; else offer('О мире', old.about, note.about, { about: note.about }); }
  for (const [id, label] of MEMOS) {
    const value = note[id] ? normalizePassport({ [id]: note[id] })[id] : '';
    if (!value || value === old[id]) continue;
    if (isNew || !old[id]) next[id] = value; else offer(label, old[id], value, { [id]: value });
  }
  const au = normalizeAu(world.au);
  let auChanged = false;
  for (const field of AU_FIELDS) {
    const value = normalizeAu({ [field.id]: note.au[field.id] })[field.id];
    if (!value || value === au[field.id]) continue;
    if (isNew || !au[field.id]) { au[field.id] = value; auChanged = true; } else offer(field.label, au[field.id], value, { au: { [field.id]: value } });
  }
  const passport = normalizePassport(next);
  const same = JSON.stringify(passport) === JSON.stringify(normalizePassport(old)) && !auChanged && !Object.keys(direct).length;
  const out = same ? data : updateWorld(data, worldId, { ...direct, passport, ...(auChanged ? { au } : {}) }).data;
  return { data: out, changes, applied: !same };
}

/** One accepted change of a passport. */
export function applyPassportChange(data, worldId, change) {
  const world = data.worlds.find(item => item.id === worldId);
  if (!world) throw new RangeError('Мир не найден');
  const { au, kind, ...rest } = change.value;
  return updateWorld(data, worldId, {
    ...(kind ? { kind } : {}),
    ...(au ? { au: { ...normalizeAu(world.au), ...au } } : {}),
    ...(Object.keys(rest).length ? { passport: { ...(world.passport ?? {}), ...rest } } : {}),
  }).data;
}
