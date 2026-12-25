/**
 * «Что устарело?»: one request that reads the whole story (the chronicle and the latest posts) and the long-lived notes
 * (hooks and «Не решено» of the pairs, habits and facts of «Канон», changes of the world), and names the ones the story
 * has left behind. Nothing is written here: staleCandidates lists what may be asked about, parseStale turns the answer into
 * proposals, she chooses for each («оставить», «отключить», «удалить») and the caller applies it.
 */
import { newPast, updateCard } from '../core/between.js';
import { uniqueId } from '../core/ids.js';
import { applyOperation, createOperation } from '../core/operations.js';
import { parseModelObject } from './analyzer.js';

export const STALE_KINDS = Object.freeze({ hook: 'зацепка', tension: 'не решено', fact: 'факт', habit: 'привычка', world: 'мир' });
export const STALE_VERDICTS = Object.freeze({ old: 'устарело', done: 'уже сыграло' });
export const STALE_LIMIT = 100;

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * What can be asked about, oldest first inside every kind: [{ n, kind, who, text, ref }].
 * `ref` says where the note lives, so that applying a choice does not search for it by text.
 */
export function staleCandidates(state, limit = STALE_LIMIT) {
  const name = id => state.entities?.[id]?.name ?? id;
  const known = ids => ids.length > 0 && ids.every(id => state.entities?.[id]);
  const people = ids => ids.map(name).join(' & ');
  const list = [];
  const add = (kind, who, text, ref) => { if (clip(text, 400)) list.push({ kind, who, text: clip(text, 400), ref }); };

  for (const [key, card] of Object.entries(state.ui?.between ?? {})) {
    const ids = key.split('|');
    if (!known(ids)) continue;
    for (const hook of card.hooks ?? []) add('hook', people(ids), hook.text, { key, id: hook.id });
  }
  for (const item of state.records?.tensions ?? []) {
    if (item.disabled || !known(item.participantIds ?? [])) continue;
    add('tension', people(item.participantIds), item.text, { shared: true, itemId: item.id });
  }
  for (const line of Object.values(state.relationships ?? {})) {
    if (!known([line.from, line.to])) continue;
    for (const item of line.tensions ?? []) {
      if (!item.disabled) add('tension', people([line.from, line.to]), item.text, { shared: false, relationshipId: line.id, itemId: item.id });
    }
  }
  for (const [key, entry] of Object.entries(state.ui?.headcanons ?? {})) {
    const ids = key.split('|');
    if (!known(ids)) continue;
    for (const item of entry.items ?? []) {
      if (item.enabled === false) continue;
      add(item.shelf === 'open' ? 'fact' : 'habit', people(ids), item.text, { key, id: item.id });
    }
  }
  for (const note of state.ui?.worldNotes ?? []) {
    if (note.enabled !== false) add('world', note.about || '', note.text, { id: note.id });
  }
  return list.slice(0, limit).map((entry, index) => ({ n: `s${index + 1}`, ...entry }));
}

const SYSTEM = `You audit the long-lived notes of a roleplay against the story. You get the story so far (the chronicle), the latest posts, and a numbered list of notes: hooks (things that could happen next), unresolved tensions, habits and facts about the characters, changes of the world.
For every note decide whether it is still alive:
- "done": a hook or an unresolved matter that has already played out or been settled in the story;
- "old": the story has clearly moved on: the fact or habit is no longer true, was overturned, or no longer matters.
Judge ONLY from the chronicle and the posts. When in doubt the note stays: never mark a note that is merely not mentioned lately. Never mark a secret that is still being kept, a promise that is still open, or a fact that is still true.
Return ONLY JSON: {"verdicts":[{"id":"s3","verdict":"old|done","why":"a few words in Russian: what in the story made it stale"}]}. List ONLY the notes that are not alive; an empty list is a normal answer.`;

export function buildStalePrompt(candidates, { chronicle = '', posts = '' } = {}) {
  const notes = candidates.map(entry => `${entry.n} [${STALE_KINDS[entry.kind]}]${entry.who ? ` ${entry.who}` : ''}: ${entry.text}`).join('\n');
  return `STORY SO FAR:\n${String(chronicle).slice(0, 40000) || '—'}\n\nLATEST POSTS:\n${String(posts).slice(0, 12000) || '—'}\n\nNOTES:\n${notes}`;
}

