import { button, element } from '../helpers.js';
import { icon } from '../icons.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import {
  addWorld, addWorldFolder, bindNarrator, entriesOfWorld, moveToWorldFolder, removeWorldFolder, removeWorlds, renameWorldFolder, updateWorld,
} from '../../core/worlds.js';
import { worldNarrator } from '../../core/worlds-chat.js';
import { liveData, picturesOf } from '../../core/worlds.js';
import { archivedCards } from '../../core/world-cards.js';

/**
 * The first thing the encyclopedia shows: a clean gallery of the worlds (no side menu until a world is opened). A world is a tile (or a row of the
 * list) with a big picture, a name, its kind, a description and the name of its narrator under it, a pencil for its settings (name, kind, description,
 * folder, picture, the one narrator it belongs to), and the worlds lie in folders (and folders in folders). Several worlds can be ticked and carried to a folder or removed.
 *
 * deps: { ctx, enc(), attempt, setStatus, openWorld(id), invoke(name, payload) }
 */
export function createWorldsGallery({ ctx, enc, attempt, setStatus, openWorld, openArchive, invoke }) {
  const g = { folderId: '', mode: 'gallery', picking: false, picked: new Set(), pickedFolders: new Set(), editing: '', newWorld: false, newFolder: false, renamingFolder: '', query: '', armed: '' };
  const redraw = () => ctx.render();

  /** The path of a folder from the top: [folder, …, folder]. */
  function folderPath(data, folderId) {
    const out = [];
    const seen = new Set();
    let id = folderId;
    while (id && !seen.has(id)) {
      seen.add(id);
      const folder = (data.worldFolders ?? []).find(item => item.id === id);
      if (!folder) break;
      out.unshift(folder);
      id = folder.parentId;
    }
    return out;
  }

  /** Every world of a folder and of the folders inside it. */
  function worldsInside(data, folderId) {
    const ids = new Set([folderId]);
    const stack = [folderId];
    while (stack.length) {
      const current = stack.pop();
      for (const folder of data.worldFolders ?? []) if (folder.parentId === current && !ids.has(folder.id)) { ids.add(folder.id); stack.push(folder.id); }
    }
    return data.worlds.filter(world => ids.has(world.folderId));
  }

  const entryCount = (data, world) => entriesOfWorld(data, world.id).length;

  function pickWorldPicture(world) {
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': `Картинка мира: ${world.name}` });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      attempt(async () => { await invoke('onEncyclopediaSetWorldImage', { worldId: world.id, imageDataUrl: await fileToDataUrl(file) }); redraw(); }, 'Картинка мира сохранена');
    });
    return { input, open: () => input.click() };
  }

  const narratorName = id => enc().narrators().find(item => item.id === id)?.name ?? id;
  /** Whose the world is, in words. */
  function narratorLine(world) {
    const own = worldNarrator(world);
    if (own) return `Нарратор: ${narratorName(own)}`;
    if (!Array.isArray(world.narrators)) return 'Нарратор не выбран';
    return world.narrators.length ? `Нарраторов несколько (${world.narrators.length}): выберите одного` : 'Без нарратора: модели не уходит';
  }

  /** The choice of the one narrator of a world. Returns the select; its value is what bindNarrator takes ('keep': leave as it is). */
  function narratorSelect(data, world) {
    const choices = enc().narrators();
    const own = worldNarrator(world);
    const many = Array.isArray(world.narrators) && world.narrators.length > 1;
    const current = own || (!Array.isArray(world.narrators) ? 'all' : many ? 'keep' : 'none');
    const known = own && !choices.some(item => item.id === own) ? [...choices, { id: own, name: own }] : choices;
    const taken = id => data.worlds.find(other => other.id !== world.id && Array.isArray(other.narrators) && other.narrators.includes(id));
    const options = [
      ...(many ? [element('option', { value: 'keep', text: `— несколько (${world.narrators.map(narratorName).join(', ')}): оставить как есть` })] : []),
      element('option', { value: 'all', text: '— не выбран: включаю мир в чате сама' }),
      element('option', { value: 'none', text: '— никому: мир не уходит модели' }),
      ...known.map(item => element('option', { value: item.id, text: taken(item.id) ? `${item.name} (сейчас у мира «${taken(item.id).name}»)` : item.name })),
    ];
    const select = element('select', { 'aria-label': 'Нарраторы мира' }, options);
    select.value = current;
    select.dataset.was = current;
    return select;
  }

  // ---- forms ----------------------------------------------------------------------------------

  function createWorldForm(first, data) {
    const name = element('input', { type: 'text', placeholder: 'Название мира: Тарантрис, Токийские мстители…', 'aria-label': 'Название мира', maxLength: 120 });
    const kind = element('select', { 'aria-label': 'Вид мира' }, [element('option', { value: 'original', text: 'Оригинальный мир' }), element('option', { value: 'fandom', text: 'Фандом' })]);
    const make = () => attempt(async () => {
      const result = enc().apply(current => addWorld(current, { name: name.value, kind: kind.value, folderId: g.folderId }));
      g.newWorld = false;
      openWorld(result.world.id);
    }, 'Мир создан');
    name.addEventListener('keydown', event => { if (event.key === 'Enter') make(); });
    return element('div', { className: 'card ke-newworld' }, [
      element('h3', { text: first ? 'Создайте первый мир' : 'Новый мир' }),
      element('p', { className: 'muted ku-small', text: 'Мир — верхний уровень энциклопедии: свой или фандом. Записи (места, существа, народы, правила) лежат внутри него. В каждом чате вы включаете те миры, которые нужны.' }),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [name, kind, button('Создать', 'btn primary', make), ...(first ? [] : [button('Отмена', 'btn', () => { g.newWorld = false; redraw(); })])]),
    ]);
  }

  function newFolderForm() {
    const name = element('input', { type: 'text', placeholder: 'Название папки', 'aria-label': 'Название папки', maxLength: 120 });
    const make = () => attempt(async () => { enc().apply(current => addWorldFolder(current, { name: name.value, parentId: g.folderId })); g.newFolder = false; redraw(); }, 'Папка создана');
    name.addEventListener('keydown', event => { if (event.key === 'Enter') make(); else if (event.key === 'Escape') { g.newFolder = false; redraw(); } });
    return element('div', { className: 'ku-row ke-newfolder', style: { gap: '8px', flexWrap: 'wrap' } }, [name, button('Создать папку', 'btn small primary', make), button('Отмена', 'btn small', () => { g.newFolder = false; redraw(); })]);
  }

  /** The settings of a world: all of it in one place (the same fields as on the tile, and what only a pencil opens). */
  function renderWorldEditor(data, world) {
    const picture = pickWorldPicture(world);
    const name = element('input', { type: 'text', value: world.name, maxLength: 120, 'aria-label': 'Название мира' });
    const kind = element('select', { 'aria-label': 'Вид мира' }, [element('option', { value: 'original', text: 'Оригинальный мир', selected: world.kind === 'original' }), element('option', { value: 'fandom', text: 'Фандом', selected: world.kind === 'fandom' })]);
    const description = element('textarea', { rows: 3, maxLength: 600, placeholder: 'Пара строк о мире: они видны под ним в галерее', 'aria-label': 'Описание мира' });
    description.value = world.description ?? '';
    const options = [element('option', { value: '', text: '— без папки (верхний уровень)', selected: !world.folderId })];
    for (const folder of data.worldFolders ?? []) options.push(element('option', { value: folder.id, text: folderPath(data, folder.id).map(item => item.name).join(' › '), selected: world.folderId === folder.id }));
    const folder = element('select', { 'aria-label': 'Папка мира' }, options);
    const narrator = narratorSelect(data, world);
    const save = () => attempt(async () => {
      enc().apply(current => {
        const next = updateWorld(current, world.id, { name: name.value, kind: kind.value, description: description.value, folderId: folder.value }).data;
        return narrator.value === narrator.dataset.was ? next : bindNarrator(next, world.id, narrator.value).data;
      });
      g.editing = '';
      redraw();
    }, 'Мир сохранён');
    const field = (label, control) => element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), control]);
    const entries = entryCount(enc().data, world); // the ones in the Archive go too
    const remove = button(g.armed === world.id ? `Точно удалить мир и ${entries} записей?` : 'Удалить мир', 'btn small danger', () => {
      if (g.armed !== world.id) { g.armed = world.id; redraw(); return; }
      g.armed = ''; g.editing = '';
      attempt(async () => { await releaseCards([world.id]); await removeForGood(current => removeWorlds(current, [world.id])); redraw(); }, 'Мир удалён; его персонажи и персоны в Архиве');
    }, 'Мир уйдёт вместе со всеми записями, картами и дорогами. Персонажи и персоны останутся в Архиве');
    const away = button('В Архив', 'btn small', () => { g.editing = ''; g.armed = ''; attempt(async () => { enc().apply(current => updateWorld(current, world.id, { archived: true }).data); redraw(); }, `Мир «${world.name}» убран в Архив: модели он не уходит`); }, 'Спрятать мир, ничего не удаляя');
    const card = element('div', { className: 'card ke-worldedit' }, [
      element('h3', { text: `Мир «${world.name}»` }),
      element('div', { className: 'ke-wegrid' }, [
        element('div', { className: 'ke-weimg' }, [
          element('button', { type: 'button', className: 'ke-portrait', title: 'Поставить или заменить картинку мира' }, world.image ? [element('img', { src: imageUrl(world.image), alt: world.name })] : [icon('image'), element('span', { text: 'Картинка мира' })]),
          picture.input,
          ...(world.image ? [button('Убрать картинку', 'btn small', () => attempt(async () => { await invoke('onEncyclopediaSetWorldImage', { worldId: world.id, imageDataUrl: '' }); redraw(); }))] : []),
        ]),
        element('div', { className: 'ke-wefields' }, [
          element('div', { className: 'ke-wetwo' }, [field('Название', name), field('Вид', kind)]),
          field('Описание (видно под миром)', description),
          field('Папка', folder),
          field('Нарратор мира', narrator),
          element('span', { className: 'muted ku-small', text: 'Один нарратор — один мир. В чате со своим нарратором мир включается сам, в других чатах его нет. Нарратор, взятый у другого мира, переходит сюда.' }),
        ]),
      ]),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [button('Сохранить', 'btn primary', save), button('Закрыть', 'btn', () => { g.editing = ''; g.armed = ''; redraw(); }), away, remove]),
    ]);
    card.querySelector('.ke-portrait')?.addEventListener('click', picture.open);
    return card;
  }

  // ---- bulk ----------------------------------------------------------------------------------

  function renderPickBar(data, visibleWorlds, visibleFolders) {
    if (!g.picking) return element('div', { className: 'ke-pickbar' }, [button('Выбрать несколько', 'btn small', () => { g.picking = true; g.picked = new Set(); g.pickedFolders = new Set(); redraw(); }, 'Отметить миры и папки галочками, чтобы убрать их или перенести в папку сразу')]);
    for (const id of [...g.picked]) if (!data.worlds.some(world => world.id === id)) g.picked.delete(id);
    const count = g.picked.size + g.pickedFolders.size;
    const target = element('select', { 'aria-label': 'Куда перенести отмеченное' }, [
      element('option', { value: '__none', text: '— выбрать папку —' }),
      element('option', { value: '', text: 'Наверх (без папки)' }),
      ...(data.worldFolders ?? []).filter(folder => !g.pickedFolders.has(folder.id)).map(folder => element('option', { value: folder.id, text: folderPath(data, folder.id).map(item => item.name).join(' › ') })),
    ]);
    const move = button('Перенести', 'btn small primary', () => attempt(async () => {
      if (!count) throw new TypeError('Сначала отметьте миры или папки галочками');
      if (target.value === '__none') throw new TypeError('Выберите папку, в которую переносить');
      enc().apply(current => moveToWorldFolder(current, { worldIds: [...g.picked], folderIds: [...g.pickedFolders] }, target.value));
      g.picked = new Set(); g.pickedFolders = new Set();
      redraw();
    }, 'Перенесено'));
    const inFolders = [...g.pickedFolders].flatMap(id => worldsInside(data, id)).filter(world => !g.picked.has(world.id));
    const entriesAll = [...g.picked].map(id => data.worlds.find(world => world.id === id)).filter(Boolean).reduce((sum, world) => sum + entryCount(enc().data, world), 0);
    const removeButton = button(g.armed === '__picked' ? `Точно удалить: миров ${g.picked.size}, записей ${entriesAll}?` : 'Удалить отмеченные', 'btn small danger', () => {
      if (!count) { setStatus('Сначала отметьте миры или папки галочками.', true); return; }
      if (g.armed !== '__picked') { g.armed = '__picked'; redraw(); return; }
      g.armed = '';
      attempt(async () => {
        await releaseCards([...g.picked]);
        await removeForGood(current => {
          let next = removeWorlds(current, [...g.picked]);
          for (const id of g.pickedFolders) next = removeWorldFolder(next, id);
          return next;
        });
        g.picked = new Set(); g.pickedFolders = new Set(); redraw();
      }, 'Удалено');
    }, `Удалятся миры вместе со всеми их записями. Папки уйдут, а то, что в них лежало (${inFolders.length} миров), поднимется на уровень выше`);
    return element('div', { className: 'ke-pickbar on' }, [
      element('strong', { text: `Отмечено: ${count}` }),
      button('Все здесь', 'btn small', () => { g.picked = new Set(visibleWorlds.map(world => world.id)); g.pickedFolders = new Set(visibleFolders.map(folder => folder.id)); redraw(); }),
      button('Снять отметки', 'btn small', () => { g.picked = new Set(); g.pickedFolders = new Set(); g.armed = ''; redraw(); }),
      target, move,
      button('В Архив', 'btn small', () => attempt(async () => {
        if (!g.picked.size) throw new TypeError('Сначала отметьте миры галочками');
        enc().apply(current => [...g.picked].reduce((next, id) => updateWorld(next, id, { archived: true }).data, current));
        g.picked = new Set(); redraw();
      }, 'Миры убраны в Архив'), 'Спрятать отмеченные миры, ничего не удаляя'),
      removeButton,
      button('Готово', 'btn small', () => { g.picking = false; g.picked = new Set(); g.pickedFolders = new Set(); g.armed = ''; redraw(); }, 'Выйти из выбора'),
    ]);
  }

  // ---- tiles and rows ---------------------------------------------------------------------------

  const tick = (on, label, run) => {
    const box = element('input', { type: 'checkbox', checked: on, 'aria-label': label, className: 'ke-wtick' });
    box.addEventListener('click', event => event.stopPropagation());
    box.addEventListener('change', run);
    return box;
  };

  function folderTile(data, folder) {
    const inside = worldsInside(data, folder.id).length + (data.worldFolders ?? []).filter(item => item.parentId === folder.id).length;
    const cover = element('div', { className: 'ke-cover ke-foldercover' }, [element('span', { className: 'ke-foldericon', text: '📁', 'aria-hidden': 'true' })]);
    if (g.picking) cover.append(tick(g.pickedFolders.has(folder.id), `Отметить папку ${folder.name}`, event => { if (event.target.checked) g.pickedFolders.add(folder.id); else g.pickedFolders.delete(folder.id); redraw(); }));
    let body;
    if (g.renamingFolder === folder.id) {
      const name = element('input', { type: 'text', value: folder.name, maxLength: 120, 'aria-label': 'Название папки' });
      const save = () => attempt(async () => { enc().apply(current => renameWorldFolder(current, folder.id, name.value)); g.renamingFolder = ''; redraw(); }, 'Папка переименована');
      name.addEventListener('keydown', event => { if (event.key === 'Enter') save(); else if (event.key === 'Escape') { g.renamingFolder = ''; redraw(); } });
      body = element('div', { className: 'ke-tb' }, [name, element('span', { className: 'ke-wbtns' }, [button('Сохранить', 'btn small primary', save), button('Отмена', 'btn small', () => { g.renamingFolder = ''; redraw(); })])]);
    } else {
      body = element('button', { type: 'button', className: 'ke-tb', title: folder.name }, [
        element('span', { className: 'ke-nm', text: folder.name }),
        element('span', { className: 'ke-ft', text: `Внутри: ${inside}` }),
      ]);
      body.addEventListener('click', () => { if (g.picking) { if (g.pickedFolders.has(folder.id)) g.pickedFolders.delete(folder.id); else g.pickedFolders.add(folder.id); redraw(); return; } g.folderId = folder.id; redraw(); });
    }
    const tools = g.picking || g.renamingFolder === folder.id ? [] : [element('span', { className: 'ke-wtools' }, [
      button('✎', 'btn small', () => { g.renamingFolder = folder.id; redraw(); }, 'Переименовать папку'),
      button(g.armed === folder.id ? 'Точно?' : '🗑', 'btn small', () => { if (g.armed !== folder.id) { g.armed = folder.id; redraw(); return; } g.armed = ''; attempt(async () => { enc().apply(current => removeWorldFolder(current, folder.id)); redraw(); }, 'Папка удалена, её содержимое поднялось выше'); }, 'Удалить папку: миры и папки в ней поднимутся на уровень выше'),
    ])];
    return element('div', { className: `ke-tile ke-wtile ke-ftile${g.pickedFolders.has(folder.id) ? ' picked' : ''}` }, [cover, body, ...tools]);
  }

  function worldTile(data, world) {
    const picture = pickWorldPicture(world);
    const cover = element('div', { className: 'ke-cover' }, [
      ...(world.image ? [element('img', { src: imageUrl(world.image), alt: '', loading: 'lazy', draggable: false })] : [icon('book')]),
      element('span', { className: 'ke-pick' }, [button('', 'ke-ib', picture.open, 'Поставить картинку'), picture.input]),
    ]);
    cover.querySelector('.ke-ib')?.append(icon('image'));
    if (g.picking) cover.append(tick(g.picked.has(world.id), `Отметить мир ${world.name}`, event => { if (event.target.checked) g.picked.add(world.id); else g.picked.delete(world.id); redraw(); }));
    const body = element('button', { type: 'button', className: 'ke-tb', title: world.name }, [
      element('span', { className: 'ke-nm', text: world.name }),
      element('span', { className: 'ke-badges' }, [element('span', { className: 'ke-badge', text: world.kind === 'fandom' ? 'фандом' : 'свой мир' })]),
      element('span', { className: `ke-kr${world.description ? '' : ' none'}`, text: world.description || 'Описания нет: оно пишется в настройках мира (✎)' }),
      element('span', { className: 'ke-ft ke-wnarr', text: narratorLine(world) }),
    ]);
    body.addEventListener('click', () => { if (g.picking) { if (g.picked.has(world.id)) g.picked.delete(world.id); else g.picked.add(world.id); redraw(); return; } openWorld(world.id); });
    const tools = g.picking ? [] : [element('span', { className: 'ke-wtools' }, [button('✎', 'btn small', () => { g.editing = g.editing === world.id ? '' : world.id; g.armed = ''; redraw(); }, 'Настройки мира: название, описание, нарратор, картинка')])];
    return element('div', { className: `ke-tile ke-wtile${g.picked.has(world.id) ? ' picked' : ''}` }, [cover, body, ...tools]);
  }

  function listRow(data, world) {
    const folder = world.folderId ? folderPath(data, world.folderId).map(item => item.name).join(' › ') : '';
    const open = element('button', { type: 'button', className: 'ke-link', text: world.name, title: 'Открыть мир' });
    open.addEventListener('click', () => openWorld(world.id));
    return element('div', { className: 'ke-wrow' }, [
      ...(g.picking ? [tick(g.picked.has(world.id), `Отметить мир ${world.name}`, event => { if (event.target.checked) g.picked.add(world.id); else g.picked.delete(world.id); redraw(); })] : [element('span')]),
      element('span', { className: 'ke-wrname' }, [open, element('span', { className: 'muted ku-small', text: world.description ?? '' })]),
      element('span', { className: 'ke-badge', text: world.kind === 'fandom' ? 'фандом' : 'свой мир' }),
      element('span', { className: 'muted ku-small', text: folder || '—' }),
      element('span', { className: 'muted ku-small', text: `записей: ${entryCount(data, world)}` }),
      element('span', { className: 'muted ku-small ke-wnarr', text: narratorLine(world) }),
      button('✎', 'btn small', () => { g.editing = g.editing === world.id ? '' : world.id; g.armed = ''; redraw(); }, 'Настройки мира'),
    ]);
  }

  /** «Архив»: the cards without a world. It is not a world of the encyclopedia, so it cannot be removed, moved or renamed. */
  function archiveTile(data) {
    const known = data.worlds.map(world => world.id);
    const library = ctx.snapshot.locationLibrary ?? { characters: [] };
    const body = element('button', { type: 'button', className: 'ke-tb', title: 'Архив' }, [
      element('span', { className: 'ke-nm', text: 'Архив' }),
      element('span', { className: 'ke-badges' }, [element('span', { className: 'ke-badge', text: 'всё убранное' })]),
      element('span', { className: 'ke-ft', text: `Персонажей: ${archivedCards(library, known).length} · персон: ${archivedCards(library, known, true).length} · записей: ${(enc().data?.entries ?? []).filter(entry => entry.archived).length}` }),
    ]);
    body.addEventListener('click', () => openArchive());
    return element('div', { className: 'ke-tile ke-wtile ke-archtile' }, [element('div', { className: 'ke-cover ke-archcover' }, [element('span', { className: 'ke-foldericon', text: '🗄', 'aria-hidden': 'true' })]), body]);
  }

  const hidden = () => ctx.snapshot.archive?.hidden === true;
  /** Before worlds are removed: their characters and personas go to the Archive. */
  const releaseCards = async worldIds => {
    const cards = (ctx.snapshot.locationLibrary?.characters ?? []).filter(card => worldIds.includes(card.worldId)).map(card => card.id);
    if (cards.length) await invoke('onWorldCardMove', { cardIds: cards, worldId: '' });
  };

  /** Worlds leave for good: the encyclopedia, then the picture files nothing else uses. */
  async function removeForGood(change) {
    const before = picturesOf(enc().data);
    enc().apply(change);
    const used = new Set(picturesOf(enc().data));
    const paths = before.filter(path => !used.has(path));
    if (paths.length) await invoke('onEncyclopediaForgetImages', { paths });
  }

  // ---- the page ---------------------------------------------------------------------------------

  function render() {
    const api = enc();
    const data = liveData(api.data);
    if (g.folderId && !(data.worldFolders ?? []).some(folder => folder.id === g.folderId)) g.folderId = '';
    if (g.editing && !data.worlds.some(world => world.id === g.editing)) g.editing = '';
    const view = element('div', { className: 'ke-worlds' });
    if (!data.worlds.length && !(data.worldFolders ?? []).length) { view.append(createWorldForm(true, data), element('div', { className: 'ke-grid ke-wgrid' }, [archiveTile(data)])); return view; }

    const search = element('input', { type: 'search', className: 'ke-search', placeholder: 'Поиск мира по названию и описанию', 'aria-label': 'Поиск мира', value: g.query });
    search.addEventListener('input', () => { g.query = search.value; paintItems(); });
    const searching = () => g.query.trim().length > 0;
    const inCurrent = world => (world.folderId ?? '') === g.folderId;
    const words = () => g.query.trim().toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
    const matches = world => { const hay = `${world.name} ${world.description ?? ''}`.toLocaleLowerCase('ru'); return words().every(word => hay.includes(word)); };

    const path = folderPath(data, g.folderId);
    const crumbs = element('div', { className: 'ke-crumbs' }, [
      button('Все миры', `ke-crumb${g.folderId ? '' : ' on'}`, () => { g.folderId = ''; redraw(); }),
      ...path.flatMap(folder => [element('span', { className: 'muted', text: '›' }), button(folder.name, `ke-crumb${folder.id === g.folderId ? ' on' : ''}`, () => { g.folderId = folder.id; redraw(); })]),
    ]);
    const modeButton = element('span', { className: 'ke-modes' }, [
      button('Галерея', `btn small${g.mode === 'gallery' ? ' primary' : ''}`, () => { g.mode = 'gallery'; redraw(); }, 'Плитки с картинками'),
      button('Список', `btn small${g.mode === 'list' ? ' primary' : ''}`, () => { g.mode = 'list'; redraw(); }, 'Строки: компактнее, удобно отмечать'),
    ]);
    view.append(element('div', { className: 'ke-toolbar ke-wbar' }, [
      element('h2', { className: 'ke-wtitle', text: 'Миры' }),
      search, element('span', { className: 'ku-push' }), modeButton,
      button(hidden() ? 'Показать Архив' : 'Скрыть Архив', 'btn small', () => attempt(async () => { await invoke('onArchiveSettings', { hidden: !hidden() }); redraw(); }), 'Плитка Архива в галерее: сам Архив и всё в нём остаётся'),
      button('＋ Папка', 'btn small', () => { g.newFolder = !g.newFolder; redraw(); }, 'Новая папка здесь'),
      button('＋ Мир', 'btn primary small', () => { g.newWorld = !g.newWorld; redraw(); }, 'Новый мир здесь'),
    ]));
    view.append(crumbs);
    if (g.newWorld) view.append(createWorldForm(false, data));
    if (g.newFolder) view.append(newFolderForm());
    const editing = g.editing ? data.worlds.find(world => world.id === g.editing) : null;
    if (editing) view.append(worldEditorCard(data, editing));

    const host = element('div', { className: 'ke-worldhost' });
    const barHost = element('div', {});
    const paintItems = () => {
      const folders = searching() ? [] : (data.worldFolders ?? []).filter(folder => (folder.parentId ?? '') === g.folderId).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      const worlds = data.worlds.filter(world => !world.archived && (searching() ? matches(world) : inCurrent(world))).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      barHost.replaceChildren(renderPickBar(data, worlds, folders));
      // the Archive stands at the top level, beside the worlds (not among the found ones)
      const archive = !g.folderId && !searching() && !hidden() ? [archiveTile(data)] : [];
      if (!folders.length && !worlds.length && !archive.length) { host.replaceChildren(element('div', { className: 'ke-empty', text: searching() ? 'Ничего не нашлось.' : 'В этой папке пока пусто: «＋ Мир» создаст мир прямо здесь, а в настройках мира (✎) его можно положить в эту папку.' })); return; }
      if (g.mode === 'list') {
        host.replaceChildren(element('div', { className: 'ke-wlist' }, [
          ...folders.map(folder => element('div', { className: 'ke-wrow ke-wfolder' }, [
            ...(g.picking ? [tick(g.pickedFolders.has(folder.id), `Отметить папку ${folder.name}`, event => { if (event.target.checked) g.pickedFolders.add(folder.id); else g.pickedFolders.delete(folder.id); redraw(); })] : [element('span')]),
            (() => { const open = element('button', { type: 'button', className: 'ke-link', text: `📁 ${folder.name}`, title: 'Открыть папку' }); open.addEventListener('click', () => { g.folderId = folder.id; redraw(); }); return element('span', { className: 'ke-wrname' }, [open]); })(),
            element('span'), element('span'), element('span', { className: 'muted ku-small', text: `внутри: ${worldsInside(data, folder.id).length}` }), element('span'), element('span'),
          ])),
          ...worlds.map(world => listRow(data, world)),
        ]), ...(archive.length ? [element('div', { className: 'ke-grid ke-wgrid' }, archive)] : []));
        return;
      }
      host.replaceChildren(element('div', { className: 'ke-grid ke-wgrid' }, [...folders.map(folder => folderTile(data, folder)), ...worlds.map(world => worldTile(data, world)), ...archive]));
    };
    view.append(barHost, host);
    paintItems();
    return view;
  }

  /** The editor of a world, drawn for the tile it belongs to. */
  function worldEditorCard(data, world) {
    return renderWorldEditor(data, world);
  }

  /** Back to the top level, with nothing picked or being edited. */
  const reset = () => { Object.assign(g, { folderId: '', picking: false, picked: new Set(), pickedFolders: new Set(), editing: '', newWorld: false, newFolder: false, renamingFolder: '', query: '', armed: '' }); };

  return { render, reset, state: g };
}
