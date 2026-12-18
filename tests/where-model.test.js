import test from 'node:test';
import assert from 'node:assert/strict';
import { askWhere, buildWherePrompt, parseWhere } from '../src/integration/where-model.js';
import { auxEnabledFor, ownModelFor } from '../src/integration/llm.js';
import { SECRET_PATHS } from '../src/integration/backup.js';

const cast = [{ id: 'a', name: 'Манджиро' }, { id: 's', name: 'Санзу' }, { id: 'p', name: 'Шиному', persona: true }];

test('the prompt holds only the placement task: cast, previous lines, new text', () => {
  const messages = buildWherePrompt({ cast, before: [{ entityId: 's', text: 'наверху за балюстрадой' }], offstageBefore: [], text: 'Манджиро достал карамель.' });
  const user = messages[1].content;
  assert.match(messages[0].content, /who stands where/);
  assert.match(user, /s \(Санзу\): наверху за балюстрадой/);
  assert.match(user, /p = Шиному \(user persona\)/);
  assert.match(user, /Манджиро достал карамель/);
});

test('parseWhere keeps known ids only and nobody twice (the stage wins)', () => {
  const raw = '```json\n{"positions":[{"entityId":"a","text":"обнимает её"},{"entityId":"zzz","text":"чужой"}],"offstage":[{"entityId":"a","text":"в порту"},{"entityId":"s","text":"в порту"}]}\n```';
  const result = parseWhere(raw, ['a', 's', 'p']);
  assert.deepEqual(result.positions, [{ entityId: 'a', text: 'обнимает её' }]);
  assert.deepEqual(result.offstage, [{ entityId: 's', text: 'в порту' }]);
});

test('askWhere asks once and refuses an empty answer', async () => {
  let calls = 0;
  const context = { generateRaw: async () => { calls += 1; return '{"positions":[{"entityId":"s","text":"наверху"}],"offstage":[]}'; } };
  const result = await askWhere(context, { cast, before: [], offstageBefore: [], text: 'текст' });
  assert.equal(calls, 1);
  assert.equal(result.positions[0].text, 'наверху');
  await assert.rejects(askWhere({ generateRaw: async () => '{"positions":[],"offstage":[]}' }, { cast, before: [], offstageBefore: [], text: 'x' }), /не вернула/);
});

test('the model of «Кто где» is its own: never the shared auxiliary one, secret key is backed up apart', () => {
  const shared = { aux: { mode: 'custom', purposes: {} } };
  assert.equal(auxEnabledFor({ ...shared, whereModel: { mode: 'off' } }, 'where'), false);
  assert.equal(auxEnabledFor({ ...shared, whereModel: { mode: 'main' } }, 'where'), false);
  assert.equal(auxEnabledFor({ ...shared, whereModel: { mode: 'custom', url: 'u' } }, 'where'), true);
  assert.equal(ownModelFor({ whereModel: { mode: 'profile', profileId: 'x' } }, 'where').profileId, 'x');
  assert.ok(SECRET_PATHS.some(path => path.join('.') === 'whereModel.key'));
});
