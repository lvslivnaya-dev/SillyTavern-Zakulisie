import { liveData } from '../../core/worlds.js';
import { button, element } from '../helpers.js';
import { createMapView } from './encyclopedia-map.js';
import { createGraphView } from './encyclopedia-graph.js';
import { GROUP_LABELS, TYPE_LABELS } from './encyclopedia.js';

/**
 * The two tools of the encyclopedia, each in a window of its own on the top bar: «Карта» (a map of the world or a plan of a flat), «Связи» (the graph of ties).
 * They work with one world, the same for both and for the encyclopedia: the world is chosen at the top of each window.
 * A card asked for from here (a click on a pin, a node of the graph) opens in the window of the encyclopedia.
 */
export function createEncyclopediaToolPages(ctx) {
  const setStatus = (...args) => ctx.setStatus(...args);
  const enc = () => ctx.options?.encyclopedia ?? null;
  const invoke = (name, payload = {}) => ctx.facade.invoke(name, payload);
  async function attempt(run, done) {
    try { const result = await run(); if (done) setStatus(done); return result; }
    catch (error) { setStatus(error?.message || String(error), true); return undefined; }
  }
  // true while the map drawn last is the one inside the encyclopedia: only there a card can open over it
  let onEncyclopediaPage = false;
  /** A card of the encyclopedia: over its map, or else that window opens on it. */
  const openCard = entry => {
    const api = enc();
    if (!entry || !api) return;
    if (onEncyclopediaPage && ctx.peekCard?.(entry.id)) return;
    api.requestFocus?.(entry.id);
    if (ctx.options?.onOpenTab) ctx.options.onOpenTab('encyclopedia'); else ctx.setTab?.('encyclopedia');
  };
  // the world picked in a tool holds while the chat stays; another chat brings its own world
  let picked = '';
  let seenChat = '';
  const showWorld = id => { picked = id; enc()?.setActiveWorld?.(id); };
  const mapView = createMapView({ ctx, enc, invoke, attempt, setStatus, openEntry: openCard, showWorld, typeLabel: type => TYPE_LABELS[type] ?? type, groupLabels: GROUP_LABELS });
  // «Карта» of the side menu of the encyclopedia is this same map
  ctx.mapOfWorld = (data, worldId) => { onEncyclopediaPage = true; return mapView.renderMap(data, worldId); };
  ctx.showOnMap = (data, worldId, ids) => mapView.showEntry(data, worldId, ids);
  const graphView = createGraphView({ ctx, enc, attempt, openEntry: openCard, typeLabel: type => TYPE_LABELS[type] ?? type, groupLabels: GROUP_LABELS });

  const notice = (title, text, ...actions) => element('div', { className: 'card' }, [element('h3', { text: title }), element('p', { className: 'muted', text }), ...(actions.length ? [element('div', { className: 'ku-row', style: { gap: '8px' } }, actions)] : [])]);

  /** The frame every tool shares: loading and errors, the world to work with, then the tool itself. */
  function frame(title, hint, draw) {
    onEncyclopediaPage = false;
    const view = element('div', { className: 'ke-page ke-toolpage' });
    const api = enc();
    if (!api) { view.append(notice('Энциклопедия недоступна', 'Окно не подключено к хранилищу.')); return view; }
    if (api.status === 'idle') api.load();
    if (api.status === 'idle' || api.status === 'loading') { view.append(notice('Загружаю энциклопедию…', 'Это занимает долю секунды.')); return view; }
    if (api.status === 'error') { view.append(notice('Энциклопедия не открылась', api.error, button('Повторить', 'btn primary', () => api.load({ force: true })))); return view; }
    if (api.status === 'broken') { view.append(notice('Файл энциклопедии не читается', `${api.error}. Откройте «Энциклопедию миров»: там можно начать с пустой.`)); return view; }
    const data = liveData(api.data); // records in the Archive are not on the map, in the ties or on the way
    if (!data.worlds.length) {
      view.append(notice('Миров пока нет', `${title} работает с миром из энциклопедии. Создайте мир в «Энциклопедии миров», и он появится здесь.`, button('Открыть энциклопедию', 'btn primary', () => { if (ctx.options?.onOpenTab) ctx.options.onOpenTab('encyclopedia'); else ctx.setTab?.('encyclopedia'); })));
      return view;
    }
    const chat = api.chatWorld?.() ?? '';
    if (chat !== seenChat) { seenChat = chat; picked = ''; }
    const worldId = [picked, chat, api.activeWorld()].find(id => data.worlds.some(world => world.id === id)) ?? data.worlds[0].id;
    if (worldId !== api.activeWorld()) api.setActiveWorld(worldId);
    const pick = element('select', { 'aria-label': 'Мир', className: 'ke-world' }, data.worlds.map(world => element('option', { value: world.id, text: `${world.name}${world.kind === 'fandom' ? ' · фандом' : ''}`, selected: world.id === worldId })));
    pick.addEventListener('change', () => { showWorld(pick.value); ctx.render(); });
    view.append(element('div', { className: 'ke-toolbar' }, [element('strong', { text: 'Мир:' }), pick, element('span', { className: 'muted ku-small', text: hint })]));
    view.append(element('div', { className: 'ke-shellmain' }, [draw(data, worldId)]));
    return view;
  }

  return {
    renderEncyclopediaMap: () => frame('Карта', 'Карта мира или план квартиры: булавки на записях, масштаб, измерение расстояний.', (data, worldId) => mapView.renderMap(data, worldId)),
    renderEncyclopediaGraph: () => frame('Связи', 'Что с чем связано, вокруг выбранной записи.', (data, worldId) => graphView.renderGraph(data, worldId)),
  };
}
