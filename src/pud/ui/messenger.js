/**
 * Окна Сиесты. Открывают их кнопки под ней в углу окна (ui/peek.js, через shared.siestaTools); у каждой кнопки своё окно со своим видом:
 * «Поболтать» — чат, как смс на телефоне (этот файл рисует его сам), «Суфлёр», «Спросить о мире», «Поиск по миру», «Помощь с энциклопедией»,
 * «Переводчик» — окна-инструменты (таймер — часы над Сиестой) (содержимое в ui/siesta-panes.js и ui/siesta-world.js, вид в style/pud.css по [data-kind]).
 * Своей кнопки у чата больше нет. Настройки Сиесты: шестерёнка в шапке чата. Всё, что здесь написано, остаётся вне игрового чата.
 * Когда автор с ассистентом к чему-то пришли, под перепиской появляется плашка «Вывод» с кнопками Да / Нет / Ещё не всё.
 * Данные и ответы модели идут через bridge.assistant (index.js): здесь только окно.
 */
import { report } from '../core/guard.js';
import { icon } from './icons.js';
import { assistantAvatar } from './assistant-art.js';
import { createTimerController, createTranslatePane, createPrompterPane } from './siesta-panes.js';
import { PHASE_LABELS, formatClock, timerRunning } from '../core/siesta-tools.js';
import { createWorldPane } from './siesta-world.js';

export const MESSENGER_BUTTON_ID = 'pud-msgr-btn';
export const MESSENGER_ID = 'pud-msgr';

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/** Картинка ассистента: своя из настроек или нарисованная по умолчанию. */
export const avatarOf = () => assistantAvatar();

/**
 * @param {Document} doc
 * @param {{ bridge?: any, shared?: any }} deps
 */
