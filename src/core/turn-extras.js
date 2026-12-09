/**
 * Small things around a turn:
 *   where everyone is (positions) and what the absent are busy with (offstage) — the chronicler writes them
 *     into the note of the reply, so a swipe or a deletion takes them back by itself;
 *   the speed of a reply; three ways the story could go.
 *
 * Pure: no DOM, no SillyTavern. `noteKey` is where the notes of a reply live in message.extra.
 */

export const EXTRA_LIMITS = Object.freeze({ positions: 14, offstage: 14, text: 220, thought: 500, pages: 30, forks: 3, thoughtKeep: 5 });

const clip = (value, max) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** [{ entityId, text }] with one line per character; bad items dropped. */
export function peopleLines(raw, max = EXTRA_LIMITS.positions, length = EXTRA_LIMITS.text) {
  const seen = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    const entityId = typeof item?.entityId === 'string' ? item.entityId.trim().slice(0, 200) : '';
    const text = clip(item?.text, length);
    if (entityId && text) seen.set(entityId, { entityId, text });
  }
  return [...seen.values()].slice(0, max);
}

const replies = (chat, before) => {
  const result = [];
  for (let index = Math.min(before ?? Infinity, chat?.length ?? 0) - 1; index >= 0; index -= 1) {
    const message = chat[index];
    if (message && !message.is_user && !message.is_system) result.push({ message, index });
  }
  return result;
};

/**
 * Where everyone is: the lines of the newest reply (below `before`). Only the newest one counts — older
 * positions are stale. → [{ entityId, text }] for those in `present`.
 */
export function positionsNow(chat, noteKey, present, before) {
  const latest = replies(chat, before)[0];
  const here = new Set(present);
  return peopleLines(latest?.message.extra?.[noteKey]?.positions).filter(line => here.has(line.entityId));
}

/** What the absent are busy with: for each, the newest line any reply gave. Those on stage are left out. */
export function offstageNow(chat, noteKey, present, before, lookBack = 40) {
  const here = new Set(present);
  const found = new Map();
  for (const { message } of replies(chat, before).slice(0, lookBack)) {
    for (const line of peopleLines(message.extra?.[noteKey]?.offstage)) {
      if (!here.has(line.entityId) && !found.has(line.entityId)) found.set(line.entityId, line);
    }
  }
  return [...found.values()].slice(0, EXTRA_LIMITS.offstage);
}

/** What the narrator is told; '' when there is nothing. */
export function buildWhereabouts({ positions = [], offstage = [] }, nameOf) {
  const lines = list => list.filter(line => nameOf(line.entityId)).map(line => `- ${nameOf(line.entityId)}: ${line.text}`);
  const here = lines(positions);
  const away = lines(offstage);
  const blocks = [];
  if (here.length) blocks.push(`[WHERE EVERYONE IS — as the last reply left them; the player's newest post may have changed it]\n${here.join('\n')}\nKeep to it: nobody touches, hands over or whispers across a distance without first moving there on page.`);
  if (away.length) blocks.push(`[OFF STAGE — narrator's knowledge; the characters on stage do not know it unless told]\n${away.join('\n')}\nWhoever comes in comes from there, in that state.`);
  return blocks.join('\n\n');
}

// ---- Speed ------------------------------------------------------------

export function secondsLabel(seconds) {
  const whole = Math.max(0, Math.round(seconds));
  return whole < 60 ? `${whole} с` : `${Math.floor(whole / 60)} мин ${whole % 60} с`;
}

function timing(message) {
  const total = (new Date(message?.gen_finished) - new Date(message?.gen_started)) / 1000;
  if (!Number.isFinite(total) || total <= 0) return null;
  const thinking = Number(message.extra?.reasoning_duration);
  return { total, thinking: Number.isFinite(thinking) && thinking > 0 ? thinking / 1000 : 0, model: String(message.extra?.model ?? '').split('/').pop() };
}

