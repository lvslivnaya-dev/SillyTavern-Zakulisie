/**
 * Building a town map: the helper model invents the names and the small places (and says where the cards that already exist stand),
 * a real place is fetched from OpenStreetMap, an invented one is drawn from a seed; the drawing becomes an ordinary picture.
 * Only the name of the real place (and then its square) goes to the map services. Nothing is saved here.
 */
import { CITY_STYLES, generateCity } from '../core/city-gen.js';
import { boxAround, drawOsm, overpassQuery, pixelsOf, placeOnMap } from '../core/osm-map.js';
import { parseModelObject, requestStructured } from './analyzer.js';

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const PLACE_SECTIONS = Object.freeze([['look', 'Внешний вид'], ['plan', 'Планировка'], ['inside', 'Что внутри'], ['people', 'Кто здесь'], ['air', 'Атмосфера, звуки и запахи']]);

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const prose = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const objectOf = raw => (typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw));
const names = (list, max) => (Array.isArray(list) ? list : []).map(item => clip(item, 60)).filter(Boolean).slice(0, max);
const hintOf = item => ({
  ...(['center', 'middle', 'edge'].includes(item?.zone) ? { zone: item.zone } : {}),
  ...(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(item?.dir) ? { dir: item.dir } : {}),
  ...(['sea', 'river'].includes(item?.water) ? { water: item.water } : {}),
});

const SYSTEM = `You prepare a town map for a roleplay encyclopedia. Write everything in Russian. You get the world, the town, the wishes and the places that already have cards.
The world decides the era, the technology and the kind of shops: keep to what it says, and never add what it says does not exist. When it says nothing about the era, a real town is the present day of that real town; never put medieval or fantasy trades (smithy, herbalist, candle maker, tannery) into a modern town.
Output ONLY valid JSON:
{"roads":["улица …"],"districts":["…"],"existing":[{"n":1,"zone":"middle","dir":"w","water":""}],"places":[{"name":"Аптека Мори","zone":"middle","dir":"","water":"","essence":"…","look":"…","plan":"…","inside":"…","people":"…","air":"…"}],"translations":["…"]}
- roads: 12 street names fitting the world (only when asked for street names). districts: 4 district names, one or two words.
- existing: for EVERY existing place, where it stands by its description. zone: "center", "middle" or "edge"; dir: "n","ne","e","se","s","sw","w","nw" or ""; water: "sea", "river" or "".
- places: exactly the asked number of small places that THIS story needs, none of which repeats an existing one. Read the genre from the world, the wishes, its organizations and the existing places: where these people work, make money, meet, hide, get patched up and rest (for a crime story: a hostess club, a gambling den, a pawnshop, a port warehouse, a quiet doctor, a front business; for a school story: quite other places). At most one or two plain everyday places; no hobby or tourist spots the story has no use for. name: its proper name with a plain word of what it is. essence: one sentence. look, plan, inside: 1-2 concrete sentences each (plan: which room leads where). people: who is there and when. air: light, sounds, smells. Do not invent ties to the main characters.
- area (in "existing", only for a real town): the real district, ward or neighbourhood of that town which the card names or clearly means, written as its own name ("Minato", "Roppongi"); "" when the card says nothing about it.
- translations: only when a numbered list of real street names is given: their Russian forms in the same order (transliterate proper names, translate the word "street" and the like).`;

export function parseIdea(raw, { existing = 0, places = 0, streets = 0 } = {}) {
  const data = objectOf(raw);
  const hints = Array.from({ length: existing }, () => ({}));
  for (const item of Array.isArray(data.existing) ? data.existing : []) {
    const index = Math.round(Number(item?.n)) - 1;
    if (index >= 0 && index < existing) hints[index] = { ...hintOf(item), ...(clip(item?.area, 80) ? { area: clip(item.area, 80) } : {}) };
  }
  const made = (Array.isArray(data.places) ? data.places : []).map(item => ({
    name: clip(item?.name, 100), ...hintOf(item), essence: prose(item?.essence, 600),
    sections: PLACE_SECTIONS.map(([key, title]) => ({ title, text: prose(item?.[key], 1500) })).filter(section => section.text),
  })).filter(item => item.name && (item.essence || item.sections.length)).slice(0, places);
  if (places && !made.length) throw new SyntaxError('Модель не придумала ни одного места.');
  const translations = Array.from({ length: streets }, (unused, i) => clip(data.translations?.[i], 80));
  if (streets && !translations.some(Boolean)) throw new SyntaxError('Модель не перевела названия улиц.');
  return { roads: names(data.roads, 14), districts: names(data.districts, 6), existing: hints, places: made, translations };
}

