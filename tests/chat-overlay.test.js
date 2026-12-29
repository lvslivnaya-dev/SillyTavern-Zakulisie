import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM(`<!doctype html><html><body>
  <div id="chat">
    <div class="mes" mesid="3"><div class="mes_block"><div class="mes_text">Раньше</div></div></div>
    <div class="mes" mesid="4"><div class="mes_block"><div class="mes_text">Ты же была в подворотне?</div><div class="mes_bias"></div></div></div>
  </div>
  <div id="form_sheld"><div id="send_form"><textarea id="send_textarea"></textarea></div></div>
</body></html>`);
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Element = dom.window.Element;
const { mountChatOverlay, extraPanes, mediaSection, journeySection } = await import('../src/integration/chat-overlay.js');

const view = (overrides = {}) => ({
  chips: true,
  cast: [
    { id: 'm', name: 'Майки', present: true, persona: false },
    { id: 's', name: 'Судзу', present: true, persona: true },
    { id: 'r', name: 'Ран', present: false, persona: false },
  ],
  location: 'гараж',
  leaks: [{ messageIndex: 4, entityId: 'm', eventId: 'alley', name: 'Майки', eventText: 'Разговор в подворотне', quote: 'Ты же была в подворотне?', canSwipe: true }],
  ...overrides,
  // an open drawer in these tests means both of them
  ...(overrides.director ? { director: { techOpen: overrides.director.open, ...overrides.director } } : {}),
});

/** The drawers of the dock (#ku-dock) hold what were pages of the panel: the queries on the drawer look in both. */
const withDock = element => new Proxy(element, {
  get(target, name) {
    if (name === 'querySelector') return selector => target.querySelector(selector) ?? document.getElementById('ku-dock')?.querySelector(selector) ?? null;
    if (name === 'querySelectorAll') return selector => [...target.querySelectorAll(selector), ...(document.getElementById('ku-dock')?.querySelectorAll(selector) ?? [])];
    const value = Reflect.get(target, name, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});
const tileOf = (bar, name) => [...document.querySelectorAll('.ku-tile')].find(item => item.querySelector('.ku-tile-name').textContent === name);
/** Pages that live inside another button since the single drawer: the button, then the tab in it. */
const NESTED = { 'Дневник': ['Мелочи', 'Дневник'], 'Локации': ['Мелочи', 'Локации'], 'Что уходит': ['Настройка', 'Что уходит'], 'Рассказчику / повторы': ['Настройка', 'Указание'], 'Погода': ['Время', ''], 'Женский': ['Время', ''] };
const openPage = (bar, name) => {
  const [button, tab] = NESTED[name] ?? [name, ''];
  tileOf(bar, button).click();
  if (tab) [...bar.querySelectorAll('.ku-dir-tabs .ku-dir-seg')].find(item => item.textContent === tab)?.click();
};

test('the drawer: the pages are icons on the right, the panel is a window only when opened, the scene card stands in the dock', () => {
  const toggles = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: open => toggles.push(open) });
  try {
    overlay.render(view());
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(bar.parentElement, document.body, 'it hangs on the browser, not above the message box');
    assert.ok(bar.classList.contains('ku-side'));
    assert.equal(bar.classList.contains('open'), false);
    assert.equal(bar.querySelectorAll('.ku-chip').length, 0, 'closed: the panel is empty');
    assert.ok(document.querySelector('#ku-dock .ku-dk-scene'), 'the scene card of the dock');
    assert.equal(document.getElementById('ku-hub'), null, 'the round hub is gone');
    assert.match(tileOf(bar, 'Сцена').textContent, /2 на сцене/, 'the petals show their state even when the panel is folded');
    tileOf(bar, 'Сцена').click();
    assert.deepEqual(toggles, [true], 'a petal pressed on a folded panel unfolds it on that page');
    overlay.render(view({ director: { open: true } }));
    const chips = [...document.querySelectorAll('#ku-cast .ku-chip')];
    assert.deepEqual(chips.map(chip => chip.getAttribute('aria-label')), ['Майки', 'Судзу', 'Ран']);
    assert.equal(chips[0].classList.contains('on'), true, 'on stage: bright');
    assert.equal(chips[2].classList.contains('on'), false);
    assert.equal(chips[2].classList.contains('near'), true, 'near but not on stage: dimmed');
    assert.equal(bar.querySelector('.ku-chip'), null, 'the heroes are not in the drawer any more');
    assert.match(bar.querySelector('.ku-dir-head').textContent, /Сцена/, 'the head names the page');
    assert.match(document.querySelector('#ku-dock .ku-dk-place').textContent, /гараж/, 'the place of the scene stands on the card of the dock');
    assert.doesNotMatch(bar.querySelector('.ku-dir-head').textContent, /гараж/, 'the head of the window does not repeat it');
    bar.querySelector('.ku-dir-head').click();
    assert.deepEqual(toggles, [true], 'the head does not fold it');
    tileOf(bar, 'Сцена').click();
    assert.deepEqual(toggles, [true, false], 'the same page again folds the panel');
  } finally { overlay.unmount(); }
  assert.equal(document.getElementById('ku-scene-chips'), null, 'unmount cleans up');
  assert.equal(document.getElementById('ku-dock'), null, 'the dock goes with it');
  assert.equal(document.getElementById('ku-cast'), null);
});

test('the drawer goes away when no chat is open (the main page), and comes back with a chat', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  try {
    overlay.render(view({ chatId: 'chat-1' }));
    assert.ok(document.getElementById('ku-scene-chips'));
    overlay.render(view({ chatId: '' }));
    assert.equal(document.getElementById('ku-scene-chips'), null);
    overlay.render(view({ chatId: 'chat-1' }));
    assert.ok(document.getElementById('ku-scene-chips'));
  } finally { overlay.unmount(); }
});

test('a leak note goes right under the reply text, with its answers', () => {
  const actions = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: (action, payload) => actions.push([action, payload]) });
  try {
    overlay.render(view());
    const block = document.querySelector('.mes[mesid="4"] .mes_block');
    const note = block.querySelector('.ku-leak');
    assert.equal(note.previousElementSibling.className, 'mes_text');
    assert.match(note.textContent, /Майки ведёт себя так, будто знает: «Разговор в подворотне»/);
    assert.equal(document.querySelectorAll('.ku-leak').length, 1, 'only on that reply');
    for (const label of ['Свайп', 'Он знает', 'Не утечка']) [...note.querySelectorAll('button')].find(button => button.textContent === label).click();
    const payload = { messageIndex: 4, entityId: 'm', eventId: 'alley' };
    assert.deepEqual(actions, [['swipe', payload], ['knows', payload], ['dismiss', payload]]);
    overlay.render(view({ leaks: [] }));
    assert.equal(document.querySelectorAll('.ku-leak').length, 0, 'a resolved leak disappears');
  } finally { overlay.unmount(); }
});

test('no swipe button on an older reply; chips hidden when switched off', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {} });
  try {
    overlay.render(view({ chips: false, leaks: [{ ...view().leaks[0], canSwipe: false }] }));
    assert.equal(document.getElementById('ku-scene-chips'), null);
    const labels = [...document.querySelectorAll('.ku-leak button')].map(button => button.textContent);
    assert.deepEqual(labels, ['Он знает', 'Не утечка']);
  } finally { overlay.unmount(); }
});

test('names and quotes from the chat are text, never HTML', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {} });
  try {
    const evil = '<img src=x onerror="globalThis.pwned=1">';
    overlay.render(view({
      director: { open: true },
      cast: [{ id: 'x', name: evil, present: true, persona: false }],
      leaks: [{ messageIndex: 4, entityId: 'x', eventId: 'e', name: evil, eventText: evil, quote: evil, canSwipe: false }],
    }));
    assert.equal(document.querySelector('#ku-scene-chips img'), null);
    assert.equal(document.querySelector('.ku-leak img'), null);
    assert.match(document.querySelector('#ku-cast .ku-chip').getAttribute('aria-label'), /<img/);
    assert.equal(document.querySelector('#ku-cast img'), null);
  } finally { overlay.unmount(); }
});

test('director: a chip opens its menu; a kick is armed with the chosen wait; the menu folds after', async () => {
  const cues = [];
  const describe = id => ({
    name: { m: 'Майки', r: 'Ран' }[id], persona: false, present: id === 'm',
    reactTargets: [{ id: 's', name: 'Судзу' }],
    lines: [{ targetId: 's', targetName: 'Судзу', factors: [{ label: 'Заступается', text: 'Заступается: • при всех' }] }],
    secrets: [{ eventId: 'e1', label: 'Сломанная рука', text: 'Сломанная рука — давно' }],
  });
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, describe, onCue: cue => { cues.push(cue); return true; } });
  try {
    const open = view({ director: { open: true, cues: [], others: [{ id: 'k', name: 'Какучо' }] } });
    overlay.render(open);
    const pop = () => document.getElementById('ku-pop');
    const chip = id => document.querySelector(`#ku-cast .ku-chip[data-entity-id="${id}"]`);
    const click = label => [...pop().querySelectorAll('button')].find(button => button.textContent.startsWith(label)).click();
    chip('m').click();
    assert.ok(pop().querySelector('.ku-dir-card'), 'the menu of Майки opens beside the face');
    click('через 2');
    click('👟 Вступить');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(cues.at(-1), { kind: 'enter', entityId: 'm', wait: 2 });
    assert.equal(pop(), null, 'the menu of the hero folds after a kick');

    chip('m').click();
    click('❤ Двинуть');
    click('Заступается');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(cues.at(-1), { kind: 'factor', entityId: 'm', targetId: 's', text: 'Заступается: • при всех', label: 'Заступается', wait: 0 });

    chip('m').click();
    click('✍ Своё');
    const input = pop().querySelector('[data-ku-field="custom"]');
    input.value = 'пусть приревнует';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    overlay.render(open);
    assert.equal(pop().querySelector('[data-ku-field="custom"]').value, 'пусть приревнует', 'a re-render keeps what is typed');
    pop().querySelector('[data-ku-field="custom"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(cues.at(-1), { kind: 'custom', entityId: 'm', text: 'пусть приревнует', wait: 0 });

    // Someone off stage: only «call» and the quiet mark.
    chip('r').click();
    assert.equal([...pop().querySelectorAll('.ku-dir-card button')].some(button => button.textContent.includes('Вступить')), false);
    click('🚪 Позвать');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(cues.at(-1).kind, 'call');
  } finally { overlay.unmount(); }
});

