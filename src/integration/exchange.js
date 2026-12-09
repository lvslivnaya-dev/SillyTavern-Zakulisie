/**
 * What goes in and out of the encyclopedia besides notes of a folder: the file of a whole world (worlds-file.js) and the inbox of an AI
 * (inbox.js). This part reads and writes files and pictures; the rules are in those two.
 *
 * deps: { encyclopedia, library: { get(), set() }, context() → SillyTavern context, upload(dataUrl, name) → path, imageUrl(path),
 *         fetchImpl?, onNews(text), calendars?: { get() → [system], set([system]) } (the library of calendars: a calendar may come in) }
 */
import { packWorld, picturePaths, readWorldFile, unpackWorld } from './worlds-file.js';
import { INBOX_FILE, applyPending, runInbox } from './inbox.js';
import { parseSet, serializeSet } from './vault-set.js';
import { FILES_UPLOAD_URL, filesUrl, toBase64 } from './worlds-store.js';
import { uniqueId } from '../core/ids.js';

const INBOX_INTRO = '# Входящие Закулисья: сюда пишет ИИ (tools/zk.mjs), Закулисье забирает.';

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
}

export function createExchange({ encyclopedia, library, context, upload, imageUrl, fetchImpl, onNews = () => {}, calendars = { get: () => [], set: () => {} } }) {
  const http = (...args) => (fetchImpl ?? globalThis.fetch)(...args);
  const state = { pending: [], problems: [] };
  let chain = Promise.resolve();
  /** One thing at a time: two checks must not add one card twice. */
  const queued = job => { const next = chain.then(job); chain = next.catch(() => {}); return next; };

  async function ready() {
    await encyclopedia.load();
    if (encyclopedia.status !== 'ready') throw new Error('Энциклопедия не открылась.');
  }

  async function saveWorld(worldId, { pictures = false } = {}) {
    await ready();
    const pack = packWorld(encyclopedia.data, library.get(), worldId);
    const missing = [];
    if (pictures) {
      pack.pictures = {};
      for (const path of picturePaths(pack)) {
        try {
          const response = await http(imageUrl(path), { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          pack.pictures[path] = await blobToDataUrl(await response.blob());
        } catch (error) { console.warn('[Zakulisie] A picture was not put into the file.', path, error); missing.push(path); }
      }
    }
    return { name: pack.world.name, text: JSON.stringify(pack), entries: pack.entries.length, cards: pack.cards.length, pictures: Object.keys(pack.pictures ?? {}).length, missing: missing.length };
  }

  /** The text of a file → a new world here. Pictures of the file are stored anew; one that is neither in the file nor here is dropped. */
  async function loadWorld(text) {
    await ready();
    const pack = readWorldFile(text);
    const paths = new Map();
    let pictures = 0;
    let lost = 0;
    for (const path of picturePaths(pack)) {
      const dataUrl = pack.pictures?.[path];
      try {
        if (dataUrl) { paths.set(path, await upload(dataUrl, uniqueId('wfile'))); pictures += 1; continue; }
        const response = await http(imageUrl(path), { method: 'HEAD' });
        if (!response.ok) { paths.set(path, ''); lost += 1; }
      } catch (error) { console.warn('[Zakulisie] A picture of the file was not stored.', path, error); paths.set(path, ''); lost += 1; }
    }
    let result;
    encyclopedia.apply(data => { result = unpackWorld(data, library.get(), pack, { paths }); return result.data; });
    library.set(result.library);
    await encyclopedia.flush();
    return { name: result.world.name, entries: result.entries, cards: result.cards, pictures, lost, skipped: result.skipped };
  }

  async function readInbox() {
    const response = await http(filesUrl(INBOX_FILE), { cache: 'no-store' });
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`Входящие не прочитались (HTTP ${response.status}).`);
    return parseSet(await response.text());
  }

  /** Take the handled blocks out of the file. The file is read again first: the AI may have added more meanwhile. */
  async function forget(files) {
    if (!files.length) return;
    const gone = new Set(files.map(file => `${file.path}\n${file.text}`));
    const rest = (await readInbox()).filter(file => !gone.has(`${file.path}\n${file.text}`));
    const response = await http(FILES_UPLOAD_URL, { method: 'POST', headers: context().getRequestHeaders(), body: JSON.stringify({ name: INBOX_FILE, data: toBase64(serializeSet(rest, INBOX_INTRO)) }) });
    if (!response.ok) throw new Error(`Входящие не переписались (HTTP ${response.status}).`);
  }

  /** Look into the inbox: add what is new, keep what changes a card until the person decides. → { added, worlds, pending, problems } */
  const check = () => queued(async () => {
    const files = await readInbox();
    if (!files.length) { state.pending = []; return { added: [], worlds: [], pending: [], problems: [] }; }
    await ready();
    const before = encyclopedia.data;
    const result = runInbox(before, library.get(), files, { calendars: calendars.get() });
    if (result.data !== before) encyclopedia.apply(() => result.data, { silent: true });
    if (result.library !== library.get()) library.set(result.library);
    if (result.calendars !== calendars.get()) calendars.set(result.calendars);
    await encyclopedia.flush(); // the blocks leave the file only when the cards are saved
    await forget(result.done);
    const known = new Set(state.pending.map(item => `${item.path}\n${item.text}`));
    const news = result.pending.filter(item => !known.has(`${item.path}\n${item.text}`)).length;
    state.pending = result.pending;
    if (result.problems.length) state.problems = result.problems;
    if (result.added.length || news || result.problems.length) {
      onNews([result.added.length ? `добавлено карточек: ${result.added.length}` : '', result.worlds.length ? `новые миры: ${result.worlds.join(', ')}` : '', result.pending.length ? `изменения ждут вашего решения: ${result.pending.length}` : '', result.problems.length ? `не взято: ${result.problems.length}` : ''].filter(Boolean).join('; '));
      encyclopedia.apply(data => data); // redraw the windows
    }
    return result;
  });

  /** The person's word on the waiting changes: take the ticked ones, drop the rest of these blocks. */
  const decide = (changeIds, items = state.pending) => queued(async () => {
    await ready();
    let result;
    encyclopedia.apply(data => { result = applyPending(data, library.get(), items, changeIds, { calendars: calendars.get() }); return result.data; });
    if (result.library !== library.get()) library.set(result.library);
    if (result.calendars !== calendars.get()) calendars.set(result.calendars);
    await encyclopedia.flush();
    await forget(items);
    state.pending = state.pending.filter(item => !items.includes(item));
    return result;
  });

  return {
    saveWorld, loadWorld, check, decide,
    get pending() { return state.pending; },
    get problems() { return state.problems; },
    clearProblems() { state.problems = []; },
  };
}
