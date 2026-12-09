/**
 * Закреплённые разделы энциклопедии: категория (или подкатегория) получает свой значок на панели кнопок Закулисья.
 * Значок открывает этот раздел в мире открытого чата; если такого мира нет, галерею миров.
 *
 * pin = { group, type }; type 'all' means the whole category. The people of a world are pinned as { group: 'cards', type: 'characters' | 'personas' }.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { ENTRY_GROUPS } from './worlds.js';
import { RESOURCE_KINDS } from './resource-kinds.js';
import { worldIsOn } from './worlds-chat.js';
import { narratorAllowed } from './worlds-prompt.js';

/** The bar is narrow: no more pins than this. */
export const PIN_LIMIT = 8;

export const pinKey = pin => `${pin.group}:${pin.type}`;

const PEOPLE_PINS = Object.freeze(['characters', 'personas']);

function cleanPin(raw) {
  const group = String(raw?.group ?? '');
  if (group === 'map') return { group, type: 'all' };
  if (group === 'cards') return PEOPLE_PINS.includes(raw.type) ? { group, type: raw.type } : null;
  if (!Object.hasOwn(ENTRY_GROUPS, group)) return null;
  // a kind of resource is a sub-category of «Вещи» of its own
  if (RESOURCE_KINDS.some(kind => raw.type === `resource:${kind.id}`)) return { group: 'things', type: raw.type };
  // a sub-category that moved to another category since it was pinned goes there with its pin
  const home = Object.keys(ENTRY_GROUPS).find(id => ENTRY_GROUPS[id].includes(raw.type)) ?? group;
  const type = ENTRY_GROUPS[home].includes(raw.type) ? raw.type : 'all';
  // a category of one type: its only sub-category is the category itself
  // «Рода и семьи» were a category of their own before the companions joined them: their old pin stays theirs
  if (home === 'kin' && type === 'all') return { group: home, type: 'clan' };
  return { group: home, type: ENTRY_GROUPS[home].length > 1 ? type : 'all' };
}

export function normalizePins(raw) {
  const out = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    const pin = cleanPin(item);
    if (pin) out.set(pinKey(pin), pin);
  }
  return [...out.values()].slice(0, PIN_LIMIT);
}

/** Pin the section, or take its pin off. → { pins, pinned } */
export function togglePin(raw, wanted) {
  const pins = normalizePins(raw);
  const pin = cleanPin(wanted);
  if (!pin) throw new RangeError('Такого раздела нет');
  const rest = pins.filter(item => pinKey(item) !== pinKey(pin));
  if (rest.length < pins.length) return { pins: rest, pinned: false };
  if (pins.length >= PIN_LIMIT) throw new RangeError(`На панели помещается ${PIN_LIMIT} разделов: открепите один из них`);
  return { pins: [...pins, pin], pinned: true };
}

/**
 * The world of the open chat: the one tied to its narrator by name; otherwise the only world that takes part in the chat.
 * Several such worlds: the one looked at last, if it is among them. No chat or nothing fits: '' (the gallery of worlds).
 */
export function chatWorldId(data, selection, narratorIds, lastId = '') {
  if (!narratorIds?.length) return '';
  const here = (data?.worlds ?? []).filter(world => worldIsOn(selection, world) && narratorAllowed(world.narrators, narratorIds));
  const own = here.filter(world => Array.isArray(world.narrators));
  const pool = own.length ? own : here;
  if (pool.length === 1) return pool[0].id;
  return pool.some(world => world.id === lastId) ? lastId : '';
}
