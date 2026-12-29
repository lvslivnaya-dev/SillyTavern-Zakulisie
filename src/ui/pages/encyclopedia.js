import { closeTagsOutside, tagFilter, tagRow } from '../tag-ui.js';
import { tagsOf } from '../../shared/tag-hub.js';
import { RIDE_TYPES, ROAD_KINDS, ROAD_LABELS, TAME_LABELS } from '../../core/worlds-travel.js';
import { entryOptions, entryPicker } from '../entry-picker.js';
import { GROUP_LABELS, TYPE_LABELS } from '../../core/entry-labels.js';
import { renderTagManager, tagScopes } from './encyclopedia-tags.js';
import { defaultPicture } from '../default-pictures.js';
import { findCards, rankBySense, senseText } from '../../core/tags.js';
import { button, characterName, element } from '../helpers.js';
import { icon } from '../icons.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import {
  MEMBER_TYPES,  ENTRY_GROUPS, ESSENCE_TITLE, descendantsOf, archiveEntries, liveData, picturesOf, cloneEntries, removeWorlds, SECTION_RULES, addEntry, addMember, childrenOf, clansOfCard, detachCard, entriesOfWorld, entryTokens, essenceOf, kinOfEntry,
  looseAttached, makeEntrySection, membersOf, moveEntries, pathOf, putInside, removeEntry, removeMember, takeOut, updateEntry, updateMember, updateWorld,
} from '../../core/worlds.js';
import { cardIsEnglish, cardRussianSections, textIsRussian } from '../../core/location-library.js';
import { KEY_REGEX_MODES, keyFromRegex, keyToRegex, splitKeys } from '../../core/character-cards.js';
import { entryIsOn, offHolder, worldIsOn, worldNarrator } from '../../core/worlds-chat.js';
import { renderPlanCard } from './encyclopedia-plan.js';
import { cardChoices, personaGone } from '../../core/world-cards.js';
import { createWorldAuPane } from './encyclopedia-au.js';
import { createInboxPanel } from './encyclopedia-inbox.js';
import { LOREBOOK_STYLE, createLorebookPane } from './encyclopedia-lorebook.js';
import { NOTEBOOK_STYLE, createNotebookPane } from './encyclopedia-notebook.js';
import { createWorldPassportPane } from './encyclopedia-passport.js';
import { IMPORTANCE } from '../../core/world-passport.js';
import { RESOURCE_FIELD, RESOURCE_KINDS, pictureKey, resourceKinds } from '../../core/resource-kinds.js';
import { DAYS_MAX, dueOf, normalizeArchive } from '../../core/archive-clock.js';
import { PEOPLE, createWorldPeoplePane } from './encyclopedia-people.js';
import { pinKey } from '../../core/encyclopedia-pins.js';
import { missingTemplateSections, sectionsForType, templateSections } from '../../core/worlds-templates.js';
import { createGraphView } from './encyclopedia-graph.js';
import { createWorldsGallery } from './encyclopedia-worlds.js';
import { renderNameWords } from '../name-words.js';
import { syncNameWords } from '../../core/name-library.js';
import { renderOrgPeople } from '../org-people.js';

/**
 * «Энциклопедия миров»: окно знаний о мирах вместо «Локаций» и лорбука. Данные и сохранение ведёт integration/encyclopedia.js
 * (ctx.options.encyclopedia), страница только рисует и вызывает его. Поля сохраняются, когда вы выходите из них (событие change),
 * чтобы набор текста не перерисовывал страницу на каждой букве.
 *
 * Сначала галерея миров (encyclopedia-worlds.js); внутри мира слева категории, рядом дерево записей категории, справа список или карточка.
 * Карта, связи и путь живут в своих окнах (encyclopedia-tools.js), модель и лимит токенов — в настройках, Obsidian — в справочнике.
 */
export { GROUP_LABELS, TYPE_LABELS };
export const RULE_LABELS = Object.freeze({
  always: 'Всегда', mention: 'Когда упомянут', scene: 'Когда это место сцены', named: 'Когда назван в постах', near: 'Когда рядом связанное из сцены',
  travel: 'Когда герои в пути сюда или отсюда', keys: 'По ключевым словам', secret: 'Секрет: только тем, кто знает', never: 'Никогда',
});
/** The words of the block of people on a card that holds them. */
const MEMBER_WORDS = Object.freeze({
  clan: { title: 'Члены рода', to: 'к роду', from: 'из рода', into: 'в род', where: 'в роде', role: 'роль: правитель, наследник…', branch: 'ветвь (можно пусто)', branchName: 'Ветвь рода', roleName: 'Роль в роде', newRole: 'Роль нового члена рода', none: 'Состав рода в лоре не определён: так и остаётся, пока не заполнишь.', keeps: 'Род хранит только ссылки: кто, какая роль, какая ветвь. Удалишь род, карточки останутся.' },
  organization: { title: 'Участники', to: 'к организации', from: 'из организации', into: 'в организацию', where: 'в организации', role: 'должность: глава, новобранец…', branch: 'отдел или отряд (можно пусто)', branchName: 'Отдел или отряд', roleName: 'Должность в организации', newRole: 'Должность нового участника', none: 'Участников пока нет.', keeps: 'Организация хранит только ссылки: кто, какая должность, какой отдел. Удалишь организацию, карточки останутся.' },
  companion: { title: 'Хозяева компаньона', to: 'к компаньону', from: 'из хозяев', into: 'в хозяева', where: 'в хозяевах', role: 'кем приходится: хозяин, друг семьи…', branch: 'особая связь (можно пусто)', branchName: 'Особая связь', roleName: 'Кем приходится компаньону', newRole: 'Кем приходится новый хозяин', none: 'Хозяин не отмечен: компаньон уходит модели, только когда назван сам.', keeps: 'Компаньон хранит только ссылки на хозяев, их может быть несколько. Когда хозяин в сцене, компаньон приходит с ним.' },
  room: { title: 'Кто здесь живёт и бывает', to: 'к помещению', from: 'из помещения', into: 'в список', where: 'в помещении', role: 'кто здесь: хозяин, живёт, работает, гость…', branch: 'что здесь его (можно пусто)', branchName: 'Что здесь принадлежит', roleName: 'Кем приходится этому месту', newRole: 'Кто новый человек для этого места', none: 'Никто не отмечен.', keeps: 'Помещение хранит только ссылки: кто и кем ему приходится. Удалишь помещение, карточки останутся.' },
});
const PAGE = 120; // tiles shown at once; the rest comes by «Показать ещё»

