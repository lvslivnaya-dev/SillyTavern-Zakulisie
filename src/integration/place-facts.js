/**
 * «Новое из истории»: the model reads the last posts and proposes NEW facts about the places of the scene (what is where, how a room is arranged).
 * Nothing is saved here: the caller shows the proposals and the person answers each («Принять» / «Нет»). One request per press of the button, never on its own.
 */
import { parseFacts } from '../core/worlds-facts.js';
import { parseModelObject, requestStructured } from './analyzer.js';

const SYSTEM = `You read the last posts of a roleplay and find NEW FACTS about the physical places from the list: what is where, how a place is arranged (which side, how far, what is at the end of what), its size, doors and windows, what a room contains, how it looks, smells or sounds when that belongs to the place itself.
Output ONLY valid JSON: {"facts":[{"id":"<id from the list>","fact":"one short Russian sentence"}]}
- Take only what the posts STATE. Never invent, never guess, never generalise.
- Skip feelings, plot events, what people do or say, the weather, the time, who is present.
- Skip a fact that is already known (the list shows what each place already says) and a fact that repeats another one of yours.
- A fact belongs to the place it is about (the bathroom's position belongs to the bathroom, the layout of the corridor belongs to the corridor); use the id of that place.
- Write facts in Russian, plain and short: «Ванная в самом конце коридора, дверь слева». At most 10 facts. If there is nothing new: {"facts":[]}.
Return JSON only.`;

/**
 * context: the SillyTavern context with generateRaw (the auxiliary connection); messages: the last posts, oldest first;
 * places: [{ id, name, type, known }] (core/worlds-facts.js placesForFacts). → [{ entryId, fact }]. Throws when the model answers twice with something unreadable.
 */
export async function findPlaceFacts(context, { messages, places }) {
  if (!places?.length || !messages?.length) return [];
  const list = places.map(place => JSON.stringify({ id: place.id, name: place.name, known: place.known || '' })).join('\n');
  const posts = messages.map((text, index) => `[${index + 1}] ${String(text).slice(0, 2500)}`).join('\n\n');
  return requestStructured(context, {
    prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Places:\n${list}\n\nLast posts:\n${posts}\n\nReturn JSON only.` }],
    trimNames: false,
    busyLabel: 'ищу факты о местах…',
  }, raw => parseFacts(typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw), places.map(place => place.id)));
}
