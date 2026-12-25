import test from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, addLink, addWorld, emptyWorlds, updateEntry } from '../src/core/worlds.js';
import { emptySelection, setEntryOn, setWorldOn } from '../src/core/worlds-chat.js';
import { narratorAllowed, nameMatchers, normalizeEncyclopediaSettings, planEncyclopedia } from '../src/core/worlds-prompt.js';

/** A chat in which every world was switched on by hand (worlds without a narrator card are off by themselves). */
const everyWorld = () => ({ worlds: new Proxy({}, { get: () => true }), entries: {} });

function build() {
  let data = emptyWorlds();
  const w = addWorld(data, { name: 'Тарантрис', kind: 'original' });
  data = w.data;
  const add = spec => { const r = addEntry(data, { worldId: w.world.id, ...spec }); data = r.data; return r.entry; };
  const country = add({ type: 'country', name: 'Вольтанес', essence: 'Страна севера.', sections: [{ kind: 'essence' }, { title: 'Власть', text: 'Правит король.', when: 'scene' }] });
  const city = add({ type: 'city', name: 'Аспенвич', parentId: country.id, essence: 'Город академии.', sections: [{ kind: 'essence' }, { title: 'Внешний вид', text: 'Башни в склоне.', when: 'named' }, { title: 'Культура', text: 'Диспуты.', when: 'near' }, { title: 'Дорога', text: 'Перевал.', when: 'travel' }] });
  const shark = add({ type: 'fauna', name: 'Акула', essence: 'Хищник рифа.', sections: [{ kind: 'essence' }, { title: 'Питание', text: 'Ест рыбу.', when: 'keys', keys: ['рыба', 'кормить'] }, { title: 'Тайна', text: 'Это дух моря.', when: 'secret' }, { title: 'Всегда', text: 'Опасна.', when: 'always' }] });
  const wolf = add({ type: 'fauna', name: 'Волк', essence: 'Лесной хищник.', fields: { 'регионы': ['Вольтанес'] }, sections: [{ kind: 'essence' }, { title: 'Среда', text: 'Леса севера.', when: 'scene' }] });
  return { data, world: w.world, country, city, shark, wolf };
}
const scene = (messages, place = '') => ({ messages, place, narratorIds: ['narr.png'] });
const sentOf = plan => plan.items.filter(item => item.status === 'sent').map(item => `${item.entry.name}:${item.section.kind === 'essence' ? 'Суть' : item.section.title}`);

test('nothing named, nothing in the scene: only «always» goes (with its essence)', () => {
  const { data } = build();
  const plan = planEncyclopedia(data, everyWorld(), scene(['Привет.']));
  assert.deepEqual(sentOf(plan).sort(), ['Акула:Всегда', 'Акула:Суть']);
});

test('a card named in the recent posts sends its essence; case forms are found without a written declension', () => {
  const { data } = build();
  const plan = planEncyclopedia(data, everyWorld(), scene(['Они плыли мимо акулы, держась подальше от Аспенвича.']));
  const sent = sentOf(plan);
  assert.ok(sent.includes('Акула:Суть'));
  assert.ok(sent.includes('Аспенвич:Суть'), 'a stem with an ending finds «Аспенвича»');
  assert.ok(sent.includes('Аспенвич:Внешний вид'), '«named» section: named in the last posts');
  assert.ok(sent.includes('Аспенвич:Культура'), 'a «near» section goes when the card itself is named');
});

test('written declensions are used and a longer name is found as a whole phrase only', () => {
  const { data, world } = build();
  const made = addEntry(data, { worldId: world.id, type: 'region', name: 'Пояс вечной зимы', essence: 'Магический пояс.', words: [
    { word: 'Пояс', same: false, gen: 'Пояса', dat: 'Поясу', acc: 'Пояс', ins: 'Поясом', pre: 'Поясе' },
    { word: 'вечной', same: false, gen: 'вечной', dat: 'вечной', acc: 'вечную', ins: 'вечной', pre: 'вечной' },
    { word: 'зимы', same: false, gen: 'зимы', dat: 'зиме', acc: 'зиму', ins: 'зимой', pre: 'зиме' },
  ] });
  assert.ok(nameMatchers(made.entry).some(re => re.test('в поясе вечной зиме')), 'declined phrase');
  const hit = planEncyclopedia(made.data, everyWorld(), scene(['Мы зашли в Поясе вечной зиме далеко.']));
  assert.ok(sentOf(hit).includes('Пояс вечной зимы:Суть'));
  const miss = planEncyclopedia(made.data, everyWorld(), scene(['Пояс из кожи и вечной славы.']));
  assert.ok(!sentOf(miss).includes('Пояс вечной зимы:Суть'), 'words of the name apart are not the name');
});

