/**
 * How a pin of a map looks: a sign and a colour. By itself it follows the record (a capital is a star, cities and villages differ in colour);
 * the person may choose for a whole kind (map.looks[kind]) and for one pin (pin.color, pin.mark), the pin's own choice being the last word.
 * A picture is not the theme of the tavern: these colours are its own, like the colours of a drawn town.
 * Pure: no DOM, no SillyTavern.
 */
export const PIN_COLORS = Object.freeze({
  red: ['красный', '#e2483d'], orange: ['оранжевый', '#f28c28'], gold: ['золотой', '#ffd23f'], green: ['зелёный', '#57b846'],
  teal: ['бирюзовый', '#2bc4b6'], blue: ['синий', '#3f7fe8'], violet: ['фиолетовый', '#9b6cf0'], pink: ['розовый', '#ee7ab8'],
  brown: ['коричневый', '#a8703f'], white: ['белый', '#f4f1e8'], black: ['чёрный', '#2b2530'],
});
export const PIN_MARKS = Object.freeze({ dot: '● кружок', star: '★ звезда', square: '■ квадрат', diamond: '◆ ромб', triangle: '▲ треугольник', ring: '◎ кольцо' });

/** The look of a kind while nothing is chosen; a kind that is not here keeps the colour of the theme. */
const DEFAULTS = Object.freeze({
  capital: { mark: 'star', color: 'gold' }, city: { mark: 'dot', color: 'red' }, village: { mark: 'dot', color: 'green' },
  object: { mark: 'triangle', color: 'teal' }, room: { mark: 'diamond', color: 'violet' }, district: { mark: 'square', color: 'orange' },
  region: { mark: 'square', color: 'violet' }, country: { mark: 'square', color: 'violet' }, continent: { mark: 'square', color: 'violet' },
});
const CAPITAL = /^столица$/i;

/** 'capital' for a city tagged «столица», else the type of the record. */
export function kindOfPin(entry) {
  return entry?.type === 'city' && (entry.tags ?? []).some(tag => CAPITAL.test(String(tag).trim())) ? 'capital' : String(entry?.type ?? '');
}

/** A picture of one's own for a sign: a stored file of the tavern or a link. Nothing else (no data: URL in the data file). */
export const isMarkImage = value => typeof value === 'string' && value.length <= 600 && /^(https?:\/\/|\/?user\/)[^"'<>\\]+$/i.test(value);

/** Only a colour and a sign from the lists and a picture: { color?, mark?, image? } or null. */
export function cleanLook(raw) {
  const look = {
    ...(Object.hasOwn(PIN_COLORS, raw?.color ?? '') ? { color: raw.color } : {}),
    ...(Object.hasOwn(PIN_MARKS, raw?.mark ?? '') ? { mark: raw.mark } : {}),
    ...(isMarkImage(raw?.image) ? { image: raw.image } : {}),
  };
  return Object.keys(look).length ? look : null;
}

/** map.looks as it may be kept: { kind: { color?, mark? } } or null. */
export function cleanLooks(raw) {
  const looks = Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(0, 60)
    .map(([kind, look]) => [String(kind).slice(0, 40), cleanLook(look)]).filter(([kind, look]) => kind && look);
  return looks.length ? Object.fromEntries(looks) : null;
}

/** → { mark, color } (color '' means the colour of the theme). */
export function pinLook(map, pin, entry) {
  const kind = kindOfPin(entry);
  return { mark: 'dot', color: '', ...DEFAULTS[kind], ...cleanLook(map?.looks?.[kind]), ...cleanLook(pin) };
}

function changed(data, mapId) {
  const next = JSON.parse(JSON.stringify(data));
  const map = next.maps.find(item => item.id === mapId);
  if (!map) throw new RangeError('Карта не найдена');
  return { next, map };
}
/** The old choice with the new one over it; an empty value takes that part of the choice back. */
const merged = (old, choice) => cleanLook({ ...old, ...choice });

export function setPinLook(data, mapId, entryId, choice) {
  const { next, map } = changed(data, mapId);
  const pin = map.pins.find(item => item.entryId === entryId);
  if (!pin) throw new RangeError('Булавки нет на карте');
  const look = merged({ color: pin.color, mark: pin.mark, image: pin.image }, choice);
  delete pin.color; delete pin.mark; delete pin.image;
  Object.assign(pin, look);
  return { data: next, map };
}

export function setKindLook(data, mapId, kind, choice) {
  const { next, map } = changed(data, mapId);
  const looks = cleanLooks({ ...map.looks, [kind]: merged(map.looks?.[kind], choice) });
  if (looks) map.looks = looks; else delete map.looks;
  return { data: next, map };
}

/** The outline of a sign around (x, y), `r` the radius of the round one: an SVG path. */
export function markPath(mark, x, y, r) {
  const n = value => Math.round(value * 100) / 100;
  const poly = points => `M${points.map(([px, py]) => `${n(px)} ${n(py)}`).join('L')}Z`;
  const corners = (count, radius, inner = radius) => Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const far = i % 2 ? inner : radius;
    return [x + far * Math.cos(angle), y + far * Math.sin(angle)];
  });
  if (mark === 'star') return poly(corners(10, r * 1.6, r * 0.7));
  if (mark === 'square') return poly([[x - r * 0.85, y - r * 0.85], [x + r * 0.85, y - r * 0.85], [x + r * 0.85, y + r * 0.85], [x - r * 0.85, y + r * 0.85]]);
  if (mark === 'diamond') return poly(corners(4, r * 1.25));
  if (mark === 'triangle') return poly([[x, y - r * 1.15], [x + r * 1.1, y + r * 0.8], [x - r * 1.1, y + r * 0.8]]);
  const circle = radius => `M${n(x - radius)} ${n(y)}A${n(radius)} ${n(radius)} 0 1 0 ${n(x + radius)} ${n(y)}A${n(radius)} ${n(radius)} 0 1 0 ${n(x - radius)} ${n(y)}Z`;
  // a ring: the second circle is cut out by the even-odd rule
  return mark === 'ring' ? `${circle(r)}${circle(r * 0.45)}` : circle(r);
}
