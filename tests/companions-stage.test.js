import test from 'node:test';
import assert from 'node:assert/strict';
import { companionsOnStage } from '../src/core/companions-stage.js';

const data = {
  worlds: [{ id: 'w', name: 'Мир' }],
  entries: [
    { id: 'a', worldId: 'w', type: 'companion', name: 'Луна' },
    { id: 'b', worldId: 'w', type: 'companion', name: 'Герцо' },
    { id: 'c', worldId: 'w', type: 'companion', name: 'Поло' },
  ],
  members: [{ clanId: 'a', cardId: 'card:s' }, { clanId: 'c', name: 'Лерой' }],
};
const selection = { worlds: { w: true }, entries: {} };
const cards = [{ id: 'card:s', name: 'Сакралена', aliases: ['Лена'] }];

test('companions come to the drawer only with their owner on stage', () => {
  assert.deepEqual(companionsOnStage(data, selection, { cards, present: ['Лена'] }).map(item => [item.name, item.owners]), [['Луна', ['Сакралена']]]);
  assert.deepEqual(companionsOnStage(data, selection, { cards, present: ['Лерой'] }).map(item => item.name), ['Поло']);
  assert.deepEqual(companionsOnStage(data, selection, { cards, present: [] }), []);
});

test('the companions of the persona are there even when the scene does not list the persona', () => {
  assert.deepEqual(companionsOnStage(data, selection, { cards, present: ['Лерой'], persona: ['Сакралена'] }).map(item => item.name), ['Луна', 'Поло']);
});
