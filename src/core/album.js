/**
 * «Альбом»: funny and dear moments from all chats, kept in the extension settings (not in a chat), so a deleted chat takes nothing away.
 *
 * item = { id, text?, image?, caption?, chatId?, chat?, speaker?, when?, cast?, added? }
 *   text    — the words selected in a message (or written by hand);
 *   image   — a stored picture path (a screenshot, a photo);
 *   caption — the user's own line under it;
 *   chatId  — the chat it came from (its file name), chat — the name shown (the character or the group);
 *   speaker, when, cast — who said it, the story time and place, who was on stage;
 *   added   — the real date it was kept, YYYY-MM-DD.
 * An item has a text or a picture, or both.
 *
 * Pure: no DOM, no SillyTavern.
 */

export const ALBUM_LIMITS = Object.freeze({ items: 2000, text: 1500, caption: 400, label: 120, cast: 12 });

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const keepLines = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);

function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const text = keepLines(raw.text, ALBUM_LIMITS.text);
  const image = typeof raw.image === 'string' ? raw.image.trim().slice(0, 600) : '';
  if (!text && !image) return null;
  const item = { id: raw.id.trim().slice(0, 80) };
  if (text) item.text = text;
  if (image) item.image = image;
  for (const key of ['caption']) { const value = keepLines(raw[key], ALBUM_LIMITS.caption); if (value) item[key] = value; }
  for (const key of ['chatId', 'chat', 'speaker', 'when']) { const value = clip(raw[key], ALBUM_LIMITS.label); if (value) item[key] = value; }
  const cast = (Array.isArray(raw.cast) ? raw.cast : []).map(name => clip(name, 60)).filter(Boolean).slice(0, ALBUM_LIMITS.cast);
  if (cast.length) item.cast = cast;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.added ?? '')) item.added = raw.added;
  return item;
}

/** Any stored value → the list of moments, oldest first; the doubles of an ID are dropped. */
export function normalizeAlbumBook(raw) {
  const seen = new Set();
  const items = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const item = cleanItem(entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return items.slice(-ALBUM_LIMITS.items);
}

const sameText = (left, right) => clip(left, ALBUM_LIMITS.text).toLowerCase() === clip(right, ALBUM_LIMITS.text).toLowerCase();

/** Put a moment in; the same words from the same chat are refused. */
export function addToAlbum(book, item) {
  const list = normalizeAlbumBook(book);
  const clean = cleanItem(item);
  if (!clean) throw new Error('Нечего сохранить: выделите текст в сообщении или выберите картинку.');
  if (clean.text && !clean.image && list.some(old => old.text && sameText(old.text, clean.text) && (old.chatId ?? '') === (clean.chatId ?? ''))) throw new Error('Этот момент уже в альбоме.');
  return normalizeAlbumBook([...list, clean]);
}

/** Change the caption or the words of a moment. */
export function updateAlbumItem(book, id, patch = {}) {
  return normalizeAlbumBook(book).flatMap(item => {
    if (item.id !== id) return [item];
    const next = { ...item };
    if ('caption' in patch) next.caption = patch.caption;
    if ('text' in patch) next.text = patch.text;
    const clean = cleanItem(next);
    return clean ? [clean] : [];
  });
}

export function removeFromAlbum(book, id) {
  return normalizeAlbumBook(book).filter(item => item.id !== id);
}

/**
 * The moments a chat kept in its own album before the album became one for all chats: they move into the book, marked with the chat.
 * → { book, moved } (moved = how many came in; the ones already there are not doubled).
 */
export function mergeChatAlbum(book, chatAlbum, { chatId = '', chat = '' } = {}) {
  let list = normalizeAlbumBook(book);
  let moved = 0;
  for (const old of Array.isArray(chatAlbum) ? chatAlbum : []) {
    if (!old || typeof old.text !== 'string' || !old.text.trim()) continue;
    if (list.some(item => item.text && sameText(item.text, old.text) && (item.chatId ?? '') === chatId)) continue;
    const id = `${chatId || 'chat'}:${String(old.id ?? moved)}`.slice(0, 80);
    if (list.some(item => item.id === id)) continue;
    list = normalizeAlbumBook([...list, { id, text: old.text, speaker: old.speaker, when: old.when, cast: old.cast, chatId, chat }]);
    moved += 1;
  }
  return { book: list, moved };
}

/** The moments that hold the words (in the text, the caption, the chat, who said it); with a chat, only that chat's. Newest first. */
export function findInAlbum(book, { query = '', chatId = '' } = {}) {
  const needle = String(query ?? '').toLocaleLowerCase('ru-RU').trim();
  return normalizeAlbumBook(book).reverse().filter(item => (!chatId || item.chatId === chatId)
    && (!needle || [item.text, item.caption, item.chat, item.speaker, item.when, ...(item.cast ?? [])].join(' ').toLocaleLowerCase('ru-RU').includes(needle)));
}

/** The chats the moments came from: [{ chatId, chat, count }], the fullest first. */
export function albumChats(book) {
  const found = new Map();
  for (const item of normalizeAlbumBook(book)) {
    if (!item.chatId) continue;
    const old = found.get(item.chatId);
    found.set(item.chatId, { chatId: item.chatId, chat: item.chat || old?.chat || item.chatId, count: (old?.count ?? 0) + 1 });
  }
  return [...found.values()].sort((left, right) => right.count - left.count);
}
