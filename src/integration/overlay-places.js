/**
 * «Локации» of the drawer: the places of the worlds that are on in the chat, as pictures. The person marks where the scene is
 * («Мы здесь») and where the heroes are going («Направляемся»). While something is marked, places go to the model only by these
 * marks (core/worlds-prompt.js), not by the words of the posts.
 */
import { ENTRY_GROUPS } from '../core/worlds.js';
import { activeEntries } from '../core/worlds-chat.js';
import { narratorAllowed } from '../core/worlds-prompt.js';
import { imageUrl } from './wardrobe-images.js';
import { levelName } from '../core/house-plan.js';
import { planSvg } from '../ui/plan-svg.js';
import { townSvg } from '../ui/town-svg.js';
import { townPlanOf } from '../core/town-plan.js';
import { routeOnMap, routeWords } from '../core/town-route.js';

const placeTypes = new Set(ENTRY_GROUPS.place);
/** «Гостиная (первый этаж) (Дом Изаны)» inside «Дом Изаны» is shown without the name of the house. */
const shortName = (name, holder) => (holder ? name.split(` (${holder})`).join('').trim() || name : name);

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(label, className, onClick, title = '') {
  const element = node('button', className, label);
  element.type = 'button';
  if (title) element.title = title;
  element.addEventListener('click', event => { event.preventDefault(); onClick(event); });
  return element;
}

/**
 * @param deps { panes, rerender(), encyclopedia (status, data, selection, load, placeMark), narratorIds() (who narrates this chat), onMark(entryId, mode, on), notify(text, danger) }
 * @returns {() => void} the way to take the tab away
 */