test('director: queue tags can be taken back; Alt+digit kicks the n-th on stage', () => {
  const removed = [];
  const cues = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onRemoveCue: id => removed.push(id), onCue: cue => cues.push(cue) });
  try {
    overlay.render(view({ director: { open: true, hotkeys: true, cues: [{ id: 'c1', kind: 'hold', entityId: 'm', label: 'Майки молчит', badge: '🤐', used: true, wait: 0 }] } }));
    openPage(document.getElementById('ku-scene-chips'), 'Что уходит');
    const tag = document.querySelector('.ku-dir-tag');
    assert.match(tag.textContent, /Майки молчит ✓/);
    tag.querySelector('button').click();
    assert.deepEqual(removed, ['c1']);
    document.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Digit1', altKey: true, bubbles: true }));
    assert.deepEqual(cues, [{ kind: 'enter', entityId: 'm', wait: 0 }], 'Alt+1 → Майки (the persona is skipped)');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Digit2', altKey: true, bubbles: true }));
    assert.equal(cues.length, 1, 'Alt+2: the persona and the absent are not counted');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Digit1', altKey: true, ctrlKey: true, bubbles: true }));
    assert.equal(cues.length, 1, 'AltGr (Ctrl+Alt) is not a hotkey');
  } finally { overlay.unmount(); }
});

test('director: «🎬 Новый кадр» collects text, time, place and cast, and arms the frame with the next post', async () => {
  const cues = [];
  let kicked = 0;
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCue: cue => { cues.push(cue); return true; }, onKickNow: () => { kicked += 1; } });
  try {
    const open = view({ director: { open: true, cues: [], places: [{ id: 'deck', name: 'Палуба' }], people: [{ id: 'm', name: 'Майки' }, { id: 'r', name: 'Ран' }] } });
    overlay.render(open);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    const click = label => [...bar.querySelectorAll('button')].find(button => button.textContent.startsWith(label)).click();
    tileOf(bar, 'Новый кадр').click();
    const text = bar.querySelector('[data-ku-field="scene"]');
    text.value = 'утро после драки';
    text.dispatchEvent(new window.Event('input', { bubbles: true }));
    click('на следующий день');
    const select = bar.querySelector('[data-ku-field="place-id"]');
    select.value = 'deck';
    select.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(bar.querySelector('[data-ku-field="place"]').value, 'Палуба', 'the chosen place fills the words');
    bar.querySelector('[data-ku-action="dir-cast"][data-entity-id="r"]').click();
    assert.equal(bar.querySelector('[data-ku-field="scene"]').value, 'утро после драки', 'kept through re-renders');
    click('С моим постом');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(cues.at(-1), { kind: 'scene', text: 'утро после драки', skip: 'nextday', castIds: ['r'], placeId: 'deck', place: 'Палуба', wait: 0 });
    assert.equal(kicked, 0, 'it waits for the post: there is no «Сейчас» button any more');
    assert.equal(bar.querySelector('[data-ku-field="scene"]').value, '', 'the form is emptied after');

    const tech = withDock(document.getElementById('ku-scene-chips'));
    openPage(tech, 'Рассказчику / повторы');
    const note = tech.querySelector('[data-ku-field="note"]');
    note.value = 'короче';
    note.dispatchEvent(new window.Event('input', { bubbles: true }));
    note.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(cues.at(-1), { kind: 'note', text: 'короче', wait: 0 });
    assert.equal(kicked, 0, 'a note waits for the post');
  } finally { overlay.unmount(); }
});

