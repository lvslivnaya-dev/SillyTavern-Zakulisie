/**
 * The looks of a drawn town: how the streets run, how wide they are, what stands there. What nobody asked for is drawn by lot from
 * the seed, so another seed gives another kind of town; what the wishes say stays. Pure.
 */
export const STYLE_CHOICES = Object.freeze({
  pattern: ['grid', 'organic', 'radial', 'quarters', 'line'],
  streets: ['narrow', 'normal', 'wide'],
  houses: ['small', 'medium', 'large'],
  density: ['sparse', 'normal', 'dense'],
  greenery: ['few', 'normal', 'many'],
  shape: ['round', 'long', 'ragged'],
});
const FLAGS = Object.freeze(['roundabouts', 'straight', 'river', 'wall', 'highrise']);
const NUMBERS = Object.freeze({ rings: [0, 2], roads: [1, 6] });

/** Only what is known and sound; {} when nothing is asked. */
export function cleanStyle(raw) {
  const out = {};
  for (const [key, list] of Object.entries(STYLE_CHOICES)) if (list.includes(raw?.[key])) out[key] = raw[key];
  for (const key of FLAGS) if (typeof raw?.[key] === 'boolean') out[key] = raw[key];
  for (const [key, [low, high]] of Object.entries(NUMBERS)) {
    const value = Number(raw?.[key]);
    if (raw?.[key] !== undefined && raw[key] !== null && raw[key] !== '' && Number.isFinite(value)) out[key] = Math.min(high, Math.max(low, Math.round(value)));
  }
  return out;
}

/** The whole style of a town: the wishes, and a lot drawn for the rest. rng: () → [0, 1). */
export function resolveStyle(asked, size, rng) {
  const pick = (list, weights) => {
    let at = rng() * weights.reduce((sum, weight) => sum + weight, 0);
    return list[weights.findIndex(weight => (at -= weight) < 0)] ?? list[0];
  };
  const village = size === 'village';
  const drawn = {
    pattern: pick(STYLE_CHOICES.pattern, village ? [2, 4, 3, 3, 3] : [3, 3, 3, 2, 1]),
    streets: pick(STYLE_CHOICES.streets, [3, 4, 3]),
    houses: pick(STYLE_CHOICES.houses, [3, 4, 3]),
    density: pick(STYLE_CHOICES.density, [2, 5, 3]),
    greenery: pick(STYLE_CHOICES.greenery, [2, 5, 3]),
    shape: pick(STYLE_CHOICES.shape, [3, 3, 4]),
    rings: village ? 0 : pick([0, 1, 2], [6, 3, 1]),
    roads: village ? pick([2, 3, 4], [3, 4, 2]) : pick([2, 3, 4, 5], [2, 4, 4, 2]),
    roundabouts: !village && rng() < 0.2,
    straight: rng() < 0.3,
    river: rng() < 0.28,
    wall: rng() < 0.12,
    highrise: size === 'city' && rng() < 0.3,
  };
  const told = cleanStyle(asked);
  // a town of towers or of a straight grid has no wall unless one is asked for
  if (told.highrise || told.pattern === 'grid') drawn.wall = false;
  return { ...drawn, ...told };
}

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');

/**
 * The wishes read by their words, without a model → { size?, sea?, lake?, style }.
 * «что-то типа Токио», «маленькие, улицы широкие, круговое движение».
 */
