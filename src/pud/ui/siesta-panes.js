/**
 * Вкладки окна Сиесты кроме чата: «Таймер» (помодоро), «Блокнот» и «Перевод» (без токенов). «Мир» — в siesta-world.js.
 * Таймер живёт отдельно от окна (createTimerController): идёт, даже когда окно закрыто, и говорит голосом Сиесты в углу экрана.
 *
 * signal(type, state, extra): сообщить Сиесте в углу окна, чем она занята (события zk-siesta-state / zk-siesta-free, их слушает ui/peek.js).
 */
import {
  PHASE_LABELS, PHASE_START_LINES, TIMER_LIMITS, advanceTimer, formatClock,
  normalizeTimerConfig, pauseTimer, resumeTimer, startTimer, timerLeft, timerPicture, timerRunning, translateTarget, splitForTranslate, PROMPTER_KINDS, plainAnswer,
} from '../core/siesta-tools.js';

const el = (doc, tag, props = {}, children = []) => {
  const node = Object.assign(doc.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

/** Общее место данных: settings.siesta (создаётся при нехватке, чтобы не падать на старых настройках). */
export function siestaBox(settings) {
  settings.siesta = settings.siesta && typeof settings.siesta === 'object' ? settings.siesta : {};
  const box = settings.siesta;
  if (!Array.isArray(box.notes)) box.notes = [];
  if (!box.timer || typeof box.timer !== 'object') box.timer = {};
  return box;
}

// ───────────────────────── таймер ─────────────────────────

/**
 * @param {{ view: Window, settings: any, save: () => void, say: (text: string, spec?: any) => void, signal: (type: string, state: string, extra?: any) => void, now?: () => number }} deps
 */
export function createTimerController({ view, settings, save, say, signal, now = () => Date.now() }) {
  const listeners = new Set();
  let timer = null;
  let ticker = 0;
  const box = () => siestaBox(settings);
  const config = () => normalizeTimerConfig(box().timer);
  const persist = () => { box().timerState = timer ? { ...timer } : null; try { save(); } catch { /* настройки сохранятся при следующей правке */ } };
  const emit = () => { for (const fn of listeners) { try { fn(); } catch { /* слушатель окна мог исчезнуть */ } } };

  /** Сиеста в углу: за работой сидит за столом, на паузе с таймером, на перерыве отпускается отдыхать. */
  function sync() {
    const picture = timerPicture(timer);
    for (const name of ['work', 'timer']) if (name !== picture) signal('zk-siesta-free', name);
    if (picture === 'work' || picture === 'timer') signal('zk-siesta-state', picture, { sticky: true });
  }
  function announce(spec) {
    const lines = PHASE_START_LINES[timer.phase];
    const text = lines[Math.floor(Math.random() * lines.length) % lines.length];
    say(text, spec ?? { face: timer.phase === 'work' ? 'happy' : 'wink', state: timer.phase === 'work' ? undefined : timer.phase === 'long' ? 'chat' : 'move' });
    try { view.toastr?.info?.(`${PHASE_LABELS[timer.phase]} · круг ${timer.round}`, 'Таймер Сиесты'); } catch { /* уведомление не обязательно */ }
  }
  function tick() {
    if (!timer || !timerRunning(timer)) return;
    if (timerLeft(timer, now()) <= 0) {
      timer = advanceTimer(config(), timer);
      persist();
      sync();
      announce();
    }
    emit();
  }
  function arm() {
    view.clearInterval(ticker);
    ticker = timerRunning(timer) ? view.setInterval(tick, 500) : 0;
  }
  const change = () => { persist(); sync(); arm(); emit(); };

  // таймер, что шёл до перезагрузки страницы: продолжается, если не просрочен больше чем на минуту
  const saved = box().timerState;
  if (saved && typeof saved === 'object' && ['work', 'short', 'long'].includes(saved.phase)) {
    const alive = saved.endsAt == null || saved.endsAt > now() - 60_000;
    if (alive) { timer = { phase: saved.phase, round: Math.max(1, Number(saved.round) || 1), endsAt: saved.endsAt ?? null, left: saved.left ?? null }; sync(); arm(); }
  }

  return {
    state: () => timer,
    config,
    left: () => timerLeft(timer, now()),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setConfig(patch) { box().timer = normalizeTimerConfig({ ...config(), ...patch }); try { save(); } catch { /* см. persist */ } emit(); },
    start() { timer = startTimer(config(), now()); change(); announce(); },
    pause() { if (timer && timerRunning(timer)) { timer = pauseTimer(timer, now()); change(); } },
    resume() { if (timer && !timerRunning(timer)) { timer = resumeTimer(timer, now()); change(); } },
    skip() { if (timer) { timer = advanceTimer(config(), { ...timer, endsAt: now() }); change(); announce(); } },
    reset() { timer = null; change(); },
    destroy() { view.clearInterval(ticker); listeners.clear(); signal('zk-siesta-free', 'work'); signal('zk-siesta-free', 'timer'); },
  };
}

export function createTimerPane(doc, host, ctrl) {
  const phase = el(doc, 'div', { className: 'pud-st-phase' });
  const clock = el(doc, 'div', { className: 'pud-st-clock', role: 'timer', 'aria-live': 'off' });
  const round = el(doc, 'div', { className: 'pud-tech pud-st-round' });
  const buttons = el(doc, 'div', { className: 'pud-st-buttons' });
  const number = (key, label) => {
    const input = el(doc, 'input', { type: 'number', className: 'pud-st-num', min: TIMER_LIMITS[key][0], max: TIMER_LIMITS[key][1], value: ctrl.config()[key] });
    input.setAttribute('aria-label', label);
    input.addEventListener('change', () => ctrl.setConfig({ [key]: input.value }));
    return { input, row: el(doc, 'label', { className: 'pud-st-set' }, [el(doc, 'span', { textContent: label }), input]) };
  };
  const fields = { work: number('work', 'Работа, мин'), short: number('short', 'Короткий перерыв, мин'), long: number('long', 'Длинный перерыв, мин'), every: number('every', 'Длинный перерыв после каждых … рабочих') };
  const btn = (text, onClick, extra = '') => { const node = el(doc, 'button', { type: 'button', className: `menu_button ${extra}`.trim(), textContent: text }); node.addEventListener('click', onClick); return node; };
  host.append(phase, clock, round, buttons, el(doc, 'p', { className: 'pud-tech', textContent: 'Пока идёт работа, Сиеста сидит за столом и пишет пером; на паузе стоит рядом с таймером; на перерыве отдыхает. Таймер идёт, даже если это окно закрыто.' }), ...Object.values(fields).map(item => item.row));

  function paint() {
    const timer = ctrl.state();
    const running = timer && timerRunning(timer);
    phase.textContent = timer ? `${PHASE_LABELS[timer.phase]}${running ? '' : ' · пауза'}` : 'Таймер не запущен';
    clock.textContent = formatClock(timer ? ctrl.left() : ctrl.config().work * 60_000);
    round.textContent = timer ? `Круг ${timer.round}` : 'Помодоро: работа и перерывы по кругу';
    buttons.replaceChildren(...(!timer ? [btn('▶ Старт', () => ctrl.start(), 'pud-st-go')]
      : [running ? btn('⏸ Пауза', () => ctrl.pause()) : btn('▶ Дальше', () => ctrl.resume(), 'pud-st-go'), btn('⏭ Пропустить', () => ctrl.skip()), btn('■ Сбросить', () => ctrl.reset())]));
    for (const [key, item] of Object.entries(fields)) if (doc.activeElement !== item.input) item.input.value = ctrl.config()[key];
  }
  const stop = ctrl.subscribe(paint);
  paint();
  return { show: paint, destroy: () => { stop(); host.replaceChildren(); } };
}

// ───────────────────────── переводчик без токенов ─────────────────────────

/** Бесплатный перевод через переводчик таверны (/api/translate/google): ни одного токена модели. */
export async function translateFree(view, text) {
  const target = translateTarget(text);
  const ctx = view.SillyTavern?.getContext?.();
  const headers = ctx?.getRequestHeaders?.() ?? { 'Content-Type': 'application/json' };
  const parts = [];
  for (const piece of splitForTranslate(text)) {
    if (!piece.trim()) { parts.push(piece); continue; }
    const response = await view.fetch('/api/translate/google', { method: 'POST', headers, body: JSON.stringify({ text: piece, lang: target }) });
    if (!response.ok) throw new Error(`Переводчик не ответил (${response.status}). Проверь интернет.`);
    parts.push(await response.text());
  }
  return { target, text: parts.join('') };
}

export function createTranslatePane(doc, host, { view, signal, report = () => {} }) {
  const input = el(doc, 'textarea', { className: 'pud-sx-in', rows: 6, placeholder: 'Вставь текст: русский переведу на английский, любой другой на русский' });
  const output = el(doc, 'textarea', { className: 'pud-sx-out', rows: 6, readOnly: true, placeholder: 'Здесь будет перевод' });
  const note = el(doc, 'small', { className: 'pud-tech' });
  const go = el(doc, 'button', { type: 'button', className: 'menu_button pud-st-go', textContent: 'Перевести' });
  const copy = el(doc, 'button', { type: 'button', className: 'menu_button', textContent: 'Скопировать' });
  const wipe = el(doc, 'button', { type: 'button', className: 'menu_button', textContent: 'Стереть всё' });
  host.append(el(doc, 'p', { className: 'pud-tech', textContent: 'Бесплатный переводчик таверны: токены модели не тратятся. Для точного перевода текста карточки есть «🌐» в энциклопедии.' }), input, el(doc, 'div', { className: 'pud-st-buttons' }, [go, copy, wipe]), output, note);
  const clear = () => { input.value = ''; output.value = ''; note.textContent = ''; };
  wipe.addEventListener('click', () => { clear(); input.focus(); });
  let busy = false;
  async function run() {
    const text = input.value;
    if (!text.trim() || busy) return;
    busy = true;
    go.disabled = true;
    note.textContent = 'Перевожу…';
    signal('zk-siesta-state', 'translate', { ms: 60000 });
    try {
      const result = await translateFree(view, text);
      output.value = result.text;
      note.textContent = result.target === 'en' ? 'Русский → английский' : 'Перевод на русский';
    } catch (error) {
      report('Сиеста: перевод', error);
      note.textContent = error?.message || String(error);
    } finally {
      busy = false;
      go.disabled = false;
      signal('zk-siesta-free', 'translate');
    }
  }
  go.addEventListener('click', run);
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); run(); } });
  copy.addEventListener('click', async () => {
    if (!output.value) return;
    try { await view.navigator.clipboard.writeText(output.value); note.textContent = 'Скопировано'; } catch { output.select(); note.textContent = 'Выделено: нажми Ctrl+C'; }
  });
  // окно открывается чистым: прежний текст не остаётся
  return { show: () => { clear(); input.focus(); }, destroy: () => host.replaceChildren() };
}

