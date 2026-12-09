/**
 * What the story still remembers:
 *   deals    — agreements and promises between characters, open until kept, broken or called off;
 *   echoes   — deeds whose consequences are still ahead;
 *   rumors   — what people say, how true it is and who talks;
 *   firsts   — the first times of a story (their anniversaries go to the calendar).
 *
 * The chronicler writes them into the note of each reply (message.extra[noteKey].ledger), so a swipe or
 * a deletion takes them back by itself. The lists are folded from the notes; what the user changed by
 * hand lives in `hand` (state.ui.ledger): { added: [item], status: { id: status } }.
 *
 * Pure: no DOM, no SillyTavern.
 */

export const LEDGER_LIMITS = Object.freeze({ text: 220, short: 80, perReply: { deals: 3, echoes: 3, rumors: 1, firsts: 2 }, sent: { deals: 6, echoes: 5, rumors: 5 }, added: 100 });
export const LEDGER_KINDS = Object.freeze(['deals', 'echoes', 'rumors', 'firsts']);
export const TRUTHS = Object.freeze({ true: 'правда', distorted: 'переврано', false: 'враки' });
const DEAL_END = new Set(['kept', 'broken', 'cancelled']);

const clip = (value, max = LEDGER_LIMITS.text) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};
const list = value => (Array.isArray(value) ? value : []);
const ids = value => [...new Set(list(value).filter(id => typeof id === 'string').map(id => id.trim().slice(0, 200)).filter(Boolean))].slice(0, 12);

export function ledgerConfig(raw) {
  const every = Math.round(Number(raw?.rumorEvery ?? 8));
  return {
    deals: raw?.deals !== false, echoes: raw?.echoes !== false, rumors: raw?.rumors !== false,
    firsts: raw?.firsts !== false,
    rumorEvery: Number.isFinite(every) ? Math.max(0, Math.min(99, every)) : 8,
  };
}

