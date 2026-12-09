/**
 * Reading a world in steps, so that an AI takes only what its task needs (tools/zk.mjs prints these):
 *   passport — what the world is and where its making has stopped, with the counts taken from the encyclopedia (always read first);
 *   list     — the basic information of the top records of a category or a subcategory, «inside: n» for the rest;
 *   card     — one record in full, with the basic information of what holds it, what lies in it and what it is tied to;
 *   branch   — a record and everything inside it in full (only when the task is about it);
 *   find     — every mention of a word, one line each, so that nothing is contradicted in a branch that was not opened;
 *   check    — what is thinner than the norm of the world, and what waits in the queue.
 *
 * ctx = { data (live), library, world }. Pure: no DOM, no files.
 */
import { ENTRY_GROUPS, childrenOf, descendantsOf, essenceOf, linksOf, membersOf, pathOf } from '../core/worlds.js';
import { DEPTHS, IMPORTANCE, NOTE_PARTS, PART_LABELS, STAGES, STATUSES, nextStep, normOf, openQueue, passportKey, stageStatus, statusOf } from '../core/world-passport.js';
import { SECTION_TEMPLATES } from '../core/worlds-templates.js';
import { TYPE_INFO } from '../core/worlds-hints.js';
import { exportWorldNotes } from './worlds-export.js';
import { AU_FIELDS } from '../core/au-notes.js';

const GROUP_NAMES = Object.freeze({ place: 'Локации', living: 'Живой мир', kin: 'Рода и компаньоны', people: 'Народы и расы', society: 'Общество', things: 'Предметы и ресурсы', system: 'Системы мира', history: 'История' });
const flat = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const norm = passportKey;
const typeWord = type => TYPE_INFO[type]?.key ?? type;

const entriesOf = ctx => ctx.data.entries.filter(entry => entry.worldId === ctx.world.id);
export const peopleOf = (ctx, persona) => (ctx.library.characters ?? []).filter(card => card.worldId === ctx.world.id && (persona === undefined || Boolean(card.persona) === persona));
const findEntry = (ctx, name) => entriesOf(ctx).find(entry => norm(entry.name) === norm(name)) ?? entriesOf(ctx).find(entry => entry.aliases.some(alias => norm(alias) === norm(name))) ?? null;
const findPerson = (ctx, name) => peopleOf(ctx).find(card => norm(card.name) === norm(name)) ?? peopleOf(ctx).find(card => (card.aliases ?? []).some(alias => norm(alias) === norm(name))) ?? null;
const raceOf = (ctx, card) => entriesOf(ctx).find(entry => entry.id === card.raceId)?.name ?? '';

/** One record in one line: name, type, how much lies inside, the basic information. */
function brief(ctx, entry, mark = '') {
  const inside = descendantsOf(ctx.data, entry.id);
  inside.delete(entry.id);
  return `- ${mark}${entry.name} [${typeWord(entry.type)}]${inside.size ? ` (внутри ещё ${inside.size})` : ''} — ${flat(essenceOf(entry)?.text) || 'без описания'}`;
}

export function characterText(ctx, card) {
  const race = raceOf(ctx, card);
  return [`#### ${card.name}${card.persona ? ' (персона пользователя)' : ''}`, ...(card.aliases?.length ? [`алиасы: ${card.aliases.join(', ')}`] : []), ...(race ? [`раса: ${race}`] : []),
    ...(card.gender ? [`пол: ${card.gender === 'female' ? 'ж' : 'м'}`] : []), ...(card.birthday ? [`день рождения: ${card.birthday}${card.birthCalendar ? ` (календарь ${card.birthCalendar})` : ''}`] : []),
    ...card.sections.filter(section => String(section.text ?? '').trim()).map(section => `### ${section.title}\n${section.text.trim()}`)].join('\n');
}

function notesOf(ctx) {
  const cardNames = Object.fromEntries((ctx.library.characters ?? []).map(card => [card.id, card.name]));
  const entries = entriesOf(ctx);
  const files = exportWorldNotes(ctx.data, ctx.world.id, { cardNames });
  return new Map(entries.map((entry, at) => [entry.id, files[at]]));
}
const noteBlock = file => `=== ФАЙЛ: ${file.path} ===\n${file.text}`;

