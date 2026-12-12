/**
 * Сиеста живёт в углу окна: на каждое занятие у неё своя картинка (assets/siesta-states/<имя>.webp), без ходьбы.
 * Здесь только чистая логика без DOM: какая картинка под какое лицо, напоминание, событие; чем она занимается, когда
 * нечего делать, и как часто меняет позу.
 */

/** Картинки состояний; «work» — два кадра (перо на бумаге / перо поднято), остальные — по одному. */
export const STATE_FRAMES = {
  work: ['work1', 'work2'],
  think: ['think'], timer: ['timer'],
  search: ['search'], book: ['book'], translate: ['translate'], found: ['found'],
  meal: ['meal'], water: ['water'], move: ['move'], notebook: ['notebook'],
  chat: ['chat'], armchair: ['armchair'], pillow: ['pillow'], game: ['game'],
  pout: ['pout'], offended: ['offended'], error: ['error'], sad: ['sad'],
  bed: ['bed'], manga: ['manga'], back: ['back'], sleep: ['sleep'], floor: ['floor'], floorcoffee: ['floorcoffee'],
  // картинки эмоций (второй набор, промты в «Сиеста — картинки эмоций»): имя картинки = метка чувства в реплике; пока файла нет, берётся картинка из списка FACE_STATES
  laugh: ['laugh'], smug: ['smug'], scared: ['scared'], panic: ['panic'], shy: ['shy'], love: ['love'], approve: ['approve'], stern: ['stern'],
  wink: ['wink'], surprised: ['surprised'], angry: ['angry'], grumpy: ['grumpy'], happy: ['happy'], touched: ['touched'], doubt: ['doubt'], yawn: ['yawn'], beg: ['beg'],
};
export const STATE_NAMES = Object.keys(STATE_FRAMES);
/** Картинки эмоций: их файлов может ещё не быть (тогда показывается запасная картинка из FACE_STATES). */
export const EMOTION_STATES = ['laugh', 'smug', 'scared', 'panic', 'shy', 'love', 'approve', 'stern', 'wink', 'surprised', 'angry', 'grumpy', 'happy', 'touched', 'doubt', 'yawn', 'beg'];

/** Чем она занимается, когда ничего не происходит: время от времени меняет позу. */
export const REST_STATES = ['armchair', 'bed', 'manga', 'back', 'floor', 'floorcoffee', 'pillow', 'game', 'chat', 'book'];
/** Ночью (с 23 до 6) среди дел появляется сон. */
export const NIGHT_STATE = 'sleep';

export const REST_MIN_MS = 4 * 60 * 1000;
export const REST_MAX_MS = 9 * 60 * 1000;

/** Через сколько сменить позу, когда нечем заняться. */
export function restDelayMs(rand = Math.random) {
  return Math.round(REST_MIN_MS + rand() * (REST_MAX_MS - REST_MIN_MS));
}

/** Следующая поза отдыха: не та же самая; ночью (с 23 до 6) может уснуть. */
export function pickRest(prev = null, rand = Math.random, hour = 12) {
  const night = hour >= 23 || hour < 6;
  const pool = [...REST_STATES, ...(night ? [NIGHT_STATE, NIGHT_STATE] : [])].filter(name => name !== prev);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/** Лицо реплики → какие картинки ей подходят (одна наугад, но не та, что уже на экране). */
export const FACE_STATES = {
  normal: ['armchair', 'chat'],
  sleepy: ['sleep', 'back'],
  happy: ['found', 'chat'],
  cold: ['pillow', 'armchair'],
  hungry: ['meal'],
  wink: ['chat', 'game'],
  sad: ['sad'],
  stern: ['offended', 'pout'],
  shy: ['pillow'],
  smug: ['chat', 'game'],
  approve: ['game', 'found'],
  love: ['pillow'],
  pout: ['pout'],
  grumpy: ['offended'],
  scared: ['error'],
  panic: ['error'],
  laugh: ['found', 'chat'],
  surprised: ['error', 'found'],
  angry: ['pout', 'offended'],
  touched: ['pillow', 'found'],
  doubt: ['chat', 'offended'],
  beg: ['pillow', 'sad'],
  yawn: ['sleep', 'back'],
};

/**
 * Картинка под лицо; неизвестное лицо — как «normal». Если есть своя картинка эмоции (её имя = лицо, `have` — имена готовых картинок),
 * показывается она; не та же самая подряд дважды, тогда берётся что-то из запасных.
 */
export function faceState(face, rand = Math.random, prev = null, have = null) {
  if (have?.has?.(face) && STATE_FRAMES[face] && face !== prev) return face;
  const all = (FACE_STATES[face] ?? FACE_STATES.normal).filter(name => !have || have.has(name) || !STATE_FRAMES[name]);
  if (!all.length) return 'armchair';
  const pool = all.filter(name => name !== prev);
  const list = pool.length ? pool : all;
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
}

/** Вид напоминания → его картинка (у напоминаний свои занятия, а не лицо). */
export const KIND_STATES = {
  rest: 'move', meal: 'meal', water: 'water', sleep: 'sleep',
  cold: 'pillow', hot: 'water', rain: 'armchair', snow: 'chat', storm: 'error',
  hello: 'found', cheer: 'found', custom: 'notebook',
};

/** Картинка реплики: явная → по виду напоминания → по лицу. */
export function stateFor({ state, kind, face } = {}, rand = Math.random, prev = null, have = null) {
  if (state && STATE_FRAMES[state]) return state;
  if (kind && KIND_STATES[kind]) return KIND_STATES[kind];
  return faceState(face, rand, prev, have);
}

/** Размер картинки в пикселях экрана: sizeK — настройка «Размер» (1 = 100%). */
export const SPRITE_SCALE = 0.3;
export function spriteSize(entry, sizeK = 1) {
  const k = SPRITE_SCALE * sizeK;
  return { w: Math.round(entry.w * k), h: Math.round(entry.h * k), k };
}

/**
 * Куда ставить кружок для облачка и бумажного комка: по manifest (states.json) считается наибольшая картинка,
 * чтобы рамка не прыгала при смене позы.
 */
export function stageSize(manifest, sizeK = 1) {
  let w = 0;
  let h = 0;
  for (const entry of Object.values(manifest ?? {})) {
    const s = spriteSize(entry, sizeK);
    w = Math.max(w, s.w);
    h = Math.max(h, s.h);
  }
  return { w, h };
}