test('the place of the scene: its «scene» sections go, so do those of the country that holds it, and creatures whose range it lies in', () => {
  const { data } = build();
  const plan = planEncyclopedia(data, everyWorld(), scene(['Тихо.'], 'Аспенвич, главная площадь'));
  const sent = sentOf(plan);
  assert.ok(sent.includes('Вольтанес:Власть'), 'the country holds the city');
  assert.ok(sent.includes('Аспенвич:Культура'), 'the place of the scene gets its «near» sections');
  assert.ok(sent.includes('Волк:Среда'), 'the range of the wolf: the scene lies in it');
  assert.ok(sent.includes('Волк:Суть'));
});

test('keys, secret and never', () => {
  const { data, shark } = build();
  const fed = planEncyclopedia(data, everyWorld(), scene(['Нужно кормить рыбу.']));
  assert.ok(sentOf(fed).includes('Акула:Питание'), 'a key word of the section, even if the card is not named');
  assert.ok(!sentOf(fed).includes('Акула:Тайна'));
  const secret = fed.items.find(item => item.section.title === 'Тайна');
  assert.match(secret.why, /секрет/);
  const never = planEncyclopedia(updateEntry(data, shark.id, { sections: shark.sections.map(section => (section.title === 'Всегда' ? { ...section, when: 'never' } : section)) }).data, everyWorld(), scene(['Привет.']));
  assert.deepEqual(sentOf(never), []);
});

test('a card or a world that is switched off in the chat sends nothing; a world without a narrator card is off by default', () => {
  const { data, shark, world } = build();
  assert.ok(sentOf(planEncyclopedia(data, everyWorld(), scene(['акула']))).includes('Акула:Суть'));
  assert.deepEqual(sentOf(planEncyclopedia(data, setEntryOn(everyWorld(), shark.id, false), scene(['акула']))).filter(name => name.startsWith('Акула')), []);
  assert.deepEqual(sentOf(planEncyclopedia(data, setWorldOn(emptySelection(), world.id, false), scene(['акула']))), []);
  const fandom = addWorld(data, { name: 'ТМ', kind: 'fandom' });
  const e = addEntry(fandom.data, { worldId: fandom.world.id, name: 'Майки', essence: 'Лидер.', sections: [{ kind: 'essence', when: 'always' }] });
  assert.ok(!sentOf(planEncyclopedia(e.data, emptySelection(), scene(['Майки']))).includes('Майки:Суть'));
  assert.ok(sentOf(planEncyclopedia(e.data, setWorldOn(everyWorld(), fandom.world.id, true), scene(['Майки']))).includes('Майки:Суть'));
});

test('near: what is tied by a link to a named card comes along with its basic information alone', () => {
  const { data, city, shark } = build();
  const linked = addLink(data, shark.id, city.id, 'водится рядом');
  const plan = planEncyclopedia(linked, everyWorld(), scene(['Там была акула.']));
  assert.ok(sentOf(plan).includes('Аспенвич:Суть'));
  assert.ok(!sentOf(plan).includes('Аспенвич:Культура'), 'the details of a neighbour wait until it is named');
  const alone = planEncyclopedia(data, everyWorld(), scene(['Там была акула.']));
  assert.ok(!sentOf(alone).includes('Аспенвич:Культура'));
});

