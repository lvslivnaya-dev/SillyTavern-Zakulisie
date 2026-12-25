import test from 'node:test';
import assert from 'node:assert/strict';
import { stripFormLines, cleanGenerated } from '../src/integration/card-generate.js';

test('a questionnaire answer loses its questions and empty «нет» lines', () => {
  const out = stripFormLines('- Есть ли речевые дефекты, особенности произношения, акцент: нет.\n- Как звучит голос? Низкий, ровный.\n- Есть ли шрамы: на щеке тонкий шрам.\nКак только он входит: все замолкают.');
  assert.equal(out, 'Низкий, ровный.\nНа щеке тонкий шрам.\nКак только он входит: все замолкают.');
});

test('the cleaning of a generated section applies it, English questions too', () => {
  assert.equal(cleanGenerated('- What smell? tobacco and coffee\n- Are there speech defects: no.').text, 'Tobacco and coffee');
});
