/**
 * Hints about a trip, taken from the last post of the chat: «the heroes seem to have set out for X» (start the trip?) and «they seem to have arrived» (end it?).
 * Only a proposal: nothing starts or stops until the person answers the note under the post («Принять» / «Нет»). No model is asked: the words of the post are
 * compared with the places of the encyclopedia and a few verbs, so a wrong guess costs one click and never costs tokens. Pure: no DOM, no SillyTavern.
 */
import { ENTRY_GROUPS } from './worlds.js';
import { activeEntries } from './worlds-chat.js';
import { nameMatchers, narratorAllowed } from './worlds-prompt.js';
import { describeTrip, findRoute, formatSpan, modeGlyph, modesOf, normalizeTrip, rideModes } from './worlds-travel.js';

const GO = /(отправ|выдвин|двинул|двинем|поехал|поехали|выехал|выехали|поедем|поедут|едем|пошл[иа] в путь|пойд[её]м|идём|идем|направил|направля|плывём|плывем|поплыл|отплы|выступил|тронул|в путь|держ\S* путь)/;
const ARRIVE = /(прибыл|добрал|доехал|дошл|дошел|приплыл|вошл[иа] в|въехал|достигл|оказал[иа]сь в|очутил)/;
/** Words that tell the way of moving; the starting four by id, any other way by its name. */
const MODE_WORDS = Object.freeze({
  foot: /(пешк|пешая|пешими|на своих двоих)/,
  horse: /(верхом|на лошад|на коне|конн|скак|галоп|на жеребц)/,
  cart: /(повозк|телег|карет|фургон|обоз)/,
  car: /(на машине|машин[ауые]|за рул|автомобил|такси)/,
  ship: /(корабл|судн|парус|лодк|плыв|плыл|плавани|на борт|шхун|галеон)/,
});
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const placeTypes = new Set(ENTRY_GROUPS.place);

