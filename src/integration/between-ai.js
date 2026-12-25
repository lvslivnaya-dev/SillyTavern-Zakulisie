/**
 * Every few posts: one request that says what changed between people. Nothing is written here —
 * parseReview gives a list of changes, she ticks them on the plaque, applyReview writes the ticked ones.
 */
import { uniqueId } from '../core/ids.js';
import { cardOf, groupKey, newHook, newPast, updateCard, updateWorldNotes } from '../core/between.js';
import { addHeadcanons, updateHeadcanons, withoutKnowersTail } from '../core/headcanons.js';
import { parseModelObject } from './analyzer.js';

const SYSTEM = `You keep the relationship cards of a roleplay. You get the latest posts of the story and the cards. Report only what these posts really show and the cards do not say yet; never invent. All texts in Russian, short and concrete. Never decide anything for the user persona: hooks are done by other characters or happen to them.
Return ONLY JSON: {"changes":[...]} with at most 10 items of these kinds:
{"kind":"now","ids":["a","b"],"text":"how things stand between them now, 1-2 sentences"}
{"kind":"habit-add","ids":["a","b"],"text":"a new habit, private joke, nickname or unspoken rule"}
{"kind":"habit-status","factId":"ID","status":"forming|set|broken","why":"a few words"}
{"kind":"hook-played","ids":["a","b"],"hookId":"ID","text":"what happened"}
{"kind":"hook-add","ids":["a","b"],"text":"who does what: a concrete thing that could happen next and move them, leading toward the course if one is given and never breaking «must not»"}
{"kind":"fact-add","about":["a"],"knowers":["a","b"],"text":"a new fact that came out about a person or a company"}
{"kind":"fact-known","factId":"ID","who":"b"}
{"kind":"course","ids":["a","b"],"text":"the pair clearly went another way than the course: the new direction"}
{"kind":"world-add","about":"name of the place, ship, group or thing: the name as the posts or CURRENT PLACE give it; when the posts do not name the place, use CURRENT PLACE; never make up or guess a name","type":"place|rule|rep|other","text":"a lasting change to a place or vehicle, a new rule, or a change of reputation that the posts show"}
An empty list is a normal answer.`;

export function buildReviewPrompt(state, chapter, keys) {
  const name = id => state.entities?.[id]?.name ?? id;
  const roster = Object.values(state.entities ?? {}).map(entity => `${entity.id} = ${entity.name}${entity.id === state.ui?.personaId ? ' (user persona)' : ''}`).join('\n');
  const items = Object.entries(state.ui?.headcanons ?? {}).flatMap(([key, entry]) => (entry.items ?? []).filter(item => item.enabled !== false).map(item => ({ key, item })));
  const cards = keys.map(key => {
    const card = cardOf(state, key);
    const habits = items.filter(entry => entry.key === key && entry.item.shelf !== 'open').slice(-20).map(entry => `[${entry.item.id}] ${entry.item.text}${entry.item.status ? ` (${entry.item.status})` : ''}`);
    return [`CARD ${key} (${key.split('|').map(name).join(' & ')})`, card.now && `now: ${card.now}`, card.course && `course: ${card.course}`, card.avoid && `must not: ${card.avoid}`,
      habits.length && `habits: ${habits.join(' | ')}`, card.hooks.length && `hooks: ${card.hooks.map(hook => `[${hook.id}] ${hook.text}`).join(' | ')}`].filter(Boolean).join('\n');
  });
  const facts = items.filter(entry => entry.item.shelf === 'open').slice(-40).map(({ key, item }) => `[${item.id}] about ${key.split('|').map(name).join(', ')}; knows: ${(item.knowers ?? []).map(name).join(', ') || 'nobody'}; ${item.text}`);
  const world = (state.ui?.worldNotes ?? []).slice(-30).map(note => `${note.about || '—'}: ${note.text}`);
  const place = String(state.knowledge?.scene?.location ?? '').trim();
  return `PEOPLE (ID = name):\n${roster}\n\nCURRENT PLACE: ${place || 'not set'}\n\nLATEST POSTS:\n${String(chapter).slice(0, 12000)}\n\n${cards.join('\n\n').slice(0, 9000)}\n\nKNOWN FACTS:\n${facts.join('\n').slice(0, 4000) || '—'}\n\nCHANGES OF THE WORLD ALREADY WRITTEN (never repeat them):\n${world.join('\n').slice(0, 2500) || '—'}`;
}

/** The cards worth asking about: pairs and groups with at least two of the chapter's cast, the busiest first. `cast` — who the latest posts are about. */
export function reviewKeys(state, cast, limit = 6) {
  const present = new Set(cast);
  const keys = new Map();
  for (const [key, entry] of Object.entries(state.ui?.headcanons ?? {})) keys.set(key, entry.items?.length ?? 0);
  for (const key of Object.keys(state.ui?.between ?? {})) keys.set(key, (keys.get(key) ?? 0) + 10);
  for (const line of Object.values(state.relationships ?? {})) {
    const key = [line.from, line.to].sort().join('|');
    keys.set(key, (keys.get(key) ?? 0) + Object.values(line.scales ?? {}).reduce((sum, value) => sum + Math.abs(value), 0) / 100);
  }
  return [...keys].filter(([key]) => { const ids = key.split('|'); return ids.length > 1 && ids.filter(id => present.has(id)).length >= 2 && ids.every(id => state.entities?.[id]); })
    .sort((left, right) => right[1] - left[1]).slice(0, limit).map(([key]) => key);
}

