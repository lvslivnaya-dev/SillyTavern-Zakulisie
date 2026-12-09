/**
 * The events of a scene, made from the list the scene was written from (scene-close.js) — one source for the chronicle
 * and for «who knows what». Every operation belongs to the scene (`scene:<id>`): a rebuild of the scene rolls them back
 * and writes them anew, so an edit, a swipe or a deletion never leaves an old event behind.
 *
 *   - an item that repeats an event already kept (other words, same people, same story day) is not a second event:
 *     those who heard it now learn it;
 *   - a retelling («Санзу рассказал верхушке…») is not a new happening: the listeners learn the event it retells;
 *   - a milestone of a pair (bond) goes on the event itself; the pair must be two known people;
 *   - an event she edited by hand (text, who knows, secret) is kept as she left it when the scene is rebuilt, never lost.
 */
import { uniqueId } from '../core/index.js';

/** The words of a text that carry meaning, cut to their start so Russian forms meet («убила», «убил» → «убил»). */
function stems(text) {
  return new Set(String(text ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').split(/[^\p{L}\d]+/u)
    .filter(word => word.length >= 4).map(word => word.slice(0, 5)));
}

/** How alike two texts are: the share of the shorter one's words the other has (0…1). */
export function likeness(left, right) {
  const a = stems(left);
  const b = stems(right);
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const word of a) if (b.has(word)) common += 1;
  return common / Math.min(a.size, b.size);
}

const dayOf = when => String(when ?? '').split(',')[0].trim();

/**
 * The event already kept that this item repeats: alike in words, sharing people, not on another story day.
 * `skip`: ids of events that do not count (this scene's own, being rewritten).
 */
export function twinEvent(events, item, ids, { when = '', skip = new Set(), threshold = 0.6 } = {}) {
  let best = null;
  for (const event of events ?? []) {
    if (skip.has(event.id) || event.lore) continue;
    if (when && event.when && dayOf(event.when) !== dayOf(when)) continue;
    const people = new Set([...(event.witnessIds ?? []), ...(event.bond?.ids ?? [])]);
    if (ids.length && people.size && !ids.some(id => people.has(id))) continue;
    const score = likeness(item.text, event.text);
    if (score >= threshold && (!best || score > best.score)) best = { event, score };
  }
  return best?.event ?? null;
}

/**
 * Operations for the events of a scene.
 * input: { sceneId, items, when (story time of the scene), state (as it is, this scene's old events already rolled back),
 *          resolveId(name) → entity id | null, kept: [events she edited by hand, as they stood] }
 * → { operations: [{ type, payload, reason }], items (each with eventId), report: { added, joined, retold, kept } }
 */
export function sceneEventOperations({ sceneId, items, when = '', state, resolveId, kept = [] }) {
  const operations = [];
  const add = (type, payload, reason) => operations.push({ type, payload, reason });
  const resolveAll = names => [...new Set((names ?? []).map(resolveId).filter(Boolean))].sort();
  const events = [...(state.knowledge?.events ?? [])];
  const report = { added: 0, joined: 0, retold: 0, kept: 0 };
  const now = new Date().toISOString();
  const learn = (event, ids, label) => {
    const knows = new Set([...(event.witnessIds ?? [])]);
    for (const entityId of ids) {
      if (knows.has(entityId)) continue;
      knows.add(entityId);
      add('learned.add', { item: { id: uniqueId('learned'), eventId: event.id, entityId, source: 'told' } }, `${label}: ${event.text}`);
    }
  };

  // her own edits first: the events she changed come back exactly as she left them
  for (const event of kept) {
    const { id, text, witnessIds = [], location, when: at, bond, own, detail, createdAt } = event;
    add('event.add', { item: { id, text, witnessIds, ...(location ? { location } : {}), ...(at ? { when: at } : {}), ...(bond ? { bond } : {}), ...(own ? { own: true } : {}), createdAt: createdAt ?? now } }, `Событие (правка сохранена): ${text}`);
    if (own && detail) add('event.update', { eventId: id, changes: { detail } }, 'Подробность секрета сохранена');
    for (const learned of event.learned ?? []) add('learned.add', { item: { id: uniqueId('learned'), eventId: id, entityId: learned.entityId, source: learned.source ?? 'told' } }, `Узнал(а): ${text}`);
    events.push(event);
    report.kept += 1;
  }

  const out = [];
  for (const raw of items ?? []) {
    const item = { ...raw };
    out.push(item);
    delete item.eventId;
    if (item.on === false) continue;
    const present = resolveAll(item.present);
    const told = resolveAll(item.told);
    const pair = resolveAll(item.bond?.pair);
    const bond = pair.length === 2 ? { ids: pair, intensity: item.bond.strength ?? 3 } : null;
    const people = [...new Set([...present, ...told, ...pair])];

    // a hand-kept event that says the same: the item is it
    const mine = kept.find(event => likeness(item.text, event.text) >= 0.6);
    if (mine) { item.eventId = mine.id; continue; }

    // a retelling carries the teller and the listeners in its words: it matches the event it retells more loosely
    const twin = twinEvent(events, item, people, { when: item.retold ? '' : when, threshold: item.retold ? 0.45 : 0.6 });
    if (twin) {
      item.eventId = twin.id;
      learn(twin, [...present, ...told], item.retold ? 'Узнаёт из рассказа' : 'Узнаёт');
      if (bond && !twin.bond) add('event.update', { eventId: twin.id, changes: { bond } }, `Веха пары: ${twin.text}`);
      report[item.retold ? 'retold' : 'joined'] += 1;
      continue;
    }
    const id = uniqueId('event');
    // a retelling of something never recorded: those who told and listened know it now
    const witnessIds = item.retold ? [...new Set([...present, ...told])] : present;
    const event = {
      id, text: item.text, witnessIds,
      ...(item.where ? { location: item.where } : {}),
      ...(when ? { when } : {}),
      ...(bond ? { bond } : {}),
      ...(item.secret ? { own: true } : {}),
      createdAt: now,
    };
    add('event.add', { item: event }, `${bond ? 'Веха пары' : 'Событие'}: ${item.text}`);
    events.push(event);
    item.eventId = id;
    if (!item.retold) learn(event, told, 'Узнаёт');
    report.added += 1;
  }
  return { operations, items: out, report, sceneId };
}

/** The transaction (and message id) a scene's operations carry. */
export const sceneTransaction = sceneId => `scene:${sceneId}`;
