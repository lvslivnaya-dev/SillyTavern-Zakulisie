import test from 'node:test';
import assert from 'node:assert/strict';
import { checkNotes } from '../src/integration/notes-check.js';
import { entryTemplate } from '../src/integration/vault-set.js';

const note = (path, text) => ({ path, text });
const good = '---\nтип: город\nалиасы: [Аспен]\nродитель: "[[Вольтанес]]"\nсвязи:\n  - "[[Гиофан]] — путь на запад"\nкратко: "Город академии."\n---\n\n## Положение и дорога\nЗападные ворота.\n';

test('a note that follows the template has no problems', () => {
  const result = checkNotes([note('М/Аспенвич.md', good), note('М/Вольтанес.md', '---\nтип: страна\nкратко: "Север."\n---\n'), note('М/Гиофан.md', '---\nтип: город\nкратко: "Порт."\n---\n')]);
  assert.deepEqual(result.problems, []);
  assert.equal(result.cards, 3);
  assert.deepEqual(result.byType, { city: 2, country: 1 });
});

test('what would not load is an error: no type, an unknown type, no «кратко», a link to a card that is not there, the same card twice', () => {
  const result = checkNotes([
    note('a/Без типа.md', '---\nкратко: "x"\n---\n'),
    note('a/Чужой.md', '---\nтип: планета\nкратко: "x"\n---\n'),
    note('a/Пустая.md', '---\nтип: город\nкратко: ""\n---\n'),
    note('a/Ссылка.md', '---\nтип: город\nродитель: "[[Нигде]]"\nкратко: "x"\n---\n'),
    note('a/Дубль.md', '---\nтип: город\nкратко: "x"\n---\n'),
    note('b/Дубль.md', '---\nтип: город\nкратко: "y"\n---\n'),
  ]);
  const text = result.problems.filter(item => item.level === 'error').map(item => `${item.path}: ${item.text}`).join('\n');
  assert.match(text, /Без типа\.md: не загрузится: нет поля «тип»/);
  assert.match(text, /Чужой\.md: не загрузится: неизвестный тип «планета»/);
  assert.match(text, /Пустая\.md: пустое поле «кратко»/);
  assert.match(text, /Ссылка\.md: ссылка на карточку, которой нет: \[\[Нигде\]\]/);
  assert.match(text, /b\/Дубль\.md: второй раз «Дубль»/);
});

test('a link may lead to a note that is outside the checked files when it is told to be known', () => {
  const file = note('a/Город.md', '---\nтип: город\nродитель: "[[Вольтанес]]"\nкратко: "x"\n---\n');
  assert.equal(checkNotes([file]).problems.length, 1);
  assert.deepEqual(checkNotes([file], { known: ['Вольтанес'] }).problems, []);
});

test('what the card does not have is a warning: a service field, a section that is not in the template, a place field on a thing, hints left in', () => {
  const result = checkNotes([note('a/Нож.md', '---\nтип: предмет\nстатус: канон\nродитель: "[[X]]"\nкратко: "Нож."\n---\n\n## Моя глава\nтекст\n\n## Как заполнять\nподсказка\n')], { known: ['X'] });
  const text = result.problems.map(item => `${item.level}: ${item.text}`).join('\n');
  assert.match(text, /warning: поле «статус»/);
  assert.match(text, /warning: поле «родитель» у карточки, которая не место/);
  assert.match(text, /warning: раздел «Моя глава» не из шаблона/);
  assert.match(text, /warning: в тексте остались подсказки/);
  assert.ok(result.problems.every(item => item.level === 'warning'));
});

test('a filled template of every type passes (the check agrees with the templates)', () => {
  for (const type of ['country', 'city', 'fauna', 'clan', 'item', 'system', 'room']) {
    const filled = entryTemplate(type).replace('кратко: ""', 'кратко: "Что-то."').replace(/\n%%\nКак заполнять[\s\S]*?\n%%\n/, '\n').replace(/%% .*? %%/g, 'Текст.')
      // sections that go «по словам» by their name are filled with words too
      .replace(/^слова:$/gm, 'слова: корм');
    const result = checkNotes([note(`a/${type}.md`, filled)]);
    assert.deepEqual(result.problems.map(item => item.text), [], type);
  }
});
