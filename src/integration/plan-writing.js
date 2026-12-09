/**
 * The words around a house plan, by the helper model:
 *   proposeRooms — a wish («двухэтажный дом на восемь жильцов») → the rooms with their places, ready for core/house-plan.js buildPlan;
 *   writeRooms   — descriptions for the cards of rooms that have none, agreeing with where each room stands on the plan;
 *   checkRooms   — where the written cards say something the plan does not show, with a corrected phrase.
 * Nothing is saved here.
 */
import { parseModelObject, requestStructured } from './analyzer.js';

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const prose = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const objectOf = raw => (typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw));

const IDEA = `You invent the rooms of a house for a roleplay floor plan from a wish. Output ONLY valid JSON:
{"rooms":[{"name":"Прихожая","floor":1,"order":1,"side":"left","size":"small"}]}
- name: short, in Russian. floor: 1, 2, 3; -1 a cellar; 0 outside. order: place on the way from the entrance (from the stairs upstairs). side: "left" or "right" of the corridor. size: "small", "medium" or "large".
- 4 to 30 rooms, only what the wish and common sense call for. No corridors and no stairs: they are drawn by themselves.`;

export function parseRooms(raw) {
  const rooms = (Array.isArray(objectOf(raw).rooms) ? objectOf(raw).rooms : []).map((item, index) => ({
    id: `idea-${Date.now().toString(36)}-${index}`, name: clip(item?.name, 80),
    level: Math.max(-3, Math.min(20, Math.round(Number(item?.floor)))), order: Number(item?.order) || index + 1,
    ...(['left', 'right'].includes(item?.side) ? { side: item.side } : {}), ...(['small', 'medium', 'large'].includes(item?.size) ? { size: item.size } : {}),
  })).filter(room => room.name && Number.isFinite(room.level)).slice(0, 40);
  if (rooms.length < 3) throw new SyntaxError('Модель предложила меньше трёх комнат.');
  return rooms;
}

export async function proposeRooms(context, { wish, house }) {
  if (!clip(wish, 1000)) throw new Error('Напишите, какой дом нужен: например «двухэтажный дом на восемь жильцов, гараж справа».');
  return requestStructured(context, {
    prompt: [{ role: 'system', content: IDEA }, { role: 'user', content: `House: ${clip(house.name, 120)}\n${clip(house.text, 1500)}\nWish: ${clip(wish, 1000)}\n\nReturn JSON only.` }],
    trimNames: false, busyLabel: 'план дома: придумываю комнаты…',
  }, parseRooms);
}

const WRITE = `You write the cards of the rooms of one house for a roleplay encyclopedia. You get the plan of the house in words: where every room stands, which door it is, what is behind its walls and across the corridor. For EVERY room of the list write:
- essence: one or two sentences, what this room is.
- text: a concrete description of 60-120 words: furniture and things with their places in the room, light, smell, sounds, whose it is. Everything about where the room is must agree with the plan; invent no neighbours and no doors the plan does not have.
Write in the language of the house card. Output ONLY valid JSON: {"rooms":[{"n":1,"essence":"…","text":"…"}]}`;

export function parseCards(raw, count) {
  const out = (Array.isArray(objectOf(raw).rooms) ? objectOf(raw).rooms : []).map(item => ({ index: Math.round(Number(item?.n)) - 1, essence: prose(item?.essence, 600), text: prose(item?.text, 4000) }))
    .filter(item => item.index >= 0 && item.index < count && (item.essence || item.text));
  if (!out.length) throw new SyntaxError('Модель не прислала ни одного описания.');
  return out;
}

