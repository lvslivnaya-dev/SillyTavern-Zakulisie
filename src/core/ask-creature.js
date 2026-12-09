/**
 * The animations of Йормуг, the keeper of the encyclopedia: which drawings follow each other and how he moves while they show.
 * The drawings lie in assets/ask/<sheet>.webp, a grid of frames of one size, all aligned to each other. Pure: no DOM.
 */

/** The size of one frame on the page, px; and the grid of every sheet. */
export const FRAME = Object.freeze({ w: 216, h: 189 });
export const SHEETS = Object.freeze({
  hover: [5, 3], swoop: [2, 1], smug: [1, 1], magic: [1, 1],
  walk: [2, 1], sit: [5, 2], yawn: [5, 2], arrive: [5, 2], loaf: [3, 1], lie: [5, 2], sleep: [5, 2],
});

/** Keys [sheet, frame, ms] from a sheet's frame numbers; one time for all or one for each. */
const keys = (sheet, frames, ms) => frames.map((frame, at) => [sheet, frame, Array.isArray(ms) ? ms[at] : ms]);
const range = count => Array.from({ length: count }, (_, at) => at);

const WINGS = [0.5, 0.1, 0.4, 0.66];
/** Wings that beat: how far (part of the frame's height), how often, and where they are on the drawing [middle, inner, outer, bottom]. */
const beat = (amp, hz, wing = WINGS) => ({ flap: amp, flapHz: hz, wing, breathe: 0, breatheHz: 0, ground: 1, legs: 0, legsHz: 0, hips: 1 });
/** Breathing: how deep, how often, and the line he rests on (it stays still). */
const breath = (amp, hz, ground) => ({ flap: 0, flapHz: 0, wing: WINGS, breathe: amp, breatheHz: hz, ground, legs: 0, legsHz: 0, hips: 1 });
/** Running: the legs swing below the line `hips`, everything above — the head most of all — stays still. */
const gait = (amp, hz, hips, ground) => ({ ...breath(0, 0, ground), legs: amp, legsHz: hz, hips });
const STILL = breath(0, 0, 1);
const ON_BRANCH = breath(0.014, 0.42, 0.7);

/**
 * keys — the drawings; blend — ms at the end of a key during which it melts into the next; loop — begins again; motion — how the body
 * moves over the drawings.
 */
export const ANIMS = Object.freeze({
  // in the air: the paws rest, only now and then he waves them
  hover: { keys: [['hover', 0, 4000]], blend: 0, loop: true, motion: beat(0.062, 2.3) },
  rush: { keys: [['hover', 0, 4000]], blend: 0, loop: true, motion: beat(0.066, 3.5) },
  wave: { keys: keys('hover', [...range(12), 0], 110), blend: 100, motion: beat(0.062, 2.3) },
  held: { keys: keys('hover', [5, 6, 7, 6], 130), blend: 110, loop: true, motion: beat(0.075, 4.4) },
  ponderAir: { keys: [['smug', 0, 4000]], blend: 0, loop: true, motion: beat(0.045, 1.7) },
  // along an edge of the page
  run: { keys: [['walk', 0, 4000]], blend: 0, loop: true, motion: gait(0.034, 3.2, 0.6, 0.767) },
  stand: { keys: [['walk', 1, 4000]], blend: 0, loop: true, motion: breath(0.016, 0.45, 0.767) },
  magic: { keys: [['magic', 0, 1100]], blend: 0, motion: beat(0.03, 3) },
  // the branch
  perch: { keys: keys('arrive', range(7), [220, 260, 280, 260, 280, 320, 600]), blend: 100, motion: STILL },
  takeoff: { keys: keys('arrive', [6, 5, 4, 2, 1], [140, 150, 150, 150, 170]), blend: 70, motion: STILL },
  sit: { keys: [['sit', 0, 4000]], blend: 0, loop: true, motion: ON_BRANCH },
  think: { keys: keys('sit', [1, 2, 3, 6], [1300, 1300, 1100, 1000]), blend: 260, loop: true, motion: ON_BRANCH },
  idea: { keys: keys('sit', [5, 8], [800, 1800]), blend: 220, motion: ON_BRANCH },
  oops: { keys: keys('sit', [4], 2200), blend: 0, motion: ON_BRANCH },
  grin: { keys: keys('arrive', [6], 1800), blend: 0, motion: ON_BRANCH },
  wonder: { keys: keys('sit', [2, 1], [1400, 1200]), blend: 260, motion: ON_BRANCH },
  scheme: { keys: keys('sit', [6, 7], [1200, 1300]), blend: 260, motion: ON_BRANCH },
  sulk: { keys: keys('sit', [3], 1900), blend: 0, motion: ON_BRANCH },
  lick: { keys: keys('yawn', [4, 5], [1000, 1100]), blend: 220, motion: ON_BRANCH },
  yawn: { keys: keys('yawn', range(6), [420, 420, 850, 520, 520, 750]), blend: 230, motion: ON_BRANCH },
  // curled up on the branch (the third drawing of the sheet has two eyes and is not shown: he has one)
  curl: { keys: keys('loaf', [0, 1], [800, 600]), blend: 340, motion: STILL },
  loaf: { keys: [['loaf', 1, 4000]], blend: 0, loop: true, motion: breath(0.03, 0.26, 0.72) },
  uncurl: { keys: keys('loaf', [1, 0], [420, 520]), blend: 220, motion: STILL },
  // the nap on the ground
  swoop: { keys: keys('swoop', [0], 1000), blend: 0, loop: true, motion: beat(0.035, 2.6, [0.55, 0.02, 0.35, 0.55]) },
  liedown: { keys: [['swoop', 1, 260], ...keys('lie', range(8), [260, 300, 520, 480, 520, 520, 560, 600])], blend: 130, motion: STILL },
  sleep: { keys: keys('sleep', range(10), 620), blend: 420, loop: true, motion: breath(0.026, 0.26, 0.77) },
  wake: { keys: keys('lie', [5, 4, 3, 2, 1, 0], [300, 300, 420, 420, 260, 240]), blend: 120, motion: STILL },
});

/** What he does now and then while sitting. */
export const SIT_GESTURES = Object.freeze(['grin', 'wonder', 'scheme', 'sulk', 'lick', 'yawn']);

export const lengthOf = name => ANIMS[name].keys.reduce((sum, key) => sum + key[2], 0);

/**
 * The drawings seen at the moment `ms` of an animation: [{ sheet, frame, weight }] (the weights add up to 1) and whether an animation
 * that does not loop has ended (it then holds its last drawing).
 */
export function layersAt(name, ms) {
  const anim = ANIMS[name];
  const total = lengthOf(name);
  const done = !anim.loop && ms >= total;
  let time = anim.loop ? ((ms % total) + total) % total : Math.min(Math.max(ms, 0), total - 0.001);
  let at = 0;
  while (time >= anim.keys[at][2]) { time -= anim.keys[at][2]; at += 1; }
  const [sheet, frame, length] = anim.keys[at];
  const next = anim.keys[at + 1] ?? (anim.loop ? anim.keys[0] : null);
  const blend = Math.min(anim.blend, length);
  const part = next && blend > 0 ? Math.max(0, (time - (length - blend)) / blend) : 0;
  const mix = part * part * (3 - 2 * part); // soft at both ends
  if (mix <= 0) return { layers: [{ sheet, frame, weight: 1 }], done };
  return { layers: [{ sheet, frame, weight: 1 - mix }, { sheet: next[0], frame: next[1], weight: mix }], done };
}
