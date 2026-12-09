/**
 * Жизнь Сиесты на экране: чем она занята, когда нечего сказать. Чистая логика, без DOM.
 * Она всегда на экране и ходит по всей ширине окна: сидит (чаще спокойно, иногда шевелит ушками), гуляет, изредка скучает лёжа.
 * Листы с ходьбой (17, 18, 19, 28, 29, 30) нарисованы лицом вправо: когда она идёт влево, картинка отражается.
 * В листе 3–4 кадра; порядок и паузы покоя — FRAME_PLANS, ходьба — по кругу, переходы — один раз.
 */
export const FRAME_MS = 280;
/** Ходьба: лист 48 (новый стиль), запасной — 17. Скорость — WALK_SPEED, чтобы ноги не скользили. */
// 12-08: ходьба 59 — из видео, полный шаг обеими ногами, 16 кадров. Скорость = сколько ступня на полу уезжает назад:
// ≈178 px атласа за цикл × SCALE 0.75 / (16 × 90 мс) ≈ 93 px/с — ноги не скользят
const WALK = { anims: ['59', '48', '17'], prefer: true, play: 'loop', sec: [60, 90], speed: 93, frameMs: 90, flipLeft: true };
/**
 * Занятия. Каждое — один шаг или цепочка `steps`, где позы перетекают одна в другую (дошла → села, полистала → уснула).
 * sec: сколько секунд длится шаг; play: 'pingpong' (по умолчанию) | 'loop' (по кругу) | 'once' (один раз, потом замирает
 * на последнем кадре на hold секунд); speed: пикселей в секунду при размере 100%; frameMs: длительность кадра;
 * calm: покой между движениями вдвое дольше; anims: один лист из нескольких, наугад;
 * weight: как часто выпадает само (0 — только по событию).
 */
export const BEHAVIORS = Object.freeze({
  sit: { anims: ['46', '52'], sec: [20, 40], calm: true, weight: 6 },
  stand: { anims: ['47', '53', '25', '36', '22', '32', '35'], sec: [8, 16], calm: true, weight: 2 },
  walk: { weight: 2, steps: [WALK] },
  walkSit: { weight: 1, steps: [WALK, { anim: '28', play: 'once', hold: [10, 20], frameMs: 300, flipLeft: true }] },
  walkPoke: { weight: 1, steps: [WALK, { anim: '18', play: 'once', hold: [3, 6], frameMs: 300, flipLeft: true }, { anim: '35', sec: [3, 5] }] },
  walkTrip: { weight: 0.5, steps: [WALK, { anim: '19', play: 'once', hold: [2, 4], frameMs: 260, flipLeft: true }, { anims: ['33', '3.1'], sec: [4, 7] }] },
  walkDizzy: { weight: 0.5, steps: [WALK, { anim: '29', play: 'once', hold: [3, 5], frameMs: 260, flipLeft: true }, { anim: '35', sec: [3, 5] }] },
  bored: { weight: 1, steps: [WALK, { anim: '30', play: 'once', hold: [15, 25], frameMs: 340, flipLeft: true }] },
  cozy: { weight: 1, steps: [{ anim: '02', sec: [15, 25] }, { anim: '03', sec: [20, 35], calm: true }] },
  manga: { weight: 1, steps: [{ anim: '06', sec: [10, 16] }, { anim: '07', sec: [8, 12] }, { anim: '05', sec: [8, 12] }, { anim: '09', sec: [12, 20] }] },
  coffee: { weight: 1, steps: [{ anim: '01', sec: [15, 25], calm: true }, { anim: '08', sec: [15, 25] }] },
  chips: { weight: 0.7, steps: [{ anim: '04', sec: [12, 20] }] },
  money: { weight: 0.5, steps: [{ anim: '39', sec: [10, 16] }] },
  write: { weight: 1, steps: [{ anim: '10', sec: [25, 45] }, { anim: '11', sec: [3, 5] }, { anim: '10', sec: [15, 30] }, { anim: '12', sec: [10, 18] }] },
  books: { weight: 1, steps: [{ anims: ['26', '26b'], play: 'once', hold: [1, 2] },{ anim: '15', sec: [15, 25], calm: true }] },
  diary: { weight: 0.7, steps: [{ anim: '27', sec: [12, 20] }] },
  // ткнули мышкой: смущается, медленно; лист — по позе, в которой её застали (стоя, в кресле, на коленях, за столом)
  touch: { weight: 0, steps: [{ anims: ['23', '24', '21', '54', '55'], sec: [4, 6], frameMs: 420 }] },
});

