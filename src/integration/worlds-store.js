import { emptyWorlds, normalizeWorlds } from '../core/worlds.js';

/**
 * «Энциклопедия миров» lives in its own file, not in extension_settings: the settings are rewritten as a whole on every change
 * of any extension and would swell with seven hundred cards. SillyTavern's user-files API keeps it as an ordinary file in
 * <user data>/user/files (the same place the Data Bank uses):
 *   POST /api/files/upload { name, data: base64 }  → writes (replaces) the file atomically
 *   GET  /user/files/<name>                        → reads it
 * A file name may hold only letters, digits, _ - and a dot (SillyTavern checks this).
 *
 * Rules the store keeps:
 *  - a file that cannot be read is never overwritten silently: it is copied aside and saving is blocked until the user decides;
 *  - once per session the file, as it was loaded, is copied to the backup file;
 *  - writes go one after another, so the latest state always wins.
 */
export const WORLDS_FILE = 'zakulisie-worlds.json';
export const WORLDS_BACKUP_FILE = 'zakulisie-worlds-backup.json';
export const WORLDS_BROKEN_FILE = 'zakulisie-worlds-broken.json';
export const FILES_UPLOAD_URL = '/api/files/upload';
export const filesUrl = name => `/user/files/${name}`;

/** UTF-8 text → base64 (btoa alone breaks on Cyrillic); chunked so a big file does not overflow the call stack. */
export function toBase64(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function createWorldsStore({ context, fetchImpl, setTimer = setTimeout, clearTimer = clearTimeout, debounceMs = 800 } = {}) {
  const http = (...args) => (fetchImpl ?? globalThis.fetch)(...args);
  const ctx = () => {
    const value = typeof context === 'function' ? context() : context;
    if (!value) throw new Error('SillyTavern context is unavailable.');
    return value;
  };

  let blocked = false; // the file on disk is unreadable: do not overwrite it
  let backedUp = false;
  let chain = Promise.resolve();
  let timer = null;
  let pending = null;

  async function upload(name, text) {
    let response;
    try {
      response = await http(FILES_UPLOAD_URL, { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify({ name, data: toBase64(text) }) });
    } catch (error) {
      throw new Error(`Нет связи с сервером SillyTavern: ${error?.message ?? error}`);
    }
    if (!response.ok) throw new Error(`Файл «${name}» не сохранился (HTTP ${response.status}).`);
  }

  async function readRaw() {
    let response;
    try {
      response = await http(filesUrl(WORLDS_FILE), { cache: 'no-store' });
    } catch (error) {
      throw new Error(`Нет связи с сервером SillyTavern: ${error?.message ?? error}`);
    }
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Файл «${WORLDS_FILE}» не прочитался (HTTP ${response.status}).`);
    return response.text();
  }

  /** → { status: 'empty' | 'ok' | 'broken', data, error? }. A missing file is an empty encyclopedia, not an error. */
  async function load() {
    const raw = await readRaw();
    if (raw == null || !raw.trim()) {
      blocked = false;
      return { status: 'empty', data: emptyWorlds() };
    }
    let data;
    try {
      data = normalizeWorlds(JSON.parse(raw));
    } catch (error) {
      blocked = true;
      try { await upload(WORLDS_BROKEN_FILE, raw); } catch { /* the original stays on disk anyway */ }
      return { status: 'broken', data: emptyWorlds(), error: error?.message ?? String(error) };
    }
    blocked = false;
    if (!backedUp) {
      backedUp = true;
      try { await upload(WORLDS_BACKUP_FILE, raw); } catch (error) { console.warn('[Zakulisie] Backup of the encyclopedia was not written.', error); }
    }
    return { status: 'ok', data };
  }

  /** The user chose to start over after a broken file: saving is allowed again (the broken copy is kept aside). */
  function allowOverwrite() {
    blocked = false;
  }

  function write(data) {
    if (blocked) return Promise.reject(new Error('Файл энциклопедии не читается, сохранение остановлено, чтобы его не затереть.'));
    const checked = normalizeWorlds(data);
    const text = JSON.stringify(checked);
    const job = chain.then(() => upload(WORLDS_FILE, text)).then(() => checked);
    chain = job.catch(() => {}); // one failed write does not stop the next ones
    return job;
  }

  /** Save now (writes are queued, the latest wins). */
  function save(data) {
    cancelTimer();
    pending = null;
    return write(data);
  }

  function cancelTimer() {
    if (timer != null) { clearTimer(timer); timer = null; }
  }

  /** Save a moment later: typing in a field does not write the file on every keystroke. */
  function saveSoon(data) {
    pending = data;
    cancelTimer();
    timer = setTimer(() => {
      timer = null;
      const next = pending;
      pending = null;
      if (next) write(next).catch(error => console.error('[Zakulisie] Encyclopedia save failed.', error));
    }, debounceMs);
  }

  /** Send the waiting change right now (on closing the window, on leaving the page). */
  function flush() {
    cancelTimer();
    const next = pending;
    pending = null;
    return next ? write(next) : chain.then(() => null);
  }

  return { load, save, saveSoon, flush, allowOverwrite, get blocked() { return blocked; }, get hasPending() { return pending != null; } };
}
