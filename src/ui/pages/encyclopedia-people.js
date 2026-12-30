/**
 * «Персонажи» и «Персоны»: карточки мира или Архива (карточки без мира). Галерея или список, открытая карточка сбоку (тот же редактор,
 * что в библиотеке). В мире: новая карточка, перенос, клон, включённая персона. В Архиве: папки, выбор нескольких, перенос и удаление.
 *
 * deps: { ctx, enc(), attempt, setStatus, invoke(name, payload), openArchive(kind, targetWorldId) }
 */
import { closeTagsOutside, tagFilter } from '../tag-ui.js';
import { defaultPicture } from '../default-pictures.js';
import { findCards } from '../../core/tags.js';
import { button, element } from '../helpers.js';
import { icon } from '../icons.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import { activePersona, archivedCards, cardsOfWorld, personaGone } from '../../core/world-cards.js';
import { dueOf, normalizeArchive } from '../../core/archive-clock.js';
import { worldNarrator } from '../../core/worlds-chat.js';
import { worldFolders } from '../../core/world-folders.js';

export const PEOPLE = Object.freeze({ characters: 'Персонажи', personas: 'Персоны' });

export function createWorldPeoplePane({ ctx, enc, attempt, setStatus, invoke, openArchive }) {
  const s = { worldId: '', kind: 'characters', openId: '', mode: 'grid', query: '', clone: false, cloneTo: new Set(), wide: false, folder: '', picking: false, picked: new Set(), target: '', pending: '', naming: '', removing: '', tags: new Set(), notes: false, au: '' };
  const library = () => ctx.snapshot.locationLibrary ?? { characters: [], folders: [] };
  const cardsHere = (worldId, kind, data) => (worldId
    ? cardsOfWorld(library(), worldId, kind === 'personas')
    : archivedCards(library(), data.worlds.map(item => item.id), kind === 'personas'));

  function open(worldId, kind) {
    if (s.worldId !== worldId || s.kind !== kind) {
      s.openId = ''; s.query = ''; s.clone = false; s.folder = ''; s.naming = ''; s.removing = ''; s.picked = new Set(); s.notes = false; s.au = '';
      // choosing goes on between the shelves of the Archive, not between worlds
      if (s.worldId !== worldId) { s.picking = false; s.target = ''; }
    }
    // «Взять из Архива»: the Archive opens already choosing, with that world as the target
    if (!worldId && s.pending) { s.picking = true; s.target = s.pending; s.picked = new Set(); s.pending = ''; }
    s.worldId = worldId; s.kind = kind;
  }
  const count = (worldId, kind, data = enc().data) => cardsHere(worldId, kind, data).length;
  const reset = () => { Object.assign(s, { openId: '', query: '', clone: false, cloneTo: new Set(), wide: false, folder: '', naming: '', removing: '', picking: false, picked: new Set(), target: '', pending: '' }); };

  const pick = id => { s.openId = id; s.clone = false; s.cloneTo = new Set(); ctx.nextScroll?.(0); ctx.render(); };
  const run = (name, payload, done) => attempt(async () => { const result = await invoke(name, payload); ctx.render(); return result; }, done);
  const worldName = (data, id) => data.worlds.find(item => item.id === id)?.name ?? '';
  const archive = () => normalizeArchive(ctx.snapshot.archive);
  /** The worlds a card may be put into: not the ones in the Archive. */
  const targets = data => data.worlds.filter(item => !item.archived);

  /** A persona card whose persona the tavern no longer has (it was removed there). */
  const gone = card => personaGone(card, ctx.snapshot.tavernAvatars);

  const picture = card => (card.image ? imageUrl(card.image) : card.persona && card.avatar && !gone(card) ? `User Avatars/${encodeURIComponent(card.avatar)}` : '');
  const goes = card => {
    if (archive().keep.includes(card.id)) return 'не удалять';
    const due = dueOf(archive(), card.id);
    return due ? `уйдёт ${new Date(due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}` : '';
  };

  /** The switch of a tile: a character takes part in this chat; a persona is the one switched on in her world. */
  function tileSwitch(card, world) {
    const persona = Boolean(card.persona);
    const on = persona ? Boolean(card.active) : (ctx.snapshot.linkedCharacterIds ?? []).includes(card.id);
    const label = persona ? `Персона мира: ${card.name}` : `${card.name} в этом чате`;
    const node = element('button', { type: 'button', className: 'ke-sw', role: 'switch', 'aria-checked': String(on), title: label, 'aria-label': label }, [element('i')]);
    node.addEventListener('click', () => (persona
      ? run('onWorldPersonaActive', { worldId: world.id, cardId: on ? '' : card.id }, on ? 'Персона мира отключена' : `Персона мира «${world.name}»: ${card.name}`)
      : run('onLibraryLink', { libraryIds: [card.id], on: !on, kind: 'characters' }, on ? 'Карточка выключена' : 'Карточка включена')));
    return node;
  }

  // ---- Folders of the characters of a world ------------------------------------------------

  /** The chip «Без папки» (an id no folder has). */
  const LOOSE = '__loose';
  const DRAG = 'application/x-zakulisie-cards';
  const hasFolders = world => !world.archive && s.kind === 'characters';
  const named = world => ({ id: world.id, name: world.name });

  function intoFolder(world, cardIds, folderId, where) {
    return attempt(async () => {
      const result = await invoke('onWorldFolderMove', { world: named(world), cardIds, folderId });
      s.picked = new Set(); ctx.render();
      const left = result?.skipped?.length ?? 0;
      setStatus(`${where}: перенесено ${result?.moved?.length ?? 0}${left ? `, осталось на месте: ${left} (там уже есть такое имя)` : ''}`);
    });
  }

  function folderBar(world, all, tree) {
    const chip = (id, label, count, dropTo = null) => {
      const node = button(`${label} · ${count}`, `ke-chip${s.folder === id ? ' on' : ''}`, () => { s.folder = id; s.naming = ''; s.removing = ''; ctx.render(); }, dropTo == null ? '' : 'Перетащите сюда персонажа, чтобы положить в эту папку');
      if (dropTo != null) {
        node.addEventListener('dragover', event => { if ([...(event.dataTransfer?.types ?? [])].includes(DRAG)) { event.preventDefault(); node.classList.add('drop'); } });
        node.addEventListener('dragleave', () => node.classList.remove('drop'));
        node.addEventListener('drop', event => {
          event.preventDefault(); node.classList.remove('drop');
          let ids = [];
          try { ids = JSON.parse(event.dataTransfer.getData(DRAG)); } catch { /* something else was dropped */ }
          if (ids.length) { if (ids.includes(s.openId)) s.openId = ''; intoFolder(world, ids, dropTo, label); }
        });
      }
      return node;
    };
    const current = tree.folders.find(folder => folder.id === s.folder);
    const bar = element('div', { className: 'ke-folders', role: 'group', 'aria-label': 'Папки персонажей' }, [
      button('＋ Папка', 'btn small', () => { s.naming = s.naming === 'new' ? '' : 'new'; s.removing = ''; ctx.render(); }, 'Новая папка для персонажей этого мира'),
      chip('', 'Все', all.length),
      ...tree.folders.map(folder => chip(folder.id, `📁 ${folder.name}`, folder.count, folder.id)),
      ...(tree.folders.length ? [chip(LOOSE, 'Без папки', tree.loose.length, '')] : []),
      ...(current ? [
        button('АУ папки', `btn small${s.au === current.id ? ' primary' : ''}`, () => { s.au = s.au === current.id ? '' : current.id; ctx.render(); }, `Что читается, когда карточку пишут в папку «${current.name}»`),
        button('✎', 'btn small', () => { s.naming = s.naming === current.id ? '' : current.id; s.removing = ''; ctx.render(); }, `Переименовать папку «${current.name}»`),
        button(s.removing === current.id ? 'Точно убрать папку? Персонажи останутся' : '🗑', 'btn small', () => {
          if (s.removing !== current.id) { s.removing = current.id; ctx.render(); return; }
          attempt(async () => {
            const result = await invoke('onWorldFolderRemove', { world: named(world), folderId: current.id });
            s.removing = ''; if (result?.removed) s.folder = ''; ctx.render();
            setStatus(result?.removed ? `Папка «${current.name}» убрана, персонажи на месте` : 'Папка осталась: в ней есть что-то ещё или персонажи с занятыми именами', !result?.removed);
          });
        }, `Убрать папку «${current.name}»: персонажи не удаляются`),
      ] : []),
    ]);
    if (!s.naming) return bar;
    const renamed = tree.folders.find(folder => folder.id === s.naming);
    const input = element('input', { type: 'text', value: renamed?.name ?? '', maxLength: 80, placeholder: 'Название папки: страна, семья, отряд…', 'aria-label': 'Название папки' });
    const save = () => attempt(async () => {
      const name = input.value.trim();
      if (!name) throw new TypeError('Напишите название папки');
      if (renamed) await invoke('onLibraryUpdateFolder', { folderId: renamed.id, changes: { name } });
      else {
        const made = await invoke('onWorldFolderAdd', { world: named(world), name });
        // ticked cards go straight into the folder just made
        if (made?.id && s.picking && s.picked.size) { s.naming = ''; await intoFolder(world, [...s.picked], made.id, name); return; }
        if (made?.id) s.folder = made.id;
      }
      s.naming = ''; ctx.render();
    });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); save(); } });
    return element('div', {}, [bar, element('div', { className: 'ke-folderform' }, [input, button(renamed ? 'Переименовать' : 'Создать', 'btn small primary', save), button('Отмена', 'btn small', () => { s.naming = ''; ctx.render(); })])]);
  }

  function tile(card, row, world) {
    const state = gone(card) ? 'нет в таверне' : '';
    const term = world.archive && !card.worldId ? goes(card) : '';
    const ticked = s.picking && s.picked.has(card.id);
    const node = element('button', { type: 'button', className: `${row ? 'ke-prow' : 'ke-ptile'}${s.openId === card.id ? ' open' : ''}${ticked ? ' picked' : ''}`, title: card.name, ...(s.picking ? { 'aria-pressed': String(ticked) } : {}) }, [
      element('span', { className: 'ke-pface' }, picture(card) ? [element('img', { src: picture(card), alt: '', loading: 'lazy' })] : [defaultPicture(card.persona ? 'persona' : 'character')]),
      element('span', { className: 'ke-nm', text: `${ticked ? '✓ ' : ''}${card.name}` }),
      ...(state ? [element('span', { className: 'ke-badge', text: state })] : []),
      ...(term ? [element('span', { className: 'ke-badge', text: term })] : []),
    ]);
    node.addEventListener('click', () => {
      if (!s.picking) { pick(card.id); return; }
      if (s.picked.has(card.id)) s.picked.delete(card.id); else s.picked.add(card.id);
      ctx.render();
    });
    if (hasFolders(world)) {
      node.draggable = true;
      node.addEventListener('dragstart', event => event.dataTransfer?.setData(DRAG, JSON.stringify(s.picking && s.picked.has(card.id) ? [...s.picked] : [card.id])));
    }
    // while cards are being ticked a switch or a picture button would only be in the way
    if (s.picking) return node;
    // the Archive takes part in no chat: no switch there, but a picture can be put on a card anywhere
    const wrap = element('div', { className: `ke-pwrap${row ? ' row' : ''}` }, [node, ...(world.archive ? [] : [tileSwitch(card, world)]), ...(row ? [] : [picturePick(card)])]);
    // an image dragged onto the tile becomes its picture (a card dragged into a folder is not a file: left alone)
    wrap.addEventListener('dragover', event => { if ([...(event.dataTransfer?.types ?? [])].includes('Files')) { event.preventDefault(); wrap.classList.add('over'); } });
    wrap.addEventListener('dragleave', () => wrap.classList.remove('over'));
    wrap.addEventListener('drop', event => {
      wrap.classList.remove('over');
      const file = [...(event.dataTransfer?.files ?? [])].find(item => /^image\//.test(item.type));
      if (!file) return;
      event.preventDefault();
      event.stopPropagation();
      setPicture(card, file);
    });
    return wrap;
  }

  /** A picture for a card without opening it: the card's own picture (for a persona, her avatar in the tavern too). */
  const setPicture = (card, file) => attempt(async () => { await invoke('onLibrarySetImage', { kind: 'characters', id: card.id, imageDataUrl: await fileToDataUrl(file) }); ctx.render(); }, 'Картинка сохранена');

  function picturePick(card) {
    const label = card.image ? 'Заменить картинку' : 'Поставить картинку';
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': `${label}: ${card.name}` });
    input.addEventListener('change', () => { const file = input.files?.[0]; input.value = ''; if (file) setPicture(card, file); });
    const open = button('', 'ke-ib', () => input.click(), label);
    open.append(icon('image'));
    return element('span', { className: 'ke-pick' }, [open, input]);
  }

  function side(data, world, card) {
    const persona = Boolean(card.persona);
    const others = targets(data).filter(item => item.id !== world.id);
    const kept = archive().keep.includes(card.id);
    const move = element('select', { 'aria-label': 'Перенести в мир' }, [element('option', { value: '', text: 'Перенести в мир…' }), ...others.map(item => element('option', { value: item.id, text: item.name }))]);
    move.addEventListener('change', () => { if (!move.value) return; const to = move.value; s.openId = ''; run('onWorldCardMove', { cardIds: [card.id], worldId: to }, `«${card.name}» теперь в мире «${worldName(data, to)}»`); });
    const bar = element('div', { className: 'ke-pbar' }, [
      button(s.wide ? '⇥' : '⇤', 'btn small ke-widen', () => { s.wide = !s.wide; ctx.render(); }, s.wide ? 'Вернуть список рядом' : 'Карточка на всю ширину'),
      button('✕ Закрыть', 'btn small', () => { s.openId = ''; ctx.render(); }),
      ...(others.length ? [move, button('Клонировать…', `btn small${s.clone ? ' primary' : ''}`, () => { s.clone = !s.clone; ctx.render(); }, 'Отдельная копия карточки в другие миры')] : []),
      ...(world.archive ? [button(kept ? '✓ Не удалять' : 'Не удалять', `btn small${kept ? ' primary' : ''}`, () => run('onArchiveKeep', { ids: [card.id], keep: !kept }, kept ? 'Срок Архива снова действует на карточку' : 'Карточка останется в Архиве, пока вы сами её не удалите'), 'Не стирать эту карточку по сроку')] : []),
      ...(world.archive ? [] : [button('В Архив', 'btn small', () => { s.openId = ''; run('onWorldCardMove', { cardIds: [card.id], worldId: '' }, `«${card.name}» убрана в Архив: карточка цела`); }, 'Убрать из мира. Карточка не удаляется: её можно вернуть из Архива')]),
    ]);
    const cloneBox = s.clone ? element('div', { className: 'ke-pclone' }, [
      element('span', { className: 'ke-lbl', text: 'Копия в миры' }),
      ...others.map(item => {
        const box = element('input', { type: 'checkbox', checked: s.cloneTo.has(item.id), 'aria-label': `Копия в мир ${item.name}` });
        box.addEventListener('change', () => { if (box.checked) s.cloneTo.add(item.id); else s.cloneTo.delete(item.id); });
        return element('label', { className: 'ke-moveal' }, [box, item.name]);
      }),
      button('Сделать копии', 'btn small primary', () => attempt(async () => {
        if (!s.cloneTo.size) throw new TypeError('Отметьте хотя бы один мир');
        await invoke('onWorldCardClone', { cardId: card.id, worldIds: [...s.cloneTo] });
        const made = s.cloneTo.size;
        s.clone = false; s.cloneTo = new Set(); ctx.render();
        setStatus(`Копии «${card.name}» сделаны: ${made}. Правки копии не меняют оригинал.`);
      })),
    ]) : null;
    return element('aside', { className: 'ke-side ke-pside', 'aria-label': 'Открытая карточка' }, [bar, ...(cloneBox ? [cloneBox] : []), ctx.renderEmbeddedCard(card.id, { onOpen: other => { s.openId = other.id; ctx.render(); } })]);
  }

  /** The ticked cards: carried into a world at once; from a world into the Archive; in the Archive kept or removed for good. */
  function pickBar(data, world, shown, tree) {
    const ids = [...s.picked];
    const others = targets(data).filter(item => item.id !== world.id);
    if (s.target && !others.some(item => item.id === s.target)) s.target = '';
    const target = element('select', { 'aria-label': 'В какой мир перенести отмеченных' }, [element('option', { value: '', text: '— выбрать мир —' }), ...others.map(item => element('option', { value: item.id, text: item.name, selected: item.id === s.target }))]);
    target.addEventListener('change', () => { s.target = target.value; ctx.render(); });
    const need = () => { if (!s.picked.size) throw new TypeError('Сначала отметьте карточки: клик по плитке'); return [...s.picked]; };
    const done = text => { s.picked = new Set(); ctx.render(); setStatus(text); };
    // cards once tied to the narrator of the chosen world: one press ticks them all
    const narrator = worldNarrator(data.worlds.find(item => item.id === s.target));
    const former = world.archive && narrator ? shown.filter(card => (card.narrators ?? []).includes(narrator)) : [];
    const removeButton = () => button('Удалить отмеченные', 'btn small danger', () => attempt(async () => {
      const removed = await invoke('onWorldCardsRemove', { cardIds: need() });
      if (removed) { s.picked = new Set(); setStatus(`Карточек удалено: ${removed}`); }
      ctx.render();
    }), 'Стереть насовсем, вместе с персонами таверны: сначала спрошу и перечислю');
    return element('div', { className: 'ke-parch ke-pickbar on' }, [
      element('strong', { text: `Отмечено: ${ids.length}` }),
      button('Все показанные', 'btn small', () => { for (const card of shown) s.picked.add(card.id); ctx.render(); }),
      ...(former.length ? [button(`Бывшие у этого нарратора (${former.length})`, 'btn small', () => { for (const card of former) s.picked.add(card.id); ctx.render(); }, 'Отметить карточки, которые раньше были привязаны к нарратору этого мира')] : []),
      button('Снять отметки', 'btn small', () => { s.picked = new Set(); ctx.render(); }),
      ...(tree?.folders.length ? [(() => {
        const into = element('select', { 'aria-label': 'В какую папку положить отмеченных' }, [element('option', { value: '', text: 'В папку…' }), ...tree.folders.map(folder => element('option', { value: folder.id, text: folder.name })), element('option', { value: LOOSE, text: 'Без папки' })]);
        into.addEventListener('change', () => attempt(async () => {
          if (!into.value) return;
          const chosen = need();
          await intoFolder(world, chosen, into.value === LOOSE ? '' : into.value, into.selectedOptions[0].textContent);
        }));
        return into;
      })()] : []),
      ...(others.length ? [target, button('Перенести в мир', 'btn small primary', () => attempt(async () => {
        const moved = need();
        if (!s.target) throw new TypeError('Выберите мир');
        await invoke('onWorldCardMove', { cardIds: moved, worldId: s.target });
        done(`Перенесено в мир «${worldName(data, s.target)}»: ${moved.length}`);
      })), button('Клонировать в мир', 'btn small', () => attempt(async () => {
        const chosen = need();
        if (!s.target) throw new TypeError('Выберите мир');
        for (const cardId of chosen) await invoke('onWorldCardClone', { cardId, worldIds: [s.target] });
        done(`Копии в мире «${worldName(data, s.target)}»: ${chosen.length}`);
      }), 'Отдельные копии в выбранном мире, оригиналы остаются здесь')] : []),
      ...(world.archive ? [
        button('Не удалять', 'btn small', () => attempt(async () => { await invoke('onArchiveKeep', { ids: need(), keep: true }); done('Эти карточки по сроку не удалятся'); })),
        button('Можно удалять', 'btn small', () => attempt(async () => { await invoke('onArchiveKeep', { ids: need(), keep: false }); done('Срок Архива снова действует на отмеченные'); })),
        removeButton(),
      ] : [button('В Архив', 'btn small', () => attempt(async () => { const moved = need(); await invoke('onWorldCardMove', { cardIds: moved, worldId: '' }); done(`Убрано в Архив: ${moved.length}`); }), 'Убрать отмеченных из мира: карточки не удаляются')]),
      // personas are removed for good from a world as well; a character goes through the Archive
      ...(!world.archive && s.kind === 'personas' ? [removeButton()] : []),
      button('Готово', 'btn small', () => { s.picking = false; s.picked = new Set(); s.target = ''; ctx.render(); }, 'Выйти из выбора'),
    ]);
  }

  /** «＋ Персонаж» / «＋ Персона» and «Взять из Архива» of the open shelf: they stand where «＋ Запись» does. */
  function addButtons(world) {
    const persona = s.kind === 'personas';
    const tree = hasFolders(world) ? worldFolders(library(), world, cardsHere(world.id, s.kind, enc().data)) : null;
    return [
      ...(world.archive ? [] : [button('Взять из Архива', 'btn small', () => openArchive(s.kind, world.id), 'Открыть Архив: отметьте там карточки и перенесите в этот мир')]),
      ...(persona ? [button('Настройки персон таверны', 'btn small', () => ctx.openNativePersonas?.(), 'Родная панель таверны: бэкап и восстановление, место описания в запросе, лорбук персоны')] : []),
      button(persona ? '＋ Персона' : '＋ Персонаж', 'btn primary', () => attempt(async () => {
        const into = tree?.folders.some(folder => folder.id === s.folder) ? s.folder : '';
        const card = await invoke('onLibraryAddCharacter', { ...(into ? { folderId: into } : {}), ...(world.id ? { worldId: world.id } : {}), ...(persona ? { persona: true } : {}) });
        if (card?.id) s.openId = card.id;
        ctx.render();
      })),
    ];
  }

  function render(data, world, headHost = null, searchTool = null) {
    const persona = s.kind === 'personas';
    const all = cardsHere(world.id, s.kind, data);
    if (s.openId && !all.some(card => card.id === s.openId)) s.openId = '';
    for (const id of [...s.picked]) if (!all.some(card => card.id === id)) s.picked.delete(id);
    // the Archive has no world, so no search of its own up in the toolbar: it keeps this one
    const search = world.archive ? element('input', { type: 'search', className: 'ke-search', value: s.query, placeholder: 'Имя, текст, тег', 'aria-label': 'Найти карточку' }) : null;
    search?.addEventListener('change', () => { s.query = search.value; ctx.render(); });
    const wanted = s.query.trim() || s.tags.size;
    const folders = world.archive ? (library().folders ?? []).filter(folder => all.some(card => card.folderId === folder.id)) : [];
    const tree = hasFolders(world) ? worldFolders(library(), world, all) : null;
    if (s.folder && !(tree ? tree.folders.some(folder => folder.id === s.folder) || (s.folder === LOOSE && tree.folders.length) : folders.some(folder => folder.id === s.folder))) s.folder = '';
    const folderPick = folders.length > 1 ? element('select', { 'aria-label': 'Папка' }, [element('option', { value: '', text: 'Все папки' }), ...folders.map(folder => element('option', { value: folder.id, text: folder.name, selected: folder.id === s.folder }))]) : null;
    folderPick?.addEventListener('change', () => { s.folder = folderPick.value; ctx.render(); });
    const inFolder = all.filter(card => !s.folder || (s.folder === LOOSE ? tree.loose.includes(card.id) : card.folderId === s.folder));
    const filter = s.showTags || s.tags.size ? tagFilter(inFolder, s.tags, () => ctx.render(), { open: Boolean(s.showTags) }) : null;
    const bar = filter ?? (s.showTags ? element('p', { className: 'muted ku-small ku-tagfilter', text: 'У этих карточек тегов пока нет.' }) : null);
    const tagged = Boolean(s.showTags || s.tags.size);
    const tagButton = button('', `btn small ke-tool ke-tagbtn${tagged ? ' primary' : ''}`, () => { s.showTags = !s.showTags; ctx.render(); }, 'Фильтр по тегам: щелчок мимо или Esc закрывает, выбранное остаётся');
    tagButton.append(icon('hash'));
    tagButton.setAttribute('aria-pressed', String(tagged));
    if (bar && s.showTags) closeTagsOutside(bar, () => {
      s.showTags = false;
      if (s.tags.size) return;
      bar.remove();
      tagButton.classList.remove('primary');
      tagButton.setAttribute('aria-pressed', 'false');
    });
    const shown = wanted ? findCards(inFolder, s.query, s.tags).map(found => found.item) : inFolder;
    const pickButton = () => {
      const node = button('', 'btn small ke-tool', () => { s.picking = true; s.openId = ''; s.picked = new Set(); ctx.render(); }, 'Выбрать несколько: отметить карточки и перенести их сразу');
      node.append(icon('checkbox'));
      return node;
    };
    const head = element('div', { className: 'ke-listhead ke-parch' }, [
      ...(world.archive ? addButtons(world) : []),
      ...(world.archive && persona && all.some(gone) ? [button(`Стереть тех, кого нет в таверне (${all.filter(gone).length})`, 'btn small danger', () => attempt(async () => {
        const removed = await invoke('onWorldCardsRemove', { cardIds: all.filter(gone).map(card => card.id) });
        if (removed) setStatus(`Карточек удалено: ${removed}`);
        ctx.render();
      }), 'Персоны, удалённые в самой таверне: стереть их карточки и шкафы. Сначала спрошу и перечислю')] : []),
      ...(folderPick ? [folderPick] : []), ...(search ? [search] : []), element('span', { className: 'ku-push' }),
      button('Анкеты из заметок', `btn small${s.notes ? ' primary' : ''}`, () => { s.notes = !s.notes; ctx.render(); }, 'Загрузить анкеты из папки Obsidian / Markdown, сверить изменённые, перевести'),
      ...(s.picking || !all.length ? [] : [pickButton()]),
      ...(searchTool ? [searchTool] : []),
      tagButton,
      element('span', { className: 'ke-modes' }, [
        button('▦', `btn small${s.mode === 'grid' ? ' primary' : ''}`, () => { s.mode = 'grid'; ctx.render(); }, 'Галерея'),
        button('☰', `btn small${s.mode === 'list' ? ' primary' : ''}`, () => { s.mode = 'list'; ctx.render(); }, 'Список'),
      ]),
    ]);
    const items = !shown.length
      ? element('div', { className: 'ke-empty', text: wanted || s.folder ? 'Никого не нашлось.' : world.archive ? 'В Архиве пусто.' : 'Здесь пока никого. Создайте карточку или возьмите из Архива.' })
      : element('div', { className: s.mode === 'list' ? 'ke-plist' : 'ke-pgrid' }, shown.map(card => tile(card, s.mode === 'list', world)));
    const note = persona && !world.archive && all.length && !activePersona(library(), world.id) ? element('p', { className: 'muted ku-small keep', text: 'В мире не включена ни одна персона: в чате будет та, что выбрана в таверне.' }) : null;
    const folderRow = tree && (all.length || tree.folders.length) ? folderBar(world, all, tree) : null;
    if (headHost) headHost.replaceChildren(head, ...(folderRow ? [folderRow] : []), ...(bar ? [bar] : []));
    const list = element('div', { className: 'ke-listhost' }, [...(headHost ? [] : [head, ...(bar ? [bar] : []), ...(folderRow ? [folderRow] : [])]), ...(s.picking ? [pickBar(data, world, shown, tree)] : []), ...(note ? [note] : []), items]);
    const tools = s.notes ? ctx.renderPeopleTools(persona ? 'personas' : 'characters', { worldId: world.archive ? '' : world.id, folderId: tree?.folders.some(folder => folder.id === s.folder) ? s.folder : '' }) : null;
    tools?.addEventListener('click', event => { if (event.target.closest('button')?.textContent === 'Закрыть') { s.notes = false; ctx.render(); } });
    const au = s.au && s.au === s.folder && tree ? ctx.renderFolderAuPanel(s.au, () => { s.au = ''; ctx.render(); }) : null;
    list.prepend(...[tools, au].filter(Boolean));
    const opened = all.find(card => card.id === s.openId);
    return element('div', { className: 'ke-gallery' }, [opened ? element('div', { className: `ke-pane${s.wide ? ' wide' : ''}` }, [element('div', { className: 'ke-split flat' }, [list]), side(data, world, opened)]) : list]);
  }

  const askArchive = target => { s.pending = target; s.picking = false; s.target = ''; };

  return { open, count, render, reset, askArchive, addButtons, state: s };
}
