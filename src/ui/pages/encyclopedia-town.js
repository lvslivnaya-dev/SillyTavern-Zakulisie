/**
 * Drawn maps on «Карта» of the encyclopedia: a village, a district or a city with the sea and a lake. The drawn map is a map like
 * any other (pins, ruler, roads); here is what only it has: how to draw it, putting the places on it by their cards or by the
 * model, comparing the cards with it, and what the model is told.
 */
import { button, element } from '../helpers.js';
import { ENTRY_GROUPS } from '../../core/worlds.js';
import { SEA_SIDES, TOWN_SIZES, describeTown, placeSpots, townPlanOf } from '../../core/town-plan.js';
import { setPin, setTown } from '../../core/worlds-maps.js';
import { wishWords } from '../../core/town-style.js';
import { actions, fixPhrase, issueList, textOf } from './encyclopedia-plan-common.js';

const PLACES = new Set(ENTRY_GROUPS.place);
const WIDE = new Set(['continent', 'country', 'region', 'city', 'village', 'district']);

/** The places of a world that can stand on its map: houses, bars, shops — what is not inside another such place. */
export function townPlaces(data, worldId) {
  const byId = new Map(data.entries.map(item => [item.id, item]));
  return data.entries.filter(item => item.worldId === worldId && !item.archived && PLACES.has(item.type) && !WIDE.has(item.type) && (!byId.has(item.parentId) || WIDE.has(byId.get(item.parentId).type)))
    .map(item => ({ id: `spot-${item.id}`, entryId: item.id, name: item.name, text: textOf(item) }));
}

/** The field of the wishes; `holder.wish` is kept between redraws. */
function wishField(holder, key) {
  const field = element('input', { type: 'text', className: 'ke-town-wish', value: holder[key] ?? '', maxLength: 600, 'aria-label': 'Пожелания к карте', placeholder: 'Пожелания: «что-то типа Токио» или «дома маленькие, улицы широкие, круговое движение»' });
  field.addEventListener('input', () => { holder[key] = field.value; });
  return field;
}

/** The two ways to follow the wishes: by their words (free) and by the model. apply(choice) with { size?, sea?, lake?, style, wish }. */
function wishButtons(holder, key, { act, invoke, state, ctx }, words, apply) {
  const wish = () => String(holder[key] ?? '').trim();
  return [
    act(words, () => apply({ ...(wish() ? wishWords(wish()) : { style: {} }), wish: wish() }), 'Пожелания читаются по словам, без модели; что в них не названо, выпадает по жребию'),
    act(state.planBusy ? 'Разбираю пожелания…' : '✨ По пожеланиям (модель)', async () => {
      state.planBusy = true; ctx.render();
      try { apply({ ...await invoke('onTownWish', { wish: wish() }), wish: wish() }); }
      finally { state.planBusy = false; ctx.render(); }
    }, 'Вспомогательная модель понимает любые пожелания («типа Токио», «город из романа») и подбирает вид (тратит токены)'),
  ];
}

/** «Draw a map»: size, sea, lake, wishes. `draft` is kept between redraws; deps: { ctx, invoke, attempt, state }. */
export function townDrawRow(draft, deps, onDraw) {
  const { ctx } = deps;
  const act = actions(deps);
  const choose = (label, options, key) => {
    const select = element('select', { 'aria-label': label }, Object.entries(options).map(([id, text]) => element('option', { value: id, text, selected: id === draft[key] })));
    select.addEventListener('change', () => { draft[key] = select.value; ctx.render(); });
    return select;
  };
  const lake = element('input', { type: 'checkbox', checked: draft.lake });
  lake.addEventListener('change', () => { draft.lake = lake.checked; ctx.render(); });
  // what the wishes say wins over the three choices above them
  const [byWords, byModel] = wishButtons(draft, 'wish', { ...deps, act }, '🗺 Нарисовать карту', choice => onDraw({ size: draft.size, sea: draft.sea, lake: draft.lake, ...choice }));
  byWords.classList.add('primary');
  return element('div', { className: 'ke-town-draw' }, [
    element('div', { className: 'ku-row ke-town-row' }, [choose('Размер поселения', TOWN_SIZES, 'size'), choose('Море', SEA_SIDES, 'sea'),
      element('label', { className: 'ke-town-tick' }, [lake, element('span', { text: 'озеро' })])]),
    wishField(draft, 'wish'),
    element('div', { className: 'ku-row ke-town-row' }, [byWords, byModel]),
  ]);
}