test('the budget drops the least important first and says why', () => {
  const built = build();
  const data = updateEntry(built.data, built.city.id, { sections: [...built.city.sections, { title: 'Большое', text: 'слово '.repeat(400), when: 'near' }] }).data;
  const text = ['Акула, Аспенвич, Вольтанес и Волк.'];
  const full = planEncyclopedia(data, everyWorld(), scene(text, 'Аспенвич'), { tokens: 5000 });
  assert.equal(full.dropped, 0);
  const tight = planEncyclopedia(data, everyWorld(), scene(text, 'Аспенвич'), { tokens: 200 });
  assert.ok(tight.dropped > 0, 'something did not fit');
  assert.ok(tight.tokens <= 200 + 60, 'the block stays about within the budget (the wrapper rules are extra)');
  const dropped = tight.items.filter(item => item.status === 'dropped');
  assert.ok(dropped.every(item => /не влезло/.test(item.why)));
  assert.ok(sentOf(tight).includes('Акула:Всегда'), '«always» is kept first');
  assert.ok(tight.block.includes('ESTABLISHED WORLD CANON'));
});

test('narrators: a card or a world tied to chosen narrators is sent only to them', () => {
  const { data, shark, world } = build();
  const forOther = updateEntry(data, shark.id, { narrators: ['other.png'] }).data;
  assert.ok(!sentOf(planEncyclopedia(forOther, everyWorld(), scene(['акула']))).some(name => name.startsWith('Акула')));
  const forThis = updateEntry(data, shark.id, { narrators: ['narr.png'] }).data;
  assert.ok(sentOf(planEncyclopedia(forThis, everyWorld(), scene(['акула']))).includes('Акула:Суть'));
  const worldLimited = { ...data, worlds: data.worlds.map(item => (item.id === world.id ? { ...item, narrators: ['other.png'] } : item)) };
  assert.deepEqual(sentOf(planEncyclopedia(worldLimited, everyWorld(), scene(['акула']))), []);
  assert.equal(narratorAllowed('all', []), true);
  assert.equal(narratorAllowed(['a'], []), false);
});

test('settings are clamped', () => {
  assert.deepEqual(normalizeEncyclopediaSettings({ tokens: 5, recent: 999, named: 'x', send: false }), { send: false, tokens: 200, recent: 40, named: 3 });
  assert.deepEqual(normalizeEncyclopediaSettings(null), { send: true, tokens: 2500, recent: 8, named: 3 });
});

test('when something does not fit, the plan says how much room is missing and what limit would be enough; sending that limit fits everything', () => {
  const built = build();
  const data = updateEntry(built.data, built.city.id, { sections: [...built.city.sections, { title: 'Большое', text: 'слово '.repeat(400), when: 'near' }] }).data;
  const text = ['Акула, Аспенвич, Вольтанес и Волк.'];
  const tight = planEncyclopedia(data, everyWorld(), scene(text, 'Аспенвич'), { tokens: 200 });
  assert.ok(tight.dropped > 0);
  assert.ok(tight.short > 0 && tight.needed > 200);
  assert.equal(tight.suggestEnough, true);
  assert.equal(tight.suggest % 100, 0);
  const raised = planEncyclopedia(data, everyWorld(), scene(text, 'Аспенвич'), { tokens: tight.suggest });
  assert.equal(raised.dropped, 0, 'the suggested limit is really enough');
  const roomy = planEncyclopedia(data, everyWorld(), scene(text, 'Аспенвич'), { tokens: 100000 });
  assert.equal(roomy.short, 0);
  const huge = updateEntry(built.data, built.city.id, { sections: [...built.city.sections, ...Array.from({ length: 30 }, (_, index) => ({ title: `Огромное ${index}`, text: 'слово '.repeat(2000), when: 'near' }))] }).data;
  const over = planEncyclopedia(huge, everyWorld(), scene(text, 'Аспенвич'), { tokens: 100000 });
  assert.equal(over.suggestEnough, false, 'even the largest limit is not enough: the warning says so');
  assert.equal(over.suggest, 100000);
});

test('a name of several words with no forms written is found in any case: «в Серую гавань»', () => {
  const entry = { name: 'Серая гавань', aliases: [], words: [] };
  const hit = text => nameMatchers(entry).some(re => re.test(text));
  assert.ok(hit('они пришли в серую гавань'));
  assert.ok(hit('жизнь серой гавани тиха'));
  assert.ok(!hit('серая птица над гаванью'), 'the words must stand together');
  assert.ok(!hit('серый волк'));
});

