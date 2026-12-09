import test from 'node:test';
import assert from 'node:assert/strict';
import { createTokenCounter } from '../src/integration/token-counter.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));

test('an estimate at once, the number of the tokenizer after it answered, and the estimate learns', async () => {
  let name = 'gemma';
  let updates = 0;
  const calls = [];
  const counter = createTokenCounter({
    tokenizer: () => async text => { calls.push(text.length); return Math.ceil(text.length / (name === 'gemma' ? 5 : 2)); },
    model: () => name,
    onUpdate: () => { updates += 1; counter.count('новый текст, пока числа показываются'); },
  });
  const text = 'а'.repeat(1000);
  assert.equal(counter.count(text), 286);
  counter.count(text);
  await settle();
  assert.deepEqual(calls, [1000], 'one question for one text, none from inside the redraw');
  assert.equal(updates, 1);
  assert.equal(counter.count(text), 200);
  assert.equal(counter.estimate('б'.repeat(100)), 20, 'small pieces use what was learnt');
  name = 'claude';
  assert.equal(counter.count(text), 286, 'numbers of another model are not reused');
  await settle();
  assert.equal(counter.count(text), 500);
});

test('without a tokenizer, or with one that fails, the estimate stays', async () => {
  const none = createTokenCounter({ tokenizer: () => null });
  assert.equal(none.count('а'.repeat(35)), 10);
  assert.equal(none.count(''), 0);
  const warn = console.warn;
  console.warn = () => {};
  try {
    const broken = createTokenCounter({ tokenizer: () => async () => { throw new Error('offline'); } });
    broken.count('а'.repeat(35));
    await settle();
    assert.equal(broken.count('а'.repeat(35)), 10);
  } finally { console.warn = warn; }
});
