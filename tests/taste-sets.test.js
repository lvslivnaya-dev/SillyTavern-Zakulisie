import assert from 'node:assert/strict';
import test from 'node:test';
import { addTaste, applyTasteSet, changeTasteSet, putTasteSet, renameTasteSet, tasteTemplate } from '../src/core/tastes.js';

const state = { ui: {}, entities: { a: { name: 'А' }, b: { name: 'Б' } } };

test('a template keeps only the words (once), and refuses an empty one', () => {
  let tastes = addTaste(state, 'a', { text: 'когда держат за запястья', kind: 'like', aware: 'hidden' }).tastes;
  tastes = addTaste({ ...state, ui: { tastes } }, 'a', { text: 'унижение', kind: 'limit' }).tastes;
  const template = tasteTemplate('  Покорный ', tastes.a.items);
  assert.equal(template.name, 'Покорный');
  assert.deepEqual(template.items, [{ text: 'когда держат за запястья' }, { text: 'унижение' }]);
  assert.equal(tasteTemplate('Д', [{ text: 'а' }, { text: ' А ' }]).items.length, 1);
  assert.equal(tasteTemplate('', tastes.a.items), null);
  assert.equal(tasteTemplate('x', []), null);
});

test('a template of the same name is replaced, others stay', () => {
  const one = tasteTemplate('Один', [{ text: 'а', kind: 'like' }]);
  const two = tasteTemplate('Два', [{ text: 'б', kind: 'like' }]);
  const again = tasteTemplate('один', [{ text: 'в', kind: 'dislike' }]);
  const sets = putTasteSet(putTasteSet(putTasteSet([], one), two), again);
  assert.equal(sets.length, 2);
  assert.equal(sets[0].id, one.id);
  assert.equal(sets[0].items[0].text, 'в');
});

test('applying a template adds to another subject and skips what is already there', () => {
  const template = tasteTemplate('Т', [{ text: 'шея', kind: 'like', aware: 'known' }, { text: 'крик', kind: 'dislike', aware: 'known' }]);
  const first = applyTasteSet(state, 'b', template);
  assert.equal(first.added, 2);
  const second = applyTasteSet({ ...state, ui: { tastes: first.tastes } }, 'b', template);
  assert.equal(second.added, 0);
  assert.equal(first.tastes.b.items.length, 2);
  assert.equal(state.ui.tastes, undefined);
});

test('kind and awareness are chosen when a template is put in', () => {
  const template = tasteTemplate('Т', [{ text: 'шея' }, { text: 'крик' }]);
  const result = applyTasteSet(state, 'b', template, { kind: 'limit', aware: 'hidden' });
  assert.deepEqual(result.tastes.b.items.map(item => [item.text, item.kind, item.aware]), [['шея', 'limit', 'hidden'], ['крик', 'limit', 'hidden']]);
  assert.deepEqual(applyTasteSet(state, 'b', template).tastes.b.items.map(item => [item.kind, item.aware]), [['like', 'known'], ['like', 'known']]);
});

test('renaming a template keeps its words, refuses an empty name, a missing template and a name that is taken', () => {
  const one = tasteTemplate('Любит держать за запястья и не отпускать', [{ text: 'держит за запястья' }]);
  const two = tasteTemplate('Два', [{ text: 'б' }]);
  const sets = putTasteSet(putTasteSet([], one), two);
  const renamed = renameTasteSet(sets, one.id, '  Запястья ');
  assert.equal(renamed[0].name, 'Запястья');
  assert.equal(renamed[0].id, one.id);
  assert.deepEqual(renamed[0].items, one.items);
  assert.equal(sets[0].name, 'Любит держать за запястья и не отпускать', 'the input stays as it was');
  assert.throws(() => renameTasteSet(sets, one.id, '   '), /название/);
  assert.throws(() => renameTasteSet(sets, 'nope', 'Х'), /не найден/);
  assert.throws(() => renameTasteSet(sets, one.id, 'два'), /уже есть/);
});

test('a card switches a template on and off in place: missing tastes are added, present ones only enabled, off keeps them', () => {
  const template = tasteTemplate('Т', [{ text: 'шея' }, { text: 'крик' }]);
  let tastes = addTaste(state, 'b', { text: 'Крик', kind: 'limit', aware: 'hidden' }).tastes;
  const on = changeTasteSet({ ...state, ui: { tastes } }, 'b', template, { on: true, kind: 'like', aware: 'known' });
  assert.equal(on.b.items.length, 2, 'the taste that was already there is not doubled');
  assert.equal(on.b.items.find(item => item.text === 'Крик').kind, 'limit', 'it keeps its own kind');
  assert.equal(on.b.items.find(item => item.text === 'шея').kind, 'like');
  const off = changeTasteSet({ ...state, ui: { tastes: on } }, 'b', template, { on: false });
  assert.ok(off.b.items.every(item => item.enabled === false));
  const back = changeTasteSet({ ...state, ui: { tastes: off } }, 'b', template, { on: true });
  assert.ok(back.b.items.every(item => item.enabled === true));
  const moved = changeTasteSet({ ...state, ui: { tastes: back } }, 'b', template, { kind: 'dislike', aware: 'unknown' });
  assert.ok(moved.b.items.every(item => item.kind === 'dislike' && item.aware === 'unknown'));
  assert.equal(changeTasteSet({ ...state, ui: { tastes: back } }, 'b', template, { drop: true }).b, undefined);
  assert.equal(state.ui.tastes, undefined);
});