/** The model's answer → [{ n, verdict, why }] for the known notes only; anything unclear is left alone. */
export function parseStale(raw, candidates) {
  const data = parseModelObject(raw);
  const byNumber = new Map(candidates.map(entry => [entry.n, entry]));
  const seen = new Set();
  const result = [];
  for (const given of Array.isArray(data.verdicts) ? data.verdicts : []) {
    const n = String(given?.id ?? '');
    const verdict = String(given?.verdict ?? '');
    if (!byNumber.has(n) || seen.has(n) || !Object.hasOwn(STALE_VERDICTS, verdict)) continue;
    seen.add(n);
    result.push({ n, verdict, why: clip(given.why, 140) });
  }
  return result;
}

/** The proposals as they are stored and shown: the note itself, the model's verdict and what is proposed to do with it. */
export function staleProposals(candidates, verdicts) {
  const byNumber = new Map(candidates.map(entry => [entry.n, entry]));
  return verdicts.map(({ n, verdict, why }) => {
    const note = byNumber.get(n);
    // «done» is what a hook has played, a tension has settled; «old» switches off what can be switched off (it can come back)
    const action = note.kind === 'hook' ? (verdict === 'done' ? 'played' : 'remove') : 'off';
    return { id: n, kind: note.kind, who: note.who, text: note.text, ref: note.ref, verdict, why, action };
  });
}

/** One request; the answer is the proposals. `story`: { chronicle, posts }. */
export async function askStale(context, candidates, story) {
  if (!candidates.length) return [];
  const raw = await context.generateRaw({
    prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildStalePrompt(candidates, story) }],
    trimNames: false,
  });
  return staleProposals(candidates, parseStale(raw, candidates));
}

/**
 * Writes what she chose. `choices`: { <proposal id>: 'keep' | 'off' | 'remove' | 'played' }; anything else is «keep».
 * 'off' switches the note off (it can be switched back on), 'remove' deletes it, 'played' (a hook) moves it to «Было».
 * Returns a new state; `proposals` are the stored ones (they carry where every note lives).
 */
export function applyStale(state, proposals, choices) {
  let next = { ...state, ui: structuredClone(state.ui ?? {}) };
  const stamp = { transactionId: uniqueId('stale'), reason: 'Проверка актуальности', timestamp: new Date().toISOString() };
  for (const proposal of proposals) {
    const action = choices?.[proposal.id];
    if (!['off', 'remove', 'played'].includes(action)) continue;
    const { kind, ref } = proposal;
    if (kind === 'hook') {
      next.ui.between = updateCard(next, ref.key, card => {
        const hook = card.hooks.find(item => item.id === ref.id);
        if (hook && action === 'played') card.past.push(newPast(hook.text));
        card.hooks = card.hooks.filter(item => item.id !== ref.id);
      });
    } else if (kind === 'tension') {
      const owner = ref.shared ? { shared: true } : { relationshipId: ref.relationshipId };
      const operation = action === 'remove'
        ? createOperation('tension.remove', { ...owner, itemId: ref.itemId }, stamp)
        : createOperation('record.toggle', { kind: 'tension', ...owner, itemId: ref.itemId, disabled: true }, stamp);
      try { next = applyOperation(next, operation); } catch { /* the note is already gone */ }
    } else if (kind === 'fact' || kind === 'habit') {
      const entry = next.ui.headcanons?.[ref.key];
      if (!entry) continue;
      if (action === 'remove') entry.items = (entry.items ?? []).filter(item => item.id !== ref.id);
      else for (const item of entry.items ?? []) if (item.id === ref.id) item.enabled = false;
    } else if (kind === 'world') {
      if (action === 'remove') next.ui.worldNotes = (next.ui.worldNotes ?? []).filter(note => note.id !== ref.id);
      else for (const note of next.ui.worldNotes ?? []) if (note.id === ref.id) note.enabled = false;
    }
  }
  return next;
}