// ───────────────────────── суфлёр ─────────────────────────

/**
 * Суфлёр: Сиеста объясняет тему последних постов и подсказывает, как ответить. Только подсказки: пост за автора она не пишет.
 * Весь разговор идёт её модели (api.prompter) и остаётся в этом окне: игровой чат, рассказчик и основная модель его не видят; на диск он не пишется.
 * @param {{ prompter: (payload: { kind?: string, text?: string, history: { role: string, text: string }[] }) => Promise<{ text: string }>, signal: Function, report?: Function, chatId?: () => string }} deps
 */
export function createPrompterPane(doc, host, { prompter, signal = () => {}, report = () => {}, chatId = () => '' }) {
  let history = [];
  let busy = false;
  let chat = '';
  const log = el(doc, 'div', { className: 'pud-sp-log', role: 'log', 'aria-live': 'polite' });
  const kinds = el(doc, 'div', { className: 'pud-sp-kinds' });
  const input = el(doc, 'textarea', { className: 'pud-sp-input', rows: 2, maxLength: 2000, placeholder: 'Или спроси своими словами: «что такое…», «как бы ответил врач», «чем это опасно». Enter — отправить' });
  const send = el(doc, 'button', { type: 'button', className: 'menu_button pud-st-go', textContent: 'Спросить' });
  const clear = el(doc, 'button', { type: 'button', className: 'menu_button', textContent: 'Очистить' });
  host.append(
    el(doc, 'p', { className: 'pud-tech', textContent: 'Суфлёр читает последние посты, объясняет, о чём там речь, и подсказывает, как ответить. Только предложения: пишешь ты сама. Всё остаётся между нами: рассказчик и основная модель этого не видят.' }),
    kinds, log, input, el(doc, 'div', { className: 'pud-st-buttons' }, [send, clear]),
  );
  const bubble = (role, text) => el(doc, 'div', { className: `pud-sw-msg ${role === 'user' ? 'mine' : 'theirs'}` }, [el(doc, 'p', { textContent: text })]);

  function paint() {
    kinds.replaceChildren(...Object.entries(PROMPTER_KINDS).map(([id, item]) => {
      const node = el(doc, 'button', { type: 'button', className: 'menu_button pud-sp-kind', textContent: item.label, disabled: busy });
      node.addEventListener('click', () => ask({ kind: id, label: item.label }));
      return node;
    }));
    send.disabled = busy;
    send.textContent = busy ? 'Думаю…' : 'Спросить';
    const wait = busy ? [bubble('assistant', 'Читаю посты…')] : [];
    log.replaceChildren(...(history.length || busy ? [...history.map(item => bubble(item.role, item.text)), ...wait] : [el(doc, 'p', { className: 'pud-msgr-hint', textContent: 'Нажми кнопку выше: «Объясни тему» разберёт последний пост, «Дай варианты ответа» предложит три хода. Можно спросить и своими словами.' })]));
    log.scrollTop = log.scrollHeight;
  }

  async function ask({ kind = '', label = '', text = '' }) {
    if (busy) return;
    const asked = chat;
    const before = history.slice();
    history.push({ role: 'user', text: text || label });
    busy = true;
    signal('zk-siesta-state', 'think', { ms: 0 });
    paint();
    try {
      const result = await prompter({ kind, text, history: before });
      if (asked !== chat) return;
      history.push({ role: 'assistant', text: plainAnswer(result?.text) || '…' });
    } catch (error) {
      report('Сиеста: суфлёр', error);
      if (asked !== chat) return;
      history.push({ role: 'assistant', text: error?.message || String(error) });
    } finally {
      busy = false;
      signal('zk-siesta-free', 'think');
      if (asked === chat) paint();
    }
  }
  const submit = () => { const text = input.value.trim(); if (!text) return; input.value = ''; ask({ text }); };
  send.addEventListener('click', submit);
  clear.addEventListener('click', () => { if (busy) return; history = []; paint(); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(); } });
  /** Вкладку открыли: разговор о другом чате забывается. */
  function show() {
    const id = String(chatId() ?? '');
    if (id !== chat) { chat = id; history = []; busy = false; }
    paint();
    input.focus();
  }
  return { show, destroy: () => host.replaceChildren() };
}
