import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDGET_DEFAULT, budgetFromOld, createBudget, normalizeBudget } from '../src/core/budget.js';

test('the blocks take from one volume in turn; only what comes last is left without room', () => {
  const budget = createBudget({ total: 2000, count: text => Math.ceil(text.length / 4), perToken: () => 4 });
  assert.equal(budget.room(), 8000);
  assert.equal(budget.spend('a'.repeat(6000)), 1500);
  assert.equal(budget.left(), 500);
  budget.spend('b'.repeat(4000));
  assert.equal(budget.room(), 0);
});

test('the separate limits become one volume that holds all of them', () => {
  assert.equal(budgetFromOld({}), 16000);
  assert.ok(budgetFromOld({ cardsPromptCharacters: 100000, encyclopedia: { tokens: 50000 } }) > 80000);
  assert.equal(normalizeBudget('abc'), BUDGET_DEFAULT);
  assert.equal(normalizeBudget(10), 2000);
});
