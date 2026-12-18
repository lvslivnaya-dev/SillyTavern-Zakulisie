/**
 * «Построить карту города» on «Карта»: a real place (drawn from OpenStreetMap) or an invented one (drawn by the extension), with names
 * and small places thought up by the model; an invented town can be drawn anew without tokens.
 */
import { button, element } from '../helpers.js';
import { auPrompt } from '../../core/au-notes.js';
import { applyCity, settleCards } from '../../core/city-apply.js';
import { cityOfEntry } from '../../core/city-map.js';
import { CITY_STYLES, CITY_WATER } from '../../core/city-gen.js';
import { OSM_SIZES } from '../../core/osm-map.js';
import { movePin } from '../../core/worlds-maps.js';
import { textOf } from './encyclopedia-plan-common.js';

const OWN = new Set(['infrastructure', 'room']);
const HOLDS = new Set(['infrastructure', 'room', 'object']);
const CAST = new Set(['organization', 'house']);
const TOWNS = new Set(['city', 'village', 'district']);

/** Everything the world says about itself that shapes a town: the era, what is not there, the AU. */
export const worldText = world => [
  world.kind === 'fandom' ? 'A fandom world.' : '',
  world.description, world.passport?.about,
  world.passport?.lacks ? `Does NOT exist here: ${world.passport.lacks}` : '',
  world.passport?.laws ? `Always true here: ${world.passport.laws}` : '',
  auPrompt(world.au),
].filter(Boolean).join('\n');

/**
 * The cards of places that can stand on the map of a town: buildings and rooms of their own (not the rooms of a building). Ticked to
 * begin with are all but those that say they are in another town.
 */
export function cardsForMap(data, worldId, entryId) {
  const byId = new Map(data.entries.map(entry => [entry.id, entry]));
  return data.entries.filter(entry => entry.worldId === worldId && !entry.archived && OWN.has(entry.type) && !HOLDS.has(byId.get(entry.parentId)?.type))
    .map(entry => {
      const parent = byId.get(entry.parentId);
      return { id: entry.id, name: entry.name, text: textOf(entry), on: !(entryId && parent && TOWNS.has(parent.type) && parent.id !== entryId) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** Puts on a built town the cards of places it still lacks (those on another built town stay there). → the names added */
export function settleTown(data, map, enc) {
  if (!map.build) return [];
  const elsewhere = new Set(data.maps.filter(item => item.id !== map.id && item.worldId === map.worldId && item.build).flatMap(item => item.pins.map(pin => pin.entryId)));
  const ids = cardsForMap(data, map.worldId, map.build.entryId ?? '').filter(card => card.on && !elsewhere.has(card.id)).map(card => card.id);
  const settled = settleCards(data, map.id, ids);
  if (settled.data === data) return [];
  let added = [];
  enc().apply(current => { const step = settleCards(current, map.id, ids); added = step.added; return step; }, { silent: true });
  return added.map(id => data.entries.find(entry => entry.id === id)?.name).filter(Boolean);
}

/** Who the story is about, for the choice of the small places: the organizations of the world with their first words. */
const castOf = (data, worldId) => data.entries.filter(entry => entry.worldId === worldId && !entry.archived && CAST.has(entry.type)).slice(0, 12)
  .map(entry => `${entry.name}: ${textOf(entry).replace(/\s+/g, ' ').slice(0, 220)}`).join('\n');

const select = (label, options, value, onChange) => {
  const node = element('select', { 'aria-label': label }, Object.entries(options).map(([id, text]) => element('option', { value: id, text, selected: id === value })));
  node.addEventListener('change', () => onChange(node.value));
  return node;
};
const input = (label, value, placeholder, onInput, max = 200) => {
  const node = element('input', { type: 'text', value, placeholder, maxLength: max, 'aria-label': label });
  node.addEventListener('input', () => onInput(node.value));
  return node;
};
const field = (text, control) => element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text }), control]);