test('the scene type is three icons in the strip under the dock, and the window head does not repeat it', async () => {
  const modes = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onSceneMode: mode => { modes.push(mode); } });
  try {
    overlay.render(view({ sceneMode: 'intim', director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(bar.querySelector('.ku-dir-mode'), null, 'no card of the kind of scene in the drawer: it is beside the input');
    assert.equal(tileOf(bar, 'Тип'), undefined, 'no tile of its own');
    const buttons = [...document.querySelectorAll('#ku-modes [data-ku-action="dir-mode"]')];
    assert.deepEqual(buttons.map(item => item.textContent), ['☕', '⚔', '🔥'], 'icons without words');
    assert.deepEqual(buttons.map(item => item.getAttribute('aria-pressed')), ['false', 'false', 'true']);
    assert.match(buttons[1].title, /Бой/);
    buttons[1].click();
    await Promise.resolve();
    assert.deepEqual(modes, ['fight']);
    overlay.render(view({ sceneMode: 'intim' }));
    assert.doesNotMatch(bar.querySelector('.ku-dir-head').textContent, /Близость/, 'the pressed icon says it');
  } finally { overlay.unmount(); }
});

test('the drawer has the weather: a badge on the scene card, kind buttons and a lock when open', async () => {
  const sent = [];
  const opened = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onWeather: payload => { sent.push(payload); }, onOpenStudio: tab => opened.push(tab) });
  try {
    overlay.render(view({ weather: { kind: 'rain', temp: 14, source: 'forecast', badge: '🌧 14°' } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.match(document.querySelector('#ku-dock .ku-dk-wx').textContent, /🌧 14°/, 'the weather stands on the scene card');
    assert.doesNotMatch(bar.querySelector('.ku-dir-head').textContent, /14°/, 'the head of the window does not repeat it');
    overlay.render(view({ weather: { kind: 'rain', temp: 14, source: 'forecast', badge: '🌧 14°' }, director: { open: true } }));
    const tech = withDock(document.getElementById('ku-scene-chips'));
    assert.match(tech.querySelector('.ku-dir-weather')?.textContent ?? '', /14°/, 'the weather board stands on the page «Сцена»');
    openPage(tech, 'Погода');
    const weatherButtons = () => [...tech.querySelectorAll('.ku-dir-weather .ku-dir-btn')];
    const buttons = weatherButtons();
    assert.equal(buttons.filter(item => item.getAttribute('aria-pressed') === 'true').length, 1, 'only the current kind is pressed (the lock is not)');
    buttons.find(item => /^Снег/.test(item.title)).click();
    await Promise.resolve();
    assert.deepEqual(sent.at(-1), { kind: 'snow', temp: '', text: '', lock: false, from: 0, days: 1 });
    weatherButtons().find(item => item.getAttribute('aria-label') === 'Держать погоду').click();
    await Promise.resolve();
    assert.deepEqual(sent.at(-1), { kind: 'rain', temp: 14, lock: true });
    weatherButtons().find(item => item.dataset.kuAction === 'studio' && item.dataset.tab === 'calendar').click();
    assert.deepEqual(opened, ['calendar']);
    overlay.render(view({ weather: { kind: 'rain', temp: 14, source: 'lock', badge: '🌧 14°' }, director: { open: true } }));
    assert.ok([...tech.querySelectorAll('.ku-dir-weather .ku-dir-btn')].find(item => item.getAttribute('aria-label') === 'Погода держится'));
  } finally { overlay.unmount(); }
});

test('«Время» holds the clock: type the time, change the day by a double click, and it is saved through the callback', async () => {
  const saved = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onSetTime: payload => { saved.push(payload); return true; } });
  try {
    overlay.render(view({ clock: { time: '23:30', day: 3, label: 'вторник' }, director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Время').click();
    const time = bar.querySelector('[data-ku-field="clock-time"]');
    assert.equal(bar.querySelector('[data-ku-field="clock-day"]'), null, 'the day has no field of its own');
    assert.deepEqual([time.value, bar.querySelector('[data-ku-field="clock-label"]').value], ['23:30', 'вторник']);
    time.value = '07:05';
    time.dispatchEvent(new window.Event('input', { bubbles: true }));
    [...bar.querySelectorAll('.ku-dir-time button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(saved.at(-1), { time: '07:05' }, 'only what was changed is written: the day and the label stay as they are');
    // a double click on «день 3» turns it into a field, Enter saves, Esc takes it back
    const day = bar.querySelector('[data-ku-dbl="day"]');
    assert.equal(day.textContent, 'день 3');
    day.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
    let field = bar.querySelector('[data-ku-field="clock-day"]');
    assert.ok(field, 'the day is a field now');
    field.value = '5';
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(saved.at(-1), { day: '5' });
    bar.querySelector('[data-ku-dbl="day"]').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
    field = bar.querySelector('[data-ku-field="clock-day"]');
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(bar.querySelector('[data-ku-field="clock-day"]'), null, 'Esc leaves the editing');
    assert.equal(saved.length, 2, 'and saves nothing');
  } finally { overlay.unmount(); }
});

test('the dice appear in «Сцена» only in an intimate scene; options are chips, the chosen ones burn, your own can be added', async () => {
  const calls = [];
  const groups = [
    { id: 'initiative', label: 'Кто ведёт', icon: '👑', multi: false, options: [{ id: 'npc:ran', text: 'ведёт Ран' }, { id: 'npc:mikey', text: 'ведёт Майки' }] },
    { id: 'act', label: 'Тип секса', icon: '🔥', multi: true, options: [{ id: 'vaginal', text: 'вагинальный' }, { id: 'oral-asks', text: 'оральный: просит персону' }, { id: 'oral-demands', text: 'оральный: требует от персоны, нажимает' }] },
  ];
  const dice = (picks, extra = {}) => ({ groups, picks, locked: [], sent: false, ...extra });
  const overlay = mountChatOverlay({
    onTogglePresent: () => {}, onLeak: () => {},
    onDiceRoll: payload => { calls.push(['roll', payload]); },
    onDiceToggle: payload => { calls.push(['pick', payload]); },
    onDiceLock: payload => { calls.push(['lock', payload]); },
    onDiceAdd: payload => { calls.push(['add', payload]); },
    onDiceSend: () => { calls.push(['send']); },
    onDiceClear: () => { calls.push(['clear']); },
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    overlay.render(view({ sceneMode: 'calm', dice: null, director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(document.querySelector('#ku-scene-chips .ku-dice-chip'), null, 'no dice in a calm scene');
    overlay.render(view({ sceneMode: 'intim', dice: dice([]), director: { open: true } }));
    tileOf(bar, 'Кубик').click();
    const chips = () => [...document.querySelectorAll('#ku-scene-chips .ku-dice-chip')];
    assert.deepEqual(chips().map(chip => chip.textContent), ['ведёт Ран', 'ведёт Майки', 'вагинальный', 'оральный: просит персону', 'оральный: требует от персоны, нажимает']);
    assert.equal(chips().filter(chip => chip.classList.contains('on')).length, 0);
    // The oral options that the persona is asked for and pressed into are there.
    chips()[3].click();
    await settle();
    assert.deepEqual(calls.at(-1), ['pick', { group: 'act', option: 'oral-asks' }]);
    // What came back as chosen burns (two in a multi group).
    overlay.render(view({ sceneMode: 'intim', dice: dice([{ group: 'initiative', id: 'npc:ran', text: 'ведёт Ран' }, { group: 'act', id: 'vaginal', text: 'вагинальный' }, { group: 'act', id: 'oral-asks', text: 'оральный: просит персону' }]), director: { open: true } }));
    assert.deepEqual(chips().filter(chip => chip.classList.contains('on')).map(chip => chip.textContent), ['ведёт Ран', 'вагинальный', 'оральный: просит персону']);
    assert.deepEqual(chips().filter(chip => chip.getAttribute('aria-pressed') === 'true').length, 3);
    // Roll, lock, re-roll a group, send, clear.
    const press = label => [...document.querySelectorAll('#ku-scene-chips .ku-dir-dice button')].find(item => item.textContent.startsWith(label));
    press('🎲 Перебросить').click(); await settle();
    assert.deepEqual(calls.at(-1), ['roll', { only: '' }]);
    [...document.querySelectorAll('#ku-scene-chips .ku-dir-dice-row')][1].querySelector('[data-ku-action="dir-dice-lock"]').click(); await settle();
    assert.deepEqual(calls.at(-1), ['lock', { group: 'act' }]);
    [...document.querySelectorAll('#ku-scene-chips .ku-dir-dice-row')][0].querySelector('[data-ku-action="dir-dice-roll"]').click(); await settle();
    assert.deepEqual(calls.at(-1), ['roll', { only: 'initiative' }]);
    press('▶ Отправить').click(); await settle();
    assert.deepEqual(calls.at(-1), ['send']);
    press('Сбросить').click(); await settle();
    assert.deepEqual(calls.at(-1), ['clear']);
    // Her own option: «+» opens a field, Enter adds it to the group.
    [...document.querySelectorAll('#ku-scene-chips .ku-dir-dice-row')][1].querySelector('[data-ku-action="dir-dice-add-open"]').click();
    const field = document.querySelector('#ku-scene-chips [data-ku-field="dice-add"]');
    field.value = 'с повязкой на глазах';
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    assert.deepEqual(calls.at(-1), ['add', { group: 'act', text: 'с повязкой на глазах' }]);
    assert.equal(document.querySelector('#ku-scene-chips [data-ku-field="dice-add"]'), null, 'the field folds after');
    // A sent roll is shown as sent.
    overlay.render(view({ sceneMode: 'intim', dice: dice([{ group: 'act', id: 'vaginal', text: 'вагинальный' }], { sent: true }), director: { open: true } }));
  } finally { overlay.unmount(); }
});

test('the quests tile lists what is in play: tick the current step, bring it in, open the page', async () => {
  const calls = [];
  const overlay = mountChatOverlay({
    onTogglePresent: () => {}, onLeak: () => {},
    onQuestStep: payload => { calls.push(['step', payload]); },
    onQuestPush: payload => { calls.push(['push', payload]); },
    onOpenStudio: tab => { calls.push(['open', tab]); },
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    overlay.render(view({ quests: [], director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.match(tileOf(bar, 'Квесты').textContent, /нет/);
    overlay.render(view({ quests: [{ id: 'q1', name: 'Найти сестру', secret: true, stepId: 's2', step: 'осмотреть склад', steps: [{ id: 's1', text: 'найти след', done: true }, { id: 's2', text: 'осмотреть склад', done: false }, { id: 's3', text: 'допросить сторожа', done: false }], progress: '1/3', due: 'осталось 2 дня', pushed: false }], director: { open: true } }));
    assert.match(tileOf(bar, 'Квесты').textContent, /1 идут/);
    tileOf(bar, 'Квесты').click();
    const card = bar.querySelector('.ku-dir-quests');
    assert.match(card.textContent, /🔒 Найти сестру/);
    assert.match(card.textContent, /1\/3 · осталось 2 дня/);
    assert.match(card.textContent, /осмотреть склад/);
    const lines = () => [...bar.querySelector('.ku-dir-quests').querySelectorAll('.ku-dir-quest-line')];
    assert.deepEqual(lines().map(line => [line.getAttribute('aria-checked'), line.classList.contains('now')]), [['true', false], ['false', true], ['false', false]]);
    lines()[1].querySelector('.ku-dir-quest-step').click(); await settle();
    assert.deepEqual(calls.at(-1), ['step', { questId: 'q1', stepId: 's2', done: true }]);
    lines()[0].click(); await settle();
    assert.deepEqual(calls.at(-1), ['step', { questId: 'q1', stepId: 's1', done: false }], 'a ticked step is unticked');
    [...bar.querySelector('.ku-dir-quests').querySelectorAll('button')].find(item => /Ввести сейчас/.test(item.textContent)).click(); await settle();
    assert.deepEqual(calls.at(-1), ['push', { questId: 'q1' }]);
  } finally { overlay.unmount(); }
});

test('a quest guess goes under the reply with Add / No, and answers carry the hint', () => {
  const actions = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onQuestHint: (action, payload) => actions.push([action, payload]) });
  try {
    overlay.render(view({ leaks: [], questHints: [{ messageIndex: 4, id: 'new:тайный долг', title: 'Похоже, началось задание «Тайный долг».', detail: 'надо вернуть Шагов: 1', confirm: 'Добавить квест', confirmTitle: 'Добавить' }] }));
    const note = document.querySelector('.mes[mesid="4"] .ku-quest-note-chat');
    assert.ok(note, 'the plaque is under the reply');
    assert.equal(note.previousElementSibling.className, 'mes_text');
    assert.match(note.textContent, /Тайный долг/);
    for (const label of ['Добавить квест', 'Нет']) [...note.querySelectorAll('button')].find(button => button.textContent === label).click();
    assert.deepEqual(actions, [['confirm', { messageIndex: 4, hintId: 'new:тайный долг' }], ['dismiss', { messageIndex: 4, hintId: 'new:тайный долг' }]]);
    overlay.render(view({ leaks: [], questHints: [] }));
    assert.equal(document.querySelectorAll('.ku-quest-note-chat').length, 0);
  } finally { overlay.unmount(); }
});

test('the heat is a thin scale in the strip under the dock; the right button opens the menu that nudges, sets, locks and resets it', async () => {
  const calls = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onHeat: payload => { calls.push(payload); } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    overlay.render(view({ heat: { value: 72, label: 'накалено', lock: false, why: 'ссора' }, director: { open: true } }));
    assert.equal(document.getElementById('ku-scene-chips').querySelector('.ku-dir-heat'), null, 'no heat card in the drawer');
    const meter = document.querySelector('#ku-modes .ku-heat-meter');
    assert.equal(meter.querySelector('.ku-heat-fill-h').style.width, '72%');
    assert.match(meter.title, /72 · накалено/);
    assert.equal(document.getElementById('ku-pop'), null, 'closed until the right button');
    meter.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 60 }));
    const card = () => document.querySelector('#ku-pop .ku-dir-heat');
    assert.match(card().textContent, /72 · накалено/);
    assert.match(card().textContent, /ссора/);
    assert.equal(card().querySelector('.ku-heat-fill').style.width, '72%');
    const press = label => [...card().querySelectorAll('button')].find(item => item.textContent === label);
    press('−10').click(); await settle();
    assert.deepEqual(calls.at(-1), { delta: -10 });
    assert.ok(card(), 'the menu stays open for the next press');
    press('90').click(); await settle();
    assert.deepEqual(calls.at(-1), { value: 90 });
    press('🔓 Держать').click(); await settle();
    assert.deepEqual(calls.at(-1), { lock: true });
    press('Сбросить').click(); await settle();
    assert.deepEqual(calls.at(-1), { clear: true });
  } finally { overlay.unmount(); }
});

test('there is no strip above the message box; «Что уходит модели» in the drawer says what goes to the model with the next post', async () => {
  const toggles = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: open => toggles.push(open) });
  try {
    overlay.render(view({ time: 'вт 22:20', location: 'палуба', director: { open: false, cues: [{ id: 'c1', badge: '⚡', label: 'Событие: шторм', used: false, wait: 0 }] },
      sceneMode: 'intim', dice: { groups: [], picks: [{ group: 'mood', id: 'j', text: 'с ревностью', ahead: false }], locked: [], sent: false, stage: { id: 'touch', label: 'Касания', ru: 'только касания', note: 'тихо', stages: [] } } }));
    assert.equal(document.getElementById('ku-scene-strip'), null, 'no strip above the message box: the drawer has all of it');
    const sent = view2 => {
      overlay.render(view2);
      const bar = withDock(document.getElementById('ku-scene-chips'));
      if (!bar.querySelector('.ku-dir-sent')) openPage(bar, 'Что уходит');
      return bar.querySelector('.ku-dir-sent');
    };
    const card = sent(view({ director: { open: true, cues: [{ id: 'c1', badge: '⚡', label: 'Событие: шторм', used: false, wait: 0 }] },
      dice: { groups: [], picks: [{ group: 'mood', id: 'j', text: 'с ревностью', ahead: false }], locked: [], sent: false, stage: { id: 'touch', label: 'Касания', ru: 'только касания', note: 'тихо', stages: [] } } }));
    assert.match(card.querySelector('.ku-ss-out').textContent, /Уйдёт модели: .*Касания: только касания · заметка: тихо.*с ревностью \(не отправлен\)/, 'the stage and the roll');
    assert.match(card.parentElement.querySelector('.ku-dir-queue').textContent, /Событие: шторм/, 'the queued directions are listed here, with a cross each');
    assert.match(sent(view({ director: { open: true } })).querySelector('.ku-ss-out').textContent, /ничего заготовленного/);
    assert.equal(sent(view({ director: { open: true } })).querySelector('.ku-ss-last'), null, 'nothing was sent yet');
    assert.match(sent(view({ director: { open: true }, lastSent: { stage: { label: 'Касания', note: 'тихо' }, cues: ['⚡ Событие: шторм'] } })).querySelector('.ku-ss-last').textContent, /В последний запрос ушло: стадия «Касания», заметка «тихо» · ⚡ Событие: шторм/);
    assert.match(sent(view({ director: { open: true }, lastSent: { stage: null, cues: [] } })).querySelector('.ku-ss-last').textContent, /ничего от Закулисья, кроме обычной сцены/);
    const lib = sent(view({ director: { open: true }, lastSent: { stage: null, cues: [], cards: [{ name: 'Инуи', sent: ['Голос'], held: [{ title: 'Внешность', why: 'уже была' }] }, { name: 'Кокону', sent: [], held: [] }], place: { name: 'Кафе', parts: ['описание'] }, things: ['Шарф'], noCard: [{ name: 'Изана', inLibrary: true }, { name: 'Кай', inLibrary: false }] } })).querySelector('.ku-ss-lib');
    assert.match(lib.textContent, /Из библиотеки ушло: .*Инуи: Голос.*Кокону: ничего.*Кафе: описание.*Шарф/, 'which entries of the library went with the request');
    assert.match(lib.textContent, /Изана: карточка есть, но не подключена к нему.*Кай: карточки нет/, 'who is on stage but has no card in the request, and why');
    assert.match(lib.querySelector('.ku-ss-tag').title, /Не ушло: Внешность \(уже была\)/, 'and why the rest did not');
  } finally { overlay.unmount(); }
  assert.equal(document.getElementById('ku-scene-strip'), null, 'unmount takes it away');
});

test('the songs tab looks like the player: one list, a click pins a song, who sings it, a star, a false alarm', async () => {
  const calls = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onSong: payload => { calls.push(payload); } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const songs = (over = {}) => ({ enabled: true, playing: [], found: [], muted: [], library: [{ songId: 's1', title: 'Ласточка', artist: 'Кино' }, { songId: 's2', title: 'Дождь', artist: '' }], ...over });
  const director = { open: true, people: [{ id: 'm', name: 'Майки' }, { id: 'r', name: 'Ран' }] };
  const rows = bar => [...bar.querySelectorAll('.ku-dir-songs .pud-media-row')];
  const rowOf = (bar, title) => rows(bar).find(row => row.querySelector('.pud-media-title').textContent === title);
  const press = (bar, label) => [...bar.querySelector('.ku-dir-songs').querySelectorAll('button')].find(item => item.textContent.includes(label));
  try {
    overlay.render(view({ songs: songs(), director }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.match(tileOf(bar, 'Медиа').textContent, /тихо/);
    tileOf(bar, 'Медиа').click();
    assert.ok(bar.querySelector('.ku-dir-songs.pud-media-pane'), 'the same pane and list as the player');
    // Find a song of the library and put it on.
    const find = bar.querySelector('[data-ku-field="song-find"]');
    find.value = 'ласт';
    find.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(rows(bar).length, 1, 'the search narrows the list');
    rowOf(bar, 'Ласточка').querySelector('.pud-media-play').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'pin', songId: 's1', mode: 'sound', singerId: '' });
    // On: it plays; pick who sings it, or take it away with the same click.
    overlay.render(view({ songs: songs({ playing: [{ songId: 's1', title: 'Ласточка', artist: 'Кино', mode: 'sound', singerId: '' }] }), director }));
    assert.match(tileOf(bar, 'Медиа').textContent, /▶ 1/);
    assert.equal(press(bar, '🔊 Звучит').getAttribute('aria-pressed'), 'true');
    press(bar, '🎤 Майки').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'pin', songId: 's1', mode: 'sung', singerId: 'm' });
    rowOf(bar, 'Ласточка').querySelector('.pud-media-play').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'unpin', songId: 's1' });
    // A song the posts brought up by mistake: ✕ mutes it, ↺ brings it back.
    const again = bar.querySelector('[data-ku-field="song-find"]');
    again.value = '';
    again.dispatchEvent(new window.Event('input', { bubbles: true }));
    overlay.render(view({ songs: songs({ found: [{ songId: 's2', title: 'Дождь', why: 'lyrics', muted: false }] }), director }));
    assert.match(tileOf(bar, 'Медиа').textContent, /слышно/);
    assert.match(rowOf(bar, 'Дождь').textContent, /узнана по словам/);
    assert.equal(rows(bar)[0].querySelector('.pud-media-title').textContent, 'Дождь', 'the noticed one goes first');
    rowOf(bar, 'Дождь').querySelector('[data-ku-action="dir-song-mute"]').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'mute', songId: 's2' });
    overlay.render(view({ songs: songs({ found: [{ songId: 's2', title: 'Дождь', why: 'lyrics', muted: true }], muted: [{ songId: 's2', title: 'Дождь' }] }), director }));
    assert.match(rowOf(bar, 'Дождь').textContent, /заглушена/);
    rowOf(bar, 'Дождь').querySelector('[data-ku-action="dir-song-unmute"]').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'unmute', songId: 's2' });
    // The star: a favorite goes up the list.
    overlay.render(view({ songs: songs({ library: [{ songId: 's1', title: 'Ласточка', artist: 'Кино', favorite: false }, { songId: 's2', title: 'Дождь', artist: '', favorite: true }] }), director }));
    assert.equal(rows(bar)[0].querySelector('.pud-media-title').textContent, 'Дождь', 'a favorite is above the rest');
    rows(bar)[0].querySelector('[data-ku-action="dir-song-fav"]').click(); await settle();
    assert.deepEqual(calls.at(-1), { op: 'favorite', songId: 's2' });
  } finally { overlay.unmount(); }
});

