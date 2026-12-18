import { defaultPicture } from '../default-pictures.js';
import { pictureKey } from '../../core/resource-kinds.js';
import { button, element } from '../helpers.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import { addStreet, transferMap, clearRoadLine, removeStreet, updateStreet, kmPerPxFrom, kmPerPxFromWidth, movePin, pathKm, pathPixels, pinDistanceKm, removePin, setPin, setPinSize, settlementKm, updateMap, writeRoadKm, addMapFromTemplate, saveMapTemplate } from '../../core/worlds-maps.js';
import { ENTRY_GROUPS, addEntry } from '../../core/worlds.js';
import { streetName, townPicture } from '../town-svg.js';
import { STREET_GLYPH, STREET_KINDS } from './encyclopedia-streets.js';
import { createMapMenu } from './map-menu.js';
import { entryOptions, entryPicker, finderField } from '../entry-picker.js';
import { compassRose } from '../map-compass.js';
import { townCard } from './encyclopedia-town.js';
import { cityBuilder, cityRedraw, settleTown } from './encyclopedia-city.js';
import { mapLabels } from '../map-labels.js';
import { cardsOfCity, citiesOf, cityOfEntry } from '../../core/city-map.js';
import { setBigView, watchBigViewExit } from './big-view.js';
import { DEFAULT_MODES, dayKm, modesOf } from '../../core/worlds-travel.js';
import { createTravelView } from './encyclopedia-travel.js';
import { centerOn, clientToImage, fitView, formatDistance, panView, pointAlong, unitPerScreenPx, zoomView } from './map-view-math.js';
import { isMarkImage, PIN_COLORS, PIN_MARKS, kindOfPin, markPath, pinLook, setKindLook, setPinLook } from '../../core/map-marks.js';

/**
 * «Карта» of the encyclopedia: a picture (first of all a PNG exported from Wonderdraft) with pins that point at cards, a scale, and a ruler.
 * Only for looking and measuring: the map is never sent to the model; only a distance that was written as a road reaches it (through the roads).
 * The picture is drawn into an SVG; panning and zooming change its viewBox without redrawing the whole page.
 *
 * deps: { ctx, enc(), invoke(name, payload), attempt(run, doneText), setStatus(text, danger), openEntry(entry) }
 */
const ROAD_KIND_LABELS = Object.freeze({ road: 'Дорога', drive: 'Проезжая часть', foot: 'Пеший ход', sea: 'Морской путь', pass: 'Перевал' });
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, children = []) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, String(value));
  for (const child of children) if (child != null) node.append(child);
  return node;
};

/** Natural size of a picture given as a data: URL. */
export function imageSizeOf(dataUrl) {
  return new Promise((resolve, reject) => {
    const node = new Image();
    node.onload = () => resolve({ width: node.naturalWidth, height: node.naturalHeight });
    node.onerror = () => reject(new Error('Картинку не удалось открыть.'));
    node.src = dataUrl;
  });
}

/** A map is kept whole, so it may be much bigger than a card picture (a Wonderdraft export is often 30–60 MB). */
const MAP_MAX_BYTES = 120_000_000;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** the width of a road on the screen, in pixels: the line itself and its outline */
const ROAD_WIDTH = Object.freeze({ main: 8, street: 6, road: 4.5, foot: 3 });
const EDGE_WIDTH = Object.freeze({ main: 12, street: 9, road: 7.5 });
/** what the menu of the map offers to draw, as square buttons: [kind, picture] */
const DRAW_TOOLS = Object.freeze([['main', 'roadmain'], ['street', 'roadstreet'], ['foot', 'roadfoot'], ['quarter', 'quarter']]);