/** The regular expression for a way of moving: its known words, and the stems of the words of its name. */
function modeRegex(mode) {
  const parts = [];
  if (MODE_WORDS[mode.id]) parts.push(MODE_WORDS[mode.id].source);
  for (const word of norm(mode.name).split(/[^а-яa-z0-9]+/).filter(item => item.length >= 4)) parts.push(word.slice(0, Math.max(4, word.length - 2)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return parts.length ? new RegExp(parts.join('|')) : null;
}

/** Places of a text, in the order they stand in it: [{ entry, at }]. */
function placesIn(text, places, matchers) {
  const found = [];
  for (const entry of places) {
    let first = -1;
    for (const re of matchers.get(entry.id)) { const hit = re.exec(text); if (hit && (first < 0 || hit.index < first)) first = hit.index; }
    if (first >= 0) found.push({ entry, at: first });
  }
  return found.sort((a, b) => a.at - b.at);
}

/**
 * data, selection: the encyclopedia and the chat's choice of worlds;
 * ctx: { index (of the post), text, placeText (the place of the scene), narratorIds, trip (normalized, or null), now: { part, time, season, weather }, dismissed: [keys] }
 * → null, or { kind: 'start', key, trip, text, quote } / { kind: 'end', key, text, quote } / { kind: 'move', key, stopIndex, text, quote } (the party reached a stop of the route)
 */
export function suggestJourney(data, selection, ctx = {}) {
  const text = norm(ctx.text);
  if (!text.trim()) return null;
  const dismissed = new Set(ctx.dismissed ?? []);
  const worlds = new Map(data.worlds.map(world => [world.id, world]));
  const candidates = activeEntries(data, selection).filter(entry => narratorAllowed(worlds.get(entry.worldId)?.narrators, ctx.narratorIds) && narratorAllowed(entry.narrators, ctx.narratorIds));
  const places = candidates.filter(entry => placeTypes.has(entry.type));
  if (!places.length) return null;
  const names = Object.fromEntries(candidates.map(entry => [entry.id, entry.name]));
  const matchers = new Map(places.map(entry => [entry.id, nameMatchers(entry)]));
  const sentences = text.split(/[.!?…\n]+/).map(item => item.trim()).filter(Boolean);
  const original = String(ctx.text ?? '').split(/[.!?…\n]+/).map(item => item.trim()).filter(Boolean);
  const quoteOf = at => (original[at] ?? '').slice(0, 160);

  // a trip is on: has the party arrived?
  if (ctx.trip) {
    const key = `end|${ctx.index}|${ctx.trip.toId}`;
    if (dismissed.has(key)) return null;
    const goal = places.find(entry => entry.id === ctx.trip.toId);
    if (!goal) return null;
    const said = sentences.findIndex(sentence => ARRIVE.test(sentence) && placesIn(sentence, [goal], matchers).length);
    if (said >= 0) return { kind: 'end', key, text: `Похоже, герои прибыли: «${goal.name}». Закончить путь?`, quote: quoteOf(said) };
    // a stop of the route, ahead of the marked place, was reached: offer to move the mark there (nothing is changed without the answer)
    const info = describeTrip(data, ctx.trip, { conditions: ctx.now ?? {}, names });
    if (info?.ok) {
      for (const [index, stop] of info.stops.entries()) {
        if (index === 0 || index === info.stops.length - 1 || !stop.ahead) continue;
        const reached = places.find(entry => entry.id === stop.id);
        const said = reached ? sentences.findIndex(sentence => ARRIVE.test(sentence) && placesIn(sentence, [reached], matchers).length) : -1;
        const moveKey = `move|${ctx.index}|${stop.id}`;
        if (said >= 0 && !dismissed.has(moveKey)) return { kind: 'move', key: moveKey, stopIndex: index, text: `Похоже, герои дошли до «${stop.name}». Отметить это на пути?`, quote: quoteOf(said) };
      }
    }
    return null;
  }

  // no trip: did they set out?
  const scene = placesIn(norm(ctx.placeText), places, matchers).map(item => item.entry);
  const sceneIds = new Set(scene.map(entry => entry.id));
  const byId = new Map(places.map(entry => [entry.id, entry]));
  for (let at = 0; at < sentences.length; at += 1) {
    if (!GO.test(sentences[at])) continue;
    const named = placesIn(sentences[at], places, matchers).filter(item => !sceneIds.has(item.entry.id));
    if (!named.length) continue;
    const goal = named.at(-1).entry; // the goal usually comes last: «выехали из А в Б»
    const world = worlds.get(goal.worldId);
    const modes = modesOf(world);
    // the starting points: the place of the scene and what holds it
    const origins = [];
    for (const entry of scene) for (let cursor = entry, guard = 0; cursor && guard < 8; cursor = byId.get(cursor.parentId), guard += 1) if (!origins.some(item => item.id === cursor.id) && cursor.worldId === goal.worldId) origins.push(cursor);
    // the way of moving: named in the sentence, then in the post, else the first that has a road
    const all = [...modes, ...rideModes(data, goal.worldId, ctx.riders ?? [])];
    const named_modes = [sentences[at], text].map(source => all.filter(mode => modeRegex(mode)?.test(source))).find(list => list.length) ?? [];
    const order = [...named_modes, ...modes.filter(mode => !named_modes.includes(mode))];
    // a map with both places is the way first: its streets; else the roads between records
    const onMap = origin => (data.maps ?? []).find(map => map.kmPerPx > 0 && map.pins.some(pin => pin.entryId === origin.id) && map.pins.some(pin => pin.entryId === goal.id));
    for (const mode of order) {
      let from = origins.find(onMap);
      const map = from && onMap(from);
      if (!from) from = origins.find(origin => findRoute(data, goal.worldId, [origin.id, goal.id], mode).ok);
      if (!from) continue;
      const trip = normalizeTrip({ worldId: goal.worldId, fromId: from.id, toId: goal.id, modeId: mode.id, start: ctx.now ?? {}, ...(map ? { mapId: map.id } : {}) });
      const info = trip ? describeTrip(data, trip, { names }) : null;
      if (!info?.ok) continue;
      const key = `start|${ctx.index}|${goal.id}`;
      if (dismissed.has(key)) return null;
      return { kind: 'start', key, trip, text: `Похоже, герои отправились: «${from.name}» → «${goal.name}», ${modeGlyph(mode) ? `${modeGlyph(mode)} ` : ''}${mode.name}, около ${formatSpan(info.total.minutes)}. Запустить путь?`, quote: quoteOf(at) };
    }
  }
  return null;
}
