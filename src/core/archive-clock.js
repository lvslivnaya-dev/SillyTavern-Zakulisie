/**
 * Часы Архива: что и когда удалится само. Правила:
 *  - по умолчанию ничего не удаляется (days = 0);
 *  - срок считается с того дня, когда часы впервые увидели вещь в Архиве при включённом удалении;
 *  - за 3 дня до срока, не раньше назначенного часа, показывается напоминание;
 *  - удалить можно только когда прошло 3 дня после ПОКАЗАННОГО напоминания и срок наступил;
 *  - помеченное «не удалять» не трогается и считать начинается заново, когда пометку снимут.
 *
 * Pure: no DOM, no SillyTavern. Ids are the ids of cards and of worlds.
 */
export const DAY = 86400000;
export const WARN_DAYS = 3;
export const DAYS_MAX = 3650;

const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ''));

export function normalizeArchive(raw) {
  const days = Math.min(DAYS_MAX, Math.max(0, Math.round(Number(raw?.days)) || 0));
  const clock = {};
  for (const [id, entry] of Object.entries(raw?.clock ?? {})) {
    const since = Number(entry?.since);
    if (!Number.isFinite(since)) continue;
    const warned = Number(entry?.warned);
    clock[id] = { since, ...(Number.isFinite(warned) && warned > 0 ? { warned } : {}) };
  }
  return {
    days,
    time: isTime(raw?.time) ? raw.time : '12:00',
    hidden: raw?.hidden === true,
    keep: [...new Set(Array.isArray(raw?.keep) ? raw.keep.map(String) : [])],
    clock,
  };
}

/** A new term or hour. Another term asks for another reminder, so nothing goes without one. */
export function changeArchive(raw, patch) {
  const before = normalizeArchive(raw);
  const next = normalizeArchive({ ...before, ...patch });
  if (next.days !== before.days) next.clock = Object.fromEntries(Object.entries(next.clock).map(([id, entry]) => [id, { since: entry.since }]));
  if (!next.days) next.clock = {};
  return next;
}

export function setKept(raw, ids, keep) {
  const next = normalizeArchive(raw);
  const set = new Set(next.keep);
  for (const id of ids) {
    if (keep) { set.add(id); delete next.clock[id]; } else set.delete(id);
  }
  next.keep = [...set];
  return next;
}

/** The day a thing goes (a time stamp), or 0 when it does not go by itself. */
export function dueOf(raw, id, now = Date.now()) {
  const settings = normalizeArchive(raw);
  if (!settings.days || settings.keep.includes(id)) return 0;
  const entry = settings.clock[id];
  const due = (entry?.since ?? now) + settings.days * DAY;
  // never earlier than three days after the reminder
  return Math.max(due, (entry?.warned ?? now) + WARN_DAYS * DAY);
}

function atHour(stamp, time) {
  const date = new Date(stamp);
  const [hours, minutes] = time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
}

/**
 * Look at what lies in the Archive now. → { settings (with the clock moved on), remind: [{ id, due }], remove: [id] }.
 * `remind` is what must be shown now; call markWarned after it was really shown.
 */
export function tickArchive(raw, ids, now = Date.now()) {
  const settings = normalizeArchive(raw);
  const remind = [];
  const remove = [];
  const clock = {};
  if (settings.days) {
    for (const id of ids) {
      if (settings.keep.includes(id)) continue;
      const entry = settings.clock[id] ?? { since: now };
      clock[id] = entry;
      const due = entry.since + settings.days * DAY;
      if (!entry.warned) {
        if (now >= atHour(due - WARN_DAYS * DAY, settings.time)) remind.push({ id, due: Math.max(due, now + WARN_DAYS * DAY) });
      } else if (now >= entry.warned + WARN_DAYS * DAY && now >= due) remove.push(id);
    }
  }
  return { settings: { ...settings, clock }, remind, remove };
}

export function markWarned(raw, ids, now = Date.now()) {
  const next = normalizeArchive(raw);
  for (const id of ids) if (next.clock[id]) next.clock[id] = { ...next.clock[id], warned: now };
  return next;
}
