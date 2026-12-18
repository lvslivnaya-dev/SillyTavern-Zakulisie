/**
 * The tab «План» of a place card: the floors of a house built from the cards of its rooms (by the words, or the model reads the
 * descriptions) or made up; rooms are dragged and resized; every change is saved to the card together with the plan in words, which
 * goes to the model when the scene is in this house.
 */
import { button, element } from '../helpers.js';
import { planSvg } from '../plan-svg.js';
import { ENTRY_GROUPS, addEntry, descendantsOf, makeEntrySection, removeFurnitureTemplate, saveFurnitureTemplate, updateEntry } from '../../core/worlds.js';
import { aboutRooms, actions, fixPhrase, issueList, savePlan, textOf } from './encyclopedia-plan-common.js';
import { DESIGN_FIELDS, YARD_KINDS, buildPlan, describePlan, holderOf, keepFurniture, levelName, ownOpenings, planFurniture, randomRooms, shortRoom, toggleWall, turnStairs } from '../../core/house-plan.js';
import { CORNERS, ITEM_LIMITS, LOOK_FIELDS, OPENINGS, SHAPES, addPart, boundsOf, cleanOpenings, cornersOf, fitPart, joinItems, newItem, newRug, placeTemplate, polyFrom, removeCorner, resizeParts, splitItem, styleCorner, templateSize, turnPart, turnParts, wallLength } from '../../core/furniture.js';
import { CATALOG, CATALOG_CATEGORIES, catalogTemplate, searchCatalog, sizeText } from '../../core/furniture-catalog.js';
import { ROOM_PRESETS, presetItems } from '../../core/room-presets.js';

const LOOK_HINTS = { material: 'дерево, ткань, металл', base: 'четыре ножки, цоколь', texture: 'гладкая, шершавая, с узором', gloss: 'матовый, глянцевый', weight: 'лёгкий, тяжёлый' };

export { aboutRooms, fixPhrase, savePlan } from './encyclopedia-plan-common.js';
import { setBigView, watchBigViewExit } from './big-view.js';
import { autoCorridors, changeStairs, floorBelow, removeRoom, roomBeside, shareStairs } from '../../core/plan-studio.js';

const PLACES = new Set(ENTRY_GROUPS.place);

/** The records of the rooms of a house: the places inside it. */
export function roomRecords(data, house) {
  const inside = descendantsOf(data, house.id);
  return data.entries.filter(item => item.id !== house.id && inside.has(item.id) && PLACES.has(item.type) && !item.archived)
    .map(item => ({ id: `room-${item.id}`, entryId: item.id, name: item.name, text: textOf(item) }));
}

/** The rooms of the plan whose card is missing or says nothing yet. */
export function emptyRooms(data, plan) {
  return (plan?.floors ?? []).flatMap(floor => floor.rooms).filter(room => room.kind === 'room' && !data.entries.find(item => item.id === room.entryId)?.sections.some(section => section.text.trim()));
}

/** Descriptions written for rooms: a card is made where there is none; what is already written is never touched. */
export function fillRooms(data, houseId, rooms, written) {
  let next = data;
  const house = data.entries.find(item => item.id === houseId);
  let plan = house.plan;
  for (const item of written) {
    const room = rooms[item.index];
    if (!room) continue;
    let entry = next.entries.find(candidate => candidate.id === room.entryId);
    if (!entry) {
      const added = addEntry(next, { worldId: house.worldId, type: 'room', name: `${shortRoom(room.name, house.name)} (${house.name})`.slice(0, 120), parentId: house.id });
      next = added.data;
      entry = added.entry;
      plan = { ...plan, floors: plan.floors.map(floor => ({ ...floor, rooms: floor.rooms.map(other => (other.id === room.id ? { ...other, entryId: entry.id, name: entry.name } : other)) })) };
    }
    if (entry.sections.some(section => section.text.trim())) continue;
    const essence = entry.sections.find(section => section.kind === 'essence');
    const sections = [{ ...essence, text: item.essence }, ...entry.sections.filter(section => section !== essence && section.title !== 'Описание'),
      ...(item.text ? [makeEntrySection({ kind: 'text', title: 'Описание', text: item.text, when: 'scene' })] : [])];
    next = updateEntry(next, entry.id, { sections }).data;
  }
  return savePlan(next, houseId, plan);
}

/**
 * What the tab «План» of a card shows. A house that has a plan stands there as a large picture with one button; the studio
 * itself takes the whole window, the card is too narrow to arrange furniture in. Without a plan the ways to make one stay here.
 */
export function renderPlanCard(data, entry, deps) {
  const { ctx, state, roomEntryId = '' } = deps;
  if (!entry.plan || state.planFull) return renderPlanTab(data, entry, deps);
  const { floors } = entry.plan;
  const own = floors.find(floor => floor.rooms.some(room => room.entryId === roomEntryId));
  const floor = floors.find(item => item.level === state.planLevel) ?? own ?? floors.find(item => item.level === 1) ?? floors[0];
  /** A press on the button, or on a room of the picture: the studio opens on that floor and that room. */
  const openStudio = (anchor, roomId = '') => {
    state.planLevel = floor.level;
    if (roomId) Object.assign(state, { planRoom: roomId, planItem: '', planOpening: '', planZoom: '', planFocusedFor: roomEntryId });
    state.planFull = true;
    setBigView(anchor, true); // while the node is still in the window
    ctx.render();
  };
  const view = element('div', { className: 'ke-plan' });
  const open = button('🛠 Открыть студию', 'btn primary', () => openStudio(open), 'План во всё окно: комнаты, мебель, двери и окна, участок, дизайн');
  const tabs = element('div', { className: 'ke-cardtabs', role: 'tablist', 'aria-label': 'Этажи' }, floors.map(item => {
    const tab = element('button', { type: 'button', className: `ke-cardtab${item === floor ? ' on' : ''}`, role: 'tab', 'aria-selected': String(item === floor), text: levelName(item.level) });
    tab.addEventListener('click', () => { state.planLevel = item.level; ctx.render(); });
    return tab;
  }));
  const picture = element('div', { className: 'ke-plan-scroll ke-plan-preview' }, [planSvg(floor, {
    house: entry.name,
    selected: floor.rooms.find(room => room.entryId === roomEntryId && roomEntryId)?.id,
    onPick: id => openStudio(picture, id),
  })]);
  view.append(element('div', { className: 'ke-studio-head' }, [tabs, open]), picture,
    element('p', { className: 'muted ku-small', text: 'Нажми на комнату, чтобы открыть студию сразу на ней.' }));
  return view;
}

