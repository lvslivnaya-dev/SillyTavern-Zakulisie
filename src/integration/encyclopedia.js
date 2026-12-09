import { CHAT_PLACE_KEY, normalizePlaceMark, setPlaceMark, CHAT_JOURNEY_DISMISSED_KEY, CHAT_SELECTION_KEY, CHAT_TRIP_KEY, normalizeSelection, pruneSelection, setEntryOn, setWorldOn } from '../core/worlds-chat.js';
import { activeEntries } from '../core/worlds-chat.js';
import { describeTrip, normalizeTrip, setTripPosition } from '../core/worlds-travel.js';
import { suggestJourney } from '../core/worlds-journey.js';
import { placesForFacts } from '../core/worlds-facts.js';
import { migrateLocations } from './worlds-migrate.js';
import { liveData } from '../core/worlds.js';
import { normalizeEncyclopediaSettings, planEncyclopedia } from '../core/worlds-prompt.js';
import { chatWorldId, normalizePins, togglePin } from '../core/encyclopedia-pins.js';

/**
 * The encyclopedia as the windows use it: the data in memory (read once from the file, see worlds-store.js), changes applied
 * through the pure functions of core/worlds.js and saved a moment later, and the per-chat choice of which worlds and cards take part.
 *
 * state: { status: 'idle' | 'loading' | 'ready' | 'broken' | 'error', data, error }
 * deps:  { store (worlds-store.js), context() → SillyTavern context, onChange(), library: { get() }, settings(), saveSettings(),
 *          sceneContext() → { messages, place, narratorIds } (the last posts, the place of the scene, who narrates), promptSettings() → the encyclopedia's own settings,
 *          narrators() → [{ id, name }] (characters that can narrate), count(text) → tokens,
 *          findFacts({ messages, places }) → [{ entryId, fact }] (the model reads the last posts for new facts about places; only on a press of the button),
 *          lastReply() → { index, text } (the last post of the chat: a trip is guessed from it),
 *          travelContext() → { day, time, part, season, weather, seasons[] } (the story's clock, the season and the weather now: they start a trip and tell how far it has gone) }
 */
