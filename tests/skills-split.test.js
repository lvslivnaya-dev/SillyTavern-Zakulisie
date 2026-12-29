import test from 'node:test';
import assert from 'node:assert/strict';
import { divideSkills, needsSplit, parseSplit, skillUnits } from '../src/core/skills-split.js';
import { makeSection } from '../src/core/character-cards.js';
import { DEFAULT_GATE, normalizeGate } from '../src/integration/lore-gate.js';

test('skills are divided by sentences: every one lands in exactly one half, nothing is rewritten', () => {
  const units = skillUnits('Дерётся ногами. Готовит по воскресеньям.\n\nСтреляет метко. Водит плохо.');
  const parts = divideSkills(units, parseSplit('Вот: {"daily":[2,4]}'));
  assert.equal(parts.combat, 'Дерётся ногами.\n\nСтреляет метко.');
  assert.equal(parts.daily, 'Готовит по воскресеньям.\n\nВодит плохо.');
  assert.throws(() => parseSplit('не знаю'));
});

test('a card waits for the split until its everyday half has text; the everyday half goes always by default', () => {
  const skills = makeSection({ kind: 'skills', text: 'Бьёт.' });
  assert.equal(needsSplit([skills]), skills);
  assert.equal(needsSplit([skills, makeSection({ kind: 'daily', text: 'Готовит.' })]), null);
  assert.equal(normalizeGate({}).sections.daily.when, 'always');
  assert.equal(DEFAULT_GATE.sections.skills.when, 'fight');
});