test('one rail stands at the wall and tells the docked panels how much room it takes', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  const root = document.documentElement.style;
  try {
    overlay.render(view());
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(bar.classList.contains('ku-side-right'), false);
    assert.equal(document.getElementById('ku-scene-tech'), null, 'there is no second drawer');
    assert.deepEqual([root.getPropertyValue('--ku-rail-left'), root.getPropertyValue('--ku-rail-right')], ['0px', '0px']);
    overlay.render(view({ chips: false }));
    assert.equal(document.getElementById('ku-scene-chips'), null);
    assert.equal(root.getPropertyValue('--ku-rail-right'), '', 'no rail, no room taken');
  } finally { overlay.unmount(); }
});
test('her own pictures: a button of the drawer and the mark of a note under a reply take them at once, and give them back', async () => {
  const { setCustomIcons } = await import('../src/shared/custom-icons.js');
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  try {
    overlay.render(view());
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(tileOf(bar, 'Квесты').querySelector('img'), null, 'the usual glyph');
    setCustomIcons({ chat: { 'tile-quests': PNG } });
    const own = tileOf(bar, 'Квесты').querySelector('.ku-tile-ico img');
    assert.ok(own, 'the picture stands on the button without a reload');
    assert.equal(own.getAttribute('src'), PNG);
    setCustomIcons(null);
    assert.equal(tileOf(bar, 'Квесты').querySelector('img'), null, 'reset gives the glyph back');
  } finally { setCustomIcons(null); overlay.unmount(); }
});

test('pages from other modules are ordinary tabs: a tile on the rail, the page inside the panel, the head names it', () => {
  const toggles = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: open => toggles.push(open) });
  extraPanes.set('demo', { id: 'demo', icon: '🧵', name: 'Нити', title: 'Нити сюжета', render: box => { box.textContent = 'страница нитей'; } });
  try {
    overlay.render(view({ director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    const tile = tileOf(bar, 'Нити');
    assert.ok(tile, 'a tile on the rail');
    tile.click();
    overlay.render(view({ director: { open: true } }));
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /страница нитей/, 'the page is inside the panel');
    assert.match(bar.querySelector('.ku-dir-head').textContent, /Нити сюжета/);
    assert.equal(tileOf(bar, 'Нити').classList.contains('on'), true);
  } finally { extraPanes.delete('demo'); overlay.unmount(); }
});

test('a link that suits the scene is offered under the last reply with Включить / Нет, and only there', () => {
  const actions = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onMediaOffer: (action, payload) => actions.push([action, payload]) });
  mediaSection.suggest = () => ({ id: 'm1', title: 'Погоня', reason: 'боится' });
  try {
    overlay.render(view({ leaks: [] }));
    const note = document.querySelector('.mes[mesid="4"] .ku-media-note-chat');
    assert.ok(note, 'under the last reply');
    assert.equal(document.querySelectorAll('.ku-media-note-chat').length, 1);
    assert.match(note.textContent, /Подходит под вайб, включить\?.*Погоня · боится/);
    for (const label of ['▶ Включить', 'Нет']) [...note.querySelectorAll('button')].find(button => button.textContent === label).click();
    assert.deepEqual(actions, [['play', { id: 'm1' }], ['dismiss', { id: 'm1' }]]);
    mediaSection.suggest = () => null;
    overlay.render(view({ leaks: [] }));
    assert.equal(document.querySelectorAll('.ku-media-note-chat').length, 0, 'nothing suits: no plaque');
    mediaSection.suggest = () => ({ id: 'm1', title: 'Погоня', reason: '' });
    document.querySelector('.mes[mesid="4"]').setAttribute('is_user', 'true');
    overlay.render(view({ leaks: [] }));
    assert.equal(document.querySelectorAll('.ku-media-note-chat').length, 0, 'the last message is yours: the reply is not here yet');
  } finally { document.querySelector('.mes[mesid="4"]').removeAttribute('is_user'); mediaSection.suggest = null; overlay.unmount(); }
});

