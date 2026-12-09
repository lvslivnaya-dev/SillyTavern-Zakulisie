import { button, element } from '../helpers.js';
import { entryOptions, entryPicker, finderField } from '../entry-picker.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import { ENTRY_GROUPS, addEdge, updateEdge, removeEdge } from '../../core/worlds.js';
import { WEATHER_KINDS } from '../../core/weather.js';
import {
  DEFAULT_MODES, PART_LABELS, ROAD_KINDS, ROAD_LABELS, TRAVEL_PARTS, addMode, describeRule, modesOf, removeMode,
  isPictureIcon, modeGlyph, resetModes, updateMode,
} from '../../core/worlds-travel.js';

/**
 * The roads and the ways of moving, shown inside the map (its settings and the card of a road). A trip is set out only from the drawer.
 *   - the card of a road: kilometres, the kind, dangers, a special pace for a way of moving;
 *   - the roads of the world (also those written by hand);
 *   - the ways of moving: the starting five and the user's own, with rules that change the speed.
 *
 * deps: { ctx, enc(), invoke(name, payload), attempt(run, doneText) }
 */
const split = text => String(text ?? '').split(/[,;\n]/).map(item => item.trim()).filter(Boolean);
const factorText = value => String(Math.round(value * 100) / 100).replace('.', ',');