export function createEncyclopedia({ store, context, onChange = () => {}, library, settings, saveSettings, sceneContext, promptSettings, narrators, count, travelContext, lastReply, findFacts, onPinsChange = () => {}, ask = null }) {
  let state = { status: 'idle', data: null, error: '' };
  let loading = null;

  const changed = () => { try { onChange(); } catch (error) { console.error('[Zakulisie] Encyclopedia listener failed.', error); } };
  const set = next => { state = { ...state, ...next }; changed(); };

  async function load({ force = false } = {}) {
    if (state.status === 'ready' && !force) return state;
    if (loading) return loading;
    set({ status: 'loading', error: '' });
    loading = (async () => {
      try {
        const result = await store.load();
        if (result.status === 'broken') set({ status: 'broken', data: result.data, error: result.error });
        else set({ status: 'ready', data: result.data, error: '' });
      } catch (error) {
        set({ status: 'error', error: error?.message ?? String(error) });
      } finally {
        loading = null;
      }
      return state;
    })();
    return loading;
  }

  /**
   * Apply a change: fn(data) returns the new data, or { data, … } like the functions of core/worlds.js. Returns what fn returned.
   * `silent`: the page already shows the new value (a text typed into a field), so it is not redrawn.
   */
  function apply(fn, { silent = false } = {}) {
    if (state.status !== 'ready') throw new Error('Энциклопедия ещё не загрузилась.');
    const result = fn(state.data);
    const data = result && typeof result === 'object' && 'data' in result && 'worlds' in result.data ? result.data : result;
    if (!data || !Array.isArray(data.entries)) throw new TypeError('Изменение вернуло не энциклопедию.');
    state = { ...state, data };
    store.saveSoon(data);
    if (!silent) changed();
    return result;
  }

  /** After a broken file: start with an empty encyclopedia (the broken copy stays aside). */
  function startOver() {
    store.allowOverwrite();
    set({ status: 'ready', error: '' });
  }

  function selection() {
    try { return normalizeSelection(context()?.chatMetadata?.[CHAT_SELECTION_KEY]); } catch { return normalizeSelection(null); }
  }

  async function saveSelection(next) {
    const ctx = context();
    if (!ctx?.chatMetadata) throw new Error('Чат не открыт: выбор миров хранится в чате.');
    ctx.chatMetadata[CHAT_SELECTION_KEY] = state.data ? pruneSelection(next, state.data) : next;
    changed();
    await ctx.saveMetadata?.();
  }

  const switchWorld = (worldId, on) => saveSelection(setWorldOn(selection(), worldId, on));
  const switchEntry = (entryId, on) => saveSelection(setEntryOn(selection(), entryId, on));

  /** How many old «Локации» wait to be copied (0 once copied, or when the encyclopedia already has worlds). */
  function oldPlaces() {
    if (settings().worldsMigrated || state.status !== 'ready' || state.data?.worlds?.length) return 0;
    return library.get()?.locations?.length ?? 0;
  }

  async function migrate() {
    const result = await migrateLocations({ library, store, settings, saveSettings });
    if (result.status === 'migrated') await load({ force: true });
    return result;
  }

  /** The story's clock, the season and the weather now (what a trip starts from). Empty when nothing is known. */
  function travelNow() {
    try { return travelContext?.() ?? {}; } catch (error) { console.warn('[Zakulisie] The clock could not be read for a trip.', error); return {}; }
  }

  /** The places marked by hand in this chat: { here, going } (ids of records, '' — none). */
  function placeMark() {
    try { return normalizePlaceMark(context()?.chatMetadata?.[CHAT_PLACE_KEY]); } catch { return normalizePlaceMark(null); }
  }

  async function markPlace(entryId, mode, on) {
    const ctx = context();
    if (!ctx?.chatMetadata) throw new Error('Чат не открыт: отметка места хранится в чате.');
    ctx.chatMetadata[CHAT_PLACE_KEY] = setPlaceMark(placeMark(), entryId, mode, on);
    changed();
    await ctx.saveMetadata?.();
  }

  /** Who is here to ride a companion: the heroes of the scene and the persona, by name and by the id of their card. */
  function riders() {
    try {
      const names = [...(sceneContext?.()?.present ?? []), context()?.name1].filter(Boolean).map(String);
      const lower = new Set(names.map(name => name.toLocaleLowerCase('ru')));
      const cards = (library?.get?.()?.characters ?? []).filter(card => [card.name, ...(card.aliases ?? [])].some(name => lower.has(String(name).toLocaleLowerCase('ru'))));
      return [...names, ...cards.flatMap(card => [card.id, card.name])];
    } catch (error) { console.warn('[Zakulisie] Who can ride could not be read.', error); return []; }
  }

  /** The trip of this chat (null: none). */
  function trip() {
    try { return normalizeTrip(context()?.chatMetadata?.[CHAT_TRIP_KEY]); } catch { return null; }
  }

  /** Who narrates the open chat (ids of the characters). */
  function narratorIds() {
    try { return sceneContext?.()?.narratorIds ?? []; }
    catch (error) { console.warn('[Zakulisie] The narrator of the chat could not be read.', error); return []; }
  }

  /** What the tracker knows about the trip of this chat (core/worlds-travel.js describeTrip); the speed follows the part of the day, the season and the weather of now. null: no trip. */
  function tripInfo() {
    const current = trip();
    if (!current || state.status !== 'ready') return null;
    const now = travelNow();
    const names = Object.fromEntries(activeEntries(state.data, selection()).map(entry => [entry.id, entry.name]));
    return { trip: current, ...describeTrip(state.data, current, { conditions: { part: now.part, season: now.season, weather: now.weather }, ...(current.mapId ? { names } : {}) }) };
  }

  /** Set out: remembers the trip in the chat; the party starts in the first place of the route. */
  async function startTrip(raw) {
    const ctx = context();
    if (!ctx?.chatMetadata) throw new Error('Чат не открыт: путь хранится в чате.');
    const next = normalizeTrip({ ...raw, at: undefined });
    if (!next) throw new TypeError('В пути должны быть мир, откуда, куда и способ движения.');
    ctx.chatMetadata[CHAT_TRIP_KEY] = next;
    // on the road the marks «we are here / going» would argue with the trip
    if (next.mapId) delete ctx.chatMetadata[CHAT_PLACE_KEY];
    changed();
    await ctx.saveMetadata?.();
  }

  /** The person marks where the party is: { leg, fraction } (0 = in the first place of the route; see normalizePosition). */
  async function setTripAt(position) {
    const ctx = context();
    const current = trip();
    if (!ctx?.chatMetadata || !current) throw new Error('Путь не начат.');
    ctx.chatMetadata[CHAT_TRIP_KEY] = setTripPosition(current, position);
    changed();
    await ctx.saveMetadata?.();
  }

  /** The trip is over (or cancelled). */
  async function endTrip() {
    const ctx = context();
    if (!ctx?.chatMetadata) return;
    // who arrived by a map is marked as being there
    const info = trip()?.mapId ? tripInfo() : null;
    if (info?.ok && info.position.arrived) ctx.chatMetadata[CHAT_PLACE_KEY] = setPlaceMark(null, info.trip.toId, 'here', true);
    delete ctx.chatMetadata[CHAT_TRIP_KEY];
    changed();
    await ctx.saveMetadata?.();
  }

  /** A hint from the last post: the heroes seem to have set out / arrived (core/worlds-journey.js). null: nothing to ask. Only a proposal. */
  function journeyHint() {
    if (state.status !== 'ready' || !state.data?.worlds.length) return null;
    try {
      const reply = lastReply?.();
      if (!reply?.text) return null;
      const now = travelNow();
      const current = trip();
      const scene = sceneContext?.() ?? {};
      const dismissed = context()?.chatMetadata?.[CHAT_JOURNEY_DISMISSED_KEY];
      return suggestJourney(liveData(state.data), selection(), {
        riders: riders(), index: reply.index, text: reply.text, placeText: scene.place, narratorIds: scene.narratorIds, trip: current,
        now: { part: now.part, time: now.time, season: now.season, weather: now.weather }, dismissed: Array.isArray(dismissed) ? dismissed : [],
      });
    } catch (error) { console.warn('[Zakulisie] The trip could not be guessed from the post.', error); return null; }
  }

  /** New facts about the places of the scene, from the last posts (asks the model once). → { proposals: [{ entryId, name, fact }], asked, note } */
  async function findNewFacts() {
    if (state.status !== 'ready') throw new Error('Энциклопедия ещё не загрузилась.');
    if (!findFacts) throw new Error('Поиск фактов здесь не подключён.');
    const scene = sceneContext?.() ?? {};
    const places = placesForFacts(liveData(state.data), selection(), scene);
    if (!places.length) return { proposals: [], asked: 0, note: 'В сцене нет мест из энциклопедии (включите мир в этом чате и впишите место сцены): о чём спрашивать, не знаю.' };
    const messages = (scene.messages ?? []).slice(-8);
    if (!messages.length) return { proposals: [], asked: places.length, note: 'В чате пока нет сообщений.' };
    const found = await findFacts({ messages, places });
    const names = new Map(places.map(place => [place.id, place.name]));
    return { proposals: found.map(item => ({ entryId: item.entryId, name: names.get(item.entryId) ?? '?', fact: item.fact })), asked: places.length, note: '' };
  }

  /** «Принять»: set out, or end the trip. */
  async function acceptJourney(hint) {
    if (!hint) return;
    if (hint.kind === 'start') await startTrip(hint.trip);
    else if (hint.kind === 'move') await setTripAt({ leg: hint.stopIndex, fraction: 0 });
    else if (hint.kind === 'end') await endTrip();
  }

  /** «Нет»: do not ask about this again. */
  async function dismissJourney(hint) {
    const ctx = context();
    if (!hint?.key || !ctx?.chatMetadata) return;
    const list = Array.isArray(ctx.chatMetadata[CHAT_JOURNEY_DISMISSED_KEY]) ? ctx.chatMetadata[CHAT_JOURNEY_DISMISSED_KEY] : [];
    ctx.chatMetadata[CHAT_JOURNEY_DISMISSED_KEY] = [...list.filter(key => key !== hint.key), hint.key].slice(-40);
    changed();
    await ctx.saveMetadata?.();
  }

  /** What goes to the model now (core/worlds-prompt.js): every decision with its reason, the text, the tokens. null until the data is loaded. */
  function plan() {
    if (state.status !== 'ready') return null;
    let scene = {};
    try { scene = sceneContext?.() ?? {}; } catch (error) { console.warn('[Zakulisie] The scene could not be read for the encyclopedia.', error); }
    try { scene = { ...scene, cardNames: Object.fromEntries((library?.get?.()?.characters ?? []).map(card => [card.id, card.name])) }; } catch (error) { console.warn('[Zakulisie] The names of the cards could not be read for the clans.', error); }
    try { scene = { ...scene, cards: (library?.get?.()?.characters ?? []).map(card => ({ id: card.id, names: [card.name, ...(card.aliases ?? [])], raceId: card.raceId ?? '' })) }; } catch (error) { console.warn('[Zakulisie] The races of the cards could not be read.', error); }
    scene = { ...scene, mark: placeMark() };
    const journey = tripInfo();
    if (journey?.ok) scene = { ...scene, trip: { worldId: journey.trip.worldId, mapId: journey.trip.mapId, entryIds: journey.entryIds, line: journey.line, modeName: journey.mode.name, reach: journey.reach } };
    const options = { ...normalizeEncyclopediaSettings(promptSettings?.()), ...(count ? { count } : {}) };
    // The same data, the same posts and the same settings give the same answer: it is not made twice (the prompt, the window and the list ask on every redraw).
    let key = '';
    // (the way of counting changes when the tokenizer has told more: a probe of it is a part of the key)
    try { key = JSON.stringify([selection(), scene, options, count?.('я'.repeat(1000)) ?? 0]); } catch { key = ''; }
    if (key && planMemo && planMemo.data === state.data && planMemo.key === key) return planMemo.result;
    const result = planEncyclopedia(liveData(state.data), selection(), scene, options);
    planMemo = key ? { data: state.data, key, result } : null;
    return result;
  }
  let planMemo = null;

  // The world the tools (the map, the ties, the trip) work with and the card another window asks the encyclopedia to open: kept in memory, shared by all the windows.
  let activeWorldId = '';
  let wantedEntryId = '';
  const activeWorld = () => (state.data?.worlds.some(world => world.id === activeWorldId) ? activeWorldId : (state.data?.worlds[0]?.id ?? ''));
  const setActiveWorld = id => { activeWorldId = String(id ?? ''); };
  const requestFocus = entryId => { wantedEntryId = String(entryId ?? ''); changed(); };
  const takeFocus = () => { const id = wantedEntryId; wantedEntryId = ''; return id; };

  // The sections pinned to the bar of Zakulisie, and the one a pin asks the window to open.
  let wantedPlace = null;
  const pins = () => normalizePins(settings().encyclopediaPins);
  function pinSection(pin) {
    const next = togglePin(settings().encyclopediaPins, pin);
    settings().encyclopediaPins = next.pins;
    saveSettings();
    try { onPinsChange(next.pins); } catch (error) { console.error('[Zakulisie] The pins of the bar could not be drawn.', error); }
    changed();
    return next.pinned;
  }
  const requestPlace = pin => { wantedPlace = pin ? { group: pin.group, type: pin.type, ...(pin.cardId ? { cardId: pin.cardId } : {}) } : null; };
  /** The place a pin asked for, with the world of the open chat ('' = the gallery of worlds). Once; null when nothing was asked. */
  function takePlace() {
    const place = wantedPlace;
    wantedPlace = null;
    if (!place || state.status !== 'ready') return null;
    let narratorIds = [];
    try { narratorIds = sceneContext?.()?.narratorIds ?? []; } catch (error) { console.warn('[Zakulisie] The narrator of the chat could not be read.', error); }
    return { ...place, worldId: chatWorldId(state.data, selection(), narratorIds, activeWorldId) };
  }

  /** The world of the open chat ('' = no chat, or it has none): what «Карта», «Связи» and «Путь» open on. */
  function chatWorld() {
    if (state.status !== 'ready') return '';
    let narratorIds = [];
    try { narratorIds = sceneContext?.()?.narratorIds ?? []; } catch (error) { console.warn('[Zakulisie] The narrator of the chat could not be read.', error); }
    if (!narratorIds.length) return '';
    const found = chatWorldId(state.data, selection(), narratorIds, activeWorldId);
    return found || (state.data.worlds.find(world => Array.isArray(world.narrators) && world.narrators.some(id => narratorIds.includes(id)) && !world.archived)?.id ?? '');
  }

  return {
    pins, pinSection, requestPlace, takePlace, refresh: changed, chatWorld, ask,
    plan, narratorIds, riders, placeMark, markPlace, trip, tripInfo, startTrip, setTripAt, endTrip, travelNow, journeyHint, acceptJourney, dismissJourney, findNewFacts, narrators: () => { try { return narrators?.() ?? []; } catch { return []; } }, promptSettings: () => normalizeEncyclopediaSettings(promptSettings?.()),
    activeWorld, setActiveWorld, requestFocus, takeFocus,
    load, apply, startOver, selection, switchWorld, switchEntry, oldPlaces, migrate, flush: () => store.flush(),
    get status() { return state.status; },
    get data() { return state.data; },
    get error() { return state.error; },
  };
}
