import { ruleForTitle } from '../src/core/worlds-templates.js';
/** Каркас мира: план проходит по всем категориям, памятки паспорта доходят до проверки ляпов и не доходят до рассказчика. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyWorlds, ENTRY_TYPES } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { PART_LABELS, STAGES } from '../src/core/world-passport.js';
import { emptySelection } from '../src/core/worlds-chat.js';
import { rulesForChronicle } from '../src/core/worlds-facts.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { passportText, readPassportNote } from '../src/integration/passport-note.js';
import { runInbox } from '../src/integration/inbox.js';
import { buildWorldBlock, parseWorld } from '../src/integration/world-analysis.js';
import { createDefaultState } from '../src/core/index.js';

test('every kind of card has its place in the plan, once, and the stages are the blocks of the skeleton', () => {
  const parts = STAGES.flatMap(stage => stage.parts);
  assert.equal(new Set(parts).size, parts.length);
  for (const type of ENTRY_TYPES) assert.ok(parts.includes(type), type);
  for (const part of parts) assert.ok(PART_LABELS[part], part);
  const skeleton = readFileSync(new URL('../set/skills/mir/karkas.md', import.meta.url), 'utf8');
  assert.deepEqual([...skeleton.matchAll(/^### (\d+)\. /gm)].map(match => Number(match[1])), STAGES.map((stage, at) => at));
});

test('the memos of the passport reach the check of slips, and the narrator never gets them', () => {
  const done = runInbox(emptyWorlds(), emptyLibrary(), [
    { path: 'Туман/Паспорт/паспорт.md', text: '---\nтип: паспорт\n---\n## Чего здесь нет\nНаручных часов.\n## Следствия\nЗимой не колдуют.\n## План\n- Общество: готово\n' },
    { path: 'Туман/Энциклопедия/Гавань.md', text: '---\nтип: город\nкратко: "Порт."\n---\n' },
  ]);
  assert.deepEqual(done.problems, []);
  const world = done.data.worlds[0];
  assert.equal(world.passport.lacks, 'Наручных часов.');
  assert.equal(world.passport.plan.law, 'done', 'a stage of the former plan is still understood');
  assert.equal(readPassportNote(passportText(world)).laws, 'Зимой не колдуют.');
  const selection = { ...emptySelection(), worlds: { [world.id]: true } };
  const rules = rulesForChronicle(done.data, selection);
  assert.match(rules, /Наручных часов/);
  assert.match(rules, /Зимой не колдуют/);
  assert.equal(rulesForChronicle(done.data, emptySelection()), '', 'a world that is off says nothing');
  assert.match(buildWorldBlock(createDefaultState(), 'текст', null, null, null, null, [], rules), /World rules[\s\S]*Наручных часов/);
  assert.doesNotMatch(buildWorldBlock(createDefaultState(), 'текст'), /World rules/);
  assert.doesNotMatch(planEncyclopedia(done.data, selection, { messages: ['Гавань'] }, { tokens: 5000 }).block, /Наручных|Зимой/);
  assert.deepEqual(parseWorld({ slips: [{ kind: 'world', quote: 'взглянул на часы', note: 'часов нет' }] }).slips.map(slip => slip.kind), ['world']);
});

test('where an expression comes from is told when it is named', () => {
  assert.equal(ruleForTitle('Откуда пошло'), 'named');
});
