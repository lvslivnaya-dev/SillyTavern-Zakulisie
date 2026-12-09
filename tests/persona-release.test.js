import test from 'node:test';
import assert from 'node:assert/strict';
import { formerHasHistory, releaseFormerPersonas } from '../src/integration/scene-presence.js';

test('the persona worn before leaves the scene once; brought back by hand she stays; worn again she loses the mark', () => {
  const first = releaseFormerPersonas({ personaId: 'new', formerPersonas: ['old'] }, ['old', 'hero'], 5);
  assert.deepEqual(first.presentIds, ['hero']);
  assert.deepEqual(first.ui.sceneHand.old, { present: false, at: 5 });
  assert.deepEqual(first.ui.formerOff, ['old']);
  assert.equal(releaseFormerPersonas(first.ui, ['old', 'hero'], 9), null, 'added back by hand: left alone');
  const back = releaseFormerPersonas({ ...first.ui, personaId: 'old', formerPersonas: ['new'] }, ['new', 'hero'], 9);
  assert.deepEqual(back.presentIds, ['hero']);
  assert.equal(back.ui.sceneHand.old, undefined);
  assert.deepEqual(back.ui.formerOff, ['new']);
  assert.equal(releaseFormerPersonas({ personaId: 'new' }, ['hero'], 1), null);
});

test('worn for a moment is no history; a post as her, a line or an event is', () => {
  const base = { entities: { y: { name: 'Йозу', sourceId: '17.png' } }, relationships: {}, knowledge: { events: [{ personaRecord: 'r', witnessIds: ['y'] }] }, ui: {} };
  assert.equal(formerHasHistory(base, 'y', [{ is_user: false, name: 'TR', mes: 'Йозу' }, { is_user: true, name: 'Кайору' }]), false);
  assert.ok(formerHasHistory(base, 'y', [{ is_user: true, name: 'Йозу' }]));
  assert.ok(formerHasHistory(base, 'y', [{ is_user: true, name: '?', force_avatar: '/thumbnail?type=persona&file=17.png' }]));
  assert.ok(formerHasHistory({ ...base, relationships: { a: { from: 'x', to: 'y' } } }, 'y', []));
  assert.ok(formerHasHistory({ ...base, knowledge: { events: [{ witnessIds: ['y'] }] } }, 'y', []));
  assert.ok(formerHasHistory({ ...base, ui: { sceneHand: { y: { present: true, at: 0 } } } }, 'y', []));
});

test('in the chat of a world a persona switched off there is not taken, unless the chat was written as it', async () => {
  const { wornPersonaIsForeign } = await import('../src/core/world-cards.js');
  const on = { avatar: 'on.png' };
  assert.ok(wornPersonaIsForeign(on, 'off.png', 'Йозу', []));
  assert.ok(wornPersonaIsForeign({ avatar: '' }, 'off.png', 'Йозу', []), 'the card of the world has no persona of the tavern yet');
  assert.ok(!wornPersonaIsForeign(on, 'on.png', 'Кайору', []));
  assert.ok(!wornPersonaIsForeign(null, 'off.png', 'Йозу', []), 'no world, or no persona switched on in it');
  assert.ok(!wornPersonaIsForeign(on, 'off.png', 'Йозу', [{ is_user: true, force_avatar: 'User Avatars/off.png' }]));
  assert.ok(!wornPersonaIsForeign(on, 'off.png', 'Йозу', [{ is_user: true, name: 'Йозу' }]));
});
