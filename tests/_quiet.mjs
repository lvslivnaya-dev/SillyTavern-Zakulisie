// Loaded by `npm test` (node --import): the tests that walk the error paths on purpose do not fill the run with the log lines they cause.
// Only the known expected lines are dropped; every other message still prints.
const EXPECTED = [
  /^\[Kulisy\] Входящие энциклопедии не разобраны/,
  /^\[Kulisy\] (Analysis|Name forms) failed/,
  /^\[Kulisy\] Вспомогательный API не ответил/,
  /^\[Kulisy\] Медленно:/,
  /^\[Zakulisie\] The tokenizer of the tavern did not answer/,
  /^\[Закулисье\] (Окно не вынесено|Удаление «)/,
  /^\[Пудреница\] (Сиеста: погода|пресет «)/,
  /^Error: Not implemented: window\.focus/,
];
for (const name of ['error', 'warn', 'log']) {
  const original = console[name].bind(console);
  console[name] = (...args) => {
    const head = typeof args[0] === 'string' ? args[0] : String(args[0]?.message ?? args[0] ?? '');
    if (EXPECTED.some(pattern => pattern.test(head))) return;
    original(...args);
  };
}
