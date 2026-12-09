import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLog, formatLog, getLog, logEvent } from '../src/integration/diagnostics.js';

test('diagnostics log keeps the newest entries and formats a copyable report', () => {
  clearLog();
  for (let index = 0; index < 160; index += 1) logEvent('info', `событие ${index}`);
  const entries = getLog();
  assert.equal(entries.length, 150);
  assert.equal(entries[0].message, 'событие 10');
  assert.equal(entries.at(-1).message, 'событие 159');

  clearLog();
  const originalError = console.error;
  console.error = () => {};
  try { logEvent('error', 'Сохранение не удалось', new Error('quota')); }
  finally { console.error = originalError; }
  const report = formatLog({ 'Автоанализ': 'вкл' });
  assert.match(report, /^Автоанализ: вкл/);
  assert.match(report, /\[error\] Сохранение не удалось — quota/);
});

test('diagnostics report says the log is empty after clearing', () => {
  clearLog();
  assert.match(formatLog(), /журнал пуст/);
});

test('timed: a slow step leaves one line in the log, a quick one nothing, the result and the error pass through', async () => {
  const { timed } = await import('../src/integration/diagnostics.js');
  clearLog();
  assert.equal(timed('быстрое', () => 42), 42);
  assert.equal(getLog().length, 0, 'a quick step is not written');
  const wait = ms => { const end = Date.now() + ms; while (Date.now() < end); };
  assert.equal(timed('медленное', () => { wait(30); return 'ok'; }, 10), 'ok');
  timed('медленное', () => { wait(30); }, 10);
  const lines = getLog().filter(entry => entry.message.startsWith('Медленно: медленное'));
  assert.equal(lines.length, 1, 'one line per label in ten seconds');
  assert.match(lines[0].message, /\d+ мс$/);
  assert.throws(() => timed('сломалось', () => { throw new Error('boom'); }), /boom/);
  clearLog();
});
