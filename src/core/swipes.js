/**
 * What a swipe or a regeneration means for what was written down from replies. Pure: no DOM, no SillyTavern.
 */
import { rollbackMessage } from './operations.js';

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
