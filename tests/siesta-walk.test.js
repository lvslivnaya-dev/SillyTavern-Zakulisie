import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BEHAVIORS, FRAME_MS, animFrameMs, behaviorAnim, behaviorAnims, behaviorHoldMs, behaviorMs, behaviorReady, behaviorStep, bubbleSide, framePlan, restMs, pickBehavior, pickDirection, pickTarget, stepToward, stepX, routeTo, poseStart, poseEnd, atPose, easedMs, ANIM_POSE, TRANSITIONS } from '../src/pud/core/siesta-walk.js';

const ATLAS = JSON.parse(readFileSync(new URL('../assets/siesta/atlas.json', import.meta.url), 'utf8'));

test('у каждого занятия есть анимация в атласе Сиесты', () => {
  for (const anim of behaviorAnims()) {
    assert.ok(ATLAS[anim], `${anim} в атласе`);
    assert.ok(existsSync(new URL(`../assets/siesta/${anim}.webp`, import.meta.url)), `${anim}.webp`);
  }
  for (const id of Object.keys(BEHAVIORS)) assert.ok(behaviorReady(id, ATLAS), `${id}: все листы есть`);
  assert.ok(FRAME_MS >= 200, 'кадры не быстрее 5 в секунду');
  assert.ok(animFrameMs('12') > FRAME_MS, 'сон за столом идёт медленнее обычного');
});

test('порядок кадров по смыслу: покой, движение, снова покой; ходьба по кругу, переход разово', () => {
  assert.deepEqual(framePlan('17', 4, 'loop'), { intro: [], seqs: [[0, 1, 2, 3]], rest: null, pause: [0, 0] });
  assert.equal(framePlan('28', 4, 'once').rest, 3, 'переход замирает на последнем кадре');
  const blink = framePlan('1.3', 3);
  assert.equal(blink.rest, 0);
  assert.deepEqual(blink.seqs, [[2]], 'моргание — один кадр с закрытыми глазами');
  assert.deepEqual(framePlan('09', 4).intro, [0, 1, 2], 'сначала засыпает, потом спит');
  assert.deepEqual(framePlan('нет', 4).seqs, [[1, 2, 3, 2, 1]], 'без плана — туда-обратно от покоя');
  assert.deepEqual(framePlan('04', 2).intro, [0], 'кадров меньше — лишние номера отбрасываются');
  for (const [anim, a] of Object.entries(ATLAS)) {
    const plan = framePlan(anim, a.cols * a.rows);
    for (const i of [plan.rest, ...plan.intro, ...plan.seqs.flat()]) assert.ok(i >= 0 && i < a.cols * a.rows, `${anim}: кадр ${i}`);
  }
  assert.equal(restMs(framePlan('17', 4, 'loop')), 0, 'ходьба без пауз');
  const rest = restMs(framePlan('1.3', 3), () => 0.5);
  assert.ok(rest >= 3000 && rest <= 7000, 'между движениями стоит в покое');
  assert.equal(restMs(framePlan('1.3', 3), () => 0.5, true), rest * 2, 'спокойное занятие — покой дольше');
  assert.deepEqual(framePlan('40', 4, 'once', true).seqs, [[3, 2, 1, 0]], 'задом наперёд: встала → села');
  assert.equal(framePlan('40', 4, 'once', true).rest, 0, 'и замирает на первом кадре листа');
});

test('станции: между позами — переходными листами, а не рывком', () => {
  const route = (from, to) => routeTo(from, to, ATLAS)?.map(s => `${s.anim}${s.reverse ? '<' : '>'}`);
  assert.deepEqual(route('kneel', 'kneel'), [], 'уже на месте');
  assert.deepEqual(route('kneel', 'side'), ['40>', '41>'], 'встала, повернулась');
  assert.deepEqual(route('side', 'chair'), ['41<', '43>'], 'остановилась, села в кресло');
  assert.deepEqual(route('floorside', 'kneel'), ['28<', '41<', '40<'], 'встала с пола, повернулась, села на колени');
  assert.deepEqual(route('fallen', 'hands'), ['45>', '51>'], 'поднялась после падения, ладошки к груди');
  assert.deepEqual(route('pajama', 'desk'), ['58<', '43<', '44>'], 'сняла пижаму, встала с кресла, села за стол');
  assert.deepEqual(route('stand', 'fallen'), ['41>', '19>'], 'падает только на ходу: сперва повернулась боком');
  assert.deepEqual(route('fallen', 'side'), ['45>', '41>'], 'обратно падение не играется — поднимается листом 45');
  assert.equal(routeTo('stand', 'chair', {}), null, 'листов перехода нет — пути нет, поза просто перетекает');
  for (const t of TRANSITIONS) assert.ok(ATLAS[t.anim], `переход ${t.anim} нарезан`);
  for (const [anim, pose] of Object.entries(ANIM_POSE)) assert.ok(routeTo('kneel', pose, ATLAS), `${anim} (${pose}) достижим с колен`);
  assert.equal(poseStart('41'), 'stand');
  assert.equal(poseEnd('41'), 'side');
  assert.equal(poseEnd('22'), 'arms');
  assert.equal(behaviorAnim('touch', () => 0, 0, ATLAS, 'chair'), '21', 'ткнули в кресле — смущается в кресле');
  assert.equal(behaviorAnim('touch', () => 0, 0, ATLAS, 'kneel'), '54', 'ткнули на коленях — на коленях');
  assert.equal(behaviorAnim('walk', () => 0.9, 0, ATLAS), '59', 'ходьба — лист из видео, если есть');
  assert.equal(ATLAS['59'].cols, 16, 'полный шаг обеими ногами: 16 кадров');
  assert.equal(behaviorAnim('walk', () => 0.9, 0, { 48: {}, 17: {} }), '48', 'без него — 48');
  assert.deepEqual(atPose(['22', '46'], 'kneel'), ['46']);
  assert.deepEqual(atPose(['22'], 'kneel'), ['22'], 'на станции ничего — весь список');
  assert.equal(easedMs(200, 0, 4, 'once'), 300, 'разгон: первый кадр дольше');
  assert.equal(easedMs(200, 1, 4, 'once'), 160, 'середина быстрее');
  assert.equal(easedMs(200, 1, 4, 'loop'), 200, 'ходьба ровно');
});

