import assert from 'node:assert/strict';
import test from 'node:test';
import { canonSheets, CANON_SHEETS_RULES } from '../src/integration/canon-sheets.js';

const past = 'between[Ран & Риндо & Сому] shared past (settled canon, never to be changed): Сому старше Рана / Её забрали на их глазах';

test('the shared past becomes a sheet of the pair, like the character sheets', () => {
  const { rest, block } = canonSheets(['relations: ...', past, 'between[Ран & Риндо] now: близки']);
  assert.deepEqual(rest, ['relations: ...', 'between[Ран & Риндо] now: близки']);
  assert.match(block, /^\[PAIR SHEETS — CANON/);
  assert.match(block, /## Ран & Риндо & Сому — what happened between them\n- Сому старше Рана\n- Её забрали на их глазах/);
  assert.ok(block.includes(CANON_SHEETS_RULES));
  assert.match(block, /\[\/PAIR SHEETS\]$/);
});

test('canon facts join the sheets and their own rule line leaves the relationship block', () => {
  const { rest, block } = canonSheets(['headcanon[Ран & Риндо]: любят друг друга', 'headcanon rule: only those named', 'other']);
  assert.deepEqual(rest, ['other']);
  assert.match(block, /## Canon facts\nheadcanon\[Ран & Риндо\]: любят друг друга/);
  assert.doesNotMatch(block, /headcanon rule:/);
});

test('without a past or canon facts nothing is taken out', () => {
  const lines = ['relations: ...', 'between[A & B] now: x'];
  assert.deepEqual(canonSheets(lines), { rest: lines, block: '' });
});

test('a fact she wrote herself goes under the canon rules too', () => {
  const fact = 'fact[Эмма] (known only to Эмма, Юки): Юки учится на программиста';
  const { rest, block } = canonSheets(['relations: ...', fact]);
  assert.deepEqual(rest, ['relations: ...']);
  assert.ok(block.includes(`## Canon facts\n${fact}`));
});
