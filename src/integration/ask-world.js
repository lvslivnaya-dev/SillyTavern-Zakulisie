/**
 * Йормуг, «Спросить у энциклопедии»: a one-eyed winged creature lives on the page while the function is switched on. He flies about,
 * now and then lands to run along the bottom of the page or the upper edge of the chat, and when nobody minds him for long he lies
 * down at the bottom of the page and sleeps. A press stops him (the wings keep beating)
 * and opens his window: a question about the world of this chat, and, if asked for, the posts to read first. He may be dragged about,
 * and sent to a branch: there he sits (branch and all can be dragged), looks round, yawns and dozes, until he is let fly again.
 * His drawings and movements: core/ask-creature.js and integration/ask-creature.js.
 *
 * deps = {
 *   isOn() → boolean,                         the switch in the encyclopedia
 *   secrets() → boolean, setSecrets(on),      may he tell the secrets
 *   perched() → boolean, setPerched(on),      does he sit on the branch
 *   home() → { x, y } | null, setHome(spot),  where the branch is, as parts (0…1) of the free room of the page
 *   size?() → { w, h } | null, setSize?(size), the size the window was given
 *   chatId() → string,
 *   lastPost() → number,                      the number of the last post (-1: no posts)
 *   chatBox?() → { left, right, top } | null, the chat block: he runs along its upper edge
 *   ask({ question, from, to, secrets, history, progress(text), mode: 'ask'|'help', task, script }) → Promise<{ answer, used, note, posts }>,
 *   search({ query, secrets }) → Promise<{ total, results: [{ id?, name, kind, world, brief, hits: [{ title, before, hit, after }], more }] }>   the script alone, no model
 *   openCard?(id)                            opens that card of the encyclopedia
 *   script?() → boolean, setScript?(on)      does the question look for records by the script (one request fewer)
 *   assets → the address of the folder with his drawings, log?(text, error), random?() → 0…1 }
 */
import { FRAME, SIT_GESTURES } from '../core/ask-creature.js';
import { createCreature } from './ask-creature.js';
import { HELP_TASKS } from '../core/ask-helper.js';

const SIZE = 120; // the part of the creature that is pressed, px
const HEIGHT = 128;
const ART = { left: (SIZE - FRAME.w) / 2, top: -32 }; // where the drawing lies from that part
const SPEED = 75; // px per second
const SWIFT = 210; // a quick flight
const RUN = 150; // along an edge
const FEET = 113; // from the top of the pressed part to his paws on the ground
const HEAD = 96; // how high he stands: an edge nearer to the top of the page is lowered by this much
const RUN_CHANCE = 0.2; // of choosing an edge to run along instead of a new place in the air
const HASTE = 320; // to the branch
const MARGIN = 12;
const PANEL = { w: 420, h: 540, minW: 300, minH: 360 }; // the window: as it comes, and the smallest it may be made
const DRAG = 6; // px of movement that make a press a drag
const NAP_AFTER = 150_000; // ms without a touch: he goes to sleep
const NAP = 70_000; // how long a nap lasts, at least
const DOZE_AFTER = 180_000; // ms without a touch on the branch: he dozes off

/** The words of the answer without the marks of markdown a model may still put in. */
export const plainAnswer = text => String(text ?? '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/^#{1,6}[ \t]+/gm, '').replace(/^[ \t]*\* /gm, '— ');

const el = (tag, options = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), options);
  node.append(...children.filter(Boolean));
  return node;
};

