/**
 * «Ритм»: how long the story has stood in one place on one day. Counted from the stamps the replies already carry
 * (message.extra[marker] = { place, day, … }), so a swipe, an edit or a deleted reply never skews it.
 */

/**
 * The number of the latest replies in a row (the one being read included) that were at `stamp.place` on `stamp.day`.
 * A reply with no stamp does not break the run (it was not analysed); a different place or another day does.
 */
export function sameSceneRun(chat, stamp, marker) {
  if (!stamp?.place && !stamp?.day) return 0;
  let count = 0;
  for (let index = (chat ?? []).length - 1; index >= 0; index -= 1) {
    const message = chat[index];
    if (!message || message.is_user || message.is_system) continue;
    const seen = message.extra?.[marker];
    if (seen && ((seen.place ?? '') !== (stamp.place ?? '') || (Number(seen.day) || 0) !== (Number(stamp.day) || 0))) break;
    count += 1;
  }
  return count;
}

/** Whether the plaque is due: exactly at every multiple of `every` (0 = never). */
export function rhythmDue(count, every) {
  const step = Math.floor(Number(every) || 0);
  return step > 0 && count > 0 && count % step === 0;
}