/**
 * Станции — позы покоя, между которыми она переходит не рывком, а переходными листами (просьба Ани 12-08: сплошная анимация).
 * Каждый лист начинается и кончается на своей станции. Проект: «Сиеста — плавность, проект» в Документах Закулисья.
 */
const STATIONS = {
  stand: ['47', '53', '24', '25', '33', '34', '36', '3.1', '3.2', '14', '15', '16', '27', '8.2', '26', '26b'],
  arms: ['13', '22', '32'],             // руки сложены на груди
  hands: ['20', '23', '35'],            // ладошки у груди
  side: ['59', '48', '17'],                   // стоит боком, идёт
  kneel: ['46', '52', '54', '1.1', '1.2', '1.3'],
  chair: ['01', '04', '08', '21', '31', '39'],
  blanket: ['02', '03'],
  pajama: ['05', '06', '07', '09'],
  desk: ['10', '11', '12', '55'],
  back: ['37'],
};
export const ANIM_POSE = Object.freeze(Object.fromEntries(Object.entries(STATIONS).flatMap(([pose, list]) => list.map(anim => [anim, pose]))));
/**
 * Переходы: лист from → to. back: false — назад не играется (с пола после падения только встают).
 * flipLeft — нарисован боком вправо, при ходьбе влево отражается. ms — длительность кадра.
 */
export const TRANSITIONS = Object.freeze([
  { anim: '40', from: 'kneel', to: 'stand' },
  { anim: '41', from: 'stand', to: 'side', flipLeft: true, ms: 230 },
  { anim: '43', from: 'stand', to: 'chair' },
  { anim: '44', from: 'stand', to: 'desk' },
  { anim: '50', from: 'stand', to: 'arms', ms: 220 },
  { anim: '51', from: 'stand', to: 'hands', ms: 220 },
  { anim: '56', from: 'kneel', to: 'back' },
  { anim: '57', from: 'chair', to: 'blanket' },
  { anim: '58', from: 'chair', to: 'pajama' },
  { anim: '45', from: 'fallen', to: 'stand', back: false, flipLeft: true, ms: 320 },
  // разовые шаги прогулки тоже переходы: после них она там, где кончила, и обратно идёт этим же листом задом наперёд
  { anim: '28', from: 'side', to: 'floorside', flipLeft: true },
  { anim: '30', from: 'side', to: 'belly', flipLeft: true },
  { anim: '18', from: 'side', to: 'squat', flipLeft: true },
  { anim: '19', from: 'side', to: 'fallen', back: false, flipLeft: true },
  { anim: '29', from: 'side', to: 'fallen', back: false, flipLeft: true },
]);
export const TRANSIT_MS = 270;
const transit = anim => TRANSITIONS.find(t => t.anim === anim);

/** На какой станции лист начинается (переход — на своей from). */
export const poseStart = anim => ANIM_POSE[anim] ?? transit(anim)?.from ?? null;
/** На какой станции лист кончается (переход — на своей to). */
export const poseEnd = anim => ANIM_POSE[anim] ?? transit(anim)?.to ?? null;

/**
 * Путь между станциями: [{ anim, reverse, to, ms, flipLeft }] по нарисованным переходам (atlas), самый короткий.
 * Та же станция → []; пути нет (или неизвестная станция) → null: тогда смена позы просто перетекает.
 */
export function routeTo(from, to, atlas = null) {
  if (!from || !to) return null;
  if (from === to) return [];
  const edges = [];
  for (const t of TRANSITIONS) {
    if (atlas && !atlas[t.anim]) continue;
    const base = { anim: t.anim, ms: t.ms ?? TRANSIT_MS, flipLeft: Boolean(t.flipLeft) };
    edges.push({ ...base, from: t.from, to: t.to, reverse: false });
    if (t.back !== false) edges.push({ ...base, from: t.to, to: t.from, reverse: true });
  }
  const seen = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    if (at === to) break;
    for (const edge of edges) {
      if (edge.from !== at || seen.has(edge.to)) continue;
      seen.set(edge.to, edge);
      queue.push(edge.to);
    }
  }
  if (!seen.has(to)) return null;
  const path = [];
  for (let at = to; seen.get(at); at = seen.get(at).from) {
    const { from: _from, ...step } = seen.get(at);
    path.unshift(step);
  }
  return path;
}

