/**
 * «По описаниям»: the helper model reads the cards of the rooms and says where each stands: its floor, its place on the way from
 * the entrance, its size and its neighbours. The plan itself is drawn by core/house-plan.js. Nothing is saved here.
 */
import { cleanStyle } from '../core/town-style.js';
import { parseModelObject, requestStructured } from './analyzer.js';

const SYSTEM = `You work out the layout of a house from the descriptions of its rooms, for a floor plan. For EVERY room of the list say:
- floor: 1, 2, 3 …; -1 for a cellar or underground; 0 for what is outside (yard, terrace, a separate building).
- order: its place on the way through that floor starting from the entrance (on upper floors from the stairs): 1 is the first room, bigger numbers are farther.
- side: "left" or "right" of the corridor, for someone walking from the entrance (from the stairs on upper floors). Rooms said to be opposite each other get different sides and neighbouring order numbers; rooms said to be next to each other get the same side and consecutive numbers.
- size: "small", "medium" or "large".
- near: numbers of the rooms the descriptions put next to it or opposite it (may be empty).
- open: numbers of the rooms it forms ONE space with, without a wall between them (only when the descriptions say so; usually empty). Such rooms get the same side and consecutive order numbers.
Follow the descriptions exactly (what is said about floors, "next to", "at the end of the corridor", "the first from the stairs"); where they say nothing, place the room the way such a house is usually arranged.
Output ONLY valid JSON: {"rooms":[{"n":1,"floor":1,"order":1,"side":"left","size":"medium","near":[2],"open":[]}]}`;

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The model's answer → [{ level, order, side, size, near: [index] }] by the index of the room (a room it skipped gets {}). */
export function parseLayout(raw, count) {
  const data = typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw);
  const out = Array.from({ length: count }, () => ({}));
  let found = 0;
  const others = (list, index) => (Array.isArray(list) ? list : []).map(n => Math.round(Number(n)) - 1).filter(n => n >= 0 && n < count && n !== index);
  for (const item of Array.isArray(data.rooms) ? data.rooms : []) {
    const index = Math.round(Number(item?.n)) - 1;
    if (!(index >= 0 && index < count)) continue;
    const level = Math.round(Number(item.floor));
    const order = Number(item.order);
    out[index] = {
      ...(Number.isFinite(level) && level >= -3 && level <= 20 ? { level } : {}),
      ...(Number.isFinite(order) ? { order } : {}),
      ...(['left', 'right'].includes(item.side) ? { side: item.side } : {}),
      ...(['small', 'medium', 'large'].includes(item.size) ? { size: item.size } : {}),
      near: others(item.near, index),
      open: others(item.open, index),
    };
    found += 1;
  }
  if (found < Math.ceil(count / 2)) throw new SyntaxError('Модель расставила меньше половины комнат.');
  return out;
}

/** house: { name, text }, rooms: [{ id, name, text }] → the rooms with the hints of the model, ready for buildPlan. */
export async function readLayout(context, { house, rooms }) {
  const list = rooms.map((room, index) => `${index + 1}. ${clip(room.name, 120)}: ${clip(room.text, 700) || '(no description)'}`).join('\n');
  const hints = await requestStructured(context, {
    prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `House: ${clip(house.name, 120)}\n${clip(house.text, 2500)}\n\nRooms (${rooms.length}):\n${list}\n\nReturn JSON only.` }],
    trimNames: false,
    busyLabel: 'план дома: читаю описания комнат…',
  }, raw => parseLayout(raw, rooms.length));
  const ids = list => (list ?? []).map(n => rooms[n].id);
  return rooms.map((room, index) => ({ ...room, ...hints[index], near: ids(hints[index].near), open: ids(hints[index].open) }));
}

const TOWN_SYSTEM = `You work out where the places of a settlement stand, from their descriptions, for its map. For EVERY place of the list say:
- zone: "center", "middle" or "edge" (the outskirts).
- dir: the side of the settlement: "n", "ne", "e", "se", "s", "sw", "w", "nw"; "" when nothing says.
- water: "sea", "lake" or "river" only if the description puts the place by that water; else "".
- near: numbers of the places the descriptions put next to it or close to it (may be empty).
Follow the descriptions exactly; where they say nothing, place things the way such a settlement is usually arranged (shops and bars closer to the center, homes farther).
Output ONLY valid JSON: {"places":[{"n":1,"zone":"middle","dir":"w","water":"","near":[2]}]}`;

