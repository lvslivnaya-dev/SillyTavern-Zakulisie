/**
 * Hunger and energy of a character, counted from the story clock (never from the real one).
 * Stored per character in world.wardrobe[id].vitals = { fed: { day, time, size }, slept: { day, time, hours }, aroused: { day, time, level } }:
 * when they last ate (and how much), when they last woke up (and after how many hours of sleep), and how aroused they were (1..3) at that moment.
 * Nothing is guessed: no mark, no line. What the model gets is the level and what it means for the people around.
 */

export const MEAL_SIZES = Object.freeze(['light', 'full', 'heavy']);
export const MEAL_LABEL = Object.freeze({ light: 'перекус', full: 'обычная еда', heavy: 'плотно, много' });
/** One meal of this size feels like this many ordinary hours: a heavy one keeps you full longer. */
const SIZE_FACTOR = Object.freeze({ light: 0.6, full: 1, heavy: 1.6 });
/** Sleep shorter than this leaves a debt: it counts as if they were already awake that much longer. */
const FULL_SLEEP = 7;

const minutesOf = time => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** Hours between a mark { day, time } and the clock { day, time }; null when a day is unknown or the mark lies in the future. */
export function hoursSince(clock, mark) {
  if (!mark?.day || !clock?.day) return null;
  const now = minutesOf(clock.time);
  const then = minutesOf(mark.time);
  // no time of day on either side: noon, so that a day is not counted as nothing or as a whole one
  const minutes = (clock.day - mark.day) * 1440 + (now ?? 720) - (then ?? 720);
  return minutes < 0 ? null : minutes / 60;
}

/** { level: 'full' | 'peckish' | 'hungry' | 'starving', hours, size } or null (unknown, or in the ordinary middle: nothing to say). */
export function satietyOf(clock, vitals) {
  const hours = hoursSince(clock, vitals?.fed);
  if (hours == null) return null;
  const felt = hours / (SIZE_FACTOR[vitals.fed.size] ?? 1);
  const level = felt < 2 ? 'full' : felt < 5 ? '' : felt < 9 ? 'peckish' : felt < 14 ? 'hungry' : 'starving';
  return level ? { level, hours: Math.round(hours), size: vitals.fed.size ?? 'full' } : null;
}

/** { level: 'tired' | 'weary' | 'exhausted', awake } or null. Long without food wears one out faster. */
export function energyOf(clock, vitals) {
  const woke = hoursSince(clock, vitals?.slept);
  if (woke == null) return null;
  const debt = Math.max(0, FULL_SLEEP - (Number(vitals.slept.hours) || FULL_SLEEP));
  const food = satietyOf(clock, vitals)?.level;
  const awake = woke + debt + (food === 'starving' ? 5 : food === 'hungry' ? 3 : 0);
  const level = awake < 14 ? '' : awake < 18 ? 'tired' : awake < 24 ? 'weary' : 'exhausted';
  return level ? { level, awake: Math.round(awake) } : null;
}

/** Arousal fades by itself: one level in this many hours (level 3 is gone after about four and a half). */
const AROUSAL_HOURS_PER_LEVEL = 1.5;
export const AROUSAL_LABEL = Object.freeze({ 1: 'лёгкое возбуждение', 2: 'возбуждён(а)', 3: 'сильное возбуждение, на пределе' });

/** { level: 1 | 2 | 3, hours } or null (unknown, or already faded away). It cools by itself with the story clock. */
export function arousalOf(clock, vitals) {
  const mark = vitals?.aroused;
  const hours = hoursSince(clock, mark);
  if (hours == null) return null;
  const level = Math.ceil(Math.min(3, Number(mark.level) || 1) - hours / AROUSAL_HOURS_PER_LEVEL);
  return level >= 1 ? { level: Math.min(3, level), hours: Math.round(hours * 10) / 10 } : null;
}

const AROUSAL_TEXT = Object.freeze({
  1: 'slightly aroused: warmth, a lingering look, a touch that lasts a second too long; easy to hide',
  2: 'AROUSED: flushed, uneven breath, restless hands; touch and closeness affect them strongly, it is hard to hide; the pull colours how they speak and act (it is a pull, not an order: they act as their character would)',
  3: 'strongly AROUSED, on the edge: barely holds back, thoughts keep slipping to it, eager for touch; it takes over their attention (they still act as their character would, and consent is theirs to give)',
});

const SATIETY_TEXT = Object.freeze({
  full: hours => `ate ${hours < 1 ? 'a moment ago' : `about ${hours} h ago`} and is FULL (the meal is over): food does not tempt, nobody presses more on them`,
  peckish: hours => `has not eaten for about ${hours} h: slightly hungry, would not mind a snack`,
  hungry: hours => `has not eaten for about ${hours} h: HUNGRY, thinks of food, is distracted, may ask for it or be offered it`,
  starving: hours => `has not eaten for about ${hours} h: STARVING, weak, irritable, cannot focus until they eat`,
});
const ENERGY_TEXT = Object.freeze({
  tired: awake => `awake for about ${awake} h: tired, yawns, slower`,
  weary: awake => `awake for about ${awake} h: very tired, dull, reactions slow, small slips, wants to sleep`,
  exhausted: awake => `awake for about ${awake} h: EXHAUSTED, barely holds on, may doze off or break down`,
});

/** What reaches the model, or '' when there is nothing to say. `persona`: it is the player's own character. */
export function vitalsText(clock, vitals, { persona = false } = {}) {
  const parts = [];
  const hunger = satietyOf(clock, vitals);
  if (hunger) parts.push(SATIETY_TEXT[hunger.level](hunger.hours));
  const energy = energyOf(clock, vitals);
  if (energy) parts.push(ENERGY_TEXT[energy.level](energy.awake));
  const arousal = arousalOf(clock, vitals);
  if (arousal) parts.push(AROUSAL_TEXT[arousal.level]);
  if (!parts.length) return '';
  const text = parts.join('; ');
  // The persona is the player's: the narrator shows the state through the world around her and never decides for her.
  return persona ? `${text} (the player's own character: show it only in what others notice and in the surroundings; never write her actions, words or feelings for her)` : text;
}

/** The marks after an event: { kind: 'fed' | 'slept' | 'aroused' | 'calm', size?, hours?, level? } at the clock `clock`. 'calm' removes the arousal only; 'clear' removes everything. */
export function markVital(vitals, clock, { kind, size = 'full', hours = FULL_SLEEP, level = 2 } = {}) {
  if (kind === 'clear') return {};
  if (kind === 'calm') { const { aroused, ...rest } = vitals ?? {}; return rest; }
  const mark = { day: clock?.day || 0, time: clock?.time || '' };
  if (!mark.day) throw new RangeError('Не знаю, какой сейчас день истории: отметьте его на странице «Сцена».');
  if (kind === 'fed') return { ...vitals, fed: { ...mark, size: MEAL_SIZES.includes(size) ? size : 'full' } };
  if (kind === 'aroused') return { ...vitals, aroused: { ...mark, level: Math.max(1, Math.min(3, Math.round(Number(level)) || 2)) } };
  if (kind === 'slept') return { ...vitals, slept: { ...mark, hours: Math.max(0, Math.min(24, Number(hours) || FULL_SLEEP)) } };
  return vitals ?? {};
}