/** The same thing said the same way gets the same ID, so reading a reply again keeps what was marked by hand. */
export function itemId(kind, text) {
  let hash = 2166136261;
  for (const char of String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${kind}-${(hash >>> 0).toString(36)}`;
}

function cleanItem(kind, raw) {
  const text = clip(raw?.text);
  if (!text) return null;
  const item = { who: ids(raw.who), text };
  if (kind === 'deals' && clip(raw.due, LEDGER_LIMITS.short)) item.due = clip(raw.due, LEDGER_LIMITS.short);
  if (kind === 'rumors') {
    if (clip(raw.where, LEDGER_LIMITS.short)) item.where = clip(raw.where, LEDGER_LIMITS.short);
    item.truth = Object.hasOwn(TRUTHS, String(raw.truth)) ? String(raw.truth) : 'distorted';
  }
  if (kind === 'firsts' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date ?? '')) item.date = raw.date;
  return item;
}

/** The ledger part of the chronicler's "world" answer; null when it says nothing. */
export function parseLedger(source) {
  const result = {};
  for (const kind of LEDGER_KINDS) {
    const items = list(source?.[kind]).map(item => cleanItem(kind, item)).filter(Boolean).slice(0, LEDGER_LIMITS.perReply[kind]);
    if (items.length) result[kind] = items;
  }
  const dealsDone = list(source?.dealsDone).filter(item => typeof item?.id === 'string' && DEAL_END.has(item.status)).map(item => ({ id: item.id.trim(), status: item.status })).slice(0, 12);
  if (dealsDone.length) result.dealsDone = dealsDone;
  for (const key of ['echoesDone', 'rumorsGone']) {
    const found = ids(list(source?.[key]).map(item => (typeof item === 'string' ? item : item?.id)));
    if (found.length) result[key] = found;
  }
  return Object.keys(result).length ? result : null;
}

/** Names the chronicler used → registered IDs; whoever is unknown is dropped. */
export function resolveLedger(ledger, resolve) {
  if (!ledger) return null;
  const result = { ...ledger };
  for (const kind of LEDGER_KINDS) {
    if (result[kind]) result[kind] = result[kind].map(item => ({ ...item, who: item.who.map(resolve).filter(Boolean) }));
  }
  return result;
}

/**
 * What goes into the note of a reply: IDs given, switched-off kinds dropped, a new rumour only when
 * its turn has come. `date`: the story date of this reply (for the first times). null when nothing is left.
 */
export function ledgerNote(ledger, { config = ledgerConfig(), allowRumor = true, date = '' } = {}) {
  if (!ledger) return null;
  const note = {};
  for (const kind of LEDGER_KINDS) {
    if (!config[kind] || !ledger[kind]?.length || (kind === 'rumors' && !allowRumor)) continue;
    note[kind] = ledger[kind].map(item => ({ id: itemId(kind, item.text), ...item, ...(kind === 'firsts' && date ? { date } : {}) }));
  }
  if (config.deals && ledger.dealsDone) note.dealsDone = ledger.dealsDone;
  if (config.echoes && ledger.echoesDone) note.echoesDone = ledger.echoesDone;
  if (config.rumors && ledger.rumorsGone) note.rumorsGone = ledger.rumorsGone;
  return Object.keys(note).length ? note : null;
}

/** Replies below `before`, oldest first: [{ index, ledger }]. */
function replyNotes(chat, noteKey, before) {
  const result = [];
  const end = Math.min(before ?? Infinity, chat?.length ?? 0);
  for (let index = 0; index < end; index += 1) {
    const message = chat[index];
    if (message && !message.is_user && !message.is_system) result.push({ index, ledger: message.extra?.[noteKey]?.ledger ?? null });
  }
  return result;
}

export function normalizeHand(raw) {
  const added = list(raw?.added).flatMap(entry => {
    const item = LEDGER_KINDS.includes(entry?.kind) ? cleanItem(entry.kind, entry) : null;
    return item && typeof entry.id === 'string' ? [{ id: entry.id, kind: entry.kind, ...item }] : [];
  }).slice(-LEDGER_LIMITS.added);
  const status = Object.fromEntries(Object.entries(raw?.status ?? {}).filter(([, value]) => typeof value === 'string').slice(-500));
  return { added, status };
}

/** { deals, echoes, rumors, firsts }, oldest first, each item with its status; the removed ones are not there. */
export function foldLedger(chat, noteKey, hand, before) {
  const maps = Object.fromEntries(LEDGER_KINDS.map(kind => [kind, new Map()]));
  const put = (kind, item, index) => { if (!maps[kind].has(item.id)) maps[kind].set(item.id, { ...item, status: 'open', ...(index != null ? { index } : {}) }); };
  const end = (kind, id, status) => { const item = maps[kind].get(id); if (item) item.status = status; };
  for (const { index, ledger } of replyNotes(chat, noteKey, before)) {
    if (!ledger) continue;
    for (const kind of LEDGER_KINDS) for (const item of list(ledger[kind])) if (item?.id) put(kind, item, index);
    for (const item of list(ledger.dealsDone)) end('deals', item.id, item.status);
    for (const id of list(ledger.echoesDone)) end('echoes', id, 'done');
    for (const id of list(ledger.rumorsGone)) end('rumors', id, 'gone');
  }
  const own = normalizeHand(hand);
  for (const { kind, ...item } of own.added) put(kind, item, null);
  return Object.fromEntries(LEDGER_KINDS.map(kind => [kind, [...maps[kind].values()]
    .map(item => (own.status[item.id] ? { ...item, status: own.status[item.id] } : item))
    .filter(item => item.status !== 'removed')]));
}

/** May the reply at `index` bring a new rumour: none was born in the `every - 1` replies before it. */
export function rumorAllowed(chat, noteKey, index, every) {
  if (!(every > 0)) return false;
  return !replyNotes(chat, noteKey, index).reverse().slice(0, every - 1).some(({ ledger }) => ledger?.rumors?.length);
}

/** Is the coming reply one where the narrator may let a rumour surface: one in every `every`. */
export function rumorTurn(chat, noteKey, every, before) {
  return every > 0 && replyNotes(chat, noteKey, before).length % every === 0;
}

const open = items => items.filter(item => item.status === 'open');

/** What the chronicler is asked, with the open lists. '' when everything is switched off. */
export function ledgerRequest({ lists, config = ledgerConfig(), allowRumor = false, nameOf }) {
  if (!LEDGER_KINDS.some(kind => config[kind])) return '';
  const people = who => (who ?? []).map(id => `${nameOf(id) || id} (${id})`).join(', ') || '—';
  const rows = (title, items, extra = () => '') => (items.length ? [title, ...items.slice(-20).map(item => `- ${item.id} | ${people(item.who)} | ${item.text}${extra(item)}`)] : []);
  const lines = ['STORY LEDGER (put these keys inside "world" too; texts in Russian; only what THIS reply or the posts show; omit a key with nothing to say)'];
  if (config.deals) lines.push(
    ...rows('Open agreements (ID | who | what):', open(lists.deals), item => (item.due ? ` | when: ${item.due}` : '')),
    '- "deals": [{"who":["id","id"],"text":"what was promised or arranged","due":"when, if said"}] — a promise, an agreement, an arrangement made here, everyday ones included ("заберу после пар", "никому не скажу"); never a wish or a threat in the heat of the moment, never one already listed or already a listed quest.',
    '- "dealsDone": [{"id":"listed ID","status":"kept|broken|cancelled"}] — only when shown.');
  if (config.echoes) lines.push(
    ...rows('Consequences still ahead (ID | who | what):', open(lists.echoes)),
    '- "echoes": [{"who":["id"],"text":"what was done and what may yet come of it"}] — a deed whose consequences have NOT played out yet: a skipped duty, a fight in front of witnesses, a lie, unprotected sex, money spent that was needed. Not trifles, not what is already settled.',
    '- "echoesDone": ["listed ID"] — its consequence arrives in this reply.');
  if (config.rumors) lines.push(
    ...rows('Rumours going round (ID | about | what):', open(lists.rumors)),
    allowRumor
      ? '- "rumors": [{"who":["id of whom it is about"],"text":"what people say","where":"who talks","truth":"true|distorted|false"}] — AT MOST ONE, only when people outside the closest circle saw or heard something here that they would talk about. Usually there is none.'
      : '- No new rumours this time: do not return "rumors".',
    '- "rumorsGone": ["listed ID"] — it died down or was disproved.');
  if (config.firsts) lines.push(
    ...(lists.firsts.length ? [`Firsts already recorded: ${lists.firsts.slice(-30).map(item => item.text).join('; ')}`] : []),
    '- "firsts": [{"who":["id","id"],"text":"первый поцелуй"}] — an unmistakable first of their story happening now (first kiss, quarrel, night together, «люблю», moving in). Rare.');
  return lines.join('\n').slice(0, 7000);
}

const involves = (item, here) => !item.who.length || item.who.some(id => here.has(id));

/** What the narrator is told; '' when there is nothing. */
export function ledgerPrompt({ lists, config = ledgerConfig(), present = [], nameOf, surface = false }) {
  const here = new Set(present);
  const names = who => (who ?? []).map(nameOf).filter(Boolean).join(', ');
  // those on stage first, the newest among them
  const pick = (items, limit) => [...open(items)].reverse().sort((a, b) => Number(involves(b, here)) - Number(involves(a, here))).slice(0, limit);
  const blocks = [];
  const deals = config.deals ? pick(lists.deals, LEDGER_LIMITS.sent.deals) : [];
  if (deals.length) blocks.push(`[AGREEMENTS — still open]\n${deals.map(item => `- ${names(item.who) ? `${names(item.who)}: ` : ''}${item.text}${item.due ? ` (when: ${item.due})` : ''}`).join('\n')}\nWhoever gave their word remembers it as their nature allows. When its time comes, the story shows it kept, broken or put off, and it matters to the other.`);
  const echoes = config.echoes ? pick(lists.echoes, LEDGER_LIMITS.sent.echoes) : [];
  if (echoes.length) blocks.push(`[CONSEQUENCES STILL AHEAD — narrator's knowledge]\n${echoes.map(item => `- ${names(item.who) ? `${names(item.who)}: ` : ''}${item.text}`).join('\n')}\nLet one come back when it naturally would, through events and people; never several at once and never forced.`);
  const rumors = config.rumors ? pick(lists.rumors, LEDGER_LIMITS.sent.rumors) : [];
  if (rumors.length) blocks.push(`[RUMOURS — what people say; narrator's knowledge. A character knows one only after plausibly hearing it]\n${rumors.map(item => `- ${names(item.who) ? `about ${names(item.who)}: ` : ''}${item.text}${item.where ? ` (said among: ${item.where})` : ''} [${item.truth === 'true' ? 'true' : item.truth === 'false' ? 'false' : 'distorted'}]`).join('\n')}\n${surface ? 'In this reply at most ONE of them may surface, only if it fits the place and the people.' : 'Do not bring any of them up in this reply unless the player\'s post touches on it.'}`);
  return blocks.join('\n\n');
}

/** The cue of «Пусть аукнется» / «Пусть дойдёт»: a note to the narrator for the next reply. */
export function ledgerCue(kind, item) {
  if (kind === 'echoes') return `In this reply a consequence arrives of what was done earlier: ${item.text}. Bring it in through events or people, believably.`;
  if (kind === 'rumors') return `In this reply this rumour reaches the scene: «${item.text}»${item.where ? ` (said among: ${item.where})` : ''}. Someone brings it, or it is overheard; show how it lands.`;
  return `In this reply this agreement comes due: ${item.text}. Show whether it is kept, broken or put off.`;
}

/** The first times as yearly days of the calendar, from the year after they happened. */
export function firstEvents(firsts, clock, nameOf) {
  return firsts.filter(item => item.date && clock.valid(item.date)).flatMap(item => {
    const next = `${String(Number(item.date.slice(0, 4)) + 1).padStart(4, '0')}${item.date.slice(4)}`;
    if (!clock.valid(next)) return [];
    const who = (item.who ?? []).filter(id => nameOf(id));
    return [{ id: `first:${item.id}`, title: `Годовщина: ${item.text}${who.length ? ` (${who.map(nameOf).join(', ')})` : ''}`.slice(0, 120), date: next, repeat: 'yearly', kind: 'sentimental', intensity: 1, ahead: 1, who }];
  });
}