test('«Рассказчику»: write, send once, pin to this chat or to all chats, save with a cooldown; the lists fold; saved ones are sent, pinned, taken to the field or deleted', async () => {
  const calls = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onCue: () => true, onNotes: async payload => { calls.push(payload); return true; } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const notes = {
      library: [{ id: 'n1', text: 'Короче', every: 0, left: 0 }, { id: 'n2', text: 'Про погоду', every: 4, left: 2 }],
      pins: [{ id: 'p1', text: 'Пиши от третьего лица', every: 3, left: 1, scope: 'chat' }, { id: 'g1', text: 'Реплики в кавычках', every: 0, left: 0, scope: 'all' }],
    };
    overlay.render(view({ director: { open: true, cues: [], notes } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    openPage(bar, 'Рассказчику / повторы');
    const panel = () => bar.querySelector('.ku-dir-card');
    const click = async selector => { panel().querySelector(selector).click(); await settle(); };
    const typeIn = (field, value) => { const input = panel().querySelector(`[data-ku-field="${field}"]`); input.value = value; input.dispatchEvent(new window.Event('input', { bubbles: true })); };
    // the pinned ones are open, the saved ones are folded
    assert.match(panel().textContent, /Закреплено · 2/);
    assert.match(panel().textContent, /Пиши от третьего лица/);
    assert.match(panel().textContent, /этот чат · раз в 3 · через 1/);
    assert.match(panel().textContent, /все чаты · каждый · со следующим ответом/);
    assert.equal(panel().querySelectorAll('button[data-ku-action="dir-note-send"]').length, 0, 'the saved ones are folded');
    await click('[data-ku-action="dir-note-fold"][data-which="lib"]');
    const sends = [...panel().querySelectorAll('button[data-ku-action="dir-note-send"]')];
    assert.equal(sends.length, 2);
    assert.equal(sends[0].disabled, false);
    assert.equal(sends[1].disabled, true, 'a cooling note cannot be sent');
    assert.match(sends[1].textContent, /⏳2/);
    sends[0].click();
    await settle();
    assert.deepEqual(calls.at(-1), { action: 'send', id: 'n1', wait: 0 });
    // the field and the cooldown: pin (this chat), pin (all chats) and save carry both
    typeIn('note', 'Больше тишины');
    typeIn('note-every', '5');
    await click('[data-ku-action="dir-note-pin"]');
    assert.deepEqual(calls.at(-1), { action: 'pin', text: 'Больше тишины', every: 5 });
    typeIn('note', 'Больше тишины');
    await click('[data-ku-action="dir-note-pin-all"]');
    assert.deepEqual(calls.at(-1), { action: 'pin-all', text: 'Больше тишины', every: 5 });
    typeIn('note', 'Больше тишины');
    await click('[data-ku-action="dir-note-save"]');
    assert.deepEqual(calls.at(-1), { action: 'save', text: 'Больше тишины', every: 5 });
    await click('[data-ku-action="dir-note-pin-saved"]');
    assert.deepEqual(calls.at(-1), { action: 'pin-saved', id: 'n1' });
    await click('[data-ku-action="dir-note-pin-all-saved"]');
    assert.deepEqual(calls.at(-1), { action: 'pin-all-saved', id: 'n1' });
    await click('[data-ku-action="dir-note-unpin"]');
    assert.deepEqual(calls.at(-1), { action: 'unpin', id: 'p1' });
    await click('[data-ku-action="dir-note-unpin-all"]');
    assert.deepEqual(calls.at(-1), { action: 'unpin-all', id: 'g1' });
    await click('[data-ku-action="dir-note-del"]');
    assert.deepEqual(calls.at(-1), { action: 'delete', id: 'n1' });
    // ✎ opens the row as a small form; «Сохранить» changes the note IN PLACE (scope + id), «Отмена» changes nothing
    panel().querySelector('[data-ku-action="dir-note-edit"][data-scope="lib"][data-id="n2"]').click();
    assert.equal(panel().querySelector('[data-ku-field="note-edit"]').value, 'Про погоду');
    assert.equal(panel().querySelector('[data-ku-field="note-edit-every"]').value, '4');
    typeIn('note-edit', 'Про погоду и ветер');
    typeIn('note-edit-every', '2');
    await click('[data-ku-action="dir-note-edit-save"]');
    assert.deepEqual(calls.at(-1), { action: 'edit', scope: 'lib', id: 'n2', text: 'Про погоду и ветер', every: 2 });
    assert.equal(panel().querySelector('[data-ku-field="note-edit"]'), null, 'the form closes after a save');
    panel().querySelector('[data-ku-action="dir-note-edit"][data-scope="chat"][data-id="p1"]').click();
    await click('[data-ku-action="dir-note-edit-cancel"]');
    assert.equal(panel().querySelector('[data-ku-field="note-edit"]'), null);
    panel().querySelector('[data-ku-action="dir-note-edit"][data-scope="all"][data-id="g1"]').click();
    typeIn('note-edit', 'Реплики в «ёлочках»');
    panel().querySelector('[data-ku-field="note-edit"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    assert.deepEqual(calls.at(-1), { action: 'edit', scope: 'all', id: 'g1', text: 'Реплики в «ёлочках»', every: 0 }, 'Enter saves too');
    // folding the pinned ones hides them
    await click('[data-ku-action="dir-note-fold"][data-which="pins"]');
    assert.equal(panel().querySelector('[data-ku-action="dir-note-unpin"]'), null);
  } finally { overlay.unmount(); }
});

test('the weather tab: pick the days and the span, then a kind goes onto all of them; «Вернуть прогнозу» clears the same days', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onWeather: payload => { sent.push(payload); } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const week = Array.from({ length: 7 }, (_, index) => ({ day: 10 + index, label: `день ${10 + index}`, kind: index % 2 ? 'rain' : 'clear', temp: 10 + index, source: 'forecast' }));
    overlay.render(view({ weather: { kind: 'clear', temp: 10, source: 'forecast', badge: '☀ 10°' }, weatherDay: 10, weatherWeek: week, director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    openPage(bar, 'Погода');
    const card = () => bar.querySelector('.ku-dir-weather');
    assert.equal(card().querySelectorAll('.ku-wx-day').length, 7, 'the week ahead is on the card');
    card().querySelectorAll('.ku-wx-day')[2].click();
    card().querySelector('[data-ku-action="dir-wx-days"][data-days="3"]').click();
    const temp = card().querySelector('[data-ku-field="wx-temp"]');
    temp.value = '-4';
    temp.dispatchEvent(new window.Event('input', { bubbles: true }));
    [...card().querySelectorAll('.ku-dir-btn')].find(item => /^Снег/.test(item.title)).click();
    await settle();
    assert.deepEqual(sent.at(-1), { kind: 'snow', temp: -4, text: '', lock: false, from: 2, days: 3 });
    assert.equal(card().querySelector('[data-ku-field="wx-temp"]').value, '', 'the drafts are emptied after the weather is set');
    card().querySelectorAll('.ku-wx-day')[1].click();
    card().querySelector('[data-ku-action="dir-wx-days"][data-days="7"]').click();
    card().querySelector('[data-ku-action="dir-weather-clear"]').click();
    await settle();
    assert.deepEqual(sent.at(-1), { clear: true, from: 1, days: 7 });
  } finally { overlay.unmount(); }
});

test('«Новый кадр» plans by the story clock: a span, own text or the narrator, a genre; the plans are listed and removable', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onCue: () => true, onPlan: async payload => { sent.push(payload); return true; } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const plans = [{ id: 'p1', title: 'в дверь звонят', when: 'через 2 дня', left: 'осталось 1 дн. 3 ч', within: false }, { id: 'p2', title: '🎲 рассказчик придумает сам', when: 'в течение недели', left: '', within: true }];
    overlay.render(view({ director: { open: true, cues: [], plans, planClock: true, planHours: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Новый кадр').click();
    assert.equal(bar.querySelector('[data-ku-action="dir-plan-when"]'), null, 'the plan fields appear only after «запланировать…»');
    bar.querySelector('[data-ku-action="dir-skip"][data-skip="plan"]').click();
    const card = () => bar.querySelector('.ku-dir-frame');
    assert.match(card().textContent, /В плане · 2/);
    assert.match(card().textContent, /осталось 1 дн\. 3 ч/);
    const type = (field, value) => { const input = card().querySelector(`[data-ku-field="${field}"]`); input.value = value; input.dispatchEvent(new window.Event('input', { bubbles: true })); };
    type('plan-amount', '3');
    type('plan-unit', 'week');
    card().querySelector('[data-ku-action="dir-plan-when"][data-within="true"]').click();
    type('scene', 'приедет проверка');
    card().querySelector('[data-ku-action="dir-frame"]').click();
    await settle();
    assert.deepEqual(sent.at(-1), { action: 'add', text: 'приедет проверка', genre: '', amount: 3, unit: 'week', within: true });
    assert.equal(card().querySelector('[data-ku-field="scene"]').value, '', 'the form is emptied after a plan is made');
    card().querySelector('[data-ku-action="dir-plan-del"][data-id="p2"]').click();
    await settle();
    assert.deepEqual(sent.at(-1), { action: 'remove', id: 'p2' });
    overlay.render(view({ director: { open: true, cues: [], plans: [], planClock: false } }));
    assert.match(card().textContent, /нужен день истории/i);
  } finally { overlay.unmount(); }
});

test('«Новый кадр» is one function: a time jump, a place or a cast make a scene; the bare text is an event in this one; nothing at all is a free event', async () => {
  const cues = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCue: cue => { cues.push(cue); return true; } });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const open = view({ director: { open: true, cues: [], places: [], people: [{ id: 'm', name: 'Майки' }] } });
    overlay.render(open);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Новый кадр').click();
    const type = value => { const input = bar.querySelector('[data-ku-field="scene"]'); input.value = value; input.dispatchEvent(new window.Event('input', { bubbles: true })); };
    const go = label => [...bar.querySelectorAll('[data-ku-action="dir-frame"]')].find(item => item.textContent === label).click();
    type('в дверь звонят');
    go('С моим постом'); await settle();
    assert.deepEqual(cues.at(-1), { kind: 'event', text: 'в дверь звонят', wait: 0 }, 'no time, place or cast: an event');
    go('С моим постом'); await settle();
    assert.deepEqual(cues.at(-1), { kind: 'event', wait: 0 }, 'nothing written: the narrator invents it');
    bar.querySelector('[data-ku-action="dir-skip"][data-skip="evening"]').click();
    type('вечер на кухне');
    go('С моим постом'); await settle();
    assert.equal(cues.at(-1).kind, 'scene', 'a time jump makes it a new scene');
    assert.equal(cues.at(-1).text, 'вечер на кухне');
    bar.querySelector('[data-ku-action="dir-cast"][data-entity-id="m"]').click();
    go('С моим постом'); await settle();
    assert.deepEqual([cues.at(-1).kind, cues.at(-1).castIds], ['scene', ['m']], 'a cast makes it a new scene');
    assert.equal(bar.querySelector('[data-pane="event"]'), null, 'no «Событие» button any more');
  } finally { overlay.unmount(); }
});

test('the long fields of the drawer wrap onto new lines instead of running sideways (a textarea, Enter still sends)', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onCue: cue => { sent.push(cue); return true; } });
  try {
    overlay.render(view({ director: { open: true, cues: [], notes: { library: [], pins: [] } } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    openPage(bar, 'Рассказчику / повторы');
    const field = bar.querySelector('[data-ku-field="note"]');
    assert.equal(field.tagName, 'TEXTAREA', 'the note field wraps its text');
    field.value = 'очень длинное указание, которое раньше уезжало вбок и заставляло листать стрелкой';
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(sent.at(-1).text, 'очень длинное указание, которое раньше уезжало вбок и заставляло листать стрелкой');
    const left = withDock(document.getElementById('ku-scene-chips'));
    tileOf(left, 'Новый кадр').click();
    assert.equal(left.querySelector('[data-ku-field="scene"]').tagName, 'TEXTAREA');
  } finally { overlay.unmount(); }
});

test('one button holds tabs: «Одежда» (persona / heroes) and «Рассказчику / повторы» (note / repeats)', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  for (const [id, name] of [['repeats', 'Повторы'], ['wardrobe-persona', 'Одежда персоны'], ['wardrobe-heroes', 'Одежда героев']]) extraPanes.set(id, { id, icon: '👗', name, title: name, render: box => { box.textContent = `страница ${id}`; } });
  try {
    overlay.render(view({ director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    const names = [...document.querySelectorAll('.ku-tile .ku-tile-name')].map(item => item.textContent);
    assert.equal(names.filter(name => name === 'Одежда').length, 1, 'one button for both wardrobes');
    tileOf(bar, 'Одежда').click();
    const tabs = [...bar.querySelectorAll('.ku-dir-tabs button')].map(item => item.textContent);
    assert.deepEqual(tabs, ['Персона', 'Герои']);
    assert.match(bar.textContent, /страница wardrobe-persona/);
    [...bar.querySelectorAll('.ku-dir-tabs button')][1].click();
    assert.match(bar.textContent, /страница wardrobe-heroes/, 'the second tab opens the heroes');
    assert.ok(bar.querySelector('.ku-dir-head'), 'the drawer stays open on a tab press');
    const tech = withDock(document.getElementById('ku-scene-chips'));
    openPage(tech, 'Рассказчику / повторы');
    assert.ok(tech.querySelector('[data-ku-field="note"]'), 'the note tab opens');
    [...tech.querySelectorAll('.ku-dir-tabs button')].find(item => item.textContent === 'Повторы').click();
    assert.match(tech.textContent, /страница repeats/);
    tileOf(bar, 'Одежда').click();
    assert.match(bar.textContent, /страница wardrobe-heroes/, 'the button remembers the tab used last');
  } finally { for (const id of ['repeats', 'wardrobe-persona', 'wardrobe-heroes']) extraPanes.delete(id); overlay.unmount(); }
});

test('the one drawer has its column in the set order; «Пнуть» is at the foot of the scene one', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  const ids = [['repeats', 'Повторы'], ['relgraph', 'Связи'], ['threads', 'Нити'], ['journey', 'Путь'], ['wardrobe-persona', 'Одежда персоны']];
  for (const [id, name] of ids) extraPanes.set(id, { id, icon: '🔁', name, title: name, render: box => { box.textContent = name; } });
  try {
    overlay.render(view({ director: { open: true }, sceneMode: 'intim', cycle: { name: 'Уно' } }));
    const names = selector => [...document.querySelectorAll(selector)].map(item => item.textContent);
    assert.deepEqual(names('#ku-hud-right .ku-tile-name'), ['Секреты', 'Квесты', 'Настройка', 'Сцена', 'Кубик', 'Медиа', 'Состояние', 'Одежда', 'Нити', 'Интим', 'Мелочи', 'Время', 'Пнуть'], 'secrets, under them the quests, then the settings, then the other pages: all are icons on the right');
    assert.deepEqual(names('#ku-dock .ku-dk-head .ku-tile-name'), ['Новый кадр'], 'a new frame is a drawer of the dock, not an icon');
    const left = withDock(document.getElementById('ku-scene-chips'));
    assert.ok(left.querySelector('.ku-rail2 > .pud-sidebar'), 'the small buttons of Закулисье live under the tiles');
  } finally { for (const [id] of ids) extraPanes.delete(id); overlay.unmount(); }
});
test('buttons switched off in the settings leave the column, and an open page of such a button falls back to «Сцена»', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  try {
    overlay.render(view({ director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    openPage(bar, 'Дневник');
    assert.match(bar.querySelector('.ku-dir-head').textContent, /Дневник/);
    overlay.render(view({ director: { open: true }, drawerHidden: ['trifles', 'songs', 'calendar', 'wardrobe'] }));
    const names = [...document.querySelectorAll('.ku-tile .ku-tile-name')].map(item => item.textContent);
    assert.ok(!names.includes('Мелочи') && !names.includes('Медиа') && !names.includes('Календарь / погода'), 'the switched-off buttons are gone');
    assert.ok(names.includes('Сцена') && names.includes('Новый кадр'), 'the others stay');
    assert.match(bar.querySelector('.ku-dir-head').textContent, /Сцена/, 'the hidden page is not shown');
  } finally { overlay.unmount(); }
});

test('a hero from the library has a round portrait on the drawer button; the others have none', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  try {
    const base = view({ director: { open: true } });
    overlay.render({ ...base, cast: base.cast.map((person, index) => (index === 0 ? { ...person, portrait: '/user/images/a.png' } : person)) });
    const faces = [...document.querySelectorAll('#ku-cast .ku-chip-ava')];
    assert.equal(faces.length, 1);
    assert.equal(faces[0].getAttribute('src'), '/user/images/a.png');
  } finally { overlay.unmount(); }
});


test('a guess about a trip is a note under the last post with Принять / Нет, and only a proposal', () => {
  const actions = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onJourney: (action, payload) => actions.push([action, payload]) });
  journeySection.suggest = () => ({ kind: 'start', key: 'start|4|c', text: 'Похоже, герои отправились: «А» → «Б». Запустить путь?', quote: 'Мы выехали из А в Б' });
  try {
    overlay.render(view({ leaks: [] }));
    const note = document.querySelector('.mes[mesid="4"] .ku-journey-note-chat');
    assert.ok(note, 'under the last post');
    assert.equal(document.querySelectorAll('.ku-journey-note-chat').length, 1);
    assert.match(note.textContent, /Похоже, герои отправились.*Мы выехали из А в Б/);
    for (const label of ['Принять', 'Нет']) [...note.querySelectorAll('button')].find(button => button.textContent === label).click();
    assert.deepEqual(actions, [['accept', { key: 'start|4|c' }], ['dismiss', { key: 'start|4|c' }]]);
    journeySection.suggest = () => null;
    overlay.render(view({ leaks: [] }));
    assert.equal(document.querySelectorAll('.ku-journey-note-chat').length, 0, 'nothing to ask: no note');
  } finally { journeySection.suggest = null; overlay.unmount(); }
});

test('a new frame: picking who takes part keeps the drawer where it was scrolled; «Рост» shows the tallest first and saves a typed number', async () => {
  const saved = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onHeight: payload => { saved.push(payload); } });
  const heights = [{ id: 'a', name: 'Майки', cm: 162, present: true }, { id: 'b', name: 'Ран', cm: 183, present: true, manual: true }, { id: 'c', name: 'Мочи', cm: 195, present: false }];
  try {
    const data = view({ director: { open: true, people: [{ id: 'a', name: 'Майки' }] }, heights });
    overlay.render(data);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Мелочи').click();
    overlay.render(data);
    assert.deepEqual([...bar.querySelectorAll('.ku-height-name')].map(item => item.textContent), ['Ран', 'Майки']);
    assert.match(bar.querySelector('.ku-heights summary').textContent, /выше всех Ран/);
    const input = bar.querySelector('[data-ku-field="height-a"]');
    input.value = '170';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.deepEqual(saved, [{ entityId: 'a', cm: '170' }]);
    tileOf(bar, 'Новый кадр').click();
    overlay.render(data);
    bar.querySelector('.ku-dir-inner').scrollTop = 120;
    [...bar.querySelectorAll('[data-ku-action="dir-cast"]')][0].click();
    assert.equal(bar.querySelector('.ku-dir-inner').scrollTop, 120);
    tileOf(bar, 'Сцена').click();
    assert.equal(bar.querySelector('.ku-dir-inner').scrollTop, 0, 'another page starts from its top');
  } finally { overlay.unmount(); }
});

test('«Женский календарь» in the drawer: an act without protection goes with the chosen partner; no card without such a persona', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCycle: op => { sent.push(op); } });
  const { describeCycle } = await import('../src/core/cycle.js');
  document.getElementById('ku-scene-chips')?.remove();
  document.getElementById('ku-scene-chips')?.remove();
  try {
    overlay.render(view({ director: { open: true } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    assert.equal(tileOf(bar, 'Женский'), undefined);
    overlay.render(view({ director: { open: true }, cycle: { ...describeCycle({ on: true, start: 100 }, 113), name: 'Уно', people: ['Ран'] } }));
    openPage(bar, 'Женский');
    assert.equal(bar.querySelectorAll('.ku-cycle-grid .ku-cycle-day').length, 28);
    assert.match(bar.querySelector('.ku-cycle summary').textContent, /Овуляция · день 14 из 28/);
    const partner = bar.querySelector('[data-ku-field="cycle-partner"]');
    partner.value = 'Ран';
    partner.dispatchEvent(new window.Event('change', { bubbles: true }));
    bar.querySelector('[data-op="act"][data-safe="false"]').click();
    assert.deepEqual(sent, [{ op: 'act', safe: false, partner: 'Ран' }]);
  } finally { overlay.unmount(); }
});

test('«Женский календарь»: при беременности есть «Ребёнок родился» с именем и полом; без неё ребёнка записывают с возрастом, список детей виден', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCycle: op => { sent.push(op); } });
  const { applyCycle, describeCycle } = await import('../src/core/cycle.js');
  document.getElementById('ku-scene-chips')?.remove();
  try {
    const expecting = { on: true, start: 100, pregnancy: { actId: 'a', day: 100, due: 115, shown: true } };
    overlay.render(view({ director: { open: true }, cycle: { ...describeCycle(expecting, 150), name: 'Уно', people: [] } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    openPage(bar, 'Женский');
    assert.match(bar.querySelector('.ku-cycle summary').textContent, /Беременность, 9-я неделя/);
    assert.match(bar.querySelector('.ku-cycle-kids').textContent, /роды примерно через 216 дн/);
    const name = bar.querySelector('[data-ku-field="cycle-childname"]');
    name.value = 'Мия';
    name.dispatchEvent(new window.Event('input', { bubbles: true }));
    const sex = bar.querySelector('[data-ku-field="cycle-childsex"]');
    sex.value = 'girl';
    sex.dispatchEvent(new window.Event('input', { bubbles: true }));
    sex.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.deepEqual(sent, [], 'the fields only remember what is typed');
    bar.querySelector('[data-op="birth"]').click();
    assert.deepEqual(sent, [{ op: 'birth', name: 'Мия', sex: 'girl', years: '' }]);
    // the child is on the list, and a child who is already there is written in with an age
    const mother = applyCycle(applyCycle(expecting, { op: 'birth', name: 'Мия', sex: 'girl' }, { today: 366 }).cycle, { op: 'child-add', name: 'Кай', sex: 'boy', years: 4 }, { today: 366 }).cycle;
    overlay.render(view({ director: { open: true }, cycle: { ...describeCycle(mother, 380), name: 'Уно', people: [] } }));
    openPage(bar, 'Женский');
    assert.match(bar.querySelector('.ku-cycle summary').textContent, /После родов, 3-я неделя/);
    assert.match(bar.querySelector('.ku-cycle-kids').textContent, /Мия · девочка · 2 нед\. · новорождённый/);
    assert.match(bar.querySelector('.ku-cycle-kids').textContent, /Кай · мальчик · 4 года · дошкольник/);
    assert.equal(bar.querySelector('[data-op="birth"]'), null);
    bar.querySelector('[data-op="child-add"]').click();
    assert.equal(sent.at(-1).op, 'child-add');
  } finally { overlay.unmount(); }
});

test('the «Сцена» plaque under the reply undoes what the chronicler did, and the drawer says it is still reading', () => {
  const answers = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onSceneMove: (action, payload) => answers.push([action, payload.messageIndex, payload.entityId]) });
  try {
    overlay.render(view({
      leaks: [], sceneBusy: true, director: { open: true },
      sceneMoves: [{ messageIndex: 4, rows: [
        { kind: 'left', entityId: 'r', name: 'Ран', quote: 'Ран вышел' },
        { kind: 'came', entityId: 'm', name: 'Майки', quote: '' },
      ] }],
    }));
    const note = document.querySelector('#chat .mes[mesid="4"] .ku-scene-moves');
    assert.match(note.textContent, /Ушёл: Ран «Ран вышел»/);
    assert.match(note.textContent, /Пришёл: Майки/);
    for (const label of ['Вернуть', 'Убрать', 'Всё верно']) [...note.querySelectorAll('button')].find(item => item.textContent === label).click();
    assert.deepEqual(answers, [['back', 4, 'r'], ['away', 4, 'm'], ['ok', 4, undefined]]);
    assert.ok(document.querySelector('#ku-cast .ku-cast-busy'), 'the cast bar says the scene is still being read');
  } finally { overlay.unmount(); }
  assert.equal(document.querySelector('.ku-scene-moves'), null);
});

