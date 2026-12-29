import { emptyWorlds, normalizeWorlds, tidyMembers } from '../core/worlds.js';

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
 *
 * The same file also holds the people of the worlds: the old «library» (folders, cards of characters and personas, bonds, the old places
 * and things) lives under the key `library`, so there is one place on disk for everything the encyclopedia shows. The encyclopedia
 * itself never reads that key (normalizeWorlds ignores it); the store keeps it and writes it back with every save.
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
  let latest = null; // the last encyclopedia this store has seen (loaded or saved): what a change of the library is saved together with
  let libraryNow = null; // the people of the worlds as the file holds them; null = the file has none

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

  /**
   * → { status: 'empty' | 'ok' | 'broken', data, library, error? }. A missing file is an empty encyclopedia, not an error.
   * `library`: the people of the worlds as the file holds them (null: none yet, the first start after the move).
   */
  async function load() {
    const raw = await readRaw();
    if (raw == null || !raw.trim()) {
      blocked = false;
      latest = emptyWorlds();
      return { status: 'empty', data: latest, library: libraryNow };
    }
    let data;
    let library = null;
    try {
      const parsed = JSON.parse(raw);
      data = normalizeWorlds(parsed);
      library = parsed && typeof parsed.library === 'object' && !Array.isArray(parsed.library) ? parsed.library : null;
    } catch (error) {
      blocked = true;
      try { await upload(WORLDS_BROKEN_FILE, raw); } catch { /* the original stays on disk anyway */ }
      return { status: 'broken', data: emptyWorlds(), error: error?.message ?? String(error) };
    }
    blocked = false;
    // the library is taken from the file once; later reads of the encyclopedia must not roll back what the person changed since
    if (libraryNow == null) libraryNow = library;
    data = tidyMembers(data, libraryNow?.characters);
    latest = data;
    if (!backedUp) {
      backedUp = true;
      try { await upload(WORLDS_BACKUP_FILE, raw); } catch (error) { console.warn('[Zakulisie] Backup of the encyclopedia was not written.', error); }
    }
    return { status: 'ok', data, library: libraryNow };
  }

  /** The user chose to start over after a broken file: saving is allowed again (the broken copy is kept aside). */
  function allowOverwrite() {
    blocked = false;
  }

  function write(data) {
    if (blocked) return Promise.reject(new Error('Файл энциклопедии не читается, сохранение остановлено, чтобы его не затереть.'));
    const checked = tidyMembers(normalizeWorlds(data), libraryNow?.characters);
    latest = checked;
    const text = JSON.stringify(libraryNow ? { ...checked, library: libraryNow } : checked);
    const job = chain.then(() => upload(WORLDS_FILE, text)).then(() => checked);
    chain = job.catch(() => {}); // one failed write does not stop the next ones
    return job;
  }

  /**
   * The people of the worlds changed: keep them and write them with the encyclopedia a moment later (`now`: at once, → a promise).
   * Nothing is written until the file has been read (the encyclopedia is not known yet), and never over a file that cannot be read.
   * → true when the change is on its way to the file.
   */
  function setLibrary(library, { now = false } = {}) {
    libraryNow = library;
    if (blocked || !latest) return now ? Promise.resolve(false) : false;
    if (now) return save(pending ?? latest).then(() => true);
    saveSoon(pending ?? latest);
    return true;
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
    latest = data;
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

  return { load, save, saveSoon, flush, allowOverwrite, setLibrary, get library() { return libraryNow; }, get blocked() { return blocked; }, get hasPending() { return pending != null; } };
}