/** Из списка листов — те, что на станции pose (если такие есть), иначе весь список. */
export const atPose = (list, pose) => {
  const here = pose ? list.filter(anim => ANIM_POSE[anim] === pose) : [];
  return here.length ? here : list;
};

/**
 * Длительность кадра с разгоном и торможением: у разового листа (переход, села, упала) крайние кадры дольше,
 * средние быстрее. i — номер кадра в цикле, n — длина цикла.
 */
export const easedMs = (ms, i, n, play) => {
  if (play !== 'once' || n < 3) return ms;
  return Math.round(ms * (i === 0 || i === n - 1 ? 1.5 : 0.8));
};

/** Длительность кадра у анимаций, которые должны идти медленнее обычных (сонные, спокойные). */
export const SLOW_FRAMES = Object.freeze({ '09': 400, '12': 420, '25': 380, '03': 360 });
export const animFrameMs = anim => SLOW_FRAMES[anim] ?? FRAME_MS;

/**
 * Порядок кадров по смыслу (номера кадров листа с нуля), а не как они шли на листе. Просьба Ани 12-08: она не должна
 * всё время что-то изображать — между движениями стоит в покое.
 * rest — кадр покоя; seqs — варианты движения (выбирается наугад), после каждого она возвращается в покой;
 * intro — один раз в начале (уснула, испугалась); pause — сколько секунд стоит в покое между движениями.
 */
export const FRAME_PLANS = Object.freeze({
  '1.1': { rest: 0, seqs: [[1, 2, 1]], pause: [4, 9] },                 // ушки поднимаются
  '1.2': { rest: 0, seqs: [[1, 2, 1]], pause: [4, 9] },
  '1.3': { rest: 0, seqs: [[2]], pause: [3, 7] },                       // моргнула
  '01': { rest: 0, seqs: [[1, 2, 3, 2, 1]], pause: [4, 9] },            // отпила кофе
  '02': { rest: 0, seqs: [[2, 1, 3]], pause: [4, 8] },                  // поднесла кружку, отпила, довольна
  '03': { rest: 0, seqs: [[1], [2, 3, 2]], pause: [5, 10] },            // моргнула или зарумянилась
  '3.1': { rest: 0, seqs: [[1, 2, 1]], pause: [2, 4] },
  '3.2': { rest: 0, seqs: [[1, 2, 1]], pause: [1, 2] },
  '04': { intro: [0], rest: 1, seqs: [[2], [3]], pause: [1.5, 3] },     // показала пачку, потом хрустит
  '05': { rest: 0, seqs: [[1, 2, 1], [3]], pause: [3, 6] },
  '06': { rest: 0, seqs: [[1], [2, 3, 2]], pause: [3, 6] },
  '07': { rest: 0, seqs: [[1, 2, 3, 2, 1]], pause: [3, 6] },            // краснеет всё сильнее
  '08': { rest: 0, seqs: [[1], [3, 2]], pause: [2, 5] },                // красит ноготь, сушит
  '8.2': { rest: 0, seqs: [[1, 2, 1]], pause: [1, 3] },
  '09': { intro: [0, 1, 2], rest: 3, seqs: [[2]], pause: [5, 10] },     // засыпает в кресле
  '10': { rest: 0, seqs: [[1, 2, 3, 2, 1]], pause: [0.5, 2] },          // пишет
  '11': { rest: 0, seqs: [[1, 2, 3, 2, 3]], pause: [0.3, 1] },          // вспылила за столом
  '12': { intro: [0, 1, 2], rest: 3, seqs: [[2]], pause: [4, 8] },      // уснула за столом
  '13': { intro: [0], rest: 1, seqs: [[2, 3, 2]], pause: [1, 3] },      // топает ножкой
  '14': { rest: 0, seqs: [[1, 2, 3]], pause: [1, 3] },
  '15': { rest: 0, seqs: [[2], [1, 3, 1]], pause: [4, 9] },             // перелистнула или улыбнулась
  '16': { rest: 0, seqs: [[1, 2, 3]], pause: [2, 5] },
  '20': { rest: 0, seqs: [[1, 2, 3, 2, 1]], pause: [2, 4] },
  '21': { rest: 0, seqs: [[1], [2, 3, 2]], pause: [3, 7] },
  '22': { rest: 0, seqs: [[3], [1, 2, 1]], pause: [3, 7] },
  '23': { intro: [3, 0], rest: 1, seqs: [[2]], pause: [1.5, 3] },        // ткнули: глянула, зажмурилась, покраснела
  '24': { intro: [1], rest: 2, seqs: [[0]], pause: [1.5, 3] },           // ойкнула и засмущалась (без злого зажмуривания)
  '25': { rest: 0, seqs: [[1, 2, 3]], pause: [3, 7] },                  // трёт глаза, зевает
  '27': { rest: 0, seqs: [[1, 2, 1], [3]], pause: [2, 5] },             // пишет в дневник, задумалась
  '31': { rest: 0, seqs: [[1, 2, 3]], pause: [3, 6] },                  // урчит живот, мечтает о еде
  '32': { intro: [0], rest: 1, seqs: [[2], [2, 3, 2]], pause: [3, 7] },
  '33': { rest: 1, seqs: [[2], [0, 3, 0]], pause: [2, 4] },
  '34': { intro: [0, 1], rest: 2, seqs: [[3]], pause: [1, 2] },         // испугалась и побледнела
  '35': { rest: 0, seqs: [[1, 2, 3]], pause: [2, 5] },                  // задумалась о печеньке
  '36': { rest: 0, seqs: [[1, 2], [3]], pause: [3, 7] },
  '37': { rest: 0, seqs: [[1, 2, 3, 2, 1]], pause: [3, 7] },
  '39': { intro: [0], rest: 1, seqs: [[2], [3]], pause: [2, 4] },       // обнимает деньги
  '46': { rest: 0, seqs: [[1, 2, 3]], pause: [3, 7] },                  // мягко моргает на коленях
  '47': { rest: 0, seqs: [[1, 2, 3]], pause: [3, 7] },                  // мягко моргает стоя
  '52': { rest: 0, seqs: [[1]], pause: [4, 9] },                        // ушки (кадры 3–4 не взяты)
  '53': { rest: 0, seqs: [[1], [2], [3]], pause: [3, 7] },              // переминается, ушки
  '54': { intro: [0, 1, 2], rest: 3, seqs: [[2]], pause: [2, 4] },      // ткнули на коленях
  '55': { intro: [1, 2], rest: 3, seqs: [[2]], pause: [2, 4] },         // ткнули за столом
});