test('a room: a new «Помещение» starts with its template; the layout of the flat goes while the scene is in any of its rooms, other rooms stay quiet', async () => {
  const { templateSections } = await import('../src/core/worlds-templates.js');
  const rules = Object.fromEntries(templateSections('room').map(section => [section.title, section.when]));
  assert.equal(rules['Планировка'], 'scene');
  assert.equal(rules['Что внутри'], 'scene');
  assert.equal(rules['Атмосфера и освещение'], 'near');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Город', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const flat = add({ type: 'room', name: 'Квартира Мины', sections: [{ kind: 'essence' }, { title: 'Планировка', text: 'Лестница на юге. Коридор идёт на север. Ванная в самом конце коридора, дверь слева.', when: 'scene' }] });
  add({ type: 'room', name: 'Ванная', parentId: flat.id, sections: [{ kind: 'essence' }, { title: 'Что внутри', text: 'Ванна у стены, зеркало над раковиной.', when: 'scene' }] });
  add({ type: 'room', name: 'Кухня', parentId: flat.id, sections: [{ kind: 'essence' }, { title: 'Что внутри', text: 'Стол у окна.', when: 'scene' }] });
  const plan = planEncyclopedia(data, everyWorld(), scene(['Привет.'], 'Ванная'));
  const sent = sentOf(plan);
  assert.ok(sent.includes('Квартира Мины:Планировка'), 'the layout of the flat goes: the bathroom is in it');
  assert.ok(sent.includes('Ванная:Что внутри'));
  assert.ok(!sent.some(text => text.startsWith('Кухня')), 'the kitchen is not the scene');
});

test('related species: a variant in the scene brings the general part of its base species (rule «рядом связанное»), not the other way round for unrelated animals', () => {
  const { data, world } = build();
  const hare = addEntry(data, { worldId: world.id, type: 'fauna', name: 'Заяц', essence: 'Ушастый зверёк.', sections: [{ kind: 'essence' }, { title: 'Повадки', text: 'Прыгает.', when: 'near' }] });
  const white = addEntry(hare.data, { worldId: world.id, type: 'fauna', name: 'Беляк', kinOf: hare.entry.id, essence: 'Зимой белый.' });
  const plan = planEncyclopedia(white.data, everyWorld(), scene(['Из-за куста выскочил беляк.']));
  const sent = sentOf(plan);
  assert.ok(sent.includes('Беляк:Суть'));
  assert.ok(sent.includes('Заяц:Повадки'), 'the base species goes with its variant');
  const none = sentOf(planEncyclopedia(white.data, everyWorld(), scene(['Из-за куста выскочил волк.'])));
  assert.ok(!none.includes('Заяц:Повадки'));
});

