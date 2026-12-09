/** `в_архив: да` puts a card or a record away (after the person's word); `убрать_разделы` removes sections of a card whole. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorlds } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { applyPending, runInbox } from '../src/integration/inbox.js';

const all = pending => new Set(pending.flatMap(item => item.changes.map(change => change.id)));

test('a card and a record go to the Archive only after the word; an unknown name is told', () => {
  const first = runInbox(emptyWorlds(), emptyLibrary(), [
    { path: 'Мир/Персонажи/Вэй.md', text: '### Voice\nТихий.\n' },
    { path: 'Мир/Энциклопедия/Род Юйлань.md', text: '---\nтип: род\n---\n## Происхождение и история\nСтарый род.\n' },
  ]);
  assert.equal(first.problems.length, 0, JSON.stringify(first.problems));
  const asked = runInbox(first.data, first.library, [
    { path: 'Мир/Персонажи/Вэй.md', text: '---\nв_архив: да\n---\n' },
    { path: 'Мир/Энциклопедия/Род Юйлань.md', text: '---\nв_архив: да\n---\n' },
    { path: 'Мир/Персонажи/Никто.md', text: '---\nв_архив: да\n---\n' },
  ]);
  assert.equal(asked.pending.length, 2);
  assert.equal(asked.problems.length, 1);
  assert.equal(asked.library.characters[0].worldId, first.library.characters[0].worldId, 'nothing moves before the word');
  const done = applyPending(asked.data, asked.library, asked.pending, all(asked.pending));
  assert.equal(done.applied, 2);
  assert.equal(done.library.characters[0].worldId ?? '', '');
  assert.equal(done.data.entries.find(entry => entry.name === 'Род Юйлань').archived, true);
});

test('a section named in убрать_разделы is removed whole', () => {
  const first = runInbox(emptyWorlds(), emptyLibrary(), [{ path: 'Мир/Персонажи/Тоф.md', text: '### Voice\nХриплый.\n\n### Шая\nПодруга.\n' }]);
  const asked = runInbox(first.data, first.library, [{ path: 'Мир/Персонажи/Тоф.md', text: '---\nубрать_разделы:\n  - "Шая"\n---\n### Voice\nХриплый.\n' }]);
  assert.deepEqual(asked.pending[0].changes.map(change => change.kind), ['section-remove']);
  const done = applyPending(asked.data, asked.library, asked.pending, all(asked.pending));
  assert.deepEqual(done.library.characters[0].sections.map(section => section.title).includes('Шая'), false);
});
