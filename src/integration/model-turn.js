/**
 * Gemini refuses a request that ends with the model's own turn («Requests ending with a model turn are not supported», 400).
 * That is what a reply without a post looks like: after the last answer stand only system messages (the directions, the end of
 * the preset), and Google takes those out of the conversation. So the tail is handed over as the user's turn instead.
 */

export const NO_POST_NOTE = '[No new post this turn: continue the story.]';

/**
 * Changes the request in place, right before it is sent (CHAT_COMPLETION_SETTINGS_READY).
 * → true when something had to be changed.
 */
export function closeModelTurn(request) {
  const messages = request?.messages;
  if (!Array.isArray(messages) || !/gemini/i.test(String(request.model ?? ''))) return false;
  const last = messages.findLastIndex(message => message?.role !== 'system');
  if (last < 0 || messages[last].role !== 'assistant') return false;
  const tail = messages.slice(last + 1);
  if (tail.length) messages.splice(last + 1, tail.length, ...tail.map(message => ({ ...message, role: 'user' })));
  else messages.push({ role: 'user', content: NO_POST_NOTE });
  return true;
}