test('a secret section goes only to those who know it: when one of them is on stage, marked as theirs; nobody of them here, or nobody named: it stays', () => {
  const { data, shark } = build();
  const withKnows = knows => updateEntry(data, shark.id, { sections: shark.sections.map(section => (section.title === 'Тайна' ? { ...section, knows } : section)) }).data;
  const here = present => ({ ...scene(['Привет.']), present });
  // nobody named who knows: it does not go, and the reason says so
  const none = planEncyclopedia(withKnows([]), everyWorld(), here(['Рин']));
  assert.ok(!sentOf(none).includes('Акула:Тайна'));
  assert.match(none.items.find(item => item.section.title === 'Тайна').why, /не указано, кто знает/);
  // the ones who know are not on stage
  const away = planEncyclopedia(withKnows(['Мику', 'Рэн']), everyWorld(), here(['Рин']));
  assert.ok(!sentOf(away).includes('Акула:Тайна'));
  assert.match(away.items.find(item => item.section.title === 'Тайна').why, /никого из знающих/);
  assert.ok(!away.block.includes('Это дух моря.'), 'the text does not leak');
  // one of them is on stage (a nickname or another case of the letters ё/е does not matter)
  const near = planEncyclopedia(withKnows(['Мику', 'Рэн']), everyWorld(), here(['рэн', 'Рин']));
  assert.ok(sentOf(near).includes('Акула:Тайна'));
  assert.ok(sentOf(near).includes('Акула:Суть'), 'the essence goes with it, as with any section');
  assert.match(near.block, /### Тайна \[SECRET — known only to Мику, Рэн\]\nЭто дух моря\./);
  assert.match(near.block, /A section marked SECRET is known only to the people it names/, 'the rule for the model is there');
  // without a secret in the block the rule is not added
  assert.ok(!planEncyclopedia(data, everyWorld(), here(['Рин'])).block.includes('SECRET'));
  // no `present` given at all (an old caller): a secret stays at home
  assert.ok(!sentOf(planEncyclopedia(withKnows(['Рэн']), everyWorld(), scene(['Привет.']))).includes('Акула:Тайна'));
});

test('the kitchens of many houses: the bare word «кухня» does not bring them all; the house named with it does; the screen says what was found', () => {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Мир', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  add({ type: 'room', name: 'Кухня (Дом Милковичей)', essence: 'Кухня Милковичей.' });
  add({ type: 'room', name: 'Кухня (Дом Изаны)', essence: 'Кухня Изаны.' });
  add({ type: 'room', name: 'Кухня и столовая (Дом Изаны)', essence: 'Столовая Изаны.' });
  add({ type: 'city', name: 'Мизарис (город)', essence: 'Город.' });
  const run = text => planEncyclopedia(data, everyWorld(), scene([text]));
  assert.deepEqual(sentOf(run('Она пошла на кухню и поставила чайник.')), [], 'a kitchen of nobody in particular');
  assert.deepEqual(sentOf(run('Изана ждал её на кухне.')), ['Кухня (Дом Изаны):Суть']);
  assert.deepEqual(sentOf(run('Изана ждал её на кухне и столовой.')).sort(), ['Кухня (Дом Изаны):Суть', 'Кухня и столовая (Дом Изаны):Суть']);
  assert.deepEqual(sentOf(run('Приехали в Мизарис.')), ['Мизарис (город):Суть'], 'a lowercase bracket only describes the card: the bare name is enough');
  const item = run('Изана ждал её на кухне.').items.find(entry => entry.status === 'sent');
  assert.match(item.why, /последних \d+ постах встретилось «кухн/);
});

test('the members of a clan go to the model as a line of the clan, by the names of the cards they are bound to', async () => {
  const { addMember } = await import('../src/core/worlds.js');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Мир', kind: 'original' });
  const clan = addEntry(made.data, { worldId: made.world.id, type: 'clan', name: 'Род Вольт', essence: 'Правящий род.' });
  data = addMember(clan.data, clan.entry.id, { cardId: 'c1', role: 'правитель', branch: 'старшая' });
  data = addMember(data, clan.entry.id, { name: 'Дальний родич' });
  const plan = planEncyclopedia(data, everyWorld(), { ...scene(['Род Вольт собрался.']), cardNames: { c1: 'Безымянный правитель' } });
  assert.match(plan.block, /Члены рода\nБезымянный правитель — правитель \(старшая\); Дальний родич/);
  const quiet = planEncyclopedia(data, everyWorld(), { ...scene(['Привет.']), cardNames: { c1: 'Безымянный правитель' } });
  assert.equal(quiet.block, '', 'not named: nothing goes');
});

test('the people of an organization go to the model as «Участники», and come back from a note', async () => {
  const { MEMBER_TYPES } = await import('../src/core/worlds.js');
  const { entryTemplate } = await import('../src/integration/vault-set.js');
  assert.deepEqual([...MEMBER_TYPES], ['clan', 'organization', 'room', 'companion']);
  assert.match(entryTemplate('room'), /Имя — роль — что здесь его/);
  assert.match(entryTemplate('organization'), /члены: \[\]/);
  assert.match(entryTemplate('organization'), /Имя — роль — отдел/);
});

test('a regex key of a section is matched against the posts; a long one is kept whole; a broken one matches nothing', async () => {
  const { addEntry, addWorld, emptyWorlds, updateEntry } = await import('../src/core/worlds.js');
  const { planEncyclopedia } = await import('../src/core/worlds-prompt.js');
  const { keyToRegex } = await import('../src/core/character-cards.js');
  const world = addWorld(emptyWorlds(), { name: 'Мир', kind: 'original' });
  const made = addEntry(world.data, { worldId: world.world.id, name: 'Порт', type: 'city' });
  const key = keyToRegex('кораблестроител', 'endings');
  assert.ok(keyToRegex('кораблестроител', 'endings').length > 60);
  const data = updateEntry(made.data, made.entry.id, { sections: [{ kind: 'essence' }, { title: 'Верфь', text: 'Старая верфь.', when: 'keys', keys: [key, '/(/iu'] }] }).data;
  assert.equal(data.entries[0].sections[1].keys[0], key);
  const said = text => JSON.stringify(planEncyclopedia(data, everyWorld(), { messages: [text] }));
  assert.match(said('Пришли к кораблестроителю.'), /Старая верфь/);
  assert.doesNotMatch(said('Пришли рыбаки.'), /Старая верфь/);
});

test('the whole name of a record as the place of the scene takes that room and not its namesake', () => {
  let data = emptyWorlds();
  const w = addWorld(data, { name: 'Токио', kind: 'original' });
  data = w.data;
  for (const name of ['Гостиная (этаж) (Общий дом)', 'Гостиная (этаж) (Чужой дом)']) data = addEntry(data, { worldId: w.world.id, type: 'object', name, essence: 'Комната.', sections: [{ kind: 'essence' }, { title: 'Описание', text: 'Диван.', when: 'scene' }] }).data;
  const sent = sentOf(planEncyclopedia(data, everyWorld(), scene([], 'гостиная (этаж) (общий дом); дом братьев')));
  assert.deepEqual(sent.sort(), ['Гостиная (этаж) (Общий дом):Описание', 'Гостиная (этаж) (Общий дом):Суть']);
});

test('a stem takes only case endings: look-alike words do not bring a record in', () => {
  const finds = (name, text) => nameMatchers({ name, aliases: [] }).some(re => re.test(text));
  for (const [name, text] of [['наверх', 'наверное'], ['лежак', 'он лежал'], ['зелень', 'зеленого цвета'], ['камин', 'каминный'], ['Серая гавань', 'серый гаваец']]) assert.equal(finds(name, text), false, name + ' / ' + text);
  for (const [name, text] of [['наверх', 'наверху'], ['лежак', 'на лежаке'], ['зелень', 'без зелени'], ['гараж', 'в гараже'], ['прихожая', 'в прихожей'], ['гостиная', 'в гостиную'], ['мастерская', 'из мастерской'], ['кладовка', 'в кладовке'], ['дворец', 'у дворца'], ['лестница', 'по лестнице'], ['Аспенвич', 'аспенвича'], ['санаторий', 'в санатории'], ['площадь', 'на площади'], ['Серая гавань', 'в серую гавань']]) assert.equal(finds(name, text), true, name + ' / ' + text);
});

test('neededPieces: куски, без которых регулярный ключ не совпадёт; где неясно — null', async () => {
  const { neededPieces } = await import('../src/core/worlds-prompt.js');
  assert.deepEqual(neededPieces('(?<!\\p{L})бог(?!ат)[^]{0,80}(?<!\\p{L})(родил|рожд|жив[еу]т)'), ['бог']);
  assert.deepEqual(neededPieces('(?<!\\p{L})(родил|рожд|жив[еу]т)[^]{0,80}ад'), ['родил', 'рожд', 'жив']);
  assert.deepEqual(neededPieces('коты?'), ['кот'], 'необязательная буква не требуется');
  assert.equal(neededPieces('кот|пёс'), null);
  assert.equal(neededPieces('(кот)?[^]{0,5}'), null);
});

test('regex-ключ после отсева по кускам находит то же, что и раньше', async () => {
  const { keyHits } = await import('../src/core/worlds-prompt.js');
  const key = '/(?<!\\p{L})бог(?!ат)[^]{0,80}(?<!\\p{L})(родил|рожд)/iu';
  assert.equal(keyHits(key, 'Бог, который здесь Родился'), true);
  assert.equal(keyHits(key, 'богатый род'), false);
  assert.equal(keyHits(key, 'ничего такого'), false);
});

test('the home of a character on stage goes by itself: its rooms always, the layout when the talk is about the home; a visitor does not bring it', async () => {
  const { addMember } = await import('../src/core/worlds.js');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Мир Изаны', kind: 'fandom' });
  const house = addEntry(made.data, { worldId: made.world.id, type: 'room', name: 'Дом Изаны', essence: 'Дом, где живёт Изана и его люди.' });
  data = house.data;
  const kitchen = addEntry(data, { worldId: made.world.id, type: 'room', name: 'Кухня (Дом Изаны)', parentId: house.entry.id, essence: 'Кухня.' });
  data = kitchen.data;
  data = updateEntry(data, house.entry.id, { sections: [{ kind: 'essence' }, { title: 'Планировка (из плана)', text: 'Этажи: 1, 2. Кухня у входа.', when: 'scene' }] }).data;
  data = { ...data, entries: data.entries.map(entry => entry.id === house.entry.id ? { ...entry, plan: { floors: [{ rooms: [{ id: 'r1', name: 'Кухня (Дом Изаны)', entryId: kitchen.entry.id }, { id: 'r2', name: 'Комната Изаны (Дом Изаны)' }] }] } } : entry) };
  data = addMember(data, house.entry.id, { cardId: 'c-izana', role: 'хозяин дома, живёт тут' });
  data = addMember(data, house.entry.id, { cardId: 'c-guest', role: 'бывает в гостях' });
  const stage = (cardId, name, messages) => ({ ...scene(messages, 'Университет'), present: [name], cards: [{ id: cardId, names: [name] }], cardNames: { [cardId]: name } });

  const quiet = planEncyclopedia(data, everyWorld(), stage('c-izana', 'Изана', ['Лекция кончилась, все пошли пить кофе.']));
  assert.match(quiet.block, /Дом Изаны/, 'the resident is on stage: the house goes without being named');
  assert.match(quiet.block, /Какие в доме есть помещения\nКухня, Комната Изаны\. These are all the rooms/);
  assert.doesNotMatch(quiet.block, /Кухня у входа/, 'no talk about a home: the layout waits');

  const talk = planEncyclopedia(data, everyWorld(), stage('c-izana', 'Изана', ['«Тебе не надо искать съёмную квартиру, поживёшь у меня дома».']));
  assert.match(talk.block, /Кухня у входа/, 'a talk about a home brings the layout');

  const guest = planEncyclopedia(data, everyWorld(), stage('c-guest', 'Гость', ['Лекция кончилась.']));
  assert.doesNotMatch(guest.block, /Дом Изаны/, 'a visitor is not a resident');
  const nobody = planEncyclopedia(data, everyWorld(), scene(['Лекция кончилась.']));
  assert.doesNotMatch(nobody.block, /Дом Изаны/);
});

test('a character tied to a ROOM: the room says who lives in it (a shared one is one room), and the house around it goes too', async () => {
  const { addMember } = await import('../src/core/worlds.js');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Бонтен', kind: 'fandom' });
  const house = addEntry(made.data, { worldId: made.world.id, type: 'room', name: 'Пентхаус', essence: 'Пентхаус верхушки.' });
  data = house.data;
  const room = addEntry(data, { worldId: made.world.id, type: 'room', name: 'Комната братьев', parentId: house.entry.id, essence: 'Одна комната на двоих.' });
  data = room.data;
  data = addEntry(data, { worldId: made.world.id, type: 'room', name: 'Кухня', parentId: house.entry.id, essence: 'Кухня.' }).data;
  data = addMember(data, room.entry.id, { cardId: 'c-ran', role: 'живёт' });
  data = addMember(data, room.entry.id, { cardId: 'c-rindo', role: 'живёт' });
  data = addMember(data, room.entry.id, { cardId: 'c-guest', role: 'бывает в гостях' });
  const stage = { ...scene(['Утро.'], 'Кафе'), present: ['Ран'], cards: [{ id: 'c-ran', names: ['Ран'] }], cardNames: { 'c-ran': 'Ран', 'c-rindo': 'Риндо', 'c-guest': 'Гость' } };
  const out = planEncyclopedia(data, everyWorld(), stage);
  assert.match(out.block, /Кто здесь живёт\nРан, Риндо live in this room together: it is ONE shared room/);
  assert.doesNotMatch(out.block, /Гость live/, 'a visitor is not a resident');
  assert.match(out.block, /part of «Пентхаус»/);
  assert.match(out.block, /Пентхаус верхушки/, 'the house around the room goes with it');
  assert.match(out.block, /Какие в доме есть помещения\nКомната братьев, Кухня\./);
});

test('housemates in different rooms: the house says who lives in which room, so each knows the others', async () => {
  const { addMember } = await import('../src/core/worlds.js');
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Бонтен', kind: 'fandom' });
  const house = addEntry(made.data, { worldId: made.world.id, type: 'room', name: 'Пентхаус', essence: 'Пентхаус верхушки.' });
  data = house.data;
  const mine = addEntry(data, { worldId: made.world.id, type: 'room', name: 'Комната Мику', parentId: house.entry.id, essence: 'Спальня.' });
  data = mine.data;
  const other = addEntry(data, { worldId: made.world.id, type: 'room', name: 'Комната Санзу', parentId: house.entry.id, essence: 'Спальня.' });
  data = other.data;
  data = addMember(data, mine.entry.id, { cardId: 'c-miku', role: 'живёт' });
  data = addMember(data, other.entry.id, { cardId: 'c-sanzu', role: 'живёт' });
  data = addMember(data, other.entry.id, { cardId: 'c-guest', role: 'бывает в гостях' });
  const stage = { ...scene(['Утро.'], 'Кафе'), present: ['Мику'], cards: [{ id: 'c-miku', names: ['Мику'] }], cardNames: { 'c-miku': 'Мику', 'c-sanzu': 'Санзу', 'c-guest': 'Гость' } };
  const out = planEncyclopedia(data, everyWorld(), stage);
  assert.match(out.block, /Кто живёт в доме и где\nМику — «Комната Мику»; Санзу — «Комната Санзу»\./);
  assert.match(out.block, /know each other, know who has which room/);
  assert.doesNotMatch(out.block, /Гость —/, 'a visitor has no room here');
});

test('a house in the scene does not bring all its rooms; a room of that house is found by its bare name, the room of another house is not', () => {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Бонтен', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const house = add({ type: 'room', name: 'Пентхаус', essence: 'Дом шестерых.', sections: [{ kind: 'essence', when: 'scene' }] });
  const other = add({ type: 'room', name: 'Дом Махито', essence: 'Чужой дом.' });
  for (const name of ['Кухня', 'Прачечная', 'Бассейн']) add({ type: 'room', name: `${name} (Пентхаус)`, parentId: house.id, essence: `${name} пентхауса.` });
  add({ type: 'room', name: 'Кухня (Дом Махито)', parentId: other.id, essence: 'Кухня Махито.' });
  const names = text => sentOf(planEncyclopedia(data, everyWorld(), scene([text], 'Пентхаус'))).map(item => item.split(':')[0]);
  const quiet = names('Они сидели молча.');
  assert.ok(quiet.includes('Пентхаус'));
  assert.ok(!quiet.some(name => /^(Кухня|Прачечная|Бассейн)/.test(name)), 'the rooms of the house in the scene do not come all at once');
  const named = names('Коко ушёл на кухню.');
  assert.ok(named.includes('Кухня (Пентхаус)'), 'the kitchen of this house is found without naming the house');
  assert.ok(!named.includes('Кухня (Дом Махито)'), 'the kitchen of another house stays out');
  assert.ok(!named.includes('Прачечная (Пентхаус)'));
});

test('a room of the house in the scene named only long ago is not kept: it waits until it is named again', () => {
  let data = emptyWorlds();
  const made = addWorld(data, { name: 'Бонтен', kind: 'original' });
  data = made.data;
  const add = spec => { const r = addEntry(data, { worldId: made.world.id, ...spec }); data = r.data; return r.entry; };
  const house = add({ type: 'room', name: 'Пентхаус', essence: 'Дом шестерых.', sections: [{ kind: 'essence', when: 'scene' }] });
  for (const name of ['Кухня', 'Прачечная']) add({ type: 'room', name: `${name} (Пентхаус)`, parentId: house.id, essence: `${name} пентхауса.` });
  const names = messages => sentOf(planEncyclopedia(data, everyWorld(), scene(messages, 'Пентхаус'))).map(item => item.split(':')[0]);
  const old = names(['Кухня была пуста.', 'Он ушёл.', 'Она ждала.', 'Они молчали.', 'Дождь шёл.']);
  assert.ok(!old.includes('Кухня (Пентхаус)'), 'named five posts ago: not kept');
  const fresh = names(['Он ушёл.', 'Кухня была пуста.']);
  assert.ok(fresh.includes('Кухня (Пентхаус)'), 'named just now: goes');
});