export async function askCity(context, { world, town, cast = '', setting = '', wish, existing, count, wantNames, streets = [] }) {
  const user = [
    `World: ${clip(world.name, 120)}\n${prose(world.text, 9000)}`,
    `Town: ${clip(town.name, 120)}\n${prose(town.text, 2500)}`,
    setting,
    cast ? `Organizations of this world:\n${prose(cast, 3000)}` : '',
    wish ? `Wishes: ${clip(wish, 1000)}` : '',
    existing.length ? `Existing places:\n${existing.map((place, i) => `${i + 1}. ${clip(place.name, 120)}: ${clip(place.text, 400) || '(no description)'}`).join('\n')}` : 'Existing places: none.',
    `New places to invent: ${count}. ${wantNames ? 'Street names and district names: needed.' : 'Street and district names: not needed, send empty lists.'}`,
    streets.length ? `Real street names to give in Russian:\n${streets.map((name, i) => `${i + 1}. ${clip(name, 80)}`).join('\n')}` : '',
    'Return JSON only.',
  ].filter(Boolean).join('\n\n');
  return requestStructured(context, { prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], trimNames: false, busyLabel: 'карта города: придумываю…' },
    raw => parseIdea(raw, { existing: existing.length, places: count, streets: streets.length }));
}

/** A map service is often busy for a moment: three tries, then a plain message. */
async function ask(fetchImpl, url, options, wait) {
  let last = '';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, wait * attempt));
    try {
      // the tavern tells other sites nothing about where a request comes from; the map services ask for it
      const response = await fetchImpl(url, { ...options, referrerPolicy: 'origin' });
      if (response.ok) return await response.json();
      last = `HTTP ${response.status}`;
      if (response.status < 429) break;
    } catch (error) {
      last = error?.message ?? String(error);
    }
  }
  throw new Error(`Сервис карт не ответил (${last}). Это бывает, когда он занят: попробуйте ещё раз через минуту.`);
}

export async function findPlace(query, { fetchImpl = fetch, wait = 2500 } = {}) {
  const found = await ask(fetchImpl, `${NOMINATIM}?format=jsonv2&limit=1&accept-language=ru&q=${encodeURIComponent(query)}`, {}, wait);
  const first = Array.isArray(found) ? found[0] : null;
  const lat = Number(first?.lat);
  const lon = Number(first?.lon);
  if (!first || !Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error(`Место «${query}» не нашлось. Напишите подробнее: «Роппонги, Токио, Япония».`);
  return { lat, lon, label: String(first.display_name ?? query) };
}

export async function fetchOsm(box, { fetchImpl = fetch, wait = 2500 } = {}) {
  const data = await ask(fetchImpl, OVERPASS, { method: 'POST', body: new URLSearchParams({ data: overpassQuery(box) }) }, wait);
  return data.elements ?? [];
}

/** The districts the cards name → where they are. The one most cards name (then the fullest card) comes first. */
export async function findAreas(query, hints, texts, centre, { fetchImpl = fetch, wait = 2500 } = {}) {
  const weight = new Map();
  hints.forEach((hint, i) => { if (hint?.area) weight.set(hint.area, (weight.get(hint.area) ?? 0) + 100000 + String(texts[i] ?? '').length); });
  const found = new Map();
  for (const area of [...weight.keys()].sort((a, b) => weight.get(b) - weight.get(a)).slice(0, 6)) {
    // the map service allows one request a second
    await new Promise(resolve => setTimeout(resolve, Math.min(wait, 1100)));
    try {
      const point = await findPlace(`${area}, ${query}`, { fetchImpl, wait });
      // a namesake far away is not a district of this town
      if (Math.hypot((point.lat - centre.lat) * 111, (point.lon - centre.lon) * 91) < 60) found.set(area, point);
    } catch (error) { console.warn('[Zakulisie] The district of a card was not found.', area, error); }
  }
  return found;
}

const TRANSLATE = 'You give real street names in Russian (transliterate proper names, translate the word "street" and the like). Output ONLY valid JSON: {"translations":["…"]} — the same number of items, in the same order.';
async function translateStreets(context, streets) {
  return requestStructured(context, { prompt: [{ role: 'system', content: TRANSLATE }, { role: 'user', content: streets.map((name, i) => `${i + 1}. ${clip(name, 80)}`).join('\n') }], trimNames: false, busyLabel: 'карта города: перевожу улицы…' },
    raw => parseIdea(raw, { streets: streets.length }).translations);
}

/** An SVG string → a JPEG data: URL of the same size (the tavern does not keep SVG pictures). */
export function rasterize(svg, width, height) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch (error) {
        reject(error);
      } finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Карта нарисовалась, но не превратилась в картинку.')); };
    image.src = url;
  });
}

