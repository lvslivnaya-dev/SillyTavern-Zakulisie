import test from 'node:test';
import assert from 'node:assert/strict';
import { addWorld, emptyWorlds, essenceOf } from '../src/core/worlds.js';
import { guessType, importLorebook, planLorebook, readLorebook } from '../src/integration/lorebook-import.js';

const BOOK = {
  entries: {
    0: { uid: 0, key: ['Аспенвич', 'город академии'], keysecondary: [], comment: 'Город Аспенвич', content: 'Город на кромке вечной зимы. Здесь стоит магическая академия.', constant: false },
    1: { uid: 1, key: [], comment: 'Правила мира', content: 'В этом мире нет огнестрельного оружия.', constant: true },
    2: { uid: 2, key: ['чай', 'церемония'], keysecondary: ['дом'], comment: 'Чайные обряды', content: 'Чай подают гостям в начале разговора, отказ считается грубостью.' },
    3: { uid: 3, key: ['Война Трёх Королей', 'война'], comment: 'Война Трёх Королей', content: 'Началась в 412 году и длилась девять лет.' },
    4: { uid: 4, key: ['Рин'], comment: 'Рин', content: 'Name: Рин\nAge: 19\nPersonality: тихая' },
    5: { uid: 5, key: ['/мор[а-я]+/i'], comment: 'Серая хворь', content: 'Болезнь, которой болеют в порту.' },
    6: { uid: 6, key: ['пусто'], comment: 'Пустая', content: '' },
    7: { uid: 7, key: ['Клинок Рассвета'], comment: 'Клинок Рассвета', content: 'Меч старого короля.', disable: true },
  },
};

test('reads a World Info file, a character book and a bare list', () => {
  const info = readLorebook(JSON.stringify(BOOK));
  assert.equal(info.entries.length, 7);
  assert.equal(info.skipped, 1);
  const card = readLorebook(JSON.stringify({ spec: 'chara_card_v2', data: { character_book: { name: 'Мир Рин', entries: [{ keys: ['замок'], comment: 'Замок', content: 'Серый замок.', enabled: true, insertion_order: 3 }] } } }));
  assert.equal(card.name, 'Мир Рин');
  assert.equal(card.entries[0].order, 3);
  assert.equal(card.entries[0].disabled, false);
  assert.equal(readLorebook(JSON.stringify([{ keys: 'лес, чаща', content: 'Тёмный лес.' }])).entries[0].keys.length, 2);
  assert.throws(() => readLorebook('не json'), /JSON/);
  assert.throws(() => readLorebook('{"a":1}'), /entries/);
});

test('every entry gets a type and a rule, keys decide how it goes to the model', () => {
  const plan = planLorebook(readLorebook(JSON.stringify(BOOK)));
  const by = title => plan.find(item => item.title === title);
  assert.equal(by('Город Аспенвич').type, 'city');
  assert.equal(by('Город Аспенвич').rule, 'mention');
  assert.equal(by('Правила мира').rule, 'always');
  assert.equal(by('Чайные обряды').rule, 'keys');
  assert.equal(by('Война Трёх Королей').type, 'event');
  assert.equal(by('Серая хворь').type, 'disease');
  assert.equal(by('Серая хворь').rule, 'keys');
  assert.equal(by('Рин').type, 'person');
  assert.equal(by('Рин').include, false);
  assert.equal(by('Клинок Рассвета').include, false);
  assert.match(by('Клинок Рассвета').warnings.join(' '), /выключена/);
});

test('a title is read before the text', () => {
  assert.equal(guessType('Меч дракона', 'Город вдали').type, 'item');
  assert.equal(guessType('Хвостатые', 'Народ лесов живёт на юге.').type, 'folk');
  assert.equal(guessType('Что-то', 'Нечто непонятное').type, 'system');
});

test('the import keeps the original keys and makes names of the keys that are names', () => {
  const made = addWorld(emptyWorlds(), { name: 'Тест', kind: 'original' });
  const data = made.data;
  const worldId = made.world.id;
  const plan = planLorebook(readLorebook(JSON.stringify(BOOK)));
  const out = importLorebook(data, plan, { worldId });
  assert.equal(out.added, 5);
  const city = out.data.entries.find(entry => entry.name === 'Город Аспенвич');
  assert.equal(city.type, 'city');
  assert.deepEqual(city.sections[0].keys, ['Аспенвич', 'город академии']);
  assert.equal(city.sections[0].when, 'mention');
  assert.ok(city.aliases.includes('Аспенвич'));
  assert.equal(essenceOf(city).text.includes('вечной зимы'), true);
  const tea = out.data.entries.find(entry => entry.name === 'Чайные обряды');
  assert.equal(tea.sections[0].when, 'keys');
  assert.deepEqual(tea.sections[0].keys, ['чай', 'церемония', 'дом']);
  assert.deepEqual(tea.aliases, []);
  assert.equal(out.data.entries.find(entry => entry.name === 'Война Трёх Королей').type, 'event');
  assert.equal(out.data.entries.find(entry => entry.name === 'Правила мира').sections[0].when, 'always');
  // a second run adds nothing
  const again = importLorebook(out.data, plan, { worldId });
  assert.equal(again.added, 0);
  assert.equal(again.duplicates, 5);
});

test('two entries of one name stay two cards; a person is skipped when the person ticks it', () => {
  const made = addWorld(emptyWorlds(), { name: 'Тест', kind: 'original' });
  const data = made.data;
  const worldId = made.world.id;
  const book = { entries: [{ keys: ['магия'], comment: 'Магия', content: 'Первая.' }, { keys: ['магия'], comment: 'Магия', content: 'Вторая.' }, { keys: ['Рин'], comment: 'Рин', content: 'Name: Рин' }] };
  const plan = planLorebook(readLorebook(JSON.stringify(book)));
  plan[2].include = true;
  const out = importLorebook(data, plan, { worldId });
  assert.equal(out.added, 2);
  assert.deepEqual(out.skipped, ['Рин']);
  assert.deepEqual(out.data.entries.map(entry => entry.name).sort(), ['Магия', 'Магия (2)']);
});
