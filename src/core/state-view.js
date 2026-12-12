/**
 * Dates for the «Состояние» of the characters: until WHICH DAY a temporary state lasts, in the words of the chat's calendar.
 * The same words go to the narrator, so that it knows when the cold, the bruise or the bad mood ends and keeps it up until then.
 */
import { clockOf, dateOfDay } from './calendar.js';
import { phaseEnd } from './cycle.js';

/** The last story day a condition is still in force, or null when it has no term (it ends only when the story shows it). */
export function lastDayOf(condition) {
  return condition?.days && condition?.sinceDay ? condition.sinceDay + condition.days - 1 : null;
}

/** «15 марта» by the rules of the chat's calendar; «день 14» when the calendar has no date for that day. */
export function dayWords(state, day) {
  if (!Number.isInteger(day) || day < 1) return '';
  try {
    const calendar = state.ui?.calendar;
    const iso = dateOfDay(calendar, day);
    const words = iso ? clockOf(calendar).humanDate(iso, { year: false, weekday: false }) : '';
    return words || `день ${day}`;
  } catch { return `день ${day}`; }
}

/** { day, words } of the last day of a temporary state, or null. */
export function conditionUntil(state, condition) {
  const day = lastDayOf(condition);
  return day ? { day, words: dayWords(state, day) } : null;
}

/** What the women's journal shows today with the end of the phase: { text, until } for the first line, or null. */
export function cyclePhaseUntil(state, today) {
  try {
    const found = phaseEnd(state.ui?.cycle, today);
    return found ? { phase: found.phase, day: found.lastDay, words: dayWords(state, found.lastDay) } : null;
  } catch { return null; }
}