export function readPassport(ctx) {
  const { world } = ctx;
  const passport = world.passport ?? {};
  const entries = entriesOf(ctx);
  const countOf = part => (part === 'characters' ? peopleOf(ctx, false).length : entries.filter(entry => entry.type === part).length);
  const out = [`# Мир «${world.name}»`, `Вид: ${world.kind === 'original' ? 'оригинальный' : 'фандом'}. Глубина: ${DEPTHS[passport.depth] ?? 'не выбрана'}.`];
  if (world.description) out.push('', world.description);
  if (passport.about) out.push('', '## О мире', passport.about);
  if (passport.lacks) out.push('', '## Чего здесь нет', passport.lacks);
  if (passport.laws) out.push('', '## Следствия', passport.laws);
  const au = AU_FIELDS.filter(field => world.au?.[field.id]).map(field => `- ${field.label}: ${world.au[field.id]}`);
  if (au.length) out.push('', '## Отличия от канона (действуют на всё)', ...au);
  if (passport.recent?.length) out.push('', '## Недавно', ...passport.recent.map(item => `- ${item}`));
  const step = nextStep(passport);
  out.push('', '## План (число — сколько уже есть в энциклопедии)', ...STAGES.map((stage, number) => {
    const parts = stage.parts.filter(part => !['base', 'check'].includes(part)).map(part => `${PART_LABELS[part]}${NOTE_PARTS.includes(part) ? '' : ` ${countOf(part)}`} (${STATUSES[statusOf(passport, part)]})`);
    return `${number}. ${stage.title}: ${STATUSES[stageStatus(passport, stage)]}${parts.length ? ` — ${parts.join(', ')}` : ''}`;
  }));
  out.push('', step ? `Следующий шаг: этап ${step.number} «${step.stage.title}», «${PART_LABELS[step.part]}» (${STATUSES[step.status]}).` : 'Все этапы плана закрыты.');
  const queue = openQueue(passport, [...entries.map(entry => entry.name), ...peopleOf(ctx).map(card => card.name)]);
  if (queue.length) out.push('', `## Очередь «создать»: ${queue.length}`, ...queue.map(item => `- ${[item.name, item.kind, item.where, item.why].join(' | ')}`));
  const people = persona => peopleOf(ctx, persona).map(card => card.name);
  if (people(false).length) out.push('', `Персонажи: ${people(false).join(', ')}`);
  if (people(true).length) out.push('', `Персоны (герои пользователя): ${people(true).join(', ')}`);
  return out.join('\n');
}

/** «Локации», «Города», «город», «city», «Персонажи» → the top records of that kind. */
export function readList(ctx, what) {
  const word = norm(what);
  if (['персонажи', 'персоны', 'люди'].includes(word)) {
    const list = peopleOf(ctx, word === 'люди' ? undefined : word === 'персоны');
    return list.length ? list.map(card => `- ${card.name}${card.persona ? ' (персона)' : ''}${raceOf(ctx, card) ? ` [раса: ${raceOf(ctx, card)}]` : ''} — ${flat(card.sections.find(section => section.text.trim())?.text).slice(0, 200)}`).join('\n') : 'Никого нет.';
  }
  const group = Object.keys(GROUP_NAMES).find(id => norm(GROUP_NAMES[id]) === word || id === word);
  const type = Object.keys(TYPE_INFO).find(id => id === word || norm(PART_LABELS[id]) === word || norm(TYPE_INFO[id].key) === word);
  const types = group ? ENTRY_GROUPS[group] : type ? [type] : null;
  if (!types) return `Не знаю категорию «${what}». Категории: ${Object.values(GROUP_NAMES).join(', ')}, Персонажи, Персоны. Подкатегории: ${Object.keys(TYPE_INFO).map(id => PART_LABELS[id]).join(', ')}.`;
  const all = entriesOf(ctx).filter(entry => types.includes(entry.type));
  const ids = new Set(all.map(entry => entry.id));
  // top = no holder of the same choice above it; the holders outside the choice are named, so one sees where the record stands
  const top = all.filter(entry => !pathOf(ctx.data, entry.id).slice(0, -1).some(step => ids.has(step.id)));
  if (!top.length) return `Записей «${what}» в мире пока нет.`;
  return [`Записей: ${all.length}, верхнего уровня: ${top.length}.`, ...top.map(entry => {
    const above = pathOf(ctx.data, entry.id).slice(0, -1).map(step => step.name).join(' › ');
    return brief(ctx, entry, above ? `${above} › ` : '');
  })].join('\n');
}

export function readCard(ctx, name) {
  const entry = findEntry(ctx, name);
  if (!entry) { const card = findPerson(ctx, name); return card ? characterText(ctx, card) : `«${name}»: в мире «${ctx.world.name}» такого нет (проверьте «find»).`; }
  const byId = id => entriesOf(ctx).find(item => item.id === id);
  const out = [noteBlock(notesOf(ctx).get(entry.id))];
  const above = pathOf(ctx.data, entry.id).slice(0, -1).map(step => byId(step.id)).filter(Boolean);
  if (above.length) out.push('## Внутри чего лежит (только суть)', ...above.map(item => brief(ctx, item)));
  const children = childrenOf(ctx.data, entry.id).filter(item => item.worldId === ctx.world.id);
  if (children.length) out.push('## Что лежит внутри (только суть)', ...children.map(item => brief(ctx, item)));
  const tied = linksOf(ctx.data, entry.id).map(link => ({ item: byId(link.entryId), rel: link.rel })).filter(link => link.item);
  if (tied.length) out.push('## Связанные (только суть)', ...tied.map(link => brief(ctx, link.item, link.rel ? `${link.rel}: ` : '')));
  const members = membersOf(ctx.data, entry.id).map(member => (member.cardId ? findPersonById(ctx, member.cardId)?.name : member.name)).filter(Boolean);
  if (members.length) out.push(`## Люди записи: ${members.join(', ')}`);
  if (entry.importance) out.push(`Важность: ${IMPORTANCE[entry.importance]}`);
  return out.join('\n');
}
const findPersonById = (ctx, id) => (ctx.library.characters ?? []).find(card => card.id === id);

