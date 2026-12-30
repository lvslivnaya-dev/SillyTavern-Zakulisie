import test from 'node:test';
import assert from 'node:assert/strict';
import { personaApi } from '../src/pud/integration/personas-api.js';

test('the world persona takes its character: locks of other personas to it go, the rest stay', () => {
  const descriptions = {
    'old.png': { connections: [{ type: 'character', id: 'World.png' }, { type: 'character', id: 'Other.png' }] },
    'mine.png': { connections: [{ type: 'character', id: 'World.png' }] },
    'plain.png': {},
  };
  const earlier = globalThis.SillyTavern;
  let saved = 0;
  globalThis.SillyTavern = { getContext: () => ({ powerUserSettings: { persona_descriptions: descriptions }, saveSettingsDebounced: () => { saved += 1; } }) };
  try {
    assert.equal(personaApi.releaseCharacter('World.png', 'mine.png'), 1);
    assert.deepEqual(descriptions['old.png'].connections, [{ type: 'character', id: 'Other.png' }]);
    assert.equal(descriptions['mine.png'].connections.length, 1);
    assert.equal(personaApi.releaseCharacter('World.png', 'mine.png'), 0);
    assert.equal(saved, 1);
  } finally { globalThis.SillyTavern = earlier; }
});