export function mountAskWorld(deps) {
  let eye = null;
  let creature = null;
  let panel = null;
  let frame = 0;
  let before = null;
  let history = [];
  let chat = '';
  let busy = false;
  let kept = null; // the size of the window chosen in this page
  let helping = false; // the window: a question about the world, or help with writing it
  let finding = false; // the window: the search by the script alone (no model)
  let found = null; // its last answer: { query, total, results }
  let task = HELP_TASKS[0].id;
  let pending = ''; // the question still being answered
  let status = '';
  let drag = null;
  let dragged = false; // the press that ends a drag opens nothing
  // roam, wait | toRun, run | toBranch, perching, sit, rising | toBed, lying, asleep, waking
  let mode = 'roam';
  let now = 0;
  let touched = null; // when somebody last minded him (null: at the next frame)
  let until = 0; // the end of a pause, of a nap, or the next gesture
  let swift = false;
  let track = null; // the edge he runs along: { y, from, to }
  let waveAt = 0; // when he waves his paws next
  let tilt = 0;
  let facing = 1;
  const spot = { x: 0, y: 0 };
  const speed = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };

  const random = () => (deps.random ?? Math.random)();
  const width = () => window.innerWidth;
  const height = () => window.innerHeight;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
  const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const perched = () => Boolean(deps.perched?.());
  const onBranch = () => mode === 'sit' || mode === 'perching';
  const freeX = () => Math.max(1, width() - SIZE - MARGIN * 2);
  const freeY = () => Math.max(1, height() - HEIGHT - MARGIN * 2);

  /** The place of the branch: where it was left, else in the upper right of the page. */
  function home() {
    const saved = deps.home?.();
    const part = value => clamp(Number(value) || 0, 0, 1);
    if (saved && Number.isFinite(Number(saved.x))) return { x: MARGIN + part(saved.x) * freeX(), y: MARGIN + part(saved.y) * freeY() };
    return { x: clamp(width() - SIZE - 90, MARGIN, width()), y: clamp(80, MARGIN, height() - HEIGHT - MARGIN) };
  }

  function enter(next) {
    mode = next;
    if (eye) eye.dataset.mode = next;
  }

  function place() {
    if (!eye) return;
    eye.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
    creature.node.style.transform = `scale(${facing}, 1) rotate(${(tilt * facing).toFixed(2)}deg)`;
  }

  function newGoal() {
    goal.x = MARGIN + random() * Math.max(0, width() - SIZE - MARGIN * 2);
    goal.y = MARGIN + random() * Math.max(0, height() - HEIGHT - MARGIN * 3);
    swift = random() < 0.22 && Math.abs(goal.x - spot.x) > 300;
  }

  function fly() {
    enter('roam');
    newGoal();
    waveAt = now + 12000 + random() * 20000;
  }

  /** The edges he can run along: the bottom of the page and the upper edge of the chat. y — where his paws are. */
  function edges() {
    const list = [{ left: MARGIN, right: width() - MARGIN, y: height() - 4 }];
    const box = deps.chatBox?.();
    if (box && box.right - box.left > 320) list.push({ left: Math.max(MARGIN, box.left), right: Math.min(width() - MARGIN, box.right), y: clamp(box.top, HEAD, height() - 4) });
    return list;
  }

  /** Flies to one end of an edge, to run from there toward the other. */
  function goRunning() {
    const list = edges();
    const edge = list[Math.floor(random() * list.length) % list.length];
    const low = edge.left, high = Math.max(edge.left, edge.right - SIZE);
    const long = (high - low) * (0.45 + random() * 0.55);
    const leftward = spot.x > (low + high) / 2;
    const from = leftward ? high : low;
    track = { y: edge.y - FEET, from, to: leftward ? from - long : from + long };
    goal.x = from;
    goal.y = track.y;
    swift = true;
    enter('toRun');
  }

  function sitDown() {
    enter('sit');
    creature.play('sit');
    until = now + 5000 + random() * 8000;
  }

  /** Moves toward the goal, speeding up and slowing down softly. → the distance still to go */
  function steer(step, top) {
    const dx = goal.x - spot.x;
    const dy = goal.y - spot.y;
    const left = Math.hypot(dx, dy);
    const want = left > 1 ? (calm() ? top * 0.45 : top) * Math.min(1, left / 130 + 0.12) : 0;
    const ease = Math.min(1, step * 2.4);
    speed.x += ((left > 1 ? (dx / left) * want : 0) - speed.x) * ease;
    speed.y += ((left > 1 ? (dy / left) * want : 0) - speed.y) * ease;
    spot.x += speed.x * step;
    spot.y += speed.y * step;
    return left;
  }

  /** In the air: the wings beat faster when he hurries; the paws rest unless he waves them. */
  function wings() {
    facing = 1;
    if (creature.name() === 'wave' && !creature.done(now)) return;
    creature.play(Math.hypot(speed.x, speed.y) > 140 ? 'rush' : 'hover');
  }

  /** What he does this moment. */
  function live(step) {
    touched ??= now;
    const held = Boolean(drag?.moved);
    let lean = 0;
    if (held) {
      if (!onBranch()) { creature.play('held'); facing = 1; lean = clamp(drag.swing, -22, 22); drag.swing *= Math.max(0, 1 - step * 5); }
    } else if (mode === 'roam' || mode === 'wait') {
      if (panel) { speed.x *= Math.max(0, 1 - step * 6); speed.y *= Math.max(0, 1 - step * 6); spot.x += speed.x * step; spot.y += speed.y * step; airTalk(); }
      else if (now - touched > NAP_AFTER) {
        enter('toBed');
        goal.x = clamp(spot.x + (random() - 0.5) * 300, MARGIN + 40, width() - SIZE - 60);
        goal.y = Math.max(MARGIN, height() - HEIGHT - 70);
      } else if (mode === 'wait') {
        goal.y += Math.sin(now / 600) * step * 12;
        steer(step, 30);
        wings();
        if (now > until) fly();
      } else {
        const left = steer(step, swift ? SWIFT : SPEED);
        // it wavers a little on the way
        spot.y += Math.sin(now / 430) * step * 14;
        wings();
        if (left < 24) {
          const next = random();
          if (next < RUN_CHANCE) goRunning();
          else if (next < 0.55) { enter('wait'); until = now + 1200 + random() * 2600; } else newGoal();
        }
      }
      if (!panel && now > waveAt && creature.name() === 'hover') { creature.play('wave'); waveAt = now + 18000 + random() * 25000; }
      lean = clamp(speed.x * 0.06, -10, 10);
    } else if (mode === 'toRun') {
      if (!panel) {
        const left = steer(step, SWIFT);
        wings();
        lean = clamp(speed.x * 0.04, -8, 8);
        if (left < 14) { enter('run'); Object.assign(spot, goal); speed.x = speed.y = 0; creature.play('run'); }
      } else { speed.x *= Math.max(0, 1 - step * 6); speed.y *= Math.max(0, 1 - step * 6); spot.x += speed.x * step; spot.y += speed.y * step; airTalk(); }
    } else if (mode === 'run') {
      const way = Math.sign(track.to - spot.x) || 1;
      facing = way > 0 ? -1 : 1; // the drawing looks to the left
      spot.y += (track.y - spot.y) * Math.min(1, step * 10);
      if (panel) { creature.play('stand'); speed.x = 0; }
      else {
        creature.play('run');
        const left = Math.abs(track.to - spot.x);
        speed.x = way * (calm() ? RUN * 0.45 : RUN) * Math.min(1, left / 70 + 0.2);
        spot.x += speed.x * step;
        if (left < 6) { speed.x = way * 40; speed.y = -150; fly(); creature.play('hover'); }
      }
    } else if (mode === 'toBranch') {
      if (!panel) {
        Object.assign(goal, home());
        const left = steer(step, HASTE);
        wings();
        lean = clamp(speed.x * 0.04, -12, 12);
        if (left < 36) { enter('perching'); speed.x = speed.y = 0; creature.play('perch'); facing = 1; }
      }
    } else if (mode === 'perching') {
      const at = home();
      const ease = Math.min(1, step * 5);
      spot.x += (at.x - spot.x) * ease;
      spot.y += (at.y - spot.y) * ease;
      if (creature.done(now)) { Object.assign(spot, at); sitDown(); if (panel) branchTalk(); }
    } else if (mode === 'sit') {
      const name = creature.name();
      if (panel) { if (name !== 'sit' && creature.done(now)) creature.play('sit'); }
      else if (name === 'loaf') { /* stays asleep until touched */ }
      else if (name === 'curl') { if (creature.done(now)) creature.play('loaf'); }
      else if (now - touched > DOZE_AFTER) creature.play('curl');
      else if (name === 'sit' && now > until) creature.play(SIT_GESTURES[Math.floor(random() * SIT_GESTURES.length) % SIT_GESTURES.length]);
      else if (name !== 'sit' && creature.done(now)) { creature.play('sit'); until = now + 6000 + random() * 11000; }
    } else if (mode === 'rising') {
      if (creature.done(now)) { speed.x = -40; speed.y = -90; fly(); creature.play('hover'); }
    } else if (mode === 'toBed') {
      const left = steer(step, SPEED * 1.3);
      creature.play('swoop');
      facing = speed.x > 0 ? -1 : 1;
      if (left < 10) { enter('lying'); speed.x = speed.y = 0; creature.play('liedown'); }
    } else if (mode === 'lying') {
      if (creature.done(now)) { enter('asleep'); creature.play('sleep'); until = now + NAP + random() * NAP; }
    } else if (mode === 'asleep') {
      if (now > until) wake();
    } else if (mode === 'waking') {
      if (creature.done(now)) { touched = now; speed.x = 0; speed.y = -120; facing = 1; fly(); creature.play('hover'); }
    }
    tilt += (lean - tilt) * Math.min(1, step * 8);
  }

  function wake() {
    if (mode === 'asleep' || mode === 'lying') { enter('waking'); creature.play('wake'); }
    else if (mode === 'toBed') fly();
  }

  /** His look while the window is open: in the air and on the branch. */
  function airTalk() {
    const name = creature.name();
    if (busy) creature.play('ponderAir');
    else if (name !== 'magic' || creature.done(now)) creature.play('hover');
    facing = 1;
  }
  function branchTalk() { if (busy) creature.play('think'); }

  /** An answer came (or did not): he shows it. */
  function react(happy) {
    touched = now;
    if (!creature) return;
    if (mode === 'sit') creature.play(happy ? 'idea' : 'oops', { again: true });
    else if ((mode === 'roam' || mode === 'wait') && happy) creature.play('magic', { again: true });
  }

  function tick(time) {
    frame = 0;
    if (!eye) return;
    const step = Math.min(0.05, before === null ? 0 : (time - before) / 1000);
    before = time;
    now = time;
    live(step);
    place();
    creature.tick(time);
    frame = requestAnimationFrame(tick);
  }

  /** The creature follows the finger or the mouse; let go, he stays with the branch or flies on from there. */
  function draggable(node) {
    node.addEventListener('pointerdown', event => {
      dragged = false;
      if (event.button > 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: event.clientX - spot.x, dy: event.clientY - spot.y, last: event.clientX, swing: 0, moved: false };
      try { node.setPointerCapture(event.pointerId); } catch { /* without the capture the drag simply ends sooner */ }
    });
    node.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG) return;
        drag.moved = true;
        touched = now;
        eye.classList.add('held');
        // taken up while asleep or on the way somewhere: he is in the air now
        if (!onBranch()) { enter('roam'); facing = 1; }
      }
      drag.swing += (event.clientX - drag.last) * 0.5;
      drag.last = event.clientX;
      spot.x = clamp(event.clientX - drag.dx, MARGIN, width() - SIZE - MARGIN);
      spot.y = clamp(event.clientY - drag.dy, MARGIN, height() - HEIGHT - MARGIN);
      place();
      if (panel) settle();
    });
    const drop = event => {
      if (!drag || drag.id !== event.pointerId) return;
      const { moved } = drag;
      drag = null;
      eye?.classList.remove('held');
      if (!moved) return;
      dragged = true;
      touched = now;
      speed.x = speed.y = 0;
      if (perched()) {
        deps.setHome?.({ x: (spot.x - MARGIN) / freeX(), y: (spot.y - MARGIN) / freeY() });
        // dropped while flying: the branch grows right there
        if (!onBranch()) { enter('perching'); creature.play('perch'); }
      } else newGoal();
    };
    node.addEventListener('pointerup', drop);
    node.addEventListener('pointercancel', drop);
    // a press here must not close the drawers of the tavern
    for (const type of ['mousedown', 'pointerdown', 'touchstart', 'click']) node.addEventListener(type, event => event.stopPropagation());
  }

  function perch(on) {
    deps.setPerched?.(on);
    close();
    if (on) { if (!onBranch()) enter('toBranch'); }
    else if (onBranch()) { enter('rising'); creature.play('takeoff', { again: true }); }
    else fly();
  }

  function spawn() {
    if (eye) return;
    creature = createCreature({ assets: deps.assets, calm });
    Object.assign(creature.node.style, { left: `${ART.left}px`, top: `${ART.top}px` });
    eye = el('button', { type: 'button', id: 'ku-eye', title: 'Йормуг: спросить о мире (можно перетащить)' }, [creature.node]);
    eye.setAttribute('aria-label', 'Йормуг: спросить у энциклопедии');
    draggable(eye);
    eye.addEventListener('click', () => {
      if (dragged) { dragged = false; return; }
      if (panel) close(); else open();
    });
    Object.assign(spot, perched() ? home() : { x: Math.max(MARGIN, width() - SIZE - 60), y: Math.max(MARGIN, height() / 3) });
    speed.x = speed.y = tilt = 0;
    facing = 1;
    touched = null;
    before = null;
    document.body.append(eye);
    if (perched()) sitDown(); else { fly(); creature.play('hover'); }
    place();
    frame = requestAnimationFrame(tick);
  }

  function remove() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    panel?.remove();
    creature?.destroy();
    eye?.remove();
    panel = eye = creature = drag = null;
  }

  function close() {
    panel?.remove();
    panel = null;
    touched = now;
    if (mode === 'sit') { creature.play('sit'); until = now + 4000; }
    else if (mode === 'roam' || mode === 'wait') newGoal();
    else if (mode === 'run') creature.play('run');
  }

  function bubble(kind, text, note = '') {
    return el('div', { className: `ku-eye-msg ${kind}` }, [el('p', { textContent: text }), note ? el('small', { textContent: note }) : null]);
  }

  /** A record found by the script: its name, its short line, and the places where the words stand, the words lit. */
  function resultNode(item) {
    const open = item.id && deps.openCard ? el('button', { type: 'button', className: 'menu_button ku-eye-open', textContent: '↗', title: 'Открыть карточку в энциклопедии' }) : null;
    open?.addEventListener('click', () => deps.openCard(item.id));
    return el('div', { className: 'ku-eye-res' }, [
      el('div', { className: 'ku-eye-res-head' }, [el('b', { textContent: item.name }), el('small', { textContent: `${item.kind} · ${item.world}` }), open]),
      item.brief ? el('p', { className: 'ku-eye-res-brief', textContent: item.brief }) : null,
      ...item.hits.map(hit => el('p', { className: 'ku-eye-res-hit' }, [el('small', { textContent: `${hit.title}${hit.secret ? ' (тайна)' : ''}: ` }), hit.before, hit.hit ? el('mark', { textContent: hit.hit }) : null, hit.after])),
      item.more ? el('small', { className: 'ku-eye-res-more', textContent: `и ещё разделов: ${item.more}` }) : null,
    ]);
  }

  function drawFound(log) {
    if (!found) { log.replaceChildren(el('p', { className: 'ku-eye-hint', textContent: 'Ищу по тексту энциклопедии без модели: быстро, бесплатно и без выдумок. Впиши слово или несколько (название, народ, предмет), и я покажу записи, где о нём сказано, с кусочком текста. Чтобы я ещё и объяснил, нажми «Спросить ИИ».' })); return; }
    log.replaceChildren(
      bubble('mine', found.query),
      found.results.length ? el('p', { className: 'ku-eye-res-total', textContent: `Нашлось записей: ${found.total}${found.total > found.results.length ? `, показаны лучшие ${found.results.length}` : ''}` }) : bubble('theirs', 'Ничего не нашёл. Попробуй другое слово или его начало: «булав» найдёт и «булавка», и «булавки».'),
      ...found.results.map(resultNode),
    );
    log.scrollTop = 0;
  }

  function drawLog(log) {
    if (finding) { drawFound(log); return; }
    log.replaceChildren(...history.flatMap(item => [bubble('mine', item.question, item.read), bubble('theirs', item.answer, item.note)]));
    // an answer still on its way, when the window was closed and opened again
    if (pending) log.append(bubble('mine', pending), bubble('theirs wait', status));
    if (!history.length && !pending) log.append(el('p', { className: 'ku-eye-hint', textContent: helping ? 'Помогаю вести энциклопедию: подскажу, в какую подкатегорию записать, что дописать, нет ли уже такого и где записи спорят. Только советую: сам ничего не меняю.' : 'Я Йормуг. Спроси о мире этого чата: отвечаю только по тому, что записано в энциклопедии. Укажи номера постов, если вопрос о том, что происходит в сцене.' }));
    log.scrollTop = log.scrollHeight;
  }

  function open() {
    touched = now;
    // a nap or a flight to bed ends; on the branch he looks up
    wake();
    if (mode === 'sit') creature.play(['curl', 'loaf'].includes(creature.name()) ? 'uncurl' : busy ? 'think' : 'grin');
    const log = el('div', { className: 'ku-eye-log' });
    const question = el('textarea', { className: 'text_pole', rows: 3, maxLength: 2000, placeholder: 'О чём спросить? Enter — отправить, Shift+Enter — новая строка' });
    const number = hint => el('input', { type: 'number', min: 0, step: 1, className: 'text_pole', placeholder: hint });
    const from = number('с №');
    const to = number('по №');
    const last = deps.lastPost();
    const secrets = el('input', { type: 'checkbox', checked: deps.secrets() });
    secrets.addEventListener('change', () => deps.setSecrets(secrets.checked));
    const sendLabel = () => (finding ? 'Найти' : helping ? 'Помоги' : 'Спросить');
    const send = el('button', { type: 'button', className: 'menu_button', textContent: busy ? 'Смотрю…' : sendLabel(), disabled: busy });
    const current = () => HELP_TASKS.find(item => item.id === task) ?? HELP_TASKS[0];
    const tab = (label, view) => {
      const on = (view === 'find') === finding && (view === 'help') === (helping && !finding);
      const node = el('button', { type: 'button', className: `menu_button ku-eye-tab${on ? ' on' : ''}`, textContent: label });
      node.setAttribute('aria-pressed', String(on));
      node.addEventListener('click', () => { if (!on) { finding = view === 'find'; helping = view === 'help'; paint(); drawLog(log); } });
      return node;
    };
    const script = el('input', { type: 'checkbox', checked: deps.script?.() ?? true });
    script.addEventListener('change', () => deps.setScript?.(script.checked));
    const scriptRow = el('label', { className: 'ku-eye-script', title: 'Записи и разделы для ответа отбирает поиск по словам, а не модель: модель не читает список всего мира, ей уходит только найденное. Меньше токенов и быстрее. Выключено — модель сама читает список записей и выбирает' }, [script, el('span', { textContent: 'Искать скриптом (без лишнего запроса)' })]);
    const askAi = el('button', { type: 'button', className: 'menu_button ku-eye-askai', textContent: '🔎 Спросить ИИ об этом' });
    const tabs = el('div', { className: 'ku-eye-tabs' });
    const tasks = el('div', { className: 'ku-eye-tasks' });
    /** The tabs, the tasks of the helper and the words of the field follow the mode. */
    function paint() {
      tabs.replaceChildren(tab('🔎 Спросить', 'ask'), tab('📖 Найти', 'find'), tab('🛠 Помочь', 'help'));
      tasks.replaceChildren(...HELP_TASKS.map(item => {
        const node = el('button', { type: 'button', className: `menu_button ku-eye-task${item.id === task ? ' on' : ''}`, textContent: item.label });
        node.setAttribute('aria-pressed', String(item.id === task));
        node.addEventListener('click', () => { task = item.id; paint(); question.focus(); });
        return node;
      }));
      tasks.hidden = !helping || finding;
      scriptRow.hidden = helping || finding;
      askAi.hidden = !finding || !found?.results.length;
      question.placeholder = finding ? 'Что найти? Слово или несколько: «булавки», «свадьба север». Enter — искать' : helping ? current().placeholder : 'О чём спросить? Enter — отправить, Shift+Enter — новая строка';
      if (!busy) send.textContent = sendLabel();
    }
    const shut = el('button', { type: 'button', className: 'menu_button ku-eye-close', textContent: '×', title: 'Закрыть: Йормуг вернётся к своим делам' });
    shut.addEventListener('click', close);
    const seat = el('button', { type: 'button', className: 'menu_button ku-eye-perch', textContent: perched() ? '🕊 Пусть летает' : '🌿 На веточку', title: perched() ? 'Убрать веточку: пусть снова летает' : 'Посадить на веточку: будет сидеть спокойно' });
    seat.addEventListener('click', () => perch(!perched()));
    const face = el('img', { className: 'ku-eye-face', src: `${deps.assets}portrait.webp`, alt: '' });
    face.addEventListener('error', () => face.replaceWith(el('span', { textContent: '👁' })), { once: true });
    const head = el('div', { className: 'ku-eye-head' }, [face, el('b', { textContent: 'Йормуг' }), seat, shut]);

    async function submit() {
      const typed = question.value.trim();
      if (finding) {
        if (!typed || busy) return;
        try {
          found = { query: typed, ...(await deps.search({ query: typed, secrets: secrets.checked })) };
          paint();
          drawLog(log);
        } catch (error) {
          deps.log?.('Поиск по энциклопедии не сработал', error);
          log.replaceChildren(bubble('theirs error', error?.message || String(error)));
        }
        return;
      }
      const request = helping ? { mode: 'help', task: current().id } : {};
      if (busy || (!typed && !(helping && current().free))) return;
      const text = helping ? `${current().label}${typed ? `: ${typed}` : ''}` : typed;
      busy = true;
      pending = text;
      status = 'Листаю энциклопедию…';
      touched = now;
      if (mode === 'sit') creature?.play('think');
      const asked = chat;
      send.disabled = true;
      send.textContent = 'Смотрю…';
      log.querySelector('.ku-eye-hint')?.remove();
      log.append(bubble('mine', text), bubble('theirs wait', status));
      log.scrollTop = log.scrollHeight;
      try {
        const progress = line => {
          if (asked !== chat) return;
          status = line;
          const waiting = panel?.querySelector('.ku-eye-msg.wait p');
          if (waiting) waiting.textContent = line;
        };
        const result = await deps.ask({ question: typed, from: from.value, to: to.value, secrets: secrets.checked, history, progress, script: script.checked, ...request });
        if (asked !== chat) return; // another chat was opened meanwhile
        const read = result.posts ? `Прочитал посты № ${result.posts.from}–${result.posts.to}${result.posts.skipped ? ' (ранние не поместились)' : ''}` : '';
        const seen = result.used.length > 12 ? `${result.used.slice(0, 12).join(', ')} и ещё ${result.used.length - 12}` : result.used.join(', ');
        const note = [result.used.length ? `Смотрел: ${seen}` : 'Подходящих записей не нашёл', result.note].filter(Boolean).join('. ');
        history.push({ question: text, answer: plainAnswer(result.answer), read, note });
        pending = '';
        question.value = '';
        busy = false;
        react(true);
        // the window may have been closed and opened again while the answer was coming
        const open = panel?.querySelector('.ku-eye-log');
        if (open) drawLog(open);
      } catch (error) {
        deps.log?.('Энциклопедия не ответила', error);
        if (asked !== chat) return;
        busy = false;
        react(false);
        panel?.querySelector('.ku-eye-msg.wait')?.replaceWith(bubble('theirs error', error?.message || String(error)));
      } finally {
        busy = false;
        pending = '';
        const button = panel?.querySelector('.ku-eye-send');
        if (button) { button.disabled = false; button.textContent = finding ? 'Найти' : helping ? 'Помоги' : 'Спросить'; }
      }
    }
    send.classList.add('ku-eye-send');
    send.addEventListener('click', submit);
    askAi.addEventListener('click', () => { finding = false; helping = false; paint(); drawLog(log); submit(); });
    question.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(); }
    });

    panel = el('div', { id: 'ku-eye-panel' }, [
      head, tabs, tasks, log, askAi,
      el('div', { className: 'ku-eye-posts' }, [
        el('span', { textContent: 'Прочитать посты' }), from, to,
        el('small', { textContent: last < 0 ? 'постов пока нет' : `последний — № ${last}; пусто — не читать` }),
      ]),
      question, scriptRow,
      el('div', { className: 'ku-eye-foot' }, [el('label', { title: 'Разделы под замком, тайны и паспорт мира. Выключено — глаз о них не знает' }, [secrets, el('span', { textContent: 'Рассказывать тайны' })]), send]),
    ]);
    panel.append(resizer());
    paint();
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Йормуг: спросить у энциклопедии');
    settle();
    // keys typed here stay here: SillyTavern swipes and regenerates on keys it hears on the page
    for (const type of ['keydown', 'keyup']) panel.addEventListener(type, event => { if (type === 'keydown' && event.key === 'Escape') close(); event.stopPropagation(); });
    // a press inside the window must not close the drawers of the tavern
    for (const type of ['mousedown', 'pointerdown', 'touchstart', 'click']) panel.addEventListener(type, event => event.stopPropagation());
    document.body.append(panel);
    drawLog(log);
    question.focus();
  }


  /** The size of the window: the chosen one (else the usual), never larger than the page. */
  function sized(wanted = kept ?? deps.size?.()) {
    const side = (value, usual, least, room) => clamp(Number(value) || usual, Math.min(least, room), room);
    return { w: side(wanted?.w, PANEL.w, PANEL.minW, width() - MARGIN * 2), h: side(wanted?.h, PANEL.h, PANEL.minH, height() - MARGIN * 2) };
  }

  /**
   * The corner the window is stretched by. The opposite corner stays where it is; at the edge of the page the window grows the other
   * way. A double press brings the usual size back.
   */
  function resizer() {
    const grip = el('div', { className: 'ku-eye-grip', title: 'Потяните, чтобы изменить размер окна. Двойной щелчок вернёт обычный' });
    let start = null;
    const apply = size => {
      const at = { x: Number.parseFloat(panel.style.left) || MARGIN, y: Number.parseFloat(panel.style.top) || MARGIN };
      Object.assign(panel.style, { left: `${clamp(at.x, MARGIN, width() - size.w - MARGIN)}px`, top: `${clamp(at.y, MARGIN, height() - size.h - MARGIN)}px`, width: `${size.w}px`, height: `${size.h}px` });
    };
    grip.addEventListener('pointerdown', event => {
      if (event.button > 0) return;
      event.preventDefault();
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, ...sized() };
      try { grip.setPointerCapture(event.pointerId); } catch { /* without the capture the stretching simply ends sooner */ }
    });
    grip.addEventListener('pointermove', event => {
      if (!start || start.id !== event.pointerId) return;
      kept = sized({ w: start.w + event.clientX - start.x, h: start.h + event.clientY - start.y });
      apply(kept);
    });
    const done = event => {
      if (!start || start.id !== event.pointerId) return;
      start = null;
      if (kept) deps.setSize?.(kept);
    };
    grip.addEventListener('pointerup', done);
    grip.addEventListener('pointercancel', done);
    grip.addEventListener('dblclick', () => { kept = { w: PANEL.w, h: PANEL.h }; deps.setSize?.(kept); apply(sized()); });
    return grip;
  }

  /** The window stands beside the creature, wherever that keeps it on the screen. */
  function settle() {
    const { w: wide, h: tall } = sized();
    const gap = -ART.left + 6; // past the tips of the wings
    const rightSide = spot.x + SIZE + gap + wide <= width() - MARGIN;
    const x = clamp(rightSide ? spot.x + SIZE + gap : spot.x - wide - gap, MARGIN, width() - wide - MARGIN);
    const y = clamp(spot.y - 40, MARGIN, height() - tall - MARGIN);
    Object.assign(panel.style, { left: `${x}px`, top: `${y}px`, width: `${wide}px`, height: `${tall}px` });
  }

  function onResize() {
    if (!eye) return;
    if (mode === 'sit') Object.assign(spot, home());
    else {
      spot.x = clamp(spot.x, MARGIN, width() - SIZE - MARGIN);
      spot.y = clamp(spot.y, MARGIN, height() - HEIGHT - MARGIN);
      if (mode === 'toBed') goal.y = Math.max(MARGIN, height() - HEIGHT - 70);
      else if (mode === 'toRun' || mode === 'run') fly(); // the edges have moved
      else if (mode === 'roam') newGoal();
    }
    place();
    if (panel) settle(); // what is typed stays
  }
  window.addEventListener('resize', onResize);

  /** Follows the switch and the open chat: appears, disappears, forgets the talk of another chat. */
  function refresh() {
    const id = String(deps.chatId() ?? '');
    if (id !== chat) {
      chat = id;
      history = [];
      pending = '';
      if (panel) close();
    }
    if (deps.isOn()) spawn(); else remove();
  }
  refresh();

  return {
    refresh,
    unmount() { window.removeEventListener('resize', onResize); remove(); },
  };
}
