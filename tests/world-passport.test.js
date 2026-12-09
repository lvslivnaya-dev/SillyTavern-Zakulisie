import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorlds } from '../src/core/worlds.js';
import { emptyLibrary } from '../src/core/location-library.js';
import { nextStep, stageStatus, STAGES } from '../src/core/world-passport.js';
import { passportText, readPassportNote } from '../src/integration/passport-note.js';
import { applyPending, runInbox } from '../src/integration/inbox.js';
import { findMentions, readCard, readCheck, readList, readPassport } from '../src/integration/world-reading.js';
import { planEncyclopedia } from '../src/core/worlds-prompt.js';
import { emptySelection } from '../src/core/worlds-chat.js';
import { packWorld, unpackWorld } from '../src/integration/worlds-file.js';

const block = (path, text) => ({ path, text });
const PASSPORT = '---\nтип: паспорт\nвид: оригинальный\nглубина: краткий\n---\n## О мире\nМир туманов.\n## План\n- Основа: готово\n- Земли крупно: в работе\n## Очередь\n- Гильдия лодочников | организация | Гавань → Положение и дорога | держит переправу\n- Гавань | город | сама себя | уже создана\n## Недавно\n- Создан мир\n';
const FILES = [
  block('Туман/Паспорт/паспорт-1.md', PASSPORT),
  block('Туман/Энциклопедия/Эльфы.md', '---\nтип: раса\nкратко: "Долгоживущие."\n---\n'),
  block('Туман/Энциклопедия/Гавань.md', '---\nтип: город\nкратко: "Порт."\nважность: опорная\n---\n## Положение и дорога\nЧерез реку возит Гильдия лодочников.\n'),
  block('Туман/Энциклопедия/Причал.md', '---\nтип: помещение\nродитель: "[[Гавань]]"\nкратко: "Старый причал."\n---\n## Что внутри\nКанаты.\n'),
  block('Туман/Энциклопедия/Уголёк.md', '---\nтип: компаньон\nхозяева:\n  - "Лео"\nкратко: "Лис."\n---\n## Симпатии и неприязнь\nНе выносит стражу.\n'),
  block('Туман/Персонажи/Лео.md', '---\nраса: "[[Эльфы]]"\n---\n### Voice\nТихий.\n'),
];
const world = () => { const done = runInbox(emptyWorlds(), emptyLibrary(), FILES); return { ...done, world: done.data.worlds[0] }; };

test('a new world comes through the inbox with its passport, races tied to the characters and owners to the companion', () => {
  const done = world();
  assert.deepEqual(done.problems, []);
  assert.equal(done.pending.length, 0);
  assert.equal(done.world.kind, 'original');
  assert.equal(done.world.passport.depth, 'brief');
  assert.deepEqual(done.world.passport.queue.map(item => item.name), ['Гильдия лодочников'], 'what exists leaves the queue');
  assert.equal(nextStep(done.world.passport).part, 'system', 'the first part of the plan that is not finished');
  assert.equal(stageStatus(done.world.passport, STAGES.find(stage => stage.id === 'lands')), 'work');
  const card = done.library.characters[0];
  assert.equal(done.data.entries.find(entry => entry.id === card.raceId).name, 'Эльфы');
  assert.deepEqual(done.data.members.map(member => member.cardId), [card.id]);
  assert.equal(readPassportNote(passportText(done.world)).plan.continent, 'work');
});

test('a second passport: the state of the work is taken at once, a rewritten «О мире» waits for the word', () => {
  const first = world();
  const next = runInbox(first.data, first.library, [block('Туман/Паспорт/паспорт-2.md', '---\nтип: паспорт\n---\n## О мире\nМир пепла.\n## План\n- Земли крупно: готово\n## Убрать из очереди\n- Гильдия лодочников\n')]);
  const now = next.data.worlds[0];
  assert.equal(now.passport.about, 'Мир туманов.');
  assert.equal(now.passport.plan.continent, 'done');
  assert.equal(now.passport.queue, undefined);
  assert.deepEqual(next.pending[0].changes.map(change => change.title), ['О мире']);
  const taken = applyPending(next.data, next.library, next.pending, new Set(next.pending[0].changes.map(change => change.id)));
  assert.equal(taken.data.worlds[0].passport.about, 'Мир пепла.');
});

test('reading in steps: the passport with counts, top records only, a card with its surroundings, every mention, the depth', () => {
  const done = world();
  const ctx = { data: done.data, library: done.library, world: done.world };
  assert.match(readPassport(ctx), /Земли крупно: в работе — Континенты 0 \(в работе\)/);
  assert.match(readPassport(ctx), /Следующий шаг: этап 1 «Мироздание», «Правила мира»/);
  const places = readList(ctx, 'Локации');
  assert.match(places, /Гавань \[город\] \(внутри ещё 1\) — Порт\./);
  assert.doesNotMatch(places, /Причал/);
  assert.match(readList(ctx, 'Помещения'), /Гавань › Причал/);
  const card = readCard(ctx, 'Причал');
  assert.match(card, /Канаты\./);
  assert.match(card, /Гавань \[город\]/);
  assert.doesNotMatch(card, /Через реку/, 'of the holder only the basic information');
  assert.match(findMentions(ctx, 'гильдию лодочников'), /Гавань → Положение и дорога/);
  assert.match(readCheck(ctx), /Гавань \[город, опорная\]: \d+ из 900 зн\./);
});

test('the narrator gets the race of a character on stage and the companion with its owner or by its own name', () => {
  const done = world();
  const card = done.library.characters[0];
  const cards = [{ id: card.id, names: [card.name], raceId: card.raceId }];
  const selection = { ...emptySelection(), worlds: { [done.world.id]: true } };
  const sent = scene => planEncyclopedia(done.data, selection, { messages: ['тишина'], cards, ...scene }, { tokens: 5000 }).block;
  assert.doesNotMatch(sent({}), /Не выносит стражу|Долгоживущие/);
  assert.match(sent({ present: ['Лео'] }), /Долгоживущие/);
  assert.match(sent({ present: ['Лео'] }), /Не выносит стражу/);
  assert.match(sent({ messages: ['Уголёк зарычал'] }), /Не выносит стражу/);
});

test('a world file keeps the passport, the importance and the race', () => {
  const done = world();
  const copy = unpackWorld(done.data, done.library, packWorld(done.data, done.library, done.world.id));
  assert.equal(copy.world.passport.about, 'Мир туманов.');
  assert.equal(copy.data.entries.find(entry => entry.worldId === copy.world.id && entry.name === 'Гавань').importance, 'anchor');
  const card = copy.library.characters.find(item => item.worldId === copy.world.id);
  assert.equal(copy.data.entries.find(entry => entry.id === card.raceId).worldId, copy.world.id);
});
