/**
 * What a swipe or a regeneration means for what was written down from replies. Pure: no DOM, no SillyTavern.
 */
import { rollbackMessage, rollbackTransaction } from './operations.js';

/**
 * SillyTavern tells of a swipe to a new variant before it starts to write it: the message still holds the text of the
 * previous one, only the number of the swipe is already past the last.
 */
export function awaitsNewSwipe(message) {
  return Array.isArray(message?.swipes) && Number(message.swipe_id) >= message.swipes.length;
}

/** What is written down from the reply `index` already comes from exactly this text (`transactionId` of its reading). */
export function alreadyRead(state, transactionId) {
  return (state?.operations ?? []).some(operation => operation.transactionId === transactionId);
}

/** Something is written down from another text of the reply `index`: a variant that is not on screen any more. */
export function readOfAnotherText(state, index, transactionId) {
  const prefix = `message:${index}:`;
  return (state?.operations ?? []).some(operation => operation.messageId === String(index)
    && String(operation.transactionId ?? '').startsWith(prefix) && operation.transactionId !== transactionId);
}

/**
 * The story as it stood before the reply that is being written anew (a swipe: the last reply of the chat; a
 * regeneration: the reply already taken out of it). → the same state when nothing of it is written down.
 */
export function stateBeforeRedone(state, chat) {
  const last = (chat?.length ?? 0) - 1;
  if (last < 0) return state;
  const from = chat[last].is_user || chat[last].is_system ? last + 1 : last;
  const ids = new Set((state?.operations ?? []).filter(operation => operation.messageId && operation.messageIndex >= from).map(operation => operation.messageId));
  return [...ids].reduce((next, id) => rollbackMessage(next, id), state);
}

/**
 * Forget what the earlier attempts (swipes, regenerations, edited texts) left behind: the changes written down from a text
 * of a reply that is not on screen any more, and the notes kept inside the other swipes. The scene, the frame, the plans,
 * the records she made by hand and everything of the replies as they stand now are not touched. Pure but for the chat
 * notes, which are removed in place; returns the new story and what was cleared.
 */
export function forgetOldAttempts(state, chat, { noteKey = 'kulisyV1', extraKeys = ['kulisyWhere'] } = {}) {
  const stale = new Set();
  for (const operation of state?.operations ?? []) {
    const match = /^message:(\d+):/.exec(String(operation.transactionId ?? ''));
    if (!match) continue;
    const message = chat?.[Number(match[1])];
    if (!message || message.extra?.[noteKey]?.transactionId !== operation.transactionId) stale.add(operation.transactionId);
  }
  let next = state;
  for (const transactionId of stale) next = rollbackTransaction(next, transactionId);
  let notes = 0;
  for (const message of chat ?? []) {
    (message?.swipe_info ?? []).forEach((info, index) => {
      if (index === message.swipe_id || !info?.extra) return;
      for (const key of [noteKey, ...extraKeys]) if (key in info.extra) { delete info.extra[key]; notes += 1; }
    });
  }
  return { state: next, attempts: stale.size, notes };
}
