/**
 * A small ring-buffer log that users can copy from the settings and send to
 * the developer. Phone browsers rarely give access to a console, so every
 * skipped analysis, save and failure is recorded here with a plain reason.
 *
 * The buffer survives page reloads through localStorage when it is available;
 * without storage (private mode, blocked site data) it simply lives in memory.
 */
const STORAGE_KEY = 'kulisy.diagnostics';
const LIMIT = 150;
let entries = restore();

function restore() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-LIMIT) : [];
  } catch {
    return [];
  }
}

function persist() {
  try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(entries)); }
  catch { /* storage full or blocked: the in-memory log still works */ }
}

function detailText(details) {
  if (details == null) return '';
  if (details instanceof Error) return details.message;
  if (typeof details === 'string') return details;
  try { return JSON.stringify(details); } catch { return String(details); }
}

/** level: 'info' | 'warn' | 'error'. */
export function logEvent(level, message, details) {
  const entry = { time: new Date().toISOString(), level, message: String(message) };
  const extra = detailText(details);
  if (extra) entry.details = extra.slice(0, 500);
  entries.push(entry);
  if (entries.length > LIMIT) entries = entries.slice(-LIMIT);
  persist();
  if (level === 'error') console.error(`[Kulisy] ${message}`, details ?? '');
  else if (level === 'warn') console.warn(`[Kulisy] ${message}`, details ?? '');
  return entry;
}

const lastSlow = new Map();
/**
 * Run `work` and, when it took longer than `limit` ms, write a line to the log («Медленно: …»), so a freeze can be traced to a step.
 * One line per label per ten seconds. The result (or the error) of `work` passes through untouched.
 */
export function timed(label, work, limit = 150) {
  const start = globalThis.performance?.now?.() ?? Date.now();
  try { return work(); }
  finally {
    try {
      const took = (globalThis.performance?.now?.() ?? Date.now()) - start;
      const now = Date.now();
      if (took >= limit && now - (lastSlow.get(label) ?? 0) > 10000) { lastSlow.set(label, now); logEvent('warn', `Медленно: ${label} — ${Math.round(took)} мс`); }
    } catch { /* a measurement must never break the work */ }
  }
}

let longTaskWatcher = null;
/**
 * The browser says when the page stood still (a «long task»); a stand of half a second or more goes to the log, with the time, so it can be matched
 * to the «Медленно: …» lines. Only where the browser has this (Chromium). Returns the function that stops it.
 */
export function watchLongTasks(limit = 500) {
  if (longTaskWatcher) return longTaskWatcher;
  try {
    const Observer = globalThis.PerformanceObserver;
    if (!Observer || !Observer.supportedEntryTypes?.includes('longtask')) return () => {};
    let last = 0;
    const observer = new Observer(list => {
      for (const entry of list.getEntries()) {
        const now = Date.now();
        if (entry.duration >= limit && now - last > 5000) { last = now; logEvent('warn', `Страница стояла: ${Math.round(entry.duration)} мс`); }
      }
    });
    observer.observe({ type: 'longtask', buffered: false });
    longTaskWatcher = () => { observer.disconnect(); longTaskWatcher = null; };
    return longTaskWatcher;
  } catch { return () => {}; }
}

export function getLog() {
  return entries.map(entry => ({ ...entry }));
}

export function clearLog() {
  entries = [];
  persist();
}

/** Plain-text report with environment info for bug reports. */
export function formatLog(environment = {}) {
  const header = Object.entries(environment).map(([key, value]) => `${key}: ${value}`).join('\n');
  const lines = entries.map(entry => `${entry.time} [${entry.level}] ${entry.message}${entry.details ? ` — ${entry.details}` : ''}`);
  return [header, '', ...(lines.length ? lines : ['(журнал пуст)'])].join('\n').trim();
}