// the furniture put on the plan is told to the story model by itself: a card must not repeat where it stands
const WRITE_FURNISHED = '\nSome rooms have their furniture listed under «Furniture»: it is already told to the story separately. For those rooms do NOT say where anything stands; write the light, smell, sounds, finish, condition, mood and whose the room is, and invent nothing that argues with the list.';
const CHECK_FURNISHED = '\nThe list under «Furniture» is part of the plan: a phrase that puts one of those things elsewhere is a contradiction too.';
const furnitureBlock = furniture => (furniture ? `\n\nFurniture:\n${prose(furniture, 6000)}` : '');

/** rooms: [{ name }] → [{ index, essence, text }]; asked eight at a time. furniture: what stands on the plan, in words. */
export async function writeRooms(context, { house, plan, rooms, furniture = '' }) {
  const out = [];
  for (let start = 0; start < rooms.length; start += 8) {
    const part = rooms.slice(start, start + 8);
    const found = await requestStructured(context, {
      prompt: [{ role: 'system', content: furniture ? WRITE + WRITE_FURNISHED : WRITE }, { role: 'user', content: `House: ${clip(house.name, 120)}\n${clip(house.text, 2500)}\n\nPlan:\n${prose(plan, 8000)}${furnitureBlock(furniture)}\n\nRooms to write:\n${part.map((room, index) => `${index + 1}. ${clip(room.name, 120)}`).join('\n')}\n\nReturn JSON only.` }],
      trimNames: false, busyLabel: 'план дома: пишу карточки комнат…',
    }, raw => parseCards(raw, part.length));
    out.push(...found.map(item => ({ ...item, index: item.index + start })));
  }
  return out;
}

const CHECK = `You compare the written cards of the rooms of a house with its floor plan. The plan is the truth. Find every phrase of a card that says WHERE something is (floor, neighbours, opposite, near the entrance or the garage, a door, a shared space) and contradicts the plan. For each give:
- n: the number of the room card.
- quote: the contradicting phrase copied EXACTLY from that card, character for character.
- problem: in Russian, short: what the card says and what the plan shows.
- fix: the same phrase rewritten to agree with the plan, in the language of the card.
Report only real contradictions, not missing details. Output ONLY valid JSON: {"issues":[{"n":1,"quote":"…","problem":"…","fix":"…"}]} (an empty list when all agrees).`;

const CHECK_TOWN = CHECK.replace('the written cards of the rooms of a house with its floor plan. The plan is the truth.', 'the written cards of the places of a settlement with its map. The map is the truth.')
  .replace('(floor, neighbours, opposite, near the entrance or the garage, a door, a shared space)', '(the side of the settlement, the centre or the outskirts, by the sea or the lake, neighbours, how far)').replace('the number of the room card', 'the number of the card').replaceAll('the plan', 'the map');

export function parseIssues(raw, rooms) {
  const data = objectOf(raw);
  if (!Array.isArray(data.issues)) throw new SyntaxError('Модель не прислала список расхождений.');
  return data.issues.map(item => ({ index: Math.round(Number(item?.n)) - 1, quote: prose(item?.quote, 600), problem: clip(item?.problem, 400), fix: prose(item?.fix, 600) }))
    .filter(item => rooms[item.index] && item.quote && item.problem).slice(0, 60);
}

/** rooms: [{ name, text }] → [{ index, quote, problem, fix }]. */
export async function checkRooms(context, { plan, rooms, town = false, furniture = '' }) {
  const cards = rooms.map((room, index) => `### ${index + 1}. ${clip(room.name, 120)}\n${prose(room.text, 2000)}`).join('\n\n');
  return requestStructured(context, {
    prompt: [{ role: 'system', content: town ? CHECK_TOWN : furniture ? CHECK + CHECK_FURNISHED : CHECK }, { role: 'user', content: `${town ? 'Map' : 'Plan'}:\n${prose(plan, 8000)}${furnitureBlock(furniture)}\n\nCards:\n${cards}\n\nReturn JSON only.` }],
    trimNames: false, busyLabel: town ? 'карта: сверяю карточки…' : 'план дома: сверяю карточки…',
  }, raw => parseIssues(raw, rooms));
}