/** deps: { ctx, enc(), invoke(name, payload), attempt(run, doneText), state (kept between redraws) } */
export function townCard(data, map, deps) {
  const { ctx, enc, invoke, state } = deps;
  const act = actions(deps);
  const apply = change => { enc().apply(change, { silent: true }); ctx.render(); };
  const places = townPlaces(data, map.worldId);
  const pinned = new Set(map.pins.map(pin => pin.entryId));
  const waiting = places.filter(place => !pinned.has(place.entryId));
  const plan = townPlanOf(map, data.entries);
  const about = Object.fromEntries(plan.spots.map(spot => [spot.entryId, textOf(data.entries.find(item => item.id === spot.entryId))]));
  const words = () => describeTown(plan, map.name, about);
  const written = plan.spots.map(spot => ({ entryId: spot.entryId, name: spot.name, text: about[spot.entryId] })).filter(item => item.text.trim());
  /** The places that got a spot become pins. */
  const pinAll = (current, spots) => spots.reduce((next, spot) => setPin(next, map.id, spot.entryId, spot.x, spot.y).data, current);
  const change = (label, options, key) => {
    const select = element('select', { 'aria-label': label }, Object.entries(options).map(([id, text]) => element('option', { value: id, text, selected: id === map.town[key] })));
    select.addEventListener('change', () => apply(current => setTown(current, map.id, { [key]: select.value })));
    return select;
  };
  const lake = element('input', { type: 'checkbox', checked: map.town.lake });
  lake.addEventListener('change', () => apply(current => setTown(current, map.id, { lake: lake.checked })));
  // the wishes of this map, as they stand in its field
  const wishes = state.wishes ?? (state.wishes = {});
  if (wishes[map.id] === undefined) wishes[map.id] = map.town.wish ?? '';
  const redrawn = choice => apply(current => setTown(current, map.id, { style: {}, ...choice, seed: map.town.seed + 1 }));

  const buttons = wishButtons(wishes, map.id, { ...deps, act }, '↻ Перерисовать по пожеланиям', redrawn);
  return element('div', { className: 'card ke-town', title: '' }, [
    element('div', { className: 'ku-row ke-town-row' }, [element('strong', { text: '🗺 Нарисованная карта' }), change('Размер поселения', TOWN_SIZES, 'size'), change('Море', SEA_SIDES, 'sea'),
      element('label', { className: 'ke-town-tick' }, [lake, element('span', { text: 'озеро' })]),
      act('🎲 Другая карта', () => apply(current => setTown(current, map.id, { seed: map.town.seed + 1 })), 'Другой город: планировка, улицы, берега. Названное в пожеланиях остаётся; булавки перейдут на ближайшие дома')]),
    element('div', { className: 'ku-row ke-town-row ke-town-wishrow' }, [wishField(wishes, map.id), ...buttons]),
    element('div', { className: 'ku-row ke-town-row' }, [
      act(`📍 Расставить места (${waiting.length})`, () => apply(current => pinAll(current, placeSpots(plan, waiting).spots.filter(spot => !pinned.has(spot.entryId)))),
        'Все места этого мира, которых ещё нет на карте, встанут по словам из своих карточек: «у моря», «на окраине», «на севере». Лишние булавки можно убрать', { primary: !map.pins.length, disabled: !waiting.length }),
      act(state.planBusy ? 'Читаю описания…' : state.planArmed === map.id ? 'Точно? Булавки встанут заново' : '✨ По описаниям (модель)', async () => {
        if (map.pins.length && state.planArmed !== map.id) { state.planArmed = map.id; ctx.render(); return; }
        state.planArmed = '';
        // the places already on the map are read and put anew; with an empty map, all of the world
        const all = map.pins.length ? places.filter(place => pinned.has(place.entryId)) : places;
        state.planBusy = true; ctx.render();
        try {
          const hinted = await invoke('onTownRead', { town: { name: map.name, text: '', sea: map.town.sea, lake: map.town.lake }, places: all });
          const kept = plan.spots.filter(spot => !all.some(place => place.entryId === spot.entryId));
          const placed = placeSpots({ ...plan, spots: kept }, hinted);
          state.planNote = `Расставлено мест: ${hinted.length}.`;
          apply(current => pinAll(current, placed.spots));
        } finally { state.planBusy = false; ctx.render(); }
      }, 'Вспомогательная модель читает карточки и решает, где что стоит и что рядом (тратит токены)', { disabled: !places.length }),
      act(state.planBusy ? 'Сверяю…' : '🔍 Сверить с карточками', async () => {
        state.planBusy = true; ctx.render();
        try {
          const issues = await invoke('onPlanCheck', { town: true, plan: words(), rooms: written.map(item => ({ name: item.name, text: item.text })) });
          state.planIssues = { house: map.id, items: issues.map(item => ({ ...item, entryId: written[item.index].entryId, name: written[item.index].name })) };
          state.planNote = issues.length ? `Расхождений: ${issues.length}.` : 'Карточки не спорят с картой.';
        } finally { state.planBusy = false; ctx.render(); }
      }, 'Модель найдёт в карточках фразы о расположении, которые не сходятся с картой (тратит токены)', { disabled: !written.length }),
    ]),
    ...(state.planNote ? [element('span', { className: 'muted ku-small', text: state.planNote })] : []),
    issueList({ id: map.id, name: map.name }, { ctx, state, act, rewrite: item => {
      let done = true;
      enc().apply(current => { const next = fixPhrase(current, item.entryId, item.quote, item.fix); if (!next) { done = false; return current; } return next; }, { silent: true });
      return done;
    } }),
    ...(plan.spots.length ? [element('details', { className: 'ke-extra' }, [element('summary', { text: 'Что узнает модель' }),
      element('p', { className: 'muted ku-small', text: 'Всё это уходит модели, когда в «Локациях» отмечено место с булавкой на этой карте («Мы здесь» или «Направляемся»).' }),
      element('p', { className: 'ke-plan-words', text: words() })])] : []),
  ]);
}