/**
 * План кадров листа из n кадров. loop — по кругу без пауз (ходьба); once — все кадры по порядку, замирает на последнем;
 * лист без своего плана — туда-обратно от первого кадра и пауза в покое на первом.
 * → { intro, seqs, rest, pause }
 */
export function framePlan(anim, n, play = 'pingpong', reverse = false) {
  const all = Array.from({ length: n }, (_, i) => i);
  if (reverse) all.reverse();   // переход задом наперёд: встала → села, повернулась → остановилась
  if (play === 'loop') return { intro: [], seqs: [all], rest: null, pause: [0, 0] };
  if (play === 'once') return { intro: [], seqs: [all], rest: all[n - 1], pause: [0, 0] };
  const plan = FRAME_PLANS[anim];
  if (!plan) return { intro: [], seqs: [n > 1 ? [...all.slice(1), ...all.slice(1, -1).reverse()] : [0]], rest: 0, pause: [3, 7] };
  const fit = list => list.filter(i => i < n);
  const rest = plan.rest < n ? plan.rest : 0;
  const seqs = plan.seqs.map(fit).filter(list => list.length);
  return { intro: fit(plan.intro ?? []), seqs: seqs.length ? seqs : [[rest]], rest, pause: plan.pause ?? [3, 7] };
}

/** Сколько миллисекунд стоять в покое между движениями; calm — спокойное занятие, покой вдвое дольше. */
export const restMs = (plan, rand = Math.random, calm = false) => (plan.rest == null ? 0 : rangeMs(plan.pause, rand) * (calm ? 2 : 1));

const stepAnims = step => step.anims ?? [step.anim];
const itemSteps = item => item.steps ?? [item];

/** Все листы, которые могут понадобиться занятиям (для предзагрузки). */
export const behaviorAnims = () => [...new Set(Object.values(BEHAVIORS).flatMap(item => itemSteps(item).flatMap(stepAnims)))];