/** The model's answer → [{ zone, dir, water, near: [index] }] by the index of the place (a skipped one gets {}). */
export function parseTown(raw, count) {
  const data = typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw);
  const out = Array.from({ length: count }, () => ({}));
  let found = 0;
  for (const item of Array.isArray(data.places) ? data.places : []) {
    const index = Math.round(Number(item?.n)) - 1;
    if (!(index >= 0 && index < count)) continue;
    out[index] = {
      ...(['center', 'middle', 'edge'].includes(item.zone) ? { zone: item.zone } : {}),
      ...(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(item.dir) ? { dir: item.dir } : {}),
      ...(['sea', 'lake', 'river'].includes(item.water) ? { water: item.water } : {}),
      near: (Array.isArray(item.near) ? item.near : []).map(n => Math.round(Number(n)) - 1).filter(n => n >= 0 && n < count && n !== index),
    };
    found += 1;
  }
  if (found < Math.ceil(count / 2)) throw new SyntaxError('Модель расставила меньше половины мест.');
  return out;
}

/** town: { name, text, sea, lake }, places: [{ id, entryId, name, text }] → the places with the hints of the model, ready for placeSpots. */
export async function readTown(context, { town, places }) {
  const asked = places.slice(0, 60);
  const list = asked.map((place, index) => `${index + 1}. ${clip(place.name, 120)}: ${clip(place.text, 600) || '(no description)'}`).join('\n');
  const water = [town.sea ? `the sea is on the ${town.sea} side` : 'no sea', town.lake ? 'there is a lake' : 'no lake'].join(', ');
  const hints = await requestStructured(context, {
    prompt: [{ role: 'system', content: TOWN_SYSTEM }, { role: 'user', content: `Settlement: ${clip(town.name, 120)}\n${clip(town.text, 2500)}\nOn the map: ${water}.\n\nPlaces (${asked.length}):\n${list}\n\nReturn JSON only.` }],
    trimNames: false, busyLabel: 'карта: читаю описания мест…',
  }, raw => parseTown(raw, asked.length));
  const ids = list_ => (list_ ?? []).map(n => asked[n].id);
  return asked.map((place, index) => ({ ...place, ...hints[index], near: ids(hints[index].near) }));
}

const WISH_SYSTEM = `You turn the wishes of a person about the look of a village, a district or a city into settings of a map generator. The wishes may name a real or fictional city («something like Tokyo»): think what its map looks like.
Give ONLY the settings the wishes imply; leave the rest out, they are drawn by lot.
- size: "village", "district", "city". sea: "north", "east", "south", "west" or "" (no sea). lake: true/false.
- pattern: "grid" (rectangular blocks), "organic" (crooked old streets), "radial" (rays and circles from the centre), "quarters" (a few separate neighbourhoods), "line" (along one main street).
- streets: "narrow", "normal", "wide". houses: "small", "medium", "large". density: "sparse", "normal", "dense". greenery: "few", "normal", "many". shape: "round", "long", "ragged".
- rings: 0, 1, 2 (ring roads). roads: 1 to 6 (main roads out of town). roundabouts, straight (straight roads), river, wall (a town wall), highrise (towers in the centre): true/false.
Output ONLY valid JSON, for example: {"size":"city","pattern":"organic","streets":"narrow","highrise":true,"river":true}`;

/** The answer of the model about the wishes → { size?, sea?, lake?, style }. */
export function parseWish(raw) {
  const data = typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw);
  const out = { style: cleanStyle(data) };
  if (['village', 'district', 'city'].includes(data.size)) out.size = data.size;
  if (['', 'north', 'east', 'south', 'west'].includes(data.sea)) out.sea = data.sea;
  if (typeof data.lake === 'boolean') out.lake = data.lake;
  if (!Object.keys(out.style).length && !('size' in out) && !('sea' in out) && !('lake' in out)) throw new SyntaxError('Модель не поняла пожеланий.');
  return out;
}

export async function readWish(context, { wish }) {
  if (!clip(wish, 600)) throw new Error('Напишите пожелания: например «что-то типа Токио» или «маленький городок, широкие улицы, круговое движение».');
  return requestStructured(context, {
    prompt: [{ role: 'system', content: WISH_SYSTEM }, { role: 'user', content: `Wishes: ${clip(wish, 600)}\n\nReturn JSON only.` }],
    trimNames: false, busyLabel: 'карта: разбираю пожелания…',
  }, parseWish);
}
