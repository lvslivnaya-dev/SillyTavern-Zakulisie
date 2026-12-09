import { button, element } from '../helpers.js';
import { addLink, linksOf, removeLink } from '../../core/worlds.js';
import { DEFAULT_KINDS, EDGE_KIND_LABELS, REL_SUGGESTIONS, graphOf, layoutGraph } from '../../core/worlds-graph.js';
import { setBigView, watchBigViewExit } from './big-view.js';
import { fitView, panView, unitPerScreenPx, zoomView } from './map-view-math.js';

/**
 * «Связи» of the encyclopedia: the graph of ties between cards, and the editor of the ties of one card.
 * The graph is drawn around a chosen card (so many steps away) or, with none chosen, for the best connected cards of the world.
 * What ties: «входит в» (the parent), links (by hand or from the notes), roads with a distance, and mentions of a name in a text (only around a chosen card).
 *
 * deps: { ctx, enc(), attempt(run, doneText), openEntry(entry), typeLabel(type), groupLabels }
 */
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, children = []) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, String(value));
  for (const child of children) if (child != null) node.append(child);
  return node;
};
const GLYPHS = Object.freeze({ place: '📍', living: '🌿', kin: '👪', people: '👥', society: '🏛', things: '🎒', system: '✨', history: '📜' });
const MARGIN = 40;
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function createGraphView({ ctx, enc, attempt, openEntry, typeLabel = type => type, groupLabels = {} }) {
  const g = { filter: '', full: false, all: false, centerId: '', depth: 1, kinds: { ...DEFAULT_KINDS }, group: '', selected: '', view: null, viewKey: '', armed: '', linksOpen: false };

  // the browser left the full screen by itself (Esc): the graph is the usual size again
  watchBigViewExit(() => { if (g.full) { g.full = false; g.view = null; setBigView(g.anchor, false); ctx.render(); } });
  /** The page was left (another tool, another group): the full screen goes. */
  const exitFull = () => { if (g.full) { g.full = false; g.view = null; setBigView(g.anchor, false); } };

  const field = (label, control) => element('label', { className: 'ke-tfield' }, [element('span', { className: 'muted ku-small', text: label }), control]);
  const nameList = (id, entries) => element('datalist', { id }, entries.slice(0, 1500).map(entry => element('option', { value: entry.name })));
  const byName = (entries, name) => entries.find(entry => norm(entry.name) === norm(name)) ?? null;

  // ---- the graph --------------------------------------------------------------------------------------------------------------------
  function renderGraph(data, worldId) {
    const view = element('div', { className: `ke-graph${g.full ? ' ke-full' : ''}` });
    g.anchor = view;
    const pool = data.entries.filter(entry => entry.worldId === worldId);
    if (!pool.length) { view.append(element('p', { className: 'muted', text: 'В этом мире пока нет записей.' })); return view; }
    if (g.centerId && !pool.some(entry => entry.id === g.centerId)) g.centerId = '';
    if (g.selected && !pool.some(entry => entry.id === g.selected)) g.selected = '';
    const entryOf = id => pool.find(entry => entry.id === id);
    const chosen = Boolean(g.centerId);
    const result = chosen || g.all ? graphOf(data, worldId, { centerId: g.centerId, depth: g.depth, kinds: g.kinds, group: g.group, limit: chosen ? 40 : 30 }) : null;

    // controls
    const pickCenter = name => {
      const found = byName(pool, name);
      g.centerId = found?.id ?? '';
      g.selected = g.centerId;
      g.all = false;
      g.view = null;
      ctx.render();
    };
    const centerInput = element('input', { type: 'text', value: entryOf(g.centerId)?.name ?? '', placeholder: 'Начните вводить название и выберите из списка', 'aria-label': 'Запись, вокруг которой рисовать', maxLength: 120 });
    centerInput.setAttribute('list', 'ke-graph-names');
    centerInput.addEventListener('change', () => pickCenter(centerInput.value));
    const depth = element('select', { 'aria-label': 'Сколько шагов от записи' }, [1, 2, 3].map(n => element('option', { value: String(n), text: n === 1 ? '1 шаг: только соседи' : `${n} ${n < 5 ? 'шага' : 'шагов'}: соседи соседей`, selected: n === g.depth })));
    depth.value = String(g.depth);
    depth.addEventListener('change', () => { g.depth = Number(depth.value); g.view = null; ctx.render(); });
    const KIND_HINTS = { parent: 'Что внутри чего: город в стране, комната в квартире', link: 'Связи, которые вы записали сами или принесли из Obsidian', road: 'Дороги с расстоянием (из «Пути» или с карты)', kin: 'Разновидности одного вида: зайцы разных мест', mention: 'Название одной записи встречается в тексте другой (считается только вокруг выбранной записи)' };
    const kinds = element('span', { className: 'ke-checks' }, Object.entries(EDGE_KIND_LABELS).map(([kind, label]) => {
      const box = element('input', { type: 'checkbox', checked: Boolean(g.kinds[kind]), 'aria-label': label });
      box.addEventListener('change', () => { g.kinds = { ...g.kinds, [kind]: box.checked }; g.view = null; ctx.render(); });
      return element('label', { title: KIND_HINTS[kind] ?? label }, [box, ` ${label}`]);
    }));
    const steps = element('ol', { className: 'ke-gsteps' }, [
      element('li', { text: 'Выберите запись в списке ниже или найдите по названию: схема покажет только то, что связано с ней.' }),
      element('li', { text: 'Нажмите на прямоугольник на схеме: здесь появится, чем он связан. Отсюда можно открыть карточку или сделать эту запись центром схемы.' }),
      element('li', { text: 'Новую связь добавляют на карточке записи, в блоке «Связи» (внизу карточки), а не здесь.' }),
    ]);

    // the column on the left: what to show, the list of records; the picture takes the rest of the window
    const controls = element('div', { className: 'card ke-gcontrols' }, [
      element('h3', { text: '🕸 Связи' }),
      element('p', { className: 'muted ku-small ke-gintro', text: 'Схема того, как записи связаны друг с другом: что внутри чего, кто с кем, какие дороги. Только для просмотра.' }),
      element('details', { className: 'ke-ghow' }, [element('summary', { text: 'Как пользоваться' }), steps]),
      element('div', { className: 'ke-tform' }, [
        field('Вокруг какой записи', centerInput),
        ...(chosen ? [field('Как далеко', depth)] : []),
        field('Что показывать', kinds),
      ]),
      element('div', { className: 'ku-row' }, [
        ...(chosen || g.all ? [button('← К выбору', 'btn small', () => { g.centerId = ''; g.all = false; g.selected = ''; g.view = null; ctx.render(); })] : []),
        ...(chosen || g.all ? [button(g.full ? '✕ Свернуть' : '⛶ На весь экран', `btn small${g.full ? ' primary' : ''}`, event => { g.full = !g.full; g.view = null; setBigView(event.currentTarget, g.full); ctx.render(); }, 'Схема на весь экран')] : []),
      ]),
    ]);
    // every record of the world, the best connected first (the number is how many ties it has here); a field narrows the list
    const degrees = new Map(graphOf(data, worldId, { kinds: g.kinds, limit: 60 }).nodes.map(node => [node.id, node.degree]));
    const listBody = element('div', { className: 'ke-glist' });
    const paintList = query => {
      const words = norm(query).split(/\s+/).filter(Boolean);
      const rows = pool.filter(entry => words.every(word => norm(entry.name).includes(word)))
        .sort((a, b) => (degrees.get(b.id) ?? 0) - (degrees.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'ru')).slice(0, 300);
      listBody.replaceChildren(...(rows.length ? rows.map(entry => {
        const row = element('button', { type: 'button', className: `ke-glistrow${entry.id === g.centerId ? ' on' : ''}`, title: `${typeLabel(entry.type)}${degrees.get(entry.id) ? `: связей ${degrees.get(entry.id)}` : ''}` }, [
          element('span', { className: 'ke-glistname', text: entry.name }),
          ...(degrees.get(entry.id) ? [element('span', { className: 'ke-navn', text: String(degrees.get(entry.id)) })] : []),
        ]);
        row.addEventListener('click', () => pickCenter(entry.name));
        return row;
      }) : [element('p', { className: 'muted ku-small', text: 'Такой записи нет.' })]));
    };
    const listFilter = element('input', { type: 'search', placeholder: 'Найти в списке', 'aria-label': 'Найти запись в списке', value: g.filter });
    listFilter.addEventListener('input', () => { g.filter = listFilter.value; paintList(g.filter); });
    paintList(g.filter);
    const listCard = element('div', { className: 'card ke-glistcard' }, [element('h4', { text: `Записи мира: ${pool.length}` }), listFilter, listBody]);

    const sidebar = element('div', { className: 'ke-graphsidebar' }, [controls]);
    const layout = element('div', { className: 'ke-graphlayout' }, [sidebar]);
    view.append(nameList('ke-graph-names', pool), layout);

    // nothing chosen yet: not a heap of rectangles, but the list to start from
    if (!result) {
      sidebar.append(listCard);
      layout.append(element('div', { className: 'card ke-gempty' }, [
        element('h3', { text: 'Выберите запись' }),
        element('p', { className: 'muted', text: degrees.size ? 'Нажмите на запись в списке слева (число рядом — сколько у неё связей): схема нарисуется вокруг неё.' : 'Связей пока нет. Добавьте их на карточке записи (блок «Связи»), запишите дороги с карты или принесите из Obsidian (импорт берёт поля со ссылками [[…]]).' }),
        ...(degrees.size ? [element('div', { className: 'ku-row' }, [button('Показать связи всего мира', 'btn small', () => { g.all = true; g.view = null; ctx.render(); }, 'Рисуется до 30 самых связанных записей')])] : []),
      ]));
      return view;
    }
    if (!result.nodes.length) {
      sidebar.append(listCard);
      layout.append(element('div', { className: 'card ke-gempty' }, [element('p', { className: 'muted', text: g.centerId ? 'У этой записи нет связей с включёнными видами. Добавьте связь на её карточке (блок «Связи») или включите «входит в», дороги, упоминания.' : 'Связей пока нет. Их можно добавить на карточке записи (блок «Связи»), записать дорогами с карты или перенести из заметок Obsidian.' })]));
      return view;
    }

    // the picture
    // every card is a rectangle with its name inside; the layout leaves room for the rectangles, so names never run into each other
    const sizes = new Map(result.nodes.map(node => {
      const center = node.id === result.center;
      return [node.id, { w: Math.round(clip(node.name, 26).length * (center ? 9.2 : 8.2) + 46), h: center ? 46 : 38 }];
    }));
    const totalArea = [...sizes.values()].reduce((sum, size) => sum + (size.w + 30) * (size.h + 30), 0);
    const WIDTH = Math.max(1000, Math.round(Math.sqrt(totalArea * 3.2 * 1.45)));
    const HEIGHT = Math.round(WIDTH / 1.45);
    const place = layoutGraph(result.nodes, result.edges, { width: WIDTH, height: HEIGHT, sizes });
    // the picture is as big as what is drawn (the layout may have spread a little beyond its frame)
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const node of result.nodes) {
      const p = place.get(node.id); const size = sizes.get(node.id);
      minX = Math.min(minX, p.x - size.w / 2); maxX = Math.max(maxX, p.x + size.w / 2);
      minY = Math.min(minY, p.y - size.h / 2); maxY = Math.max(maxY, p.y + size.h / 2);
    }
    for (const p of place.values()) { p.x += MARGIN - minX; p.y += MARGIN - minY; }
    const pictureW = Math.round(maxX - minX + MARGIN * 2);
    const pictureH = Math.round(maxY - minY + MARGIN * 2);
    const key = JSON.stringify([result.nodes.map(node => node.id), result.edges.map(edge => edge.id)]);
    if (!g.view || g.viewKey !== key) { g.view = fitView(pictureW, pictureH); g.viewKey = key; }
    const picture = { width: pictureW, height: pictureH };
    const canvas = svg('svg', { class: 'ke-graphsvg', role: 'img', 'aria-label': 'Граф связей', preserveAspectRatio: 'xMidYMid meet' });
    const layer = svg('g');
    canvas.append(layer);
    const rectOf = () => { const r = canvas.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width || 800, height: r.height || 500 }; };
    // where the line from one card to another leaves the rectangle (so a line stops at the border and never runs under the name)
    const edgeAt = (from, to, size) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (!dx && !dy) return from;
      const t = Math.min(dx ? size.w / 2 / Math.abs(dx) : Infinity, dy ? size.h / 2 / Math.abs(dy) : Infinity);
      return { x: from.x + dx * t, y: from.y + dy * t };
    };
    function draw() {
      canvas.setAttribute('viewBox', `${g.view.x} ${g.view.y} ${g.view.w} ${g.view.h}`);
      const u = unitPerScreenPx(rectOf(), g.view);
      layer.replaceChildren();
      for (const edge of result.edges) {
        const a = place.get(edge.from);
        const b = place.get(edge.to);
        if (!a || !b) continue;
        const start = edgeAt(a, b, sizes.get(edge.from));
        const end = edgeAt(b, a, sizes.get(edge.to));
        const lit = g.selected && (edge.from === g.selected || edge.to === g.selected);
        layer.append(svg('line', { x1: start.x, y1: start.y, x2: end.x, y2: end.y, class: `ke-gedge ${edge.kind}${lit ? ' lit' : ''}`, 'stroke-width': (edge.kind === 'road' ? 3 : 1.6) * u * 1.2 }));
        if (edge.label && (edge.kind === 'link' || edge.kind === 'road')) {
          const text = svg('text', { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - 4 * u, 'font-size': 11 * u, class: 'ke-glabel', 'text-anchor': 'middle' });
          text.textContent = clip(edge.label, 22);
          layer.append(text);
        }
      }
      for (const node of result.nodes) {
        const p = place.get(node.id);
        const size = sizes.get(node.id);
        const center = node.id === result.center;
        const group = svg('g', { class: `ke-gnode${node.id === g.selected ? ' on' : ''}${center ? ' center' : ''}`, 'data-id': node.id, tabindex: 0, role: 'button', 'aria-label': `${node.name}: ${typeLabel(node.type)}` });
        group.append(svg('rect', { x: p.x - size.w / 2, y: p.y - size.h / 2, width: size.w, height: size.h, rx: 9, class: 'ke-gdot' }));
        const glyph = svg('text', { x: p.x - size.w / 2 + 16, y: p.y + 5, 'font-size': 15, 'text-anchor': 'middle', class: 'ke-gglyph' });
        glyph.textContent = GLYPHS[node.group] ?? '•';
        const label = svg('text', { x: p.x - size.w / 2 + 32, y: p.y + 5, 'font-size': center ? 15 : 14, class: 'ke-gtext' });
        label.textContent = clip(node.name, 26);
        group.append(glyph, label);
        layer.append(group);
      }
    }

    let drag = null;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, moved: false, node: event.target.closest?.('.ke-gnode')?.dataset.id ?? '' };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      g.view = panView(g.view, rectOf(), dx, dy, picture);
      drag.x = event.clientX; drag.y = event.clientY;
      draw();
    });
    canvas.addEventListener('pointerup', event => {
      const was = drag;
      drag = null;
      canvas.releasePointerCapture?.(event.pointerId);
      if (!was || was.moved) return;
      g.selected = was.node;
      ctx.render();
    });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      g.view = zoomView(g.view, rectOf(), event.clientX, event.clientY, event.deltaY < 0 ? 1.2 : 1 / 1.2, picture);
      draw();
    }, { passive: false });

    const box = element('div', { className: 'ke-graphbox' }, [canvas]);
    const legend = element('p', { className: 'muted ku-small', text: `Записей на схеме: ${result.nodes.length}${result.hidden ? ` (ещё ${result.hidden} не поместились)` : ''}. Колесо мыши приближает, тяните схему, нажмите на кружок. Линии: тонкая — «входит в», с подписью — связь, жирная — дорога, точками — родственные виды, пунктир — упоминание.` });
    sidebar.append(renderSide(data, result, pool), listCard);
    layout.append(element('div', { className: 'ke-graphmain' }, [box, legend]));
    draw();
    return view;
  }

  function renderSide(data, result, pool) {
    const side = element('div', { className: 'card ke-graphside' });
    const entry = pool.find(item => item.id === g.selected);
    if (!entry) { side.append(element('h4', { text: 'Запись не выбрана' }), element('p', { className: 'muted ku-small', text: 'Нажмите на запись на рисунке: здесь появятся её связи.' })); return side; }
    side.append(element('h4', { text: entry.name }), element('p', { className: 'muted ku-small', text: typeLabel(entry.type) }));
    const rows = result.edges.filter(edge => edge.from === entry.id || edge.to === entry.id).map(edge => {
      const otherId = edge.from === entry.id ? edge.to : edge.from;
      const other = pool.find(item => item.id === otherId);
      const how = edge.kind === 'parent' ? (edge.from === entry.id ? 'входит в' : 'внутри') : edge.kind === 'kin' ? (edge.from === entry.id ? 'разновидность вида' : 'его разновидность') : edge.kind === 'mention' ? (edge.from === entry.id ? 'упоминает' : 'упоминается в') : (edge.label || EDGE_KIND_LABELS[edge.kind]);
      const row = element('div', { className: 'ke-grow' }, [element('span', { className: 'muted ku-small', text: how }), button(other?.name ?? '?', 'ke-link', () => { g.selected = otherId; ctx.render(); })]);
      return row;
    });
    side.append(...(rows.length ? rows : [element('p', { className: 'muted ku-small', text: 'Связей с показанными записями нет.' })]));
    side.append(element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [
      button('Открыть карточку', 'btn small primary', () => openEntry(entry)),
      ...(entry.id === g.centerId ? [] : [button('Показать вокруг неё', 'btn small', () => { g.centerId = entry.id; g.view = null; ctx.render(); })]),
    ]));
    return side;
  }

  // ---- the ties of one card -----------------------------------------------------------------------------------------------------------
  /** The block «Связи» of a card: the ties it has, and a form to tie it to another card with a word («правит», «враг», «живёт в»…). */
  function renderLinksEditor(data, entry) {
    const mine = linksOf(data, entry.id);
    const others = data.entries.filter(item => item.worldId === entry.worldId && item.id !== entry.id).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const nameOf = id => data.entries.find(item => item.id === id)?.name ?? '?';
    const box = element('details', { className: 'ke-links card', open: g.linksOpen });
    box.addEventListener('toggle', () => { g.linksOpen = box.open; });
    box.append(element('summary', { text: `Связи${mine.length ? ` · ${mine.length}` : ''}` }));
    box.append(element('p', { className: 'muted ku-small', text: 'С чем эта запись связана, и каким словом: «правит», «союзник», «живёт в»… Связанные записи уходят модели по правилу «рядом связанное». Все связи видно на вкладке «🕸 Связи».' }));
    for (const link of mine) {
      const arrow = link.direction === 'out' ? '→' : '←';
      const id = `${entry.id}|${link.entryId}|${link.rel}|${link.direction}`;
      box.append(element('div', { className: 'ke-grow' }, [
        element('span', { text: `${arrow} ` }),
        button(nameOf(link.entryId), 'ke-link', () => openEntry(data.entries.find(item => item.id === link.entryId))),
        element('span', { className: 'muted ku-small', text: link.rel ? `· ${link.rel}` : '· без слова' }),
        button(g.armed === id ? 'Точно?' : '✕', 'btn small danger', () => {
          if (g.armed !== id) { g.armed = id; ctx.render(); return; }
          g.armed = '';
          attempt(async () => { enc().apply(current => (link.direction === 'out' ? removeLink(current, entry.id, link.entryId, link.rel) : removeLink(current, link.entryId, entry.id, link.rel))); }, 'Связь убрана');
        }, 'Убрать связь'),
      ]));
    }
    const target = element('input', { type: 'text', placeholder: 'С какой записью', 'aria-label': 'Связать с записью', maxLength: 120 });
    target.setAttribute('list', 'ke-link-names');
    const rel = element('input', { type: 'text', placeholder: 'каким словом (можно пусто)', 'aria-label': 'Слово связи', maxLength: 60 });
    rel.setAttribute('list', 'ke-link-rels');
    box.append(
      nameList('ke-link-names', others),
      element('datalist', { id: 'ke-link-rels' }, REL_SUGGESTIONS.map(word => element('option', { value: word }))),
      element('div', { className: 'ke-tform' }, [
        field('Связать с', target), field('Слово связи', rel),
        element('span', {}, [button('＋ Связать', 'btn small', () => attempt(async () => {
          const found = byName(others, target.value);
          if (!found) throw new Error('Такой записи в этом мире нет: выберите название из списка.');
          enc().apply(current => addLink(current, entry.id, found.id, rel.value));
        }, 'Связано'))]),
      ]),
    );
    return box;
  }

  return { renderGraph, renderLinksEditor, exitFull };
}
