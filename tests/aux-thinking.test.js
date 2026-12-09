import test from 'node:test';
import assert from 'node:assert/strict';
import { auxGenerate, isOpenRouter } from '../src/integration/llm.js';

const aux = { mode: 'custom', url: 'https://openrouter.ai/api/v1', model: 'some/model', maxTokens: 1000 };
const context = { getRequestHeaders: () => ({}) };
async function asked(settings, answers) {
  const bodies = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (path, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify(answers[bodies.length - 1]), { status: 200 });
  };
  try { return { reply: await auxGenerate(context, settings, [{ role: 'user', content: 'x' }]).catch(error => error), bodies }; }
  finally { globalThis.fetch = real; }
}
const ok = { choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] };

test('OpenRouter is asked to answer without thinking, unless the box is off or the address is another one', async () => {
  assert.equal(isOpenRouter('https://openrouter.ai/api/v1'), true);
  assert.equal(isOpenRouter('https://openrouter.ai.example.com/v1'), false);
  assert.deepEqual(JSON.parse((await asked(aux, [ok])).bodies[0].custom_include_body), { reasoning: { enabled: false } });
  assert.equal((await asked({ ...aux, noThinking: false }, [ok])).bodies[0].custom_include_body, undefined);
  assert.equal((await asked({ ...aux, url: 'https://api.openai.com/v1' }, [ok])).bodies[0].custom_include_body, undefined);
});

test('a model that cannot stop thinking is asked again the usual way', async () => {
  const { reply, bodies } = await asked(aux, [{ error: { message: 'Reasoning is mandatory for this endpoint' } }, ok]);
  assert.equal(reply, 'OK');
  assert.equal(bodies[1].custom_include_body, undefined);
});

test('an answer eaten by thinking says so', async () => {
  const { reply } = await asked(aux, [{ choices: [{ message: { content: null }, finish_reason: 'length' }] }]);
  assert.match(reply.message, /на размышления/);
});