/**
 * How long the reply `index` took: { text, warn } or null. `warn` when it took twice the usual (the middle
 * of up to ten replies before it) and over a minute.
 */
export function replySpeed(chat, index) {
  const message = chat?.[index];
  if (!message || message.is_user) return null;
  const now = timing(message);
  if (!now) return null;
  const text = [`⏱ ${secondsLabel(now.total)}`, now.thinking ? `думала ${secondsLabel(now.thinking)}` : '', now.model].filter(Boolean).join(' · ');
  const past = replies(chat, index).map(item => timing(item.message)).filter(Boolean).slice(0, 10);
  if (past.length < 3) return { text, warn: '' };
  const sorted = past.map(item => item.total).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)];
  if (now.total < 60 || now.total < usual * 2) return { text, warn: '' };
  const before = past[0].model;
  const changed = before && now.model && before !== now.model;
  return { text, warn: `Дольше обычного в ${(now.total / usual).toFixed(1).replace('.', ',')} раза${changed ? `: сменилась модель (была ${before})` : ''}` };
}

// ---- Three ways ahead ---------------------------------------------------

export function forkRequest({ scene = '', cast = [], posts = '', wishes = '' }) {
  return [
    { role: 'system', content: 'You help the author of a roleplay decide what happens next. Offer exactly three clearly different turns (for example: one quiet and personal, one that brings trouble or news, one unexpected), each growing out of what is already in the story, none deciding anything for the player\'s own character. Write in Russian. Output ONLY valid JSON: {"options":[{"title":"2-4 words","text":"one or two sentences: what happens","steps":["stage","stage","stage"]}]}.' },
    { role: 'user', content: `${scene ? `${scene}\n\n` : ''}${cast.length ? `On stage: ${cast.join(', ')}.\n` : ''}${wishes ? `The author wishes: ${wishes}\n` : ''}Latest posts:\n---\n${posts}\n---\nReturn JSON only.` },
  ];
}

export function parseForks(data) {
  const options = (Array.isArray(data?.options) ? data.options : []).flatMap(item => {
    const text = clip(item?.text, 600);
    if (!text) return [];
    return [{ title: clip(item.title, 60) || text.slice(0, 40), text, steps: (Array.isArray(item.steps) ? item.steps : []).map(step => clip(step, 300)).filter(Boolean).slice(0, 8) }];
  }).slice(0, EXTRA_LIMITS.forks);
  if (!options.length) throw new Error('Модель не предложила вариантов.');
  return options;
}

// ---- A swipe with a wish -------------------------------------------------

export const SWIPE_WISHES = Object.freeze([
  { id: 'shorter', label: 'Короче', text: 'Make it noticeably shorter than a usual reply (about two thirds), keeping what matters. This overrides the length rules.' },
  { id: 'alive', label: 'Живее', text: 'Make it livelier: concrete actions, sharper and more characteristic lines, something that actually happens; no filler.' },
  { id: 'less-description', label: 'Меньше описаний', text: 'Much less description of surroundings, bodies and inner states; let actions and speech carry it.' },
  { id: 'more-dialogue', label: 'Больше диалога', text: 'More spoken lines: the characters talk, answer each other and react in words.' },
]);

/** What the narrator is told for one redo; '' when there is no wish. */
export function wishPrompt(wish) {
  const text = clip(SWIPE_WISHES.find(item => item.id === wish)?.text ?? wish, 600);
  return text ? `[FOR THIS REDO OF THE REPLY ONLY — the user asked for a different version]\n${text}` : '';
}

// ---- The diary: what everyone was thinking --------------------------------

/** The thoughts of one reply. */
export const thoughtLines = raw => peopleLines(raw, EXTRA_LIMITS.positions, EXTRA_LIMITS.thought);

/** The replies that have thoughts, newest first: [{ index, lines: [{ entityId, text }] }]. */
export function thoughtPages(chat, noteKey, before, limit = EXTRA_LIMITS.pages) {
  const pages = [];
  for (const { message, index } of replies(chat, before)) {
    const lines = thoughtLines(message.extra?.[noteKey]?.thoughts);
    if (lines.length) pages.push({ index, lines });
    if (pages.length >= limit) break;
  }
  return pages;
}

