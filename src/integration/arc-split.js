/**
 * An arc of the chronicle → short records of «Между ними» and «Канон».
 * One request reads the arc (and the chapters it is made of) and proposes records; nothing is written here:
 * parseArcSplit gives a list she edits in a window, applyArcSplit writes the ticked ones.
 */
import { uniqueId } from '../core/ids.js';
import { cardOf, groupKey, newPast, updateCard, updateWorldNotes } from '../core/between.js';
import { addHeadcanons, withoutKnowersTail } from '../core/headcanons.js';
import { parseModelObject } from './analyzer.js';

/** The kinds of a record: where it goes. */
export const ARC_KINDS = [
  ['past', 'Было'],
  ['fact', 'Открылось'],
  ['habit', 'Привычка'],
  ['world', 'Мир'],
];

const SYSTEM = `You turn one chapter (or one arc) of a roleplay chronicle into short permanent records, so the long text is no longer needed. You get the text, and for an arc also the chapters it was made of. Keep what a story must never forget: promises, secrets and who knows them, turning points, what changed between people, debts, injuries, vows, names, places, numbers. Every event that was played stays, small or big: a trip to the mall, a dinner, a quarrel, a gift, a first touch. These events are the memory that the characters once lived through them; a detail inside an event (which things were bought, what exactly was on the table) may be dropped, the event itself never. Never invent. All texts in Russian, plain, past tense for what happened.
Return ONLY JSON: {"records":[...]} with as many items as the arc needs, of these kinds:
{"kind":"past","ids":["a","b"],"text":"one event of the arc, as it happened: who did what and what came of it, 1-2 sentences. ids = everyone who took part; one person is fine"}
{"kind":"fact","about":["a"],"knowers":["a","b"],"text":"a fact that came out: a secret, a truth, a confession. knowers = exactly the people who know it now; everyone else does not know it"}
{"kind":"habit","ids":["a","b"],"text":"a habit, private joke, nickname or unspoken rule that formed; one person or several"}
{"kind":"world","about":"name of a place, group, thing or rule as the story gives it","type":"place|rule|rep|other","text":"what became true about it"}
Rules: the «past» records together must retell the whole text in brief, one event per record, in the order they happened; ids and about hold only IDs from PEOPLE; a person called by a nickname or a short name in the text is the same person as in PEOPLE (see «also called»), never skip a record because of a name; one record = one idea. ALREADY WRITTEN lists everything that is saved now (the shared past of pairs, facts, habits, world notes). Before every record compare it BY MEANING with that list: if the same thing is already there, even in other words or shorter or longer, skip it; if the list has it only partly, write just the new part. Never write two records of your own that say the same. An empty list is a normal answer.`;

/** What is written already, so the model does not say it twice. */
function writtenLines(state) {
  const name = id => state.entities?.[id]?.name ?? id;
  const lines = [];
  for (const [key, entry] of Object.entries(state.ui?.headcanons ?? {})) {
    for (const item of entry.items ?? []) if (item.enabled !== false) lines.push(`${key.split('|').map(name).join(' & ')}: ${item.text}`);
  }
  for (const [key, card] of Object.entries(state.ui?.between ?? {})) {
    for (const past of card.past ?? []) lines.push(`${key.split('|').map(name).join(' & ')}: ${past.text}`);
  }
  for (const note of state.ui?.worldNotes ?? []) lines.push(`${note.about || '—'}: ${note.text}`);
  return lines.join('\n');
}

export function buildArcSplitPrompt(state, arc, chapters = []) {
  const roster = Object.values(state.entities ?? {}).map(entity => `${entity.id} = ${entity.name}${(entity.aliases ?? []).length ? ` (also called: ${entity.aliases.join(', ')})` : ''}${entity.id === state.ui?.personaId ? ' (user persona)' : ''}`).join('\n');
  const source = chapters.length
    ? chapters.map((chapter, index) => `CHAPTER ${index + 1}${chapter.title ? ` «${chapter.title}»` : ''}:\n${chapter.text}`).join('\n\n')
    : '';
  return `PEOPLE (ID = name):\n${roster}\n\n${arc.childIds ? 'ARC' : 'CHAPTER'}${arc.title ? ` «${arc.title}»` : ''}:\n${String(arc.text ?? '')}\n\n${source ? `THE CHAPTERS OF THE ARC (more detail):\n${source}\n\n` : ''}ALREADY WRITTEN:\n${writtenLines(state) || '(nothing)'}`;
}

