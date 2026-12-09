import { ENTRY_GROUPS } from '../core/worlds.js';

/**
 * «Описать по картинке» for the encyclopedia: what the model is asked about the picture of a card. One prompt per kind of card,
 * so a city is described as a city and a fish as a fish. The answer is the same JSON as for the library: { name, description }.
 */
const FOCUS = Object.freeze({
  place: 'the PLACE only: what kind of place it is, its layout and scale, architecture or landscape, colours and materials, notable features, the condition, the light and the mood it gives. Leave out people, their clothes and poses.',
  room: 'the ROOM or home only: what kind of room it is, the furniture and objects and where each one stands (left, right, by the window, by the door), the layout and doors, colours, materials, light and decor, the mood. Leave out people and do not guess what is out of sight.',
  flora: 'the PLANT only: its shape and size, stem or trunk, leaves, flowers, fruit, colours, texture, and what kind of place it grows in if the picture shows it. Leave out everything that is not the plant.',
  fauna: 'the CREATURE only: its body, size relative to the surroundings, colours, skin, fur or scales, limbs, head, notable features, and posture; and the surroundings only as a hint of its habitat. Do not invent behaviour that the picture does not show.',
  ecosystem: 'the LANDSCAPE only: terrain, water, vegetation, light and climate that can be seen, and what lives there if the picture shows it.',
  kin: 'the FAMILY or its sign only: the typical looks, dress, ornaments and emblem that show here. Do not describe one person as a character and do not invent a history.',
  people: 'the PEOPLE only as a kind: the typical build, features, skin, hair, dress and ornaments that show here, and the culture they hint at. Do not describe one person as a character and do not invent names.',
  society: 'the THING only: what it is (an emblem, a garment, a document, a building of an institution), its shape, colours, materials, markings and inscriptions, and the condition.',
  things: 'the THING only: what it is (a coin, a material, a tool, a weapon, an artefact), its shape and size, colours, materials, markings and inscriptions, and the condition.',
  religion: 'what is DEPICTED: the temple, shrine, symbol, rite or holy object of this faith, its shapes, colours, materials and the mood; no invented lore.',
  magic: 'what is DEPICTED: the visible effect, sign, glyph, tool or scene of this magic, its light and colours; no invented lore.',
  technology: 'what is DEPICTED: the machine, device or workshop of this technology, its parts, materials, scale and condition; no invented lore.',
  system: 'what is DEPICTED: the objects, symbols or scene that illustrate this rule or system of the world; no invented lore.',
  history: 'the SCENE only: who or what is shown, the setting, the action and the mood; do not invent a story beyond the picture.',
});

export function groupOfType(type) {
  return Object.entries(ENTRY_GROUPS).find(([, types]) => types.includes(type))?.[0] ?? 'place';
}

export function describePromptFor(type, kindLabel = '') {
  const group = groupOfType(type);
  const focus = type === 'room' ? FOCUS.room : type === 'flora' ? FOCUS.flora : type === 'fauna' || type === 'creature' || type === 'companion' ? FOCUS.fauna : type === 'ecosystem' ? FOCUS.ecosystem : (FOCUS[type] ?? FOCUS[group]);
  return `You fill a card of a roleplay world encyclopedia from this picture. The card is ${kindLabel ? `a ${kindLabel}` : 'an entry'}. Describe ${focus}
Return JSON only: {"name":"short Russian name, 1-4 words","description":"Russian, 3-6 sentences"}.`;
}