/** The model's answer → changes that still fit the state, each with an id and a ready Russian line. */
export function parseReview(raw, state) {
  const data = parseModelObject(raw);
  const name = id => state.entities?.[id]?.name ?? id;
  const people = list => [...new Set((Array.isArray(list) ? list : []).map(String))].filter(id => state.entities?.[id]);
  const facts = new Map(Object.entries(state.ui?.headcanons ?? {}).flatMap(([key, entry]) => (entry.items ?? []).map(item => [item.id, { key, item }])));
  const result = [];
  for (const given of (Array.isArray(data.changes) ? data.changes : []).slice(0, 10)) {
    const kind = String(given?.kind ?? '');
    const text = withoutKnowersTail(String(given?.text ?? '').replace(/\s+/g, ' ')).slice(0, 400);
    const ids = people(given?.ids);
    const push = (tag, label, extra) => result.push({ id: uniqueId('change'), kind, tag, label, on: true, ...extra });
    if (kind === 'fact-add') {
      const about = people(given.about);
      if (about.length && text) push('открылось', `${about.map(name).join(', ')}: ${text}`, { key: groupKey(about), text, knowers: people(given.knowers) });
    } else if (kind === 'world-add') {
      const about = String(given.about ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (text) push('мир', `${about ? `${about}: ` : ''}${text}`, { about, text, type: String(given.type ?? 'other') });
    } else if (kind === 'fact-known') {
      const found = facts.get(String(given.factId));
      const who = people([given.who])[0];
      if (found && who && !(found.item.knowers ?? []).includes(who)) push('узнали', `${name(who)} теперь знает: ${found.item.text}`, { key: found.key, factId: found.item.id, who });
    } else if (kind === 'habit-status') {
      const found = facts.get(String(given.factId));
      const status = ['forming', 'set', 'broken'].includes(given.status) ? given.status : '';
      if (found && status && (found.item.status ?? 'set') !== status) push('изменилось', `«${found.item.text}» → ${{ forming: 'складывается', set: 'заведено', broken: 'нарушено' }[status]}`, { key: found.key, factId: found.item.id, status });
    } else if (ids.length > 1 && text) {
      const key = groupKey(ids);
      const pair = ids.map(name).join(' & ');
      if (kind === 'now') push('сейчас', `${pair}: ${text}`, { key, text });
      else if (kind === 'habit-add') push('появилось', `${pair}: ${text}`, { key, text });
      else if (kind === 'hook-add') push('зацепка', `${pair}: ${text}`, { key, text });
      else if (kind === 'course') push('курс', `${pair}: похоже, теперь идёт сюда — ${text}`, { key, text, on: false });
      else if (kind === 'hook-played' && cardOf(state, key).hooks.some(hook => hook.id === given.hookId)) push('сыграло', `${pair}: ${text}`, { key, text, hookId: String(given.hookId) });
    }
  }
  return result;
}

/** Writes the ticked changes. Returns { headcanons, between, worldNotes } for state.ui. */
export function applyReview(state, changes) {
  let next = { ...state, ui: structuredClone(state.ui ?? {}) };
  for (const change of changes.filter(item => item.on)) {
    const { kind, key, text } = change;
    if (kind === 'world-add') {
      try { next.ui.worldNotes = updateWorldNotes(next, { text, about: change.about, kind: change.type }); } catch { /* already written */ }
      continue;
    }
    if (kind === 'fact-add') next.ui.headcanons = addHeadcanons(next, key, [{ text, shelf: 'open', knowers: change.knowers }], { source: 'review' }).headcanons;
    else if (kind === 'habit-add') next.ui.headcanons = addHeadcanons(next, key, [{ text, status: 'forming' }], { source: 'review' }).headcanons;
    else if (kind === 'fact-known' || kind === 'habit-status') {
      next.ui.headcanons = updateHeadcanons(next, key, entry => {
        const item = entry.items.find(candidate => candidate.id === change.factId);
        if (!item) return;
        if (kind === 'fact-known') item.knowers = [...new Set([...(item.knowers ?? []), change.who])];
        else if (change.status === 'set') delete item.status;
        else item.status = change.status;
      });
    } else {
      next.ui.between = updateCard(next, key, card => {
        if (kind === 'now') card.now = text;
        else if (kind === 'course') card.course = text;
        else if (kind === 'hook-add') {
          // a new hook takes the place of the oldest unpinned one once there are five
          if (card.hooks.length >= 5) card.hooks.splice(Math.max(0, card.hooks.findIndex(hook => !hook.pinned)), 1);
          card.hooks.push(newHook(text));
        } else if (kind === 'hook-played') {
          card.hooks = card.hooks.filter(hook => hook.id !== change.hookId);
          card.past.push(newPast(text));
        }
      });
    }
  }
  return { headcanons: next.ui.headcanons ?? {}, between: next.ui.between ?? {}, worldNotes: next.ui.worldNotes ?? [] };
}

export async function reviewChapter(context, state, chapter, cast) {
  const keys = reviewKeys(state, cast);
  const raw = await context.generateRaw({
    prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildReviewPrompt(state, chapter, keys) }],
    trimNames: false,
  });
  return parseReview(raw, state);
}