/**
 * The diary keeps the thoughts of the last `keep` replies that have them; older ones are erased from the messages.
 * Returns how many replies were cleaned.
 */
export function pruneThoughts(chat, noteKey, keep = EXTRA_LIMITS.thoughtKeep) {
  let seen = 0;
  let cleaned = 0;
  for (const { message } of replies(chat)) {
    const note = message.extra?.[noteKey];
    if (!note || !('thoughts' in note)) continue;
    if (thoughtLines(note.thoughts).length && seen < keep) { seen += 1; continue; }
    delete note.thoughts;
    cleaned += 1;
  }
  return cleaned;
}

/** What those on stage were thinking at the end of the newest reply, for the narrator only; '' when none. */
export function buildThoughtsBlock(chat, noteKey, present, nameOf, before) {
  const here = new Set(present);
  const latest = replies(chat, before)[0];
  const lines = thoughtLines(latest?.message.extra?.[noteKey]?.thoughts).filter(line => here.has(line.entityId) && nameOf(line.entityId))
    .map(line => `- ${nameOf(line.entityId)}: ${line.text}`);
  return lines.length ? `[PRIVATE THOUGHTS — what was on their minds as the last reply ended. Nobody else knows them, nobody quotes or repeats them; they show only in how that character behaves, and they move on]\n${lines.join('\n')}` : '';
}

// ---- Heroes take the initiative ------------------------------------------

/**
 * Things a hero could bring into the scene by themselves, from what is already written down:
 * unresolved tensions, quests in play, what the absent are busy with. No model is asked.
 * → [{ key, entityId, away, about, cue }] newest material first.
 */
export function initiativeIdeas(state, { present = [], offstage = [], personaId = '', seen = [], dead = () => false } = {}) {
  const here = new Set(present);
  const used = new Set(seen);
  const ideas = [];
  const add = (entityId, kind, about, cue) => {
    const key = `${entityId}|${about}`.slice(0, 300);
    if (!state.entities?.[entityId] || entityId === personaId || dead(entityId) || used.has(key) || !about) return;
    used.add(key);
    ideas.push({ key, entityId, away: !here.has(entityId), kind, about: clip(about, 200), cue: clip(cue, 380) });
  };
  const tensions = [
    ...(state.records?.tensions ?? []).map(item => ({ item, who: item.participantIds ?? [] })),
    ...Object.values(state.relationships ?? {}).flatMap(relation => (relation.tensions ?? []).map(item => ({ item, who: [relation.from] }))),
  ].filter(entry => !entry.item.disabled).sort((a, b) => String(b.item.createdAt ?? '').localeCompare(String(a.item.createdAt ?? '')));
  for (const { item, who } of tensions) {
    for (const id of who) add(id, 'tension', item.text, `acts on this unresolved matter on their own initiative: ${item.text}`);
  }
  for (const quest of (state.world?.quests ?? []).filter(item => item.status === 'active')) {
    const step = quest.steps?.find(item => !item.done)?.text;
    for (const id of quest.participantIds ?? []) add(id, 'quest', `${quest.name}${step ? `: ${step}` : ''}`, `moves this matter forward on their own initiative: ${quest.name}${step ? ` (next: ${step})` : ''}`);
  }
  for (const line of offstage) add(line.entityId, 'away', line.text, `shows up or gets in touch, coming from what they were busy with: ${line.text}`);
  // those on stage and those away take turns, so one source does not crowd out the rest
  return ideas.slice(0, 12);
}

/** True when at least `every` replies passed since one carried `flag` in its extra. `every` 0 = never. */
export function cooledDown(chat, index, flag, every) {
  if (!(every > 0)) return false;
  const past = replies(chat, index).slice(0, every - 1);
  return !past.some(({ message }) => message.extra?.[flag]);
}