/** Шаг n занятия (или само занятие без цепочки); нет такого шага → null. */
export function behaviorStep(id, n = 0) {
  const item = BEHAVIORS[id] ?? BEHAVIORS.sit;
  if (!item.steps) return n === 0 ? item : null;
  const step = item.steps[n];
  return step ? { ...step } : null;
}

/** Все ли листы занятия есть в атласе (лист не дорисован — занятие не выпадает). */
export function behaviorReady(id, atlas) {
  const item = BEHAVIORS[id];
  if (!item) return false;
  return itemSteps(item).every(step => stepAnims(step).some(anim => atlas?.[anim]));
}

/** Следующее занятие: после любого другого садится; посидев — выбирает наугад по весу из тех, что нарисованы. */
export function pickBehavior(prev, rand = Math.random, atlas = null) {
  if (prev !== 'sit') return 'sit';
  const options = Object.entries(BEHAVIORS).filter(([id, item]) => item.weight > 0 && (!atlas || behaviorReady(id, atlas)));
  const total = options.reduce((sum, [, item]) => sum + item.weight, 0);
  let roll = rand() * total;
  for (const [id, item] of options) { roll -= item.weight; if (roll < 0) return id; }
  return options.at(-1)[0];
}


/**
 * Анимация шага (если листов несколько — наугад; atlas: только из нарисованных; prefer — первый нарисованный по порядку).
 * pose — где она сейчас: сначала берутся листы этой станции, чтобы лишний раз не вставать и не садиться.
 */
export function behaviorAnim(id, rand = Math.random, n = 0, atlas = null, pose = null) {
  const item = behaviorStep(id, n) ?? BEHAVIORS.sit;
  const all = stepAnims(item);
  const list = atlas ? all.filter(anim => atlas[anim]) : all;
  if (item.prefer && list.length) return list[0];
  const pool = atPose(list.length ? list : all, pose);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

const rangeMs = ([from, to], rand) => Math.round((from + rand() * (to - from)) * 1000);

/** Сколько миллисекунд длится шаг; для «один раз» — 0 (он кончается сам). */
export function behaviorMs(id, rand = Math.random, n = 0) {
  const item = behaviorStep(id, n) ?? BEHAVIORS.sit;
  if (item.play === 'once') return 0;
  return rangeMs(item.sec ?? [6, 12], rand);
}

/** Сколько она замирает на последнем кадре после разового шага (0 — сразу дальше). */
export function behaviorHoldMs(id, rand = Math.random, n = 0) {
  const item = behaviorStep(id, n);
  return item?.play === 'once' && item.hold ? rangeMs(item.hold, rand) : 0;
}

/** Куда пойти: случайная точка окна не ближе 160 пикселей от неё. b = { minX, maxX, minY, maxY } (Y — высота пола над нижним краем окна). */
export function pickTarget(x, y, b, rand = Math.random) {
  let tx = x; let ty = y;
  for (let i = 0; i < 6; i++) {
    tx = b.minX + rand() * Math.max(0, b.maxX - b.minX);
    ty = b.minY + rand() * Math.max(0, b.maxY - b.minY);
    if (Math.hypot(tx - x, ty - y) >= 160) break;
  }
  return { tx, ty };
}

/** Шаг к точке за ms миллисекунд при скорости speed (пикселей в секунду). → { x, y, arrived } */
export function stepToward(x, y, tx, ty, speed, ms) {
  const dist = Math.hypot(tx - x, ty - y);
  const step = speed * ms / 1000;
  if (dist <= step || dist < 1) return { x: tx, y: ty, arrived: true };
  return { x: x + (tx - x) / dist * step, y: y + (ty - y) / dist * step, arrived: false };
}

/** Куда идти: знак (−1 влево, 1 вправо); у края поворачивает от него. */
export function pickDirection(x, min, max, rand = Math.random) {
  if (x <= min + 30) return 1;
  if (x >= max - 30) return -1;
  return rand() < 0.5 ? -1 : 1;
}

/** Шаг по горизонтали за ms миллисекунд; у границы разворачивается. → { x, dir } */
export function stepX(x, dir, speed, ms, min, max) {
  let next = x + dir * speed * ms / 1000;
  let turned = dir;
  if (next < min) { next = min; turned = 1; }
  if (next > max) { next = max; turned = -1; }
  return { x: next, dir: turned };
}

/** С какой стороны облачко: от левой половины экрана вправо, от правой влево. */
export const bubbleSide = (x, width) => (x < width / 2 ? 'right' : 'left');
