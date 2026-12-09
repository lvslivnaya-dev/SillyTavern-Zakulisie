/**
 * Folders for the characters of a world. They are ordinary folders of the library: under one top folder of the world (found by its
 * `worldId`, or adopted by the world's name), so a card in them still knows its world by the folder's path. Pure.
 */
import { addFolder, moveLibraryCharacters, removeFolder, NO_FOLDER_NAME } from './location-library.js';

const lower = value => String(value ?? '').trim().toLocaleLowerCase('ru-RU');

/** The top folder of a world, or null while it has none. */
export function worldRoot(library, world) {
  const tops = (library?.folders ?? []).filter(folder => !folder.parentId && !folder.hidden);
  return tops.find(folder => folder.worldId === world.id) ?? tops.find(folder => !folder.worldId && lower(folder.name) === lower(world.name)) ?? null;
}

/**
 * cards — the characters of the world. → { folders: [{ id, name, count }], loose: [cardId] }: the folders made for the world (empty ones
 * too) and any other folder that holds its cards; loose — the cards in no folder (the world's own top folder, «Без папки»).
 */
export function worldFolders(library, world, cards) {
  const all = library?.folders ?? [];
  const root = worldRoot(library, world);
  const loosely = folder => !folder || folder.hidden || folder.id === root?.id || (!folder.parentId && folder.name === NO_FOLDER_NAME);
  const byId = new Map(all.map(folder => [folder.id, folder]));
  const count = new Map();
  const loose = [];
  for (const card of cards) {
    if (loosely(byId.get(card.folderId))) loose.push(card.id);
    else count.set(card.folderId, (count.get(card.folderId) ?? 0) + 1);
  }
  const folders = all.filter(folder => !loosely(folder) && (count.has(folder.id) || (root && folder.parentId === root.id)))
    .map(folder => ({ id: folder.id, name: folder.name, count: count.get(folder.id) ?? 0 }))
    .sort((left, right) => left.name.localeCompare(right.name, 'ru-RU'));
  return { folders, loose };
}

/** The library with the world's top folder (made when missing) → { library, folder }. */
function withRoot(library, world) {
  const had = worldRoot(library, world);
  const made = had ? { library: structuredClone(library), folder: had } : addFolder(library, { name: world.name });
  const folder = made.library.folders.find(item => item.id === made.folder.id);
  folder.worldId = world.id;
  return { library: made.library, folder };
}

export function addWorldFolder(library, world, name) {
  const root = withRoot(library, world);
  const wanted = lower(name);
  if (root.library.folders.some(folder => folder.parentId === root.folder.id && lower(folder.name) === wanted)) throw new RangeError('Такая папка здесь уже есть');
  return addFolder(root.library, { name, parentId: root.folder.id });
}

/** Cards into a folder; '' — out of every folder. → { library, moved, skipped } (a card whose name is taken there stays where it was). */
export function moveToWorldFolder(library, world, cardIds, folderId = '') {
  const root = folderId ? { library, folder: { id: folderId } } : withRoot(library, world);
  return moveLibraryCharacters(root.library, cardIds, root.folder.id);
}

/** The folder goes, its cards stay (out of every folder). A folder that still holds something else is kept. → { library, removed, skipped } */
export function removeWorldFolder(library, world, folderId) {
  const inside = (library.characters ?? []).filter(card => card.folderId === folderId).map(card => card.id);
  const out = inside.length ? moveToWorldFolder(library, world, inside) : { library, skipped: [] };
  try { return { library: removeFolder(out.library, folderId).library, removed: true, skipped: out.skipped }; }
  catch { return { library: out.library, removed: false, skipped: out.skipped }; }
}