export function registerPlacesPane({ panes, rerender, encyclopedia, narratorIds = () => [], onMark, notify, hooks = null }) {
  let openId = ''; // the place whose insides are shown; '' — the houses and lands
  let planLevel = 1; // the floor of the plan that is shown
  let planRoom = ''; // the room picked on it
  const pictures = new Map(); // the same picture elements go back on every redraw, so they do not blink
  function pictureOf(entry) {
    const src = imageUrl(entry.image);
    let picture = pictures.get(entry.id);
    if (picture?.getAttribute('src') !== src) {
      picture = node('img');
      picture.src = src;
      picture.alt = '';
      pictures.set(entry.id, picture);
    }
    return picture;
  }

  async function mark(entryId, mode, on) {
    try { await onMark(entryId, mode, on); } catch (error) { notify?.(error?.message || String(error), true); }
    rerender();
  }

  function card(entry, holder, kids, marked) {
    const here = marked.here === entry.id;
    const going = marked.going === entry.id;
    const box = node('div', `ku-pl-card${here ? ' here' : ''}${going ? ' going' : ''}`);
    box.dataset.entryId = entry.id;
    const name = shortName(entry.name, holder?.name);
    const cover = button('', 'ku-pl-cover', () => { if ((kids || entry.plan) && openId !== entry.id) { openId = entry.id; rerender(); } else mark(entry.id, 'here', !here); }, kids || entry.plan ? `Что внутри: ${name}` : `Мы здесь: ${name}`);
    if (entry.image) cover.append(pictureOf(entry));
    else cover.append(node('span', 'ku-pl-glyph', kids ? '🏠' : '📍'));
    box.append(cover, node('span', 'ku-pl-name', name));
    if ((kids || entry.plan) && openId !== entry.id) box.append(button(kids ? `Внутри: ${kids} ▸` : 'План ▸', 'ku-dir-btn ku-pl-open', () => { openId = entry.id; rerender(); }));
    const row = node('div', 'ku-pl-buttons');
    const hereButton = button('Мы здесь', `ku-dir-btn${here ? ' on' : ''}`, () => mark(entry.id, 'here', !here), here ? 'Снять отметку' : 'Сцена идёт здесь: модель получит описание этого места');
    const goButton = button('Направляемся', `ku-dir-btn${going ? ' on' : ''}`, () => mark(entry.id, 'going', !going), going ? 'Снять отметку' : 'Туда идут: модель получит только базовую информацию');
    hereButton.setAttribute('aria-pressed', String(here));
    goButton.setAttribute('aria-pressed', String(going));
    row.append(hereButton, goButton);
    box.append(row);
    return box;
  }

  /** The two marks for the picked room or place of a plan. */
  function markRow(room, byId, marked, idle, missing) {
    const entry = byId.get(room?.entryId);
    const row = node('div', 'ku-dir-row ku-pl-planrow');
    if (entry) {
      const here = marked.here === entry.id;
      const going = marked.going === entry.id;
      const hereButton = button('Мы здесь', `ku-dir-btn${here ? ' on' : ''}`, () => mark(entry.id, 'here', !here));
      const goButton = button('Направляемся', `ku-dir-btn${going ? ' on' : ''}`, () => mark(entry.id, 'going', !going));
      hereButton.setAttribute('aria-pressed', String(here));
      goButton.setAttribute('aria-pressed', String(going));
      row.append(node('b', null, room.name), hereButton, goButton);
    } else row.append(node('span', 'ku-dir-caption', room ? `${room.name}: ${missing}` : idle));
    return row;
  }

  /** A drawn map with the places that are on: a tap on a mark (or on its number below) gives the two marks. */
  function townView(map, byId, marked) {
    const plan = townPlanOf(map, [...byId.values()]);
    const box = node('div', 'ku-pl-plan');
    const marks = {};
    for (const spot of plan.spots) { if (spot.entryId === marked.here) marks[spot.id] = 'here'; if (spot.entryId === marked.going) marks[spot.id] = 'going'; }
    const pick = id => { planRoom = planRoom === id ? '' : id; rerender(); };
    const scroll = node('div', 'ku-pl-planscroll');
    const names = Object.fromEntries([...byId.values()].map(entry => [entry.id, entry.name]));
    const trip = encyclopedia.tripInfo?.() ?? null;
    const going = trip?.ok && trip.trip.mapId === map.id ? trip : null;
    const route = !going && byId.has(marked.here) && byId.has(marked.going) ? routeOnMap(encyclopedia.data, map, marked.here, marked.going, { names }) : null;
    scroll.append(townSvg(plan, { selected: planRoom, marks, route: going ? going.map.points : route?.ok ? route.points : null, party: going?.map.point, onPick: pick }));
    const legend = node('div', 'ku-dir-row ku-pl-legend');
    plan.spots.forEach((spot, index) => legend.append(button(`${index + 1}. ${shortName(spot.name, map.name)}`, `ku-dir-seg${spot.id === planRoom ? ' on' : ''}`, () => pick(spot.id))));
    box.append(node('b', null, map.name), scroll, ...(going ? [node('span', 'ku-dir-caption', `🧭 ${going.now}`)] : route?.ok ? [node('span', 'ku-dir-caption', routeWords(route, names[marked.here], names[marked.going]))] : []), legend, markRow(plan.spots.find(item => item.id === planRoom), byId, marked, 'Нажмите на место, чтобы отметить, где вы.', 'эта карточка выключена, отметить нельзя.'));
    return box;
  }

  /** The plan of the opened house: floors, rooms; the picked room gets the two marks. */
  function planView(house, byId, marked) {
    const box = node('div', 'ku-pl-plan');
    const floor = house.plan.floors.find(item => item.level === planLevel) ?? house.plan.floors.find(item => item.level === 1) ?? house.plan.floors[0];
    if (house.plan.floors.length > 1) {
      const tabs = node('div', 'ku-dir-row');
      for (const item of house.plan.floors) tabs.append(button(levelName(item.level), `ku-dir-seg${item === floor ? ' on' : ''}`, () => { planLevel = item.level; planRoom = ''; rerender(); }));
      box.append(tabs);
    }
    const marks = {};
    for (const room of floor.rooms) { if (room.entryId && room.entryId === marked.here) marks[room.id] = 'here'; if (room.entryId && room.entryId === marked.going) marks[room.id] = 'going'; }
    const scroll = node('div', 'ku-pl-planscroll');
    scroll.append(planSvg(floor, { house: house.name, selected: planRoom, marks, onPick: id => { planRoom = planRoom === id ? '' : id; rerender(); } }));
    box.append(scroll);
    box.append(markRow(floor.rooms.find(item => item.id === planRoom), byId, marked, 'Нажмите на комнату, чтобы отметить, где вы.', 'у этой комнаты нет включённой карточки, отметить нельзя.'));
    return box;
  }

  function render(container) {
    container.replaceChildren();
    const page = node('div', 'ku-dir-card ku-pl');
    container.append(page);
    if (encyclopedia.status === 'idle') Promise.resolve(encyclopedia.load?.()).then(rerender).catch(() => {});
    if (encyclopedia.status !== 'ready') { page.append(node('span', 'ku-dir-caption', 'Загружаю энциклопедию…')); return; }
    // only the worlds of this chat: a world bound to another character is not shown here (the model does not get it either)
    const worlds = new Map(encyclopedia.data.worlds.map(world => [world.id, world]));
    const here = narratorIds() ?? [];
    const places = activeEntries(encyclopedia.data, encyclopedia.selection())
      .filter(entry => placeTypes.has(entry.type) && narratorAllowed(worlds.get(entry.worldId)?.narrators, here) && narratorAllowed(entry.narrators, here));
    if (!places.length) { page.append(node('span', 'ku-dir-caption', 'В этом чате нет включённых локаций. Включите мир и его записи в окне «Энциклопедия миров».')); return; }
    const byId = new Map(places.map(entry => [entry.id, entry]));
    const kids = new Map();
    for (const entry of places) if (byId.has(entry.parentId)) kids.set(entry.parentId, [...(kids.get(entry.parentId) ?? []), entry]);
    const marked = encyclopedia.placeMark();
    if (openId && !byId.has(openId)) openId = '';

    page.append(node('span', 'ku-pl-warning', 'Шторка ничего не выключает: она только отмечает, где вы и куда идёте. Чтобы выключить локацию в мире, откройте «Энциклопедию миров».'));
    // both lines are always there, so a mark does not push the pictures down
    for (const [mode, label] of [['here', 'Мы здесь'], ['going', 'Направляемся']]) {
      const entry = byId.get(marked[mode]);
      const row = node('div', 'ku-pl-told');
      const name = node('span', 'ku-pl-toldname', entry?.name ?? '—');
      name.title = entry?.name ?? '';
      const off = button('×', 'ku-dir-btn ku-pl-off', () => mark(marked[mode], mode, false), 'Снять отметку');
      if (!entry) { off.disabled = true; off.classList.add('empty'); }
      row.append(node('b', null, `${label}: `), name, off);
      page.append(row);
    }
    page.append(node('span', 'ku-dir-caption ku-pl-note', byId.has(marked.here) || byId.has(marked.going) ? 'Модели идут только отмеченные места.' : 'Ничего не отмечено: места подбираются по словам из постов.'));

    const opened = byId.get(openId);
    if (opened) {
      const above = byId.get(opened.parentId);
      page.append(button(`◂ ${above ? above.name : 'Все места'}`, 'ku-dir-btn ku-pl-back', () => { openId = above?.id ?? ''; rerender(); }));
    }
    if (opened?.plan) page.append(planView(opened, byId, marked));
    // the drawn maps of the chat stand over the list of all places
    if (!opened) for (const map of encyclopedia.data.maps ?? []) if (map.town && map.pins.some(pin => byId.has(pin.entryId))) page.append(townView(map, byId, marked));
    const grid = node('div', 'ku-pl-grid');
    // the opened place stands first: the whole of it can be marked too
    if (opened) grid.append(card(opened, byId.get(opened.parentId), 0, marked));
    const shown = opened ? kids.get(opened.id) ?? [] : places.filter(entry => !byId.has(entry.parentId));
    for (const entry of shown) grid.append(card(entry, byId.get(entry.parentId), kids.get(entry.id)?.length ?? 0, marked));
    page.append(grid);
  }

  /** «Мы здесь» at the head of the drawer: the places of this chat as a tree in one list; a pick is the same mark as «Мы здесь» of the page. */
  function whereSelect() {
    if (encyclopedia.status !== 'ready') return null;
    const worlds = new Map(encyclopedia.data.worlds.map(world => [world.id, world]));
    const here = narratorIds() ?? [];
    const places = activeEntries(encyclopedia.data, encyclopedia.selection())
      .filter(entry => placeTypes.has(entry.type) && narratorAllowed(worlds.get(entry.worldId)?.narrators, here) && narratorAllowed(entry.narrators, here));
    if (!places.length) return null;
    const byId = new Map(places.map(entry => [entry.id, entry]));
    const kids = new Map();
    for (const entry of places) { const key = byId.has(entry.parentId) ? entry.parentId : ''; kids.set(key, [...(kids.get(key) ?? []), entry]); }
    const marked = encyclopedia.placeMark();
    const select = node('select', 'ku-where-select');
    select.setAttribute('aria-label', 'Где мы: место из энциклопедии');
    select.title = 'Где идёт сцена. Это отметка «Мы здесь»: модель получает отмеченное место';
    select.style.maxWidth = '14rem';
    const empty = node('option', '', byId.has(marked.here) ? '📍 снять отметку' : '📍 Где мы?');
    empty.value = '';
    select.append(empty);
    const walk = (key, depth, seen) => {
      for (const entry of kids.get(key) ?? []) {
        if (seen.has(entry.id)) continue;
        const option = node('option', '', `${'\u00a0\u00a0'.repeat(depth)}${depth ? '└ ' : ''}${shortName(entry.name, byId.get(entry.parentId)?.name)}`);
        option.value = entry.id;
        option.selected = entry.id === marked.here;
        select.append(option);
        walk(entry.id, depth + 1, new Set([...seen, entry.id]));
      }
    };
    walk('', 0, new Set());
    select.addEventListener('change', () => { if (select.value) mark(select.value, 'here', true); else if (byId.has(marked.here)) mark(marked.here, 'here', false); });
    return select;
  }
  if (hooks) hooks.where = whereSelect;
  if (hooks) hooks.placeNames = () => encyclopedia.status === 'ready'
    ? activeEntries(encyclopedia.data, encyclopedia.selection()).filter(entry => placeTypes.has(entry.type)).map(entry => entry.name)
    : [];

  panes.set('places', { id: 'places', icon: '📍', name: 'Локации', title: 'Где идёт сцена и куда направляются', render });
  return () => { panes.delete('places'); if (hooks?.where === whereSelect) hooks.where = null; };
}