export function createEncyclopediaPages(ctx) {
  const setStatus = (...args) => ctx.setStatus(...args);
  const enc = () => ctx.options?.encyclopedia ?? null;
  const invoke = (name, payload = {}) => ctx.facade.invoke(name, payload);

  // What is open: the world (none: the gallery of worlds), the category, the type, the search, the card and its section.
  const s = { shelfPicked: new Set(), shelfTarget: '', renaming: false, treeOpen: new Set(), worldId: '', group: 'place', type: 'all', query: '', openId: '', sectionId: '', shown: PAGE, armed: '', plan: null, namesOpen: '', picking: false, picked: new Set(), translating: '', stopTranslate: false, failed: new Map(), failedCards: new Map(), leftOpen: false, filling: '', describing: '', linksOpen: '', moveOpen: '', kidsMode: 'grid', listMode: 'grid', cardTab: 'sections', membersMode: 'grid', addInside: '', nested: false, showTree: true, wide: false, order: [], showAu: false, people: '', tags: new Set(), everywhere: false, allQuery: '', allTags: new Set(), tagManager: false, tagState: { armed: '', drafts: new Map() } };

  async function attempt(run, done) {
    try { const result = await run(); if (done) setStatus(done); return result; }
    catch (error) { setStatus(error?.message || String(error), true); return undefined; }
  }

  function typeOptions(selected) {
    const nodes = [];
    for (const [group, types] of Object.entries(ENTRY_GROUPS)) {
      nodes.push(element('optgroup', { label: GROUP_LABELS[group] }, types.map(type => element('option', { value: type, text: TYPE_LABELS[type], selected: type === selected }))));
    }
    return nodes;
  }

  /** The level a new place inside this one usually is (a continent holds countries, a country holds regions…). */
  const NEXT_LEVEL = { continent: 'country', country: 'region', region: 'city', city: 'district', village: 'district', district: 'room', infrastructure: 'object', room: 'object', object: 'object' };

  const groupOf = type => Object.entries(ENTRY_GROUPS).find(([, types]) => types.includes(type))?.[0] ?? 'place';
  const tokensText = count => `~${count} ток.`;
  /** The type a card made inside this one starts with: the next level of a place, otherwise the type of the card itself. */
  const childTypeOf = entry => (groupOf(entry.type) === 'place' ? (NEXT_LEVEL[entry.type] ?? 'room') : entry.type);

  function toggle(on, label, onClick) {
    const node = element('button', { type: 'button', className: 'ke-sw', role: 'switch', 'aria-checked': String(on), title: label, 'aria-label': label }, [element('i')]);
    node.addEventListener('click', event => { event.stopPropagation(); onClick(!on); });
    return node;
  }

  /** The switch of a record in this chat; inside a switched-off place it stays off until that place is switched on. */
  function entrySwitch(entry, on, holder) {
    const node = toggle(on, holder ? `Выключено вместе с «${holder.name}»: сначала включите это место` : `В этом чате: ${entry.name}`, value => attempt(async () => { await enc().switchEntry(entry.id, value); ctx.render(); }));
    if (holder) node.disabled = true;
    return node;
  }

  function pickPicture(entry) {
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': `Картинка: ${entry.name}` });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      attempt(async () => { await invoke('onEncyclopediaSetImage', { entryId: entry.id, imageDataUrl: await fileToDataUrl(file) }); ctx.render(); }, 'Картинка сохранена');
    });
    return { input, open: () => input.click() };
  }

  // ---- Frame: loading, errors ------------------------------------------------------------------

  function notice(title, text, ...actions) {
    return element('div', { className: 'card' }, [element('h3', { text: title }), element('p', { className: 'muted', text }), ...(actions.length ? [element('div', { className: 'ku-row', style: { gap: '8px' } }, actions)] : [])]);
  }

  // ---- Narrators ----------------------------------------------------------------------------

  /** «All narrators» or a chosen few (the character cards that tell the chat): `scope` is 'all' or a list of ids, `onChange(scope)` gets the new one. */
  const graphView = createGraphView({ ctx, enc, attempt, openEntry: entry => { if (entry) openEntry(entry.id); }, typeLabel: type => TYPE_LABELS[type] ?? type, groupLabels: GROUP_LABELS });

  // ---- The world, a card -------------------------------------------------------------------------

  /** Into a world (from the gallery of worlds, from a tile, from the tools). */
  function openWorld(worldId) {
    // a world opens on the first line of the menu on the left: its characters
    s.archive = ''; s.mapOpen = false; s.worldId = worldId; s.openId = ''; s.showAu = false; s.people = 'characters'; people.open(worldId, 'characters'); s.group = 'place'; s.type = 'all'; s.query = ''; s.shown = PAGE; s.renaming = false; s.picking = false; s.picked = new Set();
    enc()?.setActiveWorld?.(worldId);
    ctx.render();
  }

  const openArchive = (kind = 'characters', target = '') => { s.worldId = ''; s.openId = ''; s.archive = kind; people.askArchive(target); ctx.nextScroll?.(0); ctx.render(); };
  const worlds = createWorldsGallery({ ctx, enc, attempt, setStatus, openWorld, openArchive, invoke });
  const auPane = createWorldAuPane({ ctx, enc, attempt, setStatus, invoke });
  const people = createWorldPeoplePane({ ctx, enc, attempt, setStatus, invoke, openArchive });

  function renderArchivedWorlds(data, away, settings) {
    if (!away.length) return element('div', { className: 'ke-empty', text: 'Убранных миров нет. Мир убирается кнопкой «В Архив» в его настройках (✎) в галерее.' });
    return element('div', { className: 'ke-wlist' }, away.map(world => {
      const kept = settings.keep.includes(world.id);
      const due = dueOf(settings, world.id);
      const armed = s.armed === world.id;
      return element('div', { className: 'ke-awrow' }, [
        element('strong', { text: world.name }),
        element('span', { className: 'muted ku-small', text: `записей: ${entriesOfWorld(data, world.id).length}${kept ? ' · не удалять' : due ? ` · уйдёт ${new Date(due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}` : ''}` }),
        element('span', { className: 'ku-push' }),
        button('Вернуть', 'btn small primary', () => attempt(async () => { enc().apply(current => updateWorld(current, world.id, { archived: false }).data); ctx.render(); }, `Мир «${world.name}» вернулся в галерею`)),
        button(kept ? '✓ Не удалять' : 'Не удалять', `btn small${kept ? ' primary' : ''}`, () => attempt(async () => { await invoke('onArchiveKeep', { ids: [world.id], keep: !kept }); ctx.render(); })),
        button(armed ? 'Точно удалить мир со всеми записями?' : 'Удалить', 'btn small danger', () => {
          if (!armed) { s.armed = world.id; ctx.render(); return; }
          s.armed = '';
          attempt(async () => {
            const cards = (ctx.snapshot.locationLibrary?.characters ?? []).filter(card => card.worldId === world.id).map(card => card.id);
            if (cards.length) await invoke('onWorldCardMove', { cardIds: cards, worldId: '' });
            await removeForGood(current => removeWorlds(current, [world.id]));
            ctx.render();
          }, 'Мир удалён; его персонажи и персоны остались в Архиве');
        }, 'Записи мира сотрутся, а персонажи и персоны останутся в Архиве'),
      ]);
    }));
  }

  /** Records leave for good: the encyclopedia, then the picture files nothing else uses. */
  async function removeForGood(change) {
    const before = picturesOf(enc().data);
    enc().apply(change);
    const used = new Set(picturesOf(enc().data));
    const paths = before.filter(path => !used.has(path));
    if (paths.length) await invoke('onEncyclopediaForgetImages', { paths });
  }
  const dropEntries = ids => removeForGood(current => ids.reduce((next, id) => removeEntry(next, id), current));

  const archivedEntries = data => data.entries.filter(entry => entry.archived).sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  /** «Записи» of the Archive: back to their world or into another one, kept for good, or removed. */
  function renderArchivedEntries(data, settings) {
    const away = archivedEntries(data);
    for (const id of [...s.shelfPicked]) if (!away.some(entry => entry.id === id)) s.shelfPicked.delete(id);
    if (!away.length) return element('div', { className: 'ke-empty', text: 'Убранных записей нет. Запись убирается кнопкой «В Архив» на её карточке или через «Выбрать несколько».' });
    const worldOf = id => data.worlds.find(world => world.id === id);
    const open = data.worlds.filter(world => !world.archived);
    const target = element('select', { 'aria-label': 'Куда вернуть' }, [element('option', { value: '', text: 'в свой мир' }), ...open.map(world => element('option', { value: world.id, text: `в мир «${world.name}»`, selected: world.id === s.shelfTarget }))]);
    target.addEventListener('change', () => { s.shelfTarget = target.value; });
    const need = () => { if (!s.shelfPicked.size) throw new TypeError('Сначала отметьте записи галочкой'); return [...s.shelfPicked]; };
    const back = (ids, worldId, done) => attempt(async () => {
      enc().apply(current => {
        let next = archiveEntries(current, ids, false).data;
        // the ones above go first, so what sits inside them goes along
        for (const id of [...ids].sort((a, b) => pathOf(next, a).length - pathOf(next, b).length)) {
          const entry = next.entries.find(item => item.id === id);
          if (worldId && entry && entry.worldId !== worldId) next = moveEntries(next, id, worldId, { withInside: true }).data;
        }
        return next;
      });
      s.shelfPicked = new Set();
      ctx.render();
    }, done);
    const rows = away.map(entry => {
      const kept = settings.keep.includes(entry.id);
      const due = dueOf(settings, entry.id);
      const world = worldOf(entry.worldId);
      const armed = s.armed === entry.id;
      const tick = element('input', { type: 'checkbox', checked: s.shelfPicked.has(entry.id), 'aria-label': `Отметить: ${entry.name}` });
      tick.addEventListener('change', () => { if (tick.checked) s.shelfPicked.add(entry.id); else s.shelfPicked.delete(entry.id); ctx.render(); });
      return element('div', { className: 'ke-awrow' }, [
        tick,
        element('strong', { text: entry.name }),
        element('span', { className: 'muted ku-small', text: `${TYPE_LABELS[entry.type] ?? entry.type} · мир «${world?.name ?? '?'}»${world?.archived ? ' (тоже в Архиве)' : ''}${kept ? ' · не удалять' : due ? ` · уйдёт ${new Date(due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}` : ''}` }),
        element('span', { className: 'ku-push' }),
        button('Вернуть', 'btn small primary', () => back([entry.id], '', `«${entry.name}» снова в мире «${world?.name ?? '?'}»`), 'Вернуть в свой мир вместе с вложенными'),
        button(kept ? '✓ Не удалять' : 'Не удалять', `btn small${kept ? ' primary' : ''}`, () => attempt(async () => { await invoke('onArchiveKeep', { ids: [entry.id], keep: !kept }); ctx.render(); })),
        button(armed ? 'Точно удалить?' : 'Удалить', 'btn small danger', () => {
          if (!armed) { s.armed = entry.id; ctx.render(); return; }
          s.armed = '';
          attempt(async () => { await dropEntries([entry.id]); ctx.render(); }, `«${entry.name}» удалена насовсем`);
        }, 'Стереть запись насовсем, вместе с картинкой'),
      ]);
    });
    const armedAll = s.armed === '__shelf';
    return element('div', { className: 'ke-wlist' }, [
      element('div', { className: 'ke-parch ke-pickbar on' }, [
        element('strong', { text: `Отмечено: ${s.shelfPicked.size}` }),
        button('Все', 'btn small', () => { s.shelfPicked = new Set(away.map(entry => entry.id)); ctx.render(); }),
        button('Снять отметки', 'btn small', () => { s.shelfPicked = new Set(); s.armed = ''; ctx.render(); }),
        target,
        button('Вернуть отмеченные', 'btn small primary', () => back([...s.shelfPicked], s.shelfTarget, 'Отмеченные записи вернулись'), 'Вернуть отмеченные в их миры или в выбранный'),
        button('Не удалять', 'btn small', () => attempt(async () => { await invoke('onArchiveKeep', { ids: need(), keep: true }); ctx.render(); }, 'Эти записи по сроку не удалятся')),
        button(armedAll ? `Точно удалить записей: ${s.shelfPicked.size}?` : 'Удалить отмеченные', 'btn small danger', () => {
          if (!s.shelfPicked.size) { setStatus('Сначала отметьте записи галочкой.', true); return; }
          if (!armedAll) { s.armed = '__shelf'; ctx.render(); return; }
          s.armed = '';
          attempt(async () => { await dropEntries([...s.shelfPicked]); s.shelfPicked = new Set(); ctx.render(); }, 'Отмеченные записи удалены насовсем');
        }),
      ]),
      ...rows,
    ]);
  }

  function renderArchive(data) {
    const kind = s.archive;
    if (kind !== 'worlds' && kind !== 'entries') people.open('', kind);
    const settings = normalizeArchive(ctx.snapshot.archive);
    const days = element('input', { type: 'number', min: 0, max: DAYS_MAX, value: String(settings.days), 'aria-label': 'Через сколько дней удалять из Архива', className: 'ke-archdays' });
    days.addEventListener('change', () => attempt(async () => { await invoke('onArchiveSettings', { days: Number(days.value) }); ctx.render(); }, Number(days.value) > 0 ? 'Срок Архива сохранён: за 3 дня до удаления придёт напоминание' : 'Из Архива само ничего не удаляется'));
    const time = element('input', { type: 'time', value: settings.time, 'aria-label': 'Во сколько напоминать', disabled: !settings.days });
    time.addEventListener('change', () => attempt(async () => { await invoke('onArchiveSettings', { time: time.value }); ctx.render(); }, 'Час напоминания сохранён'));
    const away = data.worlds.filter(world => world.archived);
    const tab = (id, label) => button(`${label} · ${people.count('', id, data)}`, `btn small${kind === id ? ' primary' : ''}`, () => { s.archive = id; ctx.render(); });
    return element('div', { className: 'ke-worlds ke-archive' }, [
      element('div', { className: 'ke-toolbar' }, [
        button('← Все миры', 'btn small', () => { s.archive = ''; ctx.render(); }, 'Галерея миров'),
        element('strong', { className: 'ke-wname', text: 'Архив' }),
        tab('characters', PEOPLE.characters), tab('personas', PEOPLE.personas),
        button(`Записи · ${archivedEntries(data).length}`, `btn small${kind === 'entries' ? ' primary' : ''}`, () => { s.archive = 'entries'; ctx.render(); }, 'Записи, убранные в Архив: локации, предметы, рода и остальное'),
        button(`Миры · ${away.length}`, `btn small${kind === 'worlds' ? ' primary' : ''}`, () => { s.archive = 'worlds'; ctx.render(); }, 'Миры, убранные в Архив'),
        element('span', { className: 'ku-push' }),
        button('Настройки персон таверны', 'btn small', () => ctx.openNativePersonas?.(), 'Родная панель таверны: бэкап и восстановление, место описания в запросе, лорбук персоны'),
      ]),
      element('div', { className: 'ke-parch ke-archrule' }, [
        element('span', { text: 'Удалять из Архива через' }), days, element('span', { text: 'дней (0 — никогда)' }),
        element('span', { text: 'Напоминать в' }), time,
      ]),
      element('p', { className: 'muted ku-small keep', text: settings.days ? 'За 3 дня до удаления всплывёт список. Пока напоминание не показано и после него не прошло 3 дня, ничего не удаляется. «Не удалять» оставляет вещь навсегда.' : 'Здесь лежат персонажи и персоны без мира, убранные записи и миры. Сейчас из Архива само ничего не удаляется.' }),
      kind === 'worlds' ? renderArchivedWorlds(data, away, settings) : kind === 'entries' ? renderArchivedEntries(data, settings) : people.render(data, { id: '', name: 'Архив', archive: true }),
    ]);
  }

  /** The state of «this card is open»: the side menu follows its category and unfolds the places above it (no redraw here). */
  function focusEntry(id) {
    const data = enc().data;
    const entry = data.entries.find(item => item.id === id);
    if (!entry || entry.archived) return false;
    if (s.openId !== id) { s.cardTab = 'sections'; s.addInside = ''; }
    s.archive = ''; s.mapOpen = false; s.showAu = false; s.people = ''; s.worldId = entry.worldId; s.group = groupOf(entry.type); s.openId = id; s.sectionId = ''; s.query = '';
    for (const step of pathOf(data, id).slice(0, -1)) s.treeOpen.add(step.id);
    return true;
  }

  /** Open a card: from a list, the tree, a chip, a tile inside another card. */
  function openEntry(id) {
    if (s.mapOpen && peekCard(id)) return; // over the map a card opens in a window of its own, the map stays
    if (!focusEntry(id)) return;
    ctx.nextScroll?.(0);
    ctx.render();
  }

  /** The card in a window over the map. False when the map of its world is not what is shown. */
  function peekCard(id) {
    const entry = enc().data.entries.find(item => item.id === id);
    if (!s.mapOpen || !entry || entry.archived || entry.worldId !== s.worldId) return false;
    if (s.openId !== id) { s.cardTab = 'sections'; s.addInside = ''; s.sectionId = ''; }
    s.group = groupOf(entry.type); s.openId = id;
    ctx.render();
    return true;
  }
  ctx.peekCard = peekCard;

  function renderPeek(data) {
    const close = () => { s.openId = ''; ctx.render(); };
    const box = element('div', { className: 'ke-side ke-peek-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Открытая запись', tabIndex: -1 }, [renderCard(data)]);
    const back = element('div', { className: 'ke-peek' }, [box]);
    // only a press that both starts and ends beside the window closes it: a text selected inside may be let go outside
    let beside = false;
    back.addEventListener('pointerdown', event => { beside = event.target === back; });
    back.addEventListener('click', event => { if (beside && event.target === back) close(); });
    back.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    return back;
  }

  /** A pin of the bar: that category of the world of the chat, or the gallery of worlds (the category waits there). */
  function goToPlace(place) {
    const people = place.group === 'cards';
    s.archive = ''; s.mapOpen = false; s.showAu = false; s.people = people && place.worldId ? place.type : ''; s.worldId = place.worldId; if (place.group === 'map') s.mapOpen = Boolean(place.worldId); else if (!people) { const [type, resKind = ''] = place.type.split(':'); s.group = place.group; s.type = type; s.resKind = resKind; } s.openId = ''; s.query = ''; s.shown = PAGE; s.renaming = false; s.picking = false; s.picked = new Set();
    if (place.cardId) showCard(place.cardId);
  }

  /** The card of a person: on the shelf of her world, or of the Archive. False when there is no such card. */
  function showCard(cardId) {
    const card = (ctx.snapshot.locationLibrary?.characters ?? []).find(item => item.id === cardId);
    if (!card) return false;
    const kind = card.persona ? 'personas' : 'characters';
    const worldId = card.worldId && enc().data.worlds.some(world => world.id === card.worldId) ? card.worldId : '';
    Object.assign(s, { worldId, people: worldId ? kind : '', mapOpen: false, showAu: false, archive: worldId ? '' : kind, openId: '', picking: false });
    people.open(worldId, kind);
    people.state.openId = card.id;
    return true;
  }

  /** A person of «Библиотека персонажей»: that window, on that card. */
  function openCharacter(cardId) {
    if (!cardId) return;
    const card = (ctx.snapshot.locationLibrary?.characters ?? []).find(item => item.id === cardId);
    if (card?.worldId && enc().data.worlds.some(world => world.id === card.worldId)) {
      const kind = card.persona ? 'personas' : 'characters';
      Object.assign(s, { worldId: card.worldId, people: kind, mapOpen: false, showAu: false, archive: '', openId: '', picking: false });
      people.open(card.worldId, kind);
      people.state.openId = card.id;
      ctx.render();
      return;
    }
    // a card of no world lies in the Archive
    if (showCard(cardId)) ctx.render();
    else setStatus('Этой карточки больше нет.', true);
  }

  /** A card asked for from another page (a birthday in the calendar, a hero of the chat): the encyclopedia opens on it. */
  ctx.openCardInWorlds = cardId => {
    const card = (ctx.snapshot.locationLibrary?.characters ?? []).find(item => item.id === cardId);
    enc()?.requestPlace?.({ group: 'cards', type: card?.persona ? 'personas' : 'characters', cardId: cardId ?? '' });
    if (ctx.options?.onOpenTab) ctx.options.onOpenTab('encyclopedia'); else ctx.setTab?.('encyclopedia');
    enc()?.refresh?.();
  };

  // ---- Header and toolbar ----------------------------------------------------------------

  /** The name of the world under the ornament: a double click turns it into a field, a click aside keeps what was typed. */
  function worldName(world) {
    if (!s.renaming) {
      const name = element('button', { type: 'button', className: 'ke-wname', text: world.name, title: 'Двойной клик — переименовать мир' });
      const start = () => { s.renaming = true; s.renameDraft = world.name; ctx.render(); };
      name.addEventListener('dblclick', start);
      // from the keyboard (Enter, Space) one press is enough
      name.addEventListener('click', event => { if (event.detail === 0) start(); });
      return name;
    }
    const field = element('input', { type: 'text', className: 'ke-world', value: s.renameDraft ?? world.name, maxLength: 120, 'aria-label': 'Новое название мира' });
    let outside = null;
    let root = null;
    const stop = () => { s.renaming = false; if (outside) root?.removeEventListener('pointerdown', outside, true); };
    const save = () => {
      if (!s.renaming) return;
      const value = field.value.trim();
      stop();
      if (!value || value === world.name) { ctx.render(); return; }
      attempt(async () => { enc().apply(current => updateWorld(current, world.id, { name: value })); ctx.render(); }, 'Мир переименован');
    };
    field.addEventListener('input', () => { s.renameDraft = field.value; });
    field.addEventListener('keydown', event => { if (event.key === 'Enter') save(); else if (event.key === 'Escape') { event.stopPropagation(); stop(); ctx.render(); } });
    // a redraw drops the field too: only a field that is still on the page has really been left
    field.addEventListener('blur', () => setTimeout(() => { if (field.isConnected) save(); }, 0));
    setTimeout(() => {
      if (!field.isConnected) return;
      root = field.getRootNode();
      // the header holds the press for dragging the window, so the field would not be left by itself
      outside = event => { if (!field.isConnected) root.removeEventListener('pointerdown', outside, true); else if (event.composedPath()[0] !== field) save(); };
      root.addEventListener('pointerdown', outside, true);
      field.focus();
      field.select();
    }, 0);
    return field;
  }

  /** What stands in the header of the window: the name of the open world and the passport. */
  function headerExtras() {
    const api = enc();
    if (!api || api.status !== 'ready' && !api.data) return {};
    const world = s.worldId && !s.everywhere && !s.tagManager ? api.data?.worlds.find(item => item.id === s.worldId) : null;
    if (!world) return { tools: [] };
    const narrator = worldNarrator(world);
    const middle = element('div', { className: 'ke-whead' }, [
      worldName(world),
      narrator
        ? element('span', { className: 'ke-wnarr', text: `Включается сам в чате с «${api.narrators().find(item => item.id === narrator)?.name ?? narrator}»`, title: 'Нарратор мира меняется в галерее миров (✎ на плитке)' })
        : element('span', { className: 'ke-swrow', title: 'У мира нет одного нарратора: выберите его в галерее миров (✎ на плитке), и мир будет включаться сам' }, [toggle(worldIsOn(api.selection(), world), `Мир «${world.name}» в этом чате`, on => attempt(async () => { await api.switchWorld(world.id, on); ctx.render(); })), 'В этом чате']),
    ]);
    const passport = button('', `icon ke-passbtn${s.showAu ? ' on' : ''}`, () => {
      // a second press goes back to where the reader was
      if (s.showAu) { s.showAu = false; s.people = s.beforePassport ?? ''; if (s.people) people.open(world.id, s.people); } else { s.beforePassport = s.people; s.showAu = true; s.people = ''; }
      s.mapOpen = false; s.openId = ''; ctx.render();
    }, 'Паспорт мира: что за мир, план его создания, очередь и АУ');
    passport.append(icon('passport'));
    passport.setAttribute('aria-pressed', String(s.showAu));
    const tagLists = button('', 'icon', openTags, 'Теги: списки тегов каждой подкатегории, создать и удалить');
    tagLists.append(icon('hash'));
    // a world that got a lorebook has its notebook: every entry as it was written, in a panel at the side
    const notes = world.notebook?.notes?.length
      ? button('', `icon ke-passbtn${s.notebookOpen ? ' on' : ''}`, () => { s.notebookOpen = !s.notebookOpen; ctx.render(); }, 'Блокнот: все записи загруженного лорбука, перенесённые приглушены')
      : null;
    if (notes) { notes.append(icon('notebook')); notes.setAttribute('aria-pressed', String(Boolean(s.notebookOpen))); }
    return { middle, tools: [...(notes ? [notes] : []), tagLists, passport] };
  }
  if (ctx.headerExtras) ctx.headerExtras.encyclopedia = headerExtras;

  /** A small square button with a drawing; its title is its name. */
  function iconButton(name, title, onClick) {
    const node = button('', 'btn small ke-tool', onClick, title);
    node.append(icon(name));
    return node;
  }

  const openTags = () => { s.tagManager = true; s.openId = ''; s.tagState.armed = ''; s.tagState.query = ''; ctx.render(); };
  const openSearch = scope => { s.everywhere = true; s.openId = ''; s.allQuery = ''; s.searchScope = scope; ctx.render(); };
  const searchTool = scope => iconButton('search', 'Поиск: по всей энциклопедии, миру, категории или подкатегории', () => openSearch(scope));
  // the gallery of worlds has no header tools of a world and no pinned row: both stand above the tiles there
  const toolsOfSearch = scope => [iconButton('hash', 'Теги: списки тегов каждой подкатегории, создать и удалить', openTags), searchTool(scope)];

  function renderToolbar(data) {
    const world = data.worlds.find(item => item.id === s.worldId);
    // the buttons stand above the list, but they are made first: the pane has to know the tab already, or they are the previous tab's
    if (s.people) people.open(world.id, s.people);
    const adding = s.showAu || s.mapOpen ? [] : s.people ? people.addButtons(world) : [button('＋ Запись', 'btn primary', addNew, 'Новая запись в этой категории')];
    return element('div', { className: 'ke-toolbar' }, [
      button('← Все миры', 'btn small', () => { s.worldId = ''; s.openId = ''; s.renaming = false; ctx.render(); }, 'Галерея миров'),
      // the lists have the lens in their pinned row; the passport and the map have no such row
      ...(s.showAu || s.mapOpen ? [searchTool('world')] : []),
      ...renderTranslateAll(data),
      element('span', { className: 'ku-push' }),
      ...(s.showAu || s.mapOpen ? [] : [button('📚 Лорбук', 'btn small', () => { s.lorebook = true; s.openId = ''; ctx.render(); }, 'Загрузить лорбук из классической таверны в этот мир: записи сами разложатся по категориям')]),
      ...adding,
    ]);
  }

  /** The type a new card starts with: the type chosen on the left, otherwise the first type of the category. */
  function typeForNew() {
    if (s.type !== 'all' && ENTRY_GROUPS[s.group]?.includes(s.type)) return s.type;
    return ENTRY_GROUPS[s.group][0];
  }

  function addNew() {
    attempt(async () => {
      const type = typeForNew();
      const fields = type === 'resource' && s.type === 'resource' && s.resKind && s.resKind !== 'none' ? { [RESOURCE_FIELD]: [s.resKind] } : {};
      const result = enc().apply(data => addEntry(data, { worldId: s.worldId, type, name: 'Новая запись', fields, sections: [{ kind: 'essence' }, ...templateSections(type)] }));
      openEntry(result.entry.id);
    });
  }

  // ---- Gallery -------------------------------------------------------------------------------

  /** Everything of the open category (and sub-category). */
  const typeEntries = data => data.entries.filter(entry => entry.worldId === s.worldId && groupOf(entry.type) === s.group && (s.type === 'all' || entry.type === s.type));
  // inside «Ресурсы» one section may be chosen; '' — all of them, 'none' — the cards that have no section yet
  const inKind = entry => !s.resKind || (s.resKind === 'none' ? !resourceKinds(entry).length : resourceKinds(entry).includes(s.resKind));
  const categoryEntries = data => (s.type === 'resource' ? typeEntries(data).filter(inKind) : typeEntries(data));

  /** «Разделы ресурса» on its card: any number of them. */
  function resourceKindField(entry) {
    const chosen = new Set(resourceKinds(entry));
    return element('div', { className: 'ke-field ke-reskindfield' }, [element('span', { className: 'ke-lbl', text: 'Разделы ресурса' }),
      element('div', { className: 'ke-reskinds', role: 'group', 'aria-label': 'Разделы ресурса' }, RESOURCE_KINDS.map(kind => {
        const on = chosen.has(kind.id);
        const node = element('button', { type: 'button', className: `ke-reskind${on ? ' on' : ''}`, 'aria-pressed': String(on), title: kind.hint, text: kind.label });
        node.addEventListener('click', () => attempt(async () => {
          const now = enc().data.entries.find(item => item.id === entry.id);
          const next = new Set(resourceKinds(now));
          if (next.has(kind.id)) next.delete(kind.id); else next.add(kind.id);
          const fields = { ...now.fields };
          if (next.size) fields[RESOURCE_FIELD] = [...next]; else delete fields[RESOURCE_FIELD];
          change(entry.id, { fields });
        }));
        return node;
      }))]);
  }
  const filtering = () => Boolean(s.query.trim() || s.tags.size);

  /**
   * The cards of `pool` by meaning. → { found } when it is known, { note } while it is being counted or when it failed.
   * The model is asked a little after the typing stops; `redraw` is called when the answer is in.
   */
  function senseSearch(pool, query, redraw) {
    const texts = pool.map(item => senseText(item));
    const key = `${query.trim()}|${texts.length}|${texts.reduce((sum, text) => sum + text.length, 0)}|${pool[0]?.id ?? ''}`;
    if (s.sense?.key === key) {
      if (s.sense.scores) return { found: rankBySense(pool, s.sense.scores, query) };
      return { note: s.sense.error || 'Ищу по смыслу… первый раз это дольше: записи читает модель поиска.' };
    }
    clearTimeout(s.senseTimer);
    const asked = { key };
    s.sense = asked;
    s.senseTimer = setTimeout(async () => {
      try {
        asked.scores = await invoke('onSenseSearch', { query: query.trim(), texts });
        if (!Array.isArray(asked.scores)) throw new Error('Поиск по смыслу не ответил.');
      } catch (error) { asked.scores = null; asked.error = error?.message || 'Поиск по смыслу не ответил.'; }
      if (s.sense === asked) redraw();
    }, 700);
    return { note: 'Ищу по смыслу…' };
  }

  const senseButton = changed => button('≈ По смыслу', `btn small${s.byMeaning ? ' primary' : ''}`, () => { s.byMeaning = !s.byMeaning; s.sense = null; changed(); }, 'Искать не по словам, а по смыслу: «зверь, который много спит» найдёт нужную запись. Нужен включённый смысловой поиск (Настройки → Модели и API)');

  function visibleEntries(data) {
    return findCards(categoryEntries(data), s.query, s.tags).map(found => found.item);
  }

  /**
   * The tree of the records of the category: «Все записи» on top (the whole list), then every record with what sits inside it (a click opens that very record).
   * A clan holds its people (the cards of «Библиотека персонажей»): a click on one leads there.
   */
  function renderTree(data) {
    const entries = entriesOfWorld(data, s.worldId).filter(entry => groupOf(entry.type) === s.group);
    if (!entries.length) return null;
    const ids = new Set(entries.map(entry => entry.id));
    const kids = new Map();
    for (const entry of entries) {
      const parent = entry.parentId && ids.has(entry.parentId) ? entry.parentId : '';
      if (!kids.has(parent)) kids.set(parent, []);
      kids.get(parent).push(entry);
    }
    const characters = new Map((ctx.snapshot.locationLibrary?.characters ?? []).map(card => [card.id, card]));
    const peopleOf = entry => (MEMBER_TYPES.includes(entry.type) ? membersOf(data, entry.id) : []);
    const tree = element('nav', { className: 'ke-tree', 'aria-label': `Записи: ${GROUP_LABELS[s.group]}` });
    const arrowFor = (id, below, what) => {
      const open = s.treeOpen.has(id);
      const arrow = below
        ? element('button', { type: 'button', className: `ke-fold${open ? ' open' : ''}`, title: open ? 'Свернуть' : `Развернуть: ${what} ${below}`, 'aria-expanded': String(open), text: open ? '▾' : '▸' })
        : element('span', { className: 'ke-fold none' });
      arrow.addEventListener('click', event => { event.stopPropagation(); if (s.treeOpen.has(id)) s.treeOpen.delete(id); else s.treeOpen.add(id); ctx.render(); });
      return arrow;
    };
    const row = (label, id, depth, below = 0, what = 'внутри') => {
      const node = element('button', { type: 'button', className: `ke-node${(id === '' ? !s.openId : s.openId === id) ? ' on' : ''}`, title: label }, [element('span', { text: label })]);
      node.addEventListener('click', () => { if (id === '') { s.openId = ''; s.type = 'all'; s.shown = PAGE; ctx.render(); } else openEntry(id); });
      const line = element('div', { className: 'ke-noderow', style: { paddingLeft: `${4 + Math.max(0, depth - 1) * 12}px` } }, [id === '' ? element('span', { className: 'ke-fold none' }) : arrowFor(id, below, what), node]);
      if (below && !s.treeOpen.has(id)) line.append(element('span', { className: 'ke-foldn', text: String(below), title: `Внутри: ${below}` }));
      return line;
    };
    const person = (member, depth) => {
      const card = member.cardId ? characters.get(member.cardId) : null;
      const label = card?.name ?? member.name ?? 'Карточка удалена';
      const node = element('button', { type: 'button', className: 'ke-node ke-person', title: member.cardId && card ? 'Открыть в «Библиотеке персонажей»' : label }, [element('span', { text: `👤 ${label}` })]);
      node.addEventListener('click', () => { if (member.cardId && card) openCharacter(member.cardId); else setStatus(member.cardId ? 'Этой карточки персонажа больше нет.' : 'У этого члена рода нет карточки: её можно написать в «Библиотеке персонажей».', !card && Boolean(member.cardId)); });
      return element('div', { className: 'ke-noderow', style: { paddingLeft: `${4 + Math.max(0, depth - 1) * 12}px` } }, [element('span', { className: 'ke-fold none' }), node]);
    };
    tree.append(row('Все записи', '', 0));
    let drawn = 0;
    const walk = (parent, depth) => {
      for (const entry of (kids.get(parent) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'ru'))) {
        if (drawn++ > 400) return; // a huge tree stays usable; the search finds the rest
        const inner = kids.get(entry.id) ?? [];
        const people = peopleOf(entry);
        tree.append(row(entry.name, entry.id, depth, inner.length + people.length, people.length && !inner.length ? 'людей' : 'внутри'));
        if (s.treeOpen.has(entry.id)) {
          walk(entry.id, depth + 1);
          for (const member of people) tree.append(person(member, depth + 1));
        }
      }
    };
    walk('', 1);
    return tree;
  }

  /** The tree beside the list, when it is asked for (the button «Дерево»): a card is reached from it without going through its mothers. */
  function withTree(data, content) {
    const tree = s.showTree ? renderTree(data) : null;
    return element('div', { className: `ke-split${tree ? '' : ' flat'}` }, [...(tree ? [tree] : []), content]);
  }

  /**
   * What the list shows, as blocks. The mothers of the category are the records that lie in no record of this list.
   * Closed: one block of the mothers. «Показать вложенные»: a block for every mother that holds something (she first, then all that
   * lies in her), and one block of those that hold nothing. A search shows every found record.
   * → { blocks: [{ title, items }], mothers, more }
   */
  function blocksOf(list) {
    if (filtering()) return { blocks: [{ title: '', items: list.slice(0, s.shown) }], mothers: list.length, more: Math.max(0, list.length - s.shown) };
    const ids = new Set(list.map(entry => entry.id));
    const kids = new Map();
    for (const entry of list) if (entry.parentId && ids.has(entry.parentId)) (kids.get(entry.parentId) ?? kids.set(entry.parentId, []).get(entry.parentId)).push(entry);
    const mothers = list.filter(entry => !entry.parentId || !ids.has(entry.parentId));
    const shown = mothers.slice(0, s.shown);
    const more = Math.max(0, mothers.length - s.shown);
    if (!s.nested) return { blocks: [{ title: '', items: shown }], mothers: mothers.length, more };
    const inside = (entry, seen) => (kids.get(entry.id) ?? []).flatMap(kid => (seen.has(kid.id) ? [] : [kid, ...inside(kid, seen.add(kid.id))]));
    const blocks = [];
    const single = [];
    for (const mother of shown) {
      const below = inside(mother, new Set([mother.id]));
      if (below.length) blocks.push({ title: mother.name, items: [mother, ...below] });
      else single.push(mother);
    }
    if (single.length) blocks.push({ title: blocks.length ? 'Без вложенных' : '', items: single });
    return { blocks, mothers: mothers.length, more };
  }

  function renderTile(data, entry, selection, world) {
    const holder = offHolder(data, selection, entry);
    const on = !holder && entryIsOn(selection, entry, world);
    const picture = pickPicture(entry);
    const cover = element('div', { className: 'ke-cover' }, [
      ...(entry.image ? [element('img', { src: imageUrl(entry.image), alt: '', loading: 'lazy', draggable: false })] : [defaultPicture(pictureKey(entry))]),
      element('span', { className: 'ke-pick' }, [button('', 'ke-ib', picture.open, 'Поставить картинку'), picture.input]),
      entrySwitch(entry, on, holder),
    ]);
    cover.querySelector('.ke-ib')?.append(icon('image'));
    const ticked = s.picking && s.picked.has(entry.id);
    if (s.picking) cover.append(element('span', { className: `ke-chk${ticked ? ' on' : ''}`, 'aria-hidden': 'true', text: ticked ? '✓' : '' }));
    const body = element('button', { type: 'button', className: 'ke-tb', title: entry.name }, [
      element('span', { className: 'ke-nm', text: entry.name }),
      element('span', { className: 'ke-badge', text: TYPE_LABELS[entry.type] }),
      ...(entry.kinOf ? [element('span', { className: 'ke-badge', title: 'Разновидность этого вида', text: `↳ ${data.entries.find(item => item.id === entry.kinOf)?.name ?? '?'}` })] : []),
      element('span', { className: 'ke-ft', text: `${tokensText(entryTokens(entry))}${entry.lang === 'en' ? ' · English' : ''}` }),
      ...(leftBehind(entry).length ? [element('span', { className: 'ke-badge ke-ru', title: `Не переведены: ${leftBehind(entry).map(sectionName).join(', ')}`, text: `⚠ не переведено: ${leftBehind(entry).length}` })] : []),
    ]);
    body.addEventListener('click', () => {
      if (s.picking) { if (s.picked.has(entry.id)) s.picked.delete(entry.id); else s.picked.add(entry.id); ctx.render(); return; }
      openEntry(entry.id);
    });
    const holds = childrenOf(data, entry.id).length;
    if (holds) cover.append(element('span', { className: 'ke-holds', text: `внутри: ${holds}` }));
    return element('div', { className: `ke-tile${on ? '' : ' off'}${ticked ? ' picked' : ''}${s.openId === entry.id ? ' open' : ''}` }, [cover, body]);
  }

  /** A record as a row of the list: a tick (in choosing mode), the name, the type, the essence, the switch of the chat. */
  function renderRow(data, entry, selection, world) {
    const holder = offHolder(data, selection, entry);
    const on = !holder && entryIsOn(selection, entry, world);
    const ticked = s.picking && s.picked.has(entry.id);
    const open = element('button', { type: 'button', className: 'ke-link', text: entry.name, title: 'Открыть запись' });
    open.addEventListener('click', () => { if (s.picking) { if (s.picked.has(entry.id)) s.picked.delete(entry.id); else s.picked.add(entry.id); ctx.render(); return; } openEntry(entry.id); });
    const box = element('input', { type: 'checkbox', checked: ticked, 'aria-label': `Отметить: ${entry.name}`, className: 'ke-wtick static' });
    box.addEventListener('change', () => { if (box.checked) s.picked.add(entry.id); else s.picked.delete(entry.id); ctx.render(); });
    return element('div', { className: `ke-erow${on ? '' : ' off'}${ticked ? ' picked' : ''}${s.openId === entry.id ? ' open' : ''}` }, [
      ...(s.picking ? [box] : [element('span')]),
      open,
      element('span', { className: `ke-badge${leftBehind(entry).length ? ' ke-ru' : ''}`, title: leftBehind(entry).length ? `Не переведены: ${leftBehind(entry).map(sectionName).join(', ')}` : '', text: `${leftBehind(entry).length ? '⚠ ' : ''}${TYPE_LABELS[entry.type]}` }),
      entrySwitch(entry, on, holder),
    ]);
  }


  let listHost = null;
  let headHost = null; // the part of the pinned bar the list fills
  function renderList(data) {
    if (!listHost) return;
    const world = data.worlds.find(item => item.id === s.worldId);
    const selection = enc().selection();
    const byMeaning = s.byMeaning && s.query.trim();
    const sense = byMeaning ? senseSearch(findCards(categoryEntries(data), '', s.tags).map(found => found.item), s.query, () => renderList(data)) : null;
    const list = byMeaning ? (sense.found ?? []).map(found => found.item) : visibleEntries(data);
    // by meaning the order is the answer: one flat list, the closest first
    const { blocks, mothers, more } = byMeaning ? { blocks: [{ title: '', items: list }], mothers: list.length, more: 0 } : blocksOf(list);
    s.order = [...new Set(blocks.flatMap(block => block.items.map(entry => entry.id)))];
    const drawn = block => (s.listMode === 'list'
      ? element('div', { className: 'ke-rowlist' }, block.items.map(entry => renderRow(data, entry, selection, world)))
      : element('div', { className: 'ke-grid' }, block.items.map(entry => renderTile(data, entry, selection, world))));
    const grid = element('div', { className: 'ke-blocks' }, blocks.map(block => element('div', { className: `ke-block${block.title ? ' named' : ''}` }, [
      ...(block.title ? [element('div', { className: 'ke-blockname', text: block.title })] : []),
      drawn(block),
    ])));
    const holdsAny = !filtering() && list.some(entry => entry.parentId && list.some(other => other.id === entry.parentId));
    const nestedButton = iconButton(s.nested ? 'eye' : 'eyeoff', s.nested ? 'Скрыть вложенные: сейчас они показаны' : 'Показать вложенные: то, что лежит внутри записей, каждая со своим блоком', () => { s.nested = !s.nested; s.shown = PAGE; ctx.render(); });
    if (s.nested) nestedButton.classList.add('primary');
    const treeButton = button('Дерево', `btn small${s.showTree ? ' primary' : ''}`, () => { s.showTree = !s.showTree; ctx.render(); }, 'Дерево записей категории слева от списка');
    const modes = element('span', { className: 'ke-modes' }, [
      button('▦', `btn small${s.listMode === 'grid' ? ' primary' : ''}`, () => { s.listMode = 'grid'; ctx.render(); }, 'Галерея: плитки с картинками'),
      button('☰', `btn small${s.listMode === 'list' ? ' primary' : ''}`, () => { s.listMode = 'list'; ctx.render(); }, 'Список: строки, компактнее и удобно отмечать'),
    ]);
    const nodes = [grid];
    const pickBar = renderPickBar(data, list);
    const tags = tagPanel(categoryEntries(data), s.tags, () => { s.shown = PAGE; renderList(data); });
    const head = element('div', { className: 'ke-listhead' }, [...(s.picking ? [pickBar] : []), element('span', { className: 'ku-push' }), ...(pickBar && !s.picking ? [pickBar] : []), ...(holdsAny ? [nestedButton] : []), treeButton, searchTool('world'), tags.button, modes]);
    if (headHost) headHost.replaceChildren(head, ...(tags.panel ? [tags.panel] : []));
    const leftPanel = renderLeftBehind(data);
    if (leftPanel) nodes.unshift(leftPanel);
    const gridAt = nodes.indexOf(grid);
    if (!list.length) nodes[gridAt] = element('div', { className: 'ke-empty', text: sense?.note ? sense.note : filtering() ? 'В этой категории ничего не нашлось. Поиск (лупа над списком) ищет по всей энциклопедии.' : 'Здесь пока ничего нет. Кнопка «＋ Запись» наверху добавит первую.' });
    if (more) nodes.push(button(`Показать ещё (${more})`, 'btn', () => { s.shown += PAGE; ctx.render(); }));
    nodes.push(element('p', { className: 'muted ku-small keep', text: `${mothers < list.length && !s.nested ? `Показано записей верхнего уровня: ${mothers} из ${list.length}.` : `Записей: ${list.length}.`} Тумблер на плитке — участвует ли запись в этом чате.` }));
    listHost.replaceChildren(...nodes);
  }

  /** «Выбрать несколько»: tick the cards in the list and carry them to another world at once (the ones that hold others take them along when the box says so). */
  function renderPickBar(data, list) {
    const others = data.worlds.filter(world => world.id !== s.worldId && !world.archived);
    if (!s.picking) return element('div', { className: 'ke-pickbar' }, [iconButton('checkbox', 'Выбрать несколько: отметить записи и перенести их в другой мир или сменить им тип сразу', () => { s.picking = true; s.picked = new Set(); ctx.render(); })]);
    for (const id of [...s.picked]) if (!data.entries.some(entry => entry.id === id)) s.picked.delete(id);
    const target = element('select', { 'aria-label': 'В какой мир перенести отмеченные' }, [element('option', { value: '', text: '— выбрать мир —' }), ...others.map(world => element('option', { value: world.id, text: world.name }))]);
    const along = element('input', { type: 'checkbox', checked: true, 'aria-label': 'Вместе с тем, что внутри' });
    // the type of all the ticked cards at once (a card keeps its own sections, the ones the new type has that it lacks are added)
    const retype = element('select', { 'aria-label': 'Новый тип для отмеченных' }, [element('option', { value: '', text: '— сменить тип —' }), ...typeOptions('')]);
    const retypeGo = button('Сменить тип', 'btn small', () => attempt(async () => {
      if (!retype.value) throw new TypeError('Выберите новый тип');
      if (!s.picked.size) throw new TypeError('Сначала отметьте записи: клик по плитке');
      const ids = new Set(s.picked);
      const newType = retype.value;
      let changed = 0;
      enc().apply(current => {
        let next = current;
        for (const entry of current.entries) {
          if (!ids.has(entry.id) || entry.type === newType) continue;
          next = updateEntry(next, entry.id, { type: newType, sections: sectionsForType(entry.sections, newType) }).data;
          changed += 1;
        }
        return next;
      });
      s.picked = new Set();
      ctx.render();
      setStatus(`Тип сменён у записей: ${changed} (теперь «${TYPE_LABELS[newType]}»)`);
    }), 'Поставить всем отмеченным один тип: например, перевести карточки из «Другие правила мира» в «Магия» или «Религия»');
    const removeNow = button(s.armed === '__picked' ? `Точно удалить записей: ${s.picked.size}?` : 'Удалить отмеченные', 'btn small danger', () => {
      if (!s.picked.size) { setStatus('Сначала отметьте записи: клик по плитке или галочка в строке.', true); return; }
      if (s.armed !== '__picked') { s.armed = '__picked'; ctx.render(); return; }
      s.armed = '';
      attempt(async () => {
        const ids = [...s.picked];
        await dropEntries(ids);
        s.picked = new Set();
        ctx.render();
      }, 'Отмеченные записи удалены');
    }, 'Удалить отмеченные записи: то, что было внутри них, поднимется на уровень выше, ничего не пропадёт');
    const go = button('Перенести отмеченные', 'btn primary small', () => attempt(async () => {
      if (!target.value) throw new TypeError('Выберите мир, в который переносить');
      if (!s.picked.size) throw new TypeError('Сначала отметьте записи: клик по плитке');
      // the ones above go first, so what sits inside them goes along (or stays behind, as the box says) before it is asked for by itself
      const ids = [...s.picked].sort((a, b) => pathOf(data, a).length - pathOf(data, b).length);
      let moved = 0;
      enc().apply(current => {
        let next = current;
        for (const id of ids) {
          if (!next.entries.some(entry => entry.id === id)) continue;
          const result = moveEntries(next, id, target.value, { withInside: along.checked });
          next = result.data;
          moved += result.moved ?? 0;
        }
        return next;
      });
      if (s.nodeId && s.picked.has(s.nodeId)) s.nodeId = '';
      s.picked = new Set();
      s.shown = PAGE;
      ctx.render();
      setStatus(`Перенесено записей: ${moved} (в мир «${data.worlds.find(world => world.id === target.value)?.name ?? '?'}»)`);
    }));
    const copyPicked = button('Клонировать отмеченные', 'btn small', () => attempt(async () => {
      if (!target.value) throw new TypeError('Выберите мир, куда сделать копии');
      if (!s.picked.size) throw new TypeError('Сначала отметьте записи: клик по плитке');
      const result = copyEntries([...s.picked], [target.value], along.checked);
      s.picked = new Set();
      ctx.render();
      setStatus(`Копии сделаны: ${result.made} (в мир «${data.worlds.find(world => world.id === target.value)?.name ?? '?'}»)`);
    }), 'Отдельные копии в выбранном мире, оригиналы остаются здесь');
    const archivePicked = button('В Архив', 'btn small', () => attempt(async () => {
      if (!s.picked.size) throw new TypeError('Сначала отметьте записи: клик по плитке');
      const result = enc().apply(current => archiveEntries(current, [...s.picked], true, { withInside: along.checked }));
      s.picked = new Set();
      ctx.render();
      setStatus(`Убрано в Архив записей: ${result.count}. Вернуть можно в «Архив → Записи».`);
    }), 'Убрать отмеченные из мира, ничего не удаляя');
    const translatePicked = button('🌐 Перевести отмеченные', 'btn small', () => {
      if (!s.picked.size) { setStatus('Сначала отметьте записи: клик по плитке', true); return; }
      const ids = new Set([...s.picked].flatMap(id => (along.checked ? [...descendantsOf(data, id)] : [id])));
      translateMany([...ids]);
    }, 'Русский текст отмеченных записей заменится английским');
    translatePicked.disabled = Boolean(s.translating);
    return element('div', { className: 'ke-pickbar on' }, [
      element('strong', { text: `Отмечено: ${s.picked.size}` }),
      button(`Все в списке (${list.length})`, 'btn small', () => { s.picked = new Set(list.map(entry => entry.id)); ctx.render(); }, 'Отметить всё, что сейчас в списке (с учётом группы, типа и поиска)'),
      button('Снять отметки', 'btn small', () => { s.picked = new Set(); s.armed = ''; ctx.render(); }),
      retype, retypeGo,
      element('label', { className: 'ke-moveal' }, [along, 'вместе с вложенными']),
      ...(others.length ? [target, go, copyPicked] : []),
      translatePicked, archivePicked, removeNow,
      button('Готово', 'btn small', () => { s.picking = false; s.picked = new Set(); ctx.render(); }, 'Выйти из выбора'),
    ]);
  }

  /** «#» beside «Дерево»: opens the tags of the list; it stays lit while some tag is chosen. */
  function tagPanel(cards, picked, changed) {
    const filter = s.showTags || picked.size ? tagFilter(cards, picked, changed, { open: Boolean(s.showTags) }) : null;
    const node = iconButton('hash', 'Фильтр по тегам: щелчок мимо или Esc закрывает, выбранное остаётся', () => { s.showTags = !s.showTags; s.shown = PAGE; ctx.render(); });
    node.classList.add('ke-tagbtn');
    if (s.showTags || picked.size) node.classList.add('primary');
    node.setAttribute('aria-pressed', String(Boolean(s.showTags || picked.size)));
    const panel = filter ?? (s.showTags ? element('p', { className: 'muted ku-small ku-tagfilter', text: 'У записей этого списка тегов пока нет.' }) : null);
    if (panel && s.showTags) closeTagsOutside(panel, () => {
      s.showTags = false;
      if (picked.size) return;
      panel.remove();
      node.classList.remove('primary');
      node.setAttribute('aria-pressed', 'false');
    });
    return { button: node, panel };
  }

  const NAV_TILES = Object.freeze([
    { id: 'heroes', label: 'Герои', icon: 'people' },
    { id: 'place', icon: 'castle' }, { id: 'living', icon: 'leaf' }, { id: 'people', icon: 'dna' }, { id: 'society', icon: 'flag' },
    { id: 'things', icon: 'bag' }, { id: 'system', icon: 'globe' }, { id: 'history', icon: 'quillbook' },
    { id: 'map', label: 'Карта', icon: 'map' },
  ]);
  const HERO_LABELS = Object.freeze({ clan: 'Рода и семьи', companion: 'Компаньоны' });

  /** Which tile of the side menu the open page belongs to. */
  const openTile = () => (s.showAu ? '' : s.mapOpen ? 'map' : s.people || s.group === 'kin' ? 'heroes' : s.group);

  function goTo(changes) {
    Object.assign(s, { showAu: false, mapOpen: false, people: '', openId: '', resKind: '', shown: PAGE }, changes);
    ctx.render();
  }

  /** The sections of a tile: { label, count, on, open, pin }. Heroes are the cards of people, the clans and the companions. */
  function sectionsOf(tile, inWorld) {
    const plain = !s.showAu && !s.mapOpen;
    const ofType = (group, type, label) => ({
      label, count: inWorld.filter(entry => entry.type === type).length, on: plain && !s.people && s.group === group && s.type === type && !s.openId,
      open: () => goTo({ group, type }), pin: { group, type },
    });
    if (tile === 'heroes') {
      return [
        ...Object.entries(PEOPLE).map(([kind, label]) => ({ label, count: people.count(s.worldId, kind), on: plain && s.people === kind, open: () => goTo({ people: kind }), pin: { group: 'cards', type: kind } })),
        ...ENTRY_GROUPS.kin.map(type => ofType('kin', type, HERO_LABELS[type] ?? TYPE_LABELS[type])),
      ];
    }
    if (tile === 'things') {
      // the kinds of resources are sub-categories of «Вещи» themselves, all of them on show; a resource with no kind yet waits in «Прочие ресурсы»
      const resources = inWorld.filter(entry => entry.type === 'resource');
      const here = kind => plain && !s.people && s.group === 'things' && s.type === 'resource' && (s.resKind || '') === kind && !s.openId;
      const ofKind = (kind, label, count) => ({ label, count, on: here(kind), open: () => goTo({ group: 'things', type: 'resource', resKind: kind }), pin: { group: 'things', type: kind === 'none' ? 'resource' : `resource:${kind}` } });
      const bare = resources.filter(entry => !resourceKinds(entry).length).length;
      return [
        ofType('things', 'currency', TYPE_LABELS.currency), ofType('things', 'item', TYPE_LABELS.item),
        ...RESOURCE_KINDS.map(kind => ofKind(kind.id, kind.label, resources.filter(entry => resourceKinds(entry).includes(kind.id)).length)),
        ...(bare || here('none') ? [ofKind('none', 'Прочие ресурсы', bare)] : []),
      ];
    }
    return ENTRY_GROUPS[tile].length > 1 ? ENTRY_GROUPS[tile].map(type => ofType(tile, type, TYPE_LABELS[type])) : [];
  }

  /** The star of a section: filled — the section has its button on the bar of Zakulisie. */
  function starOf(pins, pin, name) {
    const pinned = pins.has(pinKey(pin));
    const star = button(pinned ? '★' : '☆', `ke-star${pinned ? ' on' : ''}`, () => attempt(async () => {
      const now = enc().pinSection(pin);
      ctx.render();
      setStatus(now ? `«${name}»: значок появился на панели кнопок Закулисья` : `«${name}»: значок убран с панели`);
    }), pinned ? `Открепить раздел «${name}»` : `Закрепить раздел «${name}»: значок на панели кнопок Закулисья`);
    star.setAttribute('aria-label', pinned ? `Открепить раздел «${name}»` : `Закрепить раздел «${name}»`);
    star.setAttribute('aria-pressed', String(pinned));
    return star;
  }

  /** The column of big tiles down the left; over a tile a cloud lists its sub-categories in words. */
  function renderNav(data) {
    const inWorld = entriesOfWorld(data, s.worldId);
    const pins = new Set(enc().pins().map(pinKey));
    const row = (label, count, on, onClick, { sub = false } = {}) => {
      const node = element('button', { type: 'button', className: `ke-navitem${sub ? ' sub' : ''}${on ? ' on' : ''}${count === 0 ? ' zero' : ''}`, title: label }, [
        element('span', { className: 'ke-navname', text: label }),
        ...(count != null ? [element('span', { className: 'ke-navn', text: String(count) })] : []),
      ]);
      node.addEventListener('click', onClick);
      return node;
    };
    const line = (item, pin, name) => element('div', { className: 'ke-navline' }, [item, ...(pin ? [starOf(pins, pin, name)] : [])]);
    const nav = element('nav', { className: 'ke-nav', 'aria-label': 'Категории энциклопедии' }, NAV_TILES.map(tile => {
      const label = tile.label ?? GROUP_LABELS[tile.id];
      const on = openTile() === tile.id;
      const sections = tile.id === 'map' ? [] : sectionsOf(tile.id, inWorld);
      const group = tile.id !== 'heroes' && tile.id !== 'map' ? tile.id : '';
      const open = () => {
        if (tile.id === 'map') goTo({ mapOpen: true });
        else if (tile.id === 'heroes') goTo({ people: 'characters' });
        else goTo({ group, type: 'all' });
      };
      const face = element('button', { type: 'button', className: `ke-rail${on ? ' on' : ''}`, 'aria-label': label, 'aria-current': on ? 'page' : 'false' }, [icon(tile.icon)]);
      face.addEventListener('click', open);
      const head = group
        ? line(row(label, inWorld.filter(entry => groupOf(entry.type) === group).length, on && s.type === 'all', open), { group, type: 'all' }, label)
        : tile.id === 'map' ? line(row(label, null, on, open), { group: 'map', type: 'all' }, label)
          : element('div', { className: 'ke-cloudhead', text: label });
      const cloud = element('div', { className: `ke-cloud${sections.length > 8 ? ' two' : ''}` }, [head, ...sections.map(section => line(row(section.label, section.count, section.on, section.open, { sub: Boolean(group) }), section.pin, section.label))]);
      return element('div', { className: 'ke-railitem', 'data-tile': tile.id }, [face, cloud]);
    }));
    return nav;
  }

  /** The sub-categories of the open category as small buttons, pinned above its list: names only (counts and stars are in the cloud). */
  function renderStrip(data) {
    const tile = openTile();
    if (!tile || tile === 'map') return null;
    const inWorld = entriesOfWorld(data, s.worldId);
    const sections = sectionsOf(tile, inWorld);
    if (!sections.length) return null;
    const square = section => {
      const node = element('button', { type: 'button', className: `ke-sub${section.on ? ' on' : ''}`, 'aria-pressed': String(section.on) }, [
        element('span', { className: 'ke-subname', text: section.label }),
      ]);
      node.addEventListener('click', section.open);
      return node;
    };
    const all = tile === 'heroes' ? [] : [{ label: 'Все', on: s.type === 'all' && !s.openId, open: () => goTo({ group: tile, type: 'all' }) }];
    return element('div', { className: 'ke-subs', role: 'group', 'aria-label': 'Подкатегории' }, [...all, ...sections].map(square));
  }

  function renderGallery(data) {
    if (s.openId && !data.entries.some(entry => entry.id === s.openId)) s.openId = '';
    const view = element('div', { className: 'ke-gallery' });
    listHost = element('div', { className: 'ke-listhost' });
    const list = withTree(data, listHost);
    renderList(data);
    if (!s.openId) { view.append(list); return view; }
    view.append(element('div', { className: `ke-pane${s.wide ? ' wide' : ''}` }, [list, element('aside', { className: 'ke-side', 'aria-label': 'Открытая запись' }, [renderCard(data)])]));
    return view;
  }

  /** The buttons of the side panel: the record before and after in the list, the whole width, close. */
  function renderSideNav(entry) {
    if (s.mapOpen) return element('span', { className: 'ke-sidenav' }, [button('✕ Закрыть', 'btn small', () => { s.openId = ''; ctx.render(); }, 'Закрыть карточку и вернуться к карте')]);
    const at = s.order.indexOf(entry.id);
    const step = (label, id, hint) => {
      const node = button(label, 'btn small', () => openEntry(id), hint);
      node.disabled = !id;
      return node;
    };
    return element('span', { className: 'ke-sidenav' }, [
      step('‹', at > 0 ? s.order[at - 1] : '', 'Предыдущая запись списка'),
      step('›', at >= 0 ? s.order[at + 1] ?? '' : '', 'Следующая запись списка'),
      button(s.wide ? '⇥' : '⇤', `btn small ke-widen${s.wide ? ' primary' : ''}`, () => { s.wide = !s.wide; ctx.render(); }, s.wide ? 'Вернуть список рядом' : 'Карточка на всю ширину'),
      button('✕ Закрыть', 'btn small', () => { s.openId = ''; ctx.render(); }, 'Закрыть карточку'),
    ]);
  }

  // ---- Card ----------------------------------------------------------------------------------

  function field(label, control, hint) {
    return element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), control, ...(hint ? [element('span', { className: 'muted ku-small', text: hint })] : [])]);
  }
  /** A field with a list of its own (not a label: a press on the list must not go to the field). */
  function pickField(label, control) {
    return element('div', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), control]);
  }

  function change(entryId, changes, { silent = false } = {}) {
    attempt(async () => {
      enc().apply(data => updateEntry(data, entryId, changes), { silent });
      if (!silent) ctx.render();
    });
  }

  /** Sections are always taken fresh from the data: a text typed a moment ago (not redrawn) must not be overwritten by an older copy. */
  function editSections(entryId, edit, { silent = false } = {}) {
    attempt(async () => {
      enc().apply(data => updateEntry(data, entryId, { sections: edit(data.entries.find(item => item.id === entryId).sections) }), { silent });
      if (!silent) ctx.render();
    });
  }

  function changeSection(entry, sectionId, patch, options) {
    editSections(entry.id, sections => sections.map(section => (section.id === sectionId ? { ...section, ...patch } : section)), options);
  }

  /**
   * «Кто знает» a secret section: the characters of the chat as buttons, and a field for any other name. The section goes to the model only
   * while one of them is on stage, marked as known only to them; with nobody named or nobody of them on stage it does not go.
   */
  function renderKnows(entry, section) {
    const known = section.knows ?? [];
    const norm = value => String(value ?? '').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
    const has = name => known.some(item => norm(item) === norm(name));
    const set = list => changeSection(entry, section.id, { knows: list });
    const toggle = name => set(has(name) ? known.filter(item => norm(item) !== norm(name)) : [...known, name]);
    const chat = [];
    for (const character of ctx.snapshot.characters ?? []) {
      const name = characterName(character, '');
      if (name && !chat.some(item => norm(item) === norm(name))) chat.push(name);
    }
    const chips = chat.map(name => {
      const node = button(name, `ke-chip${has(name) ? ' on' : ''}`, () => toggle(name), has(name) ? 'Знает: нажмите, чтобы убрать' : 'Нажмите, чтобы отметить, что знает');
      node.setAttribute('aria-pressed', String(has(name)));
      return node;
    });
    const others = known.filter(name => !chat.some(item => norm(item) === norm(name)));
    const extra = element('input', { type: 'text', maxLength: 60, placeholder: 'другое имя', 'aria-label': 'Другое имя того, кто знает' });
    const addExtra = () => { const name = extra.value.trim(); extra.value = ''; if (name && !has(name)) set([...known, name]); };
    extra.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addExtra(); } });
    return element('div', { className: 'ke-knows' }, [
      element('span', { className: 'ke-lbl', text: 'Кто знает этот секрет' }),
      element('div', { className: 'ke-chips' }, [
        ...chips,
        ...others.map(name => button(`${name} ✕`, 'ke-chip on', () => toggle(name), 'Убрать из знающих')),
      ]),
      element('div', { className: 'ku-row' }, [extra, button('Добавить', 'btn small', addExtra, 'Имя героя, которого нет в списке выше')]),
      element('p', { className: 'muted ku-small', text: known.length
        ? 'Раздел уходит модели, пока на сцене есть хотя бы один из них, и модель знает, что больше никто о нём не знает. Если на сцене никого из них нет, раздел не уходит.'
        : 'Пока никто не отмечен: раздел никому не уходит. Отметьте тех, кто знает.' }),
    ]);
  }

  // ---- Translation ---------------------------------------------------------------------------

  const russianSections = entry => entry.sections.filter(part => part.text.trim() && textIsRussian(part.text));
  /** The sections left Russian in a card the translation has already been at: some of it is English, or a section failed. */
  const leftBehind = entry => {
    const left = russianSections(entry);
    if (!left.length) return [];
    const begun = entry.sections.some(part => /[A-Za-z]{3}/.test(part.text) && !textIsRussian(part.text));
    return begun || left.some(part => s.failed.has(part.id)) ? left : [];
  };
  const sectionName = part => (part.kind === 'essence' ? ESSENCE_TITLE : (part.title || 'Без названия'));

  /**
   * The people of the world (characters and personas of «Люди») with Russian text left. They are not entries of the encyclopedia but cards
   * of «Библиотека персонажей», so their translation is that library's own.
   */
  const russianPeople = worldId => (ctx.snapshot.locationLibrary?.characters ?? []).filter(card => card.worldId === worldId && !card.archived && cardRussianSections(card).length);
  /** A person left half-done: the translation has been at her (some of it English) or she failed in the last run. */
  const peopleLeftBehind = worldId => russianPeople(worldId).filter(card => cardIsEnglish(card) || s.failedCards.has(card.id));

  /**
   * One run of the translation: what failed is remembered (and shown), the rest is translated. `__bulk` marks a run over many cards.
   * `cardIds` = people of the world, translated after the entries (not when the entries' run was stopped or gave up).
   */
  function runTranslation(mark, payload, cardIds = []) {
    if (s.translating || s.describing) return;
    s.translating = mark;
    s.stopTranslate = false;
    ctx.render();
    const remember = failed => { for (const item of failed ?? []) s.failed.set(item.sectionId, item); if (failed?.length) s.leftOpen = true; };
    attempt(async () => {
      let result = { translated: 0 };
      if (payload.entryId || payload.entryIds?.length) {
        try {
          result = await invoke('onEncyclopediaTranslate', { ...payload, shouldStop: () => s.stopTranslate, onProgress: (done, total, title) => setStatus(`Перевожу: ${title} (${done + 1} из ${total})…`) });
        } catch (error) { remember(error?.failed); throw error; }
        remember(result?.failed);
      }
      let people = { done: [], failed: [] };
      if (cardIds.length && !result?.stopped) {
        people = await invoke('onLibraryTranslateCards', { cardIds, ask: false, shouldStop: () => s.stopTranslate, onProgress: text => setStatus(text) }) ?? people;
        for (const item of people.failed ?? []) s.failedCards.set(item.id, item);
        if (people.failed?.length) s.leftOpen = true;
      }
      const failed = (result?.failed?.length ?? 0) + (people.failed?.length ?? 0);
      const stopped = result?.stopped || people.stopped ? ' Перевод остановлен, остальное не тронуто.' : '';
      const cards = people.done?.length ? `, карточек людей: ${people.done.length}` : '';
      if (failed) setStatus(`Переведено разделов: ${result?.translated ?? 0}${cards}. Не переведено: ${failed} — они в списке «Недопереведённые».${stopped}`, true);
      else setStatus(`Переведено на английский${result?.translated || cards ? ` (разделов: ${result?.translated ?? 0}${cards})` : ''}.${stopped}`);
    }).finally(() => { s.translating = ''; s.stopTranslate = false; ctx.render(); });
  }

  /** The card with what is inside it, or one section of it, into English. */
  function translateEntry(entryId, sectionId = '') {
    if (sectionId) s.failed.delete(sectionId);
    runTranslation(sectionId || entryId, { entryId, sectionId });
  }

  function translateMany(entryIds, cardIds = []) {
    for (const entry of enc().data.entries) if (entryIds.includes(entry.id)) for (const part of entry.sections) s.failed.delete(part.id);
    for (const id of cardIds) s.failedCards.delete(id);
    runTranslation('__bulk', { entryIds }, cardIds);
  }

  /** «Перевести весь мир»: its entries and its people (two presses: the Russian text is replaced) or, while a run goes, «Остановить». */
  function renderTranslateAll(data) {
    if (s.translating) return s.translating === '__bulk' ? [button(s.stopTranslate ? 'Останавливаю…' : '■ Остановить перевод', 'btn small danger', () => { s.stopTranslate = true; ctx.render(); }, 'Начатые разделы и карточка доделаются, остальное останется на русском')] : [];
    const todo = entriesOfWorld(data, s.worldId).filter(entry => !entry.archived && russianSections(entry).length);
    const people = russianPeople(s.worldId);
    if (!todo.length && !people.length) return [];
    const armed = s.armed === '__translate';
    const what = [todo.length ? `записях: ${todo.length}` : '', people.length ? `карточках людей: ${people.length}` : ''].filter(Boolean).join(', ');
    return [button(armed ? `Точно? Русский текст заменится в ${what}` : `🌐 Перевести весь мир (${todo.length + people.length})`, `btn small${armed ? ' primary' : ''}`, () => {
      if (!armed) { s.armed = '__translate'; ctx.render(); return; }
      s.armed = '';
      translateMany(todo.map(entry => entry.id), people.map(card => card.id));
    }, 'Все записи этого мира и его персонажи и персоны, где остался русский текст: он заменится английским. Что не переведётся, не остановит остальное')];
  }

  /** «Недопереведённые»: which card, which sections and (after a run) why. */
  function renderLeftBehind(data) {
    const cards = entriesOfWorld(data, s.worldId).filter(entry => !entry.archived).map(entry => ({ entry, left: leftBehind(entry) })).filter(item => item.left.length).sort((x, y) => x.entry.name.localeCompare(y.entry.name, 'ru'));
    const people = peopleLeftBehind(s.worldId).sort((x, y) => x.name.localeCompare(y.name, 'ru'));
    if (!cards.length && !people.length) return null;
    const rows = cards.map(({ entry, left }) => {
      const open = element('button', { type: 'button', className: 'ke-link', text: entry.name, title: 'Открыть запись на этом разделе' });
      open.addEventListener('click', () => { if (!focusEntry(entry.id)) return; s.sectionId = left[0].id; s.cardTab = 'sections'; ctx.render(); });
      return element('div', { className: 'ke-leftrow' }, [open, element('span', { className: 'muted ku-small', text: left.map(part => `«${sectionName(part)}»${s.failed.has(part.id) ? ` — ${s.failed.get(part.id).reason}` : ''}`).join('; ') })]);
    });
    const personRows = people.map(card => {
      const open = element('button', { type: 'button', className: 'ke-link', text: `${card.persona ? '🎭' : '👤'} ${card.name}`, title: 'Открыть карточку в «Людях» мира' });
      open.addEventListener('click', () => { if (showCard(card.id)) ctx.render(); });
      const why = s.failedCards.get(card.id)?.why;
      return element('div', { className: 'ke-leftrow' }, [open, element('span', { className: 'muted ku-small', text: why || cardRussianSections(card).map(part => `«${part.title || 'Без названия'}»`).join('; ') })]);
    });
    const summary = element('summary', { text: `⚠ Недопереведённые карточки: ${cards.length + people.length}` });
    summary.addEventListener('click', event => { event.preventDefault(); s.leftOpen = !s.leftOpen; ctx.render(); });
    const retry = button('Перевести эти ещё раз', 'btn small', () => translateMany(cards.map(item => item.entry.id), people.map(card => card.id)));
    retry.disabled = Boolean(s.translating);
    return element('details', { className: 'ke-left', open: s.leftOpen }, [summary, element('div', { className: 'ke-leftlist' }, [...rows, ...personRows]), retry]);
  }

  /** Small square buttons of the card: translation, case forms, the picture, ties, moving, filling the sections, removing. */
  function renderActions(data, entry) {
    const square = (glyph, title, run, { on = false, danger = false, disabled = false } = {}) => {
      const node = button(glyph, `ke-ib2${on ? ' on' : ''}${danger ? ' danger' : ''}`, run, title);
      node.setAttribute('aria-label', title);
      if (disabled) node.disabled = true;
      return node;
    };
    const busy = Boolean(s.translating || s.describing);
    // a card marked as English still gets the button while something Russian is left in it or inside it
    const left = [...descendantsOf(data, entry.id)].some(id => data.entries.find(item => item.id === id)?.sections.some(part => part.text.trim() && textIsRussian(part.text)));
    const translate = entry.lang === 'en' && !left
      ? element('span', { className: 'ke-badge', title: 'Разделы переведены на английский', text: 'English' })
      : square(s.translating === entry.id ? '…' : '🌐', 'Перевести на английский эту запись и всё, что внутри неё: русский текст разделов заменится переводом', () => translateEntry(entry.id), { disabled: busy });
    const names = square('Аа', 'Склонения имени: как имя и другие названия склоняются, модель получит формы и не будет ошибаться в падежах', () => { s.namesOpen = s.namesOpen === entry.id ? '' : entry.id; ctx.render(); }, { on: s.namesOpen === entry.id });
    const describe = square(s.describing === entry.id ? '…' : '👁', entry.image ? 'Описать по картинке: модель посмотрит на картинку и запишет описание в отдельный раздел; ваши тексты не трогаются' : 'Описать по картинке (сначала поставьте картинку)', () => {
      s.describing = entry.id;
      ctx.render();
      attempt(() => invoke('onEncyclopediaDescribe', { entryId: entry.id, kindLabel: TYPE_LABELS[entry.type] }), 'Описание записано в раздел «Описание по картинке»')
        .finally(() => { s.describing = ''; ctx.render(); });
    }, { disabled: !entry.image || busy });
    const linkCount = data.links.filter(link => link.fromId === entry.id || link.toId === entry.id).length;
    const links = square(`🕸${linkCount ? ` ${linkCount}` : ''}`, 'Связи этой записи: с чем она связана, дороги и расстояния', () => { s.linksOpen = s.linksOpen === entry.id ? '' : entry.id; ctx.render(); }, { on: s.linksOpen === entry.id });
    const others = data.worlds.filter(world => world.id !== entry.worldId);
    const move = others.length ? [square('⇄', 'Перенести или клонировать в другой мир', () => { s.moveOpen = s.moveOpen === entry.id ? '' : entry.id; ctx.render(); }, { on: s.moveOpen === entry.id })] : [];
    const missing = missingTemplateSections(entry.sections, entry.type);
    const fill = missing.length
      ? [square(`＋§${missing.length}`, `Добавить разделы по типу (${missing.length}): ${missing.map(item => item.title).join(', ')}. Ничего из написанного не меняется`, () => { s.sectionId = ''; editSections(entry.id, sections => [...sections, ...missingTemplateSections(sections, entry.type)]); })]
      : [];
    const remove = square(s.armed === entry.id ? 'Точно?' : '🗑', s.armed === entry.id ? 'Нажмите ещё раз: запись будет удалена' : 'Удалить запись', () => {
      if (s.armed !== entry.id) { s.armed = entry.id; ctx.render(); return; }
      s.armed = ''; s.openId = '';
      attempt(async () => { await dropEntries([entry.id]); ctx.render(); }, 'Запись удалена');
    }, { danger: true, on: s.armed === entry.id });
    const inside = descendantsOf(data, entry.id).size - 1;
    const shelve = square('📦', `В Архив: убрать из мира, не удаляя${inside ? `; вложенные (${inside}) уйдут вместе с ней` : ''}. Модели запись из Архива не уходит`, () => attempt(async () => {
      const result = enc().apply(current => archiveEntries(current, [entry.id], true));
      s.openId = ''; s.armed = '';
      ctx.render();
      setStatus(`«${entry.name}» в Архиве${result.count > 1 ? ` вместе с вложенными (${result.count - 1})` : ''}. Вернуть можно в «Архив → Записи».`);
    }));
    return element('span', { className: 'ke-actions' }, [translate, names, describe, links, ...move, ...fill, shelve, remove]);
  }

  /** The words of the name with their case forms (the same editor as for character cards); saved when a field is left. */
  function renderNamesPane(entry) {
    const words = syncNameWords(entry.name, entry.aliases, entry.words ?? []).map(word => ({ ...word }));
    const save = () => change(entry.id, { words }, { silent: true });
    const pane = renderNameWords({
      name: entry.name, aliases: entry.aliases, words, working: s.filling === entry.id, setStatus,
      fill: async payload => {
        s.filling = entry.id;
        try { return await invoke('onEncyclopediaNamesFill', payload); } finally { s.filling = ''; }
      },
      redraw: () => { save(); ctx.render(); },
    });
    pane.addEventListener('change', save);
    return element('div', { className: 'ke-names' }, [pane]);
  }

  /** Related species of a plant or an animal: the base species, its variants (hares of different lands), and a button for one more variant. */
  function renderKin(data, entry) {
    if (!['flora', 'fauna', 'creature'].includes(entry.type)) return null;
    const { base, variants, siblings } = kinOfEntry(data, entry.id);
    // the base cannot be chosen among the card's own variants (a loop)
    const below = new Set([entry.id]);
    const queue = [entry.id];
    while (queue.length) { const id = queue.pop(); for (const item of data.entries) if (item.kinOf === id && !below.has(item.id)) { below.add(item.id); queue.push(item.id); } }
    const pool = entriesOfWorld(data, entry.worldId).filter(item => item.type === entry.type && !below.has(item.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const pick = element('select', { 'aria-label': 'Основной вид' }, [element('option', { value: '', text: '— самостоятельный вид —' }), ...pool.map(item => element('option', { value: item.id, text: item.name, selected: item.id === entry.kinOf }))]);
    pick.value = entry.kinOf ?? '';
    pick.addEventListener('change', () => change(entry.id, { kinOf: pick.value }));
    const chip = item => button(item.name, 'ke-gstartbtn', () => { openEntry(item.id); }, 'Открыть запись');
    const addVariant = button(base ? '＋ Ещё разновидность того же вида' : '＋ Разновидность', 'btn small', () => attempt(async () => {
      const root = base ?? entry;
      const made = enc().apply(current => addEntry(current, { worldId: entry.worldId, type: entry.type, name: `${root.name}: новая разновидность`, kinOf: root.id, sections: [{ kind: 'essence' }, { kind: 'text', title: 'Отличия от основного вида', text: '', when: 'mention' }, ...templateSections(entry.type)] }));
      openEntry(made.entry.id);
    }), 'Новая запись, связанная с основным видом: в ней пишут только то, чем она отличается');
    return element('div', { className: 'ke-kin' }, [
      field('Родственные виды: это разновидность какого вида?', pick, 'Например, «Заяц» — основной вид, а «Заяц-беляк» и «Пустынный заяц» — его разновидности: общее пишется один раз в основном виде, отличия — в каждой разновидности. Если в сцене разновидность, модель получает и общие сведения об основном виде (по правилу «рядом связанное»).'),
      ...(base ? [element('div', { className: 'ke-gstart' }, [element('span', { className: 'muted ku-small', text: 'Основной вид:' }), chip(base)])] : []),
      ...(variants.length ? [element('div', { className: 'ke-gstart' }, [element('span', { className: 'muted ku-small', text: `Разновидности (${variants.length}):` }), ...variants.map(chip)])] : []),
      ...(siblings.length ? [element('div', { className: 'ke-gstart' }, [element('span', { className: 'muted ku-small', text: 'Другие разновидности того же вида:' }), ...siblings.map(chip)])] : []),
      element('div', { className: 'ku-row' }, [addVariant]),
    ]);
  }

  /**
   * What a beast, a magic creature or a companion is to people, all in the head of the card: taming, the paces with where it can go,
   * and the two square buttons under the picture («it is transport», a companion of this kind).
   */
  function rideParts(data, entry) {
    if (!RIDE_TYPES.includes(entry.type)) return null;
    const companion = entry.type === 'companion';
    const ride = entry.ride ?? {};
    const now = () => enc().data.entries.find(item => item.id === entry.id)?.ride ?? {};
    const set = changes => change(entry.id, { ride: { ...now(), ...changes } });
    const pace = (key, label, empty) => {
      const node = element('input', { type: 'number', min: 0, step: 'any', value: ride[key] ?? '', 'aria-label': `Скорость ${label}, км/ч`, placeholder: empty });
      node.addEventListener('change', () => set({ [key]: node.value.replace(',', '.') }));
      return field(label, node);
    };
    const kinds = ride.kinds ?? ['road', 'drive', 'foot', 'pass'];
    const where = element('div', { className: 'ke-where' }, ROAD_KINDS.map(kind => {
      const box = element('input', { type: 'checkbox', checked: kinds.includes(kind), 'aria-label': ROAD_LABELS[kind] });
      box.addEventListener('change', () => set({ kinds: box.checked ? [...kinds, kind] : kinds.filter(item => item !== kind) }));
      return element('label', {}, [box, ROAD_LABELS[kind]]);
    }));
    const species = companion && data.entries.find(item => item.id === ride.speciesId);
    const hint = companion ? 'Дни пути считаются по скорости шагом. В шторке этот компаньон предлагается только тогда, когда рядом кто-то из его хозяев.' : 'Дни пути считаются по скорости шагом. Одна скорость не делает зверя транспортом: нужна кнопка «Используется как транспорт» под картинкой или компаньон.';
    const speed = element('div', { className: 'ke-field ke-speed', title: hint }, [
      element('span', { className: 'ke-lbl', text: 'Скорость, км/ч' }),
      element('div', { className: 'ke-speedbox' }, [
        element('div', { className: 'ke-paces' }, [pace('speed', 'шагом', 'не возит'), pace('run', 'бегом', '')]),
        element('span', { className: 'ke-lbl', text: 'Где может идти?' }),
        where,
        ...(species ? [element('div', { className: 'ke-gstart' }, [element('span', { className: 'muted ku-small', text: 'Вид:' }), button(species.name, 'ke-gstartbtn', () => { openEntry(species.id); }, 'Открыть запись')])] : []),
      ]),
    ]);
    if (companion) return { speed, tame: null, buttons: [] };
    const tame = element('select', { 'aria-label': 'Приручаемость', title: '«Не указано»: модели о приручении ничего не говорится' }, [['', 'не указано'], ...Object.entries(TAME_LABELS)].map(([value, text]) => element('option', { value, text })));
    tame.value = ride.tame ?? '';
    tame.addEventListener('change', () => set({ tame: tame.value }));
    const used = button('🐎', `ke-sq${ride.used ? ' on' : ''}`, () => set({ used: !now().used }), `Используется как транспорт: ${ride.used ? 'да' : 'нет'}`);
    used.setAttribute('aria-label', 'Используется как транспорт');
    used.setAttribute('aria-pressed', String(Boolean(ride.used)));
    const make = button('🐾', 'ke-sq', () => attempt(async () => {
      const from = now();
      const made = enc().apply(current => addEntry(current, { worldId: entry.worldId, type: 'companion', name: `${entry.name}: компаньон`, sections: [{ kind: 'essence' }, ...templateSections('companion')] }));
      enc().apply(current => updateEntry(current, made.entry.id, { ride: { speed: from.speed, run: from.run, kinds: from.kinds, speciesId: entry.id } }));
      openEntry(made.entry.id);
    }), 'Сделать компаньоном: новый компаньон этого мира, скорость возьмётся с этого вида, дальше у него своя');
    make.setAttribute('aria-label', 'Сделать компаньоном');
    return { speed, tame: field('Приручаемость', tame), buttons: [make, used] };
  }

  /** «Важность»: a square with the dot of the chosen one; the names of the dots are only in the menu. */
  function importancePick(entry) {
    const chosen = entry.importance ?? 'normal';
    const dot = id => element('span', { className: `ke-dot ${id}`, 'aria-hidden': 'true' });
    const word = id => IMPORTANCE[id][0].toUpperCase() + IMPORTANCE[id].slice(1);
    const menu = element('div', { className: 'ke-impmenu' }, ['background', 'normal', 'anchor'].map(id => {
      const item = element('button', { type: 'button', className: id === chosen ? 'on' : '', 'aria-pressed': String(id === chosen) }, [dot(id), word(id)]);
      item.addEventListener('click', () => change(entry.id, { importance: id }));
      return item;
    }));
    menu.hidden = true;
    const tip = `Важность: ${IMPORTANCE[chosen]}. Насколько подробно расписывать запись: по этому ИИ и проверка глубины меряют объём`;
    const open = element('button', { type: 'button', className: 'ke-sq', title: tip, 'aria-label': 'Важность', 'aria-expanded': 'false' }, [dot(chosen)]);
    const show = value => { menu.hidden = !value; open.setAttribute('aria-expanded', String(value)); };
    open.addEventListener('click', () => show(menu.hidden));
    const wrap = element('div', { className: 'ke-imp' }, [open, menu]);
    wrap.addEventListener('focusout', event => { if (!wrap.contains(event.relatedTarget)) show(false); });
    // a click on a button does not give it the focus everywhere, so it is given by hand
    open.addEventListener('click', () => open.focus());
    menu.addEventListener('mousedown', event => event.preventDefault());
    return wrap;
  }

  /** «Теги» of the card, folded: the tags it has are named on the fold. */
  function tagsFold(entry) {
    const box = tagRow('entry', entry.id, { changed: () => ctx.render(), report: setStatus });
    if (!box.childNodes.length) return null;
    const names = tagsOf('entry', entry.id).map(tag => `#${tag}`).join(' ');
    return element('div', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: 'Теги' }), cardFold(entry, 'tags', names || 'нет тегов', box)]);
  }

  /**
   * «Члены рода»: who belongs to the clan. A member is a link to a card of «Библиотека персонажей» (the person stays written there, the clan
   * keeps only the link, the role and the branch) or just a name when there is no card yet. One person may sit in several clans.
   */
  function renderMembers(data, entry) {
    // an organization keeps its people inside the section «Ключевые лица и управление»
    if (!MEMBER_TYPES.includes(entry.type) || entry.type === 'organization') return null;
    const words = MEMBER_WORDS[entry.type];
    const library = ctx.snapshot.locationLibrary ?? {};
    const characters = library.characters ?? [];
    const byId = new Map(characters.map(card => [card.id, card]));
    const members = membersOf(data, entry.id);
    const run = (edit, done) => attempt(async () => { enc().apply(edit); ctx.render(); }, done);
    const keyOf = member => (member.cardId ? { cardId: member.cardId } : { name: member.name });

    const rows = members.map(member => {
      const card = member.cardId ? byId.get(member.cardId) : null;
      const gone = Boolean(member.cardId) && !card;
      const left = personaGone(card, ctx.snapshot.tavernAvatars);
      const role = element('input', { type: 'text', value: member.role ?? '', maxLength: 80, placeholder: words.role, 'aria-label': words.roleName });
      role.addEventListener('change', () => attempt(async () => { enc().apply(current => updateMember(current, entry.id, keyOf(member), { role: role.value }), { silent: true }); }));
      const branch = element('input', { type: 'text', value: member.branch ?? '', maxLength: 80, placeholder: words.branch, 'aria-label': words.branchName });
      branch.addEventListener('change', () => attempt(async () => { enc().apply(current => updateMember(current, entry.id, keyOf(member), { branch: branch.value }), { silent: true }); }));
      const grid = s.membersMode === 'grid';
      let cover = null;
      if (grid) {
        cover = element(card ? 'button' : 'span', { className: 'ke-minicover ke-memcover', ...(card ? { type: 'button', title: `Открыть карточку: ${card.name}` } : {}) }, card?.image ? [element('img', { src: imageUrl(card.image), alt: card.name, loading: 'lazy' })] : [icon('people')]);
        if (card) cover.addEventListener('click', () => openCharacter(card.id));
      }
      return element('div', { className: `ke-member${grid ? ' tile' : ''}` }, [
        ...(cover ? [cover] : []),
        element('div', { className: 'ke-mname' }, [
          ...(card ? [(() => { const open = element('button', { type: 'button', className: 'ke-link', text: card.name, title: 'Открыть карточку' }); open.addEventListener('click', () => openCharacter(card.id)); return open; })()] : [element('strong', { text: member.name ?? 'Карточка удалена' })]),
          element('span', { className: `ke-badge${member.cardId ? ' ke-mine' : ''}`, text: gone ? 'карточки больше нет' : left ? 'нет в таверне' : card?.persona ? 'персона' : member.cardId ? 'карточка' : 'без карточки', title: member.cardId ? 'Ссылка на карточку из «Карточек персонажей»' : 'Просто имя: карточку можно написать позже' }),
          button('✕', 'btn small', () => run(current => removeMember(current, entry.id, keyOf(member)), `Убран ${words.from}`), `Убрать ${words.from}: карточка персонажа останется на месте`),
        ]),
        element('div', { className: 'ke-mfields' }, [role, branch]),
      ]);
    });

    // bind a card: the cards not in the clan yet, those of this world first; personas removed in the tavern are not offered
    const taken = new Set(members.map(member => member.cardId).filter(Boolean));
    const choices = cardChoices(characters.filter(card => !taken.has(card.id)), data.worlds, entry.worldId, ctx.snapshot.tavernAvatars);
    const free = choices.flatMap(group => group.cards);
    const pick = element('select', { 'aria-label': 'Карточка персонажа' }, [element('option', { value: '', text: free.length ? '— выбрать карточку персонажа —' : '— свободных карточек нет —' })]);
    for (const { label, cards } of choices) pick.append(element('optgroup', { label }, cards.map(card => element('option', { value: card.id, text: card.persona ? `${card.name} (персона)` : card.name }))));
    const newRole = element('input', { type: 'text', maxLength: 80, placeholder: 'роль (можно пусто)', 'aria-label': words.newRole });
    const bind = button('＋ Подвязать карточку', 'btn small', () => {
      if (!pick.value) { setStatus('Выберите карточку персонажа в списке.', true); return; }
      run(current => addMember(current, entry.id, { cardId: pick.value, role: newRole.value }), `Карточка подвязана ${words.to}`);
    }, `Подвязать карточку персонажа ${words.to}: сама карточка не копируется`);
    if (!free.length) bind.disabled = true;
    const plain = element('input', { type: 'text', maxLength: 120, placeholder: 'имя без карточки', 'aria-label': 'Имя без карточки' });
    const addPlain = () => { const name = plain.value.trim(); if (!name) { setStatus('Впишите имя.', true); return; } run(current => addMember(current, entry.id, { name, role: newRole.value }), `Имя добавлено ${words.into}`); };
    plain.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addPlain(); } });

    // the other clans of the people of this one
    const others = members.filter(member => member.cardId).map(member => ({ name: byId.get(member.cardId)?.name ?? member.name, clans: clansOfCard(data, member.cardId).filter(item => item.id !== entry.id) })).filter(item => item.clans.length);
    return element('div', { className: 'ke-members' }, [
      element('div', { className: 'card ke-mcard' }, [
        element('div', { className: 'ke-kidshead' }, [element('h3', { text: words.title }), element('span', { className: 'ku-push' }), element('span', { className: 'ke-modes' }, [
          button('▦', `btn small${s.membersMode === 'grid' ? ' primary' : ''}`, () => { s.membersMode = 'grid'; ctx.render(); }, `${words.title} галереей`),
          button('☰', `btn small${s.membersMode === 'list' ? ' primary' : ''}`, () => { s.membersMode = 'list'; ctx.render(); }, `${words.title} списком`),
        ])]),
        element('p', { className: 'muted ku-small', text: 'Это ссылки на карточки из «Карточек персонажей». Сами люди там и остаются.' }),
        ...(!rows.length ? [element('p', { className: 'muted ku-small', text: words.none })] : s.membersMode === 'grid' ? [element('div', { className: 'ke-memgrid' }, rows)] : rows),
        element('div', { className: 'ke-madd' }, [pick, newRole, bind]),
        element('div', { className: 'ke-madd' }, [plain, button('＋ Добавить имя без карточки', 'btn small', addPlain, 'Карточку можно написать позже')]),
      ]),
      element('div', { className: 'card ke-mcard ke-mside' }, [
        element('h3', { text: 'Где хранятся люди' }),
        element('p', { className: 'muted ku-small', text: `Карточки персонажей и персон лежат в «Людях» своего мира или в Архиве. ${words.keeps} Удалишь карточку, ${words.where} останется пометка «карточки больше нет», её можно убрать крестиком. Один персонаж может быть в нескольких родах и организациях.` }),
        ...(others.length ? [element('p', { className: 'muted ku-small', text: `Состоят ещё: ${others.map(item => `${item.name} (${item.clans.map(clan => clan.name).join(', ')})`).join('; ')}.` })] : []),
      ]),
    ]);
  }

  /** The tile of a card inside another one: its picture, the name, the type. */
  function miniTile(entry) {
    const node = element('button', { type: 'button', className: 'ke-mini', title: `Открыть: ${entry.name}` }, [
      element('span', { className: 'ke-minicover' }, entry.image ? [element('img', { src: imageUrl(entry.image), alt: '', loading: 'lazy' })] : [defaultPicture(pictureKey(entry))]),
      element('span', { className: 'ke-minibody' }, [
        element('span', { className: 'ke-nm', text: entry.name }),
        element('em', { text: TYPE_LABELS[entry.type] }),
      ]),
    ]);
    node.addEventListener('click', () => openEntry(entry.id));
    return node;
  }

  /** «＋ Внутри»: make a new record inside this one, or take a ready one of the world. */
  function renderAddInside(data, entry) {
    const close = () => { s.addInside = ''; ctx.render(); };
    const way = (id, label, hint) => button(label, `btn small${s.addInside === id ? ' primary' : ''}`, () => { s.addInside = id; ctx.render(); }, hint);
    const ways = [way('new', 'Создать новую', 'Новая запись, которая лежит в этой'), way('pick', 'Найти готовую', 'Положить сюда запись, которая уже есть в этом мире')];
    const body = [];
    if (s.addInside === 'new') {
      const name = element('input', { type: 'text', maxLength: 120, placeholder: 'название записи', 'aria-label': 'Название новой записи' });
      const kind = element('select', { 'aria-label': 'Тип новой записи внутри' }, typeOptions(childTypeOf(entry)));
      const go = button('Создать', 'btn small primary', () => attempt(async () => {
        const made = enc().apply(current => addEntry(current, { worldId: entry.worldId, type: kind.value, name: name.value.trim() || 'Новая запись', sections: [{ kind: 'essence' }, ...templateSections(kind.value)], parentId: entry.id }));
        openEntry(made.entry.id);
      }));
      name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); go.click(); } });
      body.push(name, kind, go);
    } else if (s.addInside === 'pick') {
      // not itself, not what it lies in, not what is here already
      const taken = new Set([...pathOf(data, entry.id).map(step => step.id), ...childrenOf(data, entry.id).map(kid => kid.id)]);
      const pool = entriesOfWorld(data, entry.worldId).filter(item => !taken.has(item.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      const nameOf = id => data.entries.find(item => item.id === id)?.name;
      const pick = element('select', { 'aria-label': 'Какую запись положить внутрь' }, [element('option', { value: '', text: pool.length ? '— выбрать запись —' : '— других записей нет —' }),
        ...pool.map(item => element('option', { value: item.id, text: `${item.name} · ${TYPE_LABELS[item.type]}${nameOf(item.parentId) ? ` (сейчас в «${nameOf(item.parentId)}»)` : ''}` }))]);
      const go = button('Положить внутрь', 'btn small primary', () => attempt(async () => {
        if (!pick.value) throw new TypeError('Выберите запись в списке');
        enc().apply(current => putInside(current, entry.id, pick.value));
        s.addInside = ''; ctx.render();
      }, 'Запись теперь лежит здесь'));
      body.push(pick, go);
    }
    return element('div', { className: 'ke-attform' }, [...ways, ...body, button('Отмена', 'btn small', close)]);
  }

  /**
   * The tab «Внутри»: the cards that lie in this one (their «Входит в» is this card), as a gallery or a list. Under them the cards that
   * were once put into a section and lie elsewhere: they are moved inside or let go by the user.
   */
  function renderInside(data, entry) {
    const kids = childrenOf(data, entry.id).slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const loose = looseAttached(data, entry.id);
    const add = button('＋ Внутри', `btn small${s.addInside ? '' : ' primary'}`, () => { s.addInside = s.addInside ? '' : 'new'; ctx.render(); }, 'Положить что-то внутрь этой записи: новую или готовую');
    const mode = element('span', { className: 'ke-modes' }, [
      button('▦', `btn small${s.kidsMode === 'grid' ? ' primary' : ''}`, () => { s.kidsMode = 'grid'; ctx.render(); }, 'Галерея'),
      button('☰', `btn small${s.kidsMode === 'list' ? ' primary' : ''}`, () => { s.kidsMode = 'list'; ctx.render(); }, 'Список'),
    ]);
    const out = kid => button('✕', 'ke-ib2 ke-out', () => attempt(async () => { enc().apply(current => takeOut(current, entry.id, kid.id)); ctx.render(); }, `«${kid.name}» больше не лежит здесь (сама запись осталась)`), `Вынести «${kid.name}» отсюда: запись останется, поднимется на уровень выше`);
    const row = kid => {
      const open = element('button', { type: 'button', className: 'ke-link', text: kid.name });
      open.addEventListener('click', () => openEntry(kid.id));
      return element('div', { className: 'ke-kidrow' }, [open, element('span', { className: 'ke-badge', text: TYPE_LABELS[kid.type] }), out(kid)]);
    };
    // sorted out by category and sub-category, in the order of the menu on the left
    const order = Object.values(ENTRY_GROUPS).flat();
    const sorted = kids.slice().sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    const shownKids = s.kidsMode === 'list' ? sorted : sorted.slice(0, s.shown);
    const body = !kids.length
      ? [element('p', { className: 'muted ku-small', text: 'Здесь пока пусто. «＋ Внутри» создаст новую запись или положит сюда готовую.' })]
      : order.filter(type => shownKids.some(kid => kid.type === type)).map(type => {
        const group = groupOf(type);
        const title = ENTRY_GROUPS[group].length > 1 ? `${GROUP_LABELS[group]} › ${TYPE_LABELS[type]}` : GROUP_LABELS[group];
        const mine = shownKids.filter(kid => kid.type === type);
        return element('div', { className: 'ke-block named' }, [
          element('div', { className: 'ke-blockname ke-kidgroup', text: `${title} · ${kids.filter(kid => kid.type === type).length}` }),
          s.kidsMode === 'list'
            ? element('div', { className: 'ke-kidlist' }, mine.map(row))
            : element('div', { className: 'ke-kidgrid' }, mine.map(kid => element('div', { className: 'ke-kid' }, [miniTile(kid), out(kid)]))),
        ]);
      });
    if (s.kidsMode === 'grid' && kids.length > s.shown) body.push(button(`Показать ещё (${kids.length - s.shown})`, 'btn', () => { s.shown += PAGE; ctx.render(); }));
    const old = !loose.length ? [] : [element('div', { className: 'ke-loose' }, [
      element('strong', { text: `Были подвязаны к разделам: ${loose.length}` }),
      element('p', { className: 'muted ku-small', text: 'Эти записи когда-то подвязали к разделам, но лежат они не здесь. Перенесите их внутрь или уберите привязку: сами записи останутся.' }),
      ...loose.map(({ card, sections }) => {
        const open = element('button', { type: 'button', className: 'ke-link', text: card.name });
        open.addEventListener('click', () => openEntry(card.id));
        const where = sections.map(item => (item.kind === 'essence' ? ESSENCE_TITLE : item.title || 'Без названия')).join(', ');
        const holdsUs = pathOf(data, entry.id).some(step => step.id === card.id);
        return element('div', { className: 'ke-looserow' }, [
          open,
          element('span', { className: 'muted ku-small', text: `раздел: ${where}` }),
          element('span', { className: 'ku-push' }),
          ...(holdsUs ? [] : [button('Перенести внутрь', 'btn small', () => attempt(async () => { enc().apply(current => putInside(current, entry.id, card.id)); ctx.render(); }, `«${card.name}» теперь лежит здесь`))]),
          button('Убрать привязку', 'btn small', () => attempt(async () => { enc().apply(current => sections.reduce((next, item) => detachCard(next, entry.id, item.id, card.id), current)); ctx.render(); }, `Привязка убрана, «${card.name}» осталась в мире`)),
        ]);
      }),
    ])];
    return element('section', { className: 'ke-kids' }, [
      element('div', { className: 'ke-kidshead' }, [add, ...[insideKeysButton(data, entry)].filter(Boolean), element('span', { className: 'ku-push' }), mode]),
      ...(s.addInside ? [renderAddInside(data, entry)] : []),
      ...body,
      ...old,
    ]);
  }

  /** The way down to this card: «Сибуя › Додзё»; a step back shows what lies inside it. */
  function renderCrumbs(data, entry) {
    const path = pathOf(data, entry.id);
    if (path.length < 2) return null;
    const nodes = [];
    for (const step of path.slice(0, -1)) {
      const link = element('button', { type: 'button', className: 'ke-link', text: step.name, title: `Вернуться к «${step.name}»` });
      link.addEventListener('click', () => { openEntry(step.id); s.cardTab = 'inside'; ctx.render(); });
      nodes.push(link, element('span', { className: 'ke-crumbsep', 'aria-hidden': 'true', text: '›' }));
    }
    return element('nav', { className: 'ke-crumbs', 'aria-label': 'Где лежит запись' }, [...nodes, element('span', { text: entry.name })]);
  }

  /** Who a member of a copied clan is in the other world: the card of the same name there, or just the name. */
  const memberThere = (cardId, worldId) => {
    const cards = ctx.snapshot.locationLibrary?.characters ?? [];
    const card = cards.find(item => item.id === cardId);
    if (!card) return null;
    const twin = cards.find(item => item.worldId === worldId && item.name === card.name && Boolean(item.persona) === Boolean(card.persona));
    return twin ? { cardId: twin.id } : { name: card.name };
  };
  const copyEntries = (ids, worldIds, withInside) => enc().apply(current => cloneEntries(current, ids, worldIds, { withInside, member: memberThere }));

  /** «Перенести или клонировать»: carry the card to another world, or make copies of it in several; what sits inside goes along unless the box is cleared. */
  function renderMove(data, entry) {
    const targets = data.worlds.filter(world => world.id !== entry.worldId && !world.archived);
    if (!targets.length) return null;
    const inside = descendantsOf(data, entry.id).size - 1;
    const target = element('select', { 'aria-label': 'В какой мир перенести' }, [element('option', { value: '', text: '— выбрать мир —' }), ...targets.map(world => element('option', { value: world.id, text: world.name }))]);
    const along = element('input', { type: 'checkbox', checked: true, 'aria-label': 'Вместе с тем, что внутри' });
    const go = button('Перенести', 'btn small', () => attempt(async () => {
      if (!target.value) throw new TypeError('Выберите мир, в который переносить');
      const result = enc().apply(current => moveEntries(current, entry.id, target.value, { withInside: along.checked }));
      s.moveOpen = '';
      focusEntry(entry.id);
      s.query = ''; s.shown = PAGE;
      ctx.render();
      return result;
    }, 'Карточка перенесена'));
    const chosen = new Set();
    const boxes = targets.map(world => {
      const box = element('input', { type: 'checkbox', 'aria-label': `Копия в мир ${world.name}` });
      box.addEventListener('change', () => { if (box.checked) chosen.add(world.id); else chosen.delete(world.id); });
      return element('label', { className: 'ke-moveal' }, [box, world.name]);
    });
    const copy = button('Клонировать', 'btn small primary', () => attempt(async () => {
      if (!chosen.size) throw new TypeError('Отметьте миры, куда сделать копии');
      const result = copyEntries([entry.id], [...chosen], along.checked);
      s.moveOpen = '';
      ctx.render();
      setStatus(`Копии «${entry.name}» сделаны в мирах: ${chosen.size} (записей: ${result.made}). Правки копии не меняют оригинал.`);
    }));
    return element('div', { className: 'ke-move' }, [
      element('span', { className: 'ke-lbl', text: 'Перенести или клонировать' }),
      ...(inside ? [element('label', { className: 'ke-moveal' }, [along, `вместе с вложенными (${inside})`])] : []),
      element('div', { className: 'ke-parch' }, [target, go]),
      element('div', { className: 'ke-parch' }, [element('span', { text: 'Копии в миры:' }), ...boxes, copy]),
      element('span', { className: 'muted ku-small', text: 'Связи и дороги с карточками, что остаются в старом мире, и их булавки на карте пропадут.' }),
    ]);
  }

  // ---- The sections of a card -----------------------------------------------------------------------------

  /** The editor of one section: the name, when it goes to the model, the key words and the text. */
  function sectionEditor(entry, section) {
    const isEssence = section.kind === 'essence';
    const isPeople = section.kind === 'people';
    const title = element('input', { type: 'text', value: isEssence ? ESSENCE_TITLE : section.title, disabled: isEssence || isPeople, maxLength: 80, 'aria-label': 'Название раздела' });
    title.addEventListener('change', () => changeSection(entry, section.id, { title: title.value }, { silent: true }));
    const text = element('textarea', { value: section.text, rows: isEssence ? 3 : 8, 'aria-label': 'Текст раздела', maxLength: 12000 });
    text.addEventListener('change', () => changeSection(entry, section.id, { text: text.value }, { silent: true }));
    const rule = element('select', { 'aria-label': 'Когда раздел уходит модели' }, SECTION_RULES.map(item => element('option', { value: item, text: RULE_LABELS[item], selected: item === section.when })));
    const keys = element('input', { type: 'text', value: section.keys.join(', '), placeholder: 'через запятую', disabled: section.when !== 'keys', 'aria-label': 'Ключевые слова' });
    rule.addEventListener('change', () => changeSection(entry, section.id, { when: rule.value }));
    // a «/regex/» key keeps its commas
    keys.addEventListener('change', () => changeSection(entry, section.id, { keys: splitKeys(keys.value) }, { silent: true }));
    // «Надеть регекс»: the words typed become regular expressions of the chosen kind, «Снять» turns them back (as in the character cards)
    const regexMode = element('select', { 'aria-label': 'Какой регекс надеть' }, Object.entries(KEY_REGEX_MODES).map(([id, text]) => element('option', { value: id, text, selected: id === (s.regexMode ?? 'endings') })));
    regexMode.addEventListener('change', () => { s.regexMode = regexMode.value; });
    const rewriteKeys = convert => changeSection(entry, section.id, { keys: splitKeys(keys.value).map(convert) });
    const regexRow = element('div', { className: 'ke-regex' }, [regexMode,
      button('Надеть регекс', 'btn small', () => rewriteKeys(word => keyToRegex(word, regexMode.value)), 'Каждое слово из поля станет регулярным выражением выбранного вида'),
      button('Снять регекс', 'btn small', () => rewriteKeys(keyFromRegex), 'Вернуть обычные слова там, где регекс надела кнопка')]);
    if (section.when === 'keys') regexRow.prepend(keysButton(entry, section));
    const remove = isEssence || isPeople ? [] : [button(s.armed === section.id ? 'Точно?' : '🗑', 'ke-ib2 danger', () => {
      if (s.armed !== section.id) { s.armed = section.id; ctx.render(); return; }
      s.armed = ''; s.sectionId = '';
      editSections(entry.id, sections => sections.filter(item => item.id !== section.id));
    }, 'Удалить раздел')];
    const keysField = field('Ключевые слова', keys);
    keysField.hidden = section.when !== 'keys';
    // under each section its own shutter with the Russian text: the author's original, never sent to the model; Siesta reads it only on the button
    s.ruOpen ??= new Set();
    s.checks ??= {};
    const ruText = element('textarea', { value: section.ru ?? '', rows: 5, maxLength: 12000, placeholder: 'Русский оригинал этого раздела. Модели он не уходит: его читает только Сиеста, и только по кнопке ниже. После «🌐» он заполняется сам.', 'aria-label': 'Русский текст раздела' });
    ruText.addEventListener('change', () => changeSection(entry, section.id, { ru: ruText.value }, { silent: true }));
    const checking = s.checking === section.id;
    const check = button(checking ? 'Сиеста сверяет…' : '🌱 Сиеста, проверь перевод', 'btn small', () => attempt(async () => {
      if (s.checking) return;
      changeSection(entry, section.id, { ru: ruText.value }, { silent: true });
      s.checking = section.id; ctx.render();
      try { s.checks = { ...s.checks, [section.id]: await invoke('onEncyclopediaCheck', { entryId: entry.id, sectionId: section.id }) }; }
      finally { s.checking = ''; ctx.render(); }
    }), 'Сиеста сравнит русский текст с английским и назовёт расхождения: пропуски, лишнее, перепутанные имена и числа. Только по этой кнопке: больше русский текст никуда не уходит.');
    check.disabled = checking;
    const verdict = s.checks[section.id] ? element('div', { className: 'ke-ru-verdict' }, [element('b', { text: 'Сиеста:' }), element('p', { text: s.checks[section.id] }), button('Убрать', 'btn small', () => { delete s.checks[section.id]; ctx.render(); })]) : null;
    const ruBox = element('details', { className: 'ke-ru', open: s.ruOpen.has(section.id) }, [
      element('summary', { text: section.ru?.trim() ? 'Русский текст' : 'Русский текст (пусто)' }), ruText, element('div', { className: 'ke-ru-row' }, [check]), ...(verdict ? [verdict] : []),
    ]);
    ruBox.addEventListener('toggle', () => { if (ruBox.open) s.ruOpen.add(section.id); else s.ruOpen.delete(section.id); });
    return element('div', { className: 'ke-secedit' }, [
      element('div', { className: 'ke-secrow' }, [field('Название раздела', title), field('Когда отправлять модели', rule), keysField,
        button(s.translating === section.id ? '…' : '🌐', 'ke-ib2', () => translateEntry(entry.id, section.id), 'Перевести только этот раздел на английский'), ...remove]),
      ...(section.when === 'keys' ? [regexRow] : []),
      // the people of an organization are cards; a text written before stays folded under them and still goes to the model
      ...(isPeople ? [
        renderOrgPeople(enc().data, entry, {
          characters: ctx.snapshot.locationLibrary?.characters ?? [], avatars: ctx.snapshot.tavernAvatars,
          apply: (edit, options) => enc().apply(edit, options), redraw: () => ctx.render(), open: openCharacter, status: setStatus,
        }),
        ...(section.text.trim() || section.ru?.trim() ? [cardFold(entry, 'peopletext', 'Прежний текст разделов: уходит модели вместе с карточками', element('div', { className: 'ke-secedit' }, [text, ruBox]))] : []),
      ] : [text, ruBox]),
      ...(section.when === 'secret' ? [renderKnows(entry, section)] : []),
      element('span', { className: 'muted ku-small ke-sectok', text: isEssence ? 'Базовая информация: одна-две строки, что это. Уходит вместе с любым разделом.' : isPeople ? (section.text.trim() ? `Прежний текст весит ${tokensText(Math.ceil(section.text.length / 3))}` : '') : `Весит ${tokensText(Math.ceil(section.text.length / 3))}` }),
    ]);
  }

  // ---- A card -------------------------------------------------------------------------------------------------

  /** Key words offered by the model for these sections (of one record or of several): the person ticks the ones to keep. */
  function suggestKeys(data, list) {
    const nameOf = id => data.entries.find(item => item.id === id)?.name ?? '';
    return attempt(async () => {
      if (s.suggesting) return;
      s.suggesting = true;
      ctx.render();
      try {
        const targets = list.map(({ entry: item, section }) => ({
          id: `${item.id}|${section.id}`, name: item.name, title: section.title || 'Базовая информация', text: section.text, keys: section.keys,
          near: [item.parentId ? `part of «${nameOf(item.parentId)}»` : '', (() => { const kin = data.entries.filter(other => other.parentId === item.parentId && other.parentId && other.id !== item.id).map(other => other.name).slice(0, 12); return kin.length ? `neighbours: ${kin.join(', ')}` : ''; })()].filter(Boolean).join('; '),
        }));
        const chosen = await invoke('onSuggestKeys', { targets, kind: 'world' });
        if (!chosen) return;
        for (const { entry: item, section } of list) {
          const keys = chosen[`${item.id}|${section.id}`];
          if (keys) editSections(item.id, sections => sections.map(other => (other.id === section.id ? { ...other, keys } : other)), { silent: true });
        }
        setStatus('Ключевые слова записаны');
      } finally { s.suggesting = false; ctx.render(); }
    });
  }

  const byKeys = item => item.sections.filter(section => section.when === 'keys' && section.text.trim()).map(section => ({ entry: item, section }));

  /** «Подобрать ключи» of one section: the data is looked at as it is at the click (a text typed a moment ago counts). */
  function keysButton(entry, section) {
    const node = button(s.suggesting ? 'Подбираю…' : '✨ Подобрать ключи', 'btn small', () => {
      const data = enc().data;
      const now = data.entries.find(item => item.id === entry.id);
      const found = now?.sections.find(item => item.id === section.id);
      if (!found?.text.trim()) { setStatus('Сначала напиши текст раздела: слова подбираются по нему'); return; }
      suggestKeys(data, [{ entry: now, section: found }]);
    }, 'Модель предложит ключевые слова по тексту раздела, они посчитаются по чатам, а ты отметишь нужные');
    node.disabled = Boolean(s.suggesting);
    return node;
  }

  /** On the tab «Внутри»: key words for everything inside the record at once. */
  function insideKeysButton(data, entry) {
    const inside = descendantsOf(data, entry.id);
    const below = data.entries.filter(item => item.id !== entry.id && inside.has(item.id) && !item.archived).flatMap(byKeys);
    if (!below.length) return null;
    const list = [...byKeys(entry), ...below];
    const node = button(s.suggesting ? 'Подбираю…' : `✨ Подобрать ключи всему внутри (${list.length} разд.)`, 'btn small', () => suggestKeys(data, list), 'Ключевые слова для этой записи и всего, что лежит внутри неё');
    node.disabled = Boolean(s.suggesting);
    return node;
  }

  /** A folded block of a card: closed until the person opens it, and then it stays so while the page redraws. */
  function cardFold(entry, which, title, block) {
    s.folds ??= new Set();
    const key = `${which}:${entry.id}`;
    const fold = element('details', { className: 'ke-extra', open: s.folds.has(key) }, [element('summary', { text: title }), block]);
    fold.addEventListener('toggle', () => {
      if (!fold.isConnected) return; // an old copy of the page says nothing
      if (fold.open) s.folds.add(key); else s.folds.delete(key);
    });
    return fold;
  }

  function renderCard(data) {
    const entry = data.entries.find(item => item.id === s.openId);
    if (!entry) return null;
    const world = data.worlds.find(item => item.id === entry.worldId);
    const selection = enc().selection();
    const holder = offHolder(data, selection, entry);
    const on = !holder && entryIsOn(selection, entry, world);
    const picture = pickPicture(entry);
    const section = entry.sections.find(item => item.id === s.sectionId) ?? entry.sections[0];
    const view = element('div', { className: 'ke-card' });

    const portrait = element('button', { type: 'button', className: 'ke-portrait', title: entry.image ? 'Заменить картинку' : 'Поставить картинку' }, entry.image
      ? [element('img', { src: imageUrl(entry.image), alt: entry.name })]
      : [defaultPicture(pictureKey(entry)), element('span', { text: 'Своя картинка' })]);
    portrait.addEventListener('click', picture.open);

    const name = element('input', { type: 'text', value: entry.name, maxLength: 120, 'aria-label': 'Название' });
    name.addEventListener('change', () => { if (name.value.trim()) change(entry.id, { name: name.value }, { silent: true }); else name.value = entry.name; });
    const type = element('select', { 'aria-label': 'Тип записи' }, typeOptions(entry.type));
    // the sections are looked at in the data as it is now: a text typed a moment ago (the page was not redrawn) must count as written
    type.addEventListener('change', () => attempt(async () => {
      enc().apply(current => updateEntry(current, entry.id, { type: type.value, sections: sectionsForType(current.entries.find(item => item.id === entry.id).sections, type.value) }));
      s.group = groupOf(type.value);
      ctx.render();
    }));
    const aliases = element('input', { type: 'text', value: entry.aliases.join(', '), placeholder: 'через запятую', 'aria-label': 'Другие названия' });
    aliases.addEventListener('change', () => change(entry.id, { aliases: aliases.value.split(/[,;]/) }, { silent: true }));
    // «Входит в»: any card can hold others (a place holds streets, a country its peoples, a clan its branches…)
    const inside = descendantsOf(data, entry.id);
    const others = entriesOfWorld(data, entry.worldId).filter(item => item.id !== entry.id && !inside.has(item.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const parent = entryPicker(entryOptions(data, others), { value: entry.parentId ?? '', ariaLabel: 'Входит в', onPick: id => change(entry.id, { parentId: id }) });

    const total = entryTokens(entry);
    const bar = element('div', { className: 'ke-cardbar' }, [
      renderSideNav(entry),
      element('span', { className: 'ke-badge', text: `мир: ${world.name}` }),
      element('span', { className: 'ke-swrow' }, [toggle(on, 'Участвует в этом чате', value => attempt(async () => { await enc().switchEntry(entry.id, value); ctx.render(); })), 'В этом чате']),
      element('span', { className: 'muted ku-small', text: `всего ${tokensText(total)}` }),
      element('span', { className: 'ku-push' }),
      renderActions(data, entry),
    ]);
    const beast = rideParts(data, entry);
    const head = element('div', { className: 'ke-head' }, [
      element('div', { className: 'ke-portraitcol' }, [portrait, picture.input, ...(entry.image ? [button('Убрать', 'btn small', () => attempt(async () => { await invoke('onEncyclopediaRemoveImage', { entryId: entry.id }); ctx.render(); }), 'Убрать картинку')] : []),
        element('div', { className: 'ke-sqrow' }, [importancePick(entry), ...(beast?.buttons ?? [])])]),
      element('div', { className: 'ke-fgrid ke-cardgrid' }, [
        field('Название', name), field('Тип', type), ...[tagsFold(entry)].filter(Boolean),
        field('Другие названия', aliases), ...(beast ? [...(beast.tame ? [beast.tame] : []), beast.speed] : []), pickField('Входит в', parent), ...(entry.type === 'resource' ? [resourceKindField(entry)] : []),
      ]),
    ]);

    const moveBlock = s.moveOpen === entry.id ? renderMove(data, entry) : null;
    const kinBlock = renderKin(data, entry);
    const membersBlock = renderMembers(data, entry);

    // Sections: «Базовая информация» first, then the rest; each has its own rule for when it goes to the model.
    const list = element('div', { className: 'ke-seclist', role: 'tablist', 'aria-label': 'Разделы записи' }, [
      ...entry.sections.map(item => {
        const untranslated = leftBehind(entry).some(part => part.id === item.id);
        const node = element('button', { type: 'button', className: `ke-secbtn${item.id === section.id ? ' on' : ''}${untranslated ? ' ke-ru' : ''}`, role: 'tab', 'aria-selected': String(item.id === section.id), title: `${RULE_LABELS[item.when] ?? item.when}${item.text.trim() ? ` · ${item.text.length} зн.` : ' · пусто'}` }, [
          element('span', { className: 'ke-sectitle', text: item.kind === 'essence' ? ESSENCE_TITLE : (item.title || 'Без названия') }),
          element('span', { className: 'ke-secmeta', text: `${RULE_LABELS[item.when] ?? item.when}${item.text.trim() || (item.kind === 'people' && membersOf(data, entry.id).length) ? '' : ' · пусто'}${untranslated ? ' · ⚠ не переведён' : ''}` }),
        ]);
        node.addEventListener('click', () => { s.sectionId = item.id; ctx.render(); });
        return node;
      }),
      button('＋ Раздел', 'ke-secadd', () => {
        const added = makeEntrySection({ kind: 'text', title: 'Новый раздел' });
        s.sectionId = added.id;
        editSections(entry.id, sections => [...sections, added]);
      }, 'Свой раздел'),
    ]);

    const insideCount = childrenOf(data, entry.id).length + looseAttached(data, entry.id).length;
    const tab = (id, label) => {
      const node = element('button', { type: 'button', className: `ke-cardtab${s.cardTab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(s.cardTab === id), text: label });
      node.addEventListener('click', () => { s.cardTab = id; s.addInside = ''; s.planFocusedFor = ''; ctx.render(); });
      return node;
    };
    const crumbs = renderCrumbs(data, entry);
    // places: description, plan, map and what is inside are tabs of one record. A room without a plan of its own shows the plan of the nearest house above it.
    const isPlace = ENTRY_GROUPS.place.includes(entry.type);
    const houseOf = isPlace && !entry.plan ? [...pathOf(data, entry.id)].slice(0, -1).reverse().find(step => step.plan) ?? null : null;
    const mapTab = element('button', { type: 'button', className: 'ke-cardtab', role: 'tab', 'aria-selected': 'false', text: 'На карте', title: 'Показать это место на карте' });
    mapTab.addEventListener('click', () => {
      const found = ctx.showOnMap?.(data, entry.worldId, pathOf(data, entry.id).map(step => step.id).reverse());
      s.mapOpen = true; s.openId = '';
      ctx.render();
      if (!found) setStatus(`«${entry.name}» ещё не стоит на карте: правая кнопка по карте → «Поставить карточку…»`);
    });
    view.append(
      bar,
      ...(crumbs ? [crumbs] : []),
      ...(s.namesOpen === entry.id ? [renderNamesPane(entry)] : []),
      ...(moveBlock ? [moveBlock] : []),
      ...(s.linksOpen === entry.id ? [graphView.renderLinksEditor(data, entry)] : []),
      head,
      ...(kinBlock || membersBlock ? [element('div', { className: 'ke-cardfolds' }, [
        ...(kinBlock ? [cardFold(entry, 'kin', 'Родственные виды', kinBlock)] : []),
        ...(membersBlock ? [cardFold(entry, 'members', MEMBER_WORDS[entry.type].title, membersBlock)] : []),
      ])] : []),
      element('div', { className: 'ke-cardtabs', role: 'tablist', 'aria-label': 'Вкладки записи' }, [
        tab('sections', isPlace ? 'Описание' : 'Разделы'),
        ...(isPlace ? [tab('plan', entry.plan ? 'План ✓' : houseOf ? 'План дома' : 'План'), mapTab] : []),
        tab('inside', insideCount ? `Внутри · ${insideCount}` : 'Внутри'),
      ]),
      s.cardTab === 'plan' && isPlace ? renderPlanCard(data, houseOf ?? entry, { ctx, enc, invoke, attempt, state: s, roomEntryId: houseOf ? entry.id : '', openEntry: id => { s.cardTab = 'sections'; openEntry(id); } })
        : s.cardTab === 'inside' ? renderInside(data, entry) : element('div', { className: 'ke-editor' }, [list, sectionEditor(entry, section)]),
    );
    return view;
  }

  // ---- The limit is short -------------------------------------------------------------------

  /** A loud notice when part of what the scene needs does not fit the token limit, with a button that raises the limit. */
  function renderLimitWarning(plan) {
    const raise = button(plan.suggestEnough ? `Поднять лимит до ${plan.suggest}` : `Поднять лимит до максимума (${plan.suggest})`, 'btn primary small', () => attempt(async () => { await invoke('onEncyclopediaSettings', { tokens: plan.suggest }); ctx.render(); }, `Лимит поднят до ${plan.suggest} токенов`), `Сейчас ${plan.budget}. Нужно примерно ${plan.needed}.`);
    return element('div', { className: 'ke-warn', role: 'alert' }, [
      element('strong', { text: `Не всё влезло в лимит: модели не уйдёт разделов — ${plan.dropped}.` }),
      element('span', { text: ` Не хватает примерно ${plan.short} ток. (лимит ${plan.budget}, нужно ~${plan.needed}).${plan.suggestEnough ? '' : ' Даже максимум не вместит всё: уберите лишнее из сцены или поменяйте правила разделов.'}` }),
      element('span', { className: 'ke-warn-actions' }, [raise, button('Что не влезло', 'btn small', () => { if (ctx.options?.onMoved) ctx.options.onMoved('k-modules', { section: 'encyclopedia' }); }, 'Настройки → Модули → Энциклопедия миров: что получит модель и что не влезло')]),
    ]);
  }

  // ---- Page ----------------------------------------------------------------------------------

  const inbox = createInboxPanel({ ctx, exchange: () => enc()?.exchange ?? null, attempt, setStatus });
  const lorebook = createLorebookPane({ ctx, enc, attempt, setStatus, typeLabels: TYPE_LABELS, ruleLabels: RULE_LABELS, afterImport: () => { s.notebookOpen = true; } });
  const notebook = createNotebookPane({ ctx, enc, setStatus });
  const passportPane = createWorldPassportPane({ ctx, enc, attempt, setStatus, au: auPane });

  // ---- Search of the whole encyclopedia ------------------------------------------------------

  /** Records of every living world and the cards of their characters and personas. */
  function everything(data) {
    const live = liveData(data);
    const worlds = new Map(live.worlds.filter(item => !item.archived).map(item => [item.id, item.name]));
    const records = live.entries.filter(entry => worlds.has(entry.worldId)).map(entry => ({ ...entry, kindName: TYPE_LABELS[entry.type], worldName: worlds.get(entry.worldId), card: false }));
    const people = (ctx.snapshot.locationLibrary?.characters ?? []).filter(card => worlds.has(card.worldId)).map(card => ({ ...card, kindName: card.persona ? 'Персона' : 'Персонаж', worldName: worlds.get(card.worldId), card: true }));
    return [...records, ...people];
  }

  function openFound(item) {
    s.everywhere = false;
    if (!item.card) { focusEntry(item.id); ctx.render(); return; }
    const kind = item.persona ? 'personas' : 'characters';
    Object.assign(s, { archive: '', mapOpen: false, showAu: false, worldId: item.worldId, people: kind, openId: '', query: '' });
    people.open(item.worldId, kind);
    people.state.openId = item.id;
    ctx.render();
  }

  function renderEverywhere(data) {
    const found0 = everything(data);
    const here = data.worlds.find(item => item.id === s.worldId);
    const options = [['all', 'Вся энциклопедия']];
    if (here) options.push(['world', `Мир «${here.name}»`]);
    for (const [kind, label] of Object.entries(PEOPLE)) options.push([`c:${kind}`, label]);
    for (const [group, types] of Object.entries(ENTRY_GROUPS)) {
      options.push([`g:${group}`, GROUP_LABELS[group]]);
      if (types.length > 1) for (const type of types) options.push([`t:${type}`, `   · ${TYPE_LABELS[type]}`]);
    }
    if (!options.some(([id]) => id === s.searchScope)) s.searchScope = here ? 'world' : 'all';
    const [mark, wanted] = s.searchScope.split(':');
    // a category is looked for in the open world; from the gallery of worlds — in all of them
    const fits = item => (mark === 'all' || !here || item.worldId === here.id) && (mark === 'all' || mark === 'world' ? true
      : mark === 'c' ? item.card && Boolean(item.persona) === (wanted === 'personas')
        : !item.card && (mark === 'g' ? groupOf(item.type) === wanted : item.type === wanted));
    const all = found0.filter(fits);
    const where = element('select', { className: 'ke-scope', 'aria-label': 'Где искать' }, options.map(([id, text]) => element('option', { value: id, text, selected: id === s.searchScope })));
    where.addEventListener('change', () => { s.searchScope = where.value; ctx.render(); });
    const results = element('div', { className: 'ke-found' });
    const bar = element('div');
    const draw = () => {
      bar.replaceChildren(...[tagFilter(all, s.allTags, draw)].filter(Boolean));
      if (!s.allQuery.trim() && !s.allTags.size) { results.replaceChildren(element('div', { className: 'ke-empty', text: 'Впишите слово или выберите тег: поиск идёт по названиям, тексту всех разделов и тегам.' })); return; }
      const sense = s.byMeaning && s.allQuery.trim() ? senseSearch(findCards(all, '', s.allTags).map(entry => entry.item), s.allQuery, draw) : null;
      if (sense && !sense.found) { results.replaceChildren(element('div', { className: 'ke-empty', text: sense.note })); return; }
      const found = sense ? sense.found : findCards(all, s.allQuery, s.allTags);
      results.replaceChildren(element('p', { className: 'muted ku-small keep', text: found.length ? `Найдено: ${found.length}${found.length > 150 ? ', показаны первые 150' : ''}` : 'Ничего не нашлось.' }),
        ...found.slice(0, 150).map(({ item, snippet }) => {
          const row = element('button', { type: 'button', className: 'ke-hit', title: 'Открыть' }, [
            element('span', { className: 'ke-hit-head' }, [element('strong', { text: item.name }), element('span', { className: 'ke-badge', text: item.kindName }), element('span', { className: 'muted ku-small', text: item.worldName }),
              ...(item.tags ?? []).map(tag => element('span', { className: 'ke-badge', text: `#${tag}` }))]),
            ...(snippet ? [element('span', { className: 'muted ku-small', text: snippet })] : []),
          ]);
          row.addEventListener('click', () => openFound(item));
          return row;
        }));
    };
    const search = element('input', { type: 'search', className: 'ke-search', value: s.allQuery, placeholder: 'Название, текст, тег', 'aria-label': 'Поиск по энциклопедии' });
    search.addEventListener('input', () => { s.allQuery = search.value; draw(); });
    draw();
    if (!s.allQuery) setTimeout(() => search.focus(), 0);
    return element('div', { className: 'ke-everywhere' }, [
      element('div', { className: 'ke-toolbar' }, [button('← Назад', 'btn small', () => { s.everywhere = false; ctx.render(); }), where, search, senseButton(() => ctx.render())]),
      bar, results,
    ]);
  }

  /** The page, and beside it the notebook of the world when it has one and is open: the page narrows, the panel slides in. */
  function renderEncyclopedia() {
    const view = renderEncyclopediaMain();
    const api = enc();
    const world = s.notebookOpen && api?.status === 'ready' && s.worldId && !s.lorebook ? api.data?.worlds.find(item => item.id === s.worldId) : null;
    if (!world?.notebook?.notes?.length) return view;
    return element('div', { className: 'ke-withnotes' }, [element('div', { className: 'ke-nb-main' }, [view]), notebook.render(world, () => { s.notebookOpen = false; ctx.render(); })]);
  }

  function renderEncyclopediaMain() {
    const view = element('div', { className: 'ke-page' });
    const api = enc();
    if (!api) { view.append(notice('Энциклопедия недоступна', 'Окно не подключено к хранилищу.')); return view; }
    if (api.status === 'idle') api.load();
    if (api.status === 'idle' || api.status === 'loading') { view.append(notice('Загружаю энциклопедию…', 'Это занимает долю секунды.')); return view; }
    if (api.status === 'error') { view.append(notice('Энциклопедия не открылась', api.error, button('Повторить', 'btn primary', () => api.load({ force: true })))); return view; }
    if (api.status === 'broken') {
      view.append(notice('Файл энциклопедии не читается', `${api.error}. Ничего не стёрто: копия сломанного файла лежит рядом (zakulisie-worlds-broken.json), а сам файл не тронут. Пока вы не выберете, сохранение выключено.`,
        button('Начать с пустой энциклопедии', 'btn primary', () => api.startOver()), button('Попробовать ещё раз', 'btn', () => api.load({ force: true }))));
      return view;
    }
    let data = api.data;
    // a request from another window (the map, the ties, the trip): open this card
    const wanted = api.takeFocus?.();
    if (wanted) focusEntry(wanted);
    const place = api.takePlace?.();
    if (place) goToPlace(place);
    if (!data.worlds.some(world => world.id === s.worldId)) s.worldId = '';
    if (wanted || place) { s.everywhere = false; s.tagManager = false; }
    if (s.tagManager) {
      view.append(renderTagManager({ scopes: tagScopes(ENTRY_GROUPS, GROUP_LABELS, TYPE_LABELS), state: s.tagState, back: () => { s.tagManager = false; ctx.render(); }, report: setStatus }));
      return view;
    }
    if (s.everywhere) { view.append(renderEverywhere(api.data)); return view; }
    // «Архив»: the cards that lie in no world, with its own two shelves
    if (!s.worldId && s.archive) { view.append(renderArchive(data)); return view; }
    data = liveData(api.data); // inside a world the records in the Archive are not there
    // the gallery of worlds: clean, without the side menu
    if (!s.worldId) {
      const waiting = api.oldPlaces();
      if (waiting) {
        view.append(notice(`В старых «Локациях» ${waiting} мест`, 'Скопировать их в энциклопедию? Старая библиотека останется как есть, ничего не потеряется. Все места лягут в один мир «Мой мир», старые папки станут метками, вложенность и первая фраза описания (в «Базовую информацию») сохранятся.',
          button('Скопировать', 'btn primary', () => attempt(async () => { await api.migrate(); ctx.render(); }, 'Старые локации скопированы'))));
      }
      const fromAi = inbox.render();
      if (fromAi) view.append(fromAi);
      view.append(element('div', { className: 'ke-toolbar' }, [
        ...toolsOfSearch('all'),
      ].filter(Boolean)));
      view.append(worlds.render());
      return view;
    }
    api.setActiveWorld?.(s.worldId);
    if (s.lorebook) {
      const target = data.worlds.find(item => item.id === s.worldId);
      if (target) { view.append(lorebook.render(target, () => { s.lorebook = false; ctx.render(); })); return view; }
      s.lorebook = false;
    }
    let plan = null;
    try { plan = api.plan(); } catch (error) { console.warn('[Zakulisie] The plan of the encyclopedia could not be made.', error); }
    view.append(renderToolbar(data));
    const fromAi = inbox.render();
    if (fromAi) view.append(fromAi);
    if (plan && plan.settings.send && plan.dropped) view.append(renderLimitWarning(plan));
    const main = element('div', { className: 'ke-shellmain' });
    const world = data.worlds.find(item => item.id === s.worldId);
    headHost = element('div', { className: 'ke-headhost' });
    const strip = renderStrip(data);
    if (!s.showAu && !s.mapOpen) main.append(element('div', { className: 'ke-sticky' }, [...(strip ? [strip] : []), headHost]));
    if (s.mapOpen) main.append(ctx.mapOfWorld ? ctx.mapOfWorld(data, world.id) : element('div', { className: 'ke-empty', text: 'Карта не подключена.' }));
    else if (s.people) { people.open(world.id, s.people); main.append(people.render(data, world, headHost, searchTool('world'))); } else main.append(s.showAu ? passportPane.render(world) : renderGallery(data));
    view.append(element('div', { className: 'ke-shell' }, [renderNav(data), main]));
    // outside the shell: its container rules would hold a fixed window inside the column
    if (s.mapOpen && s.openId && data.entries.some(entry => entry.id === s.openId)) view.append(renderPeek(data));
    return view;
  }

  /** The window was closed: the next opening starts from the gallery of worlds. Nothing typed is lost (the records save themselves). */
  function resetEncyclopedia() {
    Object.assign(s, { archive: '', worldId: '', openId: '', sectionId: '', query: '', shown: PAGE, renaming: false, picking: false, picked: new Set(), people: '', showAu: false, addInside: '', cardTab: 'sections', moveOpen: '', shelfPicked: new Set(), shelfTarget: '', everywhere: false, allQuery: '', mapOpen: false, showTags: false });
    s.tags.clear(); s.allTags.clear();
    s.lorebook = false;
    s.notebookOpen = false;
    lorebook.reset();
    notebook.reset();
    people.reset();
    worlds.reset();
  }

  return { renderEncyclopedia, resetEncyclopedia };
}

