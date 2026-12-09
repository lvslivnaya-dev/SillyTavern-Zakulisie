/**
 * «Путь» in the drawer above the message box: where the heroes are on their trip. The person marks it with a tap («мы здесь» at a stop,
 * a quarter, a half or three quarters of the way between two stops): the model is told this place and how far the other stops are.
 * The distances are worked out from the roads of the encyclopedia (the map), nothing is typed in by hand.
 * With no trip the pane sets one out: from, to, a way of moving; the season and the weather are those of the story.
 *
 * It lives in ST's own DOM (the drawer is not a shadow root): styled by style.css, built with textContent only.
 */
import { describeTrip, formatSpan, modeGlyph, modesOf, normalizeTrip, rideModes } from '../core/worlds-travel.js';
import { liveData } from '../core/worlds.js';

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

const km = value => String(Math.round(value * 10) / 10).replace('.', ',');

/**
 * @param deps { panes (the Map of extra pages of the drawer), rerender(), encyclopedia (tripInfo, startTrip, setTripAt, endTrip, travelNow, …), notify(text, danger) }
 * @returns {() => void} the way to take the tab away
 */
export function registerJourneyPane({ panes, rerender, encyclopedia, notify }) {
  async function act(work, done) {
    try { await work(); if (done) notify?.(done); } catch (error) { notify?.(error?.message || String(error), true); }
    rerender();
  }

  // what is chosen for the next setting out; kept while the drawer is drawn again
  const draft = { worldId: '', fromId: '', toId: '', modeId: '' };

  function choose(label, options, value, empty, onPick) {
    const row = node('label', 'ku-jr-field');
    const select = node('select', 'text_pole');
    select.setAttribute('aria-label', label);
    for (const [id, text] of [...(empty ? [['', empty]] : []), ...options]) {
      const option = node('option', null, text);
      option.value = id;
      select.append(option);
    }
    select.value = value;
    select.addEventListener('change', () => { onPick(select.value); rerender(); });
    row.append(node('span', 'ku-jr-time', label), select);
    return row;
  }

  /** The form of setting out, into the card of the pane. */
  function renderStart(card) {
    card.append(node('div', 'ku-dir-caption', 'Отправиться в путь'));
    if (encyclopedia.status === 'idle') Promise.resolve(encyclopedia.load?.()).then(rerender, () => {});
    const data = encyclopedia.data ? liveData(encyclopedia.data) : null;
    if (!data?.worlds?.length) { card.append(node('div', 'ku-jr-note', 'Нужен мир в энциклопедии с дорогами или картой.')); return; }
    const preferred = [draft.worldId, encyclopedia.chatWorld?.(), encyclopedia.activeWorld?.()];
    const worldId = preferred.find(id => data.worlds.some(world => world.id === id)) ?? data.worlds[0].id;
    const world = data.worlds.find(item => item.id === worldId);
    if (data.worlds.length > 1) card.append(choose('Мир', data.worlds.map(item => [item.id, item.name]), worldId, '', id => Object.assign(draft, { worldId: id, fromId: '', toId: '' })));
    // places one can set out from: those with a road, or with a pin on a map that has a scale
    const scaled = (data.maps ?? []).filter(map => map.worldId === worldId && map.kmPerPx > 0);
    const reachable = new Set([...data.edges.filter(edge => edge.worldId === worldId).flatMap(edge => [edge.fromId, edge.toId]), ...scaled.flatMap(map => map.pins.map(pin => pin.entryId))]);
    const places = data.entries.filter(entry => reachable.has(entry.id)).map(entry => [entry.id, entry.name]).sort((a, b) => a[1].localeCompare(b[1], 'ru'));
    if (places.length < 2) { card.append(node('div', 'ku-jr-note', 'Пока некуда идти: на карте задайте масштаб и поставьте булавки или проведите дорогу.')); return; }
    const marks = encyclopedia.placeMark?.() ?? {};
    const has = id => places.some(([place]) => place === id);
    const fromId = has(draft.fromId) ? draft.fromId : has(marks.here) ? marks.here : '';
    const toId = has(draft.toId) ? draft.toId : has(marks.going) ? marks.going : '';
    const modes = [...modesOf(world), ...rideModes(data, worldId, encyclopedia.riders?.() ?? [])];
    const modeId = modes.some(mode => mode.id === draft.modeId) ? draft.modeId : modes[0]?.id ?? '';
    card.append(
      choose('Откуда', places, fromId, '— выберите —', id => { draft.fromId = id; }),
      choose('Куда', places, toId, '— выберите —', id => { draft.toId = id; }),
      choose('Как', modes.map(mode => [mode.id, `${modeGlyph(mode) ? `${modeGlyph(mode)} ` : ''}${mode.name}`]), modeId, '', id => { draft.modeId = id; }),
    );
    if (!fromId || !toId || fromId === toId) return;
    const now = encyclopedia.travelNow?.() ?? {};
    const trip = mapId => normalizeTrip({ worldId, fromId, toId, modeId, start: { season: now.season, weather: now.weather }, ...(mapId ? { mapId } : {}) });
    // along the streets of a map that has both places, else along the roads between the cards
    const map = scaled.find(item => [fromId, toId].every(id => item.pins.some(pin => pin.entryId === id)));
    let next = trip(map?.id);
    let result = next ? describeTrip(data, next) : null;
    if (map && result && !result.ok) { next = trip(''); result = describeTrip(data, next); }
    if (!result) return;
    if (!result.ok) { card.append(node('div', 'ku-jr-note', result.reason)); return; }
    card.append(node('div', 'ku-jr-note', result.summary));
    card.append(button('🧭 Отправиться', 'menu_button ku-jr-end', () => act(async () => { await encyclopedia.startTrip(next); Object.assign(draft, { fromId: '', toId: '' }); }, 'Герои в пути'), 'Чат запомнит путь: модель узнает, что герои в дороге'));
  }

  function render(container) {
    container.replaceChildren();
    const info = encyclopedia.tripInfo?.() ?? null;
    const card = node('div', 'ku-dir-card ku-jr');
    container.append(card);
    if (!info) { renderStart(card); return; }
    if (!info.ok) { card.append(node('div', 'ku-dir-caption', 'Путь не считается'), node('div', 'ku-jr-note', info.reason), button('Закончить путь', 'menu_button ku-jr-end', () => act(() => encyclopedia.endTrip(), 'Путь закончен'))); return; }
    card.append(node('div', 'ku-dir-caption', info.summary), node('div', 'ku-jr-note', `${info.now}. Время считается по расстоянию и скорости, это ориентир.`));
    info.stops.forEach((stop, index) => {
      const last = index === info.stops.length - 1;
      const row = node('div', `ku-jr-stop${stop.here ? ' on' : ''}`);
      row.append(
        node('span', 'ku-jr-dot', stop.here ? '●' : '○'),
        node('span', 'ku-jr-name', stop.name),
        node('span', 'ku-jr-time', stop.here ? 'здесь' : `${stop.ahead ? 'впереди' : 'позади'}: ${formatSpan(stop.minutes)}`),
      );
      if (!stop.here) row.append(button('Мы здесь', 'menu_button ku-jr-btn', () => act(() => encyclopedia.setTripAt(last ? { leg: index - 1, fraction: 1 } : { leg: index, fraction: 0 }), `Герои: ${stop.name}`), `Герои сейчас в «${stop.name}»`));
      card.append(row);
      if (!last) {
        const between = node('div', 'ku-jr-between');
        between.append(node('span', 'ku-jr-time', `↓ ${km(info.legs[index].km)} км, ${formatSpan(info.legs[index].minutes)}`));
        for (const part of [0.25, 0.5, 0.75]) {
          const inside = info.position.leg === index && Math.abs(info.position.fraction - part) < 0.001;
          between.append(button(`${Math.round(part * 100)}%`, `menu_button ku-jr-btn${inside ? ' on' : ''}`, () => act(() => encyclopedia.setTripAt({ leg: index, fraction: part }), `Герои в пути: ${Math.round(part * 100)}%`), `Герои в дороге, ${Math.round(part * 100)}% пути от «${stop.name}»`));
        }
        card.append(between);
      }
    });
    if (info.reach?.length) {
      const names = new Map((encyclopedia.data?.entries ?? []).map(entry => [entry.id, entry.name]));
      const details = node('details', 'ku-jr-reach');
      details.append(node('summary', null, `Другие места по дорогам: ${info.reach.length}`));
      for (const item of info.reach.slice(0, 30)) details.append(node('div', 'ku-jr-time', `${names.get(item.id) ?? '?'} — около ${formatSpan(item.minutes)} (${km(item.km)} км)`));
      card.append(details);
    }
    card.append(button('Прибыли: закончить путь', 'menu_button ku-jr-end', () => act(() => encyclopedia.endTrip(), 'Путь закончен'), 'Убирает путь из чата: модель перестаёт считать героев в дороге'));
  }

  panes.set('journey', { id: 'journey', icon: '🧭', name: 'Путь', title: 'Где герои на пути: отметить место, узнать, сколько до остальных', render });
  return () => panes.delete('journey');
}
