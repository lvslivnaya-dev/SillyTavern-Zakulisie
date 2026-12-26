/**
 * Moving pictures between the two storages (server user/images ↔ a folder on the computer).
 * In the folder, wardrobe pictures go into the tree «Гардероб/<полка>/<пол>/<раздел>/»,
 * named after the card; library pictures into kulisy-library.
 * Copy first, save the new paths, delete the old files last: if anything breaks midway,
 * every card still points at a file that exists.
 */
import { TREE_PREFIX, isTreeImage, storageOf } from './wardrobe-images.js';
import { treeDirFor } from './wardrobe-inbox.js';

/** How many pictures each storage holds: { server, folder }. */
export function countImages(wardrobe, library) {
  const counts = { server: 0, folder: 0 };
  for (const { path } of allImages(wardrobe, library)) counts[storageOf(path)] += 1;
  return counts;
}

/** [{ path, card? }] — a wardrobe picture knows its card (for the tree folder and the file name). */
function allImages(wardrobe, library) {
  const seen = new Map();
  for (const card of wardrobe?.cards ?? []) if (card.image && !seen.has(card.image)) seen.set(card.image, { path: card.image, card });
  for (const kind of ['locations', 'items']) for (const entry of library?.[kind] ?? []) if (entry.image && !seen.has(entry.image)) seen.set(entry.image, { path: entry.image });
  return [...seen.values()];
}

/** Does this picture still have to move? Wardrobe pictures in the folder belong in the tree. */
function needsMove({ path, card }, to) {
  if (to === 'server') return storageOf(path) === 'folder';
  return card ? !isTreeImage(path) : storageOf(path) === 'server';
}

const OLD_SHELF = new RegExp(`^${TREE_PREFIX}(?:Персона|Персонажи|Вещи)/`, 'i');

/**
 * Pictures still lying in the old folders «Гардероб/Персона», «Гардероб/Персонажи» and «Гардероб/Вещи» go to «<пол>/<раздел>» of their card,
 * and the cards follow them. A run cut short is finished by the next one: a file already moved, whose new path was not
 * saved, is found by its name in the new place.
 * deps: { getWardrobe(), setWardrobe(next), list() → [{ public }], move(path, dir) → new path, log?(level, text, error) }
 */
export async function tidyOldShelves(deps) {
  const old = new Map();
  for (const card of deps.getWardrobe()?.cards ?? []) {
    const image = String(card.image ?? '').replace(/^\/+/, '');
    if (OLD_SHELF.test(image) && !old.has(card.image)) old.set(card.image, { card, clean: image });
  }
  if (!old.size) return { moved: 0, failed: 0 };
  const present = new Set((await deps.list()).map(file => String(file.public)));
  const taken = new Set((deps.getWardrobe().cards ?? []).map(card => String(card.image ?? '').replace(/^\/+/, '')));
  let renamed = new Map();
  let moved = 0;
  let failed = 0;
  const save = () => {
    if (!renamed.size) return;
    const wardrobe = structuredClone(deps.getWardrobe());
    for (const card of wardrobe.cards) if (renamed.has(card.image)) card.image = renamed.get(card.image);
    deps.setWardrobe(wardrobe);
    renamed = new Map();
  };
  for (const [image, { card, clean }] of old) {
    const dir = treeDirFor(card);
    try {
      let next = '';
      if (present.has(clean)) next = await deps.move(clean, dir);
      else {
        const there = `${TREE_PREFIX}${dir}/${clean.split('/').at(-1)}`;
        if (present.has(there) && !taken.has(there)) next = there;
      }
      if (!next) { failed += 1; continue; }
      renamed.set(image, next);
      taken.add(next);
      moved += 1;
      if (renamed.size >= 20) save();
    } catch (error) {
      failed += 1;
      deps.log?.('warn', `Картинка не переложилась из старой папки: ${clean}`, error);
    }
  }
  save();
  return { moved, failed };
}

/**
 * deps: { getWardrobe(), setWardrobe(next), getLibrary(), setLibrary(next),
 *         copy(path, storage, tree?) → new path (tree: { dir, name } for a wardrobe card going to the folder),
 *         remove(path), log?(level, text, error) }
 * Returns { moved, failed, leftovers } — leftovers are old files that could not be deleted.
 */
export async function moveImages(to, deps) {
  if (to !== 'server' && to !== 'folder') throw new TypeError('Неизвестное хранилище картинок.');
  const pending = allImages(deps.getWardrobe(), deps.getLibrary()).filter(item => needsMove(item, to));
  const renamed = new Map();
  let failed = 0;
  for (const item of pending) {
    const tree = to === 'folder' && item.card ? { dir: treeDirFor(item.card), name: item.card.name || 'картинка' } : null;
    try { renamed.set(item.path, await deps.copy(item.path, to, tree)); }
    catch (error) { failed += 1; deps.log?.('warn', `Картинка не перенеслась: ${item.path}`, error); }
  }
  if (renamed.size) {
    const wardrobe = structuredClone(deps.getWardrobe());
    for (const card of wardrobe.cards ?? []) if (renamed.has(card.image)) card.image = renamed.get(card.image);
    const library = structuredClone(deps.getLibrary());
    for (const kind of ['locations', 'items']) for (const entry of library[kind] ?? []) if (renamed.has(entry.image)) entry.image = renamed.get(entry.image);
    deps.setWardrobe(wardrobe);
    deps.setLibrary(library);
  }
  let leftovers = 0;
  for (const old of renamed.keys()) {
    try { await deps.remove(old); }
    catch (error) { leftovers += 1; deps.log?.('warn', `Старая копия картинки не удалилась: ${old}`, error); }
  }
  return { moved: renamed.size, failed, leftovers };
}