test('«Новый кадр»: a reply without a post, and a story with stages and its own length', async () => {
  const cues = [];
  const kicks = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onCue: async cue => { cues.push(cue); return true; }, onKickNow: options => kicks.push(options) });
  try {
    overlay.render(view({ leaks: [], director: { open: true, cues: [], others: [], favorites: [] } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Новый кадр').click();
    const press = label => [...bar.querySelectorAll('button')].find(item => item.textContent === label).click();
    const type = (field, value) => { const input = bar.querySelector(`[data-ku-field="${field}"]`); input.value = value; input.dispatchEvent(new window.Event('input', { bubbles: true })); };
    press('▶ Без моего поста');
    assert.deepEqual(kicks, [{ silent: true }], 'an empty frame just goes on');
    press('📖 Рассказ');
    assert.equal(bar.querySelector('[data-ku-field="scene"]').hasAttribute('maxlength'), false);
    type('step-0', 'Кухня');
    press('＋ Этап');
    type('step-1', 'Звонок');
    assert.ok([...bar.querySelectorAll('button')].some(item => item.textContent === '☑ Свой объём ответа'), 'the frame of length is on from the start');
    assert.equal(bar.querySelector('[data-ku-field="story-max"]').value, '15000', 'up to 15 000 signs without asking');
    type('story-min', '12000');
    press('▶ Без моего поста');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(cues[0].kind, 'story');
    assert.deepEqual(cues[0].steps, ['Кухня', 'Звонок']);
    assert.deepEqual(cues[0].length, { min: '12000', max: '15000' });
    assert.deepEqual(kicks.at(-1), { silent: true });
  } finally { overlay.unmount(); }
});

test('«Записи» stand among the petals; the chronicle is the book beside the input, a window that stays until the book is pressed again', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {} });
  extraPanes.set('records', { id: 'records', icon: '🗂', name: 'Записи', title: 'Записи', value: () => '7', render: box => { box.textContent = 'страница записей'; } });
  extraPanes.set('chronicle', { id: 'chronicle', icon: '📜', name: 'Хроника', title: 'Хроника', value: () => '3', render: box => { box.textContent = 'страница хроники'; } });
  try {
    overlay.render(view({ director: { open: true } }));
    const left = withDock(document.getElementById('ku-scene-chips'));
    assert.ok(tileOf(left, 'Записи'), 'records among the petals');
    assert.equal(tileOf(left, 'Хроника'), undefined, 'the chronicle has no petal');
    assert.match(tileOf(left, 'Записи').textContent, /7/);
    const book = document.querySelector('#ku-hud-right .ku-hud-book');
    assert.ok(book, 'the book is right of the input');
    assert.equal(document.getElementById('ku-book'), null);
    book.click();
    assert.match(document.getElementById('ku-book').textContent, /страница хроники/);
    overlay.render(view({ director: { open: true } }));
    assert.ok(document.getElementById('ku-book'), 'the window stays through every redraw');
    document.querySelector('#ku-hud-right .ku-hud-book').click();
    assert.equal(document.getElementById('ku-book'), null, 'only the book closes it');
  } finally { extraPanes.delete('records'); extraPanes.delete('chronicle'); overlay.unmount(); }
});

