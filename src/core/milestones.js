/**
 * Milestones of a relationship: what were «воспоминания». They live among the events (state.knowledge.events) with a mark
 * `bond: { ids, intensity }`, so one happening is written once: who saw it is the event's, why the pair feels as it does is the mark's.
 * The narrator gets the milestones of a pair next to its line (core/prompt.js).
 */
import { createOperation } from './operations.js';
import { uniqueId } from './ids.js';

/** The milestones of exactly these two (a mark of two people), oldest first. */
export function pairMilestones(state, fromId, toId) {
  return (state.knowledge?.events ?? [])
    .filter(event => !event.disabled && event.bond?.ids?.length === 2 && event.bond.ids.includes(fromId) && event.bond.ids.includes(toId));
}

/** Milestones of one person or of a company of three and more: they go to the narrator once, not on every line among them. */
export function groupMilestones(state) {
  return (state.knowledge?.events ?? []).filter(event => !event.disabled && event.bond && event.bond.ids.length !== 2);
}

/** A milestone in the shape the prompt reads records in: text, who knows it (witnesses and those told), whom it is about. */
export function milestoneRecord(state, event) {
  const told = (state.knowledge?.learned ?? []).filter(entry => entry.eventId === event.id && !entry.disabled).map(entry => entry.entityId);
  return { id: event.id, text: event.text, intensity: event.bond?.intensity ?? 3, createdAt: event.createdAt, participantIds: event.bond?.ids ?? [], knownBy: [...new Set([...event.witnessIds, ...told])] };
}

/** Every memory still kept the old way: [{ memory, relationshipId?, shared? }]. */
function oldMemories(state) {
  const found = [];
  for (const relation of Object.values(state.relationships ?? {})) {
    for (const memory of relation.memories ?? []) found.push({ memory, relationshipId: relation.id, ids: [relation.from, relation.to] });
  }
  for (const memory of state.records?.memories ?? []) found.push({ memory, shared: true, ids: memory.participantIds ?? [] });
  return found;
}

/**
 * The journal operations that move the old memories into the events with a milestone mark, and take them out of the old lists.
 * A memory a reply wrote keeps that reply's messageId: a swipe of that reply still takes the milestone away with it.
 */
export function memoryMigration(state, { now = new Date().toISOString() } = {}) {
  const messageOf = new Map();
  for (const operation of state.operations ?? []) {
    if (operation.type === 'memory.add' && operation.messageId != null) {
      const id = typeof operation.payload?.item === 'string' ? operation.payload.itemId : operation.payload?.item?.id;
      if (id) messageOf.set(id, operation.messageId);
    }
  }
  const taken = new Set((state.knowledge?.events ?? []).map(event => event.id));
  const operations = [];
  for (const { memory, relationshipId, shared, ids } of oldMemories(state)) {
    const text = String(memory?.text ?? '').trim();
    const messageId = messageOf.get(memory?.id);
    const meta = () => ({ id: uniqueId('milestone'), transactionId: 'migration:milestones', reason: 'Воспоминание стало вехой пары', timestamp: now, ...(messageId != null ? { messageId } : {}) });
    if (text) {
      let eventId = `milestone-${memory.id}`;
      while (taken.has(eventId)) eventId += '-1';
      taken.add(eventId);
      const witnessIds = [...new Set([...(memory.knownBy ?? []), ...ids])];
      operations.push(createOperation('event.add', {
        item: { id: eventId, text, witnessIds, bond: { ids, intensity: memory.intensity ?? 3 }, ...(memory.createdAt ? { createdAt: memory.createdAt } : {}) },
      }, meta()));
      if (memory.disabled) operations.push(createOperation('knowledge.toggle', { kind: 'event', itemId: eventId, disabled: true }, meta()));
    }
    operations.push(createOperation('memory.remove', shared ? { shared: true, itemId: memory.id } : { relationshipId, itemId: memory.id }, meta()));
  }
  return operations;
}
