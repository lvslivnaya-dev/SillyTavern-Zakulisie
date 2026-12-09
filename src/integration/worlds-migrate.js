import { entriesFromLibrary } from '../core/worlds.js';

/**
 * One-time copy of the old «Локации» (the library in extension settings) into the encyclopedia.
 *
 * Non-destructive: the old library stays exactly as it was, so nothing is lost and the old window keeps working
 * until the new one replaces it. The old folders become tags (a folder was a shelf: a fandom, a city, a story),
 * the old parent/child geography is kept as parentId, the first sentence of a description becomes the essence («Базовая информация»).
 * Everything lands in one world, «Мой мир»; moving cards to other worlds is done in the encyclopedia itself.
 *
 * It never overwrites anything: if the encyclopedia already has worlds, or its file cannot be read, nothing happens.
 * deps: { library: { get() }, store (worlds-store.js), settings() , saveSettings(), now() → ISO string, worldName? }
 * → { status: 'done' | 'nothing' | 'has-worlds' | 'broken' | 'migrated', entries?, error? }
 */
export async function migrateLocations({ library, store, settings, saveSettings, now = () => new Date().toISOString(), worldName = 'Мой мир' }) {
  if (settings().worldsMigrated) return { status: 'done' };
  const places = library.get()?.locations ?? [];
  if (!places.length) return { status: 'nothing' };
  const loaded = await store.load();
  if (loaded.status === 'broken') return { status: 'broken', error: loaded.error };
  if (loaded.data.worlds.length) return { status: 'has-worlds' };
  const { data } = entriesFromLibrary(library.get(), { worldName, kind: 'original' });
  await store.save(data);
  settings().worldsMigrated = now();
  saveSettings();
  return { status: 'migrated', entries: data.entries.length };
}