test('a frame that waits for the post goes back into the form to be edited', async () => {
  const removed = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onRemoveCue: id => { removed.push(id); return Promise.resolve(); } });
  try {
    const waiting = { id: 'c9', kind: 'story', label: 'рассказ · этапов 2: ночь', badge: '📖', used: false, wait: 0,
      frame: { text: 'ночь на корабле', steps: ['Кухня', 'Звонок'], skip: 'evening', castIds: ['r'], place: 'Палуба', placeId: 'deck', length: { min: 9000, max: 12000 } } };
    overlay.render(view({ director: { open: true, cues: [waiting], places: [{ id: 'deck', name: 'Палуба' }], people: [{ id: 'r', name: 'Ран' }] } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Новый кадр').click();
    assert.match(bar.querySelector('.ku-dir-queue').textContent, /Ждёт твоего поста/);
    bar.querySelector('[data-ku-action="dir-cue-edit"]').click();
    assert.deepEqual(removed, ['c9'], 'taken off the queue');
    assert.equal(bar.querySelector('[data-ku-field="scene"]').value, 'ночь на корабле');
    assert.equal(bar.querySelector('[data-ku-field="step-0"]').value, 'Кухня');
    assert.equal(bar.querySelector('[data-ku-field="step-1"]').value, 'Звонок');
    assert.equal(bar.querySelector('[data-ku-field="story-min"]').value, '9000');
    assert.equal(bar.querySelector('[data-ku-field="place"]').value, 'Палуба');
  } finally { overlay.unmount(); }
});
test('the button «Состояние» lists every character: temporary states with the day they end; the persona is marked; those off stage too', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onConditionOff: () => {} });
  try {
    overlay.render(view({ director: { open: true }, states: [
      { entityId: 'a', name: 'Мицуя', here: true, known: true, persona: true, items: [{ id: 'c1', text: 'синяк', until: 'до 15 марта' }], notes: [{ text: 'ПМС · до 17 марта' }] },
      { entityId: 'b', name: 'Какучо', here: false, known: true, items: [], notes: [] },
    ] }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Состояние').click();
    const text = bar.querySelector('.ku-dir-body, .ku-dir-inner')?.textContent ?? bar.textContent;
    assert.match(text, /Мицуя/);
    assert.match(text, /Мицуя · персона/);
    assert.doesNotMatch(text, /Усталость|Сытость|Возбуждение/, 'only the temporary is shown');
    assert.match(text, /синяк · до 15 марта/);
    assert.match(text, /ПМС · до 17 марта/);
    assert.match(text, /Модель видит это, чтобы герои правильно реагировали/);
    assert.match(text, /Какучо · не на сцене/);
    assert.match(text, /Временное: ничего/);
    assert.doesNotMatch(text.slice(text.indexOf('Какучо')), /Модель видит это/, 'the note is only for the persona');
  } finally { overlay.unmount(); }
});

