import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// «### Отношения: Имя» of a questionnaire must land as the plate about that card, never as a general section.
test('the inbox ties relationship plates to their people', () => {
  const source = fs.readFileSync(new URL('../src/integration/inbox.js', import.meta.url), 'utf8');
  assert.match(source, /tiedPlates\(sectionsFromParts\(draft\.sections\)/);
  assert.match(source, /about: other\.id/);
  assert.match(source, /import \{ cardByName \} from '\.\/card-bonds\.js'/);
});