/** The model's answer → records that still fit the state, each with an id; all ticked. */
export function parseArcSplit(raw, state) {
  const data = parseModelObject(raw);
  const people = list => [...new Set((Array.isArray(list) ? list : []).map(String))].filter(id => state.entities?.[id]);
  const result = [];
  for (const given of (Array.isArray(data.records) ? data.records : [])) {
    const kind = String(given?.kind ?? '');
    const text = withoutKnowersTail(String(given?.text ?? '').replace(/\s+/g, ' ').trim());
    if (!text) continue;
    const record = { id: uniqueId('arcrec'), kind, text, on: true, ids: [], knowers: [], about: '', type: 'other' };
    if (kind === 'world') {
      record.about = String(given.about ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      record.type = ['place', 'rule', 'rep', 'other'].includes(given.type) ? given.type : 'other';
    } else if (kind === 'fact') {
      record.ids = people(given.about);
      record.knowers = people(given.knowers);
    } else if (kind === 'past' || kind === 'habit') {
      record.ids = people(given.ids); // too few known people: the record stays, the window asks for the rest
    } else continue;
    result.push(record);
  }
  return result;
}

/** Can this record be written as it stands? → '' or the reason (shown in the window). */
export function arcRecordProblem(record) {
  if (!String(record.text ?? '').trim()) return 'пустой текст';
  if (record.kind === 'world') return '';
  if (record.kind === 'fact') return record.ids.length ? '' : 'не выбрано, о ком';
  return record.ids.length ? '' : 'не выбрано, кто';
}

/**
 * Writes the ticked records. Returns { headcanons, between, worldNotes, written, skipped } — the first three go to state.ui.
 * A record that cannot be written (empty, a duplicate) is skipped and counted.
 */
export function applyArcSplit(state, records) {
  const next = { ...state, ui: structuredClone(state.ui ?? {}) };
  let written = 0;
  let skipped = 0;
  for (const record of records.filter(item => item.on)) {
    const text = String(record.text ?? '').replace(/\s+/g, ' ').trim();
    if (arcRecordProblem({ ...record, text })) { skipped += 1; continue; }
    const ids = [...new Set(record.ids ?? [])];
    try {
      if (record.kind === 'world') {
        next.ui.worldNotes = updateWorldNotes(next, { text, about: record.about, kind: record.type });
      } else if (record.kind === 'fact') {
        const added = addHeadcanons(next, groupKey(ids), [{ text, shelf: 'open', knowers: record.knowers ?? [] }], { source: 'arc' });
        next.ui.headcanons = added.headcanons;
        if (!added.added) { skipped += 1; continue; }
      } else if (record.kind === 'habit') {
        const added = addHeadcanons(next, groupKey(ids), [{ text }], { source: 'arc' });
        next.ui.headcanons = added.headcanons;
        if (!added.added) { skipped += 1; continue; }
      } else if (ids.length < 2) {
        // one person: there is no pair card, so the event goes into the canon of that person
        const added = addHeadcanons(next, groupKey(ids), [{ text }], { source: 'arc' });
        next.ui.headcanons = added.headcanons;
        if (!added.added) { skipped += 1; continue; }
      } else {
        const key = groupKey(ids);
        if (cardOf(next, key).past.some(past => past.text === text)) { skipped += 1; continue; }
        next.ui.between = updateCard(next, key, card => { card.past.push(newPast(text)); });
      }
      written += 1;
    } catch {
      skipped += 1; // «Такое уже записано.» and the like
    }
  }
  return { headcanons: next.ui.headcanons ?? {}, between: next.ui.between ?? {}, worldNotes: next.ui.worldNotes ?? [], written, skipped };
}

/** One request: the arc and its chapters → the list of records (not written). */
export async function askArcSplit(context, state, arc, chapters) {
  const raw = await context.generateRaw({
    prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildArcSplitPrompt(state, arc, chapters) }],
    trimNames: false,
  });
  return parseArcSplit(raw, state);
}
