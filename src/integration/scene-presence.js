/**
 * Who stays on stage after a reply, and what the chronicler is given to read.
 *
 * A weak model forgets people: it sends a cast without someone who is plainly there. So
 * presence is only changed by evidence:
 *   - whoever was on stage stays by default;
 *   - the scene follows the persona: when she is shown leaving, she and whoever goes along stay on
 *     stage, and those left behind come off it;
 *   - leaving takes the chronicler's quote, and the quote must really be in the text;
 *   - whoever no reply has named twice running comes off quietly: a passer-by seldom «leaves» in words;
 *   - when the scene moves to another place the new cast is trusted, but those named in the text stay;
 *   - what was set by hand while a reply was waiting to be read is not touched by that reading.
 */

/** Quotes shorter than this prove nothing («ушёл» is in too many texts). */
const QUOTE_MIN = 8;

function plain(value) {
  return String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}…]+/gu, ' ').trim();
}

/** The quote is in the text; punctuation, case and «…» cuts do not count. */
export function quoteInText(quote, text) {
  const parts = plain(String(quote ?? '').replace(/\.{3}/g, '…')).split('…').map(part => part.trim()).filter(Boolean);
  if (!parts.some(part => part.length >= QUOTE_MIN)) return false;
  const source = ` ${plain(text).replace(/…/g, ' ').replace(/ +/g, ' ')} `;
  return parts.every(part => source.includes(part));
}

const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whom the text calls by name or another name. Whole words with a short Russian ending, and a
 * capitalised name only where the text capitalises it («Ран», not «рано»). A name two
 * characters share names nobody.
 */
export function namedInText(entities, text) {
  const source = String(text ?? '').replace(/ё/g, 'е').replace(/Ё/g, 'Е');
  const owners = new Map();
  for (const entity of Object.values(entities ?? {})) {
    for (const value of new Set([entity.name, ...(entity.aliases ?? [])])) {
      const name = String(value ?? '').trim().replace(/ё/g, 'е').replace(/Ё/g, 'Е');
      if (name.length < 3) continue;
      const key = name.toLocaleLowerCase('ru-RU');
      if (!owners.has(key)) owners.set(key, { name, ids: new Set() });
      owners.get(key).ids.add(entity.id);
    }
  }
  const found = new Set();
  for (const { name, ids } of owners.values()) {
    if (ids.size > 1) continue;
    const stem = name.length >= 6 ? name.slice(0, -2) : name.length >= 4 ? name.slice(0, -1) : name;
    const pattern = new RegExp(`(?<![\\p{L}])${escapePattern(stem)}\\p{L}{0,3}(?![\\p{L}])`, 'giu');
    const capital = name[0] !== name[0].toLocaleLowerCase('ru-RU');
    for (const match of source.matchAll(pattern)) {
      if (capital && match[0][0] === match[0][0].toLocaleLowerCase('ru-RU')) continue;
      found.add([...ids][0]);
      break;
    }
  }
  return found;
}

/** Two descriptions of a place that are plainly different ones («гараж» and «гараж Тосвы» are one). */
export function placeChanged(before, after) {
  const left = plain(before);
  const right = plain(after);
  return Boolean(left && right) && !left.includes(right) && !right.includes(left);
}

/**
 * The cast after a reply.
 * before: IDs on stage before it; listed: the chronicler's full cast or null; entered: IDs;
 * left: [{ id, quote }]; moved: the scene changed place; named: IDs the text names;
 * pins: Map id → present, set by hand and not to be touched; follow: the persona's own post was read,
 * so the scene is where she is.
 * → { presentIds, came, left: [{ entityId, quote }], doubts: [IDs the model wanted off without proof] }
 */
