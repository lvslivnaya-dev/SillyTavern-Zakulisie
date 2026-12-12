import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMER_DEFAULT, normalizeTimerConfig, startTimer, timerLeft, pauseTimer, resumeTimer, nextPhase, advanceTimer, formatClock, timerPicture, timerRunning,
  normalizeNotes, addNote, editNote, removeNote, noteMessage, NOTES_LIMITS,
  translateTarget, splitForTranslate, translationCheckMessages,
} from '../src/pud/core/siesta-tools.js';

test('таймер: настройки чистятся и ограничиваются', () => {
  assert.deepEqual(normalizeTimerConfig(null), TIMER_DEFAULT);
  assert.equal(normalizeTimerConfig({ work: 9999 }).work, 180);
  assert.equal(normalizeTimerConfig({ work: -3 }).work, 1);
  assert.equal(normalizeTimerConfig({ every: 'abc' }).every, TIMER_DEFAULT.every);
});

test('таймер: идёт, пауза, продолжение', () => {
  const t0 = startTimer({ work: 25 }, 1000);
  assert.equal(t0.phase, 'work');
  assert.equal(timerLeft(t0, 1000), 25 * 60_000);
  assert.equal(timerLeft(t0, 1000 + 60_000), 24 * 60_000);
  const paused = pauseTimer(t0, 1000 + 60_000);
  assert.equal(timerRunning(paused), false);
  assert.equal(timerLeft(paused, 9_999_999), 24 * 60_000);
  const again = resumeTimer(paused, 5000);
  assert.equal(timerLeft(again, 5000), 24 * 60_000);
  assert.equal(timerLeft(null, 0), 0);
  assert.equal(timerLeft(t0, 1000 + 99 * 60_000), 0);
});

test('таймер: после работы перерыв, каждый 4-й длинный, потом круг заново', () => {
  const cfg = { work: 25, short: 5, long: 15, every: 4 };
  let t = startTimer(cfg, 0);
  const seen = [];
  for (let i = 0; i < 9; i += 1) { seen.push(`${t.phase}${t.round}`); t = advanceTimer(cfg, t); }
  assert.deepEqual(seen, ['work1', 'short1', 'work2', 'short2', 'work3', 'short3', 'work4', 'long4', 'work1']);
  // фаза стартует от конца прошлой
  const a = startTimer(cfg, 100);
  assert.equal(advanceTimer(cfg, a).endsAt, 100 + 25 * 60_000 + 5 * 60_000);
  assert.deepEqual(nextPhase(cfg, { phase: 'short', round: 2 }), { phase: 'work', round: 3 });
});

test('таймер: часы и картинка', () => {
  assert.equal(formatClock(24 * 60_000 + 7_000), '24:07');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(3_725_000), '1:02:05');
  assert.equal(formatClock(1), '00:01');
  assert.equal(timerPicture(null), '');
  assert.equal(timerPicture(startTimer({}, 0)), 'work');
  assert.equal(timerPicture(startTimer({}, 0, 'short')), 'chat');
  assert.equal(timerPicture(pauseTimer(startTimer({}, 0), 10)), 'timer');
});

test('блокнот: чистка, добавление, правка, удаление', () => {
  assert.deepEqual(normalizeNotes('мусор'), []);
  assert.deepEqual(normalizeNotes([{ title: '', text: '  ' }, null, 5]), []);
  let notes = addNote([], { title: 'Идеи', text: 'раз\r\nдва' }, 7);
  notes = addNote(notes, { title: '', text: 'второе' }, 8);
  assert.equal(notes.length, 2);
  assert.equal(notes[0].text, 'второе');
  assert.equal(notes[1].text, 'раз\nдва');
  assert.notEqual(notes[0].id, notes[1].id);
  const edited = editNote(notes, notes[1].id, { title: 'Новое' });
  assert.equal(edited.find(item => item.id === notes[1].id).title, 'Новое');
  assert.equal(removeNote(edited, notes[0].id).length, 1);
  // одинаковые id не склеиваются
  assert.equal(new Set(normalizeNotes([{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }]).map(item => item.id)).size, 2);
  assert.equal(normalizeNotes(Array.from({ length: 100 }, (_, i) => ({ text: `n${i}` }))).length, NOTES_LIMITS.notes);
});

test('блокнот: сообщение Сиесте несёт запись целиком', () => {
  const message = noteMessage({ id: 'n1', title: 'Планы', text: 'купить чернила' });
  assert.match(message, /Посмотри мою запись/);
  assert.match(message, /«Планы»/);
  assert.match(message, /купить чернила/);
  assert.match(noteMessage({ id: 'n2', title: '', text: 'x' }, 'Что думаешь?'), /^Что думаешь\?/);
});

test('переводчик: направление и нарезка', () => {
  assert.equal(translateTarget('Привет, мир'), 'en');
  assert.equal(translateTarget('Hello there'), 'ru');
  assert.equal(translateTarget('12345'), 'ru');
  const long = Array.from({ length: 30 }, (_, i) => `Абзац номер ${i} `.repeat(20)).join('\n\n');
  const parts = splitForTranslate(long, 1000);
  assert.ok(parts.length > 3);
  assert.equal(parts.join(''), long);
  assert.ok(parts.every(part => part.length <= 1000));
  assert.deepEqual(splitForTranslate('короткий'), ['короткий']);
  assert.deepEqual(splitForTranslate(''), []);
  assert.equal(splitForTranslate('я'.repeat(2500), 1000).join(''), 'я'.repeat(2500));
});

test('проверка перевода: оба текста в запросе, ничего лишнего', () => {
  const messages = translationCheckMessages({ name: 'Эльфы', title: 'Быт', ru: 'Они живут в лесу.', en: 'They live in a cave.', character: 'ехидная' });
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /ехидная/);
  assert.match(messages[1].content, /«Эльфы», раздел «Быт»/);
  assert.match(messages[1].content, /Они живут в лесу\./);
  assert.match(messages[1].content, /They live in a cave\./);
});

test('суфлёр: в запросе посты, записи мира и разговор; она подсказывает, а не пишет пост за автора', async () => {
  const { prompterMessages, PROMPTER_KINDS } = await import('../src/pud/core/siesta-tools.js');
  const messages = prompterMessages({
    character: 'Ты ехидная.', userName: 'Аня',
    chat: [{ name: 'Рэн', text: 'Он вправил вывих.', isUser: false }, { name: 'Аня', text: 'Я смотрю.', isUser: true }],
    worldNotes: 'Лекари севера: вправляют вывих тугой повязкой.',
    history: [{ role: 'user', text: 'Объясни тему' }, { role: 'assistant', text: 'Это про вывихи.' }],
    request: PROMPTER_KINDS.options.ask,
  });
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /Ты только предлагаешь/);
  assert.match(messages[0].content, /не пишешь пост за автора целиком/);
  assert.match(messages[0].content, /рассказчик его не увидит/);
  assert.match(messages[0].content, /\[рассказчик\] Рэн: Он вправил вывих\./);
  assert.match(messages[0].content, /\[автор\] Аня: Я смотрю\./);
  assert.match(messages[0].content, /тугой повязкой/);
  assert.deepEqual(messages.slice(1).map(item => item.role), ['user', 'assistant', 'user']);
  assert.match(messages.at(-1).content, /три разных варианта/);
  // без игры и без мира: не падает и не выдумывает блоки
  const empty = prompterMessages({ request: 'что такое сенокос' });
  assert.match(empty[0].content, /Игровой чат пока пуст/);
  assert.ok(!empty[0].content.includes('Записи энциклопедии'));
});