export function createTravelView({ ctx, enc, invoke = async () => undefined, attempt }) {
  const placeTypes = new Set(ENTRY_GROUPS.place);
  const t = { openModes: new Set(), openRoads: new Set(), armed: '', road: { fromId: '', toId: '', km: '', kind: 'road' } };

  /** The sign of a way of moving as a node (a picture or a symbol) and as plain text (selects and labels cannot hold a picture). */
  const iconNode = mode => (isPictureIcon(mode.icon) ? element('img', { className: 'ke-modeicon', src: imageUrl(mode.icon), alt: '' }) : element('span', { text: mode.icon }));
  const labelOf = mode => `${modeGlyph(mode) ? `${modeGlyph(mode)} ` : ''}${mode.name}`;

  const select = (options, value, label, onChange, { empty = '' } = {}) => {
    const node = element('select', { 'aria-label': label }, [
      ...(empty ? [element('option', { value: '', text: empty })] : []),
      ...options.map(([id, text]) => element('option', { value: id, text, selected: id === value })),
    ]);
    node.value = value;
    node.addEventListener('change', () => onChange(node.value));
    return node;
  };
  /** A field that finds a place by the letters typed (grouped by the kind of the card). */
  const finder = (label, options, value, ariaLabel, onPick, emptyLabel) => finderField(label, entryPicker(options, { value, ariaLabel, emptyLabel, onPick }), 'ke-tfield', 'muted ku-small');
  const field = (label, control, hint = '') => element('label', { className: 'ke-tfield' }, [
    element('span', { className: 'muted ku-small', text: label }), control, ...(hint ? [element('span', { className: 'muted ku-small', text: hint })] : []),
  ]);
  const input = (value, label, onChange, extra = {}) => {
    const node = element('input', { type: 'text', value, 'aria-label': label, ...extra });
    node.addEventListener('change', () => onChange(node.value));
    return node;
  };

  // ---- 2. the roads -----------------------------------------------------------------------------------------------------------------
  const change = (edge, changes) => attempt(async () => { enc().apply(current => updateEdge(current, edge.id, typeof changes === 'function' ? changes(current.edges.find(item => item.id === edge.id) ?? edge) : changes)); });
  /** Everything that can be said of one road. */
  function roadFields(data, world, edge) {
    const modes = modesOf(world);
    const km = input(edge.km ?? '', 'Километры', value => change(edge, { km: value }), { type: 'number', min: 0, step: 'any' });
    km.type = 'number';
    return [
      element('div', { className: 'ke-tform' }, [
        field('Километры', km),
        field('Вид', select(ROAD_KINDS.map(kind => [kind, ROAD_LABELS[kind]]), edge.kind, 'Вид дороги', value => change(edge, { kind: value }))),
        field('Опасности', input(edge.hazards.join('; '), 'Опасности', value => change(edge, { hazards: split(value) }), { placeholder: 'волки у брода; разбойники' })),
      ]),
      element('details', { className: 'ke-extra' }, [
        element('summary', { text: 'Свои дни пути и поправки для способов' }),
        element('div', { className: 'ke-tform' }, modes.flatMap(mode => {
          const days = input(edge.days?.[mode.id] ?? '', `Дней: ${mode.name}`, value => change(edge, current => ({ days: setKey(current.days, mode.id, value) })));
          const mult = input(edge.mult?.[mode.id] ?? '', `Поправка: ${mode.name}`, value => change(edge, current => ({ mult: setKey(current.mult, mode.id, value) })));
          days.type = 'number'; days.min = 0; days.step = 'any'; mult.type = 'number'; mult.min = 0.05; mult.step = 'any';
          return [field(`${labelOf(mode)}: дней пути`, days, 'пусто: считать по км'), field(`${labelOf(mode)}: скорость ×`, mult, 'пусто: без поправки')];
        })),
      ]),
      button(t.armed === edge.id ? 'Точно удалить дорогу?' : 'Удалить дорогу', 'btn small danger', () => {
        if (t.armed !== edge.id) { t.armed = edge.id; ctx.render(); return; }
        t.armed = '';
        attempt(async () => { enc().apply(current => removeEdge(current, edge.id)); });
      }),
    ];
  }

  function renderRoads(data, world) {
    const box = element('div', { className: 'card' });
    const byId = new Map(data.entries.map(entry => [entry.id, entry]));
    const roads = data.edges.filter(edge => edge.worldId === world.id);
    box.append(element('p', { className: 'muted ku-small', text: 'Расстояние между двумя местами. Дороги, проведённые по карте, появляются здесь сами. «Опасности» уйдут к модели, пока герои идут по этой дороге.' }));
    for (const edge of roads) {
      const row = element('details', { className: 'ke-road-row', open: t.openRoads.has(edge.id) });
      row.addEventListener('toggle', () => { if (row.open) t.openRoads.add(edge.id); else t.openRoads.delete(edge.id); });
      row.append(element('summary', { text: `${byId.get(edge.fromId)?.name ?? '?'} ↔ ${byId.get(edge.toId)?.name ?? '?'} · ${edge.km != null ? `${factorText(edge.km)} км` : 'без расстояния'} · ${ROAD_LABELS[edge.kind]}${edge.source === 'map' ? ' · с карты' : ''}` }), ...roadFields(data, world, edge));
      box.append(row);
    }
    const places = data.entries.filter(entry => entry.worldId === world.id && placeTypes.has(entry.type)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    if (places.length < 2) { box.append(element('p', { className: 'muted', text: 'Чтобы добавить дорогу, нужны хотя бы две записи-места.' })); return box; }
    const roadFinder = entryOptions(data, places);
    const km = input(t.road.km, 'Километры', value => { t.road.km = value; }, { placeholder: 'км' });
    km.type = 'number'; km.min = 0; km.step = 'any';
    box.append(element('div', { className: 'ke-tform ke-addroad' }, [
      finder('Откуда', roadFinder, t.road.fromId, 'Откуда', value => { t.road.fromId = value; ctx.render(); }, '— выберите —'),
      finder('Куда', roadFinder, t.road.toId, 'Куда', value => { t.road.toId = value; ctx.render(); }, '— выберите —'),
      field('Километры', km),
      field('Вид', select(ROAD_KINDS.map(kind => [kind, ROAD_LABELS[kind]]), t.road.kind, 'Вид', value => { t.road.kind = value; })),
      element('span', {}, [button('＋ Добавить дорогу', 'btn small', () => attempt(async () => {
        const { fromId, toId, kind } = t.road;
        const value = Number(km.value);
        if (!fromId || !toId) throw new Error('Выберите, какие два места соединяет дорога.');
        if (!(value > 0)) throw new Error('Напишите расстояние в километрах.');
        enc().apply(current => addEdge(current, { fromId, toId, kind, km: value, source: 'manual' }));
        t.road = { fromId: '', toId: '', km: '', kind: 'road' };
      }, 'Дорога добавлена'))]),
    ]));
    return box;
  }
  const setKey = (object, key, value) => {
    const next = { ...(object ?? {}) };
    if (value === '' || value == null) delete next[key]; else next[key] = Number(value);
    return next;
  };

  // ---- 3. the ways of moving -----------------------------------------------------------------------------------------------------------
  function renderModes(data, world) {
    const box = element('div', { className: 'card' });
    const modes = modesOf(world);
    box.append(element('h3', { text: '🐎 Способы движения' }));
    box.append(element('p', { className: 'muted ku-small', text: 'Время пути это расстояние на скорость. Правило меняет скорость, пока ВСЕ его условия сходятся (пустое условие подходит всегда); если подходят несколько правил, множители перемножаются. ×0 значит «стоят на месте».' }));
    // a sign: an emoji typed in, or a picture from the computer (made small, kept on the server)
    const iconEditor = (mode, change) => {
      const file = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, 'aria-label': 'Картинка значка' });
      file.addEventListener('change', () => {
        const chosen = file.files?.[0];
        file.value = '';
        if (!chosen) return;
        attempt(async () => {
          const path = await invoke('onEncyclopediaModeIcon', { imageDataUrl: await fileToDataUrl(chosen) });
          const old = mode.icon;
          await change(mode.id, () => ({ icon: path }));
          if (isPictureIcon(old) && old !== path) await invoke('onEncyclopediaDropImage', { path: old });
        }, 'Значок загружен');
      });
      const picture = isPictureIcon(mode.icon);
      return element('span', { className: 'ke-iconedit' }, [
        iconNode(mode),
        input(picture ? '' : mode.icon, 'Значок-эмодзи', value => change(mode.id, () => ({ icon: value.trim() || '🧭' })), { maxLength: 12, placeholder: 'эмодзи' }),
        button('Загрузить', 'btn small', () => file.click(), 'Картинка для значка: PNG, JPEG, WebP или GIF; станет маленькой (96 px)'), file,
        ...(picture ? [button('Убрать', 'btn small', () => attempt(async () => { const old = mode.icon; await change(mode.id, () => ({ icon: '🧭' })); await invoke('onEncyclopediaDropImage', { path: old }); }), 'Вернуть значок-эмодзи')] : []),
      ]);
    };
    const fresh = (modeId, build) => attempt(async () => {
      enc().apply(current => {
        const here = current.worlds.find(item => item.id === world.id);
        const mode = modesOf(here).find(item => item.id === modeId);
        if (!mode) throw new Error('Способ движения не найден.');
        return updateMode(current, world.id, modeId, build(mode));
      });
    });
    for (const mode of modes) {
      const card = element('details', { className: 'ke-mode', open: t.openModes.has(mode.id) });
      card.addEventListener('toggle', () => { if (card.open) t.openModes.add(mode.id); else t.openModes.delete(mode.id); });
      card.append(element('summary', {}, [iconNode(mode), ` ${mode.name} — ${factorText(mode.speed)} км/ч · правил: ${mode.rules.length}`]));
      const num = (value, label, build, extra = {}) => { const node = input(value, label, raw => { const n = Number(String(raw).replace(',', '.')); if (Number.isFinite(n)) fresh(mode.id, current => build(n, current)); }, extra); return node; };
      card.append(element('div', { className: 'ke-tform' }, [
        field('Значок: эмодзи или своя картинка', iconEditor(mode, fresh)),
        field('Название', input(mode.name, 'Название', value => fresh(mode.id, () => ({ name: value })), { maxLength: 40 })),
        field('Скорость, км/ч', num(factorText(mode.speed), 'Скорость', n => ({ speed: n }))),
        field('Часов в день (если дорога в днях)', num(factorText(mode.hours), 'Часов', n => ({ hours: n })), 'Нужно, только когда расстояние дороги вы пишете в днях пути: день = скорость × эти часы. Для дорог в километрах не используется.'),
        field('Где может идти', element('span', { className: 'ke-checks' }, ROAD_KINDS.map(kind => {
          const box2 = element('input', { type: 'checkbox', checked: mode.kinds.includes(kind), 'aria-label': ROAD_LABELS[kind] });
          box2.addEventListener('change', () => fresh(mode.id, current => ({ kinds: box2.checked ? [...new Set([...current.kinds, kind])] : current.kinds.filter(item => item !== kind) })));
          return element('label', {}, [box2, ` ${ROAD_LABELS[kind]}`]);
        }))),
      ]));
      // the rules
      card.append(element('h4', { text: 'Правила скорости' }));
      mode.rules.forEach(rule => {
        const row = element('div', { className: 'ke-rule' });
        const patch = changes => fresh(mode.id, current => ({ rules: current.rules.map(item => (item.id === rule.id ? { ...item, ...changes(item) } : item)) }));
        const chips = (label, all, labels, key) => element('span', { className: 'ke-rchips', role: 'group', 'aria-label': label }, [
          element('span', { className: 'muted ku-small', text: `${label}: ` }),
          ...all.map(item => button(labels[item] ?? item, `ke-chip small${rule.when[key]?.includes(item) ? ' on' : ''}`, () => patch(current => {
            const have = current.when[key] ?? [];
            return { when: { ...current.when, [key]: have.includes(item) ? have.filter(x => x !== item) : [...have, item] } };
          }), `${label}: ${labels[item] ?? item}`)),
        ]);
        row.append(
          element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
            input(rule.note, 'Название правила', value => patch(() => ({ note: value })), { placeholder: 'Как зовётся правило', maxLength: 80 }),
            element('label', { className: 'ke-tfield-in' }, [element('span', { className: 'muted ku-small', text: 'Скорость ×' }), num(factorText(rule.factor), 'Множитель', (n, current) => ({ rules: current.rules.map(item => (item.id === rule.id ? { ...item, factor: n } : item)) }), { size: 5 })]),
            button('✕', 'btn small danger', () => fresh(mode.id, current => ({ rules: current.rules.filter(item => item.id !== rule.id) })), 'Убрать правило'),
          ]),
          chips('Время суток', TRAVEL_PARTS, PART_LABELS, 'parts'),
          chips('Погода', Object.keys(WEATHER_KINDS), Object.fromEntries(Object.entries(WEATHER_KINDS).map(([id, kind]) => [id, `${kind.icon} ${kind.label}`])), 'weather'),
          chips('Вид дороги', ROAD_KINDS, ROAD_LABELS, 'kinds'),
          element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
            field('Сезоны (через запятую, как в календаре)', input((rule.when.seasons ?? []).join(', '), 'Сезоны', value => patch(current => ({ when: { ...current.when, seasons: split(value) } })), { placeholder: 'Зима, Оттепель' })),
            field('Свои условия (все сразу)', input((rule.when.tags ?? []).join(', '), 'Свои условия', value => patch(current => ({ when: { ...current.when, tags: split(value) } })), { placeholder: 'в обозе, ночной марш' })),
          ]),
          element('p', { className: 'muted ku-small', text: `Выходит: ${describeRule(rule)}` }),
        );
        card.append(row);
      });
      card.append(element('div', { className: 'ku-row', style: { gap: '8px' } }, [
        button('＋ Правило', 'btn small', () => fresh(mode.id, current => ({ rules: [...current.rules, { note: 'Новое правило', when: {}, factor: 0.8 }] }))),
        button(t.armed === `mode-${mode.id}` ? 'Точно удалить способ?' : 'Удалить способ', 'btn small danger', () => {
          if (t.armed !== `mode-${mode.id}`) { t.armed = `mode-${mode.id}`; ctx.render(); return; }
          t.armed = '';
          attempt(async () => { enc().apply(current => removeMode(current, world.id, mode.id)); });
        }),
      ]));
      box.append(card);
    }
    box.append(element('div', { className: 'ku-row', style: { gap: '8px' } }, [
      button('＋ Свой способ движения', 'btn small primary', () => attempt(async () => {
        const made = enc().apply(current => addMode(current, world.id, { name: 'Новый способ', icon: '🧭', speed: 5, hours: 8 }));
        t.openModes.add(made.mode.id);
        ctx.render();
      }, 'Способ добавлен: настройте его ниже')),
      button(t.armed === 'reset' ? `Точно вернуть стандартные (${DEFAULT_MODES.map(mode => mode.name).join(', ')})?` : 'Вернуть стандартные', 'btn small', () => {
        if (t.armed !== 'reset') { t.armed = 'reset'; ctx.render(); return; }
        t.armed = '';
        attempt(async () => { enc().apply(current => resetModes(current, world.id)); }, 'Стандартные способы вернулись');
      }, 'Свои способы и правила этого мира пропадут'),
    ]));
    return box;
  }

  return { roadFields, renderRoads, renderModes };
}
