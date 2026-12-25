import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { cycleAhead, describeCycle } from '../src/core/cycle.js';
import { clockOf, monthView, normalizeCalendar, parseTypedDate, randomStart } from '../src/core/calendar.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Element = dom.window.Element;
const { mountChatOverlay } = await import('../src/integration/chat-overlay.js');

const calendar = normalizeCalendar({ anchor: '2025-04-01', events: [] });
const todayIso = '2025-04-10';
const monthOf = iso => monthView(calendar, iso || todayIso, { today: todayIso });
const tileOf = (bar, name) => [...document.querySelectorAll('.ku-tile')].find(item => item.querySelector('.ku-tile-name').textContent === name);
const opened = (bar, name) => tileOf(bar, name === 'Женский' || name === 'Погода' ? 'Время' : name).click();
const view = extra => ({ chips: true, cast: [{ id: 'm', name: 'Майки', present: true, persona: false }], leaks: [], director: { open: true, techOpen: true }, ...extra });

test('the calendar of the drawer: today is set there, an event gets any date, months turn', async () => {
  const saved = [];
  const today = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCalendarSave: event => { saved.push(event); }, onCalendarToday: value => { today.push(value); } });
  try {
    const data = { today: '10 апр', todayIso, monthOf, month: monthOf(), next: [] };
    overlay.render(view({ calendar: data }));
    const bar = document.getElementById('ku-scene-chips');
    tileOf(bar, 'Время').click();
    const click = action => bar.querySelector(`[data-ku-action="${action}"]`).click();
    const type = (field, value) => { const input = bar.querySelector(`[data-ku-field="${field}"]`); input.value = value; input.dispatchEvent(new window.Event('input', { bubbles: true })); };
    type('cal-today', '2025-05-02');
    click('dir-clock-save');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(today, [{ date: '2025-05-02' }]);
    click('dir-cal-new');
    assert.equal(bar.querySelector('[data-ku-field="cal-date"]').value, todayIso);
    type('cal-title', 'Экзамен');
    type('cal-date', '2025-06-15');
    click('dir-cal-save');
    assert.equal(saved[0].date, '2025-06-15');
    await new Promise(resolve => setTimeout(resolve, 0));
    const title = () => bar.querySelector('.ku-cal-title').textContent;
    const before = title();
    bar.querySelectorAll('[data-ku-action="dir-month"]')[1].click();
    assert.notEqual(title(), before);
  } finally { overlay.unmount(); }
});

test('the cycle lies on the dates, tells what comes and offers the signs', () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCycle: op => { sent.push(op); } });
  try {
    const cycle = { on: true, start: 10, length: 28, period: 5 };
    const clock = clockOf(calendar);
    overlay.render(view({ calendar: { today: '10 апр', todayIso, monthOf, month: monthOf(), next: [] }, cycle: { ...describeCycle(cycle, 10), name: 'Ая', people: [], monthOf, phaseOn: iso => ({ day: 10 + clock.daysBetween(todayIso, iso), number: 1, phase: 'period', label: 'Месячные', date: iso, past: iso <= todayIso }), ahead: cycleAhead(cycle, 10).map(item => ({ phase: item.phase, label: item.phase, from: '1', to: '' })) } }));
    const bar = document.getElementById('ku-scene-chips');
    opened(bar, 'Женский');
    assert.ok(bar.querySelector('.ku-cal-mini-cell.cyc-period'));
    assert.ok(bar.querySelectorAll('.ku-cycle-ahead .ku-cycle-dot').length >= 3);
    bar.querySelector('[data-ku-action="dir-cal-day"][data-iso="2025-04-08"]').click();
    [...bar.querySelectorAll('[data-ku-action="dir-cycle"]')].find(item => item.dataset.op === 'start-on').click();
    assert.deepEqual(sent.at(-1), { op: 'start-on', value: '8' });
    [...bar.querySelectorAll('.ku-cycle-signs .ku-chip')].find(item => item.textContent === 'тошнит').click();
    assert.deepEqual(sent.at(-1), { op: 'sign', id: 'nausea' });
  } finally { overlay.unmount(); }
});

test('a typed date and the drop-down calendar with the dice of a calendar of its own', async () => {
  const own = normalizeCalendar({ system: { id: 'y', name: 'Йорлуг', weekdays: ['а', 'б'], months: [{ name: 'Морвен', of: 'Морвена', days: 33 }, { name: 'Второй', days: 33 }] } });
  const clock = clockOf(own);
  for (const text of ['4136-2-5', '5.2.4136', '5 второй 4136 год']) assert.equal(parseTypedDate(text, clock), '4136-02-05');
  assert.equal(parseTypedDate('15 Морвена 4136', clock), '4136-01-15');
  assert.equal(parseTypedDate('40.1.4136', clock), '');
  assert.equal(parseTypedDate('8 апреля 2025'), '2025-04-08');

  const days = [];
  const weather = [];
  const times = [];
  const cycles = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onSetTime: value => { times.push(value.time); return true; }, onCalendarToday: value => { days.push(value.date); }, onWeather: value => { weather.push(value); }, onCycle: value => { cycles.push(value); } });
  try {
    const datePick = { todayIso: '', year: 4136, months: clock.monthNames, monthOf: iso => monthView(own, iso), random: year => randomStart(own, { year, random: () => 0.5 }) };
    overlay.render(view({ calendar: null, calendarCustom: true, datePick }));
    const bar = document.getElementById('ku-scene-chips');
    tileOf(bar, 'Время').click();
    const wait = () => new Promise(resolve => setTimeout(resolve, 0));
    bar.querySelector('[data-ku-action="dir-pick-open"]').click();
    assert.equal(bar.querySelector('[data-ku-field="pick-year"]').value, '4136');
    bar.querySelector('[data-ku-action="dir-pick-day"][data-iso="4136-01-07"]').click();
    await wait();
    assert.deepEqual(days, [], 'a day picked on the little calendar waits for «Сохранить»');
    bar.querySelector('[data-what="date"]').click();
    await wait();
    assert.deepEqual(days, [], 'the dice of a date only fill the field, the day does not change');
    bar.querySelector('[data-ku-action="dir-pick-open"]').click();
    bar.querySelector('[data-ku-action="dir-pick-day"][data-iso="4136-01-07"]').click();
    bar.querySelector('[data-ku-action="dir-clock-save"]').click();
    await wait();
    await wait();
    assert.deepEqual(days, ['4136-01-07']);
    bar.querySelector('[data-what="all"]').click();
    await wait();
    await wait();
    assert.match(days[1], /^4136-/);
    assert.match(times.at(-1), /^\d\d:\d\d$/);
    assert.deepEqual(weather, [{ random: true, from: 0, days: 1 }]);
    assert.deepEqual(cycles, [], 'без героини женский календарь не трогается');
    // a female persona: the dice set a random day of her calendar too
    overlay.render(view({ calendar: null, calendarCustom: true, datePick, cycle: { name: 'Уно' } }));
    bar.querySelector('[data-what="all"]').click();
    for (let step = 0; step < 4; step += 1) await wait();
    assert.deepEqual(cycles, [{ op: 'random' }]);
  } finally { overlay.unmount(); }
});