test('выбор занятия: после любого другого садится; не нарисованное не выпадает; касание — только по событию', () => {
  assert.equal(pickBehavior('walk', () => 0), 'sit');
  assert.equal(pickBehavior('manga', () => 0), 'sit');
  assert.equal(pickBehavior('talk', () => 0), 'sit');
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(pickBehavior('sit', () => i / 400, ATLAS));
  assert.ok(!seen.has('touch'), 'касание само не выпадает');
  for (const id of ['sit', 'walk', 'walkSit', 'bored', 'manga', 'write', 'books']) assert.ok(seen.has(id), `${id} выпадает`);
  const only = { 46: {}, 17: {} };
  const few = new Set();
  for (let i = 0; i < 100; i++) few.add(pickBehavior('sit', () => i / 100, only));
  assert.deepEqual([...few].sort(), ['sit', 'walk'], 'без листов кресла и стола их занятия не выпадают');
  assert.ok(['46', '52'].includes(behaviorAnim('sit', () => 0.5)));
  assert.equal(behaviorAnim('walkSit', Math.random, 1), '28');
  assert.equal(behaviorAnim('sit', () => 0.99, 0, { 46: {} }), '46', 'из нарисованных');
  assert.ok(['26', '26b'].includes(behaviorAnim('books', Math.random, 0)), 'книги: любой из двух вариантов');
});

test('длительность: зацикленные идут долго, разовые кончаются сами и замирают; спокойное сидение часто замирает', () => {
  assert.equal(behaviorMs('walkSit', Math.random, 1), 0, 'переход играется один раз');
  const sat = behaviorHoldMs('walkSit', () => 0.5, 1);
  assert.ok(sat >= 10000 && sat <= 20000, 'села и сидит');
  assert.equal(behaviorHoldMs('sit', () => 0.5), 0);
  const ms = behaviorMs('sit', () => 0.5);
  assert.ok(ms >= 20000 && ms <= 40000);
  assert.equal(behaviorStep('walk', 1), null);
});

test('шаг и повороты у краёв', () => {
  assert.deepEqual(stepX(100, 1, 50, 1000, 0, 500), { x: 150, dir: 1 });
  assert.deepEqual(stepX(10, -1, 50, 1000, 0, 500), { x: 0, dir: 1 }, 'левый край: разворот');
  assert.deepEqual(stepX(490, 1, 50, 1000, 0, 500), { x: 500, dir: -1 }, 'правый край: разворот');
  assert.equal(pickDirection(5, 0, 500), 1);
  assert.equal(pickDirection(495, 0, 500), -1);
  assert.equal(bubbleSide(100, 1000), 'right');
  assert.equal(bubbleSide(900, 1000), 'left');
});

test('ходит по всему окну: точка не ближе 160 пикселей, к ней идёт по прямой и приходит', () => {
  const b = { minX: 50, maxX: 950, minY: 0, maxY: 500 };
  const near = pickTarget(500, 250, b, (() => { const seq = [0.5, 0.5, 0.05, 0.05]; let i = 0; return () => seq[Math.min(i++, 3)]; })());
  assert.ok(Math.hypot(near.tx - 500, near.ty - 250) >= 160);
  for (let i = 0; i < 50; i++) {
    const { tx, ty } = pickTarget(500, 250, b, Math.random);
    assert.ok(tx >= 50 && tx <= 950 && ty >= 0 && ty <= 500, 'внутри окна, и по высоте тоже');
  }
  const one = stepToward(0, 0, 300, 400, 100, 1000);
  assert.ok(Math.abs(one.x - 60) < 0.01 && Math.abs(one.y - 80) < 0.01 && !one.arrived, 'шаг 100 пикселей вдоль гипотенузы');
  assert.deepEqual(stepToward(299, 399, 300, 400, 100, 1000), { x: 300, y: 400, arrived: true });
});
