import { HELP_EDITS_FILE, emptyHelpEdits, normalizeHelpEdits } from '../core/help-edits.js';
import { FILES_UPLOAD_URL, filesUrl, toBase64 } from './worlds-store.js';
import { cleanSvgText, isSvgDataUrl, svgTextOfDataUrl } from '../core/svg-clean.js';
import { uniqueId } from '../core/ids.js';

/** An svg lies among the user files of the tavern (the pictures server does not take it): /api/files/upload and /api/files/delete. */
export const SVG_FILE_DIR = 'user/files/';

/**
 * The corrections of the help live in their own small file in the user's files of SillyTavern (<user data>/user/files/zakulisie-help.json),
 * like the encyclopedia: a plain file that can be read and copied. A file that cannot be read is never overwritten silently.
 *
 *   status: 'idle' → 'loading' → 'ready' | 'error' | 'broken'
 *   data:   the corrections (core/help-edits.js)
 *   apply(fn): fn(edits) → new edits; kept at once and written to the file; the promise tells whether the file was written
 */
export function createHelpStore({ context, fetchImpl, upload, drop } = {}) {
  const http = (...args) => (fetchImpl ?? globalThis.fetch)(...args);
  const ctx = () => {
    const value = typeof context === 'function' ? context() : context;
    if (!value) throw new Error('Контекст SillyTavern недоступен.');
    return value;
  };
  let data = emptyHelpEdits();
  let status = 'idle';
  let error = '';
  let chain = Promise.resolve();

  async function load() {
    status = 'loading';
    error = '';
    try {
      const response = await http(filesUrl(HELP_EDITS_FILE), { cache: 'no-store' });
      if (response.status === 404) { data = emptyHelpEdits(); status = 'ready'; return; }
      if (!response.ok) throw new Error(`Файл «${HELP_EDITS_FILE}» не прочитался (HTTP ${response.status}).`);
      const raw = await response.text();
      if (!raw.trim()) { data = emptyHelpEdits(); status = 'ready'; return; }
      try { data = normalizeHelpEdits(JSON.parse(raw)); status = 'ready'; } catch (parseError) { status = 'broken'; error = parseError?.message ?? String(parseError); }
    } catch (loadError) {
      status = 'error';
      error = loadError?.message ?? String(loadError);
    }
  }

  async function write(edits) {
    let response;
    try {
      response = await http(FILES_UPLOAD_URL, { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify({ name: HELP_EDITS_FILE, data: toBase64(JSON.stringify(edits)) }) });
    } catch (writeError) {
      throw new Error(`Нет связи с сервером SillyTavern: ${writeError?.message ?? writeError}`);
    }
    if (!response.ok) throw new Error(`Файл «${HELP_EDITS_FILE}» не сохранился (HTTP ${response.status}).`);
  }

  function apply(change) {
    if (status === 'broken') return Promise.reject(new Error(`Файл правок справочника не читается (${error}); сохранение остановлено, чтобы его не затереть.`));
    data = normalizeHelpEdits(change(data));
    const edits = data;
    const job = chain.then(() => write(edits));
    chain = job.catch(() => {});
    return job;
  }

  /** A picture for a card: sent to the server (upload(dataUrl) → path). Missing when the store is not connected to image storage. */
  /** An svg is cleaned of everything that can run and put among the user files; any other picture goes the way `upload` says. */
  async function uploadSvg(dataUrl) {
    const text = cleanSvgText(svgTextOfDataUrl(dataUrl));
    // the server takes letters, digits, «_», «-» and «.» in a file name only: the «:» of an id goes
    const name = `${uniqueId('helpsvg').replace(/[^\w-]/g, '-')}.svg`;
    let response;
    try {
      response = await http(FILES_UPLOAD_URL, { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify({ name, data: toBase64(text) }) });
    } catch (sendError) {
      throw new Error(`Нет связи с сервером SillyTavern: ${sendError?.message ?? sendError}`);
    }
    if (!response.ok) throw new Error(`SVG не сохранился (HTTP ${response.status}).`);
    return `${SVG_FILE_DIR}${name}`;
  }
  const uploadImage = upload ? dataUrl => (isSvgDataUrl(dataUrl) ? uploadSvg(dataUrl) : upload(dataUrl)) : undefined;
  async function dropSvg(path) {
    const response = await http('/api/files/delete', { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify({ path }) });
    if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
  }
  /** A picture that no card shows any more goes off the server; a failure is only a leftover file, never an error for the person. */
  const dropImage = drop ? path => { Promise.resolve(path.startsWith(SVG_FILE_DIR) && path.toLowerCase().endsWith('.svg') ? dropSvg(path) : drop(path)).catch(() => {}); } : undefined;

  return { load, apply, uploadImage, dropImage, get data() { return data; }, get status() { return status; }, get error() { return error; } };
}

/** The same without a file (a window that is not connected to the files of the tavern): corrections last until the page is closed. */
export function createMemoryHelpStore() {
  let data = emptyHelpEdits();
  return { async load() {}, apply(change) { data = normalizeHelpEdits(change(data)); return Promise.resolve(); }, get data() { return data; }, get status() { return 'ready'; }, get error() { return ''; } };
}
