import test from 'node:test';
import assert from 'node:assert/strict';
import { paintDays, weatherFor, weatherLine, BUILTIN_CLIMATES } from '../src/core/weather.js';
import { randomDays, weatherAlerts, weatherChanges } from '../src/core/weather-random.js';

function seeded(seed) {
  let a = seed;
  return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
}

test('random days: four stretches, the temperature moves and the weather turns every day, fit to the season', () => {
  const winter = BUILTIN_CLIMATES.find(item => item.id === 'north').months[0];
  for (let seed = 1; seed <= 60; seed += 1) {
    for (const [month, list] of [[winter, randomDays({ months: [winter, winter], rng: seeded(seed) })], [null, randomDays({ months: [null], rng: seeded(seed) })]]) {
      for (const day of list) {
        assert.deepEqual(day.parts.map(part => part.from), ['00:00', '07:00', '13:00', '19:00']);
        assert.ok(new Set(day.parts.map(part => part.temp)).size >= 3);
        assert.ok(new Set(day.parts.map(part => part.kind)).size >= 2);
        if (month) assert.ok(day.parts.every(part => !['rain', 'heat'].includes(part.kind) || part.temp > -5));
      }
    }
  }
});

test('painted random days are told as they are: no second shift by the part of the day', () => {
  const [made] = randomDays({ months: [null], rng: seeded(7) });
  const plan = paintDays({}, 3, [made]);
  const found = weatherFor({}, { plan, day: 3, part: 'night', time: '23:00' });
  assert.equal(found.temp, made.parts[3].temp);
});

test('warnings: only really bad weather, one of a kind a day, and they reach the model', () => {
  assert.deepEqual(weatherAlerts([{ when: 'today', stretches: [{ at: '00:00', kind: 'rain', temp: 10, text: 'моросит' }] }]), []);
  const alerts = weatherAlerts([
    { when: 'today', stretches: [{ at: '00:00', kind: 'cloudy', temp: 20, text: '' }, { at: '15:00', kind: 'storm', temp: 17, text: 'гроза' }, { at: '19:00', kind: 'storm', temp: 16, text: 'гроза' }] },
    { when: 'tomorrow', stretches: [{ at: '00:00', kind: 'snow', temp: -15, text: 'метель' }] },
  ]);
  assert.deepEqual(alerts.map(item => [item.when, item.id, item.at]), [['today', 'storm', '15:00'], ['tomorrow', 'blizzard', '00:00']]);
  const line = weatherLine({ kind: 'cloudy', temp: 20, alerts });
  assert.match(line, /warning.*today from 15:00: severe thunderstorm.*tomorrow: blizzard/);
});

test('what changes: later today and tomorrow', () => {
  assert.deepEqual(weatherChanges(
    [{ at: '00:00', kind: 'clear', temp: 15 }, { at: '13:00', kind: 'rain', temp: 14 }],
    [{ at: '00:00', kind: 'cloudy', temp: 6 }],
  ), ['С 13:00 дождь, +14°', 'Завтра холоднее на 8°', 'Завтра пасмурно']);
});