export function readBranch(ctx, name) {
  const entry = findEntry(ctx, name);
  if (!entry) return `«${name}»: такой записи нет.`;
  const notes = notesOf(ctx);
  const ids = new Set([entry.id, ...descendantsOf(ctx.data, entry.id)]);
  return entriesOf(ctx).filter(item => ids.has(item.id)).map(item => noteBlock(notes.get(item.id))).join('\n');
}

/** Every record and character where the word stands (by its stem too, so that the cases of Russian are found): one line each. */
export function findMentions(ctx, query) {
  const wanted = norm(query);
  if (wanted.length < 2) return 'Слишком короткий запрос.';
  const stems = wanted.split(' ').map(word => (word.length > 5 ? word.slice(0, -2) : word.length > 4 ? word.slice(0, -1) : word));
  const pattern = new RegExp(stems.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\p{L}{0,4}[\\s-]+'), 'u');
  const lines = [];
  const look = (owner, title, text) => {
    for (const sentence of String(text ?? '').split(/(?<=[.!?…])\s+|\n+/)) {
      if (!pattern.test(norm(sentence.slice(0, 2000)))) continue;
      lines.push(`- ${owner} → ${title}: ${flat(sentence).slice(0, 220)}`);
      return;
    }
  };
  for (const entry of entriesOf(ctx)) {
    look(entry.name, 'название', [entry.name, ...entry.aliases].join('. '));
    for (const section of entry.sections) look(entry.name, section.title, section.text);
    for (const member of membersOf(ctx.data, entry.id)) look(entry.name, 'люди', member.cardId ? findPersonById(ctx, member.cardId)?.name : member.name);
  }
  for (const card of peopleOf(ctx)) {
    look(card.name, 'имя', [card.name, ...(card.aliases ?? [])].join('. '));
    for (const section of card.sections) look(card.name, section.title, section.text);
  }
  for (const item of ctx.world.passport?.queue ?? []) look('Очередь', item.name, [item.name, item.where, item.why].join('. '));
  return lines.length ? [`Упоминаний: ${lines.length}`, ...lines.slice(0, 80), ...(lines.length > 80 ? ['…показаны первые 80, уточните запрос'] : [])].join('\n') : `«${query}» в мире «${ctx.world.name}» не упоминается.`;
}

/** The records thinner than the norm of the world → [{ name, importance, chars, need, empty: [titles] }]. */
export function thinCards(ctx) {
  const depth = ctx.world.passport?.depth ?? 'medium';
  return entriesOf(ctx).map(entry => {
    const norms = normOf(depth, entry.importance ?? 'normal');
    const chars = entry.sections.reduce((sum, section) => sum + section.text.length, 0);
    const asked = (SECTION_TEMPLATES[entry.type] ?? []).filter(title => !/открытые вопросы/i.test(title));
    const filled = new Set(entry.sections.filter(section => section.text.trim()).map(section => norm(section.title)));
    const empty = asked.filter(title => !filled.has(norm(title)));
    const missing = Math.max(0, Math.ceil(asked.length * norms.share) - (asked.length - empty.length));
    return { name: entry.name, type: entry.type, importance: entry.importance ?? 'normal', chars, need: norms.chars, missing, empty: missing ? empty : [] };
  }).filter(item => item.chars < item.need || item.missing);
}

export function readCheck(ctx) {
  const depth = ctx.world.passport?.depth ?? 'medium';
  const thin = thinCards(ctx);
  const queue = openQueue(ctx.world.passport, [...entriesOf(ctx).map(entry => entry.name), ...peopleOf(ctx).map(card => card.name)]);
  return [`Глубина мира: ${DEPTHS[depth]}${ctx.world.passport?.depth ? '' : ' (не выбрана, взята по умолчанию)'}. Тоньше нормы: ${thin.length} из ${entriesOf(ctx).length}.`,
    ...thin.map(item => `- ${item.name} [${typeWord(item.type)}, ${IMPORTANCE[item.importance]}]: ${item.chars} из ${item.need} зн.${item.missing ? `; заполнить ещё разделов: ${item.missing} (пусты: ${item.empty.join(', ')})` : ''}`),
    queue.length ? `Очередь «создать»: ${queue.map(item => item.name).join(', ')}` : 'Очередь пуста.',
    ...(entriesOf(ctx).some(entry => entry.sections.some(section => /^обзор мира$/i.test(section.title) && section.text.trim())) ? [] : ['Нет раздела «Обзор мира» (карточка «система_мира»): рассказчик не получает общего описания мира.']),
  ].join('\n');
}