/** The names of an invented town drawn anew with another seed. places: [{ id, name }] */
export async function redrawCity(build, places, { draw = rasterize } = {}) {
  const next = { ...build, seed: (build.seed ?? 1) + 1 };
  const town = generateCity({ ...next, places });
  return { imageDataUrl: await draw(town.svg, town.width, town.height), width: town.width, height: town.height, kmPerPx: town.metres / 1000, labels: town.labels, spots: town.spots, build: next };
}

/**
 * spec: { source: 'real' | 'gen', query, size, style, water, wish, count, world: { name, text }, town: { name, text }, existing: [{ id, name, text }] }
 * → { imageDataUrl, width, height, kmPerPx, labels, build, spots: [{ id, x, y }], places: [{ id, name, essence, sections }] }
 */
export async function buildCity(context, spec, { fetchImpl = fetch, draw = rasterize, wait = 2500 } = {}) {
  const real = spec.source === 'real';
  const existing = spec.existing ?? [];
  const count = Math.max(0, Math.min(15, Math.round(Number(spec.count)) || 0));
  const world = spec.world ?? { name: '' };
  const town = spec.town ?? { name: '' };

  const query = real ? clip(spec.query, 200) : '';
  if (real && !query) throw new Error('Напишите настоящее место: например «Роппонги, Токио».');
  // a real place that is not there is told about before any token is spent
  const centre = real ? await findPlace(query, { fetchImpl, wait }) : null;

  const needModel = !real || count || existing.length;
  const idea = needModel
    ? await askCity(context, { world, town, cast: spec.cast, setting: real ? `The town map is the real place «${query}».` : `The town map is invented, its look: ${CITY_STYLES[spec.style] ?? CITY_STYLES.modern}.`, wish: spec.wish, existing, count, wantNames: !real })
    : { roads: [], districts: [], existing: [], places: [], translations: [] };

  const fresh = idea.places.map((place, i) => ({ ...place, id: `new-${i}` }));
  const places = [...existing.map((place, i) => ({ id: place.id, name: place.name, ...idea.existing[i] })), ...fresh];
  if (real) {
    const areas = await findAreas(query, idea.existing, existing.map(place => place.text), centre, { fetchImpl, wait });
    let box = boxAround(centre.lat, centre.lon, spec.size);
    // a square with houses is small: it is cut around the district of the cards, not around the middle of the whole town
    const main = areas.values().next().value;
    const sheet = { width: box.half[0] * 2, height: box.half[1] * 2 };
    if (main && box.size === 'district' && !pixelsOf(box, main, sheet)) box = boxAround(main.lat, main.lon, spec.size);
    const map = drawOsm(await fetchOsm(box, { fetchImpl, wait }), box);
    if (map.empty) throw new Error(`Вокруг «${query}» на карте нет улиц. Уточните место.`);
    const unnamed = map.streets.filter(street => !street.ru).slice(0, 110);
    if (unnamed.length) {
      const translations = await translateStreets(context, unnamed.map(street => street.name));
      unnamed.forEach((street, i) => { street.ru = translations[i] ?? ''; });
    }
    for (const place of places) {
      const at = areas.has(place.area) ? pixelsOf(box, areas.get(place.area), map) : null;
      if (at) place.at = at;
    }
    return {
      imageDataUrl: await draw(map.svg, map.width, map.height), width: map.width, height: map.height, kmPerPx: map.metres / 1000,
      labels: map.streets.map(street => ({ t: street.ru || street.name, k: 'street', p: street.p })),
      build: { source: 'real', query, size: box.size },
      // the cards with a district are placed first, so that the others make way for them
      spots: placeOnMap(map.spots, [...places].sort((left, right) => Number(Boolean(right.at)) - Number(Boolean(left.at))), map), places: fresh,
    };
  }
  const params = { style: spec.style, water: spec.water, seed: 1 + Math.floor(Math.random() * 90000), roads: idea.roads, districts: idea.districts };
  const drawn = generateCity({ ...params, places });
  return {
    imageDataUrl: await draw(drawn.svg, drawn.width, drawn.height), width: drawn.width, height: drawn.height, kmPerPx: drawn.metres / 1000,
    labels: drawn.labels, build: { source: 'gen', ...params }, spots: drawn.spots, places: fresh,
  };
}
