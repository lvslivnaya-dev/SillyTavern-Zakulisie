import test from 'node:test';
import assert from 'node:assert/strict';
import { READY_SYSTEMS } from '../src/core/calendar-system.js';
import { worldCalendarStep } from '../src/core/calendar.js';

const system = READY_SYSTEMS[0];

test('the calendar of the world comes by itself only into a chat that loses nothing by it', () => {
  assert.equal(worldCalendarStep({ anchor: '', events: [] }, system), 'apply');
  assert.equal(worldCalendarStep({ anchor: '', events: [], system }, system), 'same');
  assert.equal(worldCalendarStep({ anchor: '', events: [] }, null), 'same');
  assert.equal(worldCalendarStep({ anchor: '2026-01-01', events: [] }, system), 'busy');
  assert.equal(worldCalendarStep({ anchor: '', events: [{ id: 'e1' }] }, system), 'busy');
  assert.equal(worldCalendarStep({ anchor: '', events: [] }, system, { byHand: true }), 'busy');
  assert.equal(worldCalendarStep({ anchor: '', events: [{ id: `cal-holiday-${system.id}-0` }], system }, null), 'apply');
});
