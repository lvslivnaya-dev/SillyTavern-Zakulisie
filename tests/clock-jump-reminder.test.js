import test from 'node:test';
import assert from 'node:assert/strict';
import { clockJumpReminder, createReminders, createWorldCallbacks } from '../src/integration/world-actions.js';

test('a day forward tells the narrator that time has passed', () => {
  const text = clockJumpReminder({ day: 3, time: '22:00' }, { day: 4, time: '08:00' });
  assert.match(text, /forward by 10 h/);
  assert.match(text, /day 4, 08:00/);
  assert.ok(text.length <= 300);
});

test('the very first setting of an empty clock says nothing', () => {
  assert.equal(clockJumpReminder({ day: 0, time: '' }, { day: 1, time: '07:30' }), '');
});

test('the same moment says nothing; going back is only "the present"', () => {
  assert.equal(clockJumpReminder({ day: 2, time: '10:00' }, { time: '10:00' }), '');
  assert.match(clockJumpReminder({ day: 2, time: '10:00' }, { time: '09:00' }), /present moment/);
});

test('onSetClock leaves the reminder for the next reply', async () => {
  const state = { world: { clock: { day: 1, time: '23:00' } }, entities: {} };
  const reminders = createReminders();
  const callbacks = createWorldCallbacks({ getState: () => state, commitOperations: async () => {}, reminders });
  await callbacks.onSetClock({ day: 2, time: '08:00' });
  assert.equal(reminders.list().length, 1);
  assert.match(reminders.list()[0], /forward by 9 h/);
});