/**
 * state: kept between redraws; worldId; at: { parentId, x, y, entryId? } | null — the spot of the map of the world the town belongs to.
 * deps: { ctx, enc(), invoke(name, payload), opened(mapId), close() }
 */
export function cityBuilder(data, { worldId, at }, state, { ctx, enc, invoke, opened, close }) {
  const world = data.worlds.find(item => item.id === worldId);
  const towns = data.entries.filter(entry => entry.worldId === worldId && !entry.archived && TOWNS.has(entry.type) && !(at && cityOfEntry(data, at.parentId, entry.id)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (state.entryId === undefined) state.entryId = at?.entryId ?? '';
  state.source ??= world?.kind === 'fandom' ? 'real' : 'gen';
  state.style ??= 'modern';
  state.water ??= '';
  state.size ??= 'district';
  state.count ??= '6';
  state.name ??= '';
  state.query ??= '';
  state.wish ??= '';
  const entry = data.entries.find(item => item.id === state.entryId) ?? null;
  state.picks ??= {};
  const cards = cardsForMap(data, worldId, state.entryId);
  const isOn = card => state.picks[card.id] ?? card.on;
  const chosen = cards.filter(isOn).slice(0, 40).map(({ id, name, text }) => ({ id, name, text }));
  const tick = card => {
    const box = element('input', { type: 'checkbox', checked: isOn(card), 'aria-label': `На карту: ${card.name}` });
    box.addEventListener('change', () => { state.picks[card.id] = box.checked; ctx.render(); });
    return element('label', { className: 'ke-town-tick' }, [box, element('span', { text: card.name })]);
  };
  const note = element('div', { className: 'ke-mapnote', role: 'status', text: state.note ?? '' });
  note.classList.toggle('danger', Boolean(state.failed));

  const run = async () => {
    if (state.busy) return;
    const name = state.name.trim() || entry?.name || (state.source === 'real' ? state.query.split(',')[0].trim() : '') || 'Город';
    if (state.source === 'real' && !state.query.trim()) { state.note = 'Напишите настоящее место: например «Роппонги, Токио».'; state.failed = true; ctx.render(); return; }
    state.busy = true;
    state.failed = false;
    state.note = state.source === 'real' ? 'Качаю карту и расставляю места… это около минуты.' : 'Придумываю названия и места, рисую… это около минуты.';
    ctx.render();
    try {
      const result = await invoke('onCityBuild', {
        source: state.source, query: state.query, size: state.size, style: state.style, water: state.water, wish: state.wish, count: state.count,
        world: { name: world?.name ?? '', text: worldText(world ?? {}) }, town: { name, text: entry ? textOf(entry) : '' }, existing: chosen, cast: castOf(data, worldId),
      });
      const free = at && !(state.entryId && cityOfEntry(enc().data, at.parentId, state.entryId));
      const made = await invoke('onEncyclopediaMapAdd', {
        worldId, name, imageDataUrl: result.imageDataUrl, width: result.width, height: result.height, source: 'other',
        ...(free ? { city: { parentId: at.parentId, x: at.x, y: at.y, entryId: state.entryId } } : {}),
      });
      if (!made?.mapId) throw new Error('Карта не сохранилась.');
      enc().apply(current => {
        const built = applyCity(current, made.mapId, result, { entryId: state.entryId });
        // the cards left unticked are dealt with as well: they are not put on this map later by themselves
        const map = built.data.maps.find(item => item.id === made.mapId);
        map.build = { ...map.build, placed: [...new Set([...map.pins.map(pin => pin.entryId), ...cards.map(card => card.id)])] };
        return built;
      });
      Object.assign(state, { note: '', busy: false });
      opened(made.mapId);
    } catch (error) {
      Object.assign(state, { note: error?.message || String(error), failed: true, busy: false });
      ctx.render();
    }
  };

  return element('div', { className: 'card ke-citybuild' }, [
    element('h3', { text: '🏗 Построить карту города' }),
    element('div', { className: 'ku-row ke-citybuild-row' }, [
      field('Какой город', select('Настоящий или выдуманный город', { real: 'Настоящее место', gen: 'Выдуманный' }, state.source, value => { state.source = value; ctx.render(); })),
      field('Карточка города', select('Карточка города для карты', { '': 'без карточки', ...Object.fromEntries(towns.map(item => [item.id, item.name])) }, state.entryId, value => { state.entryId = value; ctx.render(); })),
      field('Название карты', input('Название новой карты города', state.name, entry?.name ?? 'как у карточки', value => { state.name = value; }, 120)),
    ]),
    element('div', { className: 'ku-row ke-citybuild-row' }, state.source === 'real' ? [
      field('Настоящее место', input('Настоящее место', state.query, 'Роппонги, Токио, Япония', value => { state.query = value; })),
      field('Охват', select('Охват настоящей карты', OSM_SIZES, state.size, value => { state.size = value; })),
    ] : [
      field('Вид', select('Вид выдуманного города', CITY_STYLES, state.style, value => { state.style = value; })),
      field('Вода', select('Вода в городе', CITY_WATER, state.water, value => { state.water = value; })),
    ]),
    element('div', { className: 'ku-row ke-citybuild-row' }, [
      field('Пожелания', input('Пожелания к городу', state.wish, 'что за город и что в нём должно быть', value => { state.wish = value; }, 600)),
      field('Новых мелких мест', select('Сколько придумать мелких мест', { 0: 'не придумывать', 3: '3', 6: '6', 10: '10' }, state.count, value => { state.count = value; })),
    ]),
    ...(cards.length ? [element('div', { className: 'ke-citycards' }, [
      element('span', { className: 'ke-lbl', text: `Мои карточки на карту: ${chosen.length} из ${cards.length}` }),
      element('div', { className: 'ku-row ke-citycards-list' }, cards.map(tick)),
    ])] : []),
    element('p', { className: 'muted ku-small', text: state.source === 'real' ? 'Карта берётся из OpenStreetMap: туда уходит только название места.' : 'Названия улиц и мелкие места придумает модель, дома и улицы нарисует расширение.' }),
    element('div', { className: 'ku-row', style: { gap: '8px' } }, [
      Object.assign(button(state.busy ? 'Строю…' : 'Построить', 'btn small primary', run), { disabled: Boolean(state.busy) }),
      ...(close ? [button('Отмена', 'btn small', close)] : []),
    ]),
    note,
  ]);
}

/** «Другая планировка» of an invented town: the same names and places on new streets, no tokens. */
export function cityRedraw(data, map, state, { ctx, enc, invoke, forget }) {
  if (map.build?.source !== 'gen') return null;
  const run = async () => {
    if (state.busy) return;
    state.busy = true;
    ctx.render();
    try {
      const byId = new Map(data.entries.map(entry => [entry.id, entry]));
      const places = map.pins.filter(pin => byId.has(pin.entryId)).map(pin => ({ id: pin.entryId, name: byId.get(pin.entryId).name }));
      const result = await invoke('onCityRedraw', { build: map.build, places });
      await invoke('onEncyclopediaMapReplace', { mapId: map.id, imageDataUrl: result.imageDataUrl, width: result.width, height: result.height });
      enc().apply(current => {
        let next = current;
        for (const spot of result.spots) next = movePin(next, map.id, spot.id, spot.x, spot.y).data;
        const own = next.maps.find(item => item.id === map.id);
        return { ...next, maps: next.maps.map(item => (item === own ? { ...own, labels: result.labels, build: result.build, kmPerPx: result.kmPerPx } : item)) };
      });
      forget(map.id);
    } finally { state.busy = false; ctx.render(); }
  };
  return Object.assign(button(state.busy ? 'Рисую…' : '🎲 Другая планировка', 'btn small', run, 'Тот же город и те же места на новых улицах; токены не тратятся. Нарисованные вручную улицы остаются, где были'), { disabled: Boolean(state.busy) });
}
