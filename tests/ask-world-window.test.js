/**
 * Йормуг on the page: he flies, naps when left alone, sits on the branch; a drag opens nothing and the branch stays where it is left.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { mountAskWorld, plainAnswer } from '../src/integration/ask-world.js';

function page(kept = { perched: false, home: null }, more = {}) {
  const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
  const before = { window: globalThis.window, document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  let next = null;
  let time = 0;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, requestAnimationFrame: work => { next = work; return 1; }, cancelAnimationFrame: () => { next = null; } });
  const mounted = mountAskWorld({
    isOn: () => true, secrets: () => false, setSecrets() {}, chatId: () => 'c', lastPost: () => 3, random: () => 0.5,
    ask: async () => ({ answer: 'да', used: [] }),
    perched: () => kept.perched, setPerched: on => { kept.perched = on; }, home: () => kept.home, setHome: home => { kept.home = home; },
    assets: 'ask/', ...more,
  });
  const document = dom.window.document;
  const eye = document.querySelector('#ku-eye');
  return {
    kept, document, eye,
    /** Lets the creature live for so many seconds, ten frames a second. */
    run(seconds) { for (let n = 0; n < seconds * 20; n += 1) { time += 50; const work = next; next = null; work?.(time); } },
    pointer: (type, x, y) => eye.dispatchEvent(Object.assign(new dom.window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }), { pointerId: 1 })),
    end() { mounted.unmount(); Object.assign(globalThis, before); },
  };
}

test('left alone he lies down to sleep and gets up again; a press wakes him', () => {
  const world = page();
  try {
    world.run(1);
    assert.match(world.eye.dataset.mode, /roam|wait/);
    world.run(170);
    assert.match(world.eye.dataset.mode, /toBed|lying|asleep/);
    world.run(20);
    assert.equal(world.eye.dataset.mode, 'asleep');
    world.eye.click();
    assert.equal(world.eye.dataset.mode, 'waking');
    world.run(5);
    assert.match(world.eye.dataset.mode, /roam|wait/);
  } finally { world.end(); }
});

test('drag, press, branch', () => {
  const world = page();
  const { document, eye, kept } = world;
  try {
    world.run(1);
    eye.click();
    assert.ok(document.querySelector('#ku-eye-panel'), 'a press opens the window');
    document.querySelector('.ku-eye-perch').click();
    assert.equal(kept.perched, true);
    assert.ok(!document.querySelector('#ku-eye-panel'));
    world.run(20);
    assert.equal(eye.dataset.mode, 'sit', 'he flew to the branch and sat down');
    world.pointer('pointerdown', 500, 300);
    world.pointer('pointermove', 300, 200);
    world.pointer('pointerup', 300, 200);
    eye.click();
    assert.ok(!document.querySelector('#ku-eye-panel'), 'the press that ends a drag opens nothing');
    assert.equal(eye.dataset.mode, 'sit');
    assert.ok(kept.home.x >= 0 && kept.home.x <= 1 && kept.home.y >= 0 && kept.home.y <= 1);
    world.run(200);
    assert.equal(eye.dataset.mode, 'sit', 'on the branch he does not go to bed');
    eye.click();
    document.querySelector('.ku-eye-perch').click();
    assert.equal(kept.perched, false);
    world.run(3);
    assert.match(eye.dataset.mode, /roam|wait/);
  } finally { world.end(); }
});

test('the marks of markdown are taken off an answer', () => {
  assert.equal(plainAnswer('## Свадьба\n**Жених** несёт камень\n* кольца нет'), 'Свадьба\nЖених несёт камень\n— кольца нет');
});

test('now and then he lands and runs along an edge, then flies on; he does not wave all the time', () => {
  const world = page(undefined, { random: () => 0.1, chatBox: () => ({ left: 200, right: 900, top: 36 }) });
  try {
    const seen = new Set();
    for (let n = 0; n < 60; n += 1) { world.run(0.5); seen.add(world.eye.dataset.mode); }
    assert.ok(seen.has('toRun') && seen.has('run') && seen.has('roam'), [...seen].join());
  } finally { world.end(); }
});