export function startMessenger(doc, { bridge, shared = {}, settings = null, save = () => {} }) {
  const api = bridge?.assistant;
  const form = doc.getElementById('send_form');
  if (!api || !form) return () => {};
  const view = doc.defaultView;
  const undo = [];
  let data = api.view();
  let open = false;
  let unread = false;
  let seen = data.messages.length;
  let draft = '';
  let notesOpen = false;
  let editing = '';
  let editText = '';
  let shownFace = '';
  let busySince = 0;
  let busyTimer = 0;

  // ── разметка: окно чата и опора для места (самой кнопки на экране нет: окна открывают кнопки под Сиестой) ──
  const button = doc.createElement('div');
  button.id = MESSENGER_BUTTON_ID;
  button.className = 'pud-msgr-btn';
  button.tabIndex = 0;
  button.setAttribute('role', 'button');
  button.setAttribute('aria-label', 'Чат с ассистентом');
  button.innerHTML = '<img alt=""><span class="pud-msgr-dot" hidden></span>';
  doc.body.append(button);
  button.hidden = true;
  undo.push(() => button.remove());

  const GRIP = '<div class="pud-msgr-grip" data-grip title="Потяните, чтобы изменить размер окна. Двойной щелчок возвращает прежний размер." aria-label="Изменить размер окна" role="separator"></div>';
  const win = doc.createElement('section');
  win.id = MESSENGER_ID;
  win.className = 'pud-msgr';
  win.dataset.kind = 'chat';
  win.hidden = true;
  win.setAttribute('role', 'dialog');
  win.innerHTML = `
    <header class="pud-msgr-head">
      <div class="pud-msgr-who"><img class="pud-msgr-ava" alt=""><b class="pud-msgr-name"></b></div>
      <button type="button" class="pud-msgr-gear" data-act="settings" title="Настройки Сиесты: её модель, обращения, карточка автора">${icon('gear')}<span>Настройки</span></button>
      <button type="button" class="pud-msgr-x" data-act="min" title="Закрыть" aria-label="Закрыть">×</button>
    </header>
    <div class="pud-msgr-notes"></div>
    <div class="pud-msgr-thread" role="log" aria-live="polite"></div>
    <footer class="pud-msgr-foot">
      <textarea rows="1" class="pud-msgr-input" placeholder="Сообщение"></textarea>
      <button type="button" class="pud-msgr-send" data-act="send">Отпр.</button>
    </footer>
    ${GRIP}`;
  doc.body.append(win);
  undo.push(() => win.remove());
  const thread = win.querySelector('.pud-msgr-thread');
  const notes = win.querySelector('.pud-msgr-notes');
  const input = win.querySelector('.pud-msgr-input');
  const sendButton = win.querySelector('.pud-msgr-send');

  // ── общие дела всех окон Сиесты: место, перетаскивание, размер, «наверх» ──
  const ORDER = ['chat', 'prompter', 'ask', 'find', 'help', 'translate'];
  const chatW = { kind: 'chat', el: win, open: false };
  const wins = { chat: chatW };
  let zTop = 1301;
  const raise = w => { zTop += 1; w.el.style.zIndex = String(zTop); };
  const num = value => (Number.isFinite(value) ? value : null);
  // у чата свои прежние ключи настроек (чтобы не потерять место, выбранное раньше), у остальных окон — settings.siestaWins[вид]
  const keptOf = kind => (kind === 'chat'
    ? { pos: settings?.messengerPos, size: settings?.messengerSize }
    : { pos: settings?.siestaWins?.[kind]?.pos, size: settings?.siestaWins?.[kind]?.size });
  const keep = (kind, key, value) => {
    if (!settings) return;
    if (kind === 'chat') {
      const name = key === 'pos' ? 'messengerPos' : 'messengerSize';
      if (value) settings[name] = value; else delete settings[name];
    } else {
      const box = (settings.siestaWins ??= {});
      box[kind] = { ...(box[kind] ?? {}) };
      if (value) box[kind][key] = value; else delete box[kind][key];
    }
    try { save(); } catch (error) { report('сиеста: сохранение окна', error); }
  };
  // самое малое, до чего окно можно сжать: у чата больше, у окон-инструментов меньше (таймер — совсем маленький)
  const minOf = kind => (kind === 'chat' ? { width: 280, height: 300 } : { width: 240, height: 260 });
  const sizeKept = kind => {
    const kept = keptOf(kind).size;
    if (!kept || num(kept.width) === null || num(kept.height) === null) return null;
    const min = minOf(kind);
    return { width: Math.max(min.width, Math.min(view.innerWidth - 16, Math.round(kept.width))), height: Math.max(min.height, Math.min(view.innerHeight - 16, Math.round(kept.height))) };
  };
  /** Опора: правый нижний угол экрана, а если рядом со строкой ввода нет места, над ней у правого края (на случай, когда Сиесты на экране нет). */
  const placeButton = () => {
    const rect = (doc.getElementById('form_sheld') ?? form).getBoundingClientRect();
    const size = 44;
    const rail = Number.parseFloat(doc.documentElement.style.getPropertyValue('--ku-rail-right')) || 0;
    const roomRight = view.innerWidth - rect.right - rail;
    if (rect.width && roomRight >= size + 16) {
      button.style.left = `${Math.round(view.innerWidth - size - 12 - rail)}px`;
      button.style.top = `${Math.round(view.innerHeight - size - 12)}px`;
    } else {
      button.style.left = `${Math.max(8, Math.round(view.innerWidth - size - 12 - rail))}px`;
      button.style.top = `${Math.max(8, Math.round((rect.top || view.innerHeight) - size - 10))}px`;
    }
  };
  const placeWin = w => {
    const { kind, el } = w;
    const size = sizeKept(kind);
    el.style.width = size ? `${size.width}px` : '';
    el.style.height = size ? `${size.height}px` : '';
    const width = size ? size.width : (el.offsetWidth || Math.min(340, view.innerWidth - 16));
    const kept = keptOf(kind).pos;
    // окно унесли: оно остаётся там
    if (kept && num(kept.left) !== null && num(kept.top) !== null) {
      el.style.left = `${Math.max(0, Math.min(view.innerWidth - 60, kept.left))}px`;
      el.style.top = `${Math.max(0, Math.min(view.innerHeight - 60, kept.top))}px`;
      el.style.bottom = 'auto';
      return;
    }
    placeButton();
    // несколько окон лежат лесенкой: ни одно не закрывает другое целиком
    const step = Math.max(0, ORDER.indexOf(kind)) % 4 * 28;
    el.style.top = '';
    const stage = doc.querySelector('#pud-peek:not([hidden]) .pud-peek-stage');
    if (stage) {
      // рядом с Сиестой: по другую сторону от края экрана, низом вровень с её кнопками, верх не уходит за край
      const at = stage.getBoundingClientRect();
      const dock = doc.querySelector('#pud-peek .pud-peek-dock')?.getBoundingClientRect();
      const toLeft = at.left - width - 10 - step;
      el.style.left = `${Math.max(8, Math.min(view.innerWidth - width - 8, toLeft >= 8 ? toLeft : at.right + 10 + step))}px`;
      const low = view.innerHeight - (dock?.bottom ?? at.bottom) + step;
      const high = view.innerHeight - (el.offsetHeight || 0) - 8;
      el.style.bottom = `${Math.round(Math.max(8, Math.min(low, high)))}px`;
      return;
    }
    const left = Number.parseFloat(button.style.left) || 0;
    const top = Number.parseFloat(button.style.top) || 0;
    el.style.left = `${Math.max(8, Math.min(view.innerWidth - width - 8, left + 44 - width - step))}px`;
    el.style.bottom = `${Math.max(8, Math.round(view.innerHeight - top + 10 + step))}px`;
  };
  const placeAll = () => { for (const w of Object.values(wins)) if (w.open) placeWin(w); };
  const resizeObserver = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(() => placeAll()) : null;
  resizeObserver?.observe(form);
  view.addEventListener('resize', placeAll);
  const onMoved = () => placeAll();
  doc.addEventListener('zk-siesta-moved', onMoved);
  undo.push(() => { resizeObserver?.disconnect(); view.removeEventListener('resize', placeAll); doc.removeEventListener('zk-siesta-moved', onMoved); });

  /** Окно можно носить за шапку и тянуть за уголок внизу справа; место и размер запоминаются, двойной щелчок по уголку возвращает прежний размер. */
  const movable = w => {
    const { el, kind } = w;
    let carry = null;
    const head = el.querySelector('.pud-msgr-head');
    head.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button')) return;
      const rect = el.getBoundingClientRect();
      carry = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      head.setPointerCapture?.(event.pointerId);
      el.classList.add('pud-msgr-carried');
    });
    head.addEventListener('pointermove', event => {
      if (!carry) return;
      el.style.bottom = 'auto';
      el.style.left = `${Math.max(0, Math.min(view.innerWidth - 60, event.clientX - carry.dx))}px`;
      el.style.top = `${Math.max(0, Math.min(view.innerHeight - 60, event.clientY - carry.dy))}px`;
    });
    const letGo = () => {
      if (!carry) return;
      carry = null;
      el.classList.remove('pud-msgr-carried');
      keep(kind, 'pos', { left: Number.parseFloat(el.style.left) || 0, top: Number.parseFloat(el.style.top) || 0 });
    };
    head.addEventListener('pointerup', letGo);
    head.addEventListener('pointercancel', letGo);
    let stretch = null;
    const grip = el.querySelector('[data-grip]');
    grip.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      // с этой минуты окно висит за левый верхний угол: растёт вправо и вниз под рукой
      el.style.left = `${Math.round(rect.left)}px`;
      el.style.top = `${Math.round(rect.top)}px`;
      el.style.bottom = 'auto';
      stretch = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height, left: rect.left, top: rect.top };
      grip.setPointerCapture?.(event.pointerId);
      el.classList.add('pud-msgr-carried');
    });
    grip.addEventListener('pointermove', event => {
      if (!stretch) return;
      const min = minOf(kind);
      el.style.width = `${Math.round(Math.max(min.width, Math.min(view.innerWidth - Math.max(0, stretch.left) - 8, stretch.width + event.clientX - stretch.x)))}px`;
      el.style.height = `${Math.round(Math.max(min.height, Math.min(view.innerHeight - Math.max(0, stretch.top) - 8, stretch.height + event.clientY - stretch.y)))}px`;
    });
    const stretchDone = () => {
      if (!stretch) return;
      stretch = null;
      el.classList.remove('pud-msgr-carried');
      const rect = el.getBoundingClientRect();
      keep(kind, 'size', { width: Math.round(rect.width), height: Math.round(rect.height) });
      keep(kind, 'pos', { left: Number.parseFloat(el.style.left) || 0, top: Number.parseFloat(el.style.top) || 0 });
      if (kind === 'chat') thread.scrollTop = thread.scrollHeight;
    };
    grip.addEventListener('pointerup', stretchDone);
    grip.addEventListener('pointercancel', stretchDone);
    grip.addEventListener('dblclick', () => { keep(kind, 'size', null); placeWin(w); });
    el.addEventListener('pointerdown', () => raise(w), true);
  };
  movable(chatW);

  // ── остальные окна: у каждой кнопки под Сиестой своё, со своим видом (стили: style/pud.css, [data-kind]) ──
  const signal = (type, state, extra = {}) => { try { view.document?.dispatchEvent(new view.CustomEvent(type, { detail: { state, ...extra } })); } catch (error) { report('сиеста: сигнал', error); } };
  const say = (text, spec = {}) => { try { shared.peek?.show?.({ text, ...spec }); } catch (error) { report('сиеста: реплика', error); } };
  const world = api.world ?? null;
  const timer = createTimerController({ view, settings: settings ?? {}, save, say, signal });
  undo.push(() => timer.destroy());
  const TOOLS = {
    prompter: { icon: '🎭', title: 'Суфлёр' },
    ask: { icon: '🔎', title: 'Спросить о мире', world: true },
    find: { icon: '📖', title: 'Поиск по миру', world: true },
    help: { icon: '🛠', title: 'Помощь с энциклопедией', world: true },

    translate: { icon: '🌐', title: 'Переводчик' },
  };
  const available = kind => kind === 'chat' || (TOOLS[kind] && (!TOOLS[kind].world || world));
  const mountPane = w => {
    const host = w.el.querySelector('.pud-msgr-pane');
    const deps = { settings: settings ?? {}, save, report };
    switch (w.kind) {
      case 'ask': case 'find': case 'help': return createWorldPane(doc, host, { world, signal, report, mode: w.kind, lockMode: true });
      case 'prompter': return createPrompterPane(doc, host, { prompter: payload => api.prompter(payload), signal, report, chatId: () => world?.chatId?.() ?? '' });

      case 'translate': return createTranslatePane(doc, host, { view, signal, report });
      default: return null;
    }
  };
  const buildTool = kind => {
    const spec = TOOLS[kind];
    const el = doc.createElement('section');
    el.id = `${MESSENGER_ID}-${kind}`;
    el.className = 'pud-msgr pud-tool';
    el.dataset.kind = kind;
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', spec.title);
    el.innerHTML = `
      <header class="pud-msgr-head">
        <div class="pud-msgr-who"><span class="pud-tool-ico" aria-hidden="true">${spec.icon}</span><b class="pud-msgr-name">${escapeHtml(spec.title)}</b></div>
        <button type="button" class="pud-msgr-gear" data-act="settings" title="Настройки Сиесты">${icon('gear')}<span>Настройки</span></button>
        <button type="button" class="pud-msgr-x" data-act="close" title="Закрыть" aria-label="Закрыть">×</button>
      </header>
      <div class="pud-msgr-pane" data-pane="${kind}"></div>
      ${GRIP}`;
    doc.body.append(el);
    const w = { kind, el, open: false, pane: null };
    wins[kind] = w;
    el.addEventListener('click', event => {
      if (event.target.closest('[data-act="close"]')) closeKind(kind);
      else if (event.target.closest('[data-act="settings"]')) shared.hub?.open?.('assistants');
    });
    el.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeKind(kind); } });
    movable(w);
    undo.push(() => { try { w.pane?.destroy?.(); } catch (error) { report('откат окна', error); } el.remove(); });
    return w;
  };
  const openTool = kind => {
    if (!available(kind)) return false;
    const w = wins[kind] ?? buildTool(kind);
    w.open = true;
    w.el.hidden = false;
    placeWin(w);
    raise(w);
    w.pane ??= mountPane(w);
    w.pane?.show?.();
    paintModel();
    return true;
  };
  const closeKind = kind => {
    if (kind === 'chat') { setOpen(false); return; }
    const w = wins[kind];
    if (!w) return;
    w.open = false;
    w.el.hidden = true;
  };
  const openKind = kind => { if (kind === 'chat') { setOpen(true); raise(chatW); return true; } return openTool(kind); };
  const isOpen = kind => Boolean(wins[kind]?.open);
  const toggleKind = kind => (isOpen(kind) ? closeKind(kind) : openKind(kind));
  /** Кто отвечает Сиесте: не отдельной строкой в каждом окне, а подсказкой на шестерёнке (она ведёт в настройки). */
  const paintModel = () => {
    if (!data.model) return;
    const text = data.model.own ? `Настройки Сиесты. Сейчас отвечает своя модель: ${data.model.text}.` : 'Настройки Сиесты. Сейчас отвечает основная модель чата: выбери Сиесте свою, чтобы она отвечала независимо от рассказчика.';
    for (const node of doc.querySelectorAll('.pud-msgr-gear')) node.title = text;
  };

  // часы над Сиестой: ui/peek.js рисует их по событию zk-siesta-clock { text, phase, label, running } (пусто — таймера нет)
  // «Включить таймер» показывает часы над Сиестой, даже если таймер ещё не пущен: там его запускают, останавливают и сбрасывают
  let clockOpen = false;
  const clockState = () => {
    const state = timer.state();
    if (state) return { text: formatClock(timer.left()), phase: state.phase, label: PHASE_LABELS[state.phase], running: timerRunning(state), idle: false };
    return clockOpen ? { text: formatClock(timer.config().work * 60_000), phase: 'work', label: 'Таймер не запущен', running: false, idle: true } : null;
  };
  let clockShown = '';
  const sendClock = () => {
    const now = clockState();
    const key = now ? `${now.text}|${now.phase}|${now.running}|${now.idle}` : '';
    if (key === clockShown) return;
    clockShown = key;
    try { doc.dispatchEvent(new view.CustomEvent('zk-siesta-clock', { detail: now })); } catch (error) { report('сиеста: часы', error); }
  };
  undo.push(timer.subscribe(sendClock));
  view.setTimeout(sendClock, 1200);
  shared.siestaTools = {
    /** Открыть окно кнопки: chat, prompter, ask, find, help, notes, translate, timer (name 'world' + mode — прежний вид вызова). */
    openTab: (name, { mode } = {}) => openKind(name === 'world' ? (mode || 'ask') : name),
    open: openKind,
    close: closeKind,
    /** Нажатие кнопки под Сиестой: закрытое окно открывается, открытое закрывается. */
    toggle: toggleKind,
    /** «Включить таймер»: часы появляются над Сиестой (запускать их там). Нажатие на идущий таймер его не трогает. */
    timer: () => { clockOpen = true; sendClock(); return 'opened'; },
    /** Кнопки часов: toggle — запустить/остановить/продолжить, reset — сбросить, hide — убрать часы (таймер при этом сбрасывается). */
    clockDo: action => {
      const state = timer.state();
      if (action === 'toggle') { if (!state) timer.start(); else if (timerRunning(state)) timer.pause(); else timer.resume(); }
      else if (action === 'reset') timer.reset();
      else if (action === 'hide') { timer.reset(); clockOpen = false; }
      sendClock();
    },
    timerConfig: () => timer.config(),
    setTimerConfig: patch => { timer.setConfig(patch); sendClock(); },
    clock: clockState,
    isOpen,
  };
  undo.push(() => { delete shared.siestaTools; clockShown = ''; try { doc.dispatchEvent(new view.CustomEvent('zk-siesta-clock', { detail: null })); } catch { /* страница закрывается */ } });


  // ── отрисовка ──
  const renderHead = () => {
    win.querySelector('.pud-msgr-name').textContent = data.assistant?.name ?? 'Сиеста';
    const face = avatarOf(data);
    if (face !== shownFace) { shownFace = face; win.querySelector('.pud-msgr-ava').src = face; button.querySelector('img').src = face; }
    button.title = `Чат: ${data.assistant?.name ?? 'ассистент'}`;
    button.querySelector('.pud-msgr-dot').hidden = !unread;
    // новое сообщение от неё: точка на кнопке «Поболтать» под Сиестой
    doc.querySelector('.pud-peek-dock [data-dock="chat"]')?.classList.toggle('unread', unread);
    paintModel();
  };
  const renderNotes = () => {
    const list = data.conclusions ?? [];
    const on = list.filter(item => item.on).length;
    notes.innerHTML = `<button type="button" class="pud-msgr-notes-head" data-act="notes" aria-expanded="${notesOpen}">Договорённости · ${on} из ${list.length}<span aria-hidden="true">${notesOpen ? '▴' : '▾'}</span></button>
      ${notesOpen ? `<div class="pud-msgr-notes-body">${list.length ? list.map(item => editing === item.id
    ? `<div class="pud-msgr-note"><textarea class="text_pole" data-edit="${escapeHtml(item.id)}" rows="3">${escapeHtml(editText)}</textarea><div class="pud-msgr-row"><button type="button" class="menu_button" data-act="note-save" data-id="${escapeHtml(item.id)}">Сохранить</button><button type="button" class="menu_button" data-act="note-cancel">Отмена</button></div></div>`
    : `<div class="pud-msgr-note${item.on ? '' : ' off'}"><label><input type="checkbox" data-toggle="${escapeHtml(item.id)}" ${item.on ? 'checked' : ''}><span>${escapeHtml(item.text)}</span></label><span class="pud-msgr-row"><button type="button" class="pud-msgr-mini" data-act="note-edit" data-id="${escapeHtml(item.id)}" title="Поправить">${icon('pencil')}</button><button type="button" class="pud-msgr-mini" data-act="note-del" data-id="${escapeHtml(item.id)}" title="Удалить">${icon('trash')}</button></span></div>`).join('')
    : '<p class="pud-tech">Пока ничего. Когда вы к чему-то придёте, ассистент предложит вывод, и после «Да» он появится здесь и будет уходить рассказчику.</p>'}
        ${data.messages.length ? '<button type="button" class="pud-msgr-clear" data-act="clear">Очистить переписку (договорённости останутся)</button>' : ''}</div>` : ''}`;
  };
  const renderThread = () => {
    const name = data.assistant?.name ?? 'Сиеста';
    const lastUser = (() => { for (let i = data.messages.length - 1; i >= 0; i--) if (data.messages[i].role === 'user') return i; return -1; })();
    const bubbles = data.messages.map((message, index) => `<div class="pud-msgr-msg ${message.role}"><span>${escapeHtml(message.text)}</span>${index === lastUser ? `<small>${data.busy ? 'Доставлено' : 'Прочитано'}</small>` : ''}</div>`).join('');
    const hint = data.messages.length ? '' : `<p class="pud-msgr-hint">Это чат с «${escapeHtml(name)}», а не с героями: писать «OOC» не нужно. Сиеста видит последние сообщения игры и поможет разобраться, что и как вести дальше. В игровой чат отсюда ничего не попадает.</p>`;
    const waited = data.busy && busySince ? Math.round((Date.now() - busySince) / 1000) : 0;
    const typing = data.busy ? `<div class="pud-msgr-msg assistant typing"><span><i></i><i></i><i></i></span>${waited > 5 ? `<small>думает уже ${waited} с</small>` : ''}</div>` : '';
    const plaque = data.proposal ? `<div class="pud-msgr-plaque" role="group" aria-label="Вывод ассистента"><b>Вывод</b><p>${escapeHtml(data.proposal)}</p><p class="pud-tech">Отправляем в инъекцию? После «Да» это будет уходить рассказчику с каждым запросом, пока вы не выключите пункт в «Договорённостях».</p><div class="pud-msgr-row"><button type="button" class="menu_button" data-act="yes">Да</button><button type="button" class="menu_button" data-act="no">Нет</button><button type="button" class="menu_button" data-act="more">Ещё не всё</button></div></div>` : '';
    const last = data.messages.at(-1);
    const retry = !data.busy && last ? `<button type="button" class="pud-msgr-retry" data-act="retry">↻ ${last.role === 'user' ? 'Ответа нет, повторить' : 'Ответить заново'}</button>` : '';
    thread.innerHTML = hint + bubbles + typing + plaque + retry;
    thread.scrollTop = thread.scrollHeight;
  };
  const renderAll = () => {
    renderHead(); renderNotes(); renderThread();
    sendButton.disabled = Boolean(data.busy);
  };
  const setOpen = next => {
    open = next;
    chatW.open = next;
    win.hidden = !open;
    button.classList.toggle('on', open);
    if (open) { unread = false; seen = data.messages.length; placeWin(chatW); raise(chatW); renderAll(); view.setTimeout(() => input.focus(), 30); } else renderHead();
  };
  const toggle = () => setOpen(!open);


  // ── действия ──
  const run = async (what, task) => {
    try { await task(); } catch (error) { report(`ассистент: ${what}`, error); globalThis.toastr?.error?.(error?.message || 'Не получилось. Подробности в консоли (F12).', 'Закулисье'); }
  };
  const send = () => {
    const text = input.value.trim();
    if (!text || data.busy) return;
    input.value = '';
    draft = '';
    fit();
    run('отправка', () => api.send(text));
  };
  const fit = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 110)}px`; };
  input.addEventListener('input', () => { draft = input.value; fit(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(); }
    if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); }
  });
  win.addEventListener('click', event => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const act = target.dataset.act;
    const id = target.dataset.id;
    if (act === 'min') setOpen(false);
    else if (act === 'send') send();
    else if (act === 'settings') shared.hub?.open?.('assistants');
    else if (act === 'yes' || act === 'no' || act === 'more') run('вывод', () => api.answer(act === 'yes' ? 'yes' : act === 'more' ? 'more' : 'no'));
    else if (act === 'notes') { notesOpen = !notesOpen; renderNotes(); }
    else if (act === 'note-edit') { editing = id; editText = (data.conclusions.find(item => item.id === id)?.text) ?? ''; renderNotes(); }
    else if (act === 'note-cancel') { editing = ''; renderNotes(); }
    else if (act === 'note-save') run('правка', async () => { await api.conclusion({ id, op: 'edit', text: win.querySelector('[data-edit]')?.value ?? '' }); editing = ''; });
    else if (act === 'note-del') run('удаление', () => api.conclusion({ id, op: 'remove' }));
    else if (act === 'retry') run('повтор', () => api.retry());
    else if (act === 'clear') run('очистка', () => api.clear());
  });
  win.addEventListener('change', event => {
    const box = event.target.closest?.('[data-toggle]');
    if (box) run('договорённость', () => api.conclusion({ id: box.dataset.toggle, op: 'toggle' }));
  });
  win.addEventListener('input', event => { const area = event.target.closest?.('[data-edit]'); if (area) editText = area.value; });
  const onButton = event => {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggle();
  };
  button.addEventListener('click', onButton);
  button.addEventListener('keydown', onButton);
  shared.messenger = { open: () => setOpen(true), close: () => setOpen(false), toggle };
  undo.push(() => { delete shared.messenger; });

  // ── обновления из Закулисья ──
  const stop = api.subscribe(next => {
    const wasLength = data.messages.length;
    data = next;
    // Сиеста в углу окна думает, пока отвечает (событие читает ui/peek.js)
    if (data.busy && !busySince) { busySince = Date.now(); busyTimer = view.setInterval(() => { if (open && data.busy) renderThread(); }, 3000); view.document?.dispatchEvent(new view.CustomEvent('zk-siesta-state', { detail: { state: 'think' } })); }
    if (!data.busy && busySince) { busySince = 0; view.clearInterval(busyTimer); view.document?.dispatchEvent(new view.CustomEvent('zk-siesta-free', { detail: { state: 'think' } })); }
    if (open) { seen = data.messages.length; renderAll(); } else {
      if (data.messages.length > seen && data.messages.length >= wasLength) unread = true;
      renderHead();
    }
  });
  undo.push(stop);
  renderHead();
  placeAll();
  // строка ввода появляется и двигается позже старта: окна переставляются на следующем кадре и после загрузки
  view.requestAnimationFrame?.(placeAll);
  view.setTimeout(placeAll, 800);

  undo.push(() => view.clearInterval(busyTimer));
  return () => { for (const fn of undo.reverse()) { try { fn(); } catch (error) { report('откат мессенджера', error); } } };
}
