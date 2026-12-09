import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanContinueEnd, continueInstruction, joinContinuation, seamTail } from '../src/core/continue-seam.js';

test('a reply cut mid-word loses its unfinished sentence', () => {
  const clean = cleanContinueEnd('Он вошёл в комнату. Свет падал на стол.\n\nОна подняла глаза и сл');
  assert.equal(clean.text, 'Он вошёл в комнату. Свет падал на стол.');
  assert.equal(clean.cut, 'Она подняла глаза и сл');
});

test('a sentence end inside the last paragraph is kept', () => {
  const clean = cleanContinueEnd('Первый абзац здесь.\n\n«Иди сюда», — сказал он. Она шагнула, и');
  assert.equal(clean.text, 'Первый абзац здесь.\n\n«Иди сюда», — сказал он.');
});

test('a finished reply is left alone', () => {
  assert.equal(cleanContinueEnd('Всё сказано.'), null);
  assert.equal(cleanContinueEnd('Он молчал…  '), null);
  assert.equal(cleanContinueEnd('*Она улыбнулась*'), null);
  assert.equal(cleanContinueEnd('Текст.\n<phone>смс</phone>'), null);
  assert.equal(cleanContinueEnd(''), null);
});

test('a long unfinished tail only loses its broken word', () => {
  const long = `Начало. ${'слово '.repeat(300)}обор`;
  const clean = cleanContinueEnd(long);
  assert.ok(clean.text.endsWith('слово'));
  assert.equal(clean.cut, 'обор');
});

test('nothing is cut when almost the whole reply would go', () => {
  assert.equal(cleanContinueEnd(`Да. ${'слово '.repeat(30)}обор`.slice(0, 20)), null);
});

test('the seam loses the ellipsis the model opened with', () => {
  const head = 'Она подняла глаза.';
  assert.equal(joinContinuation(`${head} ...Он стоял у двери.`, seamTail(head)), `${head} Он стоял у двери.`);
  assert.equal(joinContinuation(`${head} … … Он стоял.`, seamTail(head)), `${head} Он стоял.`);
});

test('the seam loses a repeat of the old ending', () => {
  const head = 'Начало сцены. Она подняла глаза на него.';
  const mes = `${head} Она подняла глаза на него. И улыбнулась.`;
  assert.equal(joinContinuation(mes, seamTail(head)), `${head} И улыбнулась.`);
});

test('a paragraph break of the model is kept, a clean seam is not touched', () => {
  const head = 'Конец абзаца.';
  assert.equal(joinContinuation(`${head} \n\nНовый абзац.`, seamTail(head)), `${head}\n\nНовый абзац.`);
  assert.equal(joinContinuation(`${head} Дальше.`, seamTail(head)), null);
  assert.equal(joinContinuation('совсем другой текст', seamTail(head)), null);
});

test('the model is told where the text stops and not to open with an ellipsis', () => {
  const note = continueInstruction('и она подняла глаза.');
  assert.match(note, /«…и она подняла глаза\.»/);
  assert.match(note, /ellipsis/);
});