export function decidePresence({ before = [], listed = null, entered = [], left = [], text = '', moved = false, named = new Set(), pins = new Map(), personaId = '', follow = false, quiet = new Set() }) {
  const was = new Set(before);
  const next = new Set([...before, ...(listed ?? []), ...entered]);
  const gone = new Map();
  const doubts = new Set();
  // «Zoro dragged Diego out of the galley» read as «both left»: the action went with them.
  const exit = follow && personaId ? left.find(item => item.id === personaId && quoteInText(item.quote, text)) : null;
  const along = new Set(exit ? left.filter(item => item.id === personaId
    || (plain(item.quote) === plain(exit.quote) && named.has(item.id))).map(item => item.id) : []);
  for (const { id, quote } of left) {
    if (along.has(id)) next.add(id);
    else if (quoteInText(quote, text)) {
      next.delete(id);
      if (was.has(id)) gone.set(id, String(quote).trim());
    } else if (was.has(id)) doubts.add(id);
    // came and «left» without proof: not on stage, as the model says
    else next.delete(id);
  }
  if (exit) {
    next.add(personaId);
    const came = new Set(entered);
    for (const id of before) {
      if (!next.has(id) || along.has(id) || came.has(id)) continue;
      if (named.has(id)) { doubts.add(id); continue; }
      next.delete(id);
      doubts.delete(id);
      gone.set(id, String(exit.quote).trim());
    }
  } else if (moved && listed) {
    const stays = new Set([...listed, ...entered]);
    for (const id of before) {
      if (stays.has(id) || gone.has(id) || id === personaId) continue;
      if (named.has(id)) { doubts.add(id); continue; }
      next.delete(id);
      doubts.delete(id);
      gone.set(id, '');
    }
  }
  // Faded out: named neither now nor in the reply before. The last one beside the persona stays (a tête-à-tête goes on as «он»).
  for (const id of quiet) {
    if (!was.has(id) || !next.has(id) || id === personaId || entered.includes(id)) continue;
    if ([...next].filter(other => other !== personaId).length < 2) break;
    next.delete(id);
    doubts.delete(id);
    gone.set(id, '');
  }
  for (const [id, present] of pins) {
    if (present) next.add(id); else next.delete(id);
    gone.delete(id);
    doubts.delete(id);
  }
  return {
    presentIds: [...next].sort(),
    came: [...next].filter(id => !was.has(id) && !pins.has(id)).sort(),
    left: [...gone].map(([entityId, quote]) => ({ entityId, quote })),
    doubts: [...doubts].filter(id => next.has(id)),
  };
}

/**
 * Who of the cast has faded out: not named in the text just read nor in the one before. Put on stage by hand stays; so
 * does one the text could never name (no name written in Cyrillic while the text is Russian).
 * → Set of IDs.
 */
export function fadedOut(state, present, text, textBefore) {
  if (!String(textBefore ?? '').trim()) return new Set();
  const named = namedInText(state.entities, `${textBefore}\n${text}`);
  return new Set(present.filter(id => {
    const entity = state.entities?.[id];
    if (!entity || named.has(id) || state.ui?.sceneHand?.[id]?.present === true) return false;
    return [entity.name, ...(entity.aliases ?? [])].some(name => /\p{Script=Cyrillic}{3}/u.test(String(name ?? '')));
  }));
}

/** Hand marks that outweigh the reading of the post `messageIndex`: Map id → present. */
export function handPins(state, messageIndex) {
  const pins = new Map();
  if (messageIndex == null) return pins;
  for (const [id, mark] of Object.entries(state.ui?.sceneHand ?? {})) {
    if (state.entities?.[id] && Number(mark?.at) >= Number(messageIndex)) pins.set(id, mark.present === true);
  }
  return pins;
}

/** `ui` with the hand marks of what changed between two casts, made while the chat ended at post `at`. */
export function withHandMarks(ui, before, after, at) {
  const was = new Set(before);
  const is = new Set(after);
  const marks = { ...(ui?.sceneHand ?? {}) };
  for (const id of new Set([...before, ...after])) if (was.has(id) !== is.has(id)) marks[id] = { present: is.has(id), at };
  return { ...(ui ?? {}), sceneHand: marks };
}

/**
 * The persona worn before is no longer a hero of the scene: she is taken off it once, when she stops being the persona.
 * Brought back by hand afterwards, she stays (`ui.formerOff` remembers who has been taken off).
 * → null when there is nothing to do, else { presentIds, ui } (the cast to set; the ui with the marks).
 */
export function releaseFormerPersonas(ui, present, at) {
  const persona = ui?.personaId ?? '';
  const former = (ui?.formerPersonas ?? []).filter(id => id !== persona);
  const handled = ui?.formerOff ?? [];
  if (former.length === handled.length && former.every(id => handled.includes(id))) return null;
  const take = new Set(former.filter(id => !handled.includes(id) && present.includes(id)));
  const next = present.filter(id => !take.has(id));
  const marked = withHandMarks(ui, present, next, at);
  // the one who is the persona again does not keep the mark «not on stage»
  if (handled.includes(persona) && marked.sceneHand[persona]?.present === false) delete marked.sceneHand[persona];
  if (former.length) marked.formerOff = former;
  else delete marked.formerOff;
  return { presentIds: next, ui: marked };
}