test('the cards of the drawer fold and move; the persona stays on top; «Сцена» shows the last thoughts of those on stage; «Мелочи» holds who is where and the heights', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onToggleOpen: () => {}, onConditionOff: () => {} });
  try {
    const person = (entityId, name, extra = {}) => ({ entityId, name, here: true, known: true, items: [], notes: [], tired: 'бодр(а)', aroused: 'нет', fed: 'в норме', ...extra });
    const data = view({
      director: { open: true },
      cast: [{ id: 'a', name: 'Мицуя', present: true, persona: true }, { id: 'b', name: 'Какучо', present: true }, { id: 'c', name: 'Рандо', present: true }, { id: 'd', name: 'Ушла', present: false }],
      diary: [{ entityId: 'b', name: 'Какучо', pages: [{ index: 7, text: 'Он опять молчит.', latest: true }] }, { entityId: 'd', name: 'Ушла', pages: [{ index: 3, text: 'Меня здесь нет.', latest: false }] }],
      positions: [{ name: 'Какучо', text: 'у окна' }], offstage: [], heights: [{ id: 'b', name: 'Какучо', cm: 170, present: true }],
      states: [person('b', 'Какучо'), person('c', 'Рандо'), person('a', 'Мицуя', { persona: true })],
    });
    overlay.render(data);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    // «Сцена»: thoughts of those on stage only, «кто где» and the height are not here any more
    const scene = bar.querySelector('.ku-dir-inner').textContent;
    assert.match(scene, /Он опять молчит/);
    assert.doesNotMatch(scene, /Меня здесь нет/);
    assert.doesNotMatch(scene, /Кто где/);
    assert.equal(bar.querySelector('.ku-heights'), null);
    assert.ok([...document.querySelectorAll('#ku-hud-right .ku-hud-btn:not([hidden]) .ku-tile-name')].every(item => item.textContent !== 'Сцена'), 'the scene stands in the dock: no second icon for it');
    assert.deepEqual([...document.querySelectorAll('#ku-dock .ku-dk-head .ku-tile-name')].map(item => item.textContent), ['Новый кадр'], 'a new frame is a drawer of the dock');
    tileOf(bar, 'Мелочи').click();
    overlay.render(data);
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /Кто где/);
    assert.ok(bar.querySelector('.ku-heights'));
    // «Состояние»: the persona first, whatever the order; the others move with the arrows; a fold hides the body
    tileOf(bar, 'Состояние').click();
    overlay.render(data);
    const heads = () => [...bar.querySelectorAll('.ku-card-title')].map(item => item.textContent.replace(/^[▾▸] /, ''));
    assert.deepEqual(heads(), ['Мицуя · персона', 'Какучо', 'Рандо']);
    assert.equal(bar.querySelectorAll('.ku-card-bar')[0].querySelectorAll('.ku-card-move').length, 0, 'the persona does not move');
    bar.querySelectorAll('.ku-card-bar')[1].querySelectorAll('.ku-card-move')[1].click();
    assert.deepEqual(heads(), ['Мицуя · персона', 'Рандо', 'Какучо']);
    bar.querySelectorAll('.ku-card-title')[1].click();
    assert.ok(bar.querySelectorAll('.ku-dir-states')[1].classList.contains('ku-card-folded'));
    assert.match(bar.querySelectorAll('.ku-card-title')[1].textContent, /^▸ /);
  } finally { overlay.unmount(); }
});

test('«Новый кадр»: the text, then who and the send buttons; where, when and in which reply are folded at the very bottom', () => {
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onCue: () => true });
  try {
    overlay.render(view({ director: { open: true, cues: [], people: [{ id: 'a', name: 'Майки' }] } }));
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Новый кадр').click();
    const card = bar.querySelector('.ku-dir-frame');
    const at = selector => [...card.children].findIndex(child => child.matches(selector) || child.querySelector(selector));
    const order = [at('[data-ku-field="scene"]'), at('[data-ku-action="dir-cast"]'), at('[data-ku-action="dir-silent"]'), at('.ku-dir-wherewhen')];
    assert.ok(order.every(index => index >= 0), 'all blocks are there');
    assert.deepEqual([...order].sort((left, right) => left - right), order, 'in the asked order');
    assert.equal(card.lastElementChild.className.includes('ku-dir-wherewhen'), true, 'where and when are the last');
    assert.ok(card.querySelector('.ku-dir-wherewhen [data-ku-action="dir-skip"]'));
    assert.ok(card.querySelector('.ku-dir-wherewhen [data-ku-action="dir-wait"]'), 'the reply to send it with is folded too');
    assert.equal(card.querySelector('[aria-label="Три варианта"]'), null);
    assert.equal(card.querySelectorAll('.ku-genre').length, 0, 'no direction icons any more');
    assert.equal(card.querySelector('[data-ku-action="dir-frame"][data-now="true"]'), null, 'no «Сейчас»: «Без моего поста» does the same');
  } finally { overlay.unmount(); }
});


test('«Мелочи»: a line of «Кто где» is corrected by hand (a pencil, a field, Enter or «Сохранить»); an empty text is sent too', async () => {
  const saved = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onWhere: payload => { saved.push(payload); return Promise.resolve(); } });
  try {
    const data = view({ director: { open: true }, positions: [{ entityId: 'a', name: 'Юи', text: 'сидит за столом' }], offstage: [{ entityId: 'z', name: 'Зен', text: 'в дороге' }] });
    overlay.render(data);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Мелочи').click();
    overlay.render(data);
    bar.querySelector('[data-ku-action="dir-where-edit"]').click();
    const input = bar.querySelector('[data-ku-field="where-edit"]');
    assert.equal(input.value, 'сидит за столом');
    input.value = 'за ноутбуком';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    [...bar.querySelectorAll('button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(saved, [{ kind: 'positions', entityId: 'a', text: 'за ноутбуком' }]);
  } finally { overlay.unmount(); }
});

test('«Мелочи»: «Кто где» is always there; someone on stage without a line gets an empty one to fill in', async () => {
  const saved = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onWhere: payload => { saved.push(payload); return Promise.resolve(); } });
  try {
    const data = view({ director: { open: true }, positions: [], offstage: [] });
    overlay.render(data);
    const bar = withDock(document.getElementById('ku-scene-chips'));
    tileOf(bar, 'Мелочи').click();
    overlay.render(data);
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /Кто где/);
    assert.match(bar.querySelector('.ku-dir-inner').textContent, /не записано/);
    bar.querySelector('[data-ku-action="dir-where-edit"]').click();
    const input = bar.querySelector('[data-ku-field="where-edit"]');
    input.value = 'у окна';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    [...bar.querySelectorAll('button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].text, 'у окна');
  } finally { overlay.unmount(); }
});

test('the weather card of the drawer has a climate list; choosing one is sent with climateId', async () => {
  const sent = [];
  const overlay = mountChatOverlay({ onTogglePresent: () => {}, onLeak: () => {}, onWeather: payload => { sent.push(payload); } });
  try {
    const climates = [{ id: 'tokyo', name: 'Токио' }, { id: 'north', name: 'Суровый север' }];
    overlay.render(view({ weather: { kind: 'clear', temp: 20, source: 'forecast', badge: '☀ 20°' }, weatherClimates: climates, weatherClimateId: '', director: { open: true } }));
    const tech = withDock(document.getElementById('ku-scene-chips'));
    openPage(tech, 'Погода');
    const select = tech.querySelector('.ku-dir-weather select[data-ku-field="wx-climate"]');
    assert.ok(select, 'the climate list is in the card');
    assert.equal(select.value, '');
    select.value = 'tokyo';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    await Promise.resolve();
    assert.deepEqual(sent.at(-1), { climateId: 'tokyo' });
  } finally { overlay.unmount(); }
});

test('«Близость» in the dock: the ladder, the people with roles, a line per group that unfolds, the roll and «авто»', async () => {
  const calls = [];
  const groups = [
    { id: 'initiative', label: 'Кто ведёт', icon: '👑', multi: true, options: [{ id: 'npc:ran', text: 'ведёт Ран' }] },
    { id: 'act', label: 'Тип секса', icon: '🔥', multi: true, options: [{ id: 'vaginal', text: 'вагинальный' }, { id: 'manual', text: 'руками' }] },
    { id: 'pace', label: 'Темп', icon: '🕰', multi: false, options: [{ id: 'tender', text: 'нежно' }] },
  ];
  const stages = [{ id: 'spark', label: 'Искра', icon: '✨', hint: 'взгляды' }, { id: 'touch', label: 'Касания', icon: '🤝', hint: 'касания' }];
  const dice = { groups, picks: [{ group: 'act', id: 'manual', text: 'руками' }], locked: [], sent: false, autoEach: false, stage: { id: 'touch', label: 'Касания', hint: 'касания', lock: false, stages },
    people: [{ id: 'ran', name: 'Ран', role: '' }, { id: 'mikey', name: 'Майки', role: 'watch' }] };
  const overlay = mountChatOverlay({
    onTogglePresent: () => {}, onLeak: () => {},
    onDiceRoll: payload => { calls.push(['roll', payload]); },
    onDiceToggle: payload => { calls.push(['pick', payload]); },
    onDiceLock: payload => { calls.push(['lock', payload]); },
    onDiceRole: payload => { calls.push(['role', payload]); },
    onDiceAuto: () => { calls.push(['auto']); },
    onStage: payload => { calls.push(['stage', payload]); },
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    overlay.render(view({ sceneMode: 'calm', dice: null, director: { open: true } }));
    assert.ok(![...document.querySelectorAll('#ku-dock .ku-dk-head .ku-tile-name')].some(item => item.textContent === 'Близость'), 'no drawer in a calm scene');
    overlay.render(view({ sceneMode: 'intim', dice, director: { open: true } }));
    const head = [...document.querySelectorAll('#ku-dock .ku-dk-head')].find(item => item.textContent.includes('Близость'));
    assert.ok(head, 'the drawer is in the dock');
    head.click();
    assert.equal(document.querySelectorAll('#ku-dock .ku-db-st[data-ku-action="dir-stage"]').length, 2);
    document.querySelector('#ku-dock .ku-db-st[data-ku-action="dir-stage"]').click(); await settle();
    assert.deepEqual(calls.at(-1), ['stage', { stage: 'spark' }]);
    assert.deepEqual([...document.querySelectorAll('#ku-dock .ku-db-who .ku-db-nm')].map(item => item.textContent), ['Ран', 'Майки']);
    document.querySelector('#ku-dock .ku-db-who').click(); await settle();
    assert.deepEqual(calls.at(-1), ['role', { id: 'ran' }]);
    // «Кто ведёт» is the roles, not a line; the other groups are lines with the picked values
    const lines = [...document.querySelectorAll('#ku-dock .ku-db-line')];
    assert.equal(lines.length, 2);
    assert.match(lines[0].textContent, /Тип секса.*руками/);
    assert.equal(document.querySelectorAll('#ku-dock .ku-db-opt').length, 0, 'folded: no options');
    lines[0].querySelector('.ku-db-val').click();
    assert.deepEqual([...document.querySelectorAll('#ku-dock .ku-db-opt')].map(item => item.textContent), ['вагинальный', 'руками']);
    document.querySelector('#ku-dock .ku-db-opt').click(); await settle();
    assert.deepEqual(calls.at(-1), ['pick', { group: 'act', option: 'vaginal' }]);
    document.querySelector('#ku-dock .ku-db-roll').click(); await settle();
    assert.deepEqual(calls.at(-1), ['roll', { only: '' }]);
    document.querySelector('#ku-dock .ku-db-auto').click(); await settle();
    assert.deepEqual(calls.at(-1), ['auto']);
  } finally { overlay.unmount(); }
});
