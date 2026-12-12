/** Сиеста в углу: какая картинка под какое занятие, и смена картинки бумажным комком (с подставной анимацией). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  STATE_FRAMES, STATE_NAMES, EMOTION_STATES, REST_STATES, FACE_STATES, KIND_STATES, NIGHT_STATE, REST_MIN_MS, REST_MAX_MS,
  pickRest, restDelayMs, faceState, stateFor, spriteSize, stageSize,
} from '../src/pud/core/siesta-state.js';
import { PEEK_FACES, PEEK_KINDS } from '../src/pud/core/peek.js';
import { createSiestaView } from '../src/pud/ui/siesta-view.js';

const DIR = new URL('../assets/siesta-states/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('states.json', DIR), 'utf8'));

test('у каждой картинки состояния есть файл и описание, а у ростка — слой', () => {
  for (const [state, frames] of Object.entries(STATE_FRAMES)) {
    assert.ok(frames.length >= 1, state);
    // картинки эмоций приходят позже: пока файла нет, это не ошибка
    if (EMOTION_STATES.includes(state) && !existsSync(new URL(`${frames[0]}.webp`, DIR))) continue;
    for (const frame of frames) {
      assert.ok(existsSync(new URL(`${frame}.webp`, DIR)), `${frame}.webp`);
      const entry = manifest[frame];
      assert.ok(entry?.w > 100 && entry?.h > 100, `${frame}: размер`);
      if (entry.sprout) assert.ok(existsSync(new URL(`${frame}-sprout.webp`, DIR)), `${frame}: слой ростка`);
    }
  }
  assert.equal(STATE_FRAMES.work.length, 2, 'за столом два кадра: перо на бумаге и поднято');
  // росток у стола в обоих кадрах на одном месте (слой берётся с первого)
  assert.ok(Math.abs(manifest.work1.sprout.x - manifest.work2.sprout.x) <= 6);
  assert.ok(manifest.chat.steam?.length && manifest.floorcoffee.steam?.length, 'пар над чашками');
});

test('все занятия, лица и виды напоминаний ведут к существующим картинкам', () => {
  for (const name of REST_STATES) assert.ok(STATE_FRAMES[name], `отдых: ${name}`);
  assert.ok(STATE_FRAMES[NIGHT_STATE]);
  for (const [face, list] of Object.entries(FACE_STATES)) for (const name of list) assert.ok(STATE_FRAMES[name], `${face}: ${name}`);
  for (const [kind, name] of Object.entries(KIND_STATES)) assert.ok(STATE_FRAMES[name], `${kind}: ${name}`);
  for (const kind of Object.keys(PEEK_KINDS)) assert.ok(KIND_STATES[kind], `у вида «${kind}» есть своя картинка`);
  assert.equal(PEEK_FACES, FACE_STATES);
});

test('поза отдыха не повторяется подряд, а сон появляется только ночью', () => {
  for (let i = 0; i < 60; i++) {
    const prev = REST_STATES[i % REST_STATES.length];
    assert.notEqual(pickRest(prev, Math.random, 14), prev);
    assert.notEqual(pickRest(prev, Math.random, 14), NIGHT_STATE, 'днём не спит');
  }
  const night = new Set(Array.from({ length: 200 }, () => pickRest(null, Math.random, 2)));
  assert.ok(night.has(NIGHT_STATE), 'ночью засыпает');
  assert.ok(!new Set(Array.from({ length: 200 }, () => pickRest(null, Math.random, 6))).has(NIGHT_STATE), 'в шесть утра уже не спит');
  const gap = restDelayMs(() => 0);
  assert.equal(gap, REST_MIN_MS);
  assert.equal(restDelayMs(() => 1), REST_MAX_MS);
});

test('картинка по реплике: явная, по виду напоминания, по лицу', () => {
  assert.equal(stateFor({ state: 'search', kind: 'meal' }), 'search');
  assert.equal(stateFor({ state: 'нет-такой', kind: 'meal' }), 'meal');
  assert.equal(stateFor({ kind: 'custom' }), 'notebook', 'свои напоминания — блокнот');
  assert.equal(stateFor({ kind: 'storm' }), 'error');
  assert.equal(stateFor({ face: 'sad' }), 'sad');
  assert.ok(FACE_STATES.normal.includes(faceState('нет-такого', () => 0)), 'неизвестное лицо — как обычное');
  assert.notEqual(faceState('wink', () => 0, 'chat'), 'chat', 'не та же картинка, что уже на экране');
  assert.equal(faceState('sad', () => 0, 'sad'), 'sad', 'единственную не заменить');
});

test('размер картинки и рамки считается по наибольшей, чтобы рамка не прыгала', () => {
  const s = spriteSize({ w: 1000, h: 500 }, 1);
  assert.equal(s.w, 300);
  assert.equal(spriteSize({ w: 1000, h: 500 }, 2).w, 600);
  const stage = stageSize(manifest, 1);
  for (const entry of Object.values(manifest)) {
    const one = spriteSize(entry, 1);
    assert.ok(one.w <= stage.w && one.h <= stage.h);
  }
});

function mountView(animate) {
  const win = new JSDOM('<!doctype html><body><div id="stage"></div></body>', { pretendToBeVisual: true }).window;
  if (animate) win.Element.prototype.animate = animate;
  const stage = win.document.getElementById('stage');
  return { win, stage, view: createSiestaView(win.document, stage, manifest, { sizeK: 1, corner: 'right' }) };
}

test('первая картинка встаёт сразу, рамка по размеру наибольшей, у ростка и пара свои слои', async () => {
  const { stage, view } = mountView();
  assert.equal(stage.dataset.corner, 'right');
  await view.show('chat');
  const fig = stage.querySelector('.pud-peek-fig');
  assert.equal(fig.dataset.state, 'chat');
  assert.equal(fig.querySelectorAll('.pud-peek-frame').length, 1);
  assert.ok(fig.querySelector('.pud-peek-sprout'));
  assert.equal(fig.querySelectorAll('.pud-peek-steam i').length, 3, 'пар: три струйки');
  assert.equal(view.sizeOf().h, spriteSize(manifest.chat, 1).h);
  await view.show('work');
  assert.equal(stage.querySelectorAll('.pud-peek-fig').length, 1);
  assert.equal(stage.querySelectorAll('.pud-peek-frame').length, 2, 'за столом два кадра');
  view.relayout({ corner: 'left' });
  assert.equal(stage.dataset.corner, 'left');
  assert.equal(stage.querySelectorAll('.pud-peek-fig').length, 1, 'пересчёт не плодит копии');
  view.destroy();
  assert.equal(stage.children.length, 0);
});

test('смена картинки — бумажный комок: скручивается, катится, раскручивается; в конце ни комка, ни старой фигурки', async () => {
  const log = [];
  const animate = function (frames, options) {
    log.push({ cls: this.className, frames: frames.length, ms: options.duration });
    return { finished: Promise.resolve(), cancel() {} };
  };
  const { stage, view } = mountView(animate);
  await view.show('armchair');
  log.length = 0;
  await view.show('bed');
  const done = log.map(item => item.cls);
  assert.ok(done.some(cls => cls.includes('pud-peek-fig')), 'фигурки двигаются');
  assert.ok(done.some(cls => cls.includes('pud-peek-ball')), 'есть комок');
  assert.ok(log.length >= 5, 'скручивание, рост комка, качение, раскрутка, исчезновение комка');
  assert.equal(stage.querySelectorAll('.pud-peek-ball').length, 0, 'комок убран');
  assert.equal(stage.querySelectorAll('.pud-peek-fig').length, 1, 'старая фигурка убрана');
  assert.equal(stage.querySelector('.pud-peek-fig').dataset.state, 'bed');
  assert.equal(stage.querySelector('.pud-peek-fig').style.opacity, '', 'новая видна');
  view.destroy();
});

test('пока комок катится, следующая просьба ждёт и берётся последняя', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const animate = () => ({ finished: gate, cancel() {} });
  const { stage, view } = mountView(animate);
  await view.show('armchair');
  const first = view.show('bed');
  view.show('manga');
  view.show('floor');
  assert.equal(view.busy, true);
  release();
  await first;
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(stage.querySelector('.pud-peek-fig').dataset.state, 'floor', 'последняя просьба');
  assert.equal(stage.querySelectorAll('.pud-peek-fig').length, 1);
  view.destroy();
});

test('неизвестное имя картинки ничего не ломает', async () => {
  const { stage, view } = mountView();
  await view.show('armchair');
  await view.show('нет-такой');
  assert.equal(stage.querySelector('.pud-peek-fig').dataset.state, 'armchair');
  assert.deepEqual(STATE_NAMES.filter(name => !STATE_FRAMES[name]), []);
  view.destroy();
});

test('картинка эмоции берётся, когда она есть, а пока её нет — запасная; подряд дважды одна и та же не показывается', () => {
  const old = new Set(Object.keys(manifest));
  assert.ok(EMOTION_STATES.every(name => STATE_FRAMES[name]), 'у каждой эмоции есть имя картинки');
  assert.ok(FACE_STATES.laugh && FACE_STATES.beg && FACE_STATES.yawn, 'у новых эмоций есть запасные картинки');
  // файла эмоции ещё нет: запасная из списка лица, и она существует
  const spare = faceState('laugh', () => 0, null, old);
  assert.ok(FACE_STATES.laugh.includes(spare) && old.has(spare));
  // файл появился: показывается своя картинка
  const have = new Set([...old, 'laugh', 'smug']);
  assert.equal(faceState('laugh', () => 0.9, null, have), 'laugh');
  assert.equal(stateFor({ face: 'smug' }, () => 0.9, null, have), 'smug');
  // та же картинка подряд дважды — берётся запасная
  assert.notEqual(faceState('laugh', () => 0, 'laugh', have), 'laugh');
  // без списка готовых картинок работает как раньше
  assert.ok(FACE_STATES.normal.includes(faceState('нет-такого', () => 0)));
});