export function createMapView({ ctx, enc, invoke, attempt, setStatus, openEntry, showWorld = () => {}, typeLabel = type => type, groupLabels = {} }) {
  const placeTypes = new Set(ENTRY_GROUPS.place);
  const m = { mapId: '', tool: 'pan', path: [], calib: [], views: new Map(), armed: '', note: null, roadKind: 'road', full: false, from: '', to: '', unit: 'km', streetCard: '', town: {}, moving: false, moveTo: '', withCards: false, roadCard: '', open: new Set(), find: '', found: null, distFrom: '', calibUnit: 'km', streetName: '', streetKind: 'road', looks: false, lookPin: '', panel: '', scroll: {}, draw: null, editStreet: '', editLive: null, movePin: '', build: null, redraw: {} };
  const travel = createTravelView({ ctx, enc, invoke, attempt });
  // keys of the map: Esc leaves a mode, Enter ends a road, Backspace takes the last point back
  if (typeof document !== 'undefined') document.addEventListener('keydown', event => { if (!m.anchor?.isConnected || /^(input|textarea|select)$/i.test(event.target?.tagName ?? '')) return; m.key?.(event); });
  // the browser left the full screen by itself (Esc): the map is the usual size again
  watchBigViewExit(() => { if (m.full) { m.full = false; setBigView(m.anchor, false); ctx.render(); } });
  /** The page was left (another tool, another group): the full screen goes. */
  const exitFull = () => { if (m.full) { m.full = false; setBigView(m.anchor, false); } };
  const sizeOf = () => ctx.options?.imageSize ?? imageSizeOf;

  function currentMap(data, worldId) {
    const maps = data.maps.filter(item => item.worldId === worldId);
    if (!maps.some(item => item.id === m.mapId)) m.mapId = (maps.find(item => !item.city) ?? maps[0])?.id ?? '';
    return maps.find(item => item.id === m.mapId) ?? null;
  }

  /** Read the picture, measure it and hand it on; every step is said in `note` beside the button (a failure stays there, in red). */
  function loadFlow(note, file, send, done) {
    const say = (text, danger = false) => { note.textContent = text; note.classList.toggle('danger', danger); };
    return (async () => {
      try {
        say(`Читаю картинку (${Math.round(file.size / 1_000_000)} МБ)…`);
        const imageDataUrl = await fileToDataUrl(file, MAP_MAX_BYTES);
        const { width, height } = await sizeOf()(imageDataUrl);
        say('Сохраняю карту на сервер таверны…');
        await send({ imageDataUrl, width, height });
        setStatus(done);
        ctx.render();
      } catch (error) {
        const text = error?.message || String(error);
        say(text, true);
        setStatus(text, true);
      }
    })();
  }

  /** The map into another world, or a copy of it. */
  function moveRow(data, map) {
    if (!data.worlds.some(world => world.id === m.moveTo)) m.moveTo = map.worldId;
    const away = m.moveTo !== map.worldId;
    const target = element('select', { 'aria-label': 'Мир, куда копировать или переносить' }, data.worlds.map(world => element('option', { value: world.id, text: world.id === map.worldId ? `${world.name} (этот мир)` : world.name, selected: world.id === m.moveTo })));
    target.addEventListener('change', () => { m.moveTo = target.value; ctx.render(); });
    const cards = element('input', { type: 'checkbox', checked: m.withCards });
    cards.addEventListener('change', () => { m.withCards = cards.checked; });
    const go = copy => attempt(async () => {
      let done;
      const to = m.moveTo;
      enc().apply(current => { done = transferMap(current, map.id, to, { copy, cards: m.withCards }); return done; });
      m.moving = false; m.mapId = done.map.id; m.path = []; m.calib = []; m.from = ''; m.to = '';
      showWorld(to);
      setStatus(`${copy ? 'Карта скопирована' : 'Карта перенесена'}${done.lost ? `. Булавок без записи в том мире: ${done.lost}, они не взяты` : ''}`);
      ctx.render();
    });
    return element('div', { className: 'card ke-mapmove' }, [
      element('h3', { text: 'Копия и перенос карты' }),
      element('div', { className: 'ku-row ke-town-row' }, [
        element('span', { text: 'Мир:' }), target,
        ...(away && map.pins.length ? [element('label', { className: 'ke-town-tick' }, [cards, element('span', { text: 'вместе с карточками булавок' })])] : []),
        button('⧉ Скопировать', 'btn small primary', () => go(true), away ? 'Карта останется здесь, а в выбранном мире появится такая же' : 'Вторая такая же карта в этом мире'),
        Object.assign(button('➜ Перенести', 'btn small', () => go(false), 'Карта уйдёт в выбранный мир'), { disabled: !away }),
      ]),
      ...(away ? [element('p', { className: 'muted ku-small', text: 'Без галочки в том мире останутся булавки только тех записей, которые там есть под тем же именем. С галочкой записи с булавок копируются или переносятся вместе с картой (и всё, что внутри них).' })] : []),
    ]);
  }

  /** The shared templates: take one into this world, or throw it away. Nothing when there are none. */
  function templateRows(worldId) {
    const templates = enc().data.mapTemplates ?? [];
    if (!templates.length) return null;
    return element('div', { className: 'ke-maptmpls' }, [
      element('strong', { className: 'ku-small', text: 'Из общего шаблона' }),
      ...templates.map(template => element('div', { className: 'ku-row ke-maptmpl' }, [
        button(template.name, 'btn small', () => attempt(async () => {
          const made = enc().apply(current => addMapFromTemplate(current, template.id, worldId));
          m.mapId = made.map.id; m.panel = ''; ctx.render();
        }, 'Карта добавлена из шаблона'), 'Новая карта этого мира: картинка, улицы и масштаб из шаблона, без булавок'),
        button(m.armed === template.id ? 'Точно удалить шаблон?' : '✕', 'btn small danger', () => {
          if (m.armed !== template.id) { m.armed = template.id; ctx.render(); return; }
          m.armed = '';
          attempt(async () => { await invoke('onEncyclopediaMapTemplateRemove', { templateId: template.id }); ctx.render(); }, 'Шаблон удалён');
        }, `Удалить шаблон «${template.name}»: карты миров останутся`),
      ])),
    ]);
  }

  function addMapForm(worldId, first) {
    const note = element('div', { className: 'ke-mapnote', role: 'status' });
    const input = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Картинка карты' });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      loadFlow(note, file, async ({ imageDataUrl, width, height }) => {
        const result = await invoke('onEncyclopediaMapAdd', { worldId, name: file.name.replace(/\.[a-z0-9]+$/i, ''), imageDataUrl, width, height });
        m.mapId = result?.mapId ?? '';
      }, 'Карта добавлена');
    });
    return element('div', { className: 'card' }, [
      element('h3', { text: first ? 'Добавьте карту' : 'Ещё одна карта' }),
      element('p', { className: 'muted ku-small', text: 'Загрузите свою картинку (из Wonderdraft: «Export» → PNG). На карту ставятся места и по ней меряются расстояния. Картинка модели не отправляется: до модели доходят только расстояния, записанные как дороги. Картинка хранится целиком, без сжатия: до 120 МБ.' }),
      element('div', { className: 'ku-row', style: { gap: '8px' } }, [button('Выбрать картинку карты', 'btn primary', () => input.click()), input]),
      ...(templateRows(worldId) ? [templateRows(worldId)] : []),
      note,
    ]);
  }

  /** The signs and colours of the pins: a line for every kind that is on the map, and one for a single pin. */
  function looksCard(data, map, entryOf) {
    const pinned = map.pins.map(pin => ({ pin, entry: entryOf(pin.entryId) })).filter(item => item.entry);
    const kindName = kind => (kind === 'capital' ? 'Столица' : typeLabel(kind));
    const choose = (label, options, value, empty, apply) => {
      const node = element('select', { 'aria-label': label }, [element('option', { value: '', text: empty }), ...options.map(([id, text]) => element('option', { value: id, text }))]);
      node.value = value;
      node.addEventListener('change', () => attempt(async () => { enc().apply(current => apply(current, node.value), { silent: true }); ctx.render(); }));
      return node;
    };
    const row = (name, look, own, apply) => element('div', { className: 'ke-lookrow' }, [
      lookSample(look), element('span', { className: 'ke-lookname', text: name }),
      // a sign chosen from the list takes the place of the picture
      choose(`Знак: ${name}`, Object.entries(PIN_MARKS), own?.mark ?? '', 'знак: обычный', (current, value) => apply(current, { mark: value, image: '' })),
      choose(`Цвет: ${name}`, Object.entries(PIN_COLORS).map(([id, [word]]) => [id, word]), own?.color ?? '', 'цвет: обычный', (current, value) => apply(current, { color: value })),
      pictureRow(name, own, apply),
    ]);
    /** A picture of one's own for the sign: a file from the computer or a link. */
    function pictureRow(name, own, apply) {
      const put = image => attempt(async () => { enc().apply(current => apply(current, { image }), { silent: true }); ctx.render(); }, image ? 'Своя картинка поставлена' : 'Картинка значка убрана');
      const file = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, 'aria-label': `Файл значка: ${name}` });
      file.addEventListener('change', () => {
        const picked = file.files?.[0];
        file.value = '';
        if (picked) attempt(async () => { const path = await invoke('onEncyclopediaModeIcon', { imageDataUrl: await fileToDataUrl(picked) }); if (path) await put(path); });
      });
      const link = element('input', { type: 'url', placeholder: 'или ссылка на картинку', 'aria-label': `Ссылка на картинку значка: ${name}`, value: /^https?:/i.test(own?.image ?? '') ? own.image : '' });
      link.addEventListener('change', () => {
        const value = link.value.trim();
        if (value && !isMarkImage(value)) { setStatus('Ссылка должна начинаться с http:// или https://', true); return; }
        put(value);
      });
      return element('div', { className: 'ke-lookpic' }, [
        button('📁 Файл', 'btn small', () => file.click(), 'Своя картинка из файла'), file, link,
        ...(own?.image ? [button('Убрать картинку', 'btn small', () => put(''))] : []),
      ]);
    }
    const kinds = [...new Map(pinned.map(item => [kindOfPin(item.entry), item.entry]))].sort(([a], [b]) => (b === 'capital') - (a === 'capital') || kindName(a).localeCompare(kindName(b), 'ru'));
    if (!pinned.some(item => item.pin.entryId === m.lookPin)) m.lookPin = '';
    const one = element('select', { 'aria-label': 'Какая точка' }, [element('option', { value: '', text: 'выберите или нажмите на точку на карте' }), ...[...pinned].sort((a, b) => a.entry.name.localeCompare(b.entry.name, 'ru')).map(item => element('option', { value: item.entry.id, text: item.entry.name }))]);
    one.value = m.lookPin;
    one.addEventListener('change', () => { m.lookPin = one.value; ctx.render(); });
    const chosen = pinned.find(item => item.pin.entryId === m.lookPin);
    return element('div', { className: 'card ke-looks' }, [
      element('h3', { text: '🎨 Значки точек' }),
      ...(kinds.length ? kinds.map(([kind, entry]) => row(kindName(kind), pinLook(map, {}, entry), map.looks?.[kind], (current, choice) => setKindLook(current, map.id, kind, choice))) : [element('p', { className: 'muted', text: 'На карте пока нет точек.' })]),
      ...(kinds.length ? [element('h4', { text: 'Одна точка' }), element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: 'Какая' }), one])] : []),
      ...(chosen ? [row(chosen.entry.name, pinLook(map, chosen.pin, chosen.entry), chosen.pin, (current, choice) => setPinLook(current, map.id, chosen.entry.id, choice))] : []),
      element('p', { className: 'muted ku-small', text: 'Столица — это город с тегом «столица». Пока значки открыты, нажатие на точку выбирает её, а не открывает запись.' }),
    ]);
  }
  const markSrc = image => (/^https?:/i.test(image) ? image : imageUrl(image));

  /** Which names are written on the map: all of them off, or a tick for every kind that is on it. */
  function labelsCard(data, map, entryOf) {
    const kinds = new Set(map.pins.map(pin => entryOf(pin.entryId)).filter(Boolean).map(kindOfPin));
    if (citiesOf(data, map.id).some(city => !city.city.entryId)) kinds.add('city');
    const rows = [...[...kinds].map(kind => [kind, kind === 'capital' ? 'Столица' : typeLabel(kind)]).sort((a, b) => a[1].localeCompare(b[1], 'ru')), ...(map.streets?.length || map.labels?.length ? [['streets', 'Улицы и кварталы']] : [])];
    const hidden = new Set(map.hiddenLabels ?? []);
    const change = changes => attempt(async () => { enc().apply(current => updateMap(current, map.id, changes), { silent: true }); ctx.render(); });
    const tick = (text, checked, run, off = false) => {
      const box = element('input', { type: 'checkbox', checked, disabled: off, 'aria-label': `Подписи: ${text}` });
      box.addEventListener('change', () => run(box.checked));
      return element('label', { className: 'ke-town-tick' }, [box, element('span', { text })]);
    };
    return element('div', { className: 'card ke-labels' }, [
      element('h3', { text: '🔤 Подписи' }),
      tick('Показывать подписи', !map.hideNames, on => change({ hideNames: !on })),
      ...rows.map(([kind, text]) => tick(text, !hidden.has(kind), on => { if (on) hidden.delete(kind); else hidden.add(kind); change({ hiddenLabels: [...hidden] }); }, Boolean(map.hideNames))),
      ...(rows.length ? [] : [element('p', { className: 'muted ku-small', text: 'Когда на карте появятся точки, здесь будут галочки по видам.' })]),
    ]);
  }

  function lookSample(look) {
    if (look.image) return element('img', { className: 'ke-looksample', src: markSrc(look.image), alt: '' });
    return svg('svg', { class: 'ke-looksample', viewBox: '0 0 28 28', 'aria-hidden': 'true' }, [svg('path', { d: markPath(look.mark, 14, 14, 8), class: 'ke-mpin-dot', 'fill-rule': 'evenodd', style: look.color ? `fill:${PIN_COLORS[look.color][1]}` : null })]);
  }

  const mapLabel = map => (map.city ? `🏙 ${map.name}` : map.name);
  const builderDeps = (extra = {}) => ({ ctx, enc, invoke, opened: id => { m.build = null; m.views.delete(id); openMap(id); }, ...extra });
  const openMap = id => { m.panel = ''; m.mapId = id; m.cityNew = null; m.build = null; m.path = []; m.calib = []; m.find = ''; m.found = null; m.distFrom = ''; m.roadCard = ''; ctx.render(); };

  /** A new town map: whose town it is, how it is called, and the picture of the town. */
  function cityForm(data, map) {
    const spot = m.cityNew;
    const towns = data.entries.filter(entry => entry.worldId === map.worldId && !entry.archived && ['city', 'village', 'district'].includes(entry.type) && !cityOfEntry(data, map.id, entry.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const own = spot.entryId ? data.entries.find(entry => entry.id === spot.entryId) : null;
    if (own && !towns.includes(own)) towns.unshift(own);
    const card = element('select', { 'aria-label': 'Карточка города' }, [element('option', { value: '', text: 'без карточки: просто точка' }), ...towns.map(entry => element('option', { value: entry.id, text: entry.name, selected: entry.id === spot.entryId }))]);
    card.addEventListener('change', () => { spot.entryId = card.value; });
    const name = element('input', { type: 'text', value: spot.name, maxLength: 120, placeholder: 'Название (пусто — как у карточки или у файла)', 'aria-label': 'Название нового города' });
    name.addEventListener('input', () => { spot.name = name.value; });
    const note = element('div', { className: 'ke-mapnote', role: 'status' });
    const input = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Картинка карты города' });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      const title = spot.name.trim() || data.entries.find(entry => entry.id === spot.entryId)?.name || file.name.replace(/\.[a-z0-9]+$/i, '');
      loadFlow(note, file, async ({ imageDataUrl, width, height }) => {
        const result = await invoke('onEncyclopediaMapAdd', { worldId: map.worldId, name: title, imageDataUrl, width, height, source: 'other', city: { parentId: map.id, x: spot.x, y: spot.y, entryId: spot.entryId } });
        m.cityNew = null;
        m.mapId = result?.mapId ?? m.mapId;
      }, 'Карта города добавлена');
    });
    return element('div', { className: 'card ke-citynew' }, [
      element('h3', { text: 'Новая карта города' }),
      element('p', { className: 'muted ku-small', text: 'Загрузите картинку города (PNG, JPG или WebP). Она станет обычной картой, привязанной к этой точке: на неё можно ставить карточки, а при наведении на город на карте мира видно, кто на ней есть. Картинка модели не отправляется.' }),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [card, name]),
      element('div', { className: 'ku-row', style: { gap: '8px' } }, [
        button('🏗 Построить карту', 'btn small primary', () => { m.build = { worldId: map.worldId, at: { parentId: map.id, x: spot.x, y: spot.y, entryId: spot.entryId }, entryId: spot.entryId, name: spot.name }; m.cityNew = null; ctx.render(); }, 'Без своей картинки: расширение нарисует настоящий или выдуманный город'),
        button('Выбрать картинку города', 'btn small', () => input.click()), input,
        button('Отмена', 'btn small', () => { m.cityNew = null; ctx.render(); }),
      ]),
      note,
    ]);
  }

  /** An old town map that has no picture (it was drawn by hand before): a picture can be loaded into it. */
  function cityPictureless(data, map) {
    const note = element('div', { className: 'ke-mapnote', role: 'status' });
    const input = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Картинка карты города' });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      loadFlow(note, file, async ({ imageDataUrl, width, height }) => { await invoke('onEncyclopediaMapReplace', { mapId: map.id, imageDataUrl, width, height }); m.views.delete(map.id); }, 'Картинка города загружена');
    });
    return element('div', { className: 'card' }, [
      element('h3', { text: `🏙 ${map.name}` }),
      element('p', { className: 'muted ku-small', text: 'У этого города нет картинки: он остался от прежних набросков. Загрузите картинку города, и он станет обычной картой.' }),
      element('div', { className: 'ku-row', style: { gap: '8px' } }, [
        button('Выбрать картинку города', 'btn small primary', () => input.click()), input,
        button('← Карта мира', 'btn small', () => openMap(map.city.parentId)),
        button('Удалить город', 'btn small danger', () => attempt(async () => { await invoke('onEncyclopediaMapRemove', { mapId: map.id }); m.mapId = map.city.parentId; ctx.render(); }, 'Город удалён')),
      ]),
      note,
    ]);
  }

  /**
   * Put a record in the middle of the map that holds it and ring it. `ids` go from the record to its outer places:
   * a room without a pin of its own is shown where its house stands. False when none of them is on a map.
   */
  function showEntry(data, worldId, ids) {
    const maps = data.maps.filter(item => item.worldId === worldId);
    for (const id of ids) {
      let map = maps.find(item => item.pins.some(pin => pin.entryId === id));
      let at = map?.pins.find(pin => pin.entryId === id);
      if (!map) {
        const built = maps.find(item => item.build?.entryId === id && !item.city);
        if (built) { m.views.delete(built.id); Object.assign(m, { mapId: built.id, found: null, find: '', panel: '', cityNew: null, build: null }); return true; }
        const city = maps.find(item => item.city?.entryId === id);
        map = city && maps.find(item => item.id === city.city.parentId);
        at = map && city.city.at;
      }
      if (!map) continue;
      const picture = { width: map.width, height: map.height };
      const whole = fitView(map.width, map.height);
      const w = whole.w / 3;
      m.views.set(map.id, centerOn({ ...whole, w, h: whole.h / 3 }, at, picture));
      Object.assign(m, { mapId: map.id, found: { x: at.x, y: at.y }, find: '', panel: '', cityNew: null });
      return true;
    }
    return false;
  }

  function renderMap(data, worldId) {
    const view = element('div', { className: `ke-mapview${m.full ? ' ke-full' : ''}` });
    m.anchor = view;
    const map = currentMap(data, worldId);
    const mapsHere = data.maps.filter(item => item.worldId === worldId);
    if (!map) { m.build ??= { worldId }; if (m.build.worldId !== worldId) m.build = { worldId }; view.append(addMapForm(worldId, true), cityBuilder(data, { worldId, at: null }, m.build, builderDeps())); return view; }
    if (map.city && !map.image) { view.append(cityPictureless(data, map)); return view; }
    if (m.cityNew?.mapId !== map.id) m.cityNew = null;
    if (m.build && m.build.worldId !== worldId) m.build = null;
    // a built town takes in the cards of places it lacks, so that nothing has to be put by hand
    if (settleTown(data, map, enc).length) return renderMap(enc().data, worldId);
    const entryOf = id => data.entries.find(entry => entry.id === id);
    const picture = { width: map.width, height: map.height };
    if (!m.views.has(map.id)) m.views.set(map.id, fitView(map.width, map.height));
    const getView = () => m.views.get(map.id);
    const km = points => pathKm(map, points);
    const live = new Map(); // a pin that is being dragged: its place until the mouse is released

    // ---- head: which map, what to do with it
    const pick = element('select', { 'aria-label': 'Карта' }, mapsHere.map(item => element('option', { value: item.id, text: mapLabel(item), selected: item.id === map.id })));
    pick.addEventListener('change', () => openMap(pick.value));
    const name = element('input', { type: 'text', value: map.name, 'aria-label': 'Название карты', maxLength: 120 });
    name.addEventListener('change', () => attempt(async () => { enc().apply(current => updateMap(current, map.id, { name: name.value }), { silent: true }); }));
    const headNote = element('div', { className: 'ke-mapnote', role: 'status' });
    const replace = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Заменить картинку карты' });
    replace.addEventListener('change', () => {
      const file = replace.files?.[0];
      replace.value = '';
      if (!file) return;
      loadFlow(headNote, file, async ({ imageDataUrl, width, height }) => {
        await invoke('onEncyclopediaMapReplace', { mapId: map.id, imageDataUrl, width, height });
        m.views.delete(map.id);
      }, 'Картинка карты заменена');
    });
    const addOther = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Добавить ещё карту' });
    addOther.addEventListener('change', () => {
      const file = addOther.files?.[0];
      addOther.value = '';
      if (!file) return;
      loadFlow(headNote, file, async ({ imageDataUrl, width, height }) => {
        const result = await invoke('onEncyclopediaMapAdd', { worldId, name: file.name.replace(/\.[a-z0-9]+$/i, ''), imageDataUrl, width, height });
        m.mapId = result?.mapId ?? m.mapId;
      }, 'Карта добавлена');
    });
    const remove = button(m.armed === map.id ? 'Точно удалить карту?' : 'Удалить карту', 'btn small danger', () => {
      if (m.armed !== map.id) { m.armed = map.id; ctx.render(); return; }
      m.armed = '';
      attempt(async () => { await invoke('onEncyclopediaMapRemove', { mapId: map.id }); m.mapId = ''; ctx.render(); }, 'Карта удалена');
    });
    const more = element('details', { className: 'ke-mapmore' }, [
      element('summary', { className: 'btn small', text: '⋯ Карта' }),
      element('div', { className: 'ke-mapmore-body' }, [
        ...(map.town ? [] : [button('Заменить картинку', 'btn small', () => replace.click()), replace]),
        button('＋ Ещё карта', 'btn small', () => addOther.click()), addOther,
        button('🏗 Построить город', `btn small${m.build ? ' primary' : ''}`, () => { m.build = m.build ? null : { worldId }; ctx.render(); }, 'Настоящий или выдуманный город: карту нарисует расширение'),
        button('☆ В общий шаблон', 'btn small', () => attempt(async () => {
          const made = enc().apply(current => saveMapTemplate(current, map.id));
          ctx.render();
          setStatus(made.replaced ? `Шаблон «${made.template.name}» обновлён` : `Шаблон «${made.template.name}» сохранён: его можно взять в любом мире`);
        }), 'Картинка, улицы и масштаб без булавок: взять эту карту в любом мире'),
        ...(templateRows(worldId) ? [templateRows(worldId)] : []),
        button('⧉ Копия / перенос', `btn small${m.moving ? ' primary' : ''}`, () => { m.moving = !m.moving; ctx.render(); }, 'Скопировать карту или перенести её в другой мир'),
        remove,
      ]),
    ]);
    const redraw = cityRedraw(data, map, m.redraw, { ctx, enc, invoke, forget: id => m.views.delete(id) });
    view.append(element('div', { className: 'ke-maphead' }, [
      ...(map.city && data.maps.some(item => item.id === map.city.parentId) ? [button('← Карта мира', 'btn small primary', () => { m.tool = 'pan'; openMap(map.city.parentId); }, 'Вернуться на карту мира')] : []),
      element('label', { className: 'ke-headfield' }, [element('span', { className: 'muted ku-small', text: 'Карта' }), pick]),
      element('label', { className: 'ke-headfield ke-mapname' }, [element('span', { className: 'muted ku-small', text: 'Название карты' }), name]),
      ...(redraw ? [redraw] : []),
      more,
    ]), headNote);
    if (m.moving) view.append(moveRow(data, map));
    if (m.build) view.append(cityBuilder(data, { worldId, at: m.build.at ?? null }, m.build, builderDeps({ close: () => { m.build = null; ctx.render(); } })));

    // ---- tools
    // what the map says to the person (it stays beside the tools, not in the line of the window)
    const say = (text, danger = false) => { m.note = text ? { text, danger } : null; ctx.render(); };
    // ---- the picture
    const canvas = svg('svg', { class: `ke-mapsvg tool-${m.tool}${map.town ? ' ke-drawn' : ''}`, role: 'img', 'aria-label': `Карта: ${map.name}`, preserveAspectRatio: 'xMidYMid meet' });
    const overlay = svg('g');
    canvas.append(map.town ? townPicture(map.town) : svg('image', { href: imageUrl(map.image), x: 0, y: 0, width: map.width, height: map.height }), overlay);
    const rectOf = () => { const r = canvas.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width || 800, height: r.height || 500 }; };

    /** Where the party of the trip stands on this map, or null: it has no trip, or no pin / drawn road to put it on. */
    function partySpot() {
      const info = enc().tripInfo?.() ?? null;
      if (!info?.ok || info.trip.worldId !== worldId) return null;
      if (info.trip.mapId) return info.trip.mapId === map.id ? info.map.point : null;
      const pinOf = id => map.pins.find(pin => pin.entryId === id);
      const position = info.position;
      if (position.stopIndex >= 0) return pinOf(info.stops[position.stopIndex]?.id) ?? null;
      const leg = info.legs[position.leg];
      const road = data.edges.find(edge => edge.id === leg?.edgeId);
      if (road?.path?.mapId === map.id) return pointAlong(leg.fromId === road.fromId ? road.path.points : [...road.path.points].reverse(), position.fraction);
      const a = pinOf(leg?.fromId);
      const b = pinOf(leg?.toId);
      return a && b ? { x: a.x + (b.x - a.x) * position.fraction, y: a.y + (b.y - a.y) * position.fraction } : null;
    }

    function draw() {
      const v = getView();
      canvas.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
      const u = unitPerScreenPx(rectOf(), v);
      overlay.replaceChildren();
      const line = (points, cls) => {
        if (points.length < 2) return;
        overlay.append(svg('polyline', { points: points.map(p => `${p.x},${p.y}`).join(' '), class: cls, 'stroke-width': 3 * u, fill: 'none' }));
      };
      for (const road of data.edges) {
        if (road.path?.mapId !== map.id) continue;
        const node = svg('polyline', { points: road.path.points.map(p => `${p.x},${p.y}`).join(' '), class: `ke-mroad ${road.kind}${road.id === m.roadCard ? ' chosen' : ''}`, 'data-road': road.id, 'stroke-width': 4 * u, fill: 'none' });
        node.setAttribute('data-hint', [`${entryOf(road.fromId)?.name ?? '?'} — ${entryOf(road.toId)?.name ?? '?'}${road.km ? `, ${formatDistance(road.km)}` : ''}`, ...(road.hazards?.length ? [`⚠ ${road.hazards.join('; ')}`] : [])].join('\n'));
        overlay.append(node);
      }
      // the streets and their names, over the roads; the chosen way over the streets
      const trace = (points, cls, width) => overlay.append(svg('polyline', { points: points.map(p => `${p.x},${p.y}`).join(' '), class: cls, 'stroke-width': width * u, fill: 'none' }));
      const pointsOf = street => (m.editLive?.id === street.id ? m.editLive.points : street.points);
      // the blocks of a town lie under the streets: a closed outline with a light filling
      const area = (points, cls) => overlay.append(svg('polygon', { points: points.map(p => `${p.x},${p.y}`).join(' '), class: cls, 'stroke-width': 3 * u }));
      for (const street of map.streets ?? []) if (street.kind === 'quarter') area(pointsOf(street), `ke-quarter${street.id === m.editStreet ? ' editing' : ''}`);
      for (const street of map.streets ?? []) { if (street.kind === 'quarter') continue; if (street.kind !== 'foot') trace(pointsOf(street), 'ke-streetedge', EDGE_WIDTH[street.kind] ?? 8); trace(pointsOf(street), `ke-street ${street.kind}${street.id === m.editStreet ? ' editing' : ''}`, ROAD_WIDTH[street.kind] ?? 5); }
      if (!map.hideNames && !map.hiddenLabels?.includes('streets')) for (const street of map.streets ?? []) overlay.append(streetName({ ...street, points: pointsOf(street) }, 'ke-streetname', 12 * u));
      // a wide invisible line over every street: it is what the right button and the pointer meet
      for (const street of map.streets ?? []) overlay.append(svg('polyline', { points: [...pointsOf(street), ...(street.kind === 'quarter' ? [pointsOf(street)[0]] : [])].map(p => `${p.x},${p.y}`).join(' '), class: 'ke-streethit', 'data-street': street.id, 'stroke-width': 16 * u, fill: 'none' }));
      // the way of the trip of the chat, when it goes along the streets of this map
      const going = enc().tripInfo?.() ?? null;
      if (going?.ok && going.map?.id === map.id) trace(going.map.points, 'ke-routeline', 4);
      line(m.path, 'ke-mpath');
      if (m.draw) {
        const stretch = [...m.draw.points, ...(m.draw.hover ? [m.draw.hover] : [])];
        if (m.draw.kind === 'quarter' && stretch.length > 2) area(stretch, 'ke-quarter drawing');
        else if (stretch.length > 1) { if (m.draw.kind !== 'foot' && m.draw.kind !== 'quarter') trace(stretch, 'ke-streetedge', EDGE_WIDTH[m.draw.kind] ?? 8); trace(stretch, `ke-street ${m.draw.kind} drawing`, ROAD_WIDTH[m.draw.kind] ?? 5); }
        for (const point of m.draw.points) overlay.append(svg('circle', { cx: point.x, cy: point.y, r: 4 * u, class: 'ke-mdot' }));
      }
      const editing = m.editStreet ? (map.streets ?? []).find(street => street.id === m.editStreet) : null;
      if (editing) pointsOf(editing).forEach((point, i) => overlay.append(svg('circle', { cx: point.x, cy: point.y, r: 7 * u, class: 'ke-vertex', 'data-i': i, 'stroke-width': 2 * u })));
      // the heroes of the trip: at the pin of the place they are in, or along the drawn road between two places
      const party = partySpot();
      if (party) {
        overlay.append(svg('circle', { cx: party.x, cy: party.y, r: 13 * u, class: 'ke-mparty' }));
        const glyph = svg('text', { x: party.x, y: party.y + 5 * u, 'font-size': 15 * u, 'text-anchor': 'middle', class: 'ke-mpartyicon' });
        glyph.textContent = '🧭';
        overlay.append(glyph);
      }
      if (map.labels && !map.hideNames && !map.hiddenLabels?.includes('streets')) overlay.append(mapLabels(map.labels, u, v));
      for (const point of [...m.path, ...m.calib]) overlay.append(svg('circle', { cx: point.x, cy: point.y, r: 4 * u, class: 'ke-mdot' }));
      if (m.calib.length === 2) line(m.calib, 'ke-mcalib');
      for (const saved of map.pins) {
        let pin = saved;
        if (live.get(saved.entryId)) {
          const to = live.get(saved.entryId);
          pin = { ...saved, x: to.x, y: to.y, ...(saved.x2 !== undefined ? { x2: saved.x2 + to.x - saved.x, y2: saved.y2 + to.y - saved.y } : {}) };
        }
        const entry = entryOf(pin.entryId);
        if (!entry) continue;
        // how much ground the settlement really takes: seen once the map is close enough for it
        const radius = map.kmPerPx && !map.city ? settlementKm(saved, entry) / 2 / map.kmPerPx : 0;
        if (radius > 10 * u) overlay.append(svg('circle', { cx: pin.x, cy: pin.y, r: radius, class: 'ke-msize', 'stroke-width': 1.5 * u }));
        const g = svg('g', { class: 'ke-mpin', 'data-entry': pin.entryId });
        const look = pinLook(map, saved, entry);
        const paint = look.color ? `fill:${PIN_COLORS[look.color][1]}` : null;
        const sign = (x, y, r) => look.image ? svg('image', { href: markSrc(look.image), x: x - r * 1.5, y: y - r * 1.5, width: r * 3, height: r * 3, class: 'ke-mpin-dot picture', preserveAspectRatio: 'xMidYMid meet' }) : svg('path', { d: markPath(look.mark, x, y, r), class: `ke-mpin-dot${look.color ? ' own' : ''}`, 'fill-rule': 'evenodd', style: paint, 'data-mark': look.mark, 'data-color': look.color || null });
        if (pin.x2 !== undefined) g.append(svg('line', { x1: pin.x, y1: pin.y, x2: pin.x2, y2: pin.y2, class: 'ke-mseg', 'stroke-width': 8 * u, 'stroke-linecap': 'round' }), sign(pin.x2, pin.y2, 6 * u));
        if (m.panel === 'looks' && saved.entryId === m.lookPin) g.append(svg('circle', { cx: pin.x, cy: pin.y, r: 15 * u, class: 'ke-mpin-chosen', 'stroke-width': 3 * u }));
        g.append(sign(pin.x, pin.y, 8 * u), svg('text', { x: pin.x + 12 * u, y: pin.y + 4 * u, 'font-size': 13 * u, class: 'ke-mpin-text' }));
        g.lastChild.textContent = entry.name;
        if (map.hideNames || map.hiddenLabels?.includes(kindOfPin(entry))) g.lastChild.setAttribute('display', 'none'); // the name stays in the node: the bubble and the search know it
        if (cityOfEntry(data, map.id, saved.entryId)) { g.setAttribute('data-city', ''); g.insertBefore(svg('circle', { cx: pin.x, cy: pin.y, r: 12 * u, class: 'ke-mcityring', 'stroke-width': 2 * u }), g.firstChild); }
        overlay.append(g);
      }
      if (m.found) overlay.append(svg('circle', { cx: m.found.x, cy: m.found.y, r: 20 * u, class: 'ke-mfound', 'stroke-width': 3 * u }));
      // towns without a pinned card are marked by their own sign
      for (const city of citiesOf(data, map.id)) {
        if (city.city.entryId && map.pins.some(pin => pin.entryId === city.city.entryId)) continue;
        const { x, y } = city.city.at;
        const g = svg('g', { class: 'ke-mpin ke-mtown', 'data-town': city.id });
        g.append(svg('rect', { x: x - 7 * u, y: y - 7 * u, width: 14 * u, height: 14 * u, class: 'ke-mpin-dot' }), svg('text', { x: x + 12 * u, y: y + 4 * u, 'font-size': 13 * u, class: 'ke-mpin-text' }));
        g.lastChild.textContent = city.name;
        if (map.hideNames || map.hiddenLabels?.includes('city')) g.lastChild.setAttribute('display', 'none');
        overlay.append(g);
      }
      if (m.cityNew) overlay.append(svg('circle', { cx: m.cityNew.x, cy: m.cityNew.y, r: 12 * u, class: 'ke-mcityring', 'stroke-width': 2 * u }));
    }

    // pan, zoom, click: the pointer logic
    let drag = null;
    let pressedStreet = '';
    let pressedRoad = '';
    const pointOf = event => clientToImage(rectOf(), getView(), event.clientX, event.clientY);
    const boxXY = event => { const r = box.getBoundingClientRect(); return [event.clientX - r.left, event.clientY - r.top]; };
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      menu.close();
      const pinNode = event.target.closest?.('.ke-mpin');
      const vertex = event.target.closest?.('.ke-vertex');
      pressedStreet = event.target.closest?.('.ke-streethit')?.dataset.street ?? '';
      pressedRoad = event.target.closest?.('.ke-mroad')?.dataset.road ?? '';
      drag = { x: event.clientX, y: event.clientY, moved: false, pin: pinNode?.dataset.entry ?? '', town: pinNode?.dataset.town ?? '', vertex: vertex ? Number(vertex.dataset.i) : -1 };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag) { if (m.draw) { m.draw.hover = pointOf(event); draw(); } return; }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      if (drag.vertex >= 0 && m.editStreet) {
        const street = (map.streets ?? []).find(item => item.id === m.editStreet);
        if (street) {
          const points = (m.editLive?.id === street.id ? m.editLive.points : street.points).map(point => ({ ...point }));
          points[drag.vertex] = pointOf(event);
          m.editLive = { id: street.id, points };
          draw();
        }
        return;
      }
      if (drag.pin && m.tool === 'pan') {
        live.set(drag.pin, pointOf(event));
        draw();
        return;
      }
      m.views.set(map.id, panView(getView(), rectOf(), dx, dy, picture));
      drag.x = event.clientX; drag.y = event.clientY;
      draw();
    });
    canvas.addEventListener('pointerup', event => {
      const was = drag;
      drag = null;
      canvas.releasePointerCapture?.(event.pointerId);
      if (!was) return;
      const point = pointOf(event);
      if (was.moved) {
        if (was.vertex >= 0 && m.editLive) {
          const edit = m.editLive;
          m.editLive = null;
          attempt(async () => { enc().apply(current => updateStreet(current, map.id, edit.id, { points: edit.points }), { silent: true }); ctx.render(); });
          return;
        }
        if (was.pin && m.tool === 'pan' && live.has(was.pin)) {
          const place = live.get(was.pin);
          live.clear();
          attempt(async () => { enc().apply(current => movePin(current, map.id, was.pin, place.x, place.y)); ctx.render(); });
        }
        return;
      }
      if (was.vertex >= 0) return;
      // a press on a road opens its card
      if (m.tool === 'pan' && !was.pin && !was.town && pressedRoad) { menu.close(); m.roadCard = pressedRoad; ctx.render(); return; }
      click(point, was.pin, was.town, boxXY(event));
    });
    // a double press ends the road that is being drawn
    canvas.addEventListener('dblclick', event => {
      if (m.draw) { finishDraw(); return; }
      // the pointer is held by the picture while pressed, so the street under it is remembered at the press
      const id = event.target.closest?.('.ke-streethit')?.dataset.street ?? pressedStreet;
      if (m.tool === 'pan' && id) { m.streetCard = id; ctx.render(); }
    });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      m.views.set(map.id, zoomView(getView(), rectOf(), event.clientX, event.clientY, event.deltaY < 0 ? 1.2 : 1 / 1.2, picture));
      draw();
    }, { passive: false });

    function click(point, pinId, townId = '', xy = [20, 20]) {
      if (townId && (m.tool === 'pan' || m.tool === 'city')) { openMap(townId); return; }
      if (m.tool === 'draw') {
        if (!m.draw) return;
        const pin = pinId ? map.pins.find(item => item.entryId === pinId) : null;
        const snap = pin ?? nearVertex(point);
        m.draw.points.push(snap ? { x: snap.x, y: snap.y } : point);
        draw();
        renderModebar();
        return;
      }
      if (m.tool === 'move') {
        const id = m.movePin;
        resetModes();
        if (id) attempt(async () => { enc().apply(current => movePin(current, map.id, id, point.x, point.y)); ctx.render(); }, 'Булавка переставлена');
        else ctx.render();
        return;
      }
      if (m.tool === 'city') {
        const city = pinId ? cityOfEntry(data, map.id, pinId) : null;
        if (city) { openMap(city.id); return; }
        const pin = pinId ? map.pins.find(item => item.entryId === pinId) : null;
        m.cityNew = { mapId: map.id, x: pin?.x ?? point.x, y: pin?.y ?? point.y, entryId: pinId || m.cityNew?.entryId || '', name: m.cityNew?.name ?? '' };
        ctx.render();
        return;
      }
      // while the looks are open a press on a pin picks it for them instead of opening its card
      if (m.tool === 'pan') {
        if (pinId && m.panel === 'looks') { m.lookPin = pinId; ctx.render(); }
        else if (pinId) menu.open(xy[0], xy[1], pinMenu(pinId));
        else menu.close();
        return;
      }
      if (m.tool === 'measure') {
        // a click on a pin takes the point of the pin: the first one is where the road starts, the last one where it ends
        const pin = pinId ? map.pins.find(item => item.entryId === pinId) : null;
        if (pin) { if (!m.path.length) m.from = pinId; else m.to = pinId; }
        m.path.push(pin ? { x: pin.x, y: pin.y } : point);
        ctx.render();
        return;
      }
      if (m.tool === 'calibrate') {
        if (m.calib.length >= 2) return;
        // a press on a pin takes the point of the pin
        const pin = pinId ? map.pins.find(item => item.entryId === pinId) : null;
        m.calib.push(pin ? { x: pin.x, y: pin.y } : point);
        ctx.render();
      }
    }
    const bubble = element('div', { className: 'ke-pinbubble', hidden: true, role: 'tooltip' });
    const tip = element('div', { className: 'ke-roadtip', hidden: true, role: 'tooltip' });
    const box = element('div', { className: 'ke-mapbox' }, [canvas, bubble, tip]);
    const menu = createMapMenu(box);
    const modebar = element('div', { className: 'ke-modebar', role: 'status', hidden: true });
    const float = element('div', { className: 'ke-float', hidden: true });
    box.append(modebar, float);
    /** The card of a street or a block: its name and description. It opens when one is drawn and by a double press on it. */
    function streetCard(street) {
      const name = element('input', { type: 'text', value: street.name, maxLength: 80, 'aria-label': 'Название' });
      const about = element('textarea', { rows: 4, maxLength: 600, placeholder: 'Что это за место: чем пахнет, кто живёт, чем известно', 'aria-label': 'Описание' });
      about.value = street.about ?? '';
      const close = () => { m.streetCard = ''; ctx.render(); };
      const save = () => attempt(async () => { enc().apply(current => updateStreet(current, map.id, street.id, { name: name.value, about: about.value }), { silent: true }); close(); }, 'Сохранено');
      name.addEventListener('keydown', event => { if (event.key === 'Enter') save(); });
      for (const field of [name, about]) field.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
      return element('div', { className: 'card ke-streetcard' }, [
        element('h3', { text: STREET_KINDS[street.kind] }), name, about,
        element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
          button('Сохранить', 'btn small primary', save), button('Закрыть', 'btn small', close),
          button('Удалить', 'btn small danger', () => attempt(async () => { enc().apply(current => removeStreet(current, map.id, street.id), { silent: true }); close(); }, 'Удалено')),
        ]),
      ]);
    }
    // the last step of the scale: how far apart the two places are, in kilometres, metres or days on foot
    function scaleForm() {
      const foot = modesOf(data.worlds.find(world => world.id === worldId)).find(mode => mode.id === 'foot') ?? DEFAULT_MODES[0];
      const units = [['km', 'километров', 1], ['m', 'метров', 0.001], ['days', `дней пешком (день ≈ ${formatDistance(dayKm(foot))})`, dayKm(foot)]];
      const value = element('input', { type: 'number', min: '0', step: 'any', 'aria-label': 'Сколько между этими местами' });
      const unit = element('select', { 'aria-label': 'В чём' }, units.map(([id, text]) => element('option', { value: id, text, selected: id === m.calibUnit })));
      unit.addEventListener('change', () => { m.calibUnit = unit.value; });
      const done = () => {
        if (!(Number(value.value) > 0)) { value.focus(); return; }
        attempt(async () => {
          const per = units.find(([id]) => id === unit.value)[2];
          enc().apply(current => updateMap(current, map.id, { kmPerPx: kmPerPxFrom(m.calib[0], m.calib[1], Number(value.value) * per) }), { silent: true });
          resetModes(); m.calib = []; m.panel = 'dist'; ctx.render();
        }, 'Масштаб задан: расстояния между булавками считаются сами');
      };
      value.addEventListener('keydown', event => { if (event.key === 'Enter') done(); });
      setTimeout(() => { if (value.isConnected) value.focus(); }, 0);
      return element('div', { className: 'card ke-scaleform' }, [
        element('h3', { text: 'Сколько между этими местами?' }),
        element('div', { className: 'ku-row', style: { gap: '8px' } }, [value, unit]),
        element('div', { className: 'ku-row', style: { gap: '8px' } }, [button('Готово', 'btn small primary', done), button('Отмена', 'btn small', cancelMode)]),
      ]);
    }
    function roadCard(road) {
      const close = () => { m.roadCard = ''; ctx.render(); };
      const fields = travel.roadFields(data, data.worlds.find(world => world.id === worldId), road);
      const remove = fields.pop();
      return element('div', { className: 'card ke-roadcard' }, [
        element('h3', { text: `${entryOf(road.fromId)?.name ?? '?'} ↔ ${entryOf(road.toId)?.name ?? '?'}` }),
        ...fields,
        element('div', { className: 'ku-row ke-roadacts' }, [
          ...(road.path?.mapId === map.id ? [button('Убрать линию с карты', 'btn small', () => { m.roadCard = ''; attempt(async () => { enc().apply(current => clearRoadLine(current, road.id)); ctx.render(); }); }, 'Сама дорога и её километры остаются')] : []),
          button('Закрыть', 'btn small', close),
          remove,
        ]),
      ]);
    }
    const carded = (map.streets ?? []).find(item => item.id === m.streetCard);
    if (m.cityNew) { float.hidden = false; float.append(cityForm(data, map)); }
    else if (carded) { float.hidden = false; float.append(streetCard(carded)); }
    else if (data.edges.some(edge => edge.id === m.roadCard)) { float.hidden = false; float.append(roadCard(data.edges.find(edge => edge.id === m.roadCard))); }
    else if (m.tool === 'calibrate' && m.calib.length === 2) { float.hidden = false; float.append(scaleForm()); }

    const apply = (change, done) => attempt(async () => { enc().apply(change, { silent: true }); ctx.render(); }, done);
    // ---- modes of the map: drawing a road, correcting its points, measuring, moving a pin, placing a chosen card
    function resetModes() { m.tool = 'pan'; m.draw = null; m.editStreet = ''; m.editLive = null; m.movePin = ''; m.note = null; }
    function cancelMode() { const was = m.tool; resetModes(); if (was === 'measure') m.path = []; m.calib = []; m.cityNew = null; ctx.render(); }
    const modeStart = (tool, extra = {}) => { menu.close(); resetModes(); m.cityNew = null; m.panel = ''; m.tool = tool; Object.assign(m, extra); ctx.render(); };
    const unitNow = () => unitPerScreenPx(rectOf(), getView());
    function nearVertex(point) {
      const reach = 10 * unitNow();
      let best = null;
      for (const street of map.streets ?? []) for (const vertex of street.points) { const gap = Math.hypot(vertex.x - point.x, vertex.y - point.y); if (gap < reach && (!best || gap < best.gap)) best = { x: vertex.x, y: vertex.y, gap }; }
      return best;
    }
    const startDraw = (kind, first = null, streetId = '', points = []) => modeStart('draw', { draw: { kind, points: [...points, ...(first ? [{ x: first.x, y: first.y }] : [])], streetId, hover: null } });
    function finishDraw() {
      const d = m.draw;
      if (!d) return;
      const points = [];
      for (const point of d.points) if (!points.length || Math.hypot(point.x - points.at(-1).x, point.y - points.at(-1).y) > 3 * unitNow()) points.push({ x: point.x, y: point.y });
      if (points.length < (d.kind === 'quarter' ? 3 : 2)) { setStatus(d.kind === 'quarter' ? 'Для квартала нужны хотя бы три точки: обведите его по углам.' : 'Нужны хотя бы две точки: нажмите на карте ещё раз.', true); return; }
      resetModes();
      if (d.streetId) { attempt(async () => { enc().apply(current => updateStreet(current, map.id, d.streetId, { points })); ctx.render(); }, 'Дорога продолжена'); return; }
      const number = (map.streets ?? []).filter(street => street.kind === d.kind).length + 1;
      attempt(async () => { enc().apply(current => { const made = addStreet(current, map.id, { name: `${STREET_KINDS[d.kind]} ${number}`, kind: d.kind, points }); m.streetCard = made.street.id; return made; }); ctx.render(); }, `${STREET_KINDS[d.kind]}: впишите название и описание`);
    }
    const editShape = id => modeStart('pan', { editStreet: id, note: { text: 'Тяните точки. Правая кнопка по точке убирает её, по линии добавляет новую.', danger: false } });
    const placeAt = (entry, point) => attempt(async () => { enc().apply(current => setPin(current, map.id, entry.id, point.x, point.y)); ctx.render(); }, `Булавка: ${entry.name}`);

    function renderModebar() {
      const left = [];
      const act = [];
      const add = (label, run, cls = 'btn small') => act.push(button(label, cls, run));
      if (m.tool === 'draw' && m.draw) {
        left.push(`${STREET_GLYPH[m.draw.kind]} ${STREET_KINDS[m.draw.kind]}: нажимайте по карте. Точек: ${m.draw.points.length}. Двойной щелчок или Enter заканчивает.`);
        add('✓ Закончить', finishDraw, 'btn small primary');
        add('↶ Точка', () => { m.draw.points.pop(); draw(); renderModebar(); });
        add('✕ Отмена', cancelMode);
      } else if (m.editStreet) {
        left.push('Правка дороги: тяните точки; правая кнопка по точке убирает её, по линии добавляет.');
        add('✓ Готово', cancelMode, 'btn small primary');
      } else if (m.tool === 'measure') {
        left.push(`📏 Точек: ${m.path.length}${m.path.length > 1 ? `, длина ${formatDistance(km(m.path))}` : ''}. Нажимайте по изгибам пути; булавка берёт свою точку.`);
        add('↶ Точка', () => { m.path.pop(); ctx.render(); });
        add('Сбросить', () => { m.path = []; ctx.render(); });
        add('✓ Готово', () => { resetModes(); m.panel = 'more'; ctx.render(); }, 'btn small primary');
      } else if (m.tool === 'calibrate') {
        left.push(m.calib.length === 0 ? 'Шаг 1 из 3: нажмите на первое место, расстояние от которого знаете.' : m.calib.length === 1 ? 'Шаг 2 из 3: нажмите на второе место.' : 'Шаг 3 из 3: впишите, сколько между ними.');
        add('✕ Отмена', cancelMode);
      } else if (m.tool === 'move') {
        left.push(`✥ Нажмите на карте, куда переставить «${entryOf(m.movePin)?.name ?? 'булавку'}».`);
        add('✕ Отмена', cancelMode);
      } else if (m.note?.text) {
        left.push(m.note.text);
        add('✕', () => { m.note = null; renderModebar(); });
      }
      modebar.hidden = !left.length;
      modebar.classList.toggle('danger', Boolean(m.note?.danger));
      modebar.replaceChildren(element('span', { className: 'ke-modebar-text', text: left[0] ?? '' }), element('span', { className: 'ke-modebar-btns' }, act));
    }
    renderModebar();
    m.key = event => {
      if (event.key === 'Escape') { if (menu.isOpen()) menu.close(); else if (m.tool !== 'pan' || m.editStreet) cancelMode(); }
      else if (event.key === 'Enter' && m.draw) finishDraw();
      else if (event.key === 'Backspace' && m.draw) { event.preventDefault(); m.draw.points.pop(); draw(); renderModebar(); }
    };

    // ---- the menu of the right button
    const unpinnedPlaces = () => {
      const pinned = new Set(map.pins.map(pin => pin.entryId));
      return data.entries.filter(entry => entry.worldId === worldId && !entry.archived && !pinned.has(entry.id)).sort((a, b) => (placeTypes.has(b.type) - placeTypes.has(a.type)) || a.name.localeCompare(b.name, 'ru'));
    };
    const chooser = (title, onPick) => {
      const input = element('input', { type: 'search', placeholder: 'Найти карточку по названию', 'aria-label': title });
      const list = element('div', { className: 'ke-ctx-list' });
      const fill = () => {
        const word = input.value.trim().toLocaleLowerCase('ru');
        const rows = unpinnedPlaces().filter(entry => !word || entry.name.toLocaleLowerCase('ru').includes(word)).slice(0, 60);
        list.replaceChildren(...(rows.length ? rows.map(entry => {
          const row = element('button', { type: 'button', className: 'ke-ctx-item', text: `${entry.name} · ${typeLabel(entry.type)}` });
          row.addEventListener('click', event => { event.stopPropagation(); menu.close(); onPick(entry); });
          return row;
        }) : [element('div', { className: 'muted ku-small', text: 'Карточек без булавки не нашлось.' })]));
      };
      input.addEventListener('input', fill);
      fill();
      return element('div', { className: 'ke-ctx-form' }, [element('div', { className: 'ke-ctx-title', text: title }), input, list]);
    };
    const newCardForm = point => {
      const name = element('input', { type: 'text', maxLength: 120, placeholder: 'Название', 'aria-label': 'Название новой карточки' });
      const type = element('select', { 'aria-label': 'Тип карточки' }, ENTRY_GROUPS.place.map(id => element('option', { value: id, text: typeLabel(id), selected: id === 'village' })));
      const make = () => {
        const title = name.value.trim();
        if (!title) { name.focus(); return; }
        menu.close();
        attempt(async () => { enc().apply(current => { const made = addEntry(current, { worldId, type: type.value, name: title }); return setPin(made.data, map.id, made.entry.id, point.x, point.y); }); ctx.render(); }, `Карточка «${title}» создана и поставлена на карту`);
      };
      name.addEventListener('keydown', event => { if (event.key === 'Enter') make(); });
      return element('div', { className: 'ke-ctx-form' }, [element('div', { className: 'ke-ctx-title', text: 'Новая карточка здесь' }), name, type, button('Создать и поставить', 'btn small primary', make)]);
    };
    const kindsRow = start => ({ squares: true, row: DRAW_TOOLS.map(([id, picture]) => ({ label: STREET_KINDS[id], icon: picture, onClick: () => start(id) })) });
    const reopen = (xy, items) => menu.open(xy[0], xy[1], items);
    
    function spotMenu(point, xy) {
      return [
        { title: 'Здесь' },
        { label: '📍 Поставить карточку…', onClick: () => reopen(xy, [{ node: chooser('Какую карточку поставить?', entry => placeAt(entry, point)) }]) },
        { label: '🆕 Новая карточка…', onClick: () => reopen(xy, [{ node: newCardForm(point) }]) },
        { sep: true }, { title: 'Нарисовать' },
        kindsRow(kind => startDraw(kind, point)),
        { sep: true },
        { label: '🏙 Карта города здесь…', onClick: () => { m.cityNew = { mapId: map.id, x: point.x, y: point.y, entryId: '', name: '' }; ctx.render(); } },
      ];
    }
    /** How wide the village or the city of a pin is: kept on the pin, the usual width of its kind until said. */
    function sizeRow(entry, pin) {
      const field = element('input', { type: 'number', min: '0', step: 'any', value: String(settlementKm(pin, entry)), 'aria-label': 'Ширина поселения, км' });
      field.addEventListener('change', () => { menu.close(); apply(current => setPinSize(current, map.id, entry.id, field.value), 'Ширина записана'); });
      return element('label', { className: 'ke-ctx-form ke-field' }, [element('span', { className: 'ke-lbl', text: 'Ширина поселения, км' }), field]);
    }
    function pinMenu(id) {
      const entry = entryOf(id);
      const pin = map.pins.find(item => item.entryId === id);
      if (!entry || !pin) return [];
      const city = cityOfEntry(data, map.id, id);
      return [
        { title: entry.name },
        { label: '📖 Открыть карточку', onClick: () => openEntry(entry) },
        { label: city ? '🏙 Карта города' : '🏙 Загрузить карту города', onClick: () => { if (city) openMap(city.id); else { m.cityNew = { mapId: map.id, x: pin.x, y: pin.y, entryId: id, name: '' }; ctx.render(); } } },
        { sep: true }, { title: 'Нарисовать от этой булавки' },
        kindsRow(kind => startDraw(kind, pin)),
        { label: '📏 Расстояния отсюда', onClick: () => { m.distFrom = id; m.panel = 'dist'; ctx.render(); } },
        ...(settlementKm(pin, entry) && !map.city ? [{ node: sizeRow(entry, pin) }] : []),
        { sep: true },
        { label: '✥ Переместить', onClick: () => modeStart('move', { movePin: id }) },
        { label: '🗑 Убрать булавку', danger: true, onClick: () => attempt(async () => { enc().apply(current => removePin(current, map.id, id)); ctx.render(); }, 'Булавка убрана') },
      ];
    }
    function streetMenu(street, point, xy) {
      const rename = element('input', { type: 'text', value: street.name, maxLength: 80, 'aria-label': `Название «${street.name}»` });
      const save = () => { if (rename.value.trim() && rename.value.trim() !== street.name) { menu.close(); apply(current => updateStreet(current, map.id, street.id, { name: rename.value }), 'Название изменено'); } };
      rename.addEventListener('keydown', event => { if (event.key === 'Enter') save(); });
      rename.addEventListener('change', save);
      const items = [
        { title: `${STREET_GLYPH[street.kind]} ${STREET_KINDS[street.kind]}` },
        { node: element('div', { className: 'ke-ctx-form' }, [rename]) },
        { row: Object.entries(STREET_KINDS).map(([id, label]) => ({ label: `${STREET_GLYPH[id]}${street.kind === id ? ' ✓' : ''}`, hint: label, onClick: () => apply(current => updateStreet(current, map.id, street.id, { kind: id }), label) })) },
        { label: '📝 Название и описание', onClick: () => { m.streetCard = street.id; ctx.render(); } },
        { label: '✏ Править точки', onClick: () => editShape(street.id) },
        ...(street.kind === 'quarter' ? [] : [{ label: '➕ Продолжить с конца', onClick: () => startDraw(street.kind, null, street.id, street.points) }]),
      ];
      if (m.editStreet === street.id) {
        let at = 0;
        let best = Infinity;
        street.points.slice(1).forEach((b, i) => {
          const a = street.points[i];
          const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const t = clamp(((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / (len * len), 0, 1);
          const gap = Math.hypot(point.x - (a.x + (b.x - a.x) * t), point.y - (a.y + (b.y - a.y) * t));
          if (gap < best) { best = gap; at = i + 1; }
        });
        items.splice(1, 0, { label: '＋ Добавить точку здесь', onClick: () => apply(current => updateStreet(current, map.id, street.id, { points: [...street.points.slice(0, at), { x: point.x, y: point.y }, ...street.points.slice(at)] })) });
      }
      items.push({ sep: true }, { label: '🗑 Удалить', danger: true, onClick: () => apply(current => removeStreet(current, map.id, street.id), 'Удалено') });
      void xy;
      return items;
    }
    canvas.addEventListener('contextmenu', event => {
      event.preventDefault();
      const [x, y] = boxXY(event);
      const xy = [x, y];
      const point = pointOf(event);
      if (m.draw) { menu.open(x, y, [{ title: STREET_KINDS[m.draw.kind] }, { label: '✓ Закончить', onClick: finishDraw }, { label: '↶ Убрать последнюю точку', onClick: () => { m.draw.points.pop(); draw(); renderModebar(); } }, { label: '✕ Отмена', danger: true, onClick: cancelMode }]); return; }
      if (m.tool !== 'pan') { menu.open(x, y, [{ title: 'Режим карты' }, { label: '✕ Выйти из режима', onClick: cancelMode }]); return; }
      const pinNode = event.target.closest?.('.ke-mpin');
      const vertex = event.target.closest?.('.ke-vertex');
      const hit = event.target.closest?.('.ke-streethit');
      const street = hit ? (map.streets ?? []).find(item => item.id === hit.dataset.street) : null;
      if (vertex && m.editStreet) {
        const index = Number(vertex.dataset.i);
        const editing = (map.streets ?? []).find(item => item.id === m.editStreet);
        menu.open(x, y, [{ label: '🗑 Убрать точку', danger: true, onClick: () => { if (editing && editing.points.length > 2) apply(current => updateStreet(current, map.id, editing.id, { points: editing.points.filter((p, i) => i !== index) })); else setStatus('В дороге должно остаться хотя бы две точки.', true); } }]);
      } else if (pinNode?.dataset.entry) menu.open(x, y, pinMenu(pinNode.dataset.entry));
      else if (pinNode?.dataset.town) menu.open(x, y, [{ label: '🏙 Открыть карту города', onClick: () => openMap(pinNode.dataset.town) }]);
      else if (street) menu.open(x, y, streetMenu(street, point, xy));
      else menu.open(x, y, spotMenu(point, xy));
    });

    // the words of a road stand above the pointer (below it near the top edge), so the arrow never lies on them
    canvas.addEventListener('pointermove', event => {
      const hint = drag ? '' : event.target.closest?.('.ke-mroad')?.getAttribute('data-hint');
      if (!hint) { tip.hidden = true; return; }
      tip.textContent = hint;
      tip.hidden = false;
      const rect = box.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const half = (tip.offsetWidth || 240) / 2;
      tip.style.left = `${clamp(x, half + 4, Math.max(half + 4, (rect.width || 800) - half - 4))}px`;
      tip.style.top = `${y}px`;
      tip.classList.toggle('below', y < (tip.offsetHeight || 60) + 24);
    });
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
    // the bubble over a pin: a small upright card with a tail, the picture on top and the name under it (only when it is switched on for this map)
    const BUBBLE_W = 132;
    const TOWN_BUBBLE_W = 240;
    const fillBubble = entry => {
      const face = entry.image ? element('img', { className: 'ke-pinbubble-img', src: imageUrl(entry.image), alt: '' }) : element('span', { className: 'ke-pinbubble-img ke-pinbubble-none' }, [defaultPicture(pictureKey(entry))]);
      bubble.replaceChildren(face, element('span', { className: 'ke-pinbubble-name', text: entry.name }));
      bubble.dataset.entry = entry.id;
    };
    /** The bubble of a town: its name and who and what stands on its map, by their pictures. */
    const fillTown = (city, entry) => {
      const cards = cardsOfCity(data, city);
      bubble.replaceChildren(
        element('span', { className: 'ke-pinbubble-name', text: entry?.name ?? city.name }),
        cards.length ? element('span', { className: 'ke-citycrowd' }, [
          ...cards.slice(0, 12).map(card => element('span', { className: 'ke-cityface', title: card.name }, [
            card.image ? element('img', { src: imageUrl(card.image), alt: '' }) : element('span', { className: 'ke-pinbubble-none' }, [defaultPicture(pictureKey(card))]),
            element('span', { text: card.name }),
          ])),
          ...(cards.length > 12 ? [element('span', { className: 'muted ku-small', text: `и ещё ${cards.length - 12}` })] : []),
        ]) : element('span', { className: 'muted ku-small', text: 'На карте города пока нет карточек.' }),
      );
      bubble.dataset.entry = city.id;
    };
    canvas.addEventListener('pointermove', event => {
      const node = !drag?.moved ? event.target.closest?.('.ke-mpin') : null;
      const city = node ? (node.dataset.town ? data.maps.find(item => item.id === node.dataset.town) : cityOfEntry(data, map.id, node.dataset.entry)) : null;
      const entry = node ? entryOf(node.dataset.entry) : null;
      if (!city && !(entry && map.pinBubble)) { bubble.hidden = true; return; }
      bubble.classList.toggle('town', Boolean(city));
      if (city) { if (bubble.dataset.entry !== city.id) fillTown(city, entry); } else if (bubble.dataset.entry !== entry.id) fillBubble(entry);
      // the tail points at the dot of the pin: the card stands above it (below it when the pin is near the top edge)
      const rect = box.getBoundingClientRect();
      const dot = node.querySelector?.('.ke-mpin-dot')?.getBoundingClientRect?.();
      const cx = (dot && dot.width ? dot.left + dot.width / 2 : event.clientX) - rect.left;
      const cy = (dot && dot.height ? dot.top + dot.height / 2 : event.clientY) - rect.top;
      const wide = city ? TOWN_BUBBLE_W : BUBBLE_W;
      const half = wide / 2;
      const centre = clamp(cx, half + 4, Math.max(half + 4, (rect.width || 800) - half - 4));
      bubble.style.left = `${centre}px`;
      bubble.style.top = `${cy}px`;
      bubble.style.setProperty('--tail', `${clamp(half + cx - centre, 16, wide - 16)}px`);
      bubble.hidden = false;
      bubble.classList.toggle('below', cy < (city ? (bubble.offsetHeight || 200) + 20 : 210));
      bubble.hidden = false;
    });
    canvas.addEventListener('pointerleave', () => { bubble.hidden = true; });
    draw();

    // ---- scale: set once by two places, then the distances between the pins are counted by themselves
    const pinned = map.pins.map(pin => ({ pin, entry: entryOf(pin.entryId) })).filter(item => item.entry);
    const widthKm = element('input', { type: 'number', min: '0', step: 'any', placeholder: 'км', 'aria-label': 'Ширина всей карты, км' });
    const setScale = (kmPerPx, done) => attempt(async () => { enc().apply(current => updateMap(current, map.id, { kmPerPx: kmPerPx() })); ctx.render(); }, done);
    // a town map may take the width of its settlement, said on the map of the world
    const parent = map.city ? data.maps.find(item => item.id === map.city.parentId) : null;
    const townEntry = map.city?.entryId ? entryOf(map.city.entryId) : null;
    const townKm = townEntry ? settlementKm(parent?.pins.find(pin => pin.entryId === townEntry.id), townEntry) : 0;
    const distList = element('div', { className: 'ke-pinlist' });
    const distFrom = entryPicker(entryOptions(data, pinned.map(({ entry }) => entry)), { value: m.distFrom, ariaLabel: 'От какой карточки', emptyLabel: '— выберите —', onPick: id => { m.distFrom = id; ctx.render(); } });
    if (map.kmPerPx && pinned.some(item => item.entry.id === m.distFrom)) {
      distList.append(...pinned.filter(item => item.entry.id !== m.distFrom).map(({ entry }) => ({ entry, km: pinDistanceKm(map, m.distFrom, entry.id) })).sort((a, b) => a.km - b.km)
        .map(({ entry, km: far }) => element('div', { className: 'ke-distrow' }, [element('span', { text: entry.name }), element('span', { text: formatDistance(far) })])));
    }
    const scaleCard = element('div', { className: 'card' }, [
      element('h3', { text: 'Масштаб карты' }),
      element('p', { className: 'muted ku-small', text: map.kmPerPx ? `Вся карта — ${formatDistance(map.kmPerPx * map.width)} в ширину.` : 'Масштаб не задан. Покажите на карте два места и скажите, сколько между ними: дальше расстояния посчитаются сами.' }),
      button(map.kmPerPx ? 'Задать заново' : 'Задать масштаб', 'btn small primary', () => modeStart('calibrate', { calib: [] })),
      ...(townKm ? [button(`Вся картинка = ширина поселения (${formatDistance(townKm)})`, 'btn small', () => setScale(() => kmPerPxFromWidth(map, townKm), 'Масштаб взят из ширины поселения'))] : []),
      element('details', { className: 'ke-extra' }, [
        element('summary', { text: 'Знаю ширину всей карты' }),
        element('span', { className: 'ku-row', style: { gap: '6px' } }, [widthKm, button('Применить', 'btn small', () => setScale(() => kmPerPxFromWidth(map, Number(widthKm.value)), 'Масштаб задан'))]),
        ...(map.kmPerPx ? [button('Сбросить масштаб', 'btn small', () => setScale(() => 0, 'Масштаб убран'))] : []),
      ]),
      ...(map.kmPerPx && pinned.length > 1 ? [finderField('Расстояния по прямой от', distFrom), distList] : []),
    ]);

    // ---- ruler and roads
    const pathPx = pathPixels(m.path);
    const pinnedOptions = entryOptions(data, pinned.map(({ entry }) => entry));
    const from = entryPicker(pinnedOptions, { value: m.from, ariaLabel: 'Дорога от', emptyLabel: '— выберите —', onPick: id => { m.from = id; ctx.render(); } });
    const to = entryPicker(pinnedOptions, { value: m.to, ariaLabel: 'Дорога до', emptyLabel: '— выберите —', onPick: id => { m.to = id; ctx.render(); } });
    const straight = m.from && m.to && m.from !== m.to ? pinDistanceKm(map, m.from, m.to) : null;
    // the line of the road: the points clicked, with the pins of both ends added when the line does not start or end on them
    const pinAt = id => map.pins.find(item => item.entryId === id);
    const roadPoints = () => {
      const points = [...m.path];
      const a = m.from ? pinAt(m.from) : null;
      const b = m.to ? pinAt(m.to) : null;
      if (a && points.length && Math.hypot(points[0].x - a.x, points[0].y - a.y) > 1) points.unshift({ x: a.x, y: a.y });
      if (b && points.length && Math.hypot(points.at(-1).x - b.x, points.at(-1).y - b.y) > 1) points.push({ x: b.x, y: b.y });
      return points;
    };
    const lineReady = m.from && m.to && m.from !== m.to && m.path.length >= 1;
    const walked = lineReady ? km(roadPoints()) : m.path.length >= 2 ? km(m.path) : null;
    const write = (value, label, drawn = false) => attempt(async () => {
      const line = drawn ? { mapId: map.id, points: roadPoints() } : {};
      enc().apply(current => writeRoadKm(current, m.from, m.to, value, { kind: m.roadKind, ...line }));
      if (drawn) { m.path = []; m.from = ''; m.to = ''; }
      ctx.render();
    }, `${label}: ${formatDistance(value)} записано как дорога (источник: карта)`);
    const kindPick = element('select', { 'aria-label': 'Вид пути' }, Object.entries(ROAD_KIND_LABELS).map(([id, label]) => element('option', { value: id, text: label })));
    kindPick.value = m.roadKind;
    kindPick.addEventListener('change', () => { m.roadKind = kindPick.value; });
    const ruler = element('div', { className: 'card' }, [
      element('h3', { text: 'Провести дорогу' }),
      element('p', { className: 'muted ku-small', text: m.path.length ? `Путь: точек ${m.path.length}, ${Math.round(pathPx)} px, ${formatDistance(walked)}.` : 'Дорога между двумя карточками: по ней герои путешествуют. Нажмите «Провести по карте», начните на булавке, ставьте точки по изгибам и закончите на другой.' }),
      button('Провести по карте', 'btn small', () => modeStart('measure', { path: [], from: '', to: '' })),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
        button('Убрать последнюю точку', 'btn small', () => { m.path.pop(); ctx.render(); }), button('Сбросить путь', 'btn small', () => { m.path = []; ctx.render(); }),
      ]),
      element('div', { className: 'ke-road' }, [
        finderField('Дорога от', from),
        finderField('до', to),
        element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: 'Вид пути' }), kindPick]),
      ]),
      element('p', { className: 'muted ku-small', text: m.from && m.to ? `По прямой между булавками: ${formatDistance(straight)}.` : 'Выберите две записи с булавками.' }),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
        button('Записать по прямой', 'btn small', () => write(straight, 'По прямой'), 'Запишет расстояние между булавками как дорогу между этими записями'),
        button('Записать дорогу по линии', 'btn small', () => write(walked, 'Дорога по линии', true), 'Запомнит линию на карте и её длину как дорогу между этими записями: по ней считается путь героев'),
      ]),
    ]);
    const writeButtons = [...ruler.querySelectorAll('button')].filter(node => /^Записать/.test(node.textContent));
    writeButtons[0].disabled = !(straight > 0);
    writeButtons[1].disabled = !(walked > 0 && lineReady);

    const cities = citiesOf(data, map.id);
    const citiesCard = element('div', { className: 'card' }, [
      element('h3', { text: `Города на карте: ${cities.length}` }),
      ...(cities.length ? [element('div', { className: 'ke-pinlist' }, cities.map(city => element('div', { className: 'ke-pinrow' }, [
        button(city.name, 'ke-link', () => openMap(city.id), 'Открыть карту города'),
        button('◎', 'btn small', () => { m.views.set(map.id, centerOn(getView(), city.city.at, picture)); draw(); }, 'Показать на карте'),
      ])))] : [element('p', { className: 'muted ku-small', text: 'Правая кнопка на булавке города (или на пустом месте): «Загрузить карту города».' })]),
    ]);
    // the bar over the map: square buttons, each calls up its own window; no panel stands beside the map
    const panels = [['dist', '📏', 'Масштаб и расстояния'], ['looks', '🎨', 'Значки и цвета'], ['labels', '🔤', 'Подписи'], ['more', '⋯', 'Ещё']];
    if (!panels.some(([id]) => id === m.panel)) m.panel = '';
    const square = (icon, label, on, run, hint = label) => { const node = button(icon, `btn small ke-mapbtn${on ? ' primary' : ''}`, run, hint); node.setAttribute('aria-label', label); node.setAttribute('aria-pressed', String(on)); return node; };
    const toggle = id => () => { m.panel = m.panel === id ? '' : id; m.lookPin = ''; ctx.render(); };
    // the search over the map: the cards pinned here, the streets and blocks, the roads and the town maps
    const middle = points => points[Math.floor(points.length / 2)];
    const things = [
      ...pinned.map(({ pin, entry }) => ({ name: entry.name, kind: typeLabel(entry.type), at: pin })),
      ...(map.streets ?? []).map(street => ({ name: street.name, kind: STREET_KINDS[street.kind], at: middle(street.points) })),
      ...data.edges.filter(road => road.path?.mapId === map.id).map(road => ({ name: `${entryOf(road.fromId)?.name ?? '?'} — ${entryOf(road.toId)?.name ?? '?'}`, kind: ROAD_KIND_LABELS[road.kind] ?? road.kind, at: middle(road.path.points) })),
      ...citiesOf(data, map.id).map(city => ({ name: city.name, kind: 'Карта города', at: city.city.at })),
      ...(map.labels ?? []).map(label => ({ name: label.t, kind: label.k === 'district' ? 'Район' : 'Улица', at: { x: middle(label.p)[0], y: middle(label.p)[1] } })),
    ];
    const find = element('input', { type: 'search', className: 'ke-mapfind', placeholder: 'Найти на карте', 'aria-label': 'Найти на карте', value: m.find });
    const found = element('div', { className: 'ke-mapfound', hidden: true });
    const show = thing => {
      const w = Math.min(getView().w, picture.width / 3);
      m.views.set(map.id, centerOn({ ...getView(), w, h: getView().h * (w / getView().w) }, thing.at, picture));
      m.found = { x: thing.at.x, y: thing.at.y };
      found.hidden = true;
      draw();
    };
    const search = () => {
      m.find = find.value;
      const word = m.find.trim().toLocaleLowerCase('ru');
      if (!word) { found.hidden = true; if (m.found) { m.found = null; draw(); } return; }
      const rows = things.filter(thing => thing.name.toLocaleLowerCase('ru').includes(word)).slice(0, 40);
      found.replaceChildren(...(rows.length ? rows.map(thing => {
        const row = element('button', { type: 'button', className: 'ke-ctx-item' }, [element('span', { text: thing.name }), element('span', { className: 'muted ku-small', text: thing.kind })]);
        row.addEventListener('click', () => show(thing));
        return row;
      }) : [element('span', { className: 'muted ku-small', text: 'На этой карте такого нет.' })]));
      found.hidden = false;
    };
    find.addEventListener('input', search);
    find.addEventListener('focus', search);
    find.addEventListener('keydown', event => {
      if (event.key === 'Enter') found.querySelector('button')?.click();
      else if (event.key === 'Escape') { event.stopPropagation(); find.value = ''; search(); }
    });
    const bar = element('div', { className: 'ke-mapbar' }, [
      element('div', { className: 'ke-mapsearch' }, [find, found]),
      ...panels.map(([id, icon, label]) => square(icon, label, m.panel === id, toggle(id))),
      square('💬', 'Облачка', Boolean(map.pinBubble), () => attempt(async () => { enc().apply(current => updateMap(current, map.id, { pinBubble: !map.pinBubble }), { silent: true }); ctx.render(); }), map.pinBubble ? 'Облачко над булавкой: включено' : 'Облачко над булавкой: когда наводишь, всплывает картинка и название карточки'),
      square(m.full ? '✕' : '⛶', m.full ? 'Свернуть' : 'На весь экран', m.full, event => { m.full = !m.full; setBigView(event.currentTarget, m.full); ctx.render(); }),
      element('span', { className: 'ke-mapbar-hint', text: 'Правая кнопка мыши: меню' }),
    ]);
    box.append(bar, compassRose('ke-compass'));
    const here = data.worlds.find(world => world.id === worldId);
    /** A part of the settings that unfolds; it stays unfolded while the page is drawn again. */
    const fold = (id, title, build) => {
      const node = element('details', { className: 'ke-mapfold', open: m.open.has(id) }, [element('summary', { text: title }), build()]);
      node.addEventListener('toggle', () => { if (node.open) m.open.add(id); else m.open.delete(id); });
      return node;
    };
    const content = {
      dist: () => [scaleCard],
      looks: () => [looksCard(data, map, entryOf)],
      labels: () => [labelsCard(data, map, entryOf)],
      more: () => [...(map.town ? [townCard(data, map, { ctx, enc, invoke, attempt, state: m.town })] : []), citiesCard, ruler,
        fold('roads', '🛣 Все дороги мира', () => travel.renderRoads(data, here)),
        fold('modes', '🐎 Способы передвижения', () => travel.renderModes(data, here)),
      ],
    };
    const stage = element('div', { className: 'ke-mapstage' }, [box]);
    if (m.panel) {
      const body = element('div', { className: 'ke-mapside' }, content[m.panel]());
      const key = m.panel;
      body.addEventListener('scroll', () => { m.scroll[key] = body.scrollTop; });
      setTimeout(() => { body.scrollTop = m.scroll[key] ?? 0; }, 0);
      const title = panels.find(([id]) => id === m.panel)[2];
      stage.append(element('aside', { className: 'ke-mapdrawer', role: 'dialog', 'aria-label': title }, [
        element('div', { className: 'ke-mappop-head' }, [element('strong', { text: title }), button('✕', 'btn small', toggle(m.panel), 'Закрыть окно')]),
        body,
      ]));
    }
    view.append(stage);
    fitStage(view, stage, draw);
    return view;
  }

  /** The map takes what is left of the window, so the whole picture is seen and the page does not scroll under it. */
  function fitStage(view, stage, redraw) {
    const fit = () => {
      if (!stage.isConnected || view.classList.contains('ke-full')) return;
      const scroller = view.closest('.page-embed, .content');
      if (!scroller || window.innerWidth <= 900) return;
      scroller.scrollTop = 0;
      const height = Math.floor(scroller.getBoundingClientRect().bottom - stage.getBoundingClientRect().top - 10);
      if (height > 200 && stage.style.height !== `${height}px`) { stage.style.height = `${height}px`; redraw(); }
    };
    m.watch?.disconnect();
    setTimeout(() => {
      fit();
      // the window of the studio is resized by its corner, without a «resize» of the page
      const scroller = view.closest('.page-embed, .content');
      if (scroller && typeof ResizeObserver === 'function') { m.watch = new ResizeObserver(() => fit()); m.watch.observe(scroller); }
    }, 0);
    m.fit = fit;
  }
  if (typeof window !== 'undefined') window.addEventListener('resize', () => m.fit?.());

  return { renderMap, showEntry, exitFull };
}