export const ENCYCLOPEDIA_STYLE = `${LOREBOOK_STYLE}${NOTEBOOK_STYLE}
.ke-plan{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-plan-make select,.ke-plan-tools select{width:auto;flex:0 0 auto}
.ke-plan-tools input{width:auto;flex:1 1 220px}
.ke-plan-scroll{overflow:auto;max-width:100%;padding:6px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel)}
.ke-plan-words{white-space:pre-line;margin:6px 0 0}
.ke-studio{display:grid;grid-template-columns:62px minmax(250px,340px) minmax(0,1fr);gap:12px;align-items:start}
.ke-studio-rail{display:flex;flex-direction:column;gap:6px;position:sticky;top:0}
.ke-rail-btn{display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 2px;border:1px solid transparent;border-radius:14px;background:transparent;color:inherit;cursor:pointer;font-size:10.5px;line-height:1.15;text-align:center;opacity:.78;transition:background .15s,opacity .15s,border-color .15s}
.ke-rail-btn .ico{font-size:21px}
.ke-rail-btn:hover{opacity:1;background:var(--rs-panel)}
.ke-rail-btn.on{opacity:1;background:var(--rs-panel);border-color:var(--rs-line);box-shadow:0 2px 10px color-mix(in srgb,currentColor 18%,transparent)}
.ke-studio-side{display:flex;flex-direction:column;gap:10px;min-width:0;padding:14px;border:1px solid var(--rs-line);border-radius:16px;background:var(--rs-panel);max-height:calc(100vh - 230px);overflow:auto}
.ke-studio-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-studio-panel[hidden]{display:none}
.ke-studio-main{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-studio-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.ke-studio-title{margin:0;font-size:16px}
.ke-studio-block{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid var(--rs-line);border-radius:12px}
.ke-studio-field{display:flex;flex-direction:column;gap:4px;font-size:12.5px}
.ke-studio-field>span{opacity:.75}
.ke-studio-side .ku-row{flex-wrap:wrap;gap:6px}
.ke-studio-side .ke-plan-tools input[type=text],.ke-studio-side input[type=text]{flex:1 1 100%;width:100%;min-width:0}
.ke-chips{display:flex;flex-wrap:wrap;gap:6px}
.ke-catalog input[type=search]{flex:1 1 140px;min-width:0}
.ke-count{flex:0 0 74px}
.ke-catalog>summary{cursor:pointer;font-weight:700;margin-bottom:6px}
.ke-catalog .ke-chips .btn{padding:2px 8px;font-size:12px}
.ke-cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:340px;overflow:auto;padding:2px}
.ke-cat-card{display:grid;gap:2px;justify-items:center;text-align:center;padding:8px 4px;border:1px solid var(--rs-line);border-radius:10px;background:transparent;color:inherit;cursor:pointer;font:inherit}
.ke-cat-card[hidden]{display:none}
.ke-cat-card:hover:not(:disabled){border-color:var(--rs-accent,currentColor)}
.ke-cat-card:disabled{opacity:.5;cursor:default}
.ke-cat-card .ico{font-size:22px;line-height:1}
.ke-cat-card strong{font-size:12px;font-weight:600;line-height:1.2}
.ke-cat-card small{opacity:.7;font-size:11px}
.ke-look{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px}
.ke-opening-cards{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.ke-opening-card{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px;border:1px solid var(--rs-line);border-radius:14px;background:transparent;color:inherit;cursor:pointer;transition:background .15s,border-color .15s}
.ke-opening-card .ico{font-size:24px}
.ke-opening-card:hover{background:var(--rs-bg)}
.ke-opening-card.on{border-color:var(--SmartThemeQuoteColor,currentColor);box-shadow:0 0 0 2px color-mix(in srgb,var(--SmartThemeQuoteColor,currentColor) 35%,transparent)}
.ke-plan.ke-full .ke-studio{flex:1 1 0;min-height:0;align-items:stretch}
.ke-plan.ke-full .ke-studio-main{min-height:0}
.ke-plan.ke-full .ke-studio-side{max-height:none}
@media(max-width:900px){.ke-studio{grid-template-columns:1fr}.ke-studio-rail{flex-direction:row;flex-wrap:wrap;position:static}.ke-rail-btn{flex:1 1 70px}.ke-studio-side{max-height:none}}
.ke-plan-furnish{display:flex;flex-direction:column;gap:8px}
.ke-plan-bar select{width:auto;max-width:240px;flex:0 0 auto}
.ke-plan-tools .ke-town-tick input{width:auto;flex:0 0 auto}
.ke-plan-furnish:empty{display:none}
.ke-plan-add{flex-wrap:wrap;gap:6px;align-items:center}
.ke-plan-add .btn{flex:0 0 auto;min-width:44px;font-size:18px}
.ke-plan-furnish .ke-plan-tools input[type=number]{flex:0 0 90px;width:90px}
.ke-town-row{flex-wrap:wrap;gap:8px;align-items:center}
.ke-town-row select{width:auto;flex:0 0 auto}
.ke-town-tick{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.ke-town-tick input{width:auto}
.ke-plan-issues{display:flex;flex-direction:column;gap:8px}
.ke-plan-issue{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel)}
.ke-plan-preview svg{display:block;width:100%;height:auto;max-height:64vh}
@media(min-width:901px){.ke-plan.ke-full .ke-studio{grid-template-rows:minmax(0,1fr)}.ke-plan.ke-full .ke-studio-side{min-height:0}}
.ke-plan.ke-full{position:fixed;inset:0;z-index:40;background:var(--rs-bg);backdrop-filter:blur(40px);padding:12px 16px;box-sizing:border-box;overflow:auto}
.ke-plan.ke-full .ke-plan-scroll{flex:1 1 0;min-height:240px;overflow:hidden}
.ke-plan.ke-full .ke-plan-scroll svg{width:100%;height:100%}
/* a floating window is stretched over the whole screen too */
.backdrop.floating.ke-bigview .studio{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;transform:none!important;margin:0!important;border-radius:0!important}
.ke-page{display:flex;flex-direction:column;gap:18px;min-width:0;font-size:14px}
.ke-page select,.ke-page input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]){height:38px;min-height:38px;box-sizing:border-box;padding:0 10px;font-size:14px}
.ke-page textarea{font-size:14px;line-height:1.5}
.ke-page input[type=checkbox]:not(.ku-switch),.ke-page input[type=radio]{width:auto;height:auto;min-height:0;padding:0;margin:0;flex:none}
.ke-page .btn{font-size:14px}
.ke-page .btn.small{min-height:34px;font-size:13px}
.ke-gallery{display:flex;flex-direction:column;gap:14px;min-width:0}
.ke-toolbar{display:flex;align-items:center;gap:12px 10px;flex-wrap:wrap}
.ke-world{max-width:260px}
.ke-search{flex:1 1 220px;min-width:160px;max-width:380px}
.ke-everywhere{display:flex;flex-direction:column;gap:8px;min-height:0}
.ke-found{display:flex;flex-direction:column;gap:8px}
button.ke-hit{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;height:auto;text-align:left;cursor:pointer;font:inherit;color:var(--k-text);background:var(--k-panel);border:1px solid var(--k-line);border-left:3px solid var(--k-accent);border-radius:12px;padding:9px 12px}
button.ke-hit:hover{background:var(--k-accent-soft)}
.ke-hit-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ke-fgrid>.ku-tags{grid-column:1/-1}
.ke-swrow{display:inline-flex;align-items:center;gap:8px;color:var(--k-muted);font-size:13px}
.ke-sw{position:relative;width:34px;height:20px;border-radius:999px;border:1px solid var(--rs-line);background:var(--k-inset);padding:0;flex:none;cursor:pointer}
.ke-sw i{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--k-muted);transition:transform .15s,background .15s}
.ke-sw[aria-checked="true"]{border-color:var(--k-ok);background:color-mix(in srgb,var(--k-ok) 18%,transparent)}
.ke-sw[aria-checked="true"] i{transform:translateX(14px);background:var(--k-ok)}
.ke-shell{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;align-items:start;margin-left:calc(6px - clamp(16px,3vw,34px))}
.ke-shellmain{min-width:0}
.ke-nav{position:sticky;top:calc(8px - clamp(16px,3vw,34px));z-index:12;display:flex;flex-direction:column;gap:6px;min-width:0}
.ke-railitem{position:relative}
.ke-rail{-webkit-appearance:none;appearance:none;display:grid;place-items:center;width:44px;height:clamp(34px,5vh,42px);padding:0;border:1px solid var(--rs-line);border-radius:11px;background:var(--rs-panel);box-shadow:none;color:var(--k-muted);cursor:pointer}
.ke-rail .ku-ico,.ke-rail .ku-ico svg,.ke-rail .ku-ico img{width:21px;height:21px}
.ke-rail:hover{border-color:var(--k-accent);color:var(--k-text)}
.ke-rail.on{background:var(--k-accent-soft);border-color:var(--k-accent);color:var(--k-accent)}
.ke-cloud{display:none;position:absolute;left:calc(100% + 8px);top:0;z-index:13;width:240px;flex-direction:column;padding:6px;border:1px solid var(--k-accent);border-radius:14px;background:var(--rs-bg);backdrop-filter:blur(30px);box-shadow:0 12px 30px var(--k-shadow)}
.ke-cloud::before{content:"";position:absolute;right:100%;top:0;bottom:0;width:10px}
.ke-railitem:nth-last-child(-n+3) .ke-cloud{top:auto;bottom:0}
.ke-railitem:hover .ke-cloud.two,.ke-railitem:focus-within .ke-cloud.two{display:grid;grid-template-columns:1fr 1fr;column-gap:4px;width:480px;top:auto;bottom:-90px}.ke-cloud.two>:first-child{grid-column:1/-1}
.ke-railitem:hover .ke-cloud,.ke-railitem:focus-within .ke-cloud{display:flex}
.ke-cloudhead{padding:6px 10px;font-weight:600}
.ke-navitem{-webkit-appearance:none;appearance:none;display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;background:none;border:0;border-left:3px solid transparent;border-radius:0;box-shadow:none;padding:6px 10px;color:var(--k-muted);font:inherit;cursor:pointer;min-width:0}
.ke-navitem:hover{background:var(--k-accent-soft);color:var(--k-text)}
.ke-navitem.on{background:var(--k-accent-soft);color:var(--k-text);font-weight:600;border-left-color:var(--k-accent)}
.ke-navitem.sub{padding-left:18px;font-size:13px}
.ke-navitem.zero .ke-navn{opacity:.4}
.ke-sticky{position:sticky;top:calc(-1 * clamp(16px,3vw,34px));z-index:11;display:flex;flex-wrap:wrap;align-items:stretch;gap:8px;padding:8px 0;margin-bottom:8px;background:var(--rs-bg);backdrop-filter:blur(30px);border-bottom:1px solid var(--rs-line)}
.ke-headhost{display:contents}
.ke-headhost>*{flex:1 1 100%;min-width:0}
.ke-headhost>.ke-listhead{flex:0 0 auto;max-width:100%;margin-left:auto;align-content:flex-start;align-items:center}
.ke-headhost>.ke-listhead>.ku-push{display:none}
.ke-headhost>.ke-listhead .btn.ke-tool,.ke-headhost>.ke-listhead>.btn,.ke-headhost>.ke-listhead .ke-modes .btn{height:34px;min-height:34px}
.ke-headhost>.ke-listhead .btn.ke-tool{width:34px}
.ke-headhost>.ke-listhead:has(.ke-pickbar.on){flex-basis:100%}
.ke-headhost .ke-folders,.ke-headhost .ke-folderform{margin:0}
.ke-headhost .ke-folderform{margin-top:8px}
.ke-sticky:not(:has(.ke-subs,.ke-listhead)){display:none}
.ke-subs{display:flex;flex:1 1 300px;min-width:0;flex-wrap:wrap;align-content:flex-start;gap:8px}
.ke-sticky>.ke-subs,.ke-headhost>.ke-listhead{padding:8px;border:1px solid var(--rs-line);border-radius:14px;background:var(--rs-panel)}
.ke-sticky .ke-sub{background:var(--k-inset)}
.ke-sticky .ke-sub.on{background:var(--k-accent-soft)}
.ke-sub{-webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;justify-content:center;min-width:92px;height:34px;padding:0 14px;border:1px solid var(--rs-line);border-radius:10px;background:var(--rs-panel);box-shadow:none;color:var(--k-text);font:inherit;font-size:12.5px;line-height:1.15;text-align:center;cursor:pointer}
.ke-sub:hover{border-color:var(--k-accent)}
.ke-sub.on{background:var(--k-accent-soft);border-color:var(--k-accent);font-weight:600}
.ke-subname{max-width:100%;overflow-wrap:anywhere}
@media (max-width:760px){.ke-shell{grid-template-columns:minmax(0,1fr);margin-left:0}.ke-nav{position:static;flex-direction:row;flex-wrap:wrap}.ke-rail{width:48px;height:44px}.ke-cloud,.ke-railitem:hover .ke-cloud,.ke-railitem:focus-within .ke-cloud{display:none}.ke-sticky{top:-12px}}
.ke-obsblock{margin:10px 0 18px}
.ke-obsblock h3{margin:0 0 8px}
.ke-navsub{padding:8px 10px 2px 26px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--k-muted)}
.ke-navname{flex:1 1 auto;min-width:0;white-space:normal;overflow-wrap:anywhere;line-height:1.25}
.ke-navn{font-size:12px;opacity:.75;flex:none}
.ke-chips{display:flex;flex-wrap:wrap;gap:8px}
.ke-chip{border:1px solid var(--rs-line);background:var(--rs-panel);color:var(--k-muted);border-radius:999px;padding:4px 12px;cursor:pointer;font:inherit}
.ke-chip.small{padding:2px 10px;font-size:12.5px}
.ke-chip:hover{color:var(--k-text)}
.ke-chip.on{background:var(--k-accent-soft);border-color:var(--k-accent);color:var(--k-text)}
.ke-split{display:grid;grid-template-columns:210px minmax(0,1fr);gap:16px;align-items:start;margin-top:4px}
.ke-split.flat{grid-template-columns:minmax(0,1fr)}
.ke-tree{display:flex;flex-direction:column;gap:1px;background:var(--k-inset);border:1px solid var(--rs-line);border-radius:12px;padding:6px;max-height:70vh;overflow:auto}
.ke-noderow{display:flex;align-items:center;gap:2px;min-width:0}
.ke-fold{-webkit-appearance:none;appearance:none;flex:none;width:20px;height:22px;padding:0;background:none;border:0;box-shadow:none;border-radius:6px;color:var(--k-muted);cursor:pointer;font-size:12px;line-height:1}
.ke-fold:hover{background:var(--k-accent-soft);color:var(--k-text)}
.ke-fold.none{display:inline-block;cursor:default}
.ke-foldn{flex:none;font-size:11px;opacity:.65;padding:0 6px}
.ke-noderow .ke-node{flex:1 1 auto;width:auto}
.ke-node{display:block;width:100%;text-align:left;background:none;border:0;border-radius:8px;padding:4px 8px;color:var(--k-muted);cursor:pointer;font:inherit;font-size:13px;min-width:0}
.ke-node span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-node:hover{background:var(--k-accent-soft);color:var(--k-text)}
.ke-node.on{background:var(--k-accent-soft);color:var(--k-text);font-weight:600}
.ke-listhost{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.ke-tile{content-visibility:auto;contain-intrinsic-size:auto 280px;background:var(--rs-panel);border:1px solid var(--rs-line);border-radius:13px;overflow:hidden;display:flex;flex-direction:column;min-width:0}
.ke-tile:hover{border-color:var(--k-accent)}
.ke-tile.off{opacity:.65}
.ke-cover{position:relative;height:190px;display:grid;place-items:center;color:var(--k-accent);background:var(--k-accent-soft);overflow:hidden}
.ke-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ke-defpic{display:grid;place-items:center;width:100%;height:100%;min-width:0;min-height:0;color:var(--k-accent)}
.ke-defpic svg{width:62%;height:62%;max-width:130px;max-height:130px}
.ke-defpic .f{fill:currentColor;fill-opacity:.16}
.ke-cover>.ke-defpic{position:absolute;inset:0}
.ke-prow .ke-defpic svg,.ke-minicover .ke-defpic svg{width:80%;height:80%}
.ke-cover .ke-sw{position:absolute;right:8px;top:8px}
.ke-pick{position:absolute;left:8px;bottom:8px;opacity:0;transition:opacity .15s}
.ke-tile:hover .ke-pick,.ke-pick:focus-within{opacity:1}
@media (hover:none){.ke-pick{opacity:.9}}
.ke-ib{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--rs-panel);border:1px solid var(--rs-line);color:var(--k-text);cursor:pointer;padding:0}
.ke-tb{display:flex;flex-direction:column;gap:5px;align-items:flex-start;text-align:left;background:none;border:0;padding:9px 11px 10px;color:inherit;cursor:pointer;font:inherit;flex:1;min-width:0;width:100%}
.ke-nm{font-weight:600;font-size:14px;line-height:1.3;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.6em}
.ke-badge{display:inline-flex;font-size:11.5px;padding:1px 9px;border-radius:999px;border:1px solid var(--rs-line);color:var(--k-muted);background:var(--k-inset)}
.ke-kr{color:var(--k-muted);font-size:12.5px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;min-height:3.9em;overflow-wrap:anywhere}
.ke-kr.none{font-style:italic;opacity:.7}
.ke-ft{margin-top:auto;font-size:12px;color:var(--k-muted)}
.ke-empty{border:1px dashed var(--rs-line);border-radius:12px;padding:20px;text-align:center;color:var(--k-muted)}
.ke-newworld input,.ke-newworld select{min-width:200px}
.ke-warn{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 14px;border:2px solid var(--rs-danger);border-radius:12px;background:color-mix(in srgb,var(--rs-danger) 12%,transparent)}
.ke-warn strong{color:var(--rs-danger)}
.ke-browsernote{padding:10px 14px;border:2px solid var(--k-accent);border-radius:12px;background:var(--k-accent-soft);line-height:1.45}
.ke-browsernote strong{display:block;margin-bottom:2px}
.ke-off{opacity:.5;cursor:not-allowed}
.ke-syncnew{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px 14px;max-height:220px;overflow:auto}
.ke-syncitem{border:1px solid var(--rs-line);border-radius:10px;padding:6px 10px;margin:0 0 6px;background:var(--k-inset)}
.ke-syncitem summary{cursor:pointer;display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.ke-syncchange{margin:8px 0 4px}
.ke-diffrow{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}
.ke-difflab{font-size:12px;color:var(--k-muted);margin-bottom:2px}
.ke-difftext{white-space:pre-wrap;overflow-wrap:anywhere;max-height:170px;overflow:auto;padding:6px 8px;border-radius:8px;border:1px solid var(--rs-line);font-size:13px}
@media (max-width:640px){.ke-diffrow{grid-template-columns:1fr}}
.ke-warn-actions{display:inline-flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.ke-guide{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-gp{margin:0 0 6px;line-height:1.55;overflow-wrap:anywhere}
@media (max-width:760px){.ke-gcards{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}}
.ke-gsec{display:flex;flex-direction:column;gap:8px}
.ke-gsec h3{margin:10px 0 0}
.ke-gnote{margin:0}
.ke-gcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}
.ke-gcard{-webkit-appearance:none;appearance:none;display:flex;flex-direction:column;text-align:left;padding:0;overflow:hidden;background:var(--rs-panel);border:1px solid var(--rs-line);border-radius:13px;box-shadow:none;color:var(--k-text);font:inherit;cursor:pointer;min-width:0}
.ke-gcard:hover{border-color:var(--k-accent)}
.ke-gwrap{position:relative;display:flex;flex-direction:column;min-width:0}
.ke-gwrap>.ke-gcard{flex:1 1 auto;width:100%}
.ke-gdel{-webkit-appearance:none;appearance:none;position:absolute;top:6px;right:6px;min-width:24px;height:24px;padding:0 7px;border:1px solid var(--rs-line);border-radius:999px;background:var(--rs-panel);color:var(--k-muted);font:inherit;font-size:12px;line-height:1;cursor:pointer;opacity:0;transition:opacity .12s}
.ke-gwrap:hover .ke-gdel,.ke-gdel:focus-visible,.ke-gdel.sure{opacity:1}
.ke-gmoves{position:absolute;left:6px;top:6px;display:flex;gap:3px;opacity:0;transition:opacity .12s}
.ke-gwrap:hover .ke-gmoves,.ke-gmoves:focus-within{opacity:1}
.ke-gmv{-webkit-appearance:none;appearance:none;min-width:24px;height:24px;padding:0 5px;border:1px solid var(--rs-line);border-radius:7px;background:var(--rs-panel);color:var(--k-text);font:inherit;font-size:11px;line-height:1;cursor:pointer}
.ke-gmv:hover:not(:disabled){border-color:var(--k-accent)}
.ke-gmv:disabled{opacity:.35;cursor:default}
.ke-sechead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:0 0 6px}
.ke-sechead h3{margin:0}
.ke-sechead.editing{align-items:flex-end;padding:10px 12px;border:1px solid var(--k-accent);border-radius:12px;background:var(--k-accent-soft)}
.ke-sectools{display:flex;gap:4px;opacity:0;transition:opacity .12s}
.ke-sechead:hover .ke-sectools,.ke-sectools:focus-within{opacity:1}
.ke-sectool{min-width:28px}
.ke-sectool:disabled{opacity:.35}
@media (hover:none){.ke-sectools{opacity:.85}}
.ke-gsec.dropping{outline:2px dashed var(--k-accent);outline-offset:4px;border-radius:12px}
.ke-gwrap.dragging{opacity:.45}
.ke-gwrap.over>.ke-gcard{border-color:var(--k-accent);box-shadow:0 0 0 2px var(--k-accent)}
@media (hover:none){.ke-gmoves{opacity:.85}}
.ke-gdel:hover,.ke-gdel.sure{border-color:var(--rs-danger);color:var(--rs-danger)}
@media (hover:none){.ke-gdel{opacity:.85}}
.ke-gcover{display:grid;place-items:center;height:70px;font-size:34px;background:var(--k-accent-soft);line-height:1}
.ke-gbody{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:10px 12px 12px;min-width:0}
.ke-gtitle{font-weight:600;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.ke-gsum{font-size:12.5px;color:var(--k-muted);line-height:1.45;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ke-gdetail{display:flex;flex-direction:column;gap:14px;align-items:flex-start;max-width:760px}
.ke-ghead{display:flex;gap:16px;align-items:center}
.ke-ghead h3{margin:0 0 6px}
.ke-gbig{display:grid;place-items:center;width:84px;height:84px;flex:none;font-size:44px;background:var(--k-accent-soft);border-radius:18px}
.ke-gpart{display:flex;flex-direction:column;gap:2px}
.ke-glab{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--k-muted)}
.ke-mapview{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-maphead,.ke-tools-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ke-maphead input[type=text]{flex:1 1 180px;min-width:140px}
.ke-mapbox{position:relative;border:1px solid var(--rs-line);border-radius:12px;overflow:hidden;background:var(--k-inset)}
.ke-pinbubble{position:absolute;z-index:3;width:132px;box-sizing:border-box;display:flex;flex-direction:column;gap:6px;padding:6px;border:1px solid var(--k-accent);border-radius:14px;background:var(--rs-panel);box-shadow:0 8px 20px var(--k-shadow);pointer-events:none;transform:translate(-50%,calc(-100% - 14px))}
.ke-pinbubble::after{content:"";position:absolute;left:var(--tail,50%);bottom:-8px;width:13px;height:13px;background:var(--rs-panel);border-right:1px solid var(--k-accent);border-bottom:1px solid var(--k-accent);transform:translateX(-50%) rotate(45deg)}
.ke-pinbubble.below{transform:translate(-50%,14px)}
.ke-pinbubble.below::after{bottom:auto;top:-8px;border-right:0;border-bottom:0;border-left:1px solid var(--k-accent);border-top:1px solid var(--k-accent)}
.ke-pinbubble[hidden]{display:none}
.ke-pinbubble-img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:9px;background:var(--k-accent-soft)}
.ke-pinbubble-none{display:grid;place-items:center;font-size:34px;font-weight:700;color:var(--k-accent)}
.ke-pinbubble-name{text-align:center;font-size:13px;font-weight:600;line-height:1.25;overflow-wrap:anywhere}
.ke-mapsvg{display:block;width:100%;height:100%;touch-action:none;user-select:none;cursor:grab}
.ke-mapsvg.tool-pin,.ke-mapsvg.tool-segment,.ke-mapsvg.tool-measure,.ke-mapsvg.tool-calibrate,.ke-mapsvg.tool-city{cursor:crosshair}
.ke-mcityring{fill:none;stroke:var(--k-accent);pointer-events:none}
.ke-pinbubble.town{width:240px}
.ke-citycrowd{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.ke-cityface{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;font-size:10.5px;line-height:1.15;text-align:center}
.ke-cityface img,.ke-cityface .ke-pinbubble-none{width:46px;height:46px;border-radius:50%;object-fit:cover;font-size:18px;background:var(--k-accent-soft)}
.ke-cityface>span:last-child{max-width:100%;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.ke-citycards-list{gap:4px 14px;flex-wrap:wrap;max-height:160px;overflow:auto}.ke-citycards .ke-town-tick input{width:auto}.ke-citybuild{display:flex;flex-direction:column;gap:8px}.ke-citybuild-row{gap:10px;flex-wrap:wrap;align-items:flex-end}.ke-citybuild-row .ke-field{flex:1 1 180px;min-width:0}.ke-citybuild input,.ke-citybuild select{width:100%;box-sizing:border-box}
.ke-citynew{display:flex;flex-direction:column;gap:8px}.ke-citynew select{width:auto}.ke-citynew input{flex:1 1 200px;width:auto;min-width:0}
.ke-mseg{stroke:var(--k-accent);opacity:.55}
.ke-mroad{stroke:var(--k-warn,var(--k-accent));stroke-linejoin:round;stroke-linecap:round;opacity:.85;cursor:help}
.ke-mroad.sea{stroke:var(--k-ok);stroke-dasharray:10 6}
.ke-mroad.pass{stroke-dasharray:3 6}
.ke-mroad.foot{stroke-dasharray:1 7}
.ke-mroad.drive{stroke-dasharray:none;opacity:1}
.ke-mparty{fill:var(--rs-panel);stroke:var(--k-accent);stroke-width:3px;vector-effect:non-scaling-stroke}
.ke-mpartyicon{pointer-events:none}
.ke-mpath{stroke:var(--k-accent);stroke-linejoin:round;stroke-linecap:round}
.ke-mcalib{stroke:var(--k-ok);stroke-dasharray:6 4}
.ke-mdot{fill:var(--k-accent);stroke:var(--rs-panel);stroke-width:1}
.ke-mpin{cursor:pointer}
.ke-mpin-dot{fill:var(--k-accent);stroke:var(--rs-panel);stroke-width:2}
.ke-mpin-text{fill:var(--k-text);paint-order:stroke;stroke:var(--rs-panel);stroke-width:3px;font-weight:600;pointer-events:none}
.ke-toolzone{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-roadtip{position:absolute;z-index:4;width:max-content;max-width:min(320px,90%);box-sizing:border-box;padding:7px 11px;border:1px solid var(--k-accent);border-radius:10px;background:var(--rs-panel);box-shadow:0 8px 20px var(--k-shadow);font-size:13px;line-height:1.35;white-space:pre-line;pointer-events:none;transform:translate(-50%,calc(-100% - 18px))}
.ke-roadtip.below{transform:translate(-50%,36px)}
.ke-roadtip[hidden]{display:none}
.ke-mpin-chosen{fill:none;stroke:var(--k-accent);pointer-events:none}
.ke-looks{display:flex;flex-direction:column;gap:8px}
.ke-lookrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ke-lookrow select{width:auto;flex:0 0 auto}
.ke-lookname{min-width:150px;font-weight:600}
.ke-looksample{width:28px;height:28px;flex:0 0 auto}
.ke-pinstrip{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-pinfind{width:100%;box-sizing:border-box}
.ke-pinchips{display:flex;flex-wrap:wrap;gap:6px;max-height:240px;overflow:auto}
.ke-pins .ke-pinfilters .ke-pinkind,.ke-pins .ke-pinfilters input{width:100%;flex:1 1 100%;box-sizing:border-box}
.ke-headfield{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}
.ke-headfield select{width:auto;max-width:260px}
.ke-mapname input{width:240px}
.ke-town{display:flex;flex-direction:column;gap:8px;margin:0}
.ke-town-wishrow .ke-town-wish{width:auto;flex:1 1 260px}
.ke-town details .ke-plan-words{max-height:180px;overflow:auto}
.ke-pinfilters{display:flex;flex-wrap:wrap;gap:6px}
.ke-pinfilters .ke-pinkind{width:auto;flex:0 0 auto}
.ke-pinfilters input{width:auto;flex:1 1 220px}
.ke-town-wish{width:100%;box-sizing:border-box}
.ke-pinchip{-webkit-appearance:none;appearance:none;padding:3px 11px;border:1px solid var(--rs-line);border-radius:999px;background:var(--rs-panel);color:var(--k-text);font:inherit;font-size:13px;cursor:grab;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-pinchip:hover{border-color:var(--k-accent)}
.ke-pinchip.on{background:var(--k-accent-soft);border-color:var(--k-accent);font-weight:600}
.ke-mapside{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;align-items:start}
.ke-scale{display:flex;flex-direction:column;gap:12px}
.ke-pinpick{display:flex;flex-direction:column;gap:6px}
.ke-pinlist{display:flex;flex-direction:column;margin-top:8px;max-height:260px;overflow:auto}
.ke-pinrow{display:flex;align-items:center;gap:6px;padding:3px 0;border-bottom:1px solid var(--rs-line)}
.ke-pinrow .ke-link{flex:1;text-align:left}
.ke-road{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.ke-graph{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-graphlayout{display:grid;grid-template-columns:300px minmax(0,1fr);gap:12px;align-items:start}
.ke-graphsidebar{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-graphmain{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-gcontrols .ke-tform{grid-template-columns:1fr}
.ke-ghow>summary{cursor:pointer;color:var(--k-muted);font-size:13px}
.ke-glistcard{display:flex;flex-direction:column;gap:8px}
.ke-glist{display:flex;flex-direction:column;max-height:42vh;overflow:auto;border-top:1px solid var(--rs-line)}
.ke-glistrow{-webkit-appearance:none;appearance:none;display:flex;justify-content:space-between;align-items:baseline;gap:8px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--rs-line);border-radius:0;box-shadow:none;padding:6px 8px;color:var(--k-text);font:inherit;font-size:13px;cursor:pointer;min-width:0}
.ke-glistrow:hover,.ke-glistrow.on{background:var(--k-accent-soft)}
.ke-glistrow.on{box-shadow:inset 3px 0 0 var(--k-accent)}
.ke-glistname{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width:820px){.ke-graphlayout{grid-template-columns:1fr}}
.ke-graphbox{border:1px solid var(--rs-line);border-radius:12px;overflow:hidden;background:var(--k-inset);height:min(84vh,900px);min-height:480px}
.ke-graphsvg{display:block;width:100%;height:100%;touch-action:none;user-select:none;cursor:grab}
.ke-gedge{stroke:var(--k-muted);fill:none;opacity:.7}
.ke-gedge.road{stroke:var(--k-accent);opacity:.9}
.ke-gedge.mention{stroke-dasharray:6 5;opacity:.55}
.ke-gedge.parent{opacity:.5}
.ke-gedge.lit{stroke:var(--k-accent);opacity:1}
.ke-gdot{fill:var(--rs-panel);stroke:var(--k-muted);stroke-width:1.5;vector-effect:non-scaling-stroke}
.ke-gnode{cursor:pointer}
.ke-gnode.on .ke-gdot,.ke-gnode:focus .ke-gdot{stroke:var(--k-accent);stroke-width:3}
.ke-gnode.center .ke-gdot{fill:var(--k-accent-soft,var(--rs-panel));stroke:var(--k-accent);stroke-width:3}
.ke-gtext{fill:var(--k-text);pointer-events:none}
.ke-glabel{fill:var(--k-text);paint-order:stroke;stroke:var(--rs-panel);stroke-width:3px;pointer-events:none}
.ke-glabel{fill:var(--k-muted);font-style:italic}
.ke-gglyph{pointer-events:none}
.ke-graphside{display:flex;flex-direction:column;gap:6px}
.ke-grow{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:2px 0}
.ke-links{margin-top:8px}
.ke-fact{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0;border-bottom:1px solid var(--rs-line)}
.ke-fact-text{flex:1 1 280px;min-width:0}
.ke-travel{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-tform{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px 14px;align-items:start;margin:8px 0}
.ke-tfield{display:flex;flex-direction:column;gap:3px;min-width:0}
.ke-tfield-in{display:inline-flex;align-items:center;gap:6px}
.ke-tripnow{font-weight:600;margin:6px 0}
.ke-warn{color:var(--k-danger);margin:6px 0}
.ke-road-row,.ke-mode{border:1px solid var(--rs-line);border-radius:10px;padding:6px 10px;margin:6px 0;background:var(--k-inset)}
.ke-road-row>summary,.ke-mode>summary{cursor:pointer;font-weight:600}
.ke-rule{border-top:1px solid var(--rs-line);padding:8px 0;display:flex;flex-direction:column;gap:6px}
.ke-rchips{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center}
.ke-checks{display:flex;gap:6px 14px;flex-wrap:wrap;align-items:center;min-height:38px}
.ke-checks label{display:inline-flex;align-items:center;gap:6px;font-size:13px;white-space:nowrap}
.ke-tools{display:flex;flex-direction:column;gap:8px}
.ke-narr{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.ke-narrators{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 14px;max-height:200px;overflow:auto;width:100%}
.ke-narrator{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px}
.ke-narrator span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-worldnarr{position:relative;font-size:13px}
.ke-worldnarr>summary{cursor:pointer;color:var(--k-muted);padding:4px 10px;border:1px solid var(--rs-line);border-radius:10px;list-style:none}
.ke-worldnarr[open]>summary{border-color:var(--k-accent)}
.ke-worldnarr>.ke-narr{position:absolute;z-index:5;top:calc(100% + 6px);left:0;min-width:260px;background:var(--rs-panel);border:1px solid var(--rs-line);border-radius:12px;padding:10px;box-shadow:0 12px 30px var(--k-shadow)}
.ke-model{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-settings{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:10px}
.ke-bar{height:12px;border-radius:999px;background:var(--k-inset);border:1px solid var(--rs-line);overflow:hidden}
.ke-bar i{display:block;height:100%;background:var(--k-accent)}
.ke-bar i.full{background:var(--rs-danger)}
.ke-rows{display:flex;flex-direction:column}
.ke-row{display:grid;grid-template-columns:minmax(120px,1.2fr) minmax(100px,1fr) minmax(140px,1.6fr) auto;gap:10px;align-items:baseline;padding:6px 2px;border-bottom:1px solid var(--rs-line)}
.ke-link{background:none;border:0;padding:0;text-align:left;color:var(--k-accent);cursor:pointer;font:inherit;font-weight:600}
.ke-members{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start}
.ke-regex{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ke-page .ke-regex select{width:auto;max-width:360px;flex:0 1 320px}
.ke-memgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;align-items:start}
.ke-member.tile{padding:6px;min-width:0}
.ke-member.tile .ke-mfields{grid-template-columns:minmax(0,1fr)}
.ke-page .ke-memcover{height:auto;aspect-ratio:3/4;border:0;padding:0}
button.ke-memcover{cursor:pointer}
.ke-mcard{display:flex;flex-direction:column;gap:10px}
.ke-mcard h3{margin:0}
.ke-member{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-mname{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ke-mname .btn{margin-left:auto}
.ke-mfields{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ke-mfields input{width:100%}
.ke-orglist{display:flex;flex-direction:column;gap:10px}
.ke-orgman{display:flex;gap:12px;align-items:stretch;padding:10px;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-orgside{flex:0 0 110px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;overflow-wrap:anywhere}
.ke-page .ke-orgface{width:96px;height:120px;min-height:0;padding:0;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid var(--rs-line);background:var(--rs-panel)}
.ke-orgface img{width:100%;height:100%;object-fit:cover}
.ke-orgblocks{flex:1 1 auto;min-width:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.ke-orgblock{display:flex;flex-direction:column;gap:4px;min-width:0}
.ke-orglabel{font-size:12px;opacity:.75}
.ke-page .ke-secedit .ke-orgman textarea{height:96px;min-height:96px;max-height:96px;field-sizing:fixed;resize:none;overflow:auto;width:100%;box-sizing:border-box}
@container (max-width:640px){.ke-orgblocks{grid-template-columns:minmax(0,1fr)}}
@media (max-width:760px){.ke-orgblocks{grid-template-columns:minmax(0,1fr)}}
.ke-madd{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px;border:1px dashed var(--rs-line);border-radius:12px}
.ke-madd select,.ke-madd input{flex:1 1 160px;min-width:0}
@media (max-width:900px){.ke-members{grid-template-columns:1fr}}
.ke-rhead{border-bottom:2px solid var(--rs-line);padding-bottom:4px}
.ke-rtok{font-size:12px;color:var(--k-muted);white-space:nowrap}
.ke-pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12.5px;line-height:1.55;background:var(--k-inset);border:1px solid var(--rs-line);border-radius:10px;padding:10px 12px;max-height:50vh;overflow:auto}
@media (max-width:760px){.ke-row{grid-template-columns:1fr auto}.ke-why{grid-column:1/-1}}
.ke-names .ku-cpane{padding:12px 14px;gap:10px;overflow:visible;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-card{display:flex;flex-direction:column;gap:14px;min-width:0}
.ke-head{display:grid;grid-template-columns:130px minmax(0,1fr);gap:14px}
.ke-portrait{height:130px;border-radius:13px;border:1px dashed var(--rs-line);background:var(--k-inset);color:var(--k-muted);display:grid;place-items:center;text-align:center;font-size:12px;padding:6px;cursor:pointer;overflow:hidden;position:relative;font:inherit}
.ke-portrait img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ke-portrait .ke-defpic{height:64px}
.ke-portrait .ke-defpic svg{width:60px;height:60px}
.ke-titleblock{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.ke-lbl{font-size:11.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--k-muted);font-weight:600}
.ke-gsteps{margin:4px 0 8px;padding-left:20px;display:flex;flex-direction:column;gap:4px;font-size:13.5px;line-height:1.5}
.ke-gstart{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.ke-gstartbtn{-webkit-appearance:none;appearance:none;background:var(--k-accent-soft);border:1px solid var(--rs-line);border-radius:999px;box-shadow:none;padding:6px 14px;color:var(--k-text);font:inherit;font-size:13px;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-gstartbtn:hover{border-color:var(--k-accent)}
.ke-gedge.kin{stroke-dasharray:2 4;opacity:.8}
.backdrop.ke-bigview:not(.embedded){top:0;padding:0}
.backdrop.ke-bigview .studio{width:100%;height:100%;max-width:none;border-radius:0;border:0}
.ke-mapunder{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-mapview.ke-full,.ke-graph.ke-full{position:fixed;inset:0;z-index:40;background:var(--rs-bg);backdrop-filter:blur(40px);padding:12px 16px;box-sizing:border-box;overflow:auto}
.ke-mapview.ke-full{display:flex;flex-direction:column;gap:8px}
.ke-mapview.ke-full>.ke-mapstage{flex:1 1 auto;height:auto;min-height:0}
/* the map and its panel: the map takes the window, the panel scrolls by itself, so the page never jumps */
.ke-mapstage{position:relative;display:grid;grid-template-columns:minmax(0,1fr);height:max(320px,calc(100vh - 340px));min-height:0}
.ke-mapstage>.ke-mapbox{height:100%;min-height:0}
.ke-mapdrawer{position:absolute;right:8px;top:52px;z-index:7;width:min(380px,calc(100% - 16px));max-height:calc(100% - 60px);display:flex;flex-direction:column;border:1px solid var(--k-accent);border-radius:12px;background:var(--rs-bg);backdrop-filter:blur(40px);box-shadow:0 12px 28px var(--k-shadow);overflow:hidden}
.ke-mappop-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--rs-line)}
.ke-mapbar .btn.ke-mapbtn{width:30px;height:30px;min-height:30px;padding:0;display:grid;place-items:center;font-size:14px}
.ke-mapsearch{position:relative}
.ke-mapbar input.ke-mapfind{width:200px;height:30px;min-height:30px;padding:2px 10px;font-size:13px;background:var(--rs-panel)}
.ke-mapfound{position:absolute;left:0;top:100%;margin-top:4px;width:280px;max-height:260px;overflow:auto;display:flex;flex-direction:column;padding:4px;border:1px solid var(--rs-line);border-radius:10px;background:var(--rs-bg);backdrop-filter:blur(40px);box-shadow:0 12px 28px var(--k-shadow)}
.ke-mapfound[hidden]{display:none}
.ke-mapfound .ke-ctx-item{display:flex;justify-content:space-between;gap:8px;text-align:left}
.ke-mfound{fill:none;stroke:var(--k-accent);pointer-events:none}
.ke-msize{fill:var(--k-accent);fill-opacity:.12;stroke:var(--k-accent);pointer-events:none}
.ke-distrow{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px solid var(--rs-line);font-size:13px}
.ke-scaleform{display:flex;flex-direction:column;gap:8px}
.ke-mroad{cursor:pointer}
.ke-mroad.chosen{stroke:var(--k-accent)}
.ke-roadcard{display:flex;flex-direction:column;gap:10px}
.ke-roadacts{gap:8px;flex-wrap:wrap}
.ke-maptmpls{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.ke-maptmpl{gap:6px}
.ke-mapfold>summary{cursor:pointer;font-weight:600;padding:6px 2px}
@media (min-width:901px){.page-embed:has(.ke-mapstage),.content:has(.ke-mapstage){overflow:hidden}}
.ke-lookpic{display:flex;flex-wrap:wrap;gap:6px;flex-basis:100%}
.ke-page .ke-lookpic input[type=url]{flex:1 1 150px;width:auto}
img.ke-looksample{object-fit:contain}
.ke-labels{display:flex;flex-direction:column;gap:8px}
.ke-mapdrawer .ke-mapside{display:flex;flex-direction:column;align-items:stretch;gap:12px;padding:10px;overflow-y:auto;overflow-x:hidden;min-height:0;flex:1 1 auto;scrollbar-gutter:stable}
.ke-compass{position:absolute;right:10px;bottom:10px;z-index:4;width:104px;height:104px;pointer-events:none;opacity:.92}
.ke-compass-ring{fill:var(--rs-panel);fill-opacity:.78;stroke:var(--rs-line);stroke-width:1.2}
.ke-compass-spike{fill:var(--k-muted)}
.ke-compass-north{fill:var(--k-accent)}
.ke-compass-label{fill:var(--k-text);font-weight:700;paint-order:stroke;stroke:var(--rs-panel);stroke-width:2.5px}
.ke-mapbar{position:absolute;left:8px;top:8px;z-index:5;display:flex;gap:6px;align-items:center;flex-wrap:wrap;max-width:calc(100% - 16px)}
.ke-mapbar-hint{font-size:12px;color:var(--k-muted);padding:3px 9px;border-radius:999px;background:var(--rs-panel);border:1px solid var(--rs-line)}
.ke-modebar{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:5;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 24px);padding:8px 12px;border:1px solid var(--k-accent);border-radius:14px;background:var(--rs-panel);box-shadow:0 8px 20px var(--k-shadow);font-size:13px}
.ke-modebar.danger{border-color:var(--k-danger)}
.ke-modebar[hidden],.ke-float[hidden]{display:none}
.ke-modebar-btns{display:flex;gap:6px;flex-wrap:wrap}
.ke-float{position:absolute;left:50%;top:48px;transform:translateX(-50%);z-index:6;width:min(480px,calc(100% - 24px));max-height:calc(100% - 70px);overflow:auto}
.ke-ctx{position:absolute;z-index:8;min-width:220px;max-width:300px;max-height:90%;overflow:auto;padding:6px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);box-shadow:0 12px 28px var(--k-shadow);display:flex;flex-direction:column;gap:2px}
.ke-ctx[hidden]{display:none}
.ke-ctx-item{-webkit-appearance:none;appearance:none;display:block;width:100%;box-sizing:border-box;text-align:left;padding:7px 10px;border:0;border-radius:8px;background:none;color:var(--k-text);font:inherit;font-size:13.5px;cursor:pointer}
.ke-ctx-item:hover,.ke-ctx-item:focus-visible{background:var(--k-accent-soft)}
.ke-ctx-item.danger{color:var(--k-danger)}
.ke-ctx-title{padding:6px 10px 2px;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--k-muted)}
.ke-ctx-sep{height:1px;margin:4px 0;background:var(--rs-line)}
.ke-ctx-row{display:flex;flex-wrap:wrap;gap:2px}
.ke-ctx-row .ke-ctx-item{width:auto;flex:1 1 auto;text-align:center}
.ke-ctx-row.squares{flex-wrap:nowrap;gap:6px;padding:4px 6px}
.ke-ctx-row.squares .ke-ctx-item{flex:none;width:44px;height:44px;display:grid;place-items:center;padding:0;border:1px solid var(--rs-line);border-radius:10px}
.ke-ctx-row.squares .ku-ico,.ke-ctx-row.squares .ku-ico svg{width:24px;height:24px}
.ke-quarter{fill:var(--k-accent);fill-opacity:.2;stroke:var(--k-accent);stroke-linejoin:round}
.ke-quarter.drawing,.ke-quarter.editing{stroke-dasharray:6 6}
.ke-streetcard{display:flex;flex-direction:column;gap:8px}
.ke-streetcard h3{margin:0}
.ke-page .ke-streetcard textarea{width:100%;box-sizing:border-box;resize:vertical}
.ke-ctx-form{display:flex;flex-direction:column;gap:6px;padding:4px}
.ke-ctx-list{display:flex;flex-direction:column;max-height:240px;overflow:auto}
.ke-mapmore{position:relative}
.ke-mapmore summary{list-style:none;cursor:pointer}
.ke-mapmore-body{position:absolute;z-index:9;top:100%;margin-top:4px;display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);box-shadow:0 12px 28px var(--k-shadow);min-width:200px}
.ke-street.main{stroke:var(--k-accent)}
.ke-street.road{opacity:.85}
.ke-street.drawing{opacity:.7}
.ke-streethit{stroke:var(--k-text);stroke-opacity:0;fill:none;pointer-events:stroke;cursor:context-menu}
.ke-vertex{fill:var(--rs-panel);stroke:var(--k-accent);cursor:move}
.ke-mapsvg.tool-draw,.ke-mapsvg.tool-move{cursor:crosshair}
@media (max-width:900px){.ke-mapstage{height:auto}.ke-mapstage>.ke-mapbox{height:62vh}}
.ke-mapside>*,.ke-mapside .card *{min-width:0;max-width:100%;box-sizing:border-box}
.ke-mapside .ku-row{flex-wrap:wrap}
.ke-mapside select,.ke-mapside input:not([type=checkbox]){width:100%}
.ke-mapside .ke-road{grid-template-columns:minmax(0,1fr)}
.ke-mapside .ke-pinchip{white-space:normal;text-align:left;overflow-wrap:anywhere}
.ke-pinbranch{display:flex;flex-direction:column;gap:6px;flex:1 1 100%}
.ke-pinhead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ke-pintoggle{-webkit-appearance:none;appearance:none;background:none;border:0;padding:2px 4px;font:inherit;font-size:13px;color:var(--k-accent);cursor:pointer}
.ke-pinholder{font-size:13px;color:var(--k-muted)}
.ke-pinkids{display:flex;flex-wrap:wrap;gap:6px;margin-left:8px;padding:8px;border-left:2px solid var(--k-accent);border-radius:0 10px 10px 0;background:var(--k-inset)}
.ke-mapside .ke-streetrow{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px;padding:6px 0;border-bottom:1px solid var(--rs-line)}
.ke-mapside .ke-streetrow input{grid-column:1/-1}
.ke-route-words{white-space:pre-line}
.ke-mapside .ke-stoprow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ke-mapside .ke-stoprow>span:first-child{flex:1 1 100%}
.ke-mapside .ke-stoprow>span+span{flex:1}
.ke-streetedge{stroke:var(--rs-line);stroke-linecap:round;stroke-linejoin:round}
.ke-street{stroke:var(--k-text);stroke-linecap:round;stroke-linejoin:round}
.ke-street.foot{stroke-dasharray:2 8}
.ke-streetname{fill:var(--k-text);paint-order:stroke;stroke:var(--rs-panel);stroke-width:3px;font-style:italic;pointer-events:none}
.ke-routeline{stroke:var(--k-accent);stroke-dasharray:12 8;stroke-linecap:round;stroke-linejoin:round}
.ke-mapview.ke-full .ke-pinchips{max-height:34vh}
.ke-graph.ke-full{display:flex;flex-direction:column;gap:10px}
.ke-graph.ke-full .ke-graphlayout{flex:1 1 auto;min-height:0;align-items:stretch;grid-template-columns:320px minmax(0,1fr)}
.ke-graph.ke-full .ke-graphsidebar{overflow:auto}
.ke-graph.ke-full .ke-graphmain{min-height:0}
.ke-graph.ke-full .ke-graphbox{flex:1 1 auto;height:calc(100vh - 100px);min-height:360px}
.ke-graph.ke-full .ke-glist{max-height:30vh}
.ke-mapnote{font-size:13px;color:var(--k-muted);min-height:0}
.ke-mapnote.danger{color:var(--k-danger);font-weight:600}
.ke-where-now{display:flex;flex-direction:column;gap:6px;margin:8px 0}
.ke-where-now h4{margin:4px 0 0}
.ke-stoprow{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;gap:8px;align-items:center;padding:4px 6px;border-radius:8px}
.ke-stoprow.here{background:var(--k-accent-soft);font-weight:600}
.ke-stopdot{color:var(--k-accent)}
.ke-stopname{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-legrow{display:grid;grid-template-columns:150px minmax(120px,320px) auto;gap:10px;align-items:center;padding:0 6px 0 28px}
.ke-reach{margin:6px 0 0;padding-left:20px;font-size:13px}
.ke-modeicon{width:22px;height:22px;object-fit:contain;vertical-align:-5px;border-radius:4px}
.ke-iconedit{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ke-iconedit input[type=text]{width:90px}
.ke-kin{display:flex;flex-direction:column;gap:8px}
.ke-renamerow{display:inline-flex;gap:6px;align-items:center;min-width:0}
.ke-move{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.ke-moveal{display:inline-flex;gap:6px;align-items:center;font-size:13px}
.ke-inside{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-inset)}
.ke-insidehead{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.ke-inchips{display:flex;flex-wrap:wrap;gap:6px}
.ke-inchip{-webkit-appearance:none;appearance:none;display:inline-flex;gap:6px;align-items:baseline;padding:4px 10px;border:1px solid var(--rs-line);border-radius:999px;background:var(--rs-panel);color:var(--k-text);font:inherit;cursor:pointer}
.ke-inchip:hover{border-color:var(--k-accent)}
.ke-inchip em{font-style:normal;font-size:.8em;color:var(--k-muted)}
.ke-pickbar{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;margin-bottom:10px}
.ke-pickbar.on{padding:8px 12px;border:1px solid var(--k-accent);border-radius:12px;background:var(--k-accent-soft)}
.ke-chk{position:absolute;top:6px;left:6px;width:22px;height:22px;border-radius:7px;border:2px solid var(--k-accent);background:var(--rs-panel);display:grid;place-items:center;font-weight:700;color:var(--k-accent)}
.ke-chk.on{background:var(--k-accent);color:var(--rs-panel)}
.ke-tile.picked{outline:2px solid var(--k-accent)}
.ke-where{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px}
.ke-editor{display:grid;grid-template-columns:220px minmax(0,1fr);gap:14px;align-items:start}
.ke-seclist{display:flex;flex-direction:column;gap:0;background:none;border:0;border-top:1px solid var(--rs-line);padding:0;min-width:0}
.ke-secbtn{-webkit-appearance:none;appearance:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--rs-line);border-radius:0;box-shadow:none;padding:9px 10px;color:var(--k-muted);cursor:pointer;font:inherit;min-width:0}
.ke-secbtn:hover{background:var(--k-accent-soft)}
.ke-secbtn.on{background:var(--k-accent-soft);color:var(--k-text);box-shadow:inset 3px 0 0 var(--k-accent)}
.ke-sectitle{font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-secmeta{font-size:11.5px;opacity:.7;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-secadd{-webkit-appearance:none;appearance:none;background:none;border:0;box-shadow:none;border-radius:0;text-align:left;padding:10px;color:var(--k-accent);cursor:pointer;font:inherit}
.ke-secadd:hover{background:var(--k-accent-soft)}
.ke-knows{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--rs-line);border-left:4px solid var(--k-accent);border-radius:10px;background:var(--rs-panel)}
.ke-chips{display:flex;flex-wrap:wrap;gap:6px}
.ke-chip{padding:4px 12px;border-radius:999px;border:1px solid var(--rs-line);background:var(--k-inset);color:var(--k-text);cursor:pointer;font:inherit;font-size:13px}
.ke-chip.on{border-color:var(--rs-accent);background:color-mix(in srgb,var(--rs-accent) 30%,var(--rs-panel));font-weight:700}
.ke-secedit{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-secedit textarea{min-height:120px;resize:vertical;line-height:1.55;width:100%}
.ke-rulebar{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:10px}
@media (max-width:760px){.ke-shell{grid-template-columns:1fr}.ke-split,.ke-editor,.ke-where,.ke-rulebar{grid-template-columns:1fr}.ke-tree{flex-direction:row;overflow-x:auto;max-height:none}.ke-node{white-space:nowrap;width:auto}.ke-head{grid-template-columns:1fr}.ke-portrait{height:90px}}

.ke-ib2{-webkit-appearance:none;appearance:none;min-width:30px;height:30px;padding:0 7px;border:1px solid var(--rs-line);border-radius:9px;background:var(--rs-panel);color:var(--k-text);font:inherit;font-size:13px;line-height:1;cursor:pointer;display:inline-grid;place-items:center}
.ke-ib2:hover:not(:disabled){border-color:var(--k-accent)}
.ke-ib2.on{background:var(--k-accent-soft);border-color:var(--k-accent)}
.ke-ib2.danger:hover,.ke-ib2.danger.on{border-color:var(--rs-danger);color:var(--rs-danger)}
.ke-ib2:disabled{opacity:.4;cursor:default}
.ke-card{gap:10px}
.ke-cardbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.ke-actions{display:inline-flex;flex-wrap:wrap;gap:5px;align-items:center}
.ke-head{display:grid;grid-template-columns:104px minmax(0,1fr);gap:12px;align-items:start}
.ke-portraitcol{display:flex;flex-direction:column;gap:6px}
.ke-portrait{height:104px}
.ke-find{position:relative}
.ke-find-input{width:100%;box-sizing:border-box}
.ke-find-list{position:absolute;z-index:30;left:0;right:0;top:100%;margin-top:4px;max-height:340px;overflow:auto;padding:4px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);box-shadow:0 12px 28px var(--k-shadow)}
.ke-find-list[hidden]{display:none}
.ke-find-group{padding:8px 10px 3px;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--k-muted)}
.ke-find-item{display:flex;flex-direction:column;gap:1px;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:14px}
.ke-find-item.top{font-style:italic;color:var(--k-muted)}
.ke-find-item.on{background:var(--k-accent-soft)}
.ke-find-item.chosen .ke-find-name{font-weight:700}
.ke-find-none{padding:8px 10px}
.ke-fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px 12px}
.ke-fgrid .ke-field{gap:2px}
.ke-extra{border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset);padding:6px 10px}
.ke-cardfolds{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;align-items:start}
.ke-cardfolds>.ke-extra{min-width:0}
.ke-fgrid.ke-cardgrid{grid-template-columns:repeat(3,minmax(0,1fr));align-items:start}
.ke-head{container-type:inline-size}
@container (max-width:760px){.ke-fgrid.ke-cardgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (max-width:500px){.ke-fgrid.ke-cardgrid{grid-template-columns:minmax(0,1fr)}}
.ke-cardgrid>.ke-speed{grid-row:span 2}
.ke-cardgrid>.ke-reskindfield{grid-column:1/-1}
.ke-reskinds{display:flex;flex-wrap:wrap;gap:6px;min-width:0}
.ke-reskind{-webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border:1px solid var(--rs-line);border-radius:999px;background:var(--k-inset);box-shadow:none;color:var(--k-text);font:inherit;font-size:12.5px;cursor:pointer}
.ke-reskind .ke-defpic{display:inline-grid;width:18px;height:18px;flex:none}
.ke-reskind .ke-defpic svg{width:18px;height:18px}
.ke-reskind:hover{border-color:var(--k-accent)}
.ke-reskind.on{background:var(--k-accent-soft);border-color:var(--k-accent)}
.ke-cardgrid>.ke-field>.ke-extra>summary{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-cardgrid .ku-tags-label{display:none}
.ke-speedbox{display:flex;flex-direction:column;gap:6px;border:1px solid var(--rs-line);border-radius:12px;padding:6px 10px 8px}
.ke-paces{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ke-paces input{width:100%;min-width:0}
.ke-where{display:grid;grid-template-rows:repeat(3,auto);grid-auto-flow:column;grid-auto-columns:max-content;gap:4px 18px}
.ke-where label{display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;white-space:nowrap}
.ke-sqrow{display:flex;justify-content:space-between;gap:4px}
.ke-sq,.ke-impmenu>button{-webkit-appearance:none;appearance:none;border:1px solid var(--rs-line);background:var(--k-inset);box-shadow:none;color:var(--k-text);cursor:pointer;font:inherit}
.ke-sq{display:grid;place-items:center;width:32px;height:32px;padding:0;border-radius:9px}
.ke-sq:hover{border-color:var(--k-accent)}
.ke-sq.on{background:var(--k-accent-soft);border-color:var(--k-accent);box-shadow:0 0 0 1px var(--k-accent)}
.ke-imp{position:relative}
.ke-impmenu{position:absolute;left:0;top:36px;z-index:30;display:flex;flex-direction:column;gap:2px;padding:4px;border:1px solid var(--rs-line);border-radius:10px;background:var(--rs-bg)}
.ke-impmenu[hidden]{display:none}
.ke-impmenu>button{display:flex;align-items:center;gap:8px;padding:5px 10px;border-color:transparent;border-radius:8px;white-space:nowrap;text-align:left}
.ke-impmenu>button:hover,.ke-impmenu>button.on{background:var(--k-accent-soft)}
.ke-dot{width:14px;height:14px;border-radius:50%;flex:none}
.ke-dot.background{background:var(--grey70)}
.ke-dot.normal{background:var(--active)}
.ke-dot.anchor{background:var(--fullred)}
.ke-extra>summary{cursor:pointer;font-weight:600;font-size:13px}
.ke-extra[open]>summary{margin-bottom:8px}
.ke-editor{display:flex;flex-direction:column;gap:8px;align-items:stretch;min-width:0}
.ke-seclist{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;width:100%;border:0;padding:0;background:none}
.ke-secbtn{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;width:100%;min-height:68px;padding:8px 10px;border:1px solid var(--rs-line);border-bottom:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);box-shadow:none;color:var(--k-muted);cursor:pointer;font:inherit;font-size:13px;text-align:center;min-width:0}
.ke-secbtn:hover{color:var(--k-text);border-color:var(--k-accent)}
.ke-secbtn.on{background:var(--k-accent-soft);border-color:var(--k-accent);box-shadow:none;color:var(--k-text)}
.ke-secbtn .ke-sectitle{font-weight:600;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.25}
.ke-secbtn .ke-secmeta{font-size:11px;opacity:.7;white-space:normal;line-height:1.2}
.ke-secadd{display:flex;align-items:center;justify-content:center;width:100%;min-height:68px;padding:8px 10px;border:1px dashed var(--rs-line);border-radius:12px;background:none;color:var(--k-muted);cursor:pointer;font:inherit;font-size:13px;text-align:center}
.ke-secadd:hover{color:var(--k-text);border-color:var(--k-accent);background:var(--k-accent-soft)}
.ke-secedit{display:flex;flex-direction:column;gap:6px;min-width:0}
.ke-secrow{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}
.ke-secrow>.ke-field{flex:1 1 200px}
.ke-secrow>.ke-field[hidden]{display:none}
.ke-secrow input,.ke-secrow select{width:100%;min-width:0}
.ke-page .ke-secedit textarea{width:100%;box-sizing:border-box;min-height:260px;max-height:70vh;field-sizing:content}
.ke-sectok{font-size:12px}
.ke-ru{border:1px dashed var(--rs-line);border-radius:10px;padding:6px 10px}
.ke-ru>summary{cursor:pointer;color:var(--k-muted);font-size:13px}
.ke-ru textarea{margin-top:6px;min-height:90px!important}
.ke-ru-row{display:flex;gap:6px;margin-top:6px}
.ke-ru-verdict{margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--k-accent-soft)}
.ke-ru-verdict p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.ke-attform{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding:8px;border:1px dashed var(--rs-line);border-radius:10px}
.ke-attform select,.ke-attform input{flex:1 1 160px;min-width:0}
.ke-kids{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-attform{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding:8px;border:1px dashed var(--rs-line);border-radius:10px}
.ke-attform select,.ke-attform input{flex:1 1 160px;min-width:0}
.ke-kidshead{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}
.ke-modes{display:inline-flex;gap:4px}
.ke-folders{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px}
.ke-folders .ke-chip.drop{border-color:var(--k-accent);box-shadow:0 0 0 2px var(--k-accent-line)}
.ke-folderform{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}.ke-folderform input{flex:1 1 240px;width:auto;min-width:0}
.ke-pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.ke-plist{display:flex;flex-direction:column;gap:4px}
.ke-ptile,.ke-prow{-webkit-appearance:none;appearance:none;display:flex;gap:6px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);color:var(--k-text);font:inherit;cursor:pointer;min-width:0;padding:0;overflow:hidden}
.ke-ptile{flex-direction:column;align-items:center;padding-bottom:8px}
.ke-prow{align-items:center;padding:6px 10px 6px 6px}
.ke-ptile.open,.ke-prow.open{outline:2px solid var(--k-accent);outline-offset:-1px}
.ke-pface{display:grid;place-items:center;overflow:hidden;color:var(--k-accent);background:var(--k-accent-soft);flex:none}
.ke-ptile .ke-pface{width:100%;aspect-ratio:3/4}
.ke-pwrap{position:relative;display:grid;min-width:0}
.ke-pwrap>.ke-sw{position:absolute;right:8px;top:8px;z-index:1;background:var(--k-panel)}
.ke-pwrap:not(.row){container-type:inline-size}
.ke-pwrap>.ke-pick{z-index:1;bottom:auto;top:calc((100cqw - 2px) * 4 / 3 + 1px - 36px)}
.ke-pwrap:hover>.ke-pick,.ke-pwrap>.ke-pick:focus-within{opacity:1}
.ke-pwrap.over>.ke-ptile,.ke-pwrap.over>.ke-prow{outline:2px dashed var(--k-accent);outline-offset:2px}
.ke-pwrap.row>.ke-prow{padding-right:56px}
.ke-pwrap.row>.ke-sw{top:50%;transform:translateY(-50%)}
.ke-prow .ke-pface{width:40px;height:40px;border-radius:50%}
.ke-pface img{width:100%;height:100%;object-fit:cover}
.ke-badge.on{border-color:var(--k-ok);color:var(--k-ok)}
.ke-pbar,.ke-pclone{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin-bottom:10px}
.ke-pside .ku-wlayer.ku-embedded>.ku-wcard{position:static;box-sizing:border-box;width:100%;margin:0;max-width:none;max-height:none;box-shadow:none}
.ke-page .ke-pside .ku-wlayer.ku-embedded{height:auto}
.ke-page .ke-pside .ku-wlayer.ku-embedded .ku-ccard{height:auto;overflow:visible}
.ke-page .ke-pside .ku-cbodybox,.ke-page .ke-pside .ku-cpane,.ke-page .ke-pside .ku-cnavbox{overflow:visible;max-height:none}
.ke-page .ke-pbar select{width:auto;max-width:240px;flex:0 1 220px}
.ke-parch{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ke-page .ke-archrule input{width:auto}
.ke-page .ke-archrule .ke-archdays{width:90px}
.ke-awrow{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--rs-line)}
.ke-awrow:last-child{border-bottom:0}
.ke-page .ke-parch select{width:auto;max-width:260px}
.ke-pwrap{position:relative;display:flex;min-width:0}
.ke-pwrap>button{flex:1 1 auto}
.ke-pwrap>.ke-wtick{z-index:1}
.ke-ptile.picked,.ke-prow.picked{outline:2px solid var(--k-accent);background:var(--k-accent-soft)}
.ke-archcover{background:var(--k-inset)}
.ke-shellmain{container-type:inline-size}
.ke-blocks{display:flex;flex-direction:column;gap:16px;min-width:0}
.ke-block{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-block.named{padding-top:10px;border-top:1px solid var(--rs-line)}
.ke-blockname{font-weight:600}
.ke-holds{position:absolute;left:8px;bottom:8px;padding:1px 8px;border-radius:999px;background:var(--rs-panel);border:1px solid var(--rs-line);font-size:11.5px;color:var(--k-muted)}
.ke-tile.open,.ke-erow.open{outline:2px solid var(--k-accent);outline-offset:-1px}
.ke-pane{display:grid;grid-template-columns:minmax(220px,1fr) minmax(0,1.5fr);gap:16px;align-items:start;min-width:0}
.ke-pane>*{min-width:0}
.ke-pane.wide{grid-template-columns:minmax(0,1fr)}
.ke-pane.wide>.ke-split{display:none}
/* рядом с карточкой список узкий: плитки меньше, строки без описания */
.ke-pane .ke-grid{grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.ke-pane .ke-tile .ke-kr,.ke-pane .ke-tile .ke-ft{display:none}
.ke-pane .ke-erow{grid-template-columns:auto minmax(0,1fr) auto}
.ke-pane .ke-cover{height:140px}
.ke-pane .ke-erow>:not(.ke-link):not(.ke-sw):not(:first-child){display:none}
/* одна прокрутка: открытая карточка листается вместе с окном, а список рядом держится на месте */
.ke-peek{position:fixed;inset:0;z-index:50;display:flex;justify-content:center;align-items:flex-start;padding:24px 12px;box-sizing:border-box;background:var(--k-shadow)}
.ke-peek>.ke-side.ke-peek-box{width:min(860px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:14px 16px;border:1px solid var(--k-accent);border-radius:14px;background:var(--rs-bg);backdrop-filter:blur(40px);box-shadow:0 12px 40px var(--k-shadow)}
.ke-pinbubble-none .ke-defpic svg{width:72%;height:72%}
.ke-side{container-type:inline-size;border-left:1px solid var(--rs-line);padding-left:16px;min-width:0}
.ke-pane:not(.wide)>.ke-split{position:sticky;top:150px;max-height:60vh;overflow:auto}
.ke-pane.wide>.ke-side{border-left:0;padding-left:0;max-height:none;position:static}
.ke-sidenav{display:inline-flex;gap:4px}
@container (max-width:640px){.ke-side .ke-editor,.ke-side .ke-head{grid-template-columns:minmax(0,1fr)}}
@container (max-width:760px){.ke-pane{grid-template-columns:minmax(0,1fr)}.ke-pane>.ke-split{display:none}.ke-pane>.ke-side{border-left:0;padding-left:0;max-height:none;position:static}.ke-widen{display:none}}
.ke-cardtabs{display:flex;flex-wrap:wrap;gap:4px;border-bottom:1px solid var(--rs-line)}
.ke-cardtab{-webkit-appearance:none;appearance:none;background:none;border:0;border-bottom:3px solid transparent;border-radius:0;box-shadow:none;padding:8px 14px;font:inherit;color:var(--k-muted);cursor:pointer}
.ke-cardtab:hover{color:var(--k-text)}
.ke-cardtab.on{color:var(--k-text);font-weight:600;border-bottom-color:var(--k-accent)}
.ke-crumbs{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline;font-size:13px}
.ke-crumbsep{color:var(--k-muted)}
.ke-kid{position:relative;display:flex;min-width:0}
.ke-kid>.ke-mini{flex:1 1 auto;padding-right:34px}
.ke-kid>.ke-out{position:absolute;top:6px;right:6px}
.ke-loose{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px dashed var(--rs-line);border-radius:10px}
.ke-loose p{margin:0}
.ke-looserow{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.ke-kidgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.ke-mini{-webkit-appearance:none;appearance:none;display:flex;flex-direction:column;gap:8px;align-items:stretch;text-align:left;padding:6px;border:1px solid var(--rs-line);border-radius:11px;background:var(--rs-panel);color:var(--k-text);font:inherit;cursor:pointer;min-width:0}
.ke-mini:hover{border-color:var(--k-accent)}
.ke-minicover{flex:none;width:100%;height:160px;border-radius:9px;background:var(--k-accent-soft);color:var(--k-accent);display:grid;place-items:center;overflow:hidden;position:relative}
.ke-minicover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ke-minibody{display:flex;flex-direction:column;gap:1px;min-width:0}
.ke-minibody .ke-nm{min-height:0;font-size:13.5px;-webkit-line-clamp:1}
.ke-minibody em{font-style:normal;font-size:11.5px;color:var(--k-muted)}
.ke-minitext{font-size:12px;color:var(--k-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ke-kidlist{display:flex;flex-direction:column}
.ke-kidrow{display:grid;grid-template-columns:minmax(120px,1fr) auto auto;gap:10px;align-items:baseline;padding:4px 2px;border-bottom:1px solid var(--rs-line)}
.ke-kidtext{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-person span{color:var(--k-text)}
.ke-wname{font-size:16px}
.header{position:relative}
.ke-whead{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;max-width:40%;text-align:center}
button.ke-wname{-webkit-appearance:none;appearance:none;background:none;border:1px solid transparent;border-radius:8px;padding:0 8px;color:var(--k-text);font:inherit;font-size:17px;font-weight:700;cursor:text;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button.ke-wname:hover,button.ke-wname:focus-visible{border-color:var(--k-line)}
.ke-whead input.ke-world{text-align:center;max-width:100%}
.ke-wnarr{font-size:12px;color:var(--k-muted)}
.header:has(.ke-whead) .status{position:absolute;right:18px;bottom:0;max-width:30%;font-size:11.5px;text-align:right;margin:0}
.ke-everywhere select.ke-scope{width:auto;flex:0 1 260px}
.ke-whead .ke-swrow{font-size:12px}
.header .icon.ke-passbtn.on{background:var(--k-accent-soft);border-color:var(--rs-accent);color:var(--rs-accent)}
.btn.ke-tool{width:32px;height:32px;min-height:32px;padding:0;display:inline-grid;place-items:center}
.btn.ke-tool .ku-ico,.btn.ke-tool .ku-ico svg,.btn.ke-tool .ku-ico img{width:17px;height:17px}
.ke-navline{display:flex;align-items:stretch;min-width:0}
.ke-navline .ke-navitem{flex:1 1 auto;min-width:0}
.ke-star{-webkit-appearance:none;appearance:none;flex:none;width:26px;background:none;border:0;padding:0;cursor:pointer;font-size:15px;line-height:1;color:var(--k-muted)}
.ke-star:hover,.ke-star.on{color:var(--k-accent)}
@media(max-width:760px){.ke-whead{position:static;transform:none;order:0;flex:1 1 100%;max-width:100%}}
.ke-move{padding:8px 10px;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-worlds{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-wbar{gap:10px}
.ke-wtitle{margin:0;font:700 clamp(22px,3vw,30px)/1.1 var(--k-font)}
.ke-crumbs{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ke-crumb{-webkit-appearance:none;appearance:none;background:none;border:0;padding:2px 6px;border-radius:8px;color:var(--k-muted);font:inherit;cursor:pointer}
.ke-crumb:hover,.ke-crumb.on{color:var(--k-text);background:var(--k-accent-soft)}
.ke-wgrid{grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
.ke-wtile{position:relative}
.ke-wtile .ke-cover{height:200px}
.ke-wtile .ke-kr{-webkit-line-clamp:2}
.ke-au{display:flex;flex-direction:column;gap:12px;min-width:0;max-width:760px}
.ke-au textarea,.ke-au select,.ke-au input{width:100%;box-sizing:border-box}
.ke-au h3{margin:0}
.ke-badges{display:flex;flex-wrap:wrap;gap:4px}
.ke-wtools{position:absolute;right:8px;bottom:8px;display:inline-flex;gap:4px;opacity:0;transition:opacity .12s}
.ke-wtile:hover .ke-wtools,.ke-wtools:focus-within{opacity:1}
@media (hover:none){.ke-wtools{opacity:.9}}
.ke-wtile.picked{outline:2px solid var(--k-accent)}
.ke-foldercover{background:var(--k-inset)}
.ke-foldericon{font-size:46px;line-height:1}
.ke-wtick{position:absolute;top:8px;left:8px;width:20px;height:20px;accent-color:var(--k-accent)}
.ke-wbtns{display:inline-flex;gap:6px}
.ke-wlist{display:flex;flex-direction:column;border:1px solid var(--rs-line);border-radius:12px;overflow:hidden;background:var(--rs-panel)}
.ke-wrow{display:grid;grid-template-columns:28px minmax(160px,2fr) auto minmax(80px,1fr) auto auto auto;gap:10px;align-items:center;padding:7px 12px;border-bottom:1px solid var(--rs-line)}
.ke-wrow:last-child{border-bottom:0}
.ke-wrname{display:flex;flex-direction:column;min-width:0}
.ke-wrname .muted{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width:760px){.ke-wrow{grid-template-columns:28px 1fr auto auto}.ke-wrow>:nth-child(3),.ke-wrow>:nth-child(4),.ke-wrow>:nth-child(5){display:none}}
.ke-worldedit{display:flex;flex-direction:column;gap:12px}
.ke-worldedit h3{margin:0}
.ke-wegrid{display:grid;grid-template-columns:150px minmax(0,1fr);gap:14px;align-items:start}
.ke-weimg{display:flex;flex-direction:column;gap:6px}
.ke-weimg .ke-portrait{height:150px}
.ke-wefields{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-wetwo{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px}
.ke-wefields textarea{width:100%;box-sizing:border-box}
@media (max-width:640px){.ke-wegrid{grid-template-columns:1fr}}
.ke-listhead{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px}
.ke-listhead .ke-pickbar{margin-bottom:0}
.ke-ru{border-color:var(--k-accent)!important;color:var(--k-accent)!important}
.ke-left{border:1px solid var(--k-accent);border-radius:12px;padding:6px 10px}
.ke-left summary{cursor:pointer}
.ke-leftlist{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;margin:6px 0}
.ke-leftrow{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
.ke-rowlist{display:flex;flex-direction:column;border:1px solid var(--rs-line);border-radius:12px;overflow:hidden;background:var(--rs-panel)}
.ke-erow{display:grid;grid-template-columns:28px minmax(140px,1fr) auto auto;gap:10px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--rs-line)}
.ke-erow:last-child{border-bottom:0}
.ke-erow.off{opacity:.65}
.ke-erow.picked{background:var(--k-accent-soft)}
.ke-etext{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-wtick.static{position:static;width:18px;height:18px}
@media (max-width:760px){.ke-erow{grid-template-columns:28px 1fr auto}.ke-erow>:nth-child(3){display:none}}
`;