export function wishWords(wish) {
  const text = norm(wish);
  const out = {};
  const style = {};
  const has = pattern => pattern.test(text);
  // a few well-known cities stand for a bundle of looks
  if (has(/токио|осак|сеул|гонконг/)) Object.assign(out, { size: 'city' }), Object.assign(style, { density: 'dense', streets: 'narrow', houses: 'small', highrise: true, river: true, pattern: 'organic' });
  if (has(/нью.?йорк|манхэттен|чикаго/)) Object.assign(out, { size: 'city' }), Object.assign(style, { pattern: 'grid', straight: true, highrise: true, density: 'dense' });
  if (has(/париж|москв/)) Object.assign(out, { size: 'city' }), Object.assign(style, { pattern: 'radial', rings: 2, river: true });
  if (has(/венец|амстердам/)) Object.assign(style, { river: true, streets: 'narrow', density: 'dense', pattern: 'organic' });
  if (has(/средневеков|старинн|крепост/)) Object.assign(style, { pattern: 'organic', streets: 'narrow', wall: true, straight: false, highrise: false });
  if (has(/деревн|сел[оае]($|[^а-я])|поселок|поселк|хутор/)) out.size = 'village';
  else if (has(/мегаполис|большой город|огромный город/)) out.size = 'city';
  else if (has(/район|квартал($|[^а-я])|пригород/)) out.size = 'district';
  else if (has(/город/) && !out.size) out.size = 'city';
  if (has(/мор[еяю]($|[^а-я])|морск|побережь|приморск|портов/)) out.sea = has(/на севере|северн/) ? 'north' : has(/на юге|южн/) ? 'south' : has(/на западе|западн/) ? 'west' : 'east';
  if (has(/без моря/)) out.sea = '';
  if (has(/озер/)) out.lake = !has(/без озера/);
  if (has(/(^|[^а-я])(река|реки|реке|рекой|реку)($|[^а-я])|канал/)) style.river = !has(/без рек/);
  if (has(/узк/)) style.streets = 'narrow';
  if (has(/широк|проспект/)) style.streets = 'wide';
  if (has(/маленьк|небольш|низк(ие|ими) дом/)) style.houses = 'small';
  if (has(/крупн|больш(ие|ими) (дом|здан)|особняк/)) style.houses = 'large';
  if (has(/плотн|тесн|людн|многолюд|шумн/)) style.density = 'dense';
  if (has(/редк|простор|тих|малолюд/)) style.density = 'sparse';
  if (has(/зелен|парк|сад[ыаов]|лесист/)) style.greenery = 'many';
  if (has(/без парков|без зелени|бетон|пустынн/)) style.greenery = 'few';
  if (has(/кругов|круговое|по кругу/)) { style.roundabouts = true; if (!style.rings) style.rings = 1; }
  if (has(/кольц/)) style.rings = has(/кольца|двумя кольц|два кольц/) ? 2 : 1;
  if (has(/сетк|прямоугольн|клетк|квадратн|американск/)) style.pattern = 'grid';
  if (has(/кривы|извилист|хаотичн|запутан/)) { style.pattern = 'organic'; style.straight = false; }
  if (has(/радиальн|от центра|лучами|звезд/)) style.pattern = 'radial';
  if (has(/вдоль дорог|одна улица|одной улиц|вытянут/)) { style.pattern = 'line'; style.shape = 'long'; }
  if (has(/разбросан|отдельные кварталы|несколько поселк/)) style.pattern = 'quarters';
  if (has(/прямые/)) style.straight = true;
  if (has(/стен(а|ой|ами|ы)($|[^а-я])|за стеной/)) style.wall = !has(/без стен/);
  if (has(/высотк|небоскреб|многоэтажк|многоэтажн/)) style.highrise = true;
  if (has(/без высоток|малоэтажн|одноэтажн/)) style.highrise = false;
  return { ...out, style: cleanStyle(style) };
}

const WORDS = Object.freeze({
  pattern: { grid: 'кварталы по прямоугольной сетке', organic: 'улицы кривые, без порядка', radial: 'улицы лучами и кольцами от центра', quarters: 'несколько отдельных кварталов', line: 'вытянут вдоль главной улицы' },
  streets: { narrow: 'улицы узкие', normal: '', wide: 'улицы широкие' },
  houses: { small: 'дома мелкие', medium: '', large: 'дома крупные' },
  density: { sparse: 'застроено редко', normal: '', dense: 'застроено плотно' },
  greenery: { few: 'зелени мало', normal: '', many: 'много зелени' },
});

/** The looks in words, for the model. */
export function styleWords(style) {
  return [...Object.keys(WORDS).map(key => WORDS[key][style[key]]),
    style.roundabouts ? 'в центре круговое движение' : '', style.rings ? 'есть кольцевая дорога' : '', style.river ? 'через него течёт река' : '',
    style.wall ? 'обнесён стеной' : '', style.highrise ? 'в центре высотки' : ''].filter(Boolean).join(', ');
}
