import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHeight, heightLine, heightOf, heightText, parseHeight, rankHeights } from '../src/core/heights.js';

test('the height is read from the ways the cards write it', () => {
  const said = [
    ['- Height, build, body type, body mechanics: 175 cm, lean and wiry', 175],
    ['- Рост, телосложение, тип фигуры, пластика тела: Около 170 см, подтянутый', 170],
    ['- Height, build: Over 190 cm tall, long-legged', 190],
    ['- Рост, телосложение: очень высокий (185 см), широкоплечий', 185],
    ['Манджиро выделяется относительно высоким ростом (169 см) и жилистый.', 169],
    ['Nanami is a short girl, 156 cm tall, with a fragile build.', 156],
    ['веснушки, клыки, рост 156', 156],
    ['Рост: 1,75 м', 175],
    ['Height: 5\'9"', 175],
    ['- Height, build: slightly shorter than his brother, hair 90 cm long\nHe stands tall at 182 cm.', 182],
  ];
  for (const [text, cm] of said) assert.equal(parseHeight(text), cm, text);
});

test('what is not a height is not taken', () => {
  for (const text of ['', 'Волосы 90 см', 'Возраст: 175 лет', 'Простыня 180 см', '- Height, build: tall and lean', 'Bust 90 cm']) assert.equal(parseHeight(text), 0, text);
});

test('typed by hand wins; the relationships of a card are not read', () => {
  assert.deepEqual(heightOf('201', ['рост 180']), { cm: 201, manual: true });
  assert.deepEqual(heightOf('', ['', 'рост 180']), { cm: 180, manual: false });
  assert.equal(cleanHeight('abc'), 0);
  assert.equal(cleanHeight(5), 0);
  const card = { sections: [{ kind: 'relationships', title: 'Отношения', text: 'Брат: рост 200' }, { kind: 'basic', title: 'Базовая информация', text: 'Имя' }, { kind: 'visual', title: 'Внешность', text: 'Рост: 160 см' }] };
  assert.equal(parseHeight(heightText(card)), 160);
});

test('the line for the model goes from the tallest; unknown ones are left out', () => {
  const people = [{ name: 'Манджиро', cm: 162 }, { name: 'Кто-то', cm: 0 }, { name: 'Ран', cm: 183 }, { name: 'Мочи', cm: 183 }];
  assert.deepEqual(rankHeights(people).map(person => person.name), ['Ран', 'Мочи', 'Манджиро', 'Кто-то']);
  assert.match(heightLine(people), /: Ран 183 cm = Мочи 183 cm > Манджиро 162 cm$/);
  assert.equal(heightLine(people.slice(0, 2)), '');
});

test('a card that opens with the measure, no word «рост», still gives the height', async () => {
  const { parseHeight } = await import('../src/core/heights.js');
  assert.equal(parseHeight('175 cm, lean and wiry, long arms.'), 175);
  assert.equal(parseHeight('About 175 cm, lean and small-boned.'), 175);
  assert.equal(parseHeight('Izana is not very tall, 165 cm, with a lean build.'), 165);
  assert.equal(parseHeight('183 см, высокий и худой.'), 183);
  assert.equal(parseHeight('Lean build. Her braid is 90 cm long.'), 0, 'the hair is not the body');
});