test('the helper tab: a task is chosen, the request says so, «what is empty» goes with an empty field', async () => {
  const asked = [];
  const world = page(undefined, { ask: async request => { asked.push(request); return { answer: 'совет', used: [] }; } });
  const { document, eye } = world;
  const press = label => [...document.querySelectorAll('#ku-eye-panel button')].find(item => item.textContent === label).click();
  try {
    eye.click();
    assert.equal(document.querySelector('.ku-eye-tasks').hidden, true);
    press('🛠 Помочь');
    assert.equal(document.querySelector('.ku-eye-tasks').hidden, false);
    press('Помоги');
    assert.equal(asked.length, 0, 'a task that needs words waits for them');
    press('Что пустует');
    press('Помоги');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual([asked[0].mode, asked[0].task, asked[0].question], ['help', 'empty', '']);
    assert.match(document.querySelector('.ku-eye-log').textContent, /Что пустует[\s\S]*совет/);
    press('🔎 Спросить');
    document.querySelector('#ku-eye-panel textarea').value = 'Кто это?';
    press('Спросить');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(asked[1].mode, undefined);
  } finally { world.end(); }
});

test('the window is stretched by its corner, the size is kept, a double press brings the usual one back', () => {
  const sizes = [];
  const world = page(undefined, { size: () => ({ w: 500, h: 600 }), setSize: size => sizes.push(size) });
  const { document, eye } = world;
  try {
    Object.assign(document.defaultView, { innerWidth: 1200, innerHeight: 900 });
    eye.click();
    const panel = () => document.querySelector('#ku-eye-panel');
    assert.deepEqual([panel().style.width, panel().style.height], ['500px', '600px']);
    const grip = document.querySelector('.ku-eye-grip');
    const send = (type, x, y) => grip.dispatchEvent(Object.assign(new document.defaultView.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }), { pointerId: 7 }));
    send('pointerdown', 100, 100); send('pointermove', 220, 130); send('pointerup', 220, 130);
    assert.deepEqual(sizes.at(-1), { w: 620, h: 630 });
    assert.equal(panel().style.width, '620px');
    send('pointerdown', 100, 100); send('pointermove', -900, 5000); send('pointerup', -900, 5000);
    assert.deepEqual(sizes.at(-1), { w: 300, h: 876 }, 'neither too small nor larger than the page');
    eye.click(); eye.click();
    assert.equal(panel().style.height, '876px', 'opened again with the same size');
    document.querySelector('.ku-eye-grip').dispatchEvent(new document.defaultView.MouseEvent('dblclick', { bubbles: true }));
    assert.deepEqual(sizes.at(-1), { w: 420, h: 540 });
  } finally { world.end(); }
});

test('the tab «Найти»: the script alone answers (no model), the words are lit, the card opens; «Спросить ИИ» goes to the model with the same words', async () => {
  const asked = [];
  let searched = 0;
  let opened = '';
  const result = { total: 1, results: [{ id: 'e1', name: 'Хольд', kind: 'Народ', world: 'Йорлуг', brief: 'Северный народ.', hits: [{ title: 'Обряды', before: 'Жених приносит тёплый ', hit: 'камень', after: ' невесте.' }], more: 0 }] };
  const world = page(undefined, {
    ask: async request => { asked.push(request); return { answer: 'ответ', used: [] }; },
    search: async () => { searched += 1; return result; },
    openCard: id => { opened = id; }, script: () => true, setScript() {},
  });
  const { document, eye } = world;
  try {
    world.run(1);
    eye.click();
    [...document.querySelectorAll('.ku-eye-tab')].find(node => node.textContent.includes('Найти')).click();
    const field = document.querySelector('#ku-eye-panel textarea');
    field.value = 'камень';
    document.querySelector('.ku-eye-send').click();
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(searched, 1);
    assert.equal(asked.length, 0, 'no model is asked');
    assert.equal(document.querySelector('.ku-eye-res mark').textContent, 'камень');
    assert.match(document.querySelector('.ku-eye-res').textContent, /Хольд[\s\S]*Северный народ[\s\S]*Обряды/);
    document.querySelector('.ku-eye-open').click();
    assert.equal(opened, 'e1');
    document.querySelector('.ku-eye-askai').click();
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(asked.length, 1, 'the model is asked on the button');
    assert.equal(asked[0].script, true);
    assert.equal(asked[0].question, 'камень');
  } finally { world.end(); }
});
