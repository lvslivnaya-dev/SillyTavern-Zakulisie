import test from 'node:test';
import assert from 'node:assert/strict';
import { addStatus, renameWithMemory, standingLines, standingOf, updateStatus } from '../src/core/standing.js';

const state = () => ({ entities: { p: { id: 'p', name: 'Анна Петрова', aliases: [] }, k: { id: 'k', name: 'Кай', aliases: [] }, r: { id: 'r', name: 'Рин', aliases: [] } }, ui: {} });

test('a rename keeps the old name as another name and is written down', () => {
  const result = renameWithMemory(state(), 'p', 'Анна Иванова', { day: 5, why: 'вышла замуж' });
  assert.equal(result.name, 'Анна Иванова');
  assert.ok(result.aliases.includes('Анна Петрова'));
  assert.equal(result.standing.names[0].was, 'Анна Петрова');
  assert.throws(() => renameWithMemory(state(), 'p', 'Кай'), /другого героя/);
  assert.throws(() => renameWithMemory(state(), 'p', 'анна петрова'), /уже главное/);
});

test('statuses: several at once, marriage replaces dating, the same one is not written twice', () => {
  let s = state();
  s.ui.standing = addStatus(s, { a: 'p', b: 'k', kind: 'dating', day: 1 }).standing;
  s.ui.standing = addStatus(s, { a: 'p', bName: 'Лео', kind: 'dating', day: 2 }).standing;
  assert.equal(s.ui.standing.bonds.length, 2);
  assert.throws(() => addStatus(s, { a: 'k', b: 'p', kind: 'dating' }), /уже записан/);
  s.ui.standing = addStatus(s, { a: 'k', b: 'p', kind: 'marriedM', day: 9 }).standing;
  assert.deepEqual(s.ui.standing.bonds.map(bond => bond.kind).sort(), ['dating', 'marriedM']);
  const of = standingOf(s, 'p');
  assert.ok(of.bonds.some(bond => bond.label === 'в браке с' && bond.other === 'Кай'));
  s.ui.standing = updateStatus(s, s.ui.standing.bonds[0].id, bond => { bond.enabled = false; });
  assert.equal(standingLines(s, new Set(['p']), { today: 10 }).filter(line => line.startsWith('status')).length, 1);
});

test('the prompt tells the new name and the statuses of those on stage only', () => {
  const s = state();
  s.ui.standing = renameWithMemory(s, 'p', 'Анна Иванова', { day: 5 }).standing;
  s.ui.standing = addStatus({ ...s, ui: s.ui }, { a: 'k', b: 'p', kind: 'marriedM', day: 5 }).standing;
  const lines = standingLines(s, new Set(['p']), { today: 8 });
  assert.match(lines[0], /goes by "Анна Иванова"/);
  assert.match(lines[0], /recent/);
  assert.ok(lines.some(line => /Кай is married to/.test(line)));
  assert.deepEqual(standingLines(s, new Set(['r']), { today: 8 }), []);
});

test('the analyzer answer: a rename and statuses are parsed, bad ones dropped', async () => {
  const { parseAnalysis } = await import('../src/integration/analyzer.js');
  const data = parseAnalysis(JSON.stringify({ operations: [], renames: [{ id: 'p', name: ' Анна Иванова ', why: 'свадьба' }, { id: '', name: 'x' }], statuses: [{ a: 'k', b: 'p', kind: 'marriedM' }, { a: 'k', b: 'k', kind: 'dating' }] }));
  assert.deepEqual(data.renames, [{ id: 'p', name: 'Анна Иванова', why: 'свадьба' }]);
  assert.deepEqual(data.statuses, [{ a: 'k', b: 'p', kind: 'marriedM' }]);
});