/**
 * Did the persona worn before take part in this chat: a post written as her, a line to or from her, a memory, an
 * event, something learned, a card attached, or put on stage by hand. Merely having been worn for a moment when the
 * chat was opened is not it, and neither are the secrets of her own card (they come and go with the persona).
 */
export function formerHasHistory(state, id, chat) {
  const entity = state.entities?.[id];
  if (!entity) return false;
  const names = new Set([entity.name, ...(entity.aliases ?? [])].map(plain).filter(Boolean));
  const wrote = (chat ?? []).some(message => {
    if (!message?.is_user) return false;
    if (names.has(plain(message.name))) return true;
    let picture = String(message.force_avatar ?? '');
    try { picture = decodeURIComponent(picture); } catch { /* the name as it is */ }
    return Boolean(entity.sourceId) && picture.includes(entity.sourceId);
  });
  const told = item => (item.participantIds ?? []).includes(id) || (item.knownBy ?? []).includes(id);
  return wrote
    || Object.values(state.relationships ?? {}).some(relation => relation.from === id || relation.to === id)
    || ['memories', 'tensions'].some(key => (state.records?.[key] ?? []).some(told))
    || (state.knowledge?.events ?? []).some(event => !event.personaRecord && (event.witnessIds ?? []).includes(id))
    || (state.knowledge?.learned ?? []).some(item => item.entityId === id)
    || Object.values(state.ui?.cards ?? {}).includes(id)
    || state.ui?.sceneHand?.[id]?.present === true;
}

/** After posts were deleted: a mark never reaches further than the last post that is left. */
export function trimHandMarks(ui, lastIndex) {
  const marks = Object.entries(ui?.sceneHand ?? {});
  if (!marks.some(([, mark]) => mark.at > lastIndex)) return ui;
  return { ...ui, sceneHand: Object.fromEntries(marks.map(([id, mark]) => [id, { ...mark, at: Math.min(mark.at, lastIndex) }])) };
}

export const PLAYER_HEAD = '[ПОСТ ИГРОКА';
const REPLY_HEAD = '[ОТВЕТ РАССКАЗЧИКА]';

/** What the analyzers are told when the text carries the player's posts too. */
export const PLAYER_POSTS_NOTE = `The text below holds the player's post(s), marked ${PLAYER_HEAD} …], followed by the narrator's reply, marked ${REPLY_HEAD}. Read all of it as one continuous scene: what happens or is said in the player's posts counts as much as the reply (relationship changes, memories, tensions, events, who learns what, who is present, clothes, things, time, place). A moment told in both counts once. States (cast, time, place, clothes) are those at the END of the reply. "slips" and "leaks" are judged ONLY in the narrator's reply.`;

/**
 * The reply together with the player's posts since the previous reply.
 * → { text, posts }: `posts` is how many were added (0 → the text is returned as it was).
 */
export function withPlayerPosts(chat, index, replyText) {
  const posts = [];
  for (let at = index - 1; at >= 0; at -= 1) {
    const message = chat?.[at];
    if (!message) break;
    if (message.is_system) continue; // hidden or a note of the tavern
    if (!message.is_user) break;
    const text = String(message.mes ?? '').trim();
    if (text) posts.unshift(`${PLAYER_HEAD} — ${message.name || 'игрок'}]\n${text}`);
  }
  if (!posts.length) return { text: replyText, posts: 0 };
  return { text: [...posts, `${REPLY_HEAD}\n${replyText}`].join('\n\n'), posts: posts.length };
}

/** The narrator's reply before post `index`, with the player's posts it answered; '' when there is none. */
export function previousReading(chat, index) {
  for (let at = index - 1; at >= 0; at -= 1) {
    const message = chat?.[at];
    if (!message || message.is_system || message.is_user) continue;
    return withPlayerPosts(chat, at, String(message.mes ?? '')).text;
  }
  return '';
}

/** The reply that answered the player's post `index`: its number, or -1. */
export function replyAfter(chat, index) {
  for (let at = index + 1; at < (chat?.length ?? 0); at += 1) {
    const message = chat[at];
    if (!message || message.is_system || message.is_user) continue;
    return at;
  }
  return -1;
}
