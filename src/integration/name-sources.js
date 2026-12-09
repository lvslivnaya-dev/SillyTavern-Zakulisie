/**
 * Other names of a character found in the chat (the model says «this is the same person as ...»): the operations that add them. Pure.
 */
import { createOperation, uniqueId } from '../core/index.js';

/** The entity.upsert operations that add the names found: Map id → [names] (one manual transaction). */
export function aliasOperations(state, found) {
  if (!found.size) return [];
  const metadata = { transactionId: uniqueId('manual'), reason: 'Другие имена персонажа', timestamp: new Date().toISOString() };
  return [...found].filter(([id, names]) => state.entities?.[id] && names.length).map(([id, names]) => {
    const entity = state.entities[id];
    return createOperation('entity.upsert', { ...entity, aliases: [...(entity.aliases ?? []), ...names] }, metadata);
  });
}
