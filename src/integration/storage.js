import { LEGACY_METADATA_KEY, METADATA_KEY } from './settings.js';

/**
 * Chat-bound storage. Every save is immediate: SillyTavern's clearChat() calls
 * cancelDebouncedMetadataSave() on chat exit, which silently discards any
 * pending debounced metadata write — debounced persistence loses data on
 * chat switch, so all commits must flush synchronously.
 */
export function createChatStorage(contextProvider, createState, normalizeState, onUnreadable = () => {}) {
  function context() {
    const value = contextProvider();
    if (!value) throw new Error('SillyTavern context is unavailable.');
    return value;
  }

  // The chat the state in memory was read from. On a new chat SillyTavern empties the metadata before it says the chat
  // has changed: a save in between would carry the whole old story into the new one.
  let loadedFrom;
  // A chat whose saved state cannot be read: it is never written over, so nothing is lost while the cause is repaired.
  let unreadable = false;
  const chatId = ctx => ctx.chatId ?? ctx.getCurrentChatId?.();
  const current = () => !unreadable && (loadedFrom === undefined || chatId(context()) === loadedFrom);

  function load() {
    try {
      const ctx = context();
      loadedFrom = chatId(ctx);
      unreadable = false;
      const raw = ctx.chatMetadata?.[METADATA_KEY];
      if (raw) return normalizeState(structuredClone(raw));
      // A chat started under Relationship Engine: adopt a copy of its state.
      // Its own key stays untouched; Kulisy saves only under METADATA_KEY.
      const legacy = ctx.chatMetadata?.[LEGACY_METADATA_KEY];
      if (legacy) {
        try {
          return normalizeState(structuredClone(legacy));
        } catch (error) {
          console.warn('[Kulisy] Relationship Engine state could not be adopted.', error);
        }
      }
      return createState();
    } catch (error) {
      console.error('[Kulisy] Failed to load chat state.', error);
      unreadable = true;
      onUnreadable(error);
      return createState();
    }
  }

  async function save(state) {
    const checked = normalizeState(structuredClone(state));
    const ctx = context();
    if (!current()) return checked;
    ctx.chatMetadata[METADATA_KEY] = checked;
    await ctx.saveMetadata();
    return checked;
  }

  async function clear() {
    const ctx = context();
    unreadable = false;
    delete ctx.chatMetadata[METADATA_KEY];
    await ctx.saveMetadata();
  }

  return { load, save, clear, current };
}