/** deps: { ctx, enc(), invoke(name, payload), attempt(run, doneText), state (kept between redraws), openEntry(id) } */
export function renderPlanTab(data, entry, { ctx, enc, invoke, attempt, state, openEntry, roomEntryId = '' }) {
  const drawn = (state.planDrawing = (state.planDrawing ?? 0) + 1); // which drawing of the tab this is
  const view = element('div', { className: `ke-plan${state.planFull && entry.plan ? ' ke-full' : ''}` });
  // the browser left the full screen by itself (Esc): the plan is the usual size again
  if (!state.planWatched) { state.planWatched = true; watchBigViewExit(() => { if (state.planFull) { state.planFull = false; setBigView(state.planAnchor, false); ctx.render(); } }); }
  // the node the browser is told about must be one that stands in the window now
  if (state.planFull) state.planAnchor = view;
  const leaveFull = () => { if (state.planFull) { state.planFull = false; setBigView(state.planAnchor, false); } };
  const records = roomRecords(data, entry);
  const plan = entry.plan ?? null;
  const save = next => { enc().apply(current => savePlan(current, entry.id, next ? shareStairs(next) : next), { silent: true }); ctx.render(); };
  /**
   * What is typed goes into the thing the field was drawn for at once, without drawing the tab anew: a press on the picture keeps
   * the focus where it was, and a field that was saved only on leaving it took its words to the wrong thing.
   */
  const write = (target, changes) => { Object.assign(target, changes); enc().apply(current => savePlan(current, entry.id, plan), { silent: true }); };
  const nextSeed = () => (plan?.seed ?? 0) + 1;
  const act = actions({ attempt, state });
  /** Replacing a plan arranged by hand asks for a second press. */
  const replace = (key, label, run, title, options) => act(state.planArmed === key ? 'Точно? План заменится' : label, async () => {
    if (plan && state.planArmed !== key) { state.planArmed = key; ctx.render(); return; }
    state.planArmed = '';
    await run();
  }, title, options);

  const floorsSelect = element('select', { 'aria-label': 'Сколько этажей у случайного дома' }, [1, 2, 3].map(n => element('option', { value: String(n), text: `${n} эт.`, selected: n === (state.planFloors ?? 2) })));
  floorsSelect.addEventListener('change', () => { state.planFloors = Number(floorsSelect.value); });
  const makeRow = element('div', { className: 'ku-row ke-plan-make' }, [
    ...(records.length ? [
      replace('cards', `🏠 Построить из карточек (${records.length})`, () => save(keepFurniture(plan, buildPlan(records, { seed: plan ? nextSeed() : 0 }))), 'Комнаты раскладываются по этажам по их названиям; повторное нажатие даёт другой порядок', { primary: !plan }),
      replace('read', state.planBusy ? 'Читаю описания…' : '✨ По описаниям (модель)', async () => {
        state.planBusy = true; ctx.render();
        try {
          const hinted = await invoke('onPlanRead', { house: { name: entry.name, text: textOf(entry) }, rooms: records });
          save(keepFurniture(plan, buildPlan(hinted, { seed: nextSeed() })));
        } finally { state.planBusy = false; ctx.render(); }
      }, 'Вспомогательная модель читает описания и решает, на каком этаже комната, какая первая от входа и что рядом (тратит токены)'),
    ] : [element('span', { className: 'muted ku-small', text: 'Внутри этой записи пока нет комнат: можно сочинить дом.' })]),
    floorsSelect,
    replace('random', '🎲 Случайный дом', () => { const seed = nextSeed(); save(buildPlan(randomRooms({ floors: state.planFloors ?? 2, seed }), { seed })); }, 'Придуманный дом: комнаты потом можно переименовать и записать карточками'),
  ]);
  if (!plan) {
    view.append(makeRow);
    // from nothing: an empty floor to arrange by hand, or rooms invented from a wish
    const wish = element('input', { type: 'text', value: state.planWish ?? '', placeholder: 'двухэтажный дом на восемь жильцов, гараж справа', 'aria-label': 'Какой дом придумать', maxLength: 1000 });
    wish.addEventListener('input', () => { state.planWish = wish.value; });
    view.append(element('div', { className: 'ku-row ke-plan-tools' }, [
      act('▢ Пустой план', () => save({ seed: 0, floors: [{ level: 1, rooms: [{ id: `room-new-${Date.now().toString(36)}`, name: 'Новая комната', kind: 'room', x: 1, y: 1, w: 5, h: 4 }] }] }), 'Расставить комнаты самой: коридор и лестница по желанию'),
      wish,
      act(state.planBusy ? 'Придумываю…' : '✨ Придумать по описанию', async () => {
        state.planBusy = true; ctx.render();
        try { save(buildPlan(await invoke('onPlanIdea', { wish: state.planWish ?? '', house: { name: entry.name, text: textOf(entry) } }), { seed: 1 })); }
        finally { state.planBusy = false; ctx.render(); }
      }, 'Вспомогательная модель предложит комнаты по вашим словам (тратит токены)'),
    ]));
    view.append(element('p', { className: 'muted', text: 'Плана ещё нет. После постройки комнаты можно двигать и растягивать мышкой; описание «где что» запишется в раздел карточки и уйдёт модели, когда сцена в этом доме.' }));
    return view;
  }

  // opened from a room of this house: its floor is shown and the room is picked, once per opening of the tab
  if (roomEntryId && state.planFocusedFor !== roomEntryId) {
    state.planFocusedFor = roomEntryId;
    for (const level of plan.floors) {
      const room = level.rooms.find(item => item.entryId === roomEntryId);
      if (room) { state.planLevel = level.level; state.planRoom = room.id; break; }
    }
  }
  const floor = plan.floors.find(item => item.level === state.planLevel) ?? plan.floors.find(item => item.level === 1) ?? plan.floors[0];
  const tabs = element('div', { className: 'ke-cardtabs', role: 'tablist', 'aria-label': 'Этажи' }, plan.floors.map(item => {
    const tab = element('button', { type: 'button', className: `ke-cardtab${item === floor ? ' on' : ''}`, role: 'tab', 'aria-selected': String(item === floor), text: levelName(item.level) });
    tab.addEventListener('click', () => { state.planLevel = item.level; state.planRoom = ''; ctx.render(); });
    return tab;
  }));
  const withRooms = rooms => ({ ...plan, floors: plan.floors.map(item => (item === floor ? { ...item, rooms } : item)) });
  const changeRoom = (id, changes) => {
    // a room moved as a whole takes the rooms inside it along
    const was = floor.rooms.find(room => room.id === id);
    const moved = was && 'x' in changes && changes.w === was.w && changes.h === was.h;
    const inside = room => { for (let holder = holderOf(floor, room); holder; holder = holderOf(floor, holder)) if (holder.id === id) return true; return false; };
    let next = withRooms(floor.rooms.map(room => (room.id === id ? { ...room, ...changes }
      : moved && inside(room) ? { ...room, x: room.x + changes.x - was.x, y: room.y + changes.y - was.y } : room)));
    // one staircase is on two floors: it moves on both
    if (was?.kind === 'stairs' && was.link) next = changeStairs(next, id, changes);
    // rooms built opposite each other get the corridor between them by themselves
    if (was?.kind === 'room' && ['x', 'y', 'w', 'h'].some(key => key in changes)) {
      const now = next.floors.find(item => item.level === floor.level);
      const { floor: grown, made } = autoCorridors(now, id);
      if (made) { next = { ...next, floors: next.floors.map(item => (item === now ? grown : item)) }; state.planNote = 'Между комнатами проложен коридор: убрать его можно кнопкой «Удалить коридор».'; }
    }
    save(next);
  };
  const selected = floor.rooms.find(room => room.id === state.planRoom);
  const itemsOf = id => floor.rooms.find(room => room.id === id)?.items ?? [];
  const changeItem = (roomId, itemId, changes) => changeRoom(roomId, { items: itemsOf(roomId).map(item => (item.id === itemId ? { ...item, ...changes } : item)) });
  // one thing is picked at a time: a room, a piece of furniture, or a window or door
  const pickThing = (roomId, itemId = '', openingId = '', part = 0) => {
    if (itemId !== state.planItem) { state.planSeparate = false; state.planCorners = false; }
    if (itemId !== state.planItem || part !== state.planPart) state.planCorner = -1;
    state.planDraw = null;
    state.planJoin = '';
    // a room picked while another is shown close: the picture follows, or the new things would go into a room that is not the picked one
    const picked = floor.rooms.find(room => room.id === roomId);
    const insideZoom = picked && (() => { for (let holder = holderOf(floor, picked); holder; holder = holderOf(floor, holder)) if (holder.id === state.planZoom) return true; return false; })();
    if (picked && state.planZoom && roomId !== state.planZoom && !insideZoom) state.planZoom = roomId;
    Object.assign(state, { planRoom: roomId, planItem: itemId, planOpening: openingId, planPart: part });
    if (itemId) state.planTab = 'furniture'; else if (openingId) state.planTab = 'openings';
  };
  /** The shapes of a piece have changed. Pieces never join by themselves: «Соединить» does it when asked. */
  const saveParts = (roomId, itemId, parts) => {
    const room = floor.rooms.find(item => item.id === roomId);
    changeRoom(roomId, { items: itemsOf(roomId).map(item => (item.id === itemId ? { ...item, parts: parts.map(part => fitPart(part, room)) } : item)) });
  };
  /** The drawn points become a shape: of a new piece, or one more of the piece being built. */
  const endDraw = () => {
    const { roomId, target, points } = state.planDraw;
    const room = floor.rooms.find(item => item.id === roomId);
    const shape = polyFrom(points, room);
    if (!shape) { state.planNote = 'Этими точками ничего не обведено: нужно хотя бы три, и не в одну линию.'; ctx.render(); return; }
    const items = itemsOf(roomId);
    const old = items.find(item => item.id === target);
    const id = old?.id ?? `item-${Date.now().toString(36)}-${items.length}`;
    const next = old ? items.map(item => (item === old ? { ...old, parts: [...old.parts, shape] } : item)) : [...items, { id, name: 'Новая вещь', parts: [shape] }];
    state.planNote = '';
    pickThing(roomId, id, '', old ? old.parts.length : 0);
    changeRoom(roomId, { items: next });
  };
  /** Windows and doors of a room are changed as its own; the door it got by itself becomes one of them. */
  const changeOpenings = (roomId, change) => {
    const room = floor.rooms.find(item => item.id === roomId);
    const openings = change(ownOpenings(floor, room));
    changeRoom(roomId, { openings, ownDoors: true });
  };
  /** «Соединить»: the piece pressed next goes into the one it was asked for. */
  const joinWith = (roomId, otherId) => {
    const items = itemsOf(roomId);
    const first = state.planJoin;
    if (!items.some(item => item.id === first) || otherId === first) return false;
    const joined = joinItems(items, first, otherId);
    state.planNote = joined ? 'Соединено в одну вещь.' : `Слишком много фигур: в одной вещи не больше ${ITEM_LIMITS.parts}.`;
    pickThing(roomId, first);
    if (joined) changeRoom(roomId, { items: joined }); else ctx.render();
    return true;
  };
  const tool = Object.hasOwn(OPENINGS, state.planTool ?? '') ? state.planTool : '';
  // the ground under the floor only grows while the card is open: moving a room does not rescale the picture
  const grown = state.planCanvas?.[`${entry.id}|${floor.level}`] ?? { w: 32, h: 16 };
  const ground = {
    w: Math.max(grown.w, Math.ceil((Math.max(0, ...floor.rooms.map(room => room.x + room.w)) + 2) / 8) * 8),
    h: Math.max(grown.h, Math.ceil((Math.max(0, ...floor.rooms.map(room => room.y + room.h)) + 2) / 4) * 4),
  };
  state.planCanvas = { ...state.planCanvas, [`${entry.id}|${floor.level}`]: ground };
  // the room shown close, while it is on this floor
  const zoomed = floor.rooms.find(room => room.id === state.planZoom);
  const ghost = floor.level > 0 && state.planGhost !== false ? floorBelow(plan, floor.level) : null;
  const picture = element('div', { className: 'ke-plan-scroll' }, [planSvg(floor, {
    below: ghost,
    house: entry.name, selected: selected?.id, canvas: ground, focus: zoomed?.id,
    onWall: (a, b) => save({ ...plan, floors: plan.floors.map(item => (item === floor ? toggleWall(floor, a, b) : item)) }),
    onPick: id => { pickThing(id); ctx.render(); },
    onChange: (id, box) => { pickThing(id); changeRoom(id, box); },
    pickedItem: state.planItem, pickedPart: state.planPart ?? 0, separate: Boolean(state.planSeparate),
    onItem: (roomId, itemId, part) => { if (state.planJoin && joinWith(roomId, itemId)) return; pickThing(roomId, itemId, '', part); ctx.render(); },
    onParts: (roomId, itemId, parts, part) => { pickThing(roomId, itemId, '', part); saveParts(roomId, itemId, parts); },
    corners: Boolean(state.planCorners), pickedCorner: state.planCorner ?? -1,
    onCorner: (roomId, itemId, part, corner) => { pickThing(roomId, itemId, '', part); state.planCorner = corner; ctx.render(); },
    onShape: (roomId, itemId, part, shape, corner) => { state.planPart = part; state.planCorner = corner; saveParts(roomId, itemId, itemsOf(roomId).find(item => item.id === itemId).parts.map((other, index) => (index === part ? shape : other))); },
    ...(state.planDraw && zoomed?.id === state.planDraw.roomId ? {
      draw: state.planDraw,
      onDraw: (x, y) => {
        const point = [Math.min(zoomed.w, Math.max(0, Math.round(x * 4) / 4)), Math.min(zoomed.h, Math.max(0, Math.round(y * 4) / 4))];
        const { points } = state.planDraw;
        const same = other => other && other[0] === point[0] && other[1] === point[1];
        if (points.length > 2 && same(points[0])) { endDraw(); return; }
        if (!same(points.at(-1)) && points.length < ITEM_LIMITS.points) state.planDraw = { ...state.planDraw, points: [...points, point] };
        ctx.render();
      },
      onDrawEnd: endDraw,
    } : {}),
    pickedOpening: state.planOpening,
    onOpening: (roomId, id) => { pickThing(roomId, '', id); ctx.render(); },
    onOpeningMove: (roomId, id, spot) => { pickThing(roomId, '', id); changeOpenings(roomId, list => list.map(item => (item.id === id ? { ...item, ...spot } : item))); },
    ...(tool ? { onPlace: (roomId, side, at) => {
      const id = `${tool}-${Date.now().toString(36)}-${floor.rooms.length}`; // the tool stays on: click as many walls as needed
      pickThing(roomId, '', id);
      changeOpenings(roomId, list => [...list, { id, kind: tool, side, at, w: OPENINGS[tool][2] }]);
    } } : {}),
  })]);
  const zoomTo = zoomed && (!selected || selected === zoomed) ? null : selected;
  // any room can be picked here, even one that cannot be reached on the picture
  const chooser = element('select', { 'aria-label': 'Выбрать комнату' }, [element('option', { value: '', text: 'Выбрать комнату…' }),
    ...floor.rooms.map(room => element('option', { value: room.id, text: shortRoom(room.name, entry.name), selected: room === selected }))]);
  chooser.addEventListener('change', () => { pickThing(chooser.value); state.planZoom = state.planZoom && chooser.value; ctx.render(); });
  const bar = element('div', { className: 'ku-row ke-plan-bar' }, [
    chooser,
    ...(zoomTo ? [button(`🔍 Приблизить: ${shortRoom(zoomTo.name, entry.name)}`, 'btn small primary', () => { state.planZoom = zoomTo.id; ctx.render(); }, 'Показать эту комнату крупно, с сеткой по полметра')] : []),
    ...(zoomed ? [button('↩ Весь этаж', 'btn small', () => { state.planZoom = ''; ctx.render(); }, 'Снова показать этаж целиком')] : []),
    button(state.planFull ? '✓ Готово' : '⛶ На весь экран', `btn small${state.planFull ? ' primary' : ''}`, event => { state.planFull = !state.planFull; state.planAnchor = event.currentTarget; setBigView(event.currentTarget, state.planFull); ctx.render(); }, state.planFull ? 'Закрыть студию: всё уже сохранено' : 'План на весь экран'),
    element('span', { className: 'muted ku-small', text: state.planJoin ? 'Нажми на вещь, которую присоединить к выбранной.' : state.planDraw && zoomed ? 'Ставь точки по контуру вещи (шаг 0,25 м). Замкни нажатием на первую точку или кнопкой «Готово».' : state.planCorners ? 'Тяни угол мышкой. Пустой кружок на стороне добавляет угол. Нажми на угол, чтобы скруглить или срезать его. Если фигур несколько, сначала нажми на нужную.' : tool ? `Нажми на стену там, где нужно: ${OPENINGS[tool][1].toLowerCase()}.` : zoomed ? 'Клетка — полметра. Приближённая комната не сдвигается; растянуть её можно за кружок в углу.' : !selected ? 'Нажми на комнату, и появится кнопка «Приблизить». Комнаты, мебель, окна и двери тянутся мышкой.' : 'Тяни комнату, мебель, окно или дверь, чтобы передвинуть. Нажми на стену между комнатами, чтобы убрать её или вернуть.' }),
  ]);
  const tools = element('div', { className: 'ku-row ke-plan-tools' });
  if (selected) {
    const name = element('input', { type: 'text', value: selected.name, maxLength: 120, 'aria-label': 'Название комнаты' });
    name.addEventListener('input', () => { if (name.value.trim()) write(selected, { name: name.value.trim() }); });
    // the picture shows the new name once the field is left
    name.addEventListener('change', () => { if (drawn === state.planDrawing) ctx.render(); });
    const level = element('select', { 'aria-label': 'Этаж комнаты' }, [...new Set([-1, 0, ...plan.floors.map(item => item.level), Math.max(1, ...plan.floors.map(item => item.level)) + 1])].sort((a, b) => a - b).map(n => element('option', { value: String(n), text: levelName(n), selected: n === floor.level })));
    level.addEventListener('change', () => attempt(async () => {
      const target = Number(level.value);
      if (target === floor.level) return;
      const floors = plan.floors.map(item => ({ ...item, rooms: item.rooms.filter(room => room.id !== selected.id) }));
      let goal = floors.find(item => item.level === target);
      if (!goal) { goal = { id: `floor-${target}`, level: target, rooms: [] }; floors.push(goal); }
      goal.rooms.push({ ...selected, x: 0, y: Math.max(0, ...goal.rooms.map(room => room.y + room.h)) });
      state.planLevel = target;
      save({ ...plan, floors: floors.filter(item => item.rooms.length) });
    }));
    const record = data.entries.find(item => item.id === selected.entryId);
    tools.append(name, level,
      record ? act('Открыть карточку', () => { leaveFull(); openEntry(record.id); }, `Карточка «${record.name}»`)
        : selected.kind === 'room' || selected.kind === 'balcony' ? act('Создать карточку', () => {
          let made;
          enc().apply(current => {
            const added = addEntry(current, { worldId: entry.worldId, type: 'room', name: `${selected.name} (${entry.name})`, parentId: entry.id });
            made = added.entry;
            return savePlan(added.data, entry.id, withRooms(floor.rooms.map(room => (room.id === selected.id ? { ...room, entryId: added.entry.id, name: added.entry.name } : room))));
          });
          ctx.render();
          return made;
        }, 'Завести запись этой комнаты внутри дома: её можно описать и отмечать «Мы здесь»') : element('span'),
      act(`🗑 Удалить ${{ corridor: 'коридор', stairs: 'лестницу', balcony: 'балкон' }[selected.kind] ?? 'комнату'}`, () => { pickThing(''); save(removeRoom(plan, selected.id)); }, selected.kind === 'stairs' && selected.link ? 'Лестница уйдёт со всех этажей, где она показана' : 'Убрать с плана вместе с мебелью; карточка комнаты останется'));
    if (selected.kind === 'room' || selected.kind === 'balcony') {
      const balcony = element('input', { type: 'checkbox', checked: selected.kind === 'balcony' });
      balcony.addEventListener('change', () => changeRoom(selected.id, { kind: balcony.checked ? 'balcony' : 'room' }));
      tools.append(element('label', { className: 'ke-town-tick', title: 'Открытая площадка снаружи: рисуется с перилами, а модель знает, откуда на неё выходят' }, [balcony, element('span', { text: 'Это балкон' })]));
    }
    if (selected.kind === 'stairs') {
      const under = element('input', { type: 'checkbox', checked: Boolean(selected.under) });
      under.addEventListener('change', () => changeRoom(selected.id, { under: under.checked }));
      tools.append(act('⟳ Повернуть', () => changeRoom(selected.id, turnStairs(selected)), 'Лестница поворачивается на четверть оборота; стрелка показывает подъём'),
        element('label', { className: 'ke-town-tick', title: 'Лестница рисуется пунктиром, без стен, а модель знает, что под ней проходят' }, [under, element('span', { text: 'Под ней можно пройти' })]));
    }
  } else tools.append(element('span', { className: 'muted ku-small', text: 'Нажми на комнату, чтобы переименовать её или растянуть за кружок в углу.' }));
  tools.append(act('＋ Комната', () => {
    const id = `room-new-${Date.now().toString(36)}`;
    // while a room is shown close, the new one appears inside it
    const holder = zoomed && (zoomed.kind === 'room' || zoomed.kind === 'corridor') ? zoomed : null;
    let box = { x: 0, y: Math.max(0, ...floor.rooms.map(room => room.y + room.h)), w: 4, h: 3.5 };
    if (holder) {
      const w = Math.min(2, holder.w - 0.5);
      const h = Math.min(2, holder.h - 0.5);
      if (w < 1 || h < 1) { state.planNote = 'Комната слишком мала: внутри неё помещение не поместится.'; ctx.render(); return; }
      const others = floor.rooms.filter(room => holderOf(floor, room)?.id === holder.id);
      const spots = [[1, 0], [0, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1], [0.5, 0.5]].map(([u, v]) => ({ x: holder.x + Math.round(u * (holder.w - w) * 2) / 2, y: holder.y + Math.round(v * (holder.h - h) * 2) / 2, w, h }));
      box = spots.find(spot => !others.some(room => spot.x < room.x + room.w && room.x < spot.x + spot.w && spot.y < room.y + room.h && room.y < spot.y + spot.h)) ?? spots.at(-1);
    }
    pickThing(id);
    save(withRooms([...floor.rooms, { id, name: 'Новая комната', kind: 'room', ...box }]));
  }, 'Новая комната на этом этаже; в приближённой комнате — внутри неё'),
  act('＋ Балкон', () => {
    const id = `balcony-${Date.now().toString(36)}`;
    // along the first free side of the picked room, else under the floor
    const base = selected?.kind === 'room' ? selected : null;
    const free = box => box.x >= 0 && box.y >= 0 && !floor.rooms.some(room => box.x < room.x + room.w && room.x < box.x + box.w && box.y < room.y + room.h && room.y < box.y + box.h);
    const beside = base ? [
      { x: base.x, y: base.y + base.h, w: base.w, h: 1.5 }, { x: base.x, y: base.y - 1.5, w: base.w, h: 1.5 },
      { x: base.x + base.w, y: base.y, w: 1.5, h: base.h }, { x: base.x - 1.5, y: base.y, w: 1.5, h: base.h },
    ].find(free) : null;
    const box = beside ?? { x: 0, y: Math.max(0, ...floor.rooms.map(room => room.y + room.h)), w: 4, h: 1.5 };
    state.planZoom = '';
    pickThing(id);
    save(withRooms([...floor.rooms, { id, name: 'Балкон', kind: 'balcony', ...box }]));
  }, 'Балкон у выбранной комнаты (если сторона свободна), иначе внизу этажа'),
  ...[['corridor', '＋ Коридор', 'Коридор', 10, 2], ['stairs', '＋ Лестница', 'Лестница', 3, 3]].map(([kind, label, name, w, h]) => act(label, () => {
    const id = `${kind}-${Date.now().toString(36)}`;
    state.planRoom = id;
    save(withRooms([...floor.rooms, { id, name, kind, ...(kind === 'stairs' ? { link: id } : {}), x: 0, y: Math.max(0, ...floor.rooms.map(room => room.y + room.h)), w, h }]));
  }, kind === 'stairs' ? 'Лестница одна: она показывается и на этаже выше' : `${name} на этом этаже`)),
  act('＋ Этаж', () => {
    const level = Math.max(0, ...plan.floors.map(item => item.level)) + 1;
    state.planLevel = level;
    state.planRoom = '';
    save({ ...plan, floors: [...plan.floors, { id: `floor-${level}`, level, rooms: [{ id: `room-new-${Date.now().toString(36)}`, name: 'Новая комната', kind: 'room', x: 1, y: 1, w: 5, h: 4 }] }] });
  }, 'Ещё один этаж сверху'),
  act(state.planArmed === `floor-${floor.level}` ? 'Точно? Этаж удалится' : `🗑 Удалить ${floor.level > 0 ? 'этаж' : levelName(floor.level).toLowerCase()}`, () => {
    if (state.planArmed !== `floor-${floor.level}`) { state.planArmed = `floor-${floor.level}`; ctx.render(); return; }
    state.planArmed = ''; pickThing(''); state.planLevel = undefined;
    const floors = plan.floors.filter(item => item !== floor);
    if (!floors.length) leaveFull();
    save(floors.length ? { ...plan, floors } : null);
  }, `«${levelName(floor.level)}» уйдёт с плана со всеми комнатами и мебелью; карточки комнат останутся`),
  replace('remove', '🗑 Убрать план', () => { state.planRoom = ''; leaveFull(); save(null); }, 'Убрать план и его описание из карточки; карточки комнат останутся'));

  const furnish = element('div', { className: 'ke-plan-furnish' });
  const openingsBox = element('div', { className: 'ke-plan-furnish' });
  const field = (value, max, label, typed, placeholder = '') => {
    const input = element('input', { type: 'text', value, maxLength: max, placeholder, 'aria-label': label });
    input.addEventListener('input', () => typed(input.value));
    input.addEventListener('change', () => { if (drawn === state.planDrawing) ctx.render(); });
    return input;
  };
  const tick = (label, checked, change, title) => {
    const box = element('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => change(box.checked));
    return element('label', { className: 'ke-town-tick', title }, [box, element('span', { text: label })]);
  };
  const startDraw = (target, room) => {
    pickThing(room.id, target);
    state.planTool = '';
    state.planZoom = room.id;
    state.planDraw = { roomId: room.id, target, points: [] };
    ctx.render();
  };
  const shapes = (label, run, disabled, target = '', room = selected) => element('div', { className: 'ku-row ke-plan-add' }, [
    element('span', { className: 'muted ku-small', text: label }),
    ...Object.entries(SHAPES).map(([shape, [sign, title]]) => {
      const add = button(sign, 'btn small', () => run(shape), `${label} ${title.toLowerCase()}`);
      add.disabled = disabled;
      return add;
    }),
    Object.assign(button('✏ Нарисовать', 'btn small', () => startDraw(target, room), `${label} нарисовать`), { disabled }),
  ]);
  // new things go into the room that is shown close, else into the picked one
  const home = zoomed ?? selected;
  if (home) {
    const there = itemsOf(home.id);
    const full = there.length >= ITEM_LIMITS.perRoom;
    const nextId = () => `item-${Date.now().toString(36)}-${there.length}`;
    // the rooms inside this one are no place for a new thing
    const taken = floor.rooms.filter(room => holderOf(floor, room)?.id === home.id).map(room => ({ parts: [{ x: room.x - home.x, y: room.y - home.y, w: room.w, h: room.h }] }));
    const put = made => {
      pickThing(home.id, made.id);
      state.planTool = '';
      changeRoom(home.id, { items: [...there, made] });
    };
    // the catalogue: pieces with a size, a form and a description; a card puts as many as asked at free places
    const putMany = entry => {
      const times = Math.min(10, Math.max(1, state.planCount ?? 1));
      let around = [...there, ...taken];
      const made = [];
      for (let n = 0; n < times && there.length + made.length < ITEM_LIMITS.perRoom; n += 1) {
        const piece = placeTemplate(around, entry.template ?? catalogTemplate(entry), `${nextId()}-${n}`, home);
        around = [...around, piece];
        made.push(piece);
      }
      if (!made.length) { state.planNote = `В комнате уже ${ITEM_LIMITS.perRoom} вещей: больше не помещается.`; ctx.render(); return; }
      state.planNote = made.length < times ? `Поставлено ${made.length} из ${times}: в комнате не больше ${ITEM_LIMITS.perRoom} вещей.` : made.length > 1 ? `Поставлено: ${made.length} × «${entry.name}». Они стоят друг за другом, разведи их мышкой.` : '';
      pickThing(home.id, made.at(-1).id);
      state.planTool = '';
      changeRoom(home.id, { items: [...there, ...made] });
    };
    const search = element('input', { type: 'search', value: state.planQuery ?? '', placeholder: 'Найти: диван, ванна, стекло…', 'aria-label': 'Поиск по каталогу мебели' });
    const count = element('input', { type: 'number', min: 1, max: 10, step: 1, value: String(state.planCount ?? 1), 'aria-label': 'Сколько штук ставить за раз' });
    count.addEventListener('change', () => { state.planCount = Math.min(10, Math.max(1, Math.round(Number(count.value)) || 1)); count.value = String(state.planCount); });
    const grid = element('div', { className: 'ke-cat-grid' });
    const none = element('p', { className: 'muted ku-small', text: 'Такого в каталоге нет: возьми похожее или пустую болванку, а потом назови её.', hidden: true });
    // what she saved herself from a built piece stands among the cards, in «Мои вещи»
    const mine = (data.furnitureTemplates ?? []).map(template => ({ id: `mine-${template.id}`, cat: 'mine', sign: '⭐', name: template.name, ...templateSize(template), look: template.look, template }));
    const everything = [...CATALOG, ...mine];
    const cards = everything.map(entry => {
      const card = element('button', { type: 'button', className: 'ke-cat-card', 'aria-label': `Поставить: ${entry.name}`, title: `${entry.name}, ${sizeText(entry)}${entry.look ? `. ${Object.values(entry.look).join(', ')}` : entry.template ? '. Твоя вещь' : '. Пустая форма: название и описание дашь ты'}`, disabled: full }, [
        element('span', { className: 'ico', text: entry.sign }), element('strong', { text: entry.name }), element('small', { text: sizeText(entry) })]);
      card.addEventListener('click', () => putMany(entry));
      return [entry, card];
    });
    grid.append(...cards.map(([, card]) => card));
    const categories = [['', '🗂', 'Все'], ...(mine.length ? [['mine', '⭐', `Мои вещи (${mine.length})`]] : []), ...CATALOG_CATEGORIES].map(([key, sign, title]) => [key, button(`${sign} ${title}`, 'btn small', () => { state.planCat = key; show(); }, `Показать: ${title.toLowerCase()}`)]);
    const show = () => {
      const found = new Set(searchCatalog(search.value, state.planCat ?? '', everything).map(entry => entry.id));
      for (const [entry, card] of cards) card.hidden = !found.has(entry.id);
      none.hidden = found.size > 0;
      for (const [key, chip] of categories) chip.classList.toggle('primary', key === (state.planCat ?? ''));
    };
    search.addEventListener('input', () => { state.planQuery = search.value; show(); });
    show();
    // while a piece is picked its description is what is wanted, so the catalogue folds
    furnish.append(element('details', { className: 'ke-studio-block ke-catalog', open: !state.planItem }, [
      element('summary', { text: `Каталог мебели (${CATALOG.length})` }),
      element('div', { className: 'ku-row' }, [search, element('label', { className: 'ke-studio-field ke-count' }, [element('span', { text: 'штук за раз' }), count])]),
      element('div', { className: 'ke-chips' }, categories.map(([, chip]) => chip)), grid, none]));
    if (state.planNote) furnish.append(element('p', { className: 'ku-small', text: state.planNote }));
    const row = shapes('Новая вещь:', shape => put(newItem([...there, ...taken], shape, nextId(), home)), full, '', home);
    row.append(Object.assign(button('▦ Ковёр', 'btn small', () => put(newRug(nextId(), home)), 'Постелить ковёр: он лежит под мебелью'), { disabled: full }),
      ...(zoomed ? [element('span', { className: 'muted ku-small', text: `в «${shortRoom(home.name, entry.name)}»` })] : []));
    furnish.append(row);
    // templates: pieces kept with their size, shape, name and description; they are the same in every house
    const templates = data.furnitureTemplates ?? [];
    if (templates.length) {
      const metres = value => String(Math.round(value * 100) / 100).replace('.', ',');
      const chosen = templates.find(template => template.id === state.planTemplate) ?? templates[0];
      const pick = element('select', { 'aria-label': 'Шаблон вещи' }, templates.map(template => { const { w, h } = templateSize(template); return element('option', { value: template.id, text: `${template.name} (${metres(w)}×${metres(h)} м)`, selected: template === chosen }); }));
      pick.addEventListener('change', () => { state.planTemplate = pick.value; });
      const put = Object.assign(act('＋ Поставить', () => {
        // the one standing in the list now, not the one it showed when the tab was drawn
        const made = placeTemplate([...there, ...taken], templates.find(template => template.id === pick.value) ?? chosen, nextId(), home);
        pickThing(home.id, made.id);
        state.planTool = '';
        changeRoom(home.id, { items: [...there, made] });
      }, 'Поставить вещь из шаблона: с размером, формой, названием и описанием'), { disabled: full });
      furnish.append(element('div', { className: 'ku-row ke-plan-add' }, [element('span', { className: 'muted ku-small', text: 'Из шаблона:' }), pick, put,
        act('🗑 Удалить шаблон', () => { state.planTemplate = ''; enc().apply(current => removeFurnitureTemplate(current, pick.value), { silent: true }); ctx.render(); }, 'Убрать шаблон из списка; вещи на планах остаются')]));
    }
  }
  if (selected) {
    const items = itemsOf(selected.id);
    const item = items.find(other => other.id === state.planItem);
    const opening = ownOpenings(floor, selected).find(other => other.id === state.planOpening);
    if (state.planDraw?.roomId === selected.id) {
      const { points } = state.planDraw;
      furnish.append(element('div', { className: 'ku-row ke-plan-tools' }, [
        element('span', { className: 'muted ku-small', text: `Точек: ${points.length}` }),
        Object.assign(act('✓ Готово', endDraw, 'Замкнуть фигуру', { primary: true }), { disabled: points.length < 3 }),
        Object.assign(act('↶ Убрать точку', () => { state.planDraw = { ...state.planDraw, points: points.slice(0, -1) }; ctx.render(); }, 'Убрать последнюю точку'), { disabled: !points.length }),
        act('✕ Не рисовать', () => { state.planDraw = null; ctx.render(); }),
      ]));
    }
    if (item) {
      const part = Math.min(state.planPart ?? 0, item.parts.length - 1);
      const setParts = parts => saveParts(selected.id, item.id, parts);
      const shape = item.parts[part];
      const points = cornersOf(shape);
      const corner = points?.[state.planCorner];
      const reshape = next => setParts(item.parts.map((other, index) => (index === part ? next : other)));
      furnish.append(element('div', { className: 'ku-row ke-plan-tools' }, [
        field(item.name, ITEM_LIMITS.name, 'Название вещи', value => write(item, { name: value })),
        field(item.note ?? '', ITEM_LIMITS.note, 'Короткое описание вещи', value => write(item, { note: value }), 'твоя пометка: тут лежат ключи, продавленный'),
        tick('Ковёр', Boolean(item.rug), checked => changeItem(selected.id, item.id, { rug: checked }), 'Лежит на полу под мебелью; на него можно ставить вещи'),
        tick('Спрятано', Boolean(item.hidden), checked => changeItem(selected.id, item.id, { hidden: checked }), 'Модель узнает, что вещь не на виду и находится, только если её ищут'),
      ]),
      element('div', { className: 'ke-studio-block' }, [element('strong', { text: 'Из чего сделано (уходит модели)' }),
        element('div', { className: 'ke-look' }, LOOK_FIELDS.map(([key, title]) => element('label', { className: 'ke-studio-field' }, [element('span', { text: title }),
          field(item.look?.[key] ?? '', ITEM_LIMITS.look, title, value => { const next = { ...(item.look ?? {}) }; if (value.trim()) next[key] = value; else delete next[key]; write(item, { look: Object.keys(next).length ? next : undefined }); }, LOOK_HINTS[key])]))),
        (() => {
          const box = boundsOf(item.parts);
          const dim = (label, value, apply) => {
            const input = element('input', { type: 'number', min: 10, max: 2000, step: 5, value: String(Math.round(value * 100)), 'aria-label': label });
            input.addEventListener('change', () => { if (drawn === state.planDrawing && Number(input.value) > 0) apply(Number(input.value) / 100); });
            return element('label', { className: 'ke-studio-field' }, [element('span', { text: label }), input]);
          };
          return element('div', { className: 'ke-look' }, [dim('Ширина, см', box.w, value => setParts(resizeParts(item.parts, value, box.h, selected))), dim('Глубина, см', box.h, value => setParts(resizeParts(item.parts, box.w, value, selected)))]);
        })()]),
      shapes(`Добавить фигуру в «${item.name}»:`, shape => {
        state.planPart = item.parts.length;
        state.planSeparate = true;
        setParts([...item.parts, addPart(item.parts, shape, selected)]);
      }, item.parts.length >= ITEM_LIMITS.parts, item.id),
      element('div', { className: 'ku-row ke-plan-tools' }, [
        ...(item.parts.length > 1 ? [element('span', { className: 'muted ku-small', text: `Фигур в этой вещи: ${item.parts.length}. Они двигаются вместе.` }),
          tick('Двигать фигуры этой вещи по одной', Boolean(state.planSeparate), checked => { state.planSeparate = checked; ctx.render(); }, 'Без галочки вещь двигается целиком; с галочкой каждая её фигура отдельно, а выбранную можно растянуть за кружок')] : []),
        ...(state.planSeparate && item.parts.length > 1 ? [
          act('⟳ Повернуть фигуру', () => setParts(item.parts.map((other, index) => (index === part ? turnPart(other, selected) : other)))),
          act('✂ Отделить фигуру', () => {
            const alone = { id: `item-${Date.now().toString(36)}-${items.length}`, name: 'Новая вещь', parts: [item.parts[part]] };
            const rest = { ...item, parts: item.parts.filter((_, index) => index !== part) };
            pickThing(selected.id, alone.id);
            changeRoom(selected.id, { items: [...items.map(other => (other.id === item.id ? rest : other)), alone] });
          }, 'Выбранная фигура станет отдельной вещью'),
          act('Удалить фигуру', () => { state.planPart = 0; setParts(item.parts.filter((_, index) => index !== part)); }),
        ] : []),
        act(item.parts.length > 1 ? '⟳ Повернуть всю вещь' : '⟳ Повернуть', () => setParts(turnParts(item.parts, selected))),
        act(state.planCorners ? '✓ Углы готовы' : '◩ Править углы', () => {
          state.planCorners = !state.planCorners; state.planCorner = -1;
          if (state.planCorners) { state.planZoom = selected.id; state.planDraw = null; }
          ctx.render();
        }, 'Тянуть, добавлять, скруглять и срезать углы выбранной фигуры'),
        Object.assign(act(state.planJoin ? '✕ Не соединять' : '🔗 Соединить', () => {
          const join = state.planJoin ? '' : item.id;
          state.planDraw = null; state.planCorners = false; state.planTool = '';
          state.planJoin = join;
          ctx.render();
        }, items.length > 1 ? 'Присоединить к этой вещи другую: после кнопки нажми на неё' : 'В комнате пока одна вещь: соединять не с чем', { primary: Boolean(state.planJoin) }), items.length > 1 ? {} : { disabled: true }),
        ...(item.parts.length > 1 ? [act('✂ Разъединить', () => {
          const apart = splitItem(item, selected);
          pickThing(selected.id);
          state.planNote = `Разъединено на вещей: ${apart.length}. Новым дай названия.`;
          changeRoom(selected.id, { items: items.flatMap(other => (other.id === item.id ? apart : [other])) });
        }, 'Стоящие порознь части станут отдельными вещами; если всё слитно, отдельной станет каждая фигура')] : []),
        act('💾 Сохранить как шаблон', () => {
          let replaced = false;
          try { enc().apply(current => { const result = saveFurnitureTemplate(current, item); replaced = result.replaced; state.planTemplate = result.template.id; return result; }, { silent: true }); state.planNote = replaced ? `Шаблон «${item.name}» обновлён.` : `Шаблон «${item.name}» сохранён: он появится в списке «Из шаблона» в любом доме.`; } catch (error) { state.planNote = error.message; }
          ctx.render();
        }, 'Запомнить вещь: форму, размер, название и описание. Она появится в каталоге в категории «Мои вещи», её можно поставить в любую комнату любого дома'),
        act('🗑 Удалить вещь', () => { pickThing(selected.id); changeRoom(selected.id, { items: items.filter(other => other.id !== item.id) }); }),
      ]));
      if (state.planCorners && !points) furnish.append(element('p', { className: 'muted ku-small', text: 'У круга нет углов: выбери другую фигуру.' }));
      if (state.planCorners && corner) {
        const size = element('input', { type: 'number', min: ITEM_LIMITS.corner[0], max: ITEM_LIMITS.corner[1], step: 0.25, value: String(corner[3]), 'aria-label': 'Размер скругления или среза в метрах' });
        const index = state.planCorner;
        size.addEventListener('change', () => { if (drawn === state.planDrawing) reshape(styleCorner(shape, index, { size: Number(size.value) || 0.5 }, selected)); });
        furnish.append(element('div', { className: 'ku-row ke-plan-tools' }, [
          element('span', { className: 'muted ku-small', text: `Угол ${state.planCorner + 1}:` }),
          ...CORNERS.map((title, style) => act(title, () => reshape(styleCorner(shape, state.planCorner, { style }, selected)), `${title} угол`, { primary: corner[2] === style })),
          ...(corner[2] ? [element('span', { className: 'muted ku-small', text: 'размер (м):' }), size] : []),
          Object.assign(act('Убрать угол', () => { const next = removeCorner(shape, state.planCorner, selected); state.planCorner = -1; reshape(next); }), { disabled: points.length <= 3 }),
        ]));
      }
    }
    if (opening) {
      const [sign, title] = OPENINGS[opening.kind];
      const set = changes => changeOpenings(selected.id, list => list.map(other => (other.id === opening.id ? { ...other, ...changes } : other)));
      /** Words typed about a window or a door: it becomes the room's own first, then they go into it. */
      const describe = value => {
        if (!selected.ownDoors) Object.assign(selected, { openings: ownOpenings(floor, selected), ownDoors: true });
        const mine = selected.openings?.find(other => other.id === opening.id);
        if (mine) write(mine, { note: value });
      };
      const width = element('input', { type: 'number', min: 0.5, max: wallLength(selected, opening.side), step: 0.25, value: String(opening.w), 'aria-label': 'Ширина в метрах' });
      width.addEventListener('change', () => {
        const [clean] = cleanOpenings([{ ...opening, w: width.value }], selected);
        if (drawn === state.planDrawing) set({ w: clean.w, at: clean.at });
      });
      openingsBox.append(element('div', { className: 'ku-row ke-plan-tools' }, [
        element('span', { text: `${sign} ${title}, ширина (м):` }), width,
        field(opening.note ?? '', ITEM_LIMITS.note, `Описание: ${title.toLowerCase()}`, describe, opening.kind === 'door' ? 'железная, запирается на засов' : 'панорамное, вид на море'),
        act(`🗑 Удалить ${opening.kind === 'door' ? 'дверь' : 'окно'}`, () => { pickThing(selected.id); changeOpenings(selected.id, list => list.filter(other => other.id !== opening.id)); }),
      ]));
    }
    if ((items.length || selected.openings?.length) && !data.entries.some(other => other.id === selected.entryId)) furnish.append(element('p', { className: 'muted ku-small', text: 'У этой комнаты нет карточки, поэтому обстановка модели не уйдёт. Нажмите «Создать карточку».' }));
  }

  // the plan leads, the cards follow: empty ones are written by the plan, written ones are compared with it
  const empty = emptyRooms(data, plan);
  const written = records.filter(record => plan.floors.some(item => item.rooms.some(room => room.entryId === record.entryId)) && record.text.trim());
  const words = () => describePlan(plan, entry.name, aboutRooms(data, plan));
  // cards of rooms filed as natural places (what is outside the walls may well be one)
  const misfiled = data.entries.filter(item => item.type === 'object' && plan.floors.some(floorOf => floorOf.level !== 0 && floorOf.rooms.some(room => room.entryId === item.id)));
  const cards = element('div', { className: 'ku-row ke-plan-cards' }, [
    act(state.planBusy ? 'Пишу…' : `✍ Дописать карточки по плану (${empty.length})`, async () => {
      state.planBusy = true; ctx.render();
      try {
        const found = await invoke('onPlanWrite', { house: { name: entry.name, text: textOf(entry) }, plan: describePlan(plan, entry.name), furniture: planFurniture(plan, entry.name, { hidden: false }), rooms: empty.map(room => ({ name: room.name })) });
        enc().apply(current => fillRooms(current, entry.id, empty, found), { silent: true });
        state.planNote = `Написано карточек: ${found.length}.`;
      } finally { state.planBusy = false; ctx.render(); }
    }, 'Для комнат без описания модель напишет карточки, зная, где каждая стоит и что рядом. Уже написанное не трогается', { disabled: !empty.length }),
    act(state.planBusy ? 'Сверяю…' : '🔍 Сверить с карточками', async () => {
      state.planBusy = true; ctx.render();
      try {
        const found = await invoke('onPlanCheck', { plan: describePlan(plan, entry.name), furniture: planFurniture(plan, entry.name), rooms: written.map(record => ({ name: record.name, text: record.text })) });
        state.planIssues = { house: entry.id, items: found.map(item => ({ ...item, entryId: written[item.index].entryId, name: written[item.index].name })) };
        state.planNote = found.length ? `Расхождений: ${found.length}.` : 'Карточки не спорят с планом.';
      } finally { state.planBusy = false; ctx.render(); }
    }, 'Модель найдёт в карточках фразы о расположении, которые не сходятся с планом (тратит токены)', { disabled: !written.length }),
    ...(misfiled.length ? [act(`🛋 Перевести в «Помещения» (${misfiled.length})`, () => {
      enc().apply(current => misfiled.reduce((next, item) => updateEntry(next, item.id, { type: 'room' }).data, current), { silent: true });
      state.planNote = `Переведено карточек: ${misfiled.length}.`;
      ctx.render();
    }, 'Карточки комнат этого плана, записанные как «Природный объект», станут помещениями; тексты не меняются')] : []),
    ...(state.planNote ? [element('span', { className: 'muted ku-small', text: state.planNote })] : []),
  ]);
  const list = issueList(entry, { ctx, state, act, rewrite: item => {
    let done = true;
    enc().apply(current => { const next = fixPhrase(current, item.entryId, item.quote, item.fix); if (!next) { done = false; return current; } return savePlan(next.data, entry.id, plan); }, { silent: true });
    return done;
  } });

  // ---- the studio: a rail of tabs, a panel of the tab, the floor in the middle ----
  const TABS = [['rooms', '🏠', 'Комнаты'], ['furniture', '🛋', 'Мебель'], ['openings', '🚪', 'Двери и окна'], ['yard', '🌳', 'Участок'], ['design', '🎨', 'Дизайн'], ['text', '📝', 'Описание']];
  const tab = TABS.some(item => item[0] === state.planTab) ? state.planTab : 'rooms';
  const rail = element('nav', { className: 'ke-studio-rail', 'aria-label': 'Разделы планировки' }, TABS.map(([key, sign, title]) => {
    const item = element('button', { type: 'button', className: `ke-rail-btn${key === tab ? ' on' : ''}`, title, 'aria-pressed': String(key === tab) }, [element('span', { className: 'ico', text: sign }), element('span', { text: title })]);
    item.addEventListener('click', () => { state.planTab = key; if (key !== 'openings') state.planTool = ''; ctx.render(); });
    return item;
  }));
  const side = element('div', { className: 'ke-studio-side' });
  const persist = () => enc().apply(current => savePlan(current, entry.id, plan), { silent: true });
  const heading = (title, hint) => [element('h4', { className: 'ke-studio-title', text: title }), ...(hint ? [element('p', { className: 'muted ku-small', text: hint })] : [])];

  // every tab is built, the others are only hidden: what was typed or picked in one stays as it was
  let panel;
  const open = key => { panel = element('div', { className: 'ke-studio-panel', hidden: key !== tab }); side.append(panel); };
  {
    open('rooms');
    panel.append(...heading('Комнаты', 'Построй комнату, рядом или напротив — и между ними сам появится коридор. Лестница одна, она видна на обоих этажах.'), tools);
    if (selected && selected.kind === 'room') {
      const through = tickState => { state.planCorridor = tickState; ctx.render(); };
      const corridor = state.planCorridor !== false;
      const beside = (sideName, sign) => Object.assign(act(sign, () => {
        const spot = roomBeside(floor, selected, sideName, { w: 4, h: 3.5, corridor });
        if (!spot) { state.planNote = 'С этой стороны нет места: дальше край плана или всё занято.'; ctx.render(); return; }
        const id = `room-new-${Date.now().toString(36)}`;
        let next = withRooms([...floor.rooms, { id, name: 'Новая комната', kind: 'room', ...spot }]);
        const now = next.floors.find(item => item.level === floor.level);
        const { floor: grown, made } = autoCorridors(now, id);
        if (made) next = { ...next, floors: next.floors.map(item => (item === now ? grown : item)) };
        state.planNote = made ? 'Комната построена, коридор между ними проложен.' : '';
        pickThing(id);
        save(next);
      }, `Построить новую комнату с этой стороны${corridor ? ' через коридор' : ' вплотную'}`), {});
      panel.append(element('div', { className: 'ke-studio-block' }, [element('strong', { text: `Достроить рядом с «${shortRoom(selected.name, entry.name)}»` }),
        element('div', { className: 'ku-row ke-plan-add' }, [beside('top', '↑'), beside('left', '←'), beside('right', '→'), beside('bottom', '↓')]),
        tick('через коридор', corridor, through, 'С галочкой между комнатами остаётся полоса в 2 м, и в ней появляется коридор; без неё комнаты стоят вплотную')]));
    }
    {
      // a room of a kind with its furniture standing: new, or put into the picked room
      const preset = ROOM_PRESETS.find(item => item.id === state.planPreset) ?? ROOM_PRESETS[0];
      const pick = element('select', { 'aria-label': 'Заготовка комнаты' }, ROOM_PRESETS.map(item => element('option', { value: item.id, text: `${item.name} (${item.w}×${item.h} м)`, selected: item === preset })));
      pick.addEventListener('change', () => { state.planPreset = pick.value; });
      const chosen = () => ROOM_PRESETS.find(item => item.id === pick.value) ?? preset;
      const fillable = selected && (selected.kind === 'room' || selected.kind === 'balcony');
      panel.append(element('div', { className: 'ke-studio-block' }, [element('strong', { text: 'Заготовки комнат с мебелью' }), pick,
        element('div', { className: 'ku-row ke-plan-add' }, [
          act('＋ Новая комната', () => {
            const kind = chosen();
            const id = `room-new-${Date.now().toString(36)}`;
            const room = { id, name: kind.name, kind: 'room', x: 0, y: Math.max(0, ...floor.rooms.map(item => item.y + item.h)), w: kind.w, h: kind.h };
            state.planNote = `Комната «${kind.name}» построена с мебелью: подвинь её на место.`;
            pickThing(id);
            save(withRooms([...floor.rooms, { ...room, items: presetItems(kind, room, `item-${Date.now().toString(36)}`) }]));
          }, 'Новая комната на этом этаже: сразу с мебелью'),
          Object.assign(act('🛋 Обставить выбранную', () => {
            const kind = chosen();
            const there = itemsOf(selected.id);
            const room = floor.rooms.find(item => item.id === selected.id);
            const added = presetItems(kind, room, `item-${Date.now().toString(36)}`);
            const room30 = Math.max(0, ITEM_LIMITS.perRoom - there.length);
            state.planNote = added.length > room30 ? `Поставлено ${room30} из ${added.length}: в комнате не больше ${ITEM_LIMITS.perRoom} вещей.` : `В «${shortRoom(selected.name, entry.name)}» поставлено вещей: ${added.length}. Они стоят по заготовке «${kind.name}»; если комната другого размера, подвинь их.`;
            changeRoom(selected.id, { items: [...there, ...added.slice(0, room30)] });
          }, 'Добавить в выбранную комнату мебель из заготовки; то, что там уже стоит, остаётся'), fillable ? {} : { disabled: true })])]));
    }
    if (state.planNote) panel.append(element('p', { className: 'ku-small', text: state.planNote }));
    panel.append(element('details', { className: 'ke-extra' }, [element('summary', { text: 'Построить дом заново' }), makeRow]));
  }
  {
    open('furniture');
    panel.append(...heading('Мебель', furnish.childElementCount ? '' : 'Выбери комнату на плане (или во вкладке «Комнаты»): мебель ставится в неё.'), furnish);
  }
  {
    open('openings');
    panel.append(...heading('Двери и окна', 'Нажми на вид и кликай по стенам, сколько нужно. Кнопка остаётся нажатой, пока не нажмёшь её ещё раз.'));
    panel.append(element('div', { className: 'ke-opening-cards' }, Object.entries(OPENINGS).map(([kind, [sign, title]]) => {
      const card = element('button', { type: 'button', className: `ke-opening-card${tool === kind ? ' on' : ''}`, 'aria-pressed': String(tool === kind), 'aria-label': `Поставить на стену: ${title.toLowerCase()}`, title: `Ставить на стены, сколько нужно: ${title.toLowerCase()}` }, [element('span', { className: 'ico', text: sign }), element('strong', { text: title })]);
      card.addEventListener('click', () => { state.planTool = tool === kind ? '' : kind; ctx.render(); });
      return card;
    })));
    if (tool) panel.append(element('p', { className: 'ku-small', text: `Включено: ${OPENINGS[tool][1].toLowerCase()}. Жми на стены комнат.` }));
    if (selected) {
      const mine = ownOpenings(floor, selected);
      panel.append(element('div', { className: 'ke-studio-block' }, [element('strong', { text: `В «${shortRoom(selected.name, entry.name)}»: ${mine.length ? '' : 'пока ничего'}` }),
        element('div', { className: 'ku-row ke-plan-add' }, mine.map(item => { const [sign, title] = OPENINGS[item.kind]; const chip = button(`${sign} ${title}`, `btn small${item.id === state.planOpening ? ' primary' : ''}`, () => { pickThing(selected.id, '', item.id); ctx.render(); }, `Выбрать: ${title.toLowerCase()}`); return chip; }))]));
    } else panel.append(element('p', { className: 'muted ku-small', text: 'Выбери комнату, чтобы увидеть её двери и окна.' }));
    panel.append(openingsBox);
  }
  {
    open('yard');
    panel.append(...heading('Участок', 'Терраса, сад, забор, ворота. Всё, что здесь записано, знает модель; чего нет в списке, того вокруг дома нет.'));
    const yard = plan.yard;
    const setYard = next => save({ ...plan, yard: next });
    if (!yard) panel.append(act('Вокруг дома ничего нет', () => setYard({ items: [] }), 'Модель будет знать, что у дома нет ни забора, ни сада, ни террасы'));
    panel.append(element('div', { className: 'ke-chips' }, Object.entries(YARD_KINDS).filter(([kind]) => kind !== 'other').map(([kind, title]) => act(`＋ ${title}`, () => setYard({ ...(yard ?? {}), items: [...(yard?.items ?? []), { kind, name: title[0].toUpperCase() + title.slice(1), note: '' }] }), `Добавить: ${title}`))));
    for (const item of yard?.items ?? []) {
      const kind = element('select', { 'aria-label': 'Что это' }, Object.entries(YARD_KINDS).map(([key, title]) => element('option', { value: key, text: title, selected: key === item.kind })));
      kind.addEventListener('change', () => { write(item, { kind: kind.value }); ctx.render(); });
      panel.append(element('div', { className: 'ke-studio-block' }, [
        element('div', { className: 'ku-row' }, [kind, act('🗑', () => setYard({ ...yard, items: yard.items.filter(other => other !== item) }), 'Убрать с участка')]),
        field(item.name ?? '', 80, 'Название', value => write(item, { name: value }), 'Терраса с видом на сад'),
        field(item.side ?? '', 20, 'С какой стороны дома', value => write(item, { side: value }), 'с юга'),
        field(item.note ?? '', 300, 'Описание', value => write(item, { note: value }), 'деревянный настил, плетёные кресла, гирлянды'),
      ]));
    }
    if (yard) panel.append(field(yard.note ?? '', 400, 'Общее об участке', value => write(yard, { note: value }), 'участок небольшой, соседей не видно'));
  }
  {
    open('design');
    panel.append(...heading('Дизайн дома', 'Какой дом на вид и на запах. Уходит модели вместе с планировкой: чем точнее, тем меньше она выдумывает.'));
    const design = () => (plan.design ??= {});
    const palette = element('div', { className: 'ke-studio-block' }, [element('strong', { text: 'Палитра (несколько цветов через запятую)' }),
      ...['Стены', 'Пол', 'Мебель', 'Акценты'].map(group => { const row = element('label', { className: 'ke-studio-field' }, [element('span', { text: group }), field((plan.design?.palette?.[group] ?? []).join(', '), 200, group, value => { const list = value.split(',').map(item => item.trim()).filter(Boolean); const palette = (design().palette ??= {}); if (list.length) palette[group] = list; else delete palette[group]; persist(); }, group === 'Стены' ? 'тёплый беж, графит' : '')]); return row; })]);
    panel.append(palette);
    panel.append(field(plan.design?.style ?? '', 200, 'Стиль', value => { if (value) design().style = value; else delete design().style; persist(); }, 'лофт, минимализм, старый особняк'));
    const titles = { smell: 'Запахи: кофе, свежее дерево, табак', fresh: 'Новизна: свежий ремонт или обжитой, потёртый', cost: 'Дороговизна: дорого-богато, средне, бедно', light: 'Свет: окна на юг, много солнца, тёплые лампы', outside: 'Дом снаружи: этажи, материал, крыша, подъезд', entrance: 'Если квартира: как выглядит подъезд' };
    for (const [key, title] of DESIGN_FIELDS) panel.append(element('label', { className: 'ke-studio-field' }, [element('span', { text: title }), field(plan.design?.[key] ?? '', 400, title, value => { if (value) design()[key] = value; else delete design()[key]; persist(); }, titles[key].split(': ').slice(1).join(': '))]));
  }
  {
    open('text');
    panel.append(...heading('Описание для модели'), cards, list, element('details', { className: 'ke-extra', open: true }, [element('summary', { text: 'Что узнает модель' }),
      act('↻ Обновить описание', () => save(plan), 'Переписать описание: например, после правки карточек комнат'),
      element('p', { className: 'ke-plan-words', text: describePlan(plan, entry.name, aboutRooms(data, plan)) }),
      ...(planFurniture(plan, entry.name) ? [element('p', { className: 'muted ku-small', text: 'Мебель уходит отдельно, с карточкой комнаты: когда там стоит «Мы здесь» или комнату назвали в посте.' }), element('p', { className: 'ke-plan-words', text: planFurniture(plan, entry.name) })] : [])]));
  }
  const canGhost = floor.level > 0 && Boolean(floorBelow(plan, floor.level));
  const head = element('div', { className: 'ke-studio-head' }, [tabs, ...(canGhost ? [tick('видеть этаж ниже', state.planGhost !== false, checked => { state.planGhost = checked; ctx.render(); }, 'Бледные контуры нижнего этажа под этим: чтобы стены и лестница сходились')] : [])]);
  view.append(element('div', { className: 'ke-studio' }, [rail, side, element('div', { className: 'ke-studio-main' }, [head, bar, picture])]));
  return view;
}
