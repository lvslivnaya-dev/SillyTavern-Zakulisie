/**
 * «Интим» and the body of a character: age, height and weight typed on the card, and the block about the intimate side
 * of the grown characters who are in the scene (the text kept on the card plus the fetishes of the chat).
 *
 * The free text lives where it always did, in the card's sections of kind «nsfw»; the card editor does not show them any more,
 * the window «Интим» does. A character with no card keeps it in the chat: state.ui.intimNotes[entityId] = { text, off }.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { cleanHeight } from './heights.js';

export const ADULT_AGE = 18;

const whole = (value, max) => {
  const number = Math.round(Number(String(value ?? '').replace(',', '.')));
  return Number.isFinite(number) && number >= 1 && number <= max ? number : 0;
};

/** Years, 0 = not given (an immortal may be very old). */
export const cleanAge = value => whole(value, 100000);
/** Kilograms, 0 = not given. */
export const cleanWeight = value => whole(value, 2000);

/** { age?, ageSecret?, height?, weight? } of a card from loose fields; only what is given. */
export function bodyFields(raw) {
  const age = cleanAge(raw?.age);
  const height = cleanHeight(raw?.height);
  const weight = cleanWeight(raw?.weight);
  return {
    ...(age ? { age } : {}),
    ...(age && raw?.ageSecret === true ? { ageSecret: true } : {}),
    ...(height ? { height } : {}),
    ...(weight ? { weight } : {}),
  };
}

/** «age 27, height 183 cm, weight 70 kg» for the model; a locked age is told as private, without the number. */
export function bodyLine(card) {
  const { age, ageSecret, height, weight } = bodyFields(card);
  return [
    age ? (ageSecret ? 'age: private (nobody knows it; never state or guess it)' : `age ${age}`) : '',
    height ? `height ${height} cm` : '',
    weight ? `weight ${weight} kg` : '',
  ].filter(Boolean).join(', ');
}

/** A character whose card says they are not grown: nothing intimate is kept open or sent for them. */
export function isMinor(card) {
  const age = cleanAge(card?.age);
  return age > 0 && age < ADULT_AGE;
}

/** The ready orientations; her own ones are kept as { name, text }. */
export const ORIENTATIONS = [
  { id: 'hetero', name: 'гетеро', model: 'heterosexual: attracted only to the opposite sex' },
  { id: 'bi', name: 'би', model: 'bisexual: attracted to men and women alike' },
  { id: 'gay', name: 'гей', model: 'gay: attracted only to men' },
  { id: 'bi-men', name: 'би с уклоном в парней', model: 'bisexual, leaning towards men' },
  { id: 'bi-women', name: 'би с уклоном в девушек', model: 'bisexual, leaning towards women' },
  { id: 'lesbian', name: 'лесбиянка', model: 'lesbian: attracted only to women' },
  { id: 'asexual', name: 'асексуал', model: 'asexual: does not feel sexual attraction to anyone; may still value emotional and romantic closeness, and does not read desire into touch' },
];

/** { id } of a ready one, { name, text } of her own, or null. Her own is copied, so deleting the template changes nobody. */
export function cleanOrientation(raw) {
  if (ORIENTATIONS.some(item => item.id === raw?.id)) return { id: raw.id };
  const name = String(raw?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return name ? { name, text: String(raw?.text ?? '').trim().slice(0, 2000) } : null;
}

/** «orientation: …» for the model, '' when not chosen. */
export function orientationLine(raw) {
  const chosen = cleanOrientation(raw);
  if (!chosen) return '';
  const ready = ORIENTATIONS.find(item => item.id === chosen.id);
  return `orientation: ${ready ? ready.model : [chosen.name, chosen.text].filter(Boolean).join(' — ')}`;
}

export const orientationOf = (state, entityId, card) => cleanOrientation(card ? card.orientation : state?.ui?.intimNotes?.[entityId]?.orientation);

/** The sections of a card that hold the intimate side. */
export const intimSections = card => (card?.sections ?? []).filter(section => section.kind === 'nsfw');

/** What is written about the intimate side of one character and is not switched off. */
export function intimText(state, entityId, card) {
  if (card) {
    return intimSections(card).filter(section => !section.off && section.when !== 'never')
      .map(section => String(section.text ?? '').trim()).filter(Boolean).join('\n');
  }
  const note = state?.ui?.intimNotes?.[entityId];
  return note && !note.off ? String(note.text ?? '').trim() : '';
}

export const INTIM_RULE = [
  'intimate side rules (for adult characters only; if the story shows someone is under 18, ignore their entry entirely):',
  '- This is an undercurrent, not the subject of the reply. Most replies may show none of it. At most one detail surfaces in a reply, only when the scene really offers a trigger, and never the one the recent replies already used.',
  '- Never stall on looking: when it does take hold, the character does something that fits them and the moment — tries to distract themself and fails, lets a dirty thought through, finds a pretext to touch, provokes, says something double-edged, leaves to cool down, or at last makes a real move. Vary it.',
  '- Orientation is a fact about who can attract the character: never contradict it and never announce it.',
  '- A hard «no» is a wall. Hidden tastes show only as involuntary tells. Do not list or explain these entries.',
].join('\n');

/** The same entries once the scene IS intimate: the scene rules and the stage line rule; this only says what the entries are for. */
export const INTIM_SCENE_RULE = [
  'intimate side rules (the scene is intimate now: the intimacy stage and the direction of the scene come first and override any hint to hold back; for adult characters only; if the story shows someone is under 18, ignore their entry entirely):',
  '- These entries are what each character wants, likes, hides and refuses: let them steer what the character does and how they react, and keep every character different.',
  '- Orientation is a fact about who can attract the character: never contradict it and never announce it.',
  '- A hard «no» is a wall even now. Hidden tastes show only as involuntary tells until the scene itself brings them out. Do not list or explain these entries.',
].join('\n');

/** The block: people = [{ name, text }], lines = the fetish lines of the chat; scene = the scene is intimate (its own rule leads). '' when there is nothing to say. */
export function intimBlock(people, lines = [], { scene = false } = {}) {
  const sheets = (people ?? []).filter(person => person.text).map(person => `## ${person.name}\n${person.text}`);
  if (!sheets.length && !lines.length) return '';
  return `[INTIMATE SIDE]\n${[...sheets, ...lines, scene ? INTIM_SCENE_RULE : INTIM_RULE].join('\n')}\n[/INTIMATE SIDE]`;
}
