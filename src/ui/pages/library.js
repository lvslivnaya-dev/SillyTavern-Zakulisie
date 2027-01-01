import { tagFilter, tagRow } from '../tag-ui.js';
import { hasTags, tagKey } from '../../core/tags.js';
import { button, characterId, characterName, downloadJson, element, infoDot } from '../helpers.js';
import { libraryFocus, wardrobeFocus } from '../wardrobe-focus.js';
import { icon } from '../icons.js';
import { reflistPrompt } from '../../core/reflist-prompt.js';
import { cardIsEnglish, cardRussianSections, looksParts, textIsRussian, AU_FIELDS, CARD_SECTION_KINDS, CARD_WHEN, isRequiredSection, auIsEmpty, auPrompt, auSummary, folderAu, normalizeAu, sameAu, KEY_REGEX_MODES, tidyAlias, WARDROBE_CATEGORIES, WARDROBE_GENDERS, WARDROBE_SHELVES, cardLabel, folderPath, personalPieces, folderWithDescendants, keyFromRegex, keyToRegex, listExport, selectFromExport, makeSection, normalizeAlias, searchLibraryCharacters, searchLibraryItems, searchLocations, splitKeys } from '../../core/index.js';
import { GATE_SECTIONS, GATE_WHEN } from '../../integration/lore-gate.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import { needsSplit } from '../../core/skills-split.js';
import { renderNameWords } from '../name-words.js';
import { freshGeneration, renderGeneratePane, renderSectionBar, runGeneration } from '../card-generate-pane.js';
import { NO_FOLDER_NAME } from '../../core/location-library.js';
import { MEMBER_TYPES, addMember, liveData, removeMember } from '../../core/worlds.js';
import { CARD_LINKS_STYLE, renderCardLinks } from '../card-links-pane.js';
import { circleOf, personaGone } from '../../core/world-cards.js';
import { BOND_STYLE, plateJobs, renderBondGallery, spreadText } from '../bond-gallery.js';
import { isBond } from '../../integration/card-bonds.js';
import { recordsFromDraft, recordsToDraft, renderPersonaRecords } from '../persona-records.js';
import { LOOKS_STYLE, renderLooks } from '../persona-looks.js';
import { looksFromDraft, looksToDraft } from '../../core/persona-card.js';
import { access, canRememberFolder, pickFolder, readNotes, recallFolder, rememberFolder } from '../notes-folder.js';

/**
 * The library as a gallery, like the wardrobe: folders on the left, pictures on the
 * right, a card over the window for editing (with «Описать по картинке» — the same
 * picture model as the wardrobe). Two shelves share the folders: places and things;
 * each shelf remembers its open folder, search and card. A third shelf, the character cards, shares the same
 * folders; its card over the window is a sheet of sections (see renderCardEditor).
 */
export function createLibraryPages(ctx) {
  const render = (...args) => ctx.render(...args);
  /**
   * The sign that the model is translating: a plate on top of the shelf (places, things and cards alike) with the step it is on.
   * `work(progress)` gets a function that changes the text; the plate goes away when the work ends, whatever the end.
   */
  async function withJob(text, work) {
    const home = s;
    if (owner.job) return undefined;
    const job = owner.job = { text };
    render();
    try { return await work(next => { job.text = next; render(); }); }
    finally { if (owner.job === job) owner.job = null; render(); }
  }
  const setStatus = (...args) => ctx.setStatus(...args);
  const invoke = (name, payload = {}) => ctx.facade.invoke(name, payload);
  const act = (...args) => ctx.act(...args);

  const snapshot = () => ctx.snapshot;
  const library = () => snapshot().locationLibrary ?? { folders: [], locations: [], items: [], characters: [] };
  const IMPORTANCE_RU = { normal: 'обычная', important: 'важная', key: 'ключевая' };
  const KINDS = {
    places: { add: '+ Локация', one: 'локация', many: 'Локации', placeholder: 'Новая локация', icon: 'pin' },
    items: { add: '+ Вещь', one: 'вещь', many: 'Вещи', placeholder: 'Новая вещь', icon: 'bag' },
    characters: { add: '+ Карточка', one: 'карточка', many: 'Карточки', placeholder: 'Новый персонаж', icon: 'card' },
    personas: { add: '+ Персона', one: 'персона', many: 'Персоны', placeholder: 'Новая персона', icon: 'card' },
  };
  const ROOT_LIMIT = 120;

  const fresh = () => ({ creating: false, newName: '', newFolder: '', newFolderName: '', focusedId: '', folderId: '', query: '', openId: '', importMode: '', file: null, renaming: false, draft: null, askReplace: false, showAll: false, selecting: false, picked: new Set(), moveTo: '' });
  const shelves = { places: fresh(), items: fresh(), characters: fresh(), personas: fresh() };
  let kind = 'places';
  // The persona cards are cards of the same library (kind 'characters'); this shelf shows only them.
  let personaMode = false;
  const KIND = () => (personaMode ? KINDS.personas : KINDS[kind]);
  let s = shelves.places;
  const DESCRIBE_KEY = 'kulisy.describeOnUpload';
  // «Описывать сразу» is remembered across reloads (browser storage; when it is blocked the switch just starts off).
  let describeOnUpload = (() => { try { return globalThis.localStorage?.getItem(DESCRIBE_KEY) === '1'; } catch { return false; } })();
  const rememberDescribe = value => { describeOnUpload = value; try { globalThis.localStorage?.setItem(DESCRIBE_KEY, value ? '1' : '0'); } catch { /* storage blocked: the choice lives until reload */ } };
  /** Set while the card editor is drawn inside another window (the persona window): no overlay, no close, no folder, a gear instead. */
  let embed = null;
  let savedAt = 0; // when the open card was last saved (for the «Сохранено» mark of the embedded editor)

  const things = () => kind === 'items';
  const cards = () => kind === 'characters';
  /** What the link callbacks need to know about the shelf: places are the default, the others say who they are. */
  const shelfArg = () => (kind === 'places' ? {} : { kind });
  const entriesOf = () => (cards() ? (library().characters ?? []).filter(card => Boolean(card.persona) === personaMode) : things() ? library().items ?? [] : library().locations);
  const linkedSet = () => new Set((personaMode ? [snapshot().personaCardId].filter(Boolean) : cards() ? snapshot().linkedCharacterIds : things() ? snapshot().linkedItemIds : snapshot().linkedLocationIds) ?? []);
  const pathText = id => folderPath(library(), id).map(step => step.name).join(' › ');
  /** The folders are one tree for every shelf, the persona cards too (only the hidden home of cards with no folder is left out). */
  const foldersOf = () => library().folders.filter(folder => !folder.hidden);

  /** Run an action; a synchronous error lands in the status line too. */
  async function attempt(work, done) {
    try {
      const result = await work();
      if (done) setStatus(typeof done === 'function' ? done(result) : done);
      return result;
    } catch (error) {
      setStatus(error?.message || String(error), true);
      return undefined;
    } finally {
      render();
    }
  }

  function toggle(checked, label, onChange) {
    const input = element('input', { type: 'checkbox', className: 'ku-switch', checked: Boolean(checked), 'aria-label': label, title: label });
    input.addEventListener('change', () => onChange(input.checked));
    return input;
  }

  function iconButton(name, label, onClick) {
    const node = element('button', { type: 'button', className: 'ku-ib', 'aria-label': label, title: label }, [icon(name)]);
    node.addEventListener('click', onClick);
    return node;
  }

  /** A button that opens a hidden file input (a styled «Выбрать файлы» that always reacts). */
  function filePicker(label, { accept = 'image/*', multiple = true, directory = false, className = 'btn small', disabled = false, title = '', onFiles }) {
    const input = element('input', { type: 'file', accept, multiple, hidden: true, 'aria-label': label });
    if (directory) input.setAttribute('webkitdirectory', '');
    input.addEventListener('change', () => { const files = [...(input.files ?? [])]; input.value = ''; if (files.length) onFiles(files); });
    const trigger = button(label, className, () => input.click());
    if (title) trigger.title = title;
    trigger.disabled = disabled;
    return element('span', { className: 'ku-filepick' }, [trigger, input]);
  }

  /** A small picture button that opens the file dialog (for the portrait of a card). */
  function portraitPicker(label, onFiles) {
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': label });
    input.addEventListener('change', () => { const files = [...(input.files ?? [])]; input.value = ''; if (files.length) onFiles(files); });
    return element('span', { className: 'ku-filepick' }, [iconButton('image', label, () => input.click()), input]);
  }

  /** New entries from pictures, in the open folder. */
  let whoCache = { at: 0, text: '' };
  /** Who translates now, for the hint of the button (asked once in a while, not on every redraw). */
  const modelOfTranslation = () => {
    if (!whoCache.text || Date.now() - whoCache.at > 15000) {
      try { whoCache = { at: Date.now(), text: String(invoke('onWhoDoes', { purpose: 'translation' }) ?? 'основная модель чата') }; } catch { whoCache = { at: Date.now(), text: 'основная модель чата' }; }
    }
    return whoCache.text;
  };
  async function addPictures(files) {
    if (!s.folderId) { setStatus('Сначала откройте папку слева: туда лягут картинки.', true); return; }
    const images = files.filter(file => /^image\//.test(file.type)).slice(0, 30);
    if (!images.length) { setStatus('Это не картинки.', true); return; }
    let added = 0;
    for (const file of images) {
      try {
        const imageDataUrl = await fileToDataUrl(file);
        setStatus(`Сохраняю картинку ${added + 1} из ${images.length}…`);
        await invoke('onLibraryAddFromImage', { kind, folderId: s.folderId, imageDataUrl, describe: describeOnUpload });
        added += 1;
      } catch (error) {
        setStatus(error?.message || 'Картинка не добавилась', true);
      }
    }
    if (added) setStatus(`Добавлено: ${added}${describeOnUpload ? '' : '. Описание — в карточке, кнопкой «Описать по картинке»'}`);
    render();
  }

  /** Pictures dropped into the folder «Библиотека» on the computer become places and things (onLibraryImportInbox). */
  let inboxBusy = false;
  function importInbox() {
    if (inboxBusy) return;
    inboxBusy = true;
    render();
    attempt(async () => {
      await invoke('onWardrobeInboxRefresh', {});
      return act('onLibraryImportInbox', {
        describe: describeOnUpload,
        onProgress: (done, total, stage) => setStatus(stage === 'describe' ? `Описываю картинки из папки: ${done} из ${total}…` : `Делаю записи из папки: ${done} из ${total}…`),
      }, 'library-import-inbox');
    }, result => {
      if (!result) return '';
      const notes = [`новых записей: ${result.added}`];
      if (result.described) notes.push(`описано: ${result.described}`);
      if (result.failed) notes.push(`не вышло: ${result.failed}`);
      if (result.undescribed) notes.push(`не описалось: ${result.undescribed} (опишите в записи)`);
      if (result.skipped.length) notes.push(`пропущено (непонятная папка): ${result.skipped.length} — ${result.skipped[0].problem}`);
      return `Из папки: ${notes.join(', ')}`;
    }).finally(() => { inboxBusy = false; render(); });
  }

  function renderInboxBanner() {
    const inbox = snapshot().libraryInbox;
    if (!inbox?.available || !inbox.count || cards()) return null;
    const take = button(inboxBusy ? 'Забираю…' : 'Забрать', 'btn primary small', importInbox, 'Сделать записи из картинок папки «Библиотека»');
    take.disabled = inboxBusy;
    return element('div', { className: 'ku-row ku-inbox' }, [
      icon('download'),
      element('span', { text: `В папке «Библиотека» новых картинок: ${inbox.count}. Тип и папку записи получат по тому, где лежит картинка («Места» или «Вещи», дальше папки библиотеки); имя возьмётся из названия файла. Сами картинки останутся на месте.${describeOnUpload ? ' Модель сразу их опишет.' : ''}` }),
      element('span', { className: 'ku-push' }),
      take,
    ]);
  }

  // ---- The page ------------------------------------------------------------------

  /** The library of `shelf` ('places' | 'items'). */
  /** The world whose shelf the questionnaires are being loaded on ('' = none). */
  let importWorld = '';

  /** Which shelf the page draws: everything below (the notes bar, the gallery, the windows) follows it. */
  function useShelf(shelf) {
    personaMode = shelf === 'personas';
    kind = shelf === 'items' ? 'items' : shelf === 'characters' || personaMode ? 'characters' : 'places';
    s = shelves[personaMode ? 'personas' : kind];
  }

  function renderLibrary(shelf = 'places') {
    useShelf(shelf);
    // what was last open inside the encyclopedia does not open by itself in the library's own window
    if (s.inside) { s.inside = false; s.openId = ''; }
    const lib = library();
    if (s.folderId && !lib.folders.some(folder => folder.id === s.folderId)) { s.folderId = ''; s.renaming = false; }
    if (s.openId && !entriesOf().some(entry => entry.id === s.openId)) { s.openId = ''; s.draft = null; }
    const view = element('div', { className: 'ku-library ku-lib' });
    if (s.job) view.append(element('div', { className: 'ku-genbadge ku-joblane', role: 'status' }, [element('span', { className: 'ku-genspin', 'aria-hidden': 'true' }), element('span', { text: s.job.text })]));

    const search = element('input', { type: 'search', value: s.query, placeholder: 'Поиск', 'aria-label': cards() ? 'Поиск карточки' : things() ? 'Поиск вещи' : 'Поиск локации', className: 'ku-search' });
    search.addEventListener('change', () => { s.query = search.value; render(); });
    const needFolder = s.folderId ? '' : 'Сначала откройте папку слева';
    // A card is made on a small form: its name and its folder (an existing one or a new one), so it works with no folder open too.
    // Locations and things: with a folder open the entry appears there at once; with none open the same small form asks for a name and a folder.
    // «+»: the entry opens EMPTY at once, in every shelf. With a folder open it goes there; in «Вся библиотека» it goes to the folder
    // «Без папки» (made by the library once, when it is first needed); a persona's card needs no folder at all.
    const addEmpty = button(KIND().add, 'btn primary small', () => attempt(async () => {
      const fields = { folderId: s.folderId };
      const entry = cards()
        ? await invoke('onLibraryAddCharacter', { ...fields, name: '', ...(personaMode ? { persona: true } : {}) })
        : things()
          ? await invoke('onLibraryAddItem', { ...fields, name: KIND().placeholder })
          : await invoke('onLibraryAddLocation', { ...fields, name: KIND().placeholder });
      if (entry) { s.openId = entry.id; s.draft = null; s.selSection = ''; s.creating = false; s.focusedId = ''; }
    }), s.folderId || personaMode ? 'Пустая запись откроется сразу: впишите имя и заполните' : 'Пустая запись откроется сразу и ляжет в папку «Без папки» (откройте папку слева, чтобы создавать в ней)');
    const importMenu = element('select', { 'aria-label': 'Импорт' }, [
      element('option', { value: '', text: 'Импорт…' }),
      element('option', { value: 'markdown', text: personaMode ? 'Из папки персон (Obsidian / Markdown)' : cards() ? 'Из папки анкет (Obsidian / Markdown)' : 'Из папки заметок (Obsidian / Markdown)' }),
      ...(personaMode ? [] : [element('option', { value: 'json', text: 'Из файла Закулисья (.json)' })]),
    ]);
    importMenu.value = s.importMode;
    importMenu.addEventListener('change', () => { s.importMode = importMenu.value; render(); });
    const exportButton = button('Экспорт', 'btn small', () => {
      try {
        const text = invoke('onLibraryExport', { folderId: s.folderId });
        downloadJson(JSON.parse(text), s.folderId ? `kulisy-library-${folderPath(lib, s.folderId).at(-1)?.name ?? 'folder'}.json` : 'kulisy-library.json');
      } catch (error) { setStatus(error?.message || 'Не удалось выгрузить', true); }
    }, s.folderId ? 'Выгрузить эту папку (локации, вещи и карточки)' : 'Выгрузить всю библиотеку (локации, вещи и карточки)');
    const auto = element('input', { type: 'checkbox', className: 'ku-switch', checked: describeOnUpload, 'aria-label': 'Описывать картинки сразу' });
    auto.addEventListener('change', () => rememberDescribe(auto.checked));
    view.append(element('div', { className: 'ku-row ku-wtools' }, [
      search,
      addEmpty,
      ...(!cards() && !personaMode && snapshot().libraryInbox?.available ? [button(inboxBusy ? 'Забираю…' : 'Из папки', 'btn small', importInbox, 'Забрать картинки, которые вы положили в папку «Библиотека» на компьютере (Места / Вещи → папки библиотеки)')] : []),
      button(s.selecting ? 'Готово' : 'Выбрать', s.selecting ? 'btn primary small' : 'btn small', () => { s.selecting = !s.selecting; s.picked.clear(); render(); }, `Отметить несколько: ${cards() ? 'карточки' : things() ? 'вещи' : 'локации'}, чтобы перенести их в другую папку, перевести на английский или удалить`),
      ...(personaMode ? [button('Из таверны', 'btn small', () => attempt(() => act('onPersonaTavernImport', {}, 'persona-tavern-import'), result => `Персон из таверны: добавлено ${result?.added ?? 0}, уже были ${result?.skipped ?? 0}`), 'Сделать карточки из персон таверны: имя, картинка и описание (в Public Info). Описание в самой таверне остаётся, его можно очистить на странице «Персона»')] : []),
      // Always on the page (not only when something is Russian): it checks the whole shelf and translates what is left.
      Object.assign(button(s.job ? 'Идёт перевод…' : 'Проверить записи на перевод и перевести непереведённое', 'btn small', () => attempt(() => withJob('Проверяю записи…', progress => invoke('onLibraryTranslateMissing', { kind: cards() ? 'characters' : things() ? 'items' : 'places', persona: personaMode, folderId: s.folderId, onProgress: progress })),
        result => (result && result.done?.length ? `Проверено записей: ${result.checked}, переведено: ${result.done.length}${result.failed?.length ? `, не удалось: ${result.failed.length}` : ''}` : '')),
      (s.folderId ? 'Работает на открытую папку (и папки внутри неё). ' : 'Папка не открыта: работает на всю полку. ') + `Переводит: ${modelOfTranslation()}. ` + 'Просмотреть записи: что уже на английском, оставить как есть; всё, что ещё на русском (разделы карточек, описание и черты локаций вместе с подлокациями), перевести моделью. Перед переводом будет один вопрос'), { disabled: Boolean(s.job) }),
      importMenu,
      exportButton,
      ...(cards() ? [] : [element('label', { className: 'ku-inline ku-small', title: 'Сразу просить модель описать новые картинки (тратит запрос на каждую)' }, [auto, 'описывать сразу'])]),
    ]));
    if (s.creating && (cards() || !s.folderId)) view.append(renderNewCard());
    if (s.importMode) view.append(renderImport());
    const inboxBanner = personaMode ? null : renderInboxBanner();
    if (inboxBanner) view.append(inboxBanner);

    const body = element('div', { className: 'ku-wbody' });
    body.append(renderFolders(), renderGallery());
    view.append(body);
    const opened = entriesOf().find(entry => entry.id === s.openId);
    if (opened) view.append(renderEditor(opened));
    else s.focusedId = '';
    return view;
  }

  /** The form of a new card: a name and a folder. The card opens at once to be filled in. */
  function renderNewCard() {
    const lib = library();
    const box = element('div', { className: 'card ku-import ku-newcard' });
    if (!s.newFolder) s.newFolder = s.folderId || (personaMode ? '' : foldersOf()[0]?.id ?? '__new');
    const name = element('input', { type: 'text', value: s.newName, 'aria-label': cards() ? 'Имя персонажа' : 'Название', placeholder: cards() ? 'Как зовут: Сано Манджиро' : things() ? 'Например: Старый ключ' : 'Например: Таверна «Белый олень»' });
    name.addEventListener('input', () => { s.newName = name.value; });
    const folder = element('select', { 'aria-label': 'Папка новой карточки' }, [
      ...(personaMode ? [element('option', { value: '', text: 'Без папки', selected: !s.newFolder })] : []),
      ...foldersOf().map(item => element('option', { value: item.id, text: pathText(item.id), selected: item.id === s.newFolder })),
      element('option', { value: '__new', text: '＋ Новая папка…', selected: s.newFolder === '__new' }),
    ]);
    folder.addEventListener('change', () => { s.newFolder = folder.value; render(); });
    const folderName = element('input', { type: 'text', value: s.newFolderName, 'aria-label': 'Название новой папки', placeholder: 'Например, фандом: Токийские мстители' });
    folderName.addEventListener('input', () => { s.newFolderName = folderName.value; });
    const create = () => attempt(async () => {
      let folderId = s.newFolder;
      if (folderId === '__new') {
        const made = await invoke('onLibraryAddFolder', { name: s.newFolderName, parentId: '' });
        folderId = made.id;
      }
      const entry = cards()
        ? await invoke('onLibraryAddCharacter', { folderId, name: s.newName, ...(personaMode ? { persona: true } : {}) })
        : things()
          ? await invoke('onLibraryAddItem', { folderId, name: s.newName })
          : await invoke('onLibraryAddLocation', { folderId, name: s.newName });
      s.folderId = folderId;
      s.creating = false; s.newName = ''; s.newFolderName = '';
      if (entry) { s.openId = entry.id; s.draft = null; s.selSection = ''; }
    });
    name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); create(); } });
    box.append(
      element('h3', { text: cards() ? 'Новая карточка' : things() ? 'Новая вещь' : 'Новая локация' }),
      ...(cards() ? [] : [element('p', { className: 'muted ku-small', text: 'Запись появится в выбранной папке и откроется для заполнения.' })]),
      ...(!cards() ? [] : [element('p', { className: 'muted ku-small', text: 'Карточка получит разделы анкеты (основа, внешность, голос…), заполнишь их в следующем окне. В одной папке два персонажа с одним именем не помещаются, в разных папках можно.' })]),
      element('div', { className: 'field' }, [element('label', { text: cards() ? 'Имя' : 'Название' }), name]),
      element('div', { className: 'field' }, [element('label', { text: 'Папка' }), folder]),
      ...(s.newFolder === '__new' ? [element('div', { className: 'field' }, [element('label', { text: 'Название новой папки' }), folderName])] : []),
      element('div', { className: 'ku-row' }, [button('Создать и открыть', 'btn primary small', create), button('Отмена', 'btn small', () => { s.creating = false; render(); })]),
    );
    if (!s.newName) setTimeout(() => { if (name.isConnected) name.focus({ preventScroll: true }); }, 0);
    return box;
  }

  /** Folders as a tree on the left; the new-folder field goes into the open one. */
  function renderFolders() {
    const lib = library();
    const nav = element('nav', { className: 'ku-wsec ku-lsec', 'aria-label': 'Папки' });
    const all = entriesOf();
    const count = folderId => { const ids = folderWithDescendants(lib, folderId); return all.filter(entry => ids.has(entry.folderId)).length; };
    const root = element('button', { type: 'button', className: `ku-wsb ku-lroot${!s.folderId ? ' on' : ''}`, 'aria-current': !s.folderId ? 'true' : null }, [element('span', { text: 'Вся библиотека' }), element('i', { text: String(all.length) })]);
    root.addEventListener('click', () => { s.folderId = ''; s.renaming = false; render(); });
    nav.append(root);
    const walk = (parentId, depth) => {
      for (const folder of foldersOf().filter(item => (item.parentId ?? '') === parentId)) {
        const on = s.folderId === folder.id;
        const node = element('button', { type: 'button', className: `ku-wsb ku-folder${on ? ' on' : ''}`, 'aria-current': on ? 'true' : null, style: { paddingLeft: `${10 + depth * 14}px` } },
          [element('span', { className: 'ku-fname' }, [icon('folder'), element('span', { text: folder.name })]), element('i', { text: String(count(folder.id)) })]);
        node.addEventListener('click', () => { s.folderId = folder.id; s.renaming = false; s.query = ''; render(); });
        nav.append(node);
        if (depth < 6) walk(folder.id, depth + 1);
      }
    };
    walk('', 0);
    const name = element('input', { type: 'text', placeholder: s.folderId ? 'Подпапка…' : 'Новая папка…', 'aria-label': 'Название новой папки' });
    const add = () => attempt(async () => {
      const folder = await invoke('onLibraryAddFolder', { name: name.value, parentId: s.folderId });
      if (folder?.id) s.folderId = folder.id;
    }, 'Папка создана');
    name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); add(); } });
    nav.append(element('div', { className: 'ku-lnew' }, [name, button('+ Папка', 'btn small', add, s.folderId ? 'Создать внутри открытой папки' : 'Создать папку верхнего уровня')]));
    return nav;
  }

  /** The bar of the choosing mode: how many cards are ticked, what to do with them. `list` is what the gallery shows now. */
  function renderPickBar(list) {
    const lib = library();
    const ids = new Set(entriesOf().map(entry => entry.id));
    for (const id of [...s.picked]) if (!ids.has(id)) s.picked.delete(id);
    const folder = element('select', { 'aria-label': 'Папка, куда перенести' }, [
      element('option', { value: '', text: 'Перенести в папку…' }),
      ...foldersOf().map(item => element('option', { value: item.id, text: pathText(item.id), selected: item.id === s.moveTo })),
    ]);
    folder.addEventListener('change', () => { s.moveTo = folder.value; render(); });
    const move = Object.assign(button('Перенести', 'btn small', () => attempt(async () => {
      const result = await invoke('onLibraryMoveEntries', { kind, ids: [...s.picked], folderId: s.moveTo });
      if (!result.skipped.length) s.picked.clear();
      else { s.picked = new Set(result.skipped.map(item => item.id)); throw new Error(`Перенесено: ${result.moved.length}. Остались на месте (имя занято в той папке): ${result.skipped.map(item => item.name).join(', ')}`); }
      return result;
    }, result => `Перенесено: ${result?.moved?.length ?? 0}`)), { disabled: !s.picked.size || !s.moveTo });
    const remove = Object.assign(button('Удалить', 'btn small danger', () => attempt(async () => {
      const removed = await invoke('onLibraryRemoveEntries', { kind, ids: [...s.picked] });
      if (removed) s.picked.clear();
      return removed;
    }, removed => (removed ? `Удалено: ${removed}` : ''))), { disabled: !s.picked.size });
    const translate = Object.assign(button('Перевести на английский', 'btn small', () => attempt(async () => {
      const result = await withJob('Перевожу отмеченные…', progress => invoke('onLibraryTranslateEntries', { kind, ids: [...s.picked], onProgress: progress }));
      if (result?.done?.length) s.picked.clear();
      return result;
    }, result => (result?.done?.length ? `Переведено: ${result.done.length}` : 'Переводить нечего: уже на английском или нет текста'))), { disabled: !s.picked.size });
    translate.title = 'Каждую отмеченную переведёт модель: описание и черты (у карточек разделы); русский текст заменится переводом';
    return element('div', { className: 'ku-pickbar' }, [
      element('strong', { className: 'ku-small', text: `Выбрано: ${s.picked.size}` }),
      button('Все в списке', 'btn small', () => { for (const entry of list) s.picked.add(entry.id); render(); }, 'Отметить все карточки, которые сейчас на экране (открытая папка с подпапками или результат поиска)'),
      button('Снять всё', 'btn small', () => { s.picked.clear(); render(); }),
      element('span', { className: 'ku-push' }),
      translate, folder, move, remove,
    ]);
  }

  function renderGallery() {
    const lib = library();
    const gallery = element('div', { className: 'ku-wgal' });
    const linked = linkedSet();
    const query = s.query.trim();
    let list;
    if (query) {
      list = cards() ? searchLibraryCharacters(lib, query) : things() ? searchLibraryItems(lib, query) : searchLocations(lib, query);
      // a tag typed into the search finds its cards too
      const wanted = tagKey(query.replace(/^#/, ''));
      list = [...list, ...entriesOf().filter(entry => !list.some(found => found.id === entry.id) && (entry.tags ?? []).some(tag => tagKey(tag).includes(wanted)))];
      gallery.append(element('div', { className: 'ku-row' }, [
        element('h3', { className: 'ku-ltitle', text: `Найдено · ${list.length}` }),
        button('Сбросить поиск', 'btn small', () => { s.query = ''; render(); }),
      ]));
    } else if (s.folderId) {
      const ids = folderWithDescendants(lib, s.folderId);
      list = entriesOf().filter(entry => ids.has(entry.folderId));
      const on = list.filter(entry => linked.has(entry.id)).length;
      const total = list.length;
      gallery.append(element('div', { className: 'ku-row ku-lhead' }, [
        ...renderFolderTitle(),
        element('span', { className: 'muted ku-small', text: `${on} из ${total} в этом чате` }),
        element('span', { className: 'ku-push' }),
        button('Включить все', 'btn small', () => attempt(() => act('onLibraryLink', { folderId: s.folderId, on: true, kind }, 'library-link'), result => `Включено: ${result ?? 0}`)),
        button('Выключить все', 'btn small', () => attempt(() => act('onLibraryLink', { folderId: s.folderId, on: false, kind }, 'library-link'))),
      ]));
      if (!personaMode && s.auOpen === s.folderId) gallery.append(renderFolderAu(lib.folders.find(item => item.id === s.folderId)));
    } else {
      list = entriesOf();
      gallery.append(element('div', { className: 'ku-row ku-lhead' }, [
        element('h3', { className: 'ku-ltitle', text: 'Вся библиотека' }),
        element('span', { className: 'muted ku-small', text: personaMode ? '' : lib.folders.length ? 'Откройте папку слева — туда лягут новые картинки и записи.' : '' }),
      ]));
    }
    s.tags ??= new Set();
    const bar = tagFilter(list, s.tags, render);
    if (bar) gallery.append(bar);
    list = list.filter(entry => hasTags(entry, s.tags));
    // Places: a part of a place (a room of a house) is shown inside the card of the house, not in the common gallery — unless it stands alone here.
    if (!query && !s.tags.size && !cards() && !things()) {
      const here = new Set(list.map(entry => entry.id));
      list = list.filter(entry => !(entry.parentId && here.has(entry.parentId)));
    }
    const shown = !query && !s.tags.size && !s.folderId && !s.showAll ? list.slice(0, ROOT_LIMIT) : list;
    const grid = element('div', { className: `ku-tiles ku-ltiles ${kind}` }, shown.map(entry => tile(entry, linked)));
    if (s.folderId && !query) {
      grid.append(filePicker('Перетащите картинки сюда или нажмите', { className: 'ku-tile ku-drop', onFiles: addPictures }));
      grid.addEventListener('dragover', event => { event.preventDefault(); grid.classList.add('over'); });
      grid.addEventListener('dragleave', () => grid.classList.remove('over'));
      grid.addEventListener('drop', event => { event.preventDefault(); grid.classList.remove('over'); addPictures([...(event.dataTransfer?.files ?? [])]); });
    }
    if (s.selecting) gallery.append(renderPickBar(list));
    gallery.append(grid);
    if (shown.length < list.length) gallery.append(button(`Показать все (${list.length})`, 'btn small', () => { s.showAll = true; render(); }));
    if (!list.length && !s.folderId && !query) {
      gallery.append(element('div', { className: 'empty', text: personaMode ? 'Персон пока нет. Нажмите «+ Персона» или «Из таверны»: карточки получат имена и описания ваших персон.' : lib.folders.length
        ? `${KIND().many} пока нет. Откройте папку слева и добавьте картинки или «${KIND().add}».`
        : `Библиотека пуста. Создайте папку слева (например, по фандому), потом добавьте в неё картинки — или импортируйте. Папки общие у локаций, вещей и карточек.` }));
    } else if (!list.length && query) {
      gallery.append(element('div', { className: 'empty', text: 'Ничего не найдено.' }));
    }
    return gallery;
  }

  /**
   * The AU of the open folder: four short notes (see core/au-notes.js). Loose notes can be pasted and sorted into the fields by the model.
   * What is written here is read whenever a card is written into this folder or any folder inside it.
   */
  function renderFolderAu(folder) {
    if (s.auDraft?.folderId !== folder.id) s.auDraft = { folderId: folder.id, fields: normalizeAu(folder.au), raw: '', extra: [], busy: false };
    const d = s.auDraft;
    const parent = folder.parentId ? folderAu(library(), folder.parentId) : null;
    const panel = element('div', { className: 'ku-aupanel' }, [
      element('strong', { text: `АУ папки «${folder.name}»` }),
      element('p', { className: 'ku-hint', text: 'По желанию. Это читается, когда карточку пишут в эту папку или в любую папку внутри неё. Подпапка добавляет своё к АУ внешней, так что можно держать папку фандома и в ней папки отдельных АУ. Если карточку переносят сюда из папки с другим АУ, предложат перестроить её.' }),
      ...(parent && !auIsEmpty(parent) ? [element('p', { className: 'ku-hint', text: `Уже действует от внешних папок: ${auSummary(parent, 300)}` })] : []),
    ]);
    const raw = element('textarea', { rows: 4, value: d.raw, placeholder: 'Напишите как удобно, хоть сплошным текстом: «современное АУ, все учатся в одном универе, банд нет, Эмму жив, Майки не знает Дракена»', 'aria-label': 'АУ своими словами', disabled: d.busy });
    raw.addEventListener('input', () => { d.raw = raw.value; });
    const sort = button(d.busy ? 'Разбираю…' : 'Разобрать по полям', 'btn small', async () => {
      if (!d.raw.trim()) { setStatus('Сначала напишите АУ своими словами.', true); return; }
      d.busy = true; render();
      try {
        const done = await invoke('onFolderAuParse', { text: d.raw, folderName: folder.name });
        // what is already in a field stays; the new text is added after it
        for (const field of AU_FIELDS) {
          const add = done.au[field.id];
          if (!add) continue;
          d.fields[field.id] = d.fields[field.id] && !d.fields[field.id].includes(add) ? `${d.fields[field.id]}
${add}` : (d.fields[field.id] || add);
        }
        d.extra = done.extra ?? [];
        d.raw = '';
        setStatus('Разобрано по полям: проверьте и нажмите «Сохранить АУ».');
      } catch (error) { setStatus(error?.message || String(error), true); }
      finally { d.busy = false; render(); }
    }, 'Модель разложит ваш текст по четырём полям ниже; ничего не сохраняется, пока вы не нажмёте «Сохранить АУ»');
    // Templates: an AU written once is kept under a name and taken into any folder (nothing changes in the folder until «Сохранить АУ»).
    const templates = library().auTemplates ?? [];
    const pick = element('select', { 'aria-label': 'Шаблон АУ', disabled: d.busy }, [
      element('option', { value: '', text: templates.length ? '— выбрать шаблон —' : '— шаблонов пока нет —' }),
      ...templates.map(item => element('option', { value: item.id, text: item.name, selected: item.id === d.tplPick })),
    ]);
    pick.addEventListener('change', () => { d.tplPick = pick.value; render(); });
    const chosen = templates.find(item => item.id === d.tplPick);
    const tplName = element('input', { type: 'text', value: d.tplName ?? '', placeholder: chosen ? chosen.name : 'Название шаблона, например «Универ»', 'aria-label': 'Название шаблона АУ', maxLength: 80, disabled: d.busy });
    tplName.addEventListener('input', () => { d.tplName = tplName.value; });
    panel.append(element('div', { className: 'ku-fld ku-autpl' }, [
      element('label', { className: 'ku-clabel', text: 'Шаблоны АУ' }),
      element('div', { className: 'ku-row' }, [
        pick,
        Object.assign(button('Взять шаблон', 'btn small', () => { if (!chosen) return; d.fields = normalizeAu(chosen.au); d.extra = []; setStatus(`Шаблон «${chosen.name}» подставлен в поля. Проверьте и нажмите «Сохранить АУ».`); render(); }, 'Поля ниже заменятся текстом шаблона; в папке ничего не меняется, пока вы не нажмёте «Сохранить АУ»'), { disabled: !chosen || d.busy }),
        Object.assign(button('Удалить шаблон', 'btn small', () => attempt(async () => { await invoke('onLibraryRemoveAuTemplate', { id: chosen.id }); d.tplPick = ''; }, 'Шаблон удалён'), 'Удалить выбранный шаблон (папки, где он уже сохранён, не меняются)'), { disabled: !chosen || d.busy }),
      ]),
      element('div', { className: 'ku-row' }, [
        tplName,
        Object.assign(button('Сохранить как шаблон', 'btn small', () => attempt(async () => {
          const name = (d.tplName ?? '').trim() || chosen?.name || '';
          if (!name) throw new Error('Впишите название шаблона.');
          await invoke('onLibrarySaveAuTemplate', { name, au: d.fields });
          d.tplName = '';
          d.tplPick = (library().auTemplates ?? []).find(item => item.name.toLocaleLowerCase('ru-RU') === name.toLocaleLowerCase('ru-RU'))?.id ?? '';
        }, 'Шаблон сохранён'), 'Сохранить то, что написано в полях ниже. Такое же название заменит старый шаблон'), { disabled: d.busy }),
      ]),
    ]));
    panel.append(
      element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: 'Своими словами' }), raw]),
      element('div', { className: 'ku-row' }, [sort]),
      ...(d.extra.length ? [element('p', { className: 'ku-hint', text: `Про отдельных героев (впишите в их карточки, а не сюда): ${d.extra.join('; ')}` })] : []),
    );
    for (const field of AU_FIELDS) {
      const area = element('textarea', { rows: 2, value: d.fields[field.id], placeholder: field.placeholder, 'aria-label': field.label, disabled: d.busy });
      area.addEventListener('input', () => { d.fields[field.id] = area.value; });
      panel.append(element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: field.label }), area, element('span', { className: 'ku-hint', text: field.hint })]));
    }
    panel.append(element('div', { className: 'ku-row' }, [
      Object.assign(button('Сохранить АУ', 'btn primary small', () => attempt(async () => { await invoke('onLibraryUpdateFolder', { folderId: folder.id, changes: { au: d.fields } }); s.auOpen = ''; s.auDraft = null; }, 'АУ папки сохранено')), { disabled: d.busy }),
      button('Закрыть', 'btn small', () => { s.auOpen = ''; s.auDraft = null; render(); }),
      button('Очистить АУ', 'btn small', () => { d.fields = normalizeAu({}); render(); }, 'Очистить поля (сохранится, когда нажмёте «Сохранить АУ»)'),
    ]));
    return panel;
  }

  /** The open folder's name with rename / delete. */
  function renderFolderTitle() {
    const folder = library().folders.find(item => item.id === s.folderId);
    if (!folder) return [];
    if (s.renaming) {
      const input = element('input', { type: 'text', value: folder.name, 'aria-label': 'Новое название папки' });
      const save = () => { s.renaming = false; attempt(() => invoke('onLibraryUpdateFolder', { folderId: s.folderId, changes: { name: input.value } }), 'Папка переименована'); };
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); save(); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); s.renaming = false; render(); }
      });
      setTimeout(() => { input.focus(); input.select(); }, 0);
      return [element('span', { className: 'ku-rename' }, [input, button('Сохранить', 'btn primary small', save), button('Отмена', 'btn small', () => { s.renaming = false; render(); })])];
    }
    return [
      element('h3', { className: 'ku-ltitle', text: pathText(folder.id) }),
      iconButton('edit', 'Переименовать папку', () => { s.renaming = true; render(); }),
      ...(personaMode ? [] : [button(folder.au ? 'АУ папки ✓' : 'АУ папки', `btn small${s.auOpen === folder.id ? ' primary' : ''}`, () => { s.auOpen = s.auOpen === folder.id ? '' : folder.id; s.auDraft = null; render(); }, 'Изменения АУ: читаются, когда карточку пишут в эту папку; если карточку переносят сюда из другой папки, предложат перестроить её под это АУ')]),
      iconButton('close', 'Удалить папку', async () => {
        const removed = await attempt(() => invoke('onLibraryRemoveFolder', { folderId: s.folderId }));
        if (removed) { s.folderId = folder.parentId ?? ''; render(); }
      }),
    ];
  }

  function cover(entry) {
    return element('span', { className: 'ku-pic ku-nopic', 'aria-hidden': 'true' }, [icon(KIND().icon), element('span', { className: 'ku-letter', text: entry.name.slice(0, 1) })]);
  }

  function picture(entry) {
    // A persona card with no picture of its own shows the picture of the persona in the tavern (as the open card does).
    if (!entry.image && personaMode && entry.avatar) {
      // the file keeps its name when the picture is replaced: a fresh address every half minute shows the new one
      const stamp = Math.floor(Date.now() / 30000);
      const ph = element('img', { className: 'ku-pic', src: `/User Avatars/${encodeURIComponent(entry.avatar)}?t=${stamp}`, alt: '', loading: 'lazy', draggable: false });
      ph.addEventListener('error', () => ph.replaceWith(cover(entry)), { once: true });
      return ph;
    }
    if (!entry.image) return cover(entry);
    const img = element('img', { className: 'ku-pic', src: imageUrl(entry.image), alt: '', loading: 'lazy', draggable: false });
    // A picture from another computer's library (an imported file) is not on this server.
    img.addEventListener('error', () => img.replaceWith(cover(entry)), { once: true });
    return img;
  }

  /** The sections as the card lists them: the everyday skills stand inside «Навыки». */
  function oneSkills(entry) {
    const all = entry.sections ?? [];
    const daily = all.find(section => section.kind === 'daily');
    if (!daily || !all.some(section => section.kind === 'skills')) return all;
    return all.filter(section => section !== daily).map(section => (section.kind === 'skills' && !section.text.trim() ? { ...section, text: daily.text } : section));
  }

  function tile(entry, linked) {
    const on = linked.has(entry.id);
    const card = element('div', { className: `ku-place-card ku-ltile${s.openId === entry.id ? ' on' : ''}` });
    const sub = cards()
      ? `${oneSkills(entry).filter(section => !isBond(section) && (section.text.trim() || (section.kind === 'relationships' && entry.sections.some(item => isBond(item) && item.text.trim())))).length} из ${oneSkills(entry).filter(section => !isBond(section)).length} разделов заполнено${cardIsEnglish(entry) ? ' · English' : ''}`
      : things()
        ? (entry.ownerName ? `обычно у: ${entry.ownerName}` : 'без хозяина')
        : (() => {
          const parts = library().locations.filter(item => item.parentId === entry.id).length;
          const where = entry.parentId ? `в ${library().locations.find(item => item.id === entry.parentId)?.name ?? '…'}` : (entry.traits[0] ?? 'без места выше');
          return parts ? `подлокаций: ${parts}${entry.parentId ? ` · ${where}` : ''}` : where;
        })();
    const open = element('button', { type: 'button', className: 'ku-place-open', 'aria-label': `${entry.name} — открыть` }, [
      picture(entry),
      element('span', { className: 'ku-ltext' }, [
        element('strong', { text: entry.name }),
        element('span', { className: 'muted ku-small', text: sub }),
        ...(things() && entry.importance !== 'normal' ? [element('span', { className: 'ku-chip told', text: IMPORTANCE_RU[entry.importance] })] : []),
        ...(cards() && entry.source?.stale ? [element('span', { className: 'ku-chip ku-stale', text: 'изменилась в Obsidian' })] : []),
        ...(!cards() && entry.lang === 'en' ? [element('span', { className: 'ku-chip told', text: 'English' })] : []),
      ]),
    ]);
    if (on) open.append(element('span', { className: 'ku-worn', text: 'в чате' }));
    // A picture without opening the card: a small button on the tile, or an image dragged onto it.
    const setPicture = files => attempt(async () => invoke('onLibrarySetImage', { kind, id: entry.id, imageDataUrl: await fileToDataUrl(files[0]) }), 'Картинка сохранена');
    if (!s.selecting) {
      const pick = portraitPicker(entry.image ? 'Заменить картинку' : 'Поставить картинку', setPicture);
      pick.classList.add('ku-tilepic');
      if (!entry.image) pick.classList.add('empty');
      card.append(pick);
      card.addEventListener('dragover', event => { if ([...(event.dataTransfer?.types ?? [])].includes('Files')) { event.preventDefault(); card.classList.add('over'); } });
      card.addEventListener('dragleave', () => card.classList.remove('over'));
      card.addEventListener('drop', event => {
        const files = [...(event.dataTransfer?.files ?? [])].filter(file => /^image\//.test(file.type));
        card.classList.remove('over');
        if (!files.length) return;
        event.preventDefault();
        event.stopPropagation(); // not the gallery's «new entries from pictures»
        setPicture(files);
      });
    }
    if (s.selecting) {
      const mark = element('input', { type: 'checkbox', className: 'ku-pickbox', checked: s.picked.has(entry.id), 'aria-label': `Выбрать ${entry.name}`, tabindex: '-1' });
      open.prepend(mark);
      card.classList.toggle('picked', s.picked.has(entry.id));
      open.addEventListener('click', () => { if (s.picked.has(entry.id)) s.picked.delete(entry.id); else s.picked.add(entry.id); render(); });
    } else open.addEventListener('click', () => { s.openId = entry.id; s.draft = null; s.askReplace = false; render(); });
    card.append(open, element('label', { className: 'ku-inline ku-small' }, [
      toggle(on, personaMode ? `${entry.name}: персона этого чата` : `${entry.name} в этом чате`, value => attempt(() => (personaMode ? act('onPersonaCardUse', { cardId: value ? entry.id : '' }, 'persona-card-use') : act('onLibraryLink', { libraryIds: [entry.id], on: value, ...shelfArg() }, 'library-link')))),
      on ? (personaMode ? 'персона чата' : 'в этом чате') : (personaMode ? 'не выбрана' : 'выключена'),
    ]));
    return card;
  }

  // ---- The card over the window ------------------------------------------------

  /** The parts of a place (rooms of a house): the same gallery of tiles, inside the card; a tile opens the part's own card. */
  function renderParts(entry, saveFirst) {
    const parts = library().locations.filter(item => item.parentId === entry.id);
    const linked = linkedSet();
    const box = element('div', { className: 'field ku-parts' });
    const add = button('+ Подлокация', 'btn small', () => attempt(async () => {
      await saveFirst();
      const made = await invoke('onLibraryAddLocation', { folderId: entry.folderId, name: 'Новая подлокация', parentId: entry.id });
      if (made?.id) { s.openId = made.id; s.draft = null; s.askReplace = false; }
    }), 'Добавить комнату или часть этого места: у неё свои название, слова и описание');
    box.append(element('div', { className: 'ku-row' }, [
      element('label', { text: parts.length ? `Подлокации · ${parts.length}` : 'Подлокации' }), element('span', { className: 'ku-push' }), add,
    ]));
    if (!parts.length) {
      box.append(element('p', { className: 'ku-hint', text: 'Пока нет. Комнаты дома или залы клуба лучше вести отдельными карточками внутри этой: у каждой свои слова, по которым она включается, и рассказчик получает только нужную часть.' }));
      return box;
    }
    const grid = element('div', { className: 'ku-tiles ku-ltiles places ku-subtiles' }, parts.map(part => tile(part, linked)));
    // what was typed in this card is kept before another card opens
    grid.addEventListener('click', event => { if (event.target.closest?.('.ku-place-open')) saveFirst().catch(() => {}); }, true);
    box.append(grid);
    return box;
  }

  function renderEditor(entry) {
    if (cards()) return renderCardEditor(entry);
    const lib = library();
    const isThing = things();
    const layer = element('div', { className: 'ku-wlayer' });
    const close = () => { s.openId = ''; s.draft = null; s.askReplace = false; render(); };
    layer.addEventListener('click', event => { if (event.target === layer) close(); });
    const dialog = element('section', { className: 'ku-wcard', role: 'dialog', 'aria-modal': 'true', 'aria-label': entry.name });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    // Neighbours in the same folder, for ‹ ›.
    const siblings = entriesOf().filter(item => item.folderId === entry.folderId);
    const index = siblings.findIndex(item => item.id === entry.id);
    const go = step => { const next = siblings[index + step]; if (next) { s.openId = next.id; s.draft = null; s.askReplace = false; render(); } };

    const view = element('div', { className: `ku-wview ${kind}` }, [
      entry.image ? element('img', { src: imageUrl(entry.image), alt: entry.name }) : element('span', { className: 'ku-nopic big', 'aria-hidden': 'true' }, [icon(KIND().icon), element('span', { text: 'Нет картинки' })]),
      element('div', { className: 'ku-wview-tools' }, [
        filePicker(entry.image ? 'Заменить' : 'Добавить картинку', { multiple: false, onFiles: async files => {
          await attempt(async () => invoke('onLibrarySetImage', { kind, id: entry.id, imageDataUrl: await fileToDataUrl(files[0]) }), 'Картинка сохранена');
        } }),
        ...(entry.image ? [button('Убрать картинку', 'btn small', () => attempt(() => invoke('onLibraryRemoveImage', { kind, id: entry.id }), 'Картинка убрана'))] : []),
        element('span', { className: 'ku-push' }),
        Object.assign(button('‹', 'btn small', () => go(-1), 'Предыдущая'), { disabled: index <= 0 }),
        Object.assign(button('›', 'btn small', () => go(1), 'Следующая'), { disabled: index < 0 || index >= siblings.length - 1 }),
      ]),
    ]);

    // What the user typed survives any redraw until it is saved or the card is closed.
    const draft = s.draft?.id === entry.id ? s.draft.fields : {};
    const value = (key, fallback) => (draft[key] ?? fallback);
    const controls = {
      name: element('input', { type: 'text', value: value('name', entry.name), 'aria-label': 'Название' }),
      folderId: element('select', { 'aria-label': 'Папка' }, foldersOf().concat(lib.folders.filter(item => item.id === entry.folderId && !foldersOf().includes(item))).map(item => element('option', { value: item.id, text: item.hidden ? 'Без папки' : pathText(item.id), selected: item.id === value('folderId', entry.folderId) }))),
      aliases: element('input', { type: 'text', value: value('aliases', entry.aliases.join(', ')), 'aria-label': 'Другие названия', placeholder: isThing ? 'через запятую: так летописец её узнает' : 'через запятую' }),
      description: element('textarea', { rows: 6, value: value('description', entry.description), 'aria-label': 'Описание', placeholder: isThing ? 'как выглядит, чем особенная — уходит рассказчику, когда вещь в сцене' : 'как выглядит место: можно написать самой или попросить модель по картинке' }),
    };
    if (isThing) {
      controls.ownerName = element('input', { type: 'text', value: value('ownerName', entry.ownerName ?? ''), 'aria-label': 'Обычно у кого', placeholder: 'имя персонажа: в чате вещь сразу окажется у него' });
      controls.importance = element('select', { 'aria-label': 'Важность' }, Object.entries(IMPORTANCE_RU).map(([key, text]) => element('option', { value: key, text, selected: value('importance', entry.importance) === key })));
    } else {
      controls.parentId = element('select', { 'aria-label': 'Находится в' }, [
        element('option', { value: '', text: '— нигде (отдельное место) —' }),
        ...lib.locations.filter(item => item.id !== entry.id).map(item => element('option', { value: item.id, text: item.name, selected: item.id === value('parentId', entry.parentId ?? '') })),
      ]);
      controls.traits = element('textarea', { rows: 3, value: value('traits', entry.traits.join('\n')), 'aria-label': 'Черты', placeholder: 'по одной на строку: камин, скрипучая лестница…' });
    }
    const read = () => Object.fromEntries(Object.entries(controls).map(([key, node]) => [key, node.value]));
    for (const node of Object.values(controls)) {
      node.addEventListener('input', () => { s.draft = { id: entry.id, fields: read() }; });
      node.addEventListener('change', () => { s.draft = { id: entry.id, fields: read() }; });
    }
    const changes = () => {
      const fields = read();
      const common = { name: fields.name, folderId: fields.folderId, aliases: fields.aliases.split(','), description: fields.description };
      return isThing
        ? { ...common, ownerName: fields.ownerName, importance: fields.importance }
        : { ...common, parentId: fields.parentId, traits: fields.traits.split('\n') };
    };
    const save = async () => {
      await (isThing
        ? invoke('onLibraryUpdateItem', { itemId: entry.id, changes: changes() })
        : invoke('onLibraryUpdateLocation', { locationId: entry.id, changes: changes() }));
      s.draft = null;
    };
    // «Сохранить» closes the card; a failed save keeps it open with what was typed.
    const saveAndClose = async () => { await save(); s.openId = ''; s.askReplace = false; };
    const describe = () => attempt(async () => {
      await save(); // what was typed (a name too) is kept, the model only adds
      s.askReplace = false;
      return invoke('onLibraryDescribe', { kind, id: entry.id });
    }, 'Описание готово — проверьте и поправьте, если нужно');
    const describeButton = button('Описать по картинке', 'btn small', () => {
      if (controls.description.value.trim()) { s.askReplace = true; render(); return; }
      describe();
    });
    describeButton.title = entry.image ? 'Попросить модель описать картинку (та же модель, что у гардероба)' : 'Сначала добавьте картинку';
    describeButton.disabled = !entry.image;
    const replaceRow = s.askReplace ? element('div', { className: 'ku-row ku-ask' }, [
      element('span', { className: 'ku-small', text: 'Описание уже есть. Заменить его новым?' }),
      button('Заменить описание', 'btn primary small', describe),
      button('Оставить', 'btn small', () => { s.askReplace = false; render(); }),
    ]) : null;

    const linked = linkedSet().has(entry.id);
    const field = (label, control) => element('div', { className: 'field' }, [element('label', { text: label }), control]);
    const labeled = (label, control, hint) => element('div', { className: 'field ku-wsel' }, [element('label', { text: label }), control, ...(hint ? [element('p', { className: 'ku-hint', text: hint })] : [])]);
    // The translation: a place takes its parts (rooms) with it; when the place itself is English but some parts are not, the button translates them.
    const partsOf = id => lib.locations.filter(item => item.parentId === id).flatMap(item => [item, ...partsOf(item.id)]);
    const russianParts = isThing ? [] : partsOf(entry.id).filter(item => item.lang !== 'en' && (item.description.trim() || (item.traits ?? []).length));
    const translateControls = () => {
      const run = () => attempt(async () => {
        setStatus('Перевожу…');
        await save();
        await withJob(`Перевожу «${entry.name}»…`, progress => invoke('onLibraryTranslateEntry', { kind, id: entry.id, onProgress: progress }));
      }, 'Переведено на английский');
      if (entry.lang === 'en' && !russianParts.length) return [element('span', { className: 'ku-chip told', title: 'Описание' + (isThing ? '' : ' и черты') + ' переведены на английский', text: 'English' })];
      if (entry.lang === 'en') return [button(`Перевести подлокации (${russianParts.length})`, 'btn small', run, 'Само место уже на английском; модель переведёт его подлокации, которые ещё на русском')];
      return [button(russianParts.length ? `Перевести на английский (с подлокациями: ${russianParts.length})` : 'Перевести на английский', 'btn small', run, 'Модель переведёт описание' + (isThing ? '' : ' и черты') + ' один к одному' + (russianParts.length ? ', и так же каждую подлокацию' : '') + '; русский текст в библиотеке заменится переводом (сделайте «Копию», если он нужен)')];
    };
    const upTo = !isThing && entry.parentId ? lib.locations.find(item => item.id === entry.parentId) : null;
    const form = element('div', { className: 'ku-wform' }, [
      element('div', { className: 'ku-row' }, [
        ...(upTo ? [button(`↑ ${upTo.name}`, 'btn small', () => { s.openId = upTo.id; s.draft = null; s.askReplace = false; render(); }, 'К месту, в котором это находится')] : []),
        element('span', { className: 'muted ku-small', text: `${KIND().many} · ${pathText(entry.folderId)}` }),
        element('span', { className: 'ku-push' }),
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Свернуть', title: 'Свернуть окно: запись останется открытой' }, [icon('minimize')]), { onclick: () => ctx.minimize?.() }),
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Закрыть', title: 'Закрыть' }, [icon('close')]), { onclick: close }),
      ]),
      field('Название', controls.name),
      ...(isThing
        ? [element('div', { className: 'ku-row ku-wselects' }, [labeled('Важность', controls.importance, 'Насколько вещь важна для сюжета: важные летописец держит в уме дольше'), labeled('Папка в библиотеке', controls.folderId)]), field('Обычно у кого', controls.ownerName)]
        : [element('div', { className: 'ku-row ku-wselects' }, [labeled('Находится в', controls.parentId, 'Внутри какого места это место: комната внутри дома, дом внутри района. Без этого оно самостоятельное.'), labeled('Папка в библиотеке', controls.folderId, 'Только для порядка в библиотеке; на сюжет не влияет.')])]),
      field('Другие названия', controls.aliases),
      ...(isThing ? [] : [field('Черты', controls.traits)]),
      element('div', { className: 'field' }, [element('div', { className: 'ku-row' }, [element('label', { text: 'Описание' }), element('span', { className: 'ku-push' }), describeButton]), controls.description]),
      replaceRow,
      ...(isThing ? [] : [renderParts(entry, save)]),
      element('label', { className: 'ku-inline ku-wear' }, [
        toggle(linked, `${entry.name} в этом чате`, on => attempt(() => act('onLibraryLink', { libraryIds: [entry.id], on, ...shelfArg() }, 'library-link'))),
        element('span', {}, [element('strong', { className: 'ku-small', text: linked ? 'Включена в этом чате' : 'Выключена в этом чате' }),
          element('span', { className: 'muted ku-small', text: isThing ? ' — летописец и рассказчик знают о ней' : ' — летописец и рассказчик знают это место' })]),
      ]),
      tagRow(isThing ? 'item' : 'location', entry.id, { changed: render, report: setStatus }),
      element('div', { className: 'ku-row ku-wfoot' }, [
        button('Удалить', 'btn small danger', () => attempt(async () => {
          const removed = await (isThing ? invoke('onLibraryRemoveItem', { itemId: entry.id }) : invoke('onLibraryRemoveLocation', { locationId: entry.id }));
          if (removed) { s.openId = ''; s.draft = null; }
        })),
        ...(isThing ? [] : [button('Копия', 'btn small', () => attempt(async () => {
          const copy = await invoke('onLibraryDuplicateLocation', { locationId: entry.id });
          if (copy?.id) { s.openId = copy.id; s.draft = null; }
        }, 'Копия создана'))]),
        ...translateControls(),
        element('span', { className: 'ku-push' }),
        button('Сохранить', 'btn primary small', () => attempt(saveAndClose, isThing ? 'Вещь сохранена' : 'Локация сохранена')),
      ]),
    ]);
    dialog.append(view, form);
    layer.append(dialog);
    // Focus the name once, when the card opens — not after every redraw (it looked like an error).
    if (s.focusedId !== entry.id) {
      s.focusedId = entry.id;
      setTimeout(() => { if (dialog.isConnected && !dialog.contains(ctx.shadow?.activeElement)) controls.name.focus({ preventScroll: true }); }, 0);
    }
    return layer;
  }

  // ---- The card of a character ---------------------------------------------------

  /** Where each section stands for the coming reply (card-prompt.js report), by section id. */
  function promptStatus(cardId) {
    const person = (snapshot().cardsReport?.people ?? []).find(item => item.cardId === cardId);
    if (!person) return null;
    return new Map(person.parts.map(part => [part.sectionId, part]));
  }

  const WHEN_LABELS = { ...GATE_WHEN };
  /** The id the list of sections uses for the closet (it is not a section). */
  const CLOSET = '__closet';
const BASICS = 'basics';
  /** And the names of the card (words with their case forms). */
  const NAMES = '__names';
  /** And the records about a persona (persona cards only). */
  const RECORDS = '__records';
  /** And the page that writes sections with the model. */
  const GENERATE = '__generate';

  /**
   * The portrait with its buttons on the picture itself, seen on hover: the whole picture picks a new one, a cross in the corner takes it off
   * (only when the card has its own). Nothing sits beside it, so the picture can be big.
   */
  function portraitFrame(entry, portrait) {
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Картинка карточки' });
    input.addEventListener('change', () => {
      const files = [...(input.files ?? [])];
      input.value = '';
      if (files.length) attempt(async () => invoke('onLibrarySetImage', { kind, id: entry.id, imageDataUrl: await fileToDataUrl(files[0]) }), 'Картинка сохранена');
    });
    const label = entry.image ? 'Заменить картинку' : 'Добавить картинку';
    const pick = element('button', { type: 'button', className: 'ku-cport-pick', 'aria-label': label, title: label }, [icon('image')]);
    pick.addEventListener('click', () => input.click());
    const nodes = [portrait, pick, input];
    if (entry.image) {
      const clear = element('button', { type: 'button', className: 'ku-cport-x', 'aria-label': 'Убрать картинку', title: 'Убрать картинку' }, [icon('close')]);
      clear.addEventListener('click', event => { event.stopPropagation(); attempt(() => invoke('onLibraryRemoveImage', { kind, id: entry.id }), 'Картинка убрана'); });
      nodes.push(clear);
    }
    return element('div', { className: 'ku-cport-wrap' }, nodes);
  }

  /** «Рефлист» of a character or a persona card: its own column of the head (a click makes it big), with the prompt that gets one made. */
  function refBox(entry) {
    const input = element('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Рефлист' });
    input.addEventListener('change', () => {
      const files = [...(input.files ?? [])];
      input.value = '';
      if (files.length) attempt(async () => invoke('onLibrarySetRefImage', { id: entry.id, imageDataUrl: await fileToDataUrl(files[0]) }), 'Рефлист сохранён');
    });
    const copy = element('button', { type: 'button', className: 'ku-ib ku-refcopy', 'aria-label': 'Промт для рефлиста', title: 'Скопировать промт для рефлиста. Отдай его картиночной ИИ вместе с картинкой героя (и, если есть, одежды); строки в квадратных скобках можно вписать или не трогать' }, [icon('copy')]);
    copy.addEventListener('click', () => copyRefPrompt(entry));
    const head = element('div', { className: 'ku-refhead' }, [element('span', { className: 'ku-clabel', text: 'Рефлист' }), copy]);
    if (!entry.refImage) {
      const add = element('button', { type: 'button', className: 'ku-refframe ku-refempty', title: 'Прикрепить рефлист или картинку в полный рост. Не обязательно', text: '＋ картинка' });
      add.addEventListener('click', () => input.click());
      return element('div', { className: 'ku-refbox' }, [head, add, input]);
    }
    const thumb = element('img', { className: 'ku-refthumb', src: imageUrl(entry.refImage), alt: `Референс: ${entry.name}`, title: 'Нажмите, чтобы открыть крупно' });
    thumb.addEventListener('click', () => { s.refZoom = true; render(); });
    return element('div', { className: 'ku-refbox' }, [
      head,
      element('div', { className: 'ku-refframe' }, [thumb]),
      element('div', { className: 'ku-row' }, [
        button('Заменить', 'btn small', () => input.click(), 'Другая картинка'),
        button('×', 'btn icon small', () => attempt(() => invoke('onLibraryRemoveRefImage', { id: entry.id }), 'Рефлист убран'), 'Убрать рефлист'),
      ]),
      input,
    ]);
  }

  function worldOfCard(entry) {
    try {
      const api = ctx.options?.encyclopedia;
      return api?.status === 'ready' ? liveData(api.data).worlds.find(world => world.id === entry.worldId) ?? null : null;
    } catch { return null; }
  }

  /** The prompt of the reference sheet goes straight to the clipboard; the lines in square brackets are filled in where it is pasted. */
  async function copyRefPrompt(entry) {
    const text = reflistPrompt({ world: worldOfCard(entry) });
    const done = () => setStatus('Промт для рефлиста скопирован');
    try { await navigator.clipboard.writeText(text); done(); return; } catch { /* a tavern opened over plain http has no clipboard API */ }
    const area = element('textarea', { value: text, 'aria-hidden': 'true', style: { position: 'fixed', opacity: '0' } });
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = Boolean(document.execCommand?.('copy')); } catch { copied = false; }
    area.remove();
    if (copied) done(); else setStatus('Не получилось скопировать промт: браузер не дал доступ к буферу обмена', true);
  }

  /**
   * The sheet of a card, laid out as: who (a strip on top), the sections (a list on the left), one section at a time (on the right).
   * What was typed lives in `s.draft` until «Сохранить» or the card is closed, so any redraw keeps it.
   */
  /** The state of «Написать карточку» of the open card (one per open card, thrown away when it closes). */
  const hasPictureOf = entry => Boolean(entry.image || (entry.persona && entry.avatar));
  const genState = (entry, draft) => (s.gen ??= freshGeneration(draft, { persona: Boolean(entry.persona), hasPicture: hasPictureOf(entry) }));
  /** The fandom a folder names: the top folder of its path, unless that is «Без папки» (then the user types it). */
  const fandomOf = folderId => { const root = folderPath(library(), folderId)[0]; return root && !root.hidden && root.name !== NO_FOLDER_NAME ? root.name : ''; };
  const folderChoices = (draft) => {
    const list = foldersOf().map(item => ({ id: item.id, text: item.hidden ? NO_FOLDER_NAME : pathText(item.id) }));
    if (draft.folderId && !list.some(item => item.id === draft.folderId)) list.push({ id: draft.folderId, text: pathText(draft.folderId) || NO_FOLDER_NAME });
    return list;
  };
  /** Rebuild the filled sections for the AU of the folder the card is in now (after a move, or on demand). */
  const rebuildForAu = (entry, draft, gen) => {
    const moved = draft.folderId !== entry.folderId;
    const jobs = draft.sections.filter(section => section.text.trim() && !['nsfw', 'private'].includes(section.kind)).map(section => ({ section, fresh: false }));
    if (!jobs.length) { setStatus('Нечего перестраивать: заполненных разделов нет.', true); return Promise.resolve(); }
    gen.dismissedFor = draft.folderId;
    return runGeneration(gen, {
      ...genDeps(entry, draft, gen), jobs, wishes: () => '', picture: { on: false },
      adapt: { from: moved ? auPrompt(folderAu(library(), entry.folderId)) : 'a previous setting that is not known', to: auPrompt(folderAu(library(), draft.folderId)) },
    });
  };
  /** The sections go into the card at once (a text written by the model, a piece moved into a section of its own): nothing waits for «Сохранить». */
  const saveNoteText = () => (s.autosave?.state === 'saving' ? 'Сохраняю…' : s.autosave?.state === 'saved' ? `✓ Автосохранено ${s.autosave.time}` : s.autosave?.state === 'failed' ? 'Не сохранилось' : '');
  const paintSaveNote = () => { if (s.saveEl?.isConnected) { s.saveEl.textContent = saveNoteText(); s.saveEl.dataset.state = s.autosave?.state ?? ''; } };
  const keepSections = async (entry, draft) => {
    s.autosave = { id: entry.id, state: 'saving', time: '' };
    paintSaveNote();
    try {
      await invoke('onLibraryUpdateCharacter', { cardId: entry.id, changes: { sections: draft.sections, keepIntim: true } });
    } catch (error) { s.autosave = { id: entry.id, state: 'failed', time: '' }; paintSaveNote(); throw error; }
    s.autosave = { id: entry.id, state: 'saved', time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) };
    paintSaveNote();
    // the sections are saved now: only what is typed after them counts as unsaved
    if (s.draft?.id === entry.id && s.draft.base !== undefined) { const base = JSON.parse(s.draft.base); base.sections = JSON.parse(JSON.stringify(draft.sections)); s.draft.base = JSON.stringify(base); }
  };
  /** Whom the card may have a plate about: the cards of its own circle. */
  const bondCards = (entry, draft) => {
    const knows = circleOf(library(), { ...entry, folderId: draft.folderId });
    return (library().characters ?? []).filter(card => card.id !== entry.id && !card.archived && knows(card) && !personaGone(card, snapshot().tavernAvatars));
  };
  const genDeps = (entry, draft, gen) => ({
    spread: section => spreadText(draft, section, bondCards(entry, draft)),
    gen, draft, entryId: entry.id,
    card: { id: entry.id, folderId: draft.folderId, raceId: draft.raceId, links: draft.links, name: draft.name, aliases: draft.aliases.split(',').map(value => value.trim()).filter(Boolean), gender: draft.gender },
    redraw: render, setStatus,
    save: () => keepSections(entry, draft),
    generate: request => invoke('onCardGenerate', request),
    describe: request => invoke('onCardDescribe', request),
    where: { fandom: () => fandomOf(draft.folderId), folderAu: () => folderAu(library(), draft.folderId) },
    folders: () => folderChoices(draft),
    setFolder: id => { draft.folderId = id; render(); },
    newFolder: async name => {
      const made = await invoke('onLibraryAddFolder', { name, parentId: '' });
      if (made?.id) draft.folderId = made.id;
    },
    moved: draft.folderId !== entry.folderId,
    rebuild: () => rebuildForAu(entry, draft, gen),
  });

  /** What a draft of a card sends to the library. */
  const cardChanges = (draft, persona) => ({
    name: draft.name, folderId: draft.folderId, aliases: draft.aliases.split(','), gender: draft.gender, birthday: draft.birthday ?? '', birthCalendar: draft.birthCalendar ?? '', raceId: draft.raceId ?? '', sections: draft.sections, keepIntim: true, age: draft.age ?? '', ageSecret: draft.ageSecret === true, height: draft.height ?? '', weight: draft.weight ?? '', words: draft.words, closet: draft.closet, links: draft.links, looks: looksFromDraft(draft.looks), ...(persona ? { records: recordsFromDraft(draft.records) } : {}),
  });
  const cardOf = id => (library().characters ?? []).find(card => card.id === id);
  const draftDirty = draft => Boolean(draft && draft.base !== undefined && JSON.stringify(draft.fields) !== draft.base);
  /**
   * The card saves itself: what was typed goes into the library without «Сохранить». The draft stays open, so the page does not jump.
   * Saves of one card go one after another; what was typed while a save was on its way stays unsaved until the next one.
   */
  function saveDraft(shelf, draft = shelf.draft) {
    if (!draftDirty(draft)) return draft?.queue ?? Promise.resolve();
    const run = async () => {
      const card = cardOf(draft.id);
      const sent = JSON.stringify(draft.fields);
      if (!card || sent === draft.base) return;
      const fields = JSON.parse(sent);
      // an emptied name is not a name: the card keeps the one it has
      if (!fields.name.trim()) fields.name = card.name;
      await invoke('onLibraryUpdateCharacter', { cardId: draft.id, changes: cardChanges(fields, Boolean(card.persona)) });
      draft.base = sent;
      // what the library made of it: a later change from outside is told apart from this save
      draft.seen = JSON.stringify(cardOf(draft.id));
      // a new record gets its id from the library: the draft is taken from the card again, so the next save does not make another one
      draft.stale = JSON.stringify(draft.fields) === sent && (draft.fields.records ?? []).some(record => !record.id);
      shelf.autosave = { id: draft.id, state: 'saved', time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) };
      if (shelf.saveEl?.isConnected) { shelf.saveEl.textContent = `✓ Автосохранено ${shelf.autosave.time}`; shelf.saveEl.dataset.state = 'saved'; }
    };
    draft.queue = (draft.queue ?? Promise.resolve()).catch(() => {}).then(run);
    return draft.queue;
  }
  const saveFailed = error => setStatus(`Карточка не сохранилась: ${error?.message || error}`, true);
  /** A click that leaves no text field in focus: whatever is typed in a card is saved. */
  function onClickAway() {
    setTimeout(() => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      // only a field of the card itself holds the save back: the chat's input is outside of it
      if (active?.matches?.('textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=button])') && active.closest('.ku-wlayer')) return;
      for (const shelf of Object.values(shelves)) {
        const busy = shelf.gen?.running || (shelf.draft && (shelf.translating?.id === shelf.draft.id || shelf.working?.id === shelf.draft.id));
        if (!busy && !shelf.draft?.saving && draftDirty(shelf.draft)) saveDraft(shelf).catch(saveFailed);
      }
    }, 0);
  }
  document.addEventListener('click', onClickAway, true);

  function renderCardEditor(entry) {
    const lib = library();
    const emb = embed;
    const layer = element('div', { className: `ku-wlayer${emb ? ' ku-embedded' : ''}` });
    const forget = () => { s.draft = null; s.selSection = ''; s.closetFirst = null; s.selRecord = 0; s.gen = null; s.clearing = null; s.refZoom = false; s.autosave = null; s.deepen = null; s.bondView = null; };
    // Typed and not saved: it is saved on the way out. A failed save keeps the card open.
    const home = s;
    const dirty = () => Boolean(s.draft && s.draft.id === entry.id && draftDirty(s.draft));
    const leaveWith = action => { if (dirty()) saveDraft(home).then(action).catch(saveFailed); else action(); };
    const closeNow = () => { s.openId = ''; forget(); render(); };
    // A model is writing: closing would hide it, so the window is folded to the pill instead (the card stays, the work goes on).
    const close = () => { if (s.gen?.running || s.translating?.id === entry.id || s.working?.id === entry.id) { ctx.minimize?.(); return; } leaveWith(closeNow); };
    if (!emb) layer.addEventListener('click', event => { if (event.target === layer) close(); });
    const dialog = element('section', { className: 'ku-wcard ku-ccard', role: emb ? 'region' : 'dialog', ...(emb ? {} : { 'aria-modal': 'true' }), 'aria-label': entry.name });
    if (!emb) dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    const siblings = entriesOf().filter(item => item.folderId === entry.folderId);
    const index = siblings.findIndex(item => item.id === entry.id);
    const go = step => { if (s.gen?.running || s.translating?.id === entry.id || s.working?.id === entry.id) { setStatus('Идёт запись: дождитесь конца или откройте другую карточку позже.', true); return; } const next = siblings[index + step]; if (next) leaveWith(() => { s.openId = next.id; forget(); render(); }); };

    // The draft: what the user changed and has not saved yet. Sections are a list of plain objects edited in place.
    // the card was changed elsewhere since it saved itself and nothing is typed over it: the draft is taken from the card again
    let keptSection = '';
    if (s.draft?.id === entry.id && s.draft.seen !== undefined && !draftDirty(s.draft) && (s.draft.stale || s.draft.seen !== JSON.stringify(entry))) { keptSection = s.selSection; s.draft = null; }
    if (s.draft?.id !== entry.id) {
      // another card was opened over this one (inside the encyclopedia): what was typed in it is saved, not dropped
      const left = s.draft;
      if (draftDirty(left)) queueMicrotask(() => saveDraft(home, left).catch(saveFailed));
      s.draft = { id: entry.id, fields: {
        name: entry.name, folderId: entry.folderId, aliases: entry.aliases.join(', '), gender: entry.gender ?? '', birthday: entry.birthday ?? '', birthCalendar: entry.birthCalendar ?? '', raceId: entry.raceId ?? '',
        age: String(entry.age ?? ''), ageSecret: entry.ageSecret === true, height: String(entry.height ?? ''), weight: String(entry.weight ?? ''),
        sections: entry.sections.map(section => ({ ...section, keys: [...(section.keys ?? [])] })),
        words: (entry.words ?? []).map(word => ({ ...word })),
        records: recordsToDraft(entry.records),
        looks: looksToDraft(entry.looks),
        links: (entry.links ?? []).map(link => ({ ...link })),
        closet: { cardIds: [...(entry.closet?.cardIds ?? [])], lookIds: [...(entry.closet?.lookIds ?? [])], ownIds: [...(entry.closet?.ownIds ?? [])], fixedIds: [...(entry.closet?.fixedIds ?? [])] },
      } };
      // the plates of «Отношения» are shown inside the section itself: a card that has only plates gets it back
      const own = s.draft.fields.sections;
      if ((own.some(isBond) || s.draft.fields.links.length) && !own.some(section => section.kind === 'relationships' && !isBond(section))) own.splice(own.findIndex(isBond), 0, makeSection({ kind: 'relationships', title: 'Отношения', text: '' }));
      s.draft.base = JSON.stringify(s.draft.fields);
      s.selSection = keptSection;
    }
    if (s.draft.base !== undefined) {
      const base = JSON.parse(s.draft.base);
      if (base.folderId !== entry.folderId && s.draft.fields.folderId === base.folderId) { s.draft.fields.folderId = base.folderId = entry.folderId; s.draft.base = JSON.stringify(base); }
    }
    const draft = s.draft.fields;
    // a persona's card has no real «Базовая информация» section, so the stand-in row stands at the top of the list: open on it, not on the first real section
    if (!s.selSection && entry.persona && !draft.sections.some(section => section.kind === 'basic')) s.selSection = BASICS;
    if (s.selSection !== CLOSET && s.selSection !== NAMES && s.selSection !== RECORDS && s.selSection !== GENERATE && s.selSection !== BASICS && !draft.sections.some(section => section.id === s.selSection && section.kind !== 'nsfw')) s.selSection = draft.sections.find(section => section.kind !== 'nsfw')?.id ?? '';
    const status = promptStatus(entry.id);
    // «Очистить разделы»: the footer button opens a list of the sections that have text; tick some or all, empty them in one go.
    const clearPanel = (() => {
      if (!s.clearing) return null;
      const list = draft.sections.filter(section => section.text.trim() && section.kind !== 'nsfw');
      if (!list.length) { s.clearing = null; return null; }
      const picked = s.clearing.picked;
      for (const id of [...picked]) if (!list.some(section => section.id === id)) picked.delete(id);
      const chosen = list.filter(section => picked.has(section.id));
      const rows = list.map(section => {
        const box = element('input', { type: 'checkbox', checked: picked.has(section.id), 'aria-label': `Очистить раздел ${section.title || CARD_SECTION_KINDS[section.kind] || ''}` });
        box.addEventListener('change', () => { if (box.checked) picked.add(section.id); else picked.delete(section.id); s.clearing.confirm = false; render(); });
        return element('label', { className: 'ku-inline ku-clearrow' }, [box, element('span', { text: ` ${section.title || CARD_SECTION_KINDS[section.kind] || 'Раздел'} ` }), element('span', { className: 'muted ku-small', text: `${section.text.length} зн.` })]);
      });
      const run = () => {
        if (!s.clearing.confirm) { s.clearing.confirm = true; render(); return; }
        const gen = genState(entry, draft);
        gen.backup = gen.backup ?? new Map();
        for (const section of chosen) { if (!gen.backup.has(section.id)) gen.backup.set(section.id, section.text); section.text = ''; }
        s.clearing = null;
        setStatus(`Очищено разделов: ${chosen.length}. Нажмите «Сохранить», чтобы это осталось; вернуть тексты можно на странице «Написать разделы» кнопкой «Вернуть прежние тексты».`);
        render();
      };
      return element('div', { className: 'ku-aunotice ku-clearpanel', role: 'group', 'aria-label': 'Очистить разделы' }, [
        element('p', {}, [element('strong', { text: 'Какие разделы очистить?' }), ' Сами разделы останутся, сотрутся только их тексты.']),
        element('div', { className: 'ku-row' }, [
          button('Все', 'btn small', () => { for (const section of list) picked.add(section.id); s.clearing.confirm = false; render(); }),
          button('Снять все', 'btn small', () => { picked.clear(); s.clearing.confirm = false; render(); }),
        ]),
        element('div', { className: 'ku-clearlist' }, rows),
        element('div', { className: 'ku-row' }, [
          Object.assign(button(s.clearing.confirm ? `Да, очистить ${chosen.length}` : `Очистить${chosen.length ? ` (${chosen.length})` : ''}`, `btn small${s.clearing.confirm ? ' primary' : ''}`, run), { disabled: !chosen.length }),
          button('Закрыть', 'btn small', () => { s.clearing = null; render(); }),
        ]),
      ]);
    })();
    const translateFailed = s.translateError?.id === entry.id ? element('div', { className: 'ku-aunotice', role: 'alert' }, [
      element('p', { text: `Перевод не удался: ${s.translateError.text}. Ничего не переведено наполовину: карточка осталась как была.` }),
      element('div', { className: 'ku-row' }, [button('Понятно', 'btn small', () => { s.translateError = null; render(); })]),
    ]) : null;

    // ---- The strip on top: portrait, name, other names, folder
    const portrait = entry.image
      ? element('img', { className: 'ku-cport', src: imageUrl(entry.image), alt: entry.name })
      : personaMode && entry.avatar ? element('img', { className: 'ku-cport', src: `/User Avatars/${encodeURIComponent(entry.avatar)}`, alt: entry.name })
      : element('span', { className: 'ku-cport ku-cnoport', 'aria-hidden': 'true', text: (draft.name || entry.name).slice(0, 1).toUpperCase() });
    const nameInput = element('input', { type: 'text', value: draft.name, 'aria-label': 'Имя персонажа', className: 'ku-cname', title: 'Имя и «другие имена» — как героя зовут в постах: имя, фамилия, клички, прозвища. Через запятую.' });
    nameInput.addEventListener('input', () => { draft.name = nameInput.value; });
    const aliasInput = element('input', { type: 'text', value: draft.aliases, 'aria-label': 'Другие имена', placeholder: 'Манджиро, Майки', title: 'Имя и «другие имена» — как героя зовут в постах: имя, фамилия, клички, прозвища. Через запятую.' });
    aliasInput.addEventListener('input', () => { draft.aliases = aliasInput.value; });
    const genderPick = element('select', { 'aria-label': 'Пол', className: 'ku-cgender', title: 'Пол героя: модель получает его вместе с остальным о персонаже, а тексты «пришёл / пришла» пишутся в нужном роде.' },
      [['', 'Пол: не указан'], ['female', 'Женский'], ['male', 'Мужской']].map(([value, text]) => element('option', { value, text, selected: value === draft.gender })));
    genderPick.addEventListener('change', () => { draft.gender = genderPick.value; });
    // The birthday: a day and a month, no year. It stands in the calendar of every chat where this card is switched on.
    const MONTHS_OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    // Half a date (only the month or only the day) is kept apart from the draft until both are chosen, so a pick does not vanish.
    const composeBirth = pick => (pick.month && pick.day ? `${String(pick.month).padStart(2, '0')}-${String(pick.day).padStart(2, '0')}` : '');
    // The calendar is never chosen on the card: it is the one of the card's world («Паспорт мира»). A world without one leaves the card
    // with the calendar its day is already told in, and a card with no day yet takes the chat's.
    const calendars = snapshot().calendarSystems ?? [];
    const worldCalendar = worldOfCard(entry)?.calendarId;
    const bound = worldCalendar === 'earth' ? '' : calendars.some(item => item.id === worldCalendar) ? worldCalendar : null;
    const target = bound ?? (draft.birthday ? draft.birthCalendar ?? '' : snapshot().calendar?.system?.id ?? '');
    // a day told in another calendar than the world's is not read as a day of this one: it is chosen anew (and kept until it is)
    const foreign = Boolean(draft.birthday) && (draft.birthCalendar ?? '') !== target;
    const shown = foreign ? '' : draft.birthday ?? '';
    const fromDraft = () => { const [month, day] = /^\d{2}-\d{2}$/.test(shown) ? shown.split('-').map(Number) : [0, 0]; return { id: entry.id, month, day, calendar: target }; };
    if (s.birth?.id !== entry.id || s.birth.calendar !== target || composeBirth(s.birth) !== shown && (composeBirth(s.birth) || shown)) s.birth = fromDraft();
    const system = calendars.find(item => item.id === s.birth.calendar) ?? null;
    const monthNames = system ? system.months.map(item => item.of || item.name) : MONTHS_OF;
    const birthMonth = s.birth.month;
    const birthDay = s.birth.day;
    const monthLength = month => (system ? system.months[month - 1]?.days : [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]) ?? Math.max(31, ...(system?.months.map(item => item.days) ?? []));
    const daySelect = element('select', { 'aria-label': 'День рождения: число', className: 'ku-cbirth-day' }, [element('option', { value: '', text: 'число', selected: !birthDay }),
      ...Array.from({ length: monthLength(birthMonth || 1) }, (_, index) => element('option', { value: String(index + 1), text: String(index + 1), selected: index + 1 === birthDay }))]);
    const monthSelect = element('select', { 'aria-label': 'День рождения: месяц', className: 'ku-cbirth-month' }, [element('option', { value: '', text: 'месяц', selected: !birthMonth }),
      ...monthNames.map((name, index) => element('option', { value: String(index + 1), text: name, selected: index + 1 === birthMonth }))]);
    const setBirthday = () => {
      const month = Number(monthSelect.value) || 0;
      const day = Math.min(Number(daySelect.value) || 0, month ? monthLength(month) : 31);
      s.birth = { id: entry.id, month, day, calendar: s.birth.calendar };
      if (!foreign || composeBirth(s.birth)) {
        draft.birthday = composeBirth(s.birth);
        draft.birthCalendar = draft.birthday ? s.birth.calendar : '';
      }
      render();
    };
    daySelect.addEventListener('change', setBirthday);
    monthSelect.addEventListener('change', setBirthday);
    // a calendar that is gone from the library is still told of, so that its day is not silently read as an earthly one
    const noteText = foreign ? 'Прежняя дата записана по другому календарю: выбери заново.' : s.birth.calendar && !system ? 'Календарь этой даты удалён.' : '';
    const birthNote = noteText ? element('p', { className: 'ku-hint keep ku-cfield-note', text: noteText }) : null;
    const birthTitle = `День рождения без года, по календарю ${system ? `«${system.name}»` : 'земному'} (календарь задаётся в паспорте мира). Он сам встаёт в календарь «День рождения» в тех чатах, где эта карточка включена (у персоны — где она выбрана).`;
    const birthPick = element('div', { className: 'ku-cbirth', role: 'group', title: birthTitle }, [daySelect, monthSelect]);
    // Age, height and weight: plain numbers that go to the model with the card. The persona's age may be locked from the others.
    const numberField = (key, label, placeholder) => {
      const input = element('input', { type: 'number', min: '1', inputMode: 'numeric', className: 'text_pole', value: draft[key] ?? '', placeholder, 'aria-label': label });
      input.addEventListener('input', () => { draft[key] = input.value; });
      return input;
    };
    const ageLock = !entry.persona ? null : button(draft.ageSecret ? '🔒' : '🔓', 'btn small', () => { draft.ageSecret = !draft.ageSecret; render(); },
      draft.ageSecret ? 'Возраст скрыт: модель получает только, что его никто не знает, без числа' : 'Возраст известен модели. Нажми, чтобы никто его не знал');
    ageLock?.setAttribute('aria-pressed', String(Boolean(draft.ageSecret)));
    const ageRow = element('div', { className: 'ku-cbodyrow' }, [numberField('age', 'Возраст', 'лет'), ...(ageLock ? [ageLock] : [])]);
    const bodyRow = element('div', { className: 'ku-cbodyrow' }, [numberField('height', 'Рост, см', 'рост, см'), numberField('weight', 'Вес, кг', 'вес, кг')]);
    const folderPick = entry.persona || emb ? null : element('select', { 'aria-label': 'Папка карточки', className: 'ku-cfolder', title: 'Папка, в которой лежит карточка (фандом или АУ). Перенести её можно прямо здесь, после «Сохранить» она переедет.' },
      folderChoices(draft).map(item => element('option', { value: item.id, text: item.text, selected: item.id === draft.folderId })));
    if (folderPick) folderPick.addEventListener('change', () => { draft.folderId = folderPick.value; render(); });
    // A card moved into a folder with another AU: offer to rebuild it for that AU.
    const movedGen = folderPick ? genState(entry, draft) : null;
    const auChanged = folderPick && draft.folderId !== entry.folderId && !sameAu(folderAu(lib, entry.folderId), folderAu(lib, draft.folderId))
      && draft.sections.some(section => section.text.trim() && !['nsfw', 'private'].includes(section.kind)) && movedGen.dismissedFor !== draft.folderId;
    const auNotice = auChanged ? element('div', { className: 'ku-aunotice', role: 'status' }, [
      element('p', { text: `В папке «${pathText(draft.folderId) || NO_FOLDER_NAME}» ${auIsEmpty(folderAu(lib, draft.folderId)) ? 'нет АУ (чистый канон)' : `другое АУ: ${auSummary(folderAu(lib, draft.folderId), 200)}`}. Перестроить карточку под него? Заполненные разделы перепишутся (NSFW и скрытый характер не трогаются), прежние тексты можно вернуть.` }),
      element('div', { className: 'ku-row' }, [
        Object.assign(button('Перестроить под АУ', 'btn primary small', () => rebuildForAu(entry, draft, movedGen)), { disabled: movedGen.running }),
        button('Оставить как есть', 'btn small', () => { movedGen.dismissedFor = draft.folderId; render(); }),
      ]),
    ]) : null;
    // A sign that the model is writing: seen on every page of the card, with the step it is on.
    // anything the model is doing for this card (writing sections, translating, the forms of the names) is told here, on every page of the card
    const jobHere = s.translating?.id === entry.id ? s.translating : s.working?.id === entry.id ? s.working : null;
    const writing = s.gen?.running || jobHere ? element('div', { className: 'ku-genbadge', role: 'status' }, [
      element('span', { className: 'ku-genspin', 'aria-hidden': 'true' }),
      element('span', { text: jobHere ? jobHere.text : (s.gen.progress || 'Модель пишет карточку…') }),
    ]) : null;
    if (writing && !jobHere) s.gen.badgeEl = writing.lastChild;
    // The long explanation of the names folds under a «?» that stands at the end of the note under the field (not alone on a line of its own).
    const namesMore = element('p', { className: 'ku-hint keep', text: 'Имя и «другие имена» — как героя зовут в постах: имя, фамилия, клички, прозвища. Через запятую. Английские варианты и знаки сами убираются. Склонения каждого слова пишутся слева в разделе «Имена»: оттуда модель берёт написание и падежи, а карточка узнаёт героя в постах. В одной папке имена не повторяются, в разных можно.' });
    const namesHelp = element('p', { className: 'ku-hint keep', text: 'В «Имя» впиши только то слово, по которому к персонажу обращаются чаще всего.' });
    const nameDot = infoDot(namesHelp, 'Что писать в «Имя»');
    const aliasDot = infoDot(namesMore, 'Подробнее про имена');
    const labelled = (label, control, extra = []) => element('div', { className: 'ku-cfield' }, [element('div', { className: 'ku-clabelrow' }, [element('span', { className: 'ku-clabel', text: label }), ...extra.slice(0, 1).filter(Boolean)]), control, ...extra.slice(1)]);
    const clansBox = clansRow(entry);
    const racePick = raceField(entry, draft);
    const lookButton = button('Описать по картинке…', 'btn small ku-clook', () => { lookState(entry).open = true; render(); }, 'Модель опишет по картинке карточки, по рефлисту или по другой картинке то, что не меняется: лицо, глаза, волосы, рост, сложение (и голос, если отметить)');
    const top = element('header', { className: 'ku-ctop' }, [
      element('div', { className: 'ku-cport-box' }, [portraitFrame(entry, portrait), lookButton]),
      element('div', { className: 'ku-ctop-main' }, [
        element('div', { className: 'ku-cfields' }, [
          element('div', { className: 'ku-ccol' }, [labelled('Имя', nameInput, [nameDot, namesHelp]), labelled('Другие обращения', aliasInput, [aliasDot, namesMore])]),
          element('div', { className: 'ku-ccol' }, [labelled('Пол', genderPick), ...(folderPick ? [labelled('Папка', folderPick)] : []), labelled('Теги', tagRow('character', entry.id, { changed: render, report: setStatus }))]),
          refBox(entry),
        ]),
        ...(writing ? [writing] : []),
        ...(translateFailed ? [translateFailed] : []),
        ...(auNotice ? [auNotice] : []),
      ]),
      element('div', { className: 'ku-ctop-tools' }, emb ? (emb.onGear ? [Object.assign(element('button', { type: 'button', className: 'ku-ib ku-gear', 'aria-label': 'Настройки персоны в таверне', title: 'Настройки персоны в таверне' }, [icon('gear')]), { onclick: emb.onGear })] : []) : [
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Свернуть', title: 'Свернуть окно: карточка останется открытой, а запись (если идёт) продолжится' }, [icon('minimize')]), { onclick: () => ctx.minimize?.() }),
        Object.assign(button('‹', 'btn small', () => go(-1), 'Предыдущая карточка'), { disabled: index <= 0 }),
        Object.assign(button('›', 'btn small', () => go(1), 'Следующая карточка'), { disabled: index < 0 || index >= siblings.length - 1 }),
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Закрыть', title: 'Закрыть' }, [icon('close')]), { onclick: close }),
      ]),
    ]);

    // ---- The records of a persona: a list under the sections; the selected one is edited on the right
    const recordIndex = Math.min(Math.max(Number(s.selRecord) || 0, 0), Math.max(draft.records.length - 1, 0));
    const addRecord = () => {
      draft.records.push({ id: '', text: '', about: '', knows: '', au: [], secret: false, off: false });
      s.selSection = RECORDS;
      s.selRecord = draft.records.length - 1;
      render();
    };
    const removeRecord = index => {
      draft.records.splice(index, 1);
      s.selRecord = Math.max(0, Math.min(index, draft.records.length - 1));
      render();
    };

    // ---- The list of sections (left)
    // the intimate side is written in its own window («Интим» in the dock), not here
    // «Навыки» is one line of the list: the everyday half stands inside its pane
    const fighting = draft.sections.find(section => section.kind === 'skills');
    const everyday = fighting ? draft.sections.find(section => section.kind === 'daily') : null;
    const listed = draft.sections.filter(section => !isBond(section) && section.kind !== 'nsfw' && section !== everyday);
    const twin = section => (section === fighting ? everyday?.text.trim().length ?? 0 : 0);
    const mainBonds = listed.find(section => section.kind === 'relationships');
    const plates = draft.sections.filter(section => isBond(section) && section.text.trim());
    const filled = listed.filter(section => section.text.trim() || twin(section) || (section === mainBonds && plates.length)).length;
    const navTool = (iconName, label, onClick, on = false) => {
      const node = element('button', { type: 'button', className: `ku-cnavtool${on ? ' on' : ''}`, 'aria-label': label, title: label }, [icon(iconName)]);
      node.addEventListener('click', onClick);
      return node;
    };
    const navTools = element('div', { className: 'ku-cnavtools', role: 'group', 'aria-label': 'Действия с разделами' }, [
      navTool('spark', s.gen?.running ? 'Пишется…' : 'Написать разделы: модель напишет выбранные разделы по-русски по вашим пожеланиям', () => { s.selSection = GENERATE; render(); }, s.selSection === GENERATE),
      navTool('plus', 'Свой раздел: с любым названием, отправляется по ключевым словам', () => {
        const created = makeSection({ kind: 'other', title: 'Новый раздел', text: '' });
        draft.sections.push(created);
        s.selSection = created.id;
        s.naming = created.id; // its name is typed at the head of the pane
        render();
      }),
      navTool('copy', 'Копия карточки', () => attempt(async () => {
        const copy = await invoke('onLibraryDuplicateCharacter', { cardId: entry.id });
        if (copy?.id) { s.openId = copy.id; forget(); }
      }, 'Копия создана')),
    ]);
    // who the hero is in figures and where they belong: at the head of «Базовая информация», height and weight at the head of «Внешность»
    const hasVisual = draft.sections.some(section => section.kind === 'visual');
    const basics = () => element('div', { className: 'ku-cfields ku-cbasic' }, [
      element('div', { className: 'ku-cbirthrow' }, [labelled('Дата рождения', birthPick, birthNote ? [null, birthNote] : []), labelled('Возраст', ageRow)]),
      ...(racePick ? [labelled('Раса', racePick)] : []),
      // without the section «Внешность» the figures have nowhere else to stand
      ...(hasVisual ? [] : [labelled('Рост и вес', bodyRow)]),
    ]);
    const figures = () => element('div', { className: 'ku-cfields ku-cbasic' }, [labelled('Рост и вес', bodyRow)]);
    const clanRow = () => (clansBox ? element('div', { className: 'ku-cclanbox' }, [labelled('Род и организации', clansBox)]) : null);
    // a card without that section (a persona's, as a rule) has the same line in the list: the fields only, no empty text is written into it
    const basicsRow = draft.sections.some(section => section.kind === 'basic') ? null
      : element('button', { type: 'button', className: `ku-cnav ku-cbasicnav${s.selSection === BASICS ? ' on' : ''}` }, [element('span', { className: 'ku-cnav-title', text: 'Базовая информация' })]);
    basicsRow?.addEventListener('click', () => { s.selSection = BASICS; render(); });
    const nav = element('nav', { className: 'ku-cnavbox', 'aria-label': 'Разделы карточки' }, [
      element('p', { className: 'ku-hint ku-cnavhead', text: `Разделы · ${filled} из ${listed.length}` }),
      ...(s.showSizes ? (() => {
        const sizes = draft.sections.filter(section => section.kind !== 'nsfw').map(section => ({ title: section.title || CARD_SECTION_KINDS[section.kind], length: section.text.trim().length })).filter(item => item.length);
        const total = sizes.reduce((sum, item) => sum + item.length, 0);
        const heaviest = sizes.slice().sort((left, right) => right.length - left.length)[0];
        return [element('p', { className: 'ku-hint ku-cnavhead', text: total ? `Всего ${total.toLocaleString('ru-RU')} зн., ≈${Math.ceil(total / 3.5).toLocaleString('ru-RU')} ток. Тяжелее всех: «${heaviest.title}» — ${Math.round(heaviest.length / total * 100)}%. Целиком в запрос карточка уходит редко: смотрите на основные разделы (Basic, Характер, Голос) и на то, что идёт по правилам.` : 'Разделы пустые.' })];
      })() : []),
      ...(basicsRow ? [element('div', { className: 'ku-cnavrow' }, [basicsRow])] : []),
      ...listed.map(section => {
        const length = section.text.trim().length + twin(section) + (section === mainBonds ? plates.reduce((sum, item) => sum + item.text.trim().length, 0) : 0);
        const total = s.showSizes ? draft.sections.reduce((sum, item) => sum + item.text.trim().length, 0) : 0;
        const share = total ? Math.round(length / total * 100) : 0;
        const row = element('button', { type: 'button', className: `ku-cnav${section.id === s.selSection ? ' on' : ''}${section.off ? ' off' : ''}`, title: section.off ? 'Раздел выключен: рассказчик его не получает' : null, 'aria-current': section.id === s.selSection ? 'true' : null,
          ...(s.showSizes && length ? { style: { backgroundImage: `linear-gradient(to right, color-mix(in srgb, var(--k-accent) 28%, transparent) ${share}%, transparent ${share}%)` } } : {}) }, [
          element('span', { className: `ku-cdot${length ? '' : ' empty'}`, 'aria-hidden': 'true' }),
          element('span', { className: 'ku-cnav-title', text: section.title || CARD_SECTION_KINDS[section.kind] }),
          element('span', { className: 'ku-hint', text: length ? (s.showSizes ? `${length} · ${share}%` : String(length)) : 'пусто' }),
        ]);
        row.addEventListener('click', () => { s.selSection = section.id; render(); });
        // the hidden character never goes to the narrator: nothing to switch
        const flip = section.kind === 'private' ? [] : [toggle(!section.off, `${section.off ? 'Включить' : 'Выключить'} раздел «${section.title || CARD_SECTION_KINDS[section.kind]}»: выключенный остаётся в карточке, но модель его не получает`, on => { if (on) delete section.off; else section.off = true; render(); })];
        return element('div', { className: 'ku-cnavrow' }, [row, ...flip]);
      }),
      ...(entry.persona ? [
        element('div', { className: 'ku-cnavsep', role: 'separator' }),
        element('div', { className: 'ku-cnavgroup' }, [
          element('span', { className: 'ku-cnavgroup-title', text: 'Записи о персоне' }),
          element('span', { className: 'ku-hint', text: draft.records.length ? String(draft.records.length) : '' }),
          element('span', { className: 'ku-push' }),
          Object.assign(element('button', { type: 'button', className: 'ku-ib ku-cnav-add', 'aria-label': 'Добавить запись', title: 'Добавить запись о персоне' }, [icon('plus')]), { onclick: addRecord }),
        ]),
        ...draft.records.map((record, position) => {
          const first = String(record.text ?? '').trim().split('\n')[0];
          const here = s.selSection === RECORDS && recordIndex === position;
          const row = element('button', { type: 'button', className: `ku-cnav ku-crec${here ? ' on' : ''}${record.off ? ' off' : ''}`, 'aria-current': here ? 'true' : null,
            title: record.off ? 'Запись выключена' : record.secret ? 'Секретная запись' : '' }, [
            element('span', { className: `ku-cnav-title ku-crec-title${first ? '' : ' empty'}`, text: first ? (first.length > 160 ? `${first.slice(0, 159)}…` : first) : 'Пустая запись' }),
            ...(record.secret ? [icon('lock')] : []),
          ]);
          row.addEventListener('click', () => { s.selSection = RECORDS; s.selRecord = position; render(); });
          // a cross at the row: a record goes without scrolling down to its own page (it stays there too)
          const drop = element('button', { type: 'button', className: 'ku-crec-x', 'aria-label': 'Удалить запись', title: 'Удалить запись' }, [icon('close')]);
          drop.addEventListener('click', event => { event.stopPropagation(); removeRecord(position); });
          return element('div', { className: 'ku-crecwrap' }, [row, drop]);
        }),
      ] : []),
    ]);
    nav.prepend(navTools);

    // ---- One section (right)
    const position = draft.sections.findIndex(section => section.id === s.selSection);
    const pane = s.selSection === RECORDS
      ? renderPersonaRecords({ records: draft.records, au: snapshot().personaCards?.au ?? [], cards: (library().characters ?? []).filter(card => !card.persona && !card.archived && (!entry.worldId || card.worldId === entry.worldId)).map(card => ({ id: card.id, name: card.name })).sort((left, right) => left.name.localeCompare(right.name, 'ru-RU')), redraw: render, selected: recordIndex, add: addRecord, remove: removeRecord, translating: Boolean(s.translating), translate: record => attempt(async () => {
        if (s.translating) return;
        if (!textIsRussian(record.text)) { setStatus('Эта запись уже на английском.'); return; }
        const keep = s.selSection;
        await s.persistCard?.();
        s.selSection = keep;
        const job = s.translating = { id: entry.id, text: 'Перевожу запись…' };
        s.translateError = null;
        render();
        try { await invoke('onLibraryTranslateSections', { cardId: entry.id, recordTexts: [record.text] }); }
        catch (error) { s.translateError = { id: entry.id, text: error?.message || String(error) }; throw error; }
        finally { s.translating = null; render(); }
        s.draft = null;
      }, 'Запись переведена на английский') })
      : s.selSection === GENERATE ? (() => {
        const gen = genState(entry, draft);
        const page = renderGeneratePane({ ...genDeps(entry, draft, gen), hasPicture: hasPictureOf(entry), modelField });
        page.append(linksBlock(entry));
        return page;
      })()
      : s.selSection === NAMES
      ? renderNameWords({ name: draft.name, aliases: draft.aliases.split(','), words: draft.words, redraw: render, setStatus, working: s.working?.id === entry.id, fill: async payload => {
        s.working = { id: entry.id, text: 'Подбираю склонения имён…' };
        render();
        try { return await invoke('onCardNamesFill', payload); } finally { s.working = null; }
      } })
      : s.selSection === BASICS ? element('div', { className: 'ku-cpane' }, [basics(), ...[clanRow()].filter(Boolean)])
      : s.selSection === CLOSET ? renderClosetPane(entry, draft.closet) : position < 0
      ? element('div', { className: 'ku-cpane' }, [element('p', { className: 'ku-hint', text: 'В карточке нет разделов. Добавьте свой слева внизу.' })])
      : renderSectionPane(draft.sections[position], position, status, entry, draft.sections[position].kind === 'basic' ? basics() : draft.sections[position].kind === 'visual' ? figures() : null, draft.sections[position].kind === 'basic' ? clanRow() : null);

    // ---- The footer
    const persist = async () => {
      const open = s.draft;
      if (open) open.saving = true;
      try {
        await open?.queue?.catch(() => {});
        await invoke('onLibraryUpdateCharacter', { cardId: entry.id, changes: cardChanges(draft, entry.persona) });
      } finally { if (open) open.saving = false; }
      forget();
    };
    s.openCardById = card => {
      if (s.gen?.running || s.working?.id === entry.id || s.translating?.id === entry.id) { setStatus('Идёт запись: дождитесь конца.', true); return; }
      if (Boolean(card.persona) !== personaMode) { setStatus('Карточка персоны открывается на странице «Персоны».'); return; }
      leaveWith(() => { forget(); if (emb) { emb.onOpen?.(card); return; } s.openId = card.id; render(); });
    };
    s.persistCard = persist; // the pane of a section saves the card the same way before it translates
    const saveNote = element('span', { className: 'ku-savenote', role: 'status', 'aria-live': 'polite' });
    s.saveEl = saveNote;
    if (s.autosave?.id === entry.id) { saveNote.textContent = saveNoteText(); saveNote.dataset.state = s.autosave.state; }
    const linked = linkedSet().has(entry.id);
    const owner = Object.entries(snapshot().cardByEntity ?? {}).find(([, card]) => card.id === entry.id)?.[0];
    const ownerName = owner ? characterName((snapshot().characters ?? []).find(character => characterId(character) === owner), '') : '';
    /** A small square button of the footer, as tall as the switch beside it: opens a page of the card (or flips a view). */
    const footTool = (iconName, label, on, onClick, pressed = false) => {
      const node = element('button', { type: 'button', className: `ku-cfoot-tool${on ? ' on' : ''}`, 'aria-label': label, title: label }, [icon(iconName)]);
      if (pressed) node.setAttribute('aria-pressed', String(on)); else if (on) node.setAttribute('aria-current', 'true');
      node.addEventListener('click', onClick);
      return node;
    };
    /** The foot of a persona's card: whether she is the one you wear (nothing to switch: the worn persona is the persona of the chat), (her card goes to the model when she is the worn one: there is no switch for it). */
    const personaFoot = card => {
      if (!personaMode) return [];
      const snap = snapshot();
      const mine = snap.personaCardId === card.id;
      const other = snap.chatPersonaName || snap.personaBoundName;
      // a persona of a world is switched on and off right here; the others of the world go off by themselves
      const switcher = card.worldId ? [element('label', { className: 'ku-inline ku-wear' }, [
        toggle(Boolean(card.active), `Персона мира: ${card.name}`, on => attempt(() => act('onWorldPersonaActive', { worldId: card.worldId, cardId: on ? card.id : '' }, 'world-persona'), on ? 'Персона мира включена' : 'Персона мира отключена')),
        element('span', {}, [element('strong', { className: 'ku-small', text: card.active ? 'Включена в мире' : 'Отключена в мире' })]),
      ])] : [];
      return [
        ...switcher,
        // в таверне (embed) состояние «надета» уже написано вверху окна, второй раз внизу не нужно
        ...(embed ? [] : [element('span', { className: `ku-chip ku-pstate${mine ? ' told' : ''}`,
          title: mine ? 'Эта персона надета в таверне: её карточка и есть карточка твоей персоны в этом чате.' : `Сейчас в этом чате ты${other ? ` — ${other}` : ' другая персона'}. Модель видит карточку только надетой персоны, эта никуда не уходит. Чтобы она заработала, нажми «Надеть» вверху окна.`,
          text: mine ? 'Это ты в этом чате' : 'Не надета: модель её не видит' })]),
      ];
    };

    const foot = element('footer', { className: 'ku-cfoot' }, [
      ...(personaMode ? [] : [      element('label', { className: 'ku-inline ku-wear' }, [
        toggle(linked, `${entry.name} в этом чате`, on => attempt(() => act('onLibraryLink', { libraryIds: [entry.id], on, kind }, 'library-link'), on ? 'Карточка включена' : 'Карточка выключена')),
        element('span', {}, [
          element('strong', { className: 'ku-small', text: linked ? 'Включена в этом чате' : 'Выключена в этом чате' }),
          element('span', { className: 'muted ku-small', text: linked
            ? ` — рассказчик читает её про ${ownerName || 'этого персонажа'}, когда он в сцене`
            : ' — включите: персонаж с таким именем подключится к карточке, а если его в чате нет, он появится' }),
        ]),
      ])]),
      ...personaFoot(entry),
      element('span', { className: 'ku-cfoot-tools', role: 'group', 'aria-label': 'Разделы карточки' }, [
        footTool('letter', 'Имена и склонения: как героя зовут в постах и в каких падежах', s.selSection === NAMES, () => { s.selSection = NAMES; render(); }),
        footTool('shirt', 'Шкаф: комплекты и вещи героя (большое окно гардероба)', false, () => {
          // The big window of the wardrobe on this card's closet; the small pane inside the card stays only as a fallback.
          if (emb?.onCloset) { wardrobeFocus.closets = true; wardrobeFocus.cardId = entry.id; emb.onCloset(entry.id); return; }
          if (ctx.setTab) { wardrobeFocus.closets = true; wardrobeFocus.cardId = entry.id; ctx.setTab('wardrobe'); return; }
          s.selSection = CLOSET; s.closetFirst = null; render();
        }),
        footTool('bars', 'Размеры: сколько знаков занимает каждый раздел', Boolean(s.showSizes), () => { s.showSizes = !s.showSizes; render(); }, true),
      ]),
      ...(linked || personaMode ? [] : [attachChoice(entry)]),
      element('span', { className: 'ku-push' }),
      // between the tools and the eraser: when the card saves itself (a model wrote a section, a piece moved into a new one), it is told here
      saveNote,
      footTool('eraser', 'Очистить разделы: выбрать все или некоторые и стереть их тексты', Boolean(s.clearing), () => { s.clearing = s.clearing ? null : { picked: new Set(), confirm: false }; render(); }),
      Object.assign(element('button', { type: 'button', className: 'ku-cfoot-del', 'aria-label': 'Удалить карточку', title: 'Удалить карточку' }, [icon('trash')]), {
        onclick: () => attempt(async () => {
          const removed = await invoke('onLibraryRemoveCharacter', { cardId: entry.id });
          if (removed) { s.openId = ''; forget(); }
        }),
      }),
      // Inside another window (the persona's) the card stays open, so the save has to show itself: the button says «Сохранено» for a few seconds.
      button(emb && savedAt && Date.now() - savedAt < 3000 ? '✓ Сохранено' : 'Сохранить', 'btn primary', () => attempt(async () => {
        await persist();
        if (emb) { savedAt = Date.now(); setTimeout(() => { try { render(); } catch { /* the window is gone */ } }, 3100); } else s.openId = '';
      }, 'Карточка сохранена')),
    ]);

    // ---- Language and the note the card came from
    const note = entry.source;
    const english = cardIsEnglish(entry);
    const leftRussian = cardRussianSections({ sections: draft.sections, looks: draft.fields?.looks }).length + (draft.records ?? []).filter(record => textIsRussian(record.text)).length;
    const strip = element('div', { className: `ku-cstrip${note?.stale ? ' stale' : ''}` }, [
      element('span', { className: `ku-chip${english ? ' told' : ''}`, text: english ? 'Текст на английском' : 'Текст на русском' }),
      // A section added (or loaded again) after the translation is Russian in an English card: it is translated by itself.
      ...(english && leftRussian ? [Object.assign(button(s.translating?.id === entry.id ? 'Перевожу…' : `Перевести русские разделы (${leftRussian})`, 'btn small primary', () => attempt(async () => {
        if (s.translating) return;
        await persist();
        const job = s.translating = { id: entry.id, text: 'Начинаю перевод…' };
        s.translateError = null;
        render();
        try {
          await invoke('onLibraryTranslateSections', { cardId: entry.id, onProgress: (done, total, title) => { job.text = `Перевожу «${title}» (${done + 1} из ${total})…`; render(); } });
        } catch (error) {
          s.translateError = { id: entry.id, text: error?.message || String(error) };
          throw error;
        } finally { s.translating = null; render(); }
        forget();
      }, 'Русские разделы переведены'), 'Карточка уже на английском, но в ней есть разделы на русском: переведутся только они, остальное не трогается'), { disabled: Boolean(s.translating) })] : []),
      ...(english ? [] : [Object.assign(button(s.translating?.id === entry.id ? 'Перевожу…' : 'Перевести на английский', 'btn small', () => attempt(async () => {
        if (s.translating) return;
        setStatus('Перевожу карточку по разделам, это может занять несколько минут…');
        await persist();
        const job = s.translating = { id: entry.id, text: 'Начинаю перевод…' };
        s.translateError = null;
        render();
        try {
          await invoke('onLibraryTranslateCard', { cardId: entry.id, onProgress: (done, total, title) => { job.text = `Перевожу «${title}» (${done + 1} из ${total})…`; render(); } });
        } catch (error) {
          // a failed translation stays on the card until the next try: a line in the header is easy to miss
          s.translateError = { id: entry.id, text: error?.message || String(error) };
          throw error;
        } finally { s.translating = null; render(); }
        forget();
      }, 'Карточка переведена на английский'), 'Каждый раздел переводится моделью один к одному, без добавлений и пропусков'), { disabled: Boolean(s.translating) })]),
      element('span', { className: 'ku-hint ku-cstrip-note', text: english
        ? (note ? 'Русский оригинал остался в Obsidian. Чтобы перевести заново, загрузите русский текст кнопкой справа.' : 'Это рабочий текст карточки: рассказчик получает его как есть.')
        : (note ? 'Рассказчик читает английский лучше: переведите — русский оригинал останется в Obsidian.' : 'Русский текст в карточке заменится английским, оригинала нигде не останется: сделайте «Копию карточки», если он нужен.') }),
      element('span', { className: 'ku-push' }),
      ...(note ? [
        element('span', { className: note.stale ? 'ku-chip ku-stale' : 'ku-hint', title: note.path, text: note.stale ? 'Анкета в Obsidian изменилась' : `Анкета: ${note.path}` }),
        button(note.stale ? 'Обновить из Obsidian' : 'Загрузить заново', note.stale ? 'btn primary small' : 'btn small', () => refreshFromNotes([entry.id], forget),
          'Русский текст из заметки заменит разделы карточки; свои правила «когда» и ключи сохранятся. После обновления карточку нужно перевести заново.'),
      ] : []),
    ]);

    // Every tick redraws the window: the lists keep where they were scrolled to (per card and section), so nothing jumps to the top.
    const scrollKey = `${entry.id}:${s.selSection}`;
    const remember = (node, name) => node.addEventListener('scroll', () => { s.scroll = { ...(s.scroll?.key === scrollKey ? s.scroll : { key: scrollKey }), [name]: node.scrollTop }; });
    remember(pane, 'pane');
    remember(nav, 'nav');
    const restore = () => { if (s.scroll?.key !== scrollKey) return; if (s.scroll.pane) pane.scrollTop = s.scroll.pane; if (s.scroll.nav) nav.scrollTop = s.scroll.nav; };
    const wearLabel = foot.querySelector('.ku-wear');
    if (wearLabel) wearLabel.title = wearLabel.textContent.replace(/\s+/g, ' ').trim();
    const stripNote = strip.querySelector('.ku-cstrip-note');
    if (stripNote && strip.firstElementChild) strip.firstElementChild.title = stripNote.textContent;
    // beside another list (the encyclopedia, the persona window) the buttons come first of all; in a window of its own right under the head
    dialog.append(...(emb ? [foot, top] : [top, foot]), ...(clearPanel ? [clearPanel] : []), strip, element('div', { className: 'ku-cbodybox' }, [nav, pane]));
    queueMicrotask(restore);
    setTimeout(restore, 0);
    layer.append(dialog);
    if (s.refZoom && entry.refImage) {
      const zoom = element('div', { className: 'ku-refzoom', role: 'dialog', 'aria-label': `Референс: ${entry.name}` }, [element('img', { src: imageUrl(entry.refImage), alt: `Референс: ${entry.name}` })]);
      zoom.addEventListener('click', () => { s.refZoom = false; render(); });
      layer.append(zoom);
    }
    if (lookState(entry).open) layer.append(renderLook(entry, draft));
    if (s.focusedId !== entry.id) {
      s.focusedId = entry.id;
      setTimeout(() => { if (dialog.isConnected && !dialog.contains(ctx.shadow?.activeElement)) { nameInput.focus({ preventScroll: true }); if (/^Новый персонаж( \d+)?$/.test(nameInput.value)) nameInput.select(); } }, 0);
    }
    return layer;
  }

  /** «Чем описывать»: the model for the pictures of cards and personas. Empty = the one of the wardrobe pictures. */
  function modelField(st) {
    const snap = snapshot();
    const choices = snap.visionChoices ?? {};
    const profiles = choices.profiles ?? [];
    const now = snap.personaLookModel ?? '';
    const options = [
      { value: '', text: 'Как для картинок гардероба (Настройки → Модели и API → Картинки)' },
      ...profiles.map(profile => ({ value: `profile:${profile.id}`, text: `Профиль: ${profile.name}` })),
      { value: 'main', text: 'Как у таверны (модель текущего чата)' },
    ];
    if (now.startsWith('profile:') && !options.some(option => option.value === now)) options.push({ value: now, text: 'Профиль: (его уже нет)' });
    const select = element('select', { 'aria-label': 'Чем описывать', disabled: st.busy }, options.map(option => element('option', { value: option.value, text: option.text, selected: option.value === now })));
    select.addEventListener('change', () => attempt(() => act('onPersonaLookModel', { value: select.value }, 'persona-look-model')));
    return element('div', { className: 'ku-fld' }, [
      element('label', { className: 'ku-clabel', text: 'Чем описывать' }), select,
      element('p', { className: 'ku-hint', text: `Нужна модель, которая видит картинки. Профили берутся из «Connection Manager» таверны. Для описания ей даётся до 12 000 токенов, чтобы хватило и на размышления.${profiles.length ? '' : ' Профилей подключения нет: будет модель, выбранная для картинок гардероба.'}` }),
    ]);
  }

  const lookState = entry => ((s.looks ??= {})[entry.id] ??= { open: false, wishes: '', voice: false, voiceWishes: '', looks: '', voiceText: '', custom: '', busy: false, note: '', failed: false });

  /**
   * «Внешность по картинке» for a persona card (the same window as in the Pudrenitsa persona page): the picture, the wishes, the voice if
   * asked; the model writes the permanent looks in Russian, the text can be edited and is put into the sections «Внешность» / «Голос» of
   * the card (the draft: the card itself changes with «Сохранить»).
   */
  function renderLook(entry, draft) {
    const st = lookState(entry);
    const layer = element('div', { className: 'ku-wlayer ku-plook-layer' });
    const close = () => { if (st.busy) return; st.open = false; render(); };
    layer.addEventListener('click', event => { if (event.target === layer) close(); });
    const win = element('section', { className: 'ku-wcard ku-plook', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Внешность по картинке' });
    win.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    const own = entry.image ? imageUrl(entry.image) : entry.avatar ? `/User Avatars/${encodeURIComponent(entry.avatar)}` : '';
    const useRef = Boolean(entry.refImage) && !st.custom && (st.useRef ?? !own);
    const src = st.custom || (useRef ? imageUrl(entry.refImage) : own);
    const where = st.custom ? 'выбрана другая картинка, только для этого описания' : useRef ? 'рефлист карточки' : entry.image ? 'картинка карточки' : entry.avatar ? 'по умолчанию аватар персоны' : 'у карточки нет картинки: выберите её ниже';
    const field = (label, key, rows, placeholder) => {
      const area = element('textarea', { rows, value: st[key], placeholder, 'aria-label': label, disabled: st.busy });
      area.addEventListener('input', () => { st[key] = area.value; });
      return element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: label }), area]);
    };
    const voice = element('input', { type: 'checkbox', className: 'ku-switch', checked: st.voice, disabled: st.busy, 'aria-label': 'Добавить голос' });
    voice.addEventListener('change', () => { st.voice = voice.checked; render(); });
    const describe = async () => {
      st.busy = true; st.failed = false; st.note = 'Смотрю на картинку… Если модель думает, это может занять несколько минут.'; render();
      try {
        const done = await invoke('onCardDescribe', { cardId: entry.id, picture: st.custom, useRef, wishes: st.wishes, voice: st.voice, voiceWishes: st.voiceWishes });
        st.looks = done.looks; st.voiceText = done.voice || '';
        st.note = 'Готово. Поправьте текст и впишите его в карточку.';
      } catch (error) { st.failed = true; st.note = error?.message || String(error); } finally { st.busy = false; render(); }
    };
    const put = (kindName, text, label) => {
      const section = draft.sections.find(item => item.kind === kindName);
      if (!section) { st.failed = true; st.note = `В карточке нет раздела «${label}».`; render(); return; }
      section.text = text.trim(); s.selSection = section.id; st.failed = false;
      st.note = `Вписано в «${label}». Карточка изменится, когда вы нажмёте «Сохранить».`; render();
    };
    const filled = kindName => Boolean(draft.sections.find(item => item.kind === kindName)?.text.trim());
    const lookText = element('textarea', { rows: 7, value: st.looks, placeholder: 'Здесь появится описание', 'aria-label': 'Внешность по-русски', disabled: st.busy });
    lookText.addEventListener('input', () => { st.looks = lookText.value; });
    const voiceText = element('textarea', { rows: 4, value: st.voiceText, placeholder: 'Здесь появится описание голоса', 'aria-label': 'Голос по-русски', disabled: st.busy });
    voiceText.addEventListener('input', () => { st.voiceText = voiceText.value; });
    win.append(
      element('div', { className: 'ku-row' }, [element('h3', { className: 'ku-ltitle', text: 'Внешность по картинке' }), element('span', { className: 'ku-push' }), Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Закрыть', title: 'Закрыть' }, [icon('close')]), { onclick: close })]),
      element('strong', { text: entry.name }),
      element('div', { className: 'ku-plook-pic' }, [
        src ? element('img', { src, alt: entry.name }) : element('span', { className: 'ku-cport ku-cnoport', 'aria-hidden': 'true', text: entry.name.slice(0, 1).toUpperCase() }),
        element('div', { className: 'ku-plook-picinfo' }, [
          element('b', { text: 'Картинка' }), element('span', { className: 'ku-hint', text: where }),
          element('div', { className: 'ku-row' }, [
            filePicker('Другая картинка…', { multiple: false, className: 'btn small', onFiles: async files => { try { st.custom = await fileToDataUrl(files[0]); } catch (error) { setStatus(error?.message || 'Картинка не открылась', true); } render(); } }),
            ...(st.custom ? [button('Вернуть картинку карточки', 'btn small', () => { st.custom = ''; render(); })] : []),
            ...(entry.refImage && own ? [button('Картинка карточки', `btn small${!useRef && !st.custom ? ' primary' : ''}`, () => { st.custom = ''; st.useRef = false; render(); }), button('Рефлист', `btn small${useRef ? ' primary' : ''}`, () => { st.custom = ''; st.useRef = true; render(); })] : []),
          ]),
        ]),
      ]),
      modelField(st),
      field('Пожелания к внешности', 'wishes', 3, 'рост 156, веснушки, клыки; подчеркни глаза'),
      element('label', { className: 'ku-inline ku-plook-opt' }, [voice, element('span', {}, [element('strong', { text: 'Добавить голос' }), element('span', { className: 'ku-hint', text: 'только звучание (тембр, высота, темп); без впечатления на окружающих, словечек, фраз и придуманных привычек' })])]),
      ...(st.voice ? [field('Пожелания к голосу', 'voiceWishes', 2, 'низкий, с хрипотцой; когда злится, становится тише')] : []),
      element('div', { className: 'ku-row' }, [Object.assign(button(st.busy ? 'Описываю…' : 'Описать', 'btn primary small', describe), { disabled: st.busy || !src }), ...(st.note ? [element('span', { className: `ku-small${st.failed ? ' ku-danger' : ' muted'}`, text: st.note })] : [])]),
      element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: 'Внешность по-русски (можно править)' }), lookText]),
      element('div', { className: 'ku-row' }, [
        Object.assign(button('Вписать в «Внешность»', 'btn primary small', () => put('visual', st.looks, 'Внешность'), filled('visual') ? 'В разделе уже есть текст: он будет заменён' : ''), { disabled: st.busy || !st.looks.trim() }),
        ...(filled('visual') && st.looks.trim() ? [element('span', { className: 'ku-hint', text: 'В разделе уже есть текст, он заменится.' })] : []),
      ]),
      ...(st.voice ? [
        element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: 'Голос по-русски (можно править)' }), voiceText]),
        element('div', { className: 'ku-row' }, [
          Object.assign(button('Вписать в «Голос»', 'btn primary small', () => put('voice', st.voiceText, 'Голос')), { disabled: st.busy || !st.voiceText.trim() }),
          ...(filled('voice') && st.voiceText.trim() ? [element('span', { className: 'ku-hint', text: 'В разделе уже есть текст, он заменится.' })] : []),
        ]),
      ] : []),
      element('p', { className: 'ku-hint', text: 'Перевод на английский делается у всей карточки сразу: кнопка «Перевести на английский» вверху окна карточки.' }),
    );
    layer.append(win);
    // the window is built anew at every redraw: it goes back to where it was scrolled
    const at = st.scroll ?? 0;
    win.addEventListener('scroll', () => { st.scroll = win.scrollTop; });
    if (at) setTimeout(() => { win.scrollTop = at; }, 0);
    return layer;
  }

  /**
   * The closet of a card: the things (wardrobe cards) and sets (saved looks) that belong to this character. The chronicler picks a change of
   * clothes from them; here they can also be put on by hand. `closet` is the draft's { cardIds, lookIds }.
   */
  function renderClosetPane(entry, closet) {
    const wardrobe = snapshot().wardrobe ?? { cards: [], looks: [] };
    const owner = Object.entries(snapshot().cardByEntity ?? {}).find(([, card]) => card.id === entry.id)?.[0] ?? '';
    const tie = (list, id, on) => { const at = list.indexOf(id); if (on && at < 0) list.push(id); if (!on && at >= 0) list.splice(at, 1); };
    // A piece that is personal to ANOTHER character is not offered here (and neither is a set that holds one).
    const taken = personalPieces(library());
    const another = id => taken.has(id) && taken.get(id) !== entry.id;
    const wear = (cardIds, mode, done) => attempt(() => act('onWear', { entityId: owner, cardIds, mode }, 'wardrobe-wear'), done);
    const needChat = owner ? '' : 'Включите карточку в этом чате (переключатель внизу): тогда героя можно одеть';
    const order = new Map(WARDROBE_CATEGORIES.map(([id], index) => [id, index]));
    const categoryName = id => WARDROBE_CATEGORIES.find(([key]) => key === id)?.[1] ?? '';

    // Sets
    const looks = (wardrobe.looks ?? []).filter(look => !look.cardIds.some(another));
    // Tied ones go first, by what was tied when the closet was opened: ticking something must not move it under the cursor.
    if (!s.closetFirst || s.closetFirstFor !== entry.id) { s.closetFirst = new Set([...closet.cardIds, ...closet.lookIds]); s.closetFirstFor = entry.id; }
    const first = id => Number(s.closetFirst.has(id));
    const sortedLooks = [...looks].sort((left, right) => first(right.id) - first(left.id));
    const lookRows = sortedLooks.map(look => {
      const on = closet.lookIds.includes(look.id);
      const box = element('input', { type: 'checkbox', checked: on, 'aria-label': `Комплект «${look.name}» у героя` });
      box.addEventListener('change', () => { tie(closet.lookIds, look.id, box.checked); render(); });
      return element('div', { className: `ku-closet-row${on ? ' on' : ''}` }, [
        box,
        element('span', { className: 'ku-closet-name' }, [element('strong', { text: look.name }), element('span', { className: 'muted ku-small', text: ` · вещей: ${look.cardIds.length}` })]),
        ...(on ? [Object.assign(button('Надеть', 'btn small', () => wear(look.cardIds, 'replace', `Надет комплект «${look.name}»`), needChat || 'Надеть весь комплект вместо того, что надето'), { disabled: !owner })] : []),
      ]);
    });

    // Things: tied ones first, a search and a section to narrow the rest down.
    const query = (s.closetQuery ?? '').trim().toLocaleLowerCase('ru-RU');
    const category = s.closetCategory ?? '';
    // The whole wardrobe, whatever the gender: the narrowing is done by the lists next to the search.
    const everything = wardrobe.cards ?? [];
    const genderPick = s.closetGender ?? '';
    const hidden = everything.filter(card => another(card.id)).length;
    const all = everything.filter(card => !another(card.id));
    const found = all.filter(card => (!category || card.category === category)
      && (!genderPick || card.gender === genderPick)
      && (!query || `${cardLabel(card)} ${card.description ?? ''}`.toLocaleLowerCase('ru-RU').includes(query)));
    found.sort((left, right) => first(right.id) - first(left.id)
      || (order.get(left.category) ?? 99) - (order.get(right.category) ?? 99));
    const LIMIT = s.closetLimit ?? 120;
    const search = element('input', { type: 'search', value: s.closetQuery ?? '', placeholder: 'Найти вещь', 'aria-label': 'Поиск вещи в гардеробе', className: 'ku-search' });
    search.addEventListener('change', () => { s.closetQuery = search.value; s.closetLimit = 120; render(); });
    const section = element('select', { 'aria-label': 'Раздел гардероба' }, [
      element('option', { value: '', text: 'Все разделы' }),
      ...WARDROBE_CATEGORIES.map(([id, label]) => element('option', { value: id, text: label, selected: id === category })),
    ]);
    section.addEventListener('change', () => { s.closetCategory = section.value; s.closetLimit = 120; render(); });
    const genderSelect = element('select', { 'aria-label': 'Пол вещей' }, [element('option', { value: '', text: 'Любой пол' }), ...Object.entries(WARDROBE_GENDERS).map(([id, label]) => element('option', { value: id, text: label, selected: id === genderPick }))]);
    genderSelect.addEventListener('change', () => { s.closetGender = genderSelect.value; render(); });
    const tiles = element('div', { className: 'ku-closet-grid' }, found.slice(0, LIMIT).map(card => {
      const on = closet.cardIds.includes(card.id);
      const tile = element('button', { type: 'button', className: `ku-closet-tile${on ? ' on' : ''}`, 'aria-pressed': String(on), 'aria-label': `${cardLabel(card)} — ${on ? 'убрать из шкафа' : 'в шкаф'}`, title: categoryName(card.category) }, [
        card.image ? element('img', { src: imageUrl(card.image), alt: '', loading: 'lazy', draggable: false }) : element('span', { className: 'ku-closet-noimg', text: cardLabel(card).slice(0, 1) }),
        element('span', { className: 'ku-closet-cap', text: cardLabel(card) }),
      ]);
      tile.addEventListener('click', () => { tie(closet.cardIds, card.id, !on); if (on) { tie(closet.ownIds, card.id, false); tie(closet.fixedIds, card.id, false); } render(); });
      if (on && closet.ownIds.includes(card.id)) tile.append(element('span', { className: 'ku-closet-own', text: 'личная' }));
      return tile;
    }));
    const tiedCards = all.filter(card => closet.cardIds.includes(card.id));
    // The things in the closet, each with a tick «only this character»: nobody else may have it.
    const own = tiedCards.map(card => {
      const box = element('input', { type: 'checkbox', checked: closet.ownIds.includes(card.id), 'aria-label': `${cardLabel(card)}: только у этого героя` });
      box.addEventListener('change', () => { tie(closet.ownIds, card.id, box.checked); render(); });
      return element('label', { className: 'ku-closet-row' }, [box, element('span', { className: 'ku-closet-name' }, [element('strong', { text: cardLabel(card) }), element('span', { className: 'muted ku-small', text: ` · ${categoryName(card.category)}` })])]);
    });
    // Locked pieces are part of the character for good: on in every chat, never taken off.
    const locks = tiedCards.map(card => {
      const box = element('input', { type: 'checkbox', checked: closet.fixedIds.includes(card.id), 'aria-label': `${cardLabel(card)}: не снимается` });
      box.addEventListener('change', () => { tie(closet.fixedIds, card.id, box.checked); render(); });
      return element('label', { className: 'ku-closet-row' }, [box, element('span', { className: 'ku-closet-name' }, [element('strong', { text: cardLabel(card) }), element('span', { className: 'muted ku-small', text: ` · ${categoryName(card.category)}` })])]);
    });
    const wearAll = Object.assign(button(`Надеть отмеченные вещи (${tiedCards.length})`, 'btn small', () => wear(tiedCards.map(card => card.id), 'add', 'Вещи надеты'), needChat || 'Надеть все вещи шкафа поверх того, что надето'), { disabled: !owner || !tiedCards.length });

    return element('div', { className: 'ku-cpane' }, [
      element('div', { className: 'ku-ctitlerow' }, [element('h3', { className: 'ku-ctitle', text: 'Шкаф' }), element('span', { className: 'ku-chip', text: `комплектов ${closet.lookIds.length} · вещей ${closet.cardIds.length}` })]),
      element('p', { className: 'ku-hint', text: 'Что есть у этого героя из «Гардероба». Когда он переодевается в истории, летописец выбирает комплект или вещи отсюда (если подходящего нет, опишет одежду словами). Сами вы тоже можете надеть: кнопки «Надеть». Изменения шкафа сохраняются кнопкой «Сохранить».' }),
      element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: 'Комплекты' }), ...(lookRows.length ? lookRows : [element('p', { className: 'ku-hint', text: 'Комплектов для персонажей пока нет: соберите их в «Гардероб» → образ.' })])]),
      element('div', { className: 'ku-fld' }, [
        element('div', { className: 'ku-closet-sticky' }, [
          element('div', { className: 'ku-row' }, [element('label', { className: 'ku-clabel', text: 'Вещи' }), element('span', { className: 'ku-push' }), wearAll]),
          element('div', { className: 'ku-closet-filters' }, [search, section, genderSelect]),
        ]),
        ...(locks.length ? [element('details', { className: 'ku-cmore', open: closet.fixedIds.length > 0 }, [element('summary', { text: `🔒 Несъёмное: всегда на этом герое (${closet.fixedIds.length} из ${locks.length})` }), ...locks, element('p', { className: 'ku-hint', text: 'Татуировка, шрам, украшение, которое не снимают: вещь надета в каждом чате и всегда описана модели. Действует после «Сохранить».' })])] : []),
        ...(own.length ? [element('details', { className: 'ku-cmore' }, [element('summary', { text: `Личные вещи: отметьте, что принадлежит только этому герою (${closet.ownIds.length} из ${own.length})` }), ...own, element('p', { className: 'ku-hint', text: 'Личную вещь не увидят в шкафах других героев, и летописец не наденет её на других. Метка снимается тем же флажком.' })])] : []),
        found.length ? tiles : element('p', { className: 'ku-hint', text: all.length ? 'Ничего не найдено.' : 'В гардеробе пока нет вещей.' }),
        ...(hidden ? [element('p', { className: 'ku-hint', text: `Скрыто вещей, которые личные у других героев: ${hidden}.` })] : []),
        ...(found.length > LIMIT ? [element('p', { className: 'ku-hint', text: `Показано ${LIMIT} из ${found.length}: уточните поиск или раздел, либо покажите ещё.` }), button('Показать ещё 240', 'btn small', () => { s.closetLimit = LIMIT + 240; render(); }), button('Показать все', 'btn small', () => { s.closetLimit = found.length; render(); })] : []),
      ]),
    ]);
  }

  /** «Связанные карточки» of the open card: kept in the draft with everything else, saved by «Сохранить». */
  function linksBlock(entry) {
    if (s.linkPick?.id !== entry.id) s.linkPick = { id: entry.id, open: false, query: '' };
    const gone = new Set((library().characters ?? []).filter(card => personaGone(card, snapshot().tavernAvatars)).map(card => card.id));
    return renderCardLinks({ entry, name: s.draft.fields.name, links: s.draft.fields.links, folderId: s.draft.fields.folderId, folders: library().folders ?? [], cards: library().characters ?? [], gone, pathText, pick: s.linkPick, redraw: render });
  }

  /** The open section: its text, when the narrator gets it, and (folded) its name and kind. */
  /** «Разложить»: a text written before the two halves — this card's, or every card's. */
  function splitRow(entry, draft, section) {
    const waiting = (library().characters ?? []).filter(card => !card.persona && needsSplit(card.sections));
    const here = Boolean(needsSplit(draft.sections));
    if (!here && !waiting.length) return element('span', { hidden: true });
    const one = button(s.splitting ? 'Раскладываю…' : '✨ Разложить на боевые и бытовые', 'btn small', () => attempt(async () => {
      s.splitting = true;
      render();
      try {
        const parts = await invoke('onSplitSkills', { name: draft.name, text: section.text });
        let daily = draft.sections.find(item => item.kind === 'daily');
        if (!daily) draft.sections.splice(draft.sections.indexOf(section) + 1, 0, daily = makeSection({ kind: 'daily', text: '' }));
        section.text = parts.combat;
        daily.text = parts.daily;
      } finally { s.splitting = false; render(); }
    }, 'Навыки разложены. Проверьте и нажмите «Сохранить».'), 'Модель решает, какое предложение боевое, а какое бытовое. Сам текст не переписывается.');
    const all = button(`Во всех карточках (${waiting.length})`, 'btn small', () => attempt(async () => {
      s.splitting = true;
      render();
      try {
        await s.persistCard?.();
        const done = await invoke('onSplitSkillsAll');
        s.draft = null;
        setStatus(done.failed.length ? `Разложено: ${done.count}. Не получилось: ${done.failed.join(', ')}` : `Разложено карточек: ${done.count}`, Boolean(done.failed.length));
      } finally { s.splitting = false; render(); }
    }), `По запросу модели на каждую карточку, где навыки ещё одним текстом: ${waiting.length}.`);
    one.disabled = Boolean(s.splitting) || !here;
    all.disabled = Boolean(s.splitting) || !waiting.length;
    return element('div', { className: 'ku-row' }, [one, all]);
  }

  /** «When»: two plain choices, the second opens the list of own rules. `ensure` gives the section to write the rule into. */
  function whenChoice({ name, heading, kind, section, ensure, label = 'Своё правило отправки' }) {
    const own = Boolean(section()?.when);
    const radio = (value, checked) => {
      const input = element('input', { type: 'radio', name, checked });
      input.addEventListener('change', () => {
        if (!input.checked) return;
        if (value === 'default') delete section()?.when; else { const target = ensure(); target.when = target.when || 'always'; }
        render();
      });
      return input;
    };
    const select = element('select', { 'aria-label': label, disabled: !own },
      CARD_WHEN.map(key => element('option', { value: key, text: WHEN_LABELS[key] ?? key, selected: section()?.when === key })));
    select.addEventListener('change', () => { ensure().when = select.value; render(); });
    select.hidden = !own;
    const choice = (value, checked, text, hint) => element('label', { className: `ku-copt${checked ? ' on' : ''}`, title: hint }, [radio(value, checked), element('strong', { text })]);
    return element('div', { className: 'ku-copts ku-cwhen' }, [
      element('div', { className: 'ku-clabel', text: heading }),
      choice('default', !own, 'Как у всех разделов этого вида', `Для «${kind}» это правило из «Настройки → Суфлёр». Менять его сразу для всех карточек можно там.`),
      choice('own', own, 'Своё правило для этого раздела', '«Никогда» выключает раздел, не стирая текст; «по ключевым словам» отправляет, только если слово есть в посте.'),
      select,
    ]);
  }

  /** The everyday half of «Навыки»: its own text and its own rule of sending. The section appears with the first typed letter. */
  function dailyBlock(draft, main) {
    let daily = draft.sections.find(item => item.kind === 'daily');
    const ensure = () => {
      if (!daily) draft.sections.splice(draft.sections.indexOf(main) + 1, 0, daily = makeSection({ kind: 'daily', text: '' }));
      return daily;
    };
    const text = element('textarea', { rows: 6, value: daily?.text ?? '', 'aria-label': 'Бытовые навыки' });
    const fit = () => { text.style.height = 'auto'; text.style.height = `${Math.max(140, text.scrollHeight + 4)}px`; };
    setTimeout(fit, 0);
    text.addEventListener('input', () => { ensure().text = text.value; fit(); });
    const common = snapshot().settings?.loreGate?.sections?.daily?.when ?? 'always';
    const when = whenChoice({ name: 'ku-card-when-daily', heading: 'Когда рассказчик получает бытовые навыки', kind: GATE_SECTIONS.daily.label, section: () => daily, ensure, label: 'Когда отправлять бытовые навыки' });
    const keys = daily?.when === 'keys' || (!daily?.when && common === 'keys')
      ? element('textarea', { rows: 2, className: 'ku-keys', value: (daily?.keys ?? []).join('\n'), 'aria-label': 'Ключевые слова бытовых навыков', placeholder: 'кухня\nбайк' }) : null;
    keys?.addEventListener('input', () => { const list = splitKeys(keys.value); if (list.length) ensure().keys = list; else delete daily?.keys; });
    return element('div', { className: 'ku-fld' }, [
      element('div', { className: 'ku-ctitlerow' }, [element('label', { className: 'ku-clabel', text: 'Бытовые навыки' })]),
      text,
      when,
      ...(keys ? [keys] : []),
    ]);
  }

  function renderSectionPane(section, position, status, entry, basics = null, clans = null) {
    const draft = s.draft.fields;
    const own = status?.get(section.id);
    const kindLabel = key => (key === 'other' ? 'Прочее (по ключевым словам)' : CARD_SECTION_KINDS[key]);
    const chip = section.off ? element('span', { className: 'ku-chip', text: 'выключен: не уходит рассказчику' }) : !own ? null : own.action === 'force'
      ? element('span', { className: 'ku-chip told', text: 'сейчас уходит в запрос' })
      : element('span', { className: 'ku-chip', title: own.action === 'trim' ? 'Блок «Карточки» упёрся в лимит объёма' : '', text: own.action === 'trim' ? 'не влезло в лимит объёма' : `сейчас придержан${own.why ? `: ${own.why}` : ''}` });
    const trimmedNote = own?.action === 'trim'
      ? element('p', { className: 'ku-hint', text: `Сейчас этот раздел не уходит рассказчику: не хватило общего объёма Закулисья (в запрос идут те, кто в сцене, и только нужные разделы). Объём меняется в «Настройки → Что получает модель».` })
      : null;

    // This section alone into English, even when the rest of the card is translated already.
    // «Внешность» holds the other two looks as well: they are translated with it
    const russianLooks = section.kind === 'visual' && looksParts({ looks: s.draft?.fields?.looks }).some(part => textIsRussian(part.text));
    const translateRow = entry && (section.text.trim() || russianLooks) ? element('div', { className: 'ku-row ku-sectrans' }, [
      textIsRussian(section.text) || russianLooks
        ? Object.assign(button(s.translating?.id === entry.id ? 'Перевожу…' : 'Перевести этот раздел на английский', 'btn small', () => attempt(async () => {
          if (s.translating) return;
          const keep = s.selSection;
          await s.persistCard?.();
          s.selSection = keep;
          const job = s.translating = { id: entry.id, text: `Перевожу «${section.title}»…` };
          s.translateError = null;
          render();
          try { await invoke('onLibraryTranslateSections', { cardId: entry.id, sectionIds: [section.id] }); }
          catch (error) { s.translateError = { id: entry.id, text: error?.message || String(error) }; throw error; }
          finally { s.translating = null; render(); }
          s.draft = null;
        }, 'Раздел переведён на английский'), 'Модель переведёт только этот раздел, остальные разделы не меняются. Русский текст раздела заменится переводом'), { disabled: Boolean(s.translating) })
        : element('span', { className: 'ku-chip told', text: 'Раздел на английском' }),
    ]) : null;
    const count = element('p', { className: 'ku-hint' });
    const showCount = () => { count.textContent = `Что рассказчик должен знать об этом: факты, привычки, как говорит. Пустой раздел в запрос не уходит. Сейчас ${section.text.trim().length} зн.`; };
    showCount();
    const text = element('textarea', { rows: 9, value: section.text, id: 'ku-card-text', 'aria-label': `Текст раздела ${section.title}` });
    // grows with its text: one scroll (the pane's), not a scroll inside a scroll
    const fitText = () => { text.style.height = 'auto'; text.style.height = `${Math.max(220, text.scrollHeight + 4)}px`; };
    setTimeout(fitText, 0);
    text.addEventListener('input', () => { section.text = text.value; showCount(); fitText(); hideSplit(); });

    // Under the text: its Russian original, for the author only (a translation puts it here by itself; it is never sent to a model)
    s.ruOpen ??= new Set();
    const ruText = element('textarea', { rows: 7, value: section.ru ?? '', 'aria-label': `Русский текст раздела ${section.title}`, placeholder: 'Русский оригинал этого раздела. Модели он не уходит: он нужен тебе, чтобы читать и править по-русски. Перевод на английский кладёт сюда русский текст сам.' });
    ruText.addEventListener('input', () => { if (ruText.value.trim()) section.ru = ruText.value; else delete section.ru; });
    const ruBox = element('details', { className: 'ku-ru' }, [element('summary', { text: section.ru?.trim() ? 'Русский текст' : 'Русский текст (пусто)' }), ruText]);
    ruBox.open = s.ruOpen.has(section.id);
    ruBox.addEventListener('toggle', () => { if (ruBox.open) s.ruOpen.add(section.id); else s.ruOpen.delete(section.id); });

    // Select a piece of the text: a plaque «Создать раздел» appears; the piece moves into a new section and goes out of this one.
    const textWrap = element('div', { className: 'ku-textwrap' });
    const splitPlaque = element('div', { className: 'ku-splitplaque', hidden: true, role: 'status' });
    let picked = null;
    function hideSplit() { picked = null; splitPlaque.hidden = true; }
    function showSplit() {
      const start = text.selectionStart;
      const end = text.selectionEnd;
      if (end - start < 1 || !text.value.slice(start, end).trim()) { hideSplit(); return; }
      picked = { start, end };
      splitPlaque.hidden = false;
      splitPlaque.firstElementChild.textContent = `${text.value.slice(start, end).trim().length} зн.`;
      placeSplit(end);
    }
    /** The plaque stands under the end of the selection: the place of that point in the text is measured on a hidden copy of the field. */
    function placeSplit(end) {
      try {
        const look = getComputedStyle(text);
        const mirror = element('div');
        for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform', 'tabSize', 'boxSizing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth']) mirror.style[name] = look[name];
        Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '0', width: `${text.offsetWidth}px`, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
        const mark = element('span', { text: '​' });
        mirror.append(document.createTextNode(text.value.slice(0, end)), mark);
        textWrap.append(mirror);
        const lineHeight = parseFloat(look.lineHeight) || (parseFloat(look.fontSize) || 14) * 1.4;
        const top = mark.offsetTop - text.scrollTop + lineHeight + 4;
        const left = Math.max(0, Math.min(mark.offsetLeft, text.offsetWidth - splitPlaque.offsetWidth - 8));
        mirror.remove();
        splitPlaque.style.top = `${top}px`;
        splitPlaque.style.left = `${left}px`;
      } catch (error) { splitPlaque.style.top = ''; splitPlaque.style.left = ''; }
    }
    const split = element('button', { type: 'button', className: 'btn small primary', text: 'Создать раздел', title: 'Выделенное перенесётся в новый раздел и исчезнет из этого' });
    split.addEventListener('mousedown', event => event.preventDefault()); // the selection must survive the press
    split.addEventListener('click', () => {
      if (!picked) return;
      const { start, end } = picked;
      const piece = text.value.slice(start, end).trim();
      if (!piece) { hideSplit(); return; }
      const before = text.value.slice(0, start).replace(/[ \t]+$/, '');
      const after = text.value.slice(end).replace(/^[ \t]+/, '');
      // the seam closes without a hole: no more than one empty line where the piece was
      // the LIVE draft of the card, found by the id of the section (not the objects of this drawing)
      const live = s.draft?.id === entry.id ? s.draft.fields : draft;
      const source = live.sections.find(item => item.id === section.id) ?? section;
      source.text = `${before}${after}`.replace(/\n{3,}/g, '\n\n').trim();
      const created = makeSection({ kind: section.kind, title: 'Новый раздел', text: piece, ...(section.when ? { when: section.when } : {}), ...(section.keys?.length ? { keys: [...section.keys] } : {}) });
      live.sections.push(created); // at the end of the list
      s.selSection = created.id;
      s.naming = created.id;
      setStatus(`Перенесено в новый раздел: ${piece.length} зн. Назовите его в поле над текстом. Он отправляется так же, как «${section.title || CARD_SECTION_KINDS[section.kind]}». Уже сохранено.`);
      render();
      keepSections(entry, live).catch(error => setStatus(`Перенесено, но не сохранилось: ${error?.message || error}`, true));
    });
    splitPlaque.append(element('span', { className: 'ku-small' }), split);
    textWrap.append(text, splitPlaque);
    for (const type of ['select', 'mouseup', 'keyup']) text.addEventListener(type, () => setTimeout(showSplit, 0));
    text.addEventListener('blur', () => setTimeout(() => { if (!splitPlaque.contains(document.activeElement)) hideSplit(); }, 150));

    // «Отношения»: the gallery of plates; the first section of this kind holds it.
    const gallery = entry && section.kind === 'relationships' && draft.sections.find(item => item.kind === 'relationships' && !isBond(item)) === section ? (() => {
      const cards = library().characters ?? [];
      const offered = bondCards(entry, draft);
      const common = snapshot().settings?.loreGate?.sections?.relationships?.when ?? 'pair';
      return renderBondGallery({
        ownerId: entry.id, draft, general: section, cards, offered, whenLabels: WHEN_LABELS, whenRule: WHEN_LABELS[common] ?? common, persona: personaMode, status,
        picture: card => picture(card), view: (s.bondView ??= { open: false, query: '', bar: '', removing: '' }), redraw: render, setStatus,
        bar: item => renderSectionBar({ ...genDeps(entry, draft, genState(entry, draft)), section: item, openPage: () => { s.selSection = GENERATE; render(); } }),
        openCard: card => { if (s.openCardById) s.openCardById(card); },
      });
    })() : null;

    // «Углубить характер»: ready reactions become causes; the person sees «было / стало» and decides.
    const deepenBox = entry && section.kind === 'character' ? (() => {
      const job = s.deepen?.id === section.id ? s.deepen : null;
      const run = async () => {
        if (s.working) return;
        const mine = s.deepen = { id: section.id, wishes: genState(entry, draft).sectionWishes[section.id] ?? '', busy: true };
        s.working = { id: entry.id, text: 'Углубляю характер…' };
        render();
        try {
          const made = await invoke('onCardDeepen', {
            card: { id: entry.id, name: draft.name, gender: draft.gender, worldId: entry.worldId, folderId: draft.folderId, links: draft.links, sections: draft.sections.filter(isBond) },
            title: section.title, text: section.text, wishes: mine.wishes,
            others: draft.sections.filter(item => item.id !== section.id && !['nsfw', 'private'].includes(item.kind) && item.text.trim()).map(item => ({ title: item.title, text: item.text })),
          });
          Object.assign(mine, { was: section.text, text: made.text, note: made.note });
        } catch (error) { mine.error = error?.message || String(error); setStatus(mine.error, true); }
        finally { mine.busy = false; s.working = null; render(); }
      };
      const go = Object.assign(button(job?.busy ? 'Углубляю…' : job?.text ? '✨ Ещё вариант' : '✨ Углубить', 'btn small', run, 'Углубить характер: готовые реакции станут причинами (чего хочет, чего боится, как понимает людей), с пожеланием из строки или без него. Герой сверяется с соседями по миру, чтобы они не повторяли друг друга. Текст заменится только после вашего согласия. Модель: «Настройки → Модели и API»'), { disabled: Boolean(job?.busy || s.working || s.gen?.running || !section.text.trim()) });
      const compare = job?.text ? (() => {
        const next = element('textarea', { value: job.text, 'aria-label': 'Новый характер (можно поправить)' });
        next.addEventListener('input', () => { job.text = next.value; });
        return [
          element('div', { className: 'ku-deepen' }, [
            element('label', { className: 'ku-label' }, [element('span', { text: `Было · ${job.was.trim().length} зн.` }), element('textarea', { value: job.was, readOnly: true, 'aria-label': 'Прежний характер' })]),
            element('label', { className: 'ku-label' }, [element('span', { text: `Стало · ${job.text.trim().length} зн.` }), next]),
          ]),
          ...(job.note ? [element('p', { className: 'ku-hint', text: `Заметка модели: ${job.note}` })] : []),
          element('div', { className: 'ku-row' }, [
            button('Заменить', 'btn small primary', () => {
              if (!job.text.trim()) { setStatus('Новый текст пустой, заменять нечем.', true); return; }
              const live = s.draft.fields.sections.find(item => item.id === section.id);
              if (!live) return;
              const gen = genState(entry, s.draft.fields);
              gen.backup = new Map([...(gen.backup ?? []), [section.id, live.text]]);
              live.text = job.text.trim();
              s.deepen = null;
              render();
              keepSections(entry, s.draft.fields).then(() => setStatus('Характер заменён и сохранён. Прежний вернёт кнопка «Вернуть прежний текст».')).catch(error => setStatus(`Заменено, но не сохранилось: ${error?.message || error}`, true));
            }),
            button('Оставить как было', 'btn small', () => { s.deepen = null; render(); }),
          ]),
        ];
      })() : [];
      return { busy: Boolean(job?.busy), buttons: [go], below: [
        ...(job?.error ? [element('p', { className: 'ku-gerror', role: 'alert', text: job.error })] : []),
        ...compare,
      ] };
    })() : null;

    const whenBox = whenChoice({ name: 'ku-card-when', heading: 'Когда рассказчик получает этот раздел', kind: kindLabel(section.kind), section: () => section, ensure: () => section });
    const common = snapshot().settings?.loreGate?.sections?.[section.kind]?.when;
    const byKeys = section.when === 'keys' || (!section.when && (section.kind === 'other' || common === 'keys'));
    // A field that grows with its text, one key to a line: a regex is long and must be seen whole, not scrolled with the arrow keys.
    const keys = element('textarea', { rows: 2, value: (section.keys ?? []).join('\n'), id: 'ku-card-keys', 'aria-label': 'Ключевые слова раздела', placeholder: 'бабу\nбайк', disabled: !byKeys, className: 'ku-keys' });
    const fitKeys = () => { keys.style.height = 'auto'; keys.style.height = `${Math.min(400, Math.max(48, keys.scrollHeight + 2))}px`; };
    setTimeout(fitKeys, 0);
    const saveKeys = list => { if (list.length) section.keys = list; else delete section.keys; };
    keys.addEventListener('input', () => { saveKeys(splitKeys(keys.value)); fitKeys(); });
    // «Put on a regex»: the words typed become regular expressions of the chosen kind (the form lorebook keys have); «take off» turns them back.
    const regexMode = element('select', { 'aria-label': 'Какой регекс надеть', disabled: !byKeys }, Object.entries(KEY_REGEX_MODES).map(([id, text]) => element('option', { value: id, text, selected: id === (s.regexMode ?? 'endings') })));
    regexMode.addEventListener('change', () => { s.regexMode = regexMode.value; });
    const rewriteKeys = convert => { const list = splitKeys(keys.value).map(convert); saveKeys(list); keys.value = list.join('\n'); fitKeys(); };
    const regexRow = element('div', { className: 'ku-row' }, [
      regexMode,
      Object.assign(button('Надеть регекс', 'btn small', () => rewriteKeys(word => keyToRegex(word, regexMode.value)), 'Каждое слово из поля станет регулярным выражением выбранного вида'), { disabled: !byKeys }),
      Object.assign(button('Снять регекс', 'btn small', () => rewriteKeys(keyFromRegex), 'Вернуть обычные слова там, где регекс надела кнопка'), { disabled: !byKeys }),
    ]);

    // A new section is named right here; a finished one keeps its name.
    const naming = s.naming === section.id || section.title === 'Новый раздел';
    const title = element('input', { type: 'text', value: section.title, 'aria-label': 'Название раздела' });
    title.addEventListener('input', () => { section.title = title.value; });
    title.addEventListener('change', () => render());
    const nameRow = naming ? element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', text: 'Название раздела' }), title]) : null;

    const drop = Object.assign(button('Убрать раздел', 'btn small danger', () => { draft.sections.splice(position, 1); render(); }, personaMode && ['visual', 'voice', 'private'].includes(section.kind) ? 'Внешность, голос и скрытый характер обязательны у карточки персоны' : 'Убрать раздел'),
      { disabled: (personaMode && ['visual', 'voice', 'private'].includes(section.kind)) || Boolean(gallery && draft.sections.some(isBond)) });
    // the required sections of a character card stay for good: there is nothing to press
    drop.hidden = !personaMode && isRequiredSection(section);
    // The head of the pane: the writing by the model, folded away (closed when the card is opened), and «Убрать раздел».
    const head = bar => {
      const fold = bar ? element('details', { className: 'ku-gfold' }, [element('summary', { text: '✨ Написать или исправить с моделью' }), bar]) : null;
      if (fold) {
        fold.open = Boolean(s.draft?.barOpen || s.gen?.running || s.deepen?.id === section.id);
        fold.addEventListener('toggle', () => { if (s.draft) s.draft.barOpen = fold.open; });
      }
      return element('div', { className: 'ku-chead' }, [...(fold ? [fold] : []), drop]);
    };

    const auRow = section.kind === 'private' ? element('p', { className: 'ku-hint', text: 'Это раздел для генерации факторов отношений: модель читает его, когда пишет факторы линии с этим героем. Модели в чат он не уходит.' }) : null;

    // «Подобрать слова»: only for a section that goes by key words
    const ownKeys = !personaMode && byKeys;
    const keyed = draft.sections.filter(item => item.text?.trim() && (item.when === 'keys' || (!item.when && item.kind === 'other')));
    const suggest = list => attempt(async () => {
      const targets = list.map(item => ({ id: item.id, name: draft.name || 'Character', title: item.title || CARD_SECTION_KINDS[item.kind], text: item.text, keys: item.keys ?? [], near: '' }));
      const chosen = await invoke('onSuggestKeys', { targets, kind: 'card' });
      if (!chosen) return;
      for (const item of list) if (chosen[item.id]) { if (chosen[item.id].length) item.keys = chosen[item.id]; else delete item.keys; }
      render();
    });
    const suggestRow = ownKeys && keyed.length ? element('div', { className: 'ku-row' }, [
      ...(section.text?.trim() ? [button('✨ Подобрать слова', 'btn small', () => suggest([section]), 'Модель предложит слова по тексту раздела, они посчитаются по чатам, а ты отметишь нужные')] : []),
      ...(keyed.length > 1 ? [button(`✨ Для всех разделов по ключам (${keyed.length})`, 'btn small', () => suggest(keyed), 'То же для всех разделов карточки, которые уходят по ключевым словам')] : []),
    ]) : null;

    // The gallery has no general text: the bar on top writes the plates.
    const plated = gallery ? draft.sections.filter(isBond) : [];
    const linked = gallery ? draft.links.filter(link => (library().characters ?? []).some(card => card.id === link.id) && !plated.some(item => item.about === link.id)).length : 0;
    const galleryBar = gallery ? renderSectionBar({ ...genDeps(entry, draft, genState(entry, draft)), section, openPage: () => { s.selSection = GENERATE; render(); },
      group: { count: plated.filter(item => !item.off).length + linked, has: plated.some(item => !item.off && item.text.trim()), jobs: fresh => plateJobs(draft, library().characters ?? [], fresh) } }) : null;

    // «Внешность» holds three looks: the text of the section is the first of them
    const withLooks = main => (entry && section.kind === 'visual' && s.draft?.fields?.looks ? renderLooks({
      main, looks: s.draft.fields.looks, redraw: render,
      // the other cards of the world the card was made in (a card of no world: all of them)
      cards: (library().characters ?? []).filter(card => card.id !== entry.id && (!entry.persona || !card.persona) && (!entry.worldId || card.worldId === entry.worldId)).map(card => ({ id: card.id, name: card.name })).sort((left, right) => left.name.localeCompare(right.name, 'ru')),
    }) : main);

    return element('div', { className: 'ku-cpane' }, [
      head(gallery ? galleryBar : entry ? renderSectionBar({ ...genDeps(entry, draft, genState(entry, draft)), section, openPage: () => { s.selSection = GENERATE; render(); }, extra: deepenBox }) : null),
      ...(nameRow ? [nameRow] : []),
      ...(basics ? [basics] : []),
      ...(section.kind === 'skills' && entry ? [splitRow(entry, draft, section)] : []),
      ...(gallery ? [gallery] : entry && /отношен|связи|relationship/i.test(section.title) ? [linksBlock(entry)] : []),
      ...(gallery ? [] : [
      ...(trimmedNote ? [trimmedNote] : []),
      withLooks(element('div', { className: 'ku-fld' }, [element('div', { className: 'ku-ctitlerow' }, [element('label', { className: 'ku-clabel', htmlFor: 'ku-card-text', text: section.kind === 'skills' ? 'Боевые навыки' : 'Текст раздела' }), ...(chip ? [chip] : []),
        ...(section.kind === 'voice' ? [button('Заготовка досье голоса', 'btn small', () => { const template = ['Манера речи: темп, громкость, длина фраз, любимые обороты', 'Фирменные фразы: ', 'Ласковые обращения: ', 'Грубости и ругательства: ', 'Как говорит, когда злится: ', 'Как говорит, когда нежничает: ', 'Как говорит, когда смущается: ', 'Привычки в речи (слова-паразиты, междометия, смех): '].join('\n'); section.text = section.text?.trim() ? `${section.text.trim()}\n\n${template}` : template; render(); }, 'Вставляет в текст раздела готовые строки для голоса героя (манера, фирменные фразы, обращения, грубости, речь в гневе, нежности и смущении). Остаётся заполнить.')] : []),
      ]), ...(translateRow ? [translateRow] : []), textWrap, count, ...(entry ? [ruBox] : [])])),
      ...(personaMode ? [] : [whenBox]),
      ...(personaMode ? [element('p', { className: 'ku-hint', text: 'Разделы персоны уходят модели всегда: ни правил отправки, ни ключевых слов тут не нужно.' })] : []),
      ...(personaMode || !byKeys ? [] : [element('div', { className: 'ku-fld' }, [element('label', { className: 'ku-clabel', htmlFor: 'ku-card-keys', text: 'Ключевые слова' }), keys, regexRow, ...(suggestRow ? [suggestRow] : []), element('p', { className: 'ku-hint', text: byKeys ? 'Раздел попадёт в запрос, только если одно из этих слов встретится в вашем последнем посте или в предыдущем ответе. Каждое слово с новой строки (или через запятую). Без слов такой раздел не уйдёт никогда. Обычное слово находится и внутри других слов («байк» найдёт и «байкер»); «Надеть регекс» делает поиск точнее: только слово с окончаниями, только целиком или любое начинающееся так. Свой регекс можно писать вручную: /байк(а|у)?/i.' : 'Поле работает, когда правило раздела — «по ключевым словам». Сейчас у раздела другое правило, слова не нужны: выберите «Своё правило» → «по ключевым словам» выше.' })])]),
      ...(auRow ? [auRow] : []),
      ...(section.kind === 'skills' ? [dailyBlock(draft, section)] : []),
      ]),
      ...(clans ? [clans] : []),
    ]);
  }

  // ---- Notes (Obsidian) ----------------------------------------------------------

  /** The notes of the remembered folder; asks the browser (and, with nothing remembered, the user) when `ask` is set. null = not available. */
  const slot = () => (personaMode ? 'personas' : 'cards');
  async function notesFromFolder(ask) {
    if (!canRememberFolder()) return null;
    let handle = await recallFolder(slot());
    if (!handle) {
      if (!ask) return null;
      handle = await pickFolder(slot());
      if (!handle) return null;
      await rememberFolder(handle, slot());
    }
    if (!(await access(handle, ask))) return null;
    return readNotes(handle);
  }

  /** Files of a folder picked with a plain input (browsers without the folder API): [{ path, text }]. */
  async function notesFromPicked(picked) {
    const files = [];
    for (const file of picked) {
      if (!/\.(md|markdown)$/i.test(file.name) || file.size > 1_000_000) continue;
      try { files.push({ path: file.webkitRelativePath || file.name, text: await file.text() }); }
      catch (error) { console.warn('[Kulisy] A note could not be read.', error); }
    }
    return files;
  }

  const NO_FOLDER = 'Папка с анкетами не выбрана или браузер не дал доступ.';
  const afterCheck = result => (result.changed.length ? `В Obsidian изменились анкеты: ${result.changed.length}. Они подсвечены в списке.` : `Изменений нет: сверено ${result.same}${result.missing.length ? `, заметки не найдены: ${result.missing.length}` : ''}.`);

  /** Compare the cards with their notes; `files` are given when the folder was picked just now. */
  async function checkNotes(files) {
    await attempt(async () => {
      const notes = files ?? await notesFromFolder(true);
      if (!notes) throw new Error(NO_FOLDER);
      return invoke('onLibraryCheckNotes', { files: notes, persona: personaMode });
    }, afterCheck);
  }

  /** Load cards again from their notes (all marked changed when ids are not given). */
  async function refreshFromNotes(cardIds, after, files) {
    await attempt(async () => {
      const notes = files ?? await notesFromFolder(true);
      if (!notes) throw new Error(NO_FOLDER);
      const result = await invoke('onLibraryRefreshCards', { files: notes, cardIds, persona: personaMode });
      after?.();
      return result;
    }, result => `Обновлено карточек: ${result?.updated?.length ?? 0}${result?.skipped?.length ? `, заметки не найдены: ${result.skipped.length}` : ''}. Теперь они на русском — переведите.`);
  }

  /** A quiet look at the notes when the page opens, if the browser still lets the remembered folder be read. */
  async function lookAtNotesQuietly() {
    try {
      const handle = await recallFolder(slot());
      if (!handle || !(await access(handle, false))) return;
      const result = await invoke('onLibraryCheckNotes', { files: await readNotes(handle), persona: personaMode });
      if (result?.changed?.length) { setStatus(afterCheck(result)); render(); }
    } catch (error) { console.warn('[Kulisy] The notes could not be checked.', error); }
  }

  /** The row above the cards: check the notes, load the changed ones again, translate. */
  function notesBar() {
    const mine = (library().characters ?? []).filter(card => Boolean(card.persona) === personaMode);
    const withNote = mine.filter(card => card.source);
    const stale = withNote.filter(card => card.source.stale);
    const russian = mine.filter(card => !cardIsEnglish(card) && (card.sections.some(section => section.text.trim()) || (card.records ?? []).length));
    if (!s.looked) { s.looked = true; if (withNote.length) lookAtNotesQuietly(); }
    const check = canRememberFolder()
      ? button('Проверить Obsidian', 'btn small', () => checkNotes(), 'Сверить анкеты в библиотеке с заметками в выбранной папке: изменённые будут подсвечены')
      : filePicker('Проверить Obsidian', { accept: '', directory: true, onFiles: async picked => checkNotes(await notesFromPicked(picked)), title: 'Выбрать папку с анкетами: изменённые будут подсвечены' });
    return element('div', { className: `ku-notesbar${stale.length ? ' stale' : ''}` }, [
      element('span', { className: 'ku-small', text: stale.length ? `В Obsidian изменились анкеты: ${stale.length}` : withNote.length ? `Карточек из Obsidian: ${withNote.length}, изменений не найдено` : 'Карточки из папки анкет Obsidian можно обновлять и сверять' }),
      element('span', { className: 'ku-push' }),
      Object.assign(button('Почистить клички', 'btn small', () => attempt(() => invoke('onLibraryStripLatinAliases', {}), count => (count ? `Почищено кличек: ${count}` : '')), 'Убрать из кличек всех карточек английские варианты (Izana, Mikey…), скобки с содержимым, кавычки и лишние знаки по краям. Имена карточек и склонения не трогаются'),
        { disabled: !(library().characters ?? []).some(card => (card.aliases ?? []).some(alias => tidyAlias(alias) !== alias)) }),
      check,
      ...(stale.length ? [canRememberFolder()
        ? button(`Обновить изменённые (${stale.length})`, 'btn primary small', () => refreshFromNotes(null), 'Загрузить русский текст изменённых анкет заново')
        : filePicker(`Обновить изменённые (${stale.length})`, { accept: '', directory: true, className: 'btn primary small', onFiles: async picked => refreshFromNotes(null, null, await notesFromPicked(picked)) })] : []),
      ...(russian.length ? [button(`Перевести русские (${russian.length})`, 'btn small', () => attempt(() => withJob('Перевожу карточки…', progress => invoke('onLibraryTranslateCards', { cardIds: russian.map(card => card.id), onProgress: progress })), result => `Переведено карточек: ${result?.done?.length ?? 0}${result?.failed?.length ? `, не удалось: ${result.failed.length}` : ''}`), 'Перевести на английский все карточки, которые ещё на русском')] : []),
    ]);
  }

  /** The page «Библиотека персонажей»: the gallery of character cards and a line about what they add to the request now. */
  function renderCards() {
    useShelf('characters');
    // a person asked for from the encyclopedia (a member of a clan): that card opens
    if (libraryFocus.cardId) { s.openId = libraryFocus.cardId; libraryFocus.cardId = ''; }
    const view = element('div', { className: 'records-view' });
    const report = snapshot().cardsReport;
    const tokens = Number(snapshot().cardsTokens) || 0;
    const attached = (snapshot().linkedCharacterIds ?? []).length;
    const line = report?.sent
      ? `В запросе сейчас: разделов ${report.sent}, ${(report.used ?? report.characters).toLocaleString('ru-RU')} зн. всего блока (≈${tokens.toLocaleString('ru-RU')} ток., это же число в «Что получает модель»)${report.trimmed ? `, не влезло: ${report.trimmed} (${(report.trimmedNames ?? []).join(', ')}); занято ${report.used} из ${report.limit} зн.` : ''}.`
      : attached ? 'Карточки включены, но сейчас в запрос ничего не уходит: нужные герои не в сцене или их разделы придержаны правилами.' : 'Включите карточку переключателем — она подключится к персонажу чата.';
    view.append(
      element('p', { className: 'muted ku-small', text: 'Персонаж, записанный один раз: разделы анкеты хранятся вне чатов, а в чате рассказчик получает только нужные — по правилам «Суфлёра» (Настройки → «Суфлёр»).' }),
      element('p', { className: 'ku-small ku-cline', text: line }),
      notesBar(),
      renderLibrary('characters'),
    );
    return view;
  }

  // ---- Import --------------------------------------------------------------------

  /** The list of anketas of a picked folder with a tick for each: what to load. */
  function renderNotesChooser(importFiles) {
    const { files, list, picked } = s.notes;
    const wanted = s.notes.query.trim().toLocaleLowerCase('ru-RU');
    const shown = list.filter(item => !wanted || `${item.name} ${item.folder}`.toLocaleLowerCase('ru-RU').includes(wanted));
    const search = element('input', { type: 'search', value: s.notes.query, placeholder: 'Найти в списке', 'aria-label': 'Поиск в списке', className: 'ku-search' });
    search.addEventListener('change', () => { s.notes.query = search.value; render(); });
    const rows = element('div', { className: 'ku-import-list' }, shown.map(item => {
      const box = element('input', { type: 'checkbox', checked: picked.has(item.path) });
      box.addEventListener('change', () => { if (box.checked) picked.add(item.path); else picked.delete(item.path); render(); });
      return element('label', { className: 'roster-item' }, [box, element('span', {}, [
        element('strong', { text: item.name }),
        element('span', { className: 'muted ku-small', text: ` ${item.folder ? `${item.folder} · ` : ''}${cards() ? `разделов: ${item.sections}` : `${item.size} зн.`}${item.exists ? ' · уже есть в библиотеке' : ''}` }),
      ])]);
    }));
    const go = button(`Загрузить отмеченные (${picked.size})`, 'btn primary small', async () => {
      const chosen = files.filter(file => picked.has(file.path));
      s.notes = null;
      await importFiles(chosen);
    });
    go.disabled = !picked.size;
    const all = button('Отметить все', 'btn small', () => { for (const item of shown) picked.add(item.path); render(); });
    const none = button('Снять все', 'btn small', () => { for (const item of shown) picked.delete(item.path); render(); });
    return element('div', { className: 'ku-notechoose' }, [
      element('p', { className: 'muted ku-small', text: `${cards() ? 'Анкет' : things() ? 'Вещей' : 'Локаций'} в папке: ${list.length}. Новые уже отмечены; те, что есть в библиотеке, нет: отметьте, если нужна ещё одна копия (в другой папке библиотеки) — в той же папке имя повторить нельзя.` }),
      element('div', { className: 'ku-row' }, [search, all, none]), rows, element('div', { className: 'ku-row' }, [go]),
    ]);
  }

  /** The entries of a picked file of Kulisy with a tick for each: only the ticked ones come in. */
  function renderFileChooser() {
    const { data, list, picked } = s.file;
    const KIND_RU = { places: 'локация', items: 'вещь', characters: 'карточка' };
    const wanted = s.file.query.trim().toLocaleLowerCase('ru-RU');
    const shown = list.filter(item => !wanted || `${item.name} ${item.folder}`.toLocaleLowerCase('ru-RU').includes(wanted));
    const search = element('input', { type: 'search', value: s.file.query, placeholder: 'Найти в списке', 'aria-label': 'Поиск в файле', className: 'ku-search' });
    search.addEventListener('change', () => { s.file.query = search.value; render(); });
    const rows = element('div', { className: 'ku-import-list' }, shown.map(item => {
      const box = element('input', { type: 'checkbox', checked: picked.has(item.id) });
      box.addEventListener('change', () => { if (box.checked) picked.add(item.id); else picked.delete(item.id); render(); });
      return element('label', { className: 'roster-item' }, [box, element('span', {}, [element('strong', { text: item.name }), element('span', { className: 'muted ku-small', text: ` ${item.folder ? `${item.folder} · ` : ''}${KIND_RU[item.kind]}` })])]);
    }));
    const go = button(`Загрузить отмеченные (${picked.size})`, 'btn primary small', async () => {
      const text = JSON.stringify(selectFromExport(data, [...picked]));
      s.file = null;
      await attempt(() => invoke('onLibraryImportJson', { text, folderId: s.folderId }), result => `Добавлено: ${result?.added?.length ?? 0}`);
    });
    go.disabled = !picked.size;
    const all = button('Отметить все', 'btn small', () => { for (const item of shown) picked.add(item.id); render(); });
    const none = button('Снять все', 'btn small', () => { for (const item of shown) picked.delete(item.id); render(); });
    return element('div', { className: 'ku-notechoose' }, [element('p', { className: 'muted ku-small', text: `В файле: ${list.length}. Отмечено всё — снимите лишнее.` }), element('div', { className: 'ku-row' }, [search, all, none]), rows, element('div', { className: 'ku-row' }, [go])]);
  }

  function renderImport() {
    const box = element('div', { className: 'card ku-import' });
    const folderName = s.folderId ? folderPath(library(), s.folderId).at(-1)?.name : '';
    const where = text => element('p', { className: 'muted ku-small', text: s.folderId ? `Импорт в папку «${folderName}»${things() ? ' — как вещи' : ''}.` : text });
    const close = button('Закрыть', 'btn small', () => { s.importMode = ''; s.notes = null; s.file = null; render(); });
    if (s.importMode === 'markdown') {
      const into = cards() ? importWorld : '';
      const importFiles = files => attempt(async () => {
        const result = await invoke('onLibraryImportMarkdown', { files, folderId: s.folderId, kind, persona: personaMode });
        // loaded from the shelf of a world: the new cards belong to that world
        if (into && result?.added?.length) await invoke('onWorldCardMove', { cardIds: result.added, worldId: into });
        render();
        return result;
      }, result => `Добавлено: ${result?.added?.length ?? 0}, пропущено: ${result?.skipped?.length ?? 0}`);
      // Cards: the folder is read first, then the user ticks the anketas to load (new ones are ticked, the ones already here are not).
      const offer = files => {
        const list = invoke('onLibraryPreviewNotes', { files, persona: personaMode, kind });
        if (!list.length) { setStatus(personaMode ? 'В выбранной папке нет заметок персон: нужны .md с именем в первой строке, абзацем внешности и абзацем голоса.' : 'В выбранной папке нет анкет: нужны заметки .md с разделами «### …».', true); return; }
        s.notes = { files, list, picked: new Set(list.filter(item => !item.exists).map(item => item.path)), query: '' };
        render();
      };
      // Cards remember the folder (where the browser can), so a changed note is noticed later.
      const pick = cards() && canRememberFolder()
        ? button('Выбрать папку заметок', 'btn primary small', async () => {
          try {
            const handle = await pickFolder(slot());
            if (!handle) return;
            await rememberFolder(handle, slot());
            offer(await readNotes(handle));
          } catch (error) { setStatus(error?.message || 'Папка не прочитана', true); }
        })
        : filePicker('Выбрать папку заметок', { accept: '', directory: true, className: 'btn primary small', onFiles: async picked => offer(await notesFromPicked(picked)) });
      const chooser = s.notes ? renderNotesChooser(importFiles) : null;
      box.append(element('h3', { text: personaMode ? 'Из папки персон' : cards() ? 'Из папки анкет' : 'Из папки заметок' }), where('Папка библиотеки не открыта — будет папка с названием выбранной папки заметок.'),
        element('p', { className: 'muted ku-small', text: personaMode
          ? 'Каждая заметка .md из папки персон (Obsidian: Person) — одна карточка, подпапки — папки. Первая строка — имя («кличка» в ёлочках станет прозвищем), строки под ним — «Public Info», затем абзац внешности и абзац голоса. Загружается русский текст: переведите его кнопкой «Перевести русские» над списком.'
          : cards()
          ? 'Каждая заметка .md — одна карточка, подпапки — папки. Загружается русский текст: разделы — заголовки «### …» (Basic Info, Voice…; на карточке они называются по-русски); подсказки %% … %%, пустые вопросы и английская часть «# Translate» не попадут. Имена берутся из aliases, name_en и keys шапки. Перевод на английский делается потом, кнопкой на карточке. Папку Закулисье запомнят и подскажут, если заметка изменилась.'
          : things()
          ? 'Каждая заметка .md — одна вещь, подпапки — папки. В шапке можно указать aliases, «владелец» и «важность» (важная / ключевая).'
          : 'Каждая заметка .md — одна локация, подпапки — папки. В шапке можно указать aliases, traits и «находится в».' }),
        ...(chooser ? [chooser] : []),
        element('div', { className: 'ku-row' }, [pick, close]));
    } else {
      const pick = filePicker('Выбрать файл .json', { accept: 'application/json,.json', multiple: false, className: 'btn primary small', onFiles: async ([file]) => {
        if (file.size > 5_000_000) { setStatus('Файл больше 5 МБ.', true); return; }
        try {
          const data = JSON.parse(await file.text());
          const list = listExport(data);
          if (!list.length) { setStatus('В файле нет ни локаций, ни вещей, ни карточек.', true); return; }
          s.file = { data, list, picked: new Set(list.map(item => item.id)), query: '' };
          render();
        } catch (error) { setStatus(error instanceof SyntaxError ? 'Файл не читается как JSON' : (error?.message || 'Файл не прочитан'), true); }
      } });
      box.append(element('h3', { text: 'Из файла Закулисья' }), element('p', { className: 'muted ku-small', text: `${s.folderId ? `Папки файла лягут в «${folderName}».` : 'Папки файла лягут в корень библиотеки.'} Из файла берутся локации, вещи и карточки: выберите файл, потом отметьте, что загрузить.` }),
        ...(s.file ? [renderFileChooser()] : []), element('div', { className: 'ku-row' }, [pick, close]));
    }
    return box;
  }

  // ---- Ctrl+V of a picture while the library is open -----------------------------

  function onPaste(event) {
    try {
      if (!ctx.shadow?.host?.isConnected || !ctx.shadow.querySelector('.ku-lib') || !s.folderId) return;
      const target = event.composedPath?.()[0];
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName) && target.type !== 'file') return;
      const files = [...(event.clipboardData?.files ?? [])].filter(file => /^image\//.test(file.type));
      if (!files.length) return;
      event.preventDefault();
      // An open card takes the picture as its own; otherwise it is a new entry.
      if (s.openId) {
        const id = s.openId;
        attempt(async () => invoke('onLibrarySetImage', { kind, id, imageDataUrl: await fileToDataUrl(files[0]) }), 'Картинка сохранена');
      } else addPictures(files);
    } catch (error) {
      console.error('[Kulisy] Paste into the library failed.', error);
    }
  }
  document.addEventListener('paste', onPaste);
  // A reload or a closed tab with a card that has unsaved typing: the browser asks first.
  const unsavedCard = () => Object.values(shelves).some(shelf => shelf.openId && shelf.draft?.base !== undefined && JSON.stringify(shelf.draft.fields) !== shelf.draft.base);
  function onLeavePage(event) { if (unsavedCard()) { event.preventDefault(); event.returnValue = ''; } }
  window.addEventListener('beforeunload', onLeavePage);

  /**
   * A card that is not on yet finds its character by the exact name. When the chat has SEVERAL characters of that name, the toggle would not know
   * which one is meant, so they are listed here: «Это он» for each (or a new one). With one or none, nothing is asked: the toggle just works.
   */
  function attachChoice(entry) {
    const wanted = new Set([entry.name, ...(entry.aliases ?? [])].map(normalizeAlias));
    const found = (snapshot().characters ?? []).filter(item => characterId(item) !== snapshot().personaId
      && [characterName(item, ''), ...(item.aliases ?? [])].some(name => wanted.has(normalizeAlias(name))));
    if (found.length < 2) return element('span', { className: 'ku-hint' });
    const attach = (value, done) => attempt(() => act('onLibraryLink', { libraryIds: [entry.id], on: true, kind, pick: { [entry.id]: value } }, 'library-link'), done);
    return element('div', { className: 'ku-attach' }, [
      element('span', { className: 'ku-small', text: 'В чате несколько героев с таким именем. Кому эта карточка?' }),
      ...found.map(item => button(characterName(item, characterId(item)), 'btn small', () => attach(characterId(item), `Карточка подключена к «${characterName(item, '')}»`), 'Подключить карточку к этому герою')),
      button('Новый герой', 'btn small', () => attach('__new', 'Добавлен новый герой с этой карточкой'), 'Не к кому-то из них, а к новому герою'),
    ]);
  }

  /** What is open and could be lost from sight when the window is closed: for the pill that stands in for the folded window. */
  function libraryPending() {
    for (const [shelf, windowId] of [['characters', 'cards'], ['places', 'places'], ['items', 'wardrobe']]) {
      const shelfState = shelves[shelf];
      if (!shelfState.openId) continue;
      const entry = (shelf === 'characters' ? library().characters : shelf === 'items' ? library().items : library().locations)?.find(item => item.id === shelfState.openId);
      if (!entry) continue;
      const job = shelfState.translating?.id === entry.id ? shelfState.translating : shelfState.working?.id === entry.id ? shelfState.working : null;
      const running = Boolean(shelfState.gen?.running) || Boolean(job);
      // opened inside the encyclopedia: the folded window comes back as it was, the pill only tells of a model that is writing
      if (shelfState.inside && !running) continue;
      return { shelf, windowId: shelfState.inside ? 'encyclopedia' : windowId, name: shelfState.draft?.fields?.name || entry.name, running, progress: job ? job.text : running ? (shelfState.gen.progress || 'пишется…') : '' };
    }
    return null;
  }

  /**
   * «Роды» on a card: the clans of the encyclopedia the character is bound to («Правящий род — правитель», a cross unbinds), and a list to bind the
   * character to one more clan. It works at once (the encyclopedia keeps it, «Сохранить» of the card is not needed); the role and the branch are written on the card of the clan.
   */
  function clansRow(entry) {
    try {
      const api = ctx.options?.encyclopedia;
      if (!api) return null;
      if (api.status === 'idle') { Promise.resolve(api.load()).then(() => render()).catch(() => {}); return null; }
      if (api.status !== 'ready') return null;
      const data = liveData(api.data);
      const clans = data.entries.filter(item => MEMBER_TYPES.includes(item.type));
      const kindOf = item => ({ clan: 'Род', room: 'Помещение', companion: 'Компаньон' })[item.type] ?? 'Организация';
      const worldName = id => data.worlds.find(world => world.id === id)?.name ?? '';
      const mine = (data.members ?? []).filter(member => member.cardId === entry.id)
        .map(member => ({ clan: data.entries.find(item => item.id === member.clanId), member })).filter(item => item.clan);
      const joined = new Set(mine.map(item => item.clan.id));
      const free = clans.filter(clan => !joined.has(clan.id));
      const run = (edit, done) => { try { api.apply(edit); setStatus(done); render(); } catch (error) { setStatus(error?.message || String(error), true); } };
      // a room is told by the house it is in: «Пентхаус › Комната Майки»
      const placePath = clan => { const names = [clan.name]; for (let up = data.entries.find(item => item.id === clan.parentId), guard = 0; up && up.type === 'room' && guard < 5; up = data.entries.find(item => item.id === up.parentId), guard += 1) names.unshift(up.name); return names.join(' › '); };
      const suffix = clan => (data.worlds.length > 1 ? ` (${worldName(clan.worldId)})` : '');
      const pick = element('select', { 'aria-label': 'Привязать персонажа к роду', className: 'ku-cclan-pick', title: 'Род берётся из «Энциклопедии миров». Привязка сохраняется сразу; роль и ветвь пишутся на карточке рода.' }, [
        element('option', { value: '', text: free.length ? (free.some(item => item.type !== 'clan') ? '＋ Привязать к роду, организации, дому…' : '＋ Привязать к роду…') : clans.length ? 'Уже везде состоит' : 'Родов и организаций в энциклопедии пока нет' }),
        ...free.map(clan => element('option', { value: clan.id, text: `${clan.type === 'clan' ? '' : `${kindOf(clan)}: `}${placePath(clan)}${suffix(clan)}` })),
      ]);
      pick.disabled = !free.length;
      pick.addEventListener('change', () => { if (pick.value) run(current => addMember(current, pick.value, { cardId: entry.id }), 'Привязан: роль пишется на карточке рода или организации в «Энциклопедии миров»'); });
      const chips = mine.map(({ clan, member }) => element('span', { className: 'ku-cclan' }, [
        element('span', { text: `${kindOf(clan)}: ${clan.name}${member.role ? ` — ${member.role}` : ''}${member.branch ? ` (${member.branch})` : ''}` }),
        button('✕', 'btn small', () => run(current => removeMember(current, clan.id, { cardId: entry.id }), 'Привязка убрана'), 'Убрать отсюда: карточка остаётся'),
      ]));
      return element('div', { className: 'ku-cclans', role: 'group', 'aria-label': 'Роды этого персонажа' }, [pick, ...chips]);
    } catch { return null; }
  }

  /** «Раса»: one record of «Народы и расы» of the card's own world; a half-blood is a record of its own. */
  function raceField(entry, draft) {
    const api = ctx.options?.encyclopedia;
    if (!api || !entry.worldId) return null;
    if (api.status === 'idle') { Promise.resolve(api.load()).then(() => render()).catch(() => {}); return null; }
    if (api.status !== 'ready') return null;
    const races = liveData(api.data).entries.filter(item => item.worldId === entry.worldId && (item.type === 'race' || (item.type === 'folk' && item.id === draft.raceId))).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const pick = element('select', { 'aria-label': 'Раса', className: 'ku-cgender', title: 'Берётся из рас этого мира (народы здесь не предлагаются). Модель получает расу вместе с героем.' }, [
      element('option', { value: '', text: races.length ? 'Раса: не указана' : 'Раса: в мире их пока нет' }),
      ...races.map(item => element('option', { value: item.id, text: `${item.name}${item.type === 'folk' ? ' (народ)' : ''}`, selected: item.id === draft.raceId })),
    ]);
    // redrawn: «Написать разделы» takes the race chosen now, saved or not
    pick.addEventListener('change', () => { draft.raceId = pick.value; render(); });
    return pick;
  }

  /** Open a card of the library (from another page): it shows when the cards page is drawn. */
  const openLibraryCard = id => { shelves.characters.openId = id; shelves.characters.inside = false; shelves.characters.draft = null; shelves.characters.selSection = ''; };

  /**
   * The editor of one persona card, drawn inline for another window (the persona window): no overlay, no close, no folder
   * (the window has its own), a gear for the tavern's settings. A missing card gives a plain note.
   */
  function renderEmbeddedCard(cardId, options = {}) {
    // the card of a persona or of a character: each has its own shelf
    const persona = (library().characters ?? []).find(card => card.id === cardId)?.persona;
    useShelf(persona === false || (persona === undefined && (library().characters ?? []).some(card => card.id === cardId)) ? 'characters' : 'personas');
    const entry = entriesOf().find(card => card.id === cardId);
    if (!entry) return element('p', { className: 'muted ku-small', text: 'У этой персоны ещё нет карточки.' });
    s.openId = entry.id;
    s.inside = true;
    embed = { onGear: options.onGear, onCloset: options.onCloset, onOpen: options.onOpen };
    try { return renderCardEditor(entry); }
    finally { embed = null; }
  }

  /** The loading of questionnaires on a shelf of the encyclopedia: the notes, their check and their translation. */
  function renderPeopleTools(shelf, { worldId = '', folderId = '' } = {}) {
    useShelf(shelf);
    importWorld = worldId;
    s.folderId = folderId;
    s.importMode = 'markdown';
    return element('div', { className: 'ke-parch ke-notes' }, [
      notesBar(),
      ...(personaMode ? [element('div', { className: 'ku-row' }, [button('Из таверны', 'btn small', () => attempt(() => act('onPersonaTavernImport', {}, 'persona-tavern-import'), result => `Персон из таверны: добавлено ${result?.added ?? 0} (лежат в Архиве), уже были ${result?.skipped ?? 0}`), 'Сделать карточки из персон таверны, у которых карточки ещё нет')])] : []),
      renderImport(),
    ]);
  }

  /** The AU of a folder of characters, opened from the folders of a world. */
  function renderFolderAuPanel(folderId, onClose) {
    useShelf('characters');
    const folder = library().folders.find(item => item.id === folderId);
    if (!folder) return null;
    s.auOpen = folderId;
    const panel = renderFolderAu(folder);
    // «Закрыть» of the panel clears the mark: the shelf then forgets that it was open
    panel.addEventListener('click', () => { if (s.auOpen !== folderId) onClose?.(); });
    return panel;
  }

  /** The page «Библиотека персон»: the cards of personas, in the same library with the same folders. */
  function renderPersonas() {
    useShelf('personas');
    const view = element('div', { className: 'records-view' });
    view.append(
      element('p', { className: 'muted ku-small', text: 'Карточки персон: то, что в персоне заметно со стороны, имена со склонениями и записи о ней (кто что о ней знает, в каком АУ). Папки и окно карточки те же, что у героев. Включённая здесь карточка читается как персона этого чата; не включена ни одна, берётся та, что подходит по имени.' }),
      notesBar(),
      renderLibrary('personas'),
    );
    return view;
  }

  /** The window was closed: no card stays open the next time. A card with unsaved typing stays, so nothing is lost. */
  function resetLibrary() {
    for (const shelf of Object.values(shelves)) {
      const unsaved = shelf.draft && shelf.draft.base !== undefined && JSON.stringify(shelf.draft.fields) !== shelf.draft.base;
      if (unsaved) continue;
      Object.assign(shelf, { openId: '', folderId: '', query: '', selecting: false, picked: new Set(), creating: false, renaming: false, draft: null });
    }
  }

  return { resetLibrary, renderLibrary, renderCards, renderPersonas, renderEmbeddedCard, renderPeopleTools, renderFolderAuPanel, openLibraryCard, libraryPending, destroyLibrary: () => { document.removeEventListener('paste', onPaste); window.removeEventListener('beforeunload', onLeavePage); document.removeEventListener('click', onClickAway, true); } };
}

/** Styles of the library gallery (the card over the window reuses the wardrobe's). */
export const LIBRARY_STYLE = CARD_LINKS_STYLE + BOND_STYLE + LOOKS_STYLE + `
.ku-lib{display:flex;flex-direction:column;gap:12px;container-type:inline-size}
.ku-lib .ku-wsec{width:210px}
.ku-lsec .ku-folder{border:0;border-radius:8px;padding-top:0;padding-bottom:0;background:transparent;color:var(--k-muted)}
.ku-lsec .ku-folder:hover{color:var(--k-text);background:var(--k-inset)}
.ku-lsec .ku-folder.on{background:var(--k-accent-soft);color:var(--k-accent)}
.ku-fname{display:inline-flex;align-items:center;gap:7px;min-width:0}
.ku-fname span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-fname .ku-ico{flex:0 0 auto;width:15px;height:15px}
.ku-lnew{display:flex;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--k-line)}
.ku-lnew input{flex:1 1 auto;min-width:0}
.ku-lhead{gap:8px}
.ku-ltitle{margin:0;font-size:15px}
.ku-ltiles{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.ku-ltile{position:relative;border-radius:13px}
.ku-ltile .ku-place-open{padding:0;gap:0;align-items:stretch;position:relative}
.ku-ltile .ku-tilepic{position:absolute;top:6px;right:6px;z-index:2;opacity:0;transition:opacity .15s}
.ku-ltile .ku-tilepic .ku-ib{background:var(--k-panel);border:1px solid var(--k-line);color:var(--k-text);width:30px;height:30px}
.ku-ltile:hover .ku-tilepic,.ku-ltile:focus-within .ku-tilepic,.ku-ltile .ku-tilepic.empty{opacity:1}
.ku-ltile.over{outline:2px dashed var(--k-accent);outline-offset:-2px}
@media (hover:none){.ku-ltile .ku-tilepic{opacity:1}}
.ku-ltiles.places .ku-pic{aspect-ratio:4/3}
.ku-ltiles.items .ku-pic{aspect-ratio:1/1}
.ku-ltile .ku-nopic{color:var(--k-accent);background:var(--k-accent-soft)}
.ku-letter{font-size:22px;font-weight:800}
.ku-ltext{display:flex;flex-direction:column;gap:2px;padding:7px 10px 8px;min-width:0}
.ku-ltext strong{font-size:12.5px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-ltext .muted{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-ltext .ku-chip{align-self:flex-start;margin-top:2px}
.ku-ltile .ku-inline{padding:7px 10px}
.ku-ltiles .ku-drop{min-height:150px}
.ku-wview.places img{object-fit:cover}
.ku-import{display:flex;flex-direction:column;gap:8px}
.ku-import h3{margin:0}
.ku-ltiles.characters .ku-pic{aspect-ratio:3/4}
.ku-wview.characters img{object-fit:cover}
.ku-cline{margin:0}
.ku-ccard{flex-direction:column;width:min(1000px,100%);height:min(820px,100%)}
/* the editor inside another window: no overlay, fills the place it is given */
.ku-wlayer.ku-embedded{position:static;inset:auto;z-index:auto;display:block;padding:0;background:none;backdrop-filter:none;height:100%}
.ku-wlayer.ku-embedded .ku-ccard{width:100%;height:100%;max-height:none;border:0;border-radius:0;box-shadow:none;background:transparent}
/* the same editor in a narrow window: a tighter head, a slimmer list (the long hints are tooltips everywhere, see below) */
.ku-embedded .ku-ctop{gap:12px;padding:10px 14px;align-items:flex-start}
.ku-embedded .ku-cport-wrap,.ku-embedded .ku-cport{width:96px;height:120px}
.ku-embedded .ku-cfields input{min-height:38px}
.ku-embedded .ku-cstrip{padding:6px 14px;gap:6px 10px}
.ku-embedded .ku-cnavbox{flex:0 0 196px;padding:10px 8px}
.ku-embedded .ku-cnav{min-height:38px;padding:0 10px;font-size:13px}
.ku-embedded .ku-cpane{padding:16px 18px;gap:16px}
.ku-embedded .ku-cfoot{position:sticky;top:0;z-index:3;background:var(--k-panel);flex:0 0 auto;gap:10px;padding:8px 14px}
.ku-ctop{display:flex;gap:18px;align-items:flex-start;padding:20px 24px;border-bottom:1px solid var(--k-line)}
.ku-cport-box{flex:0 0 auto;display:block}
.ku-cport-wrap{position:relative;width:124px;height:156px;border-radius:14px;overflow:hidden}
.ku-cport{width:124px;height:156px;border-radius:14px;object-fit:cover;display:block;background:var(--k-inset)}
.ku-cport-pick{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:inherit;background:color-mix(in srgb,var(--k-bg) 62%,transparent);color:var(--k-text);cursor:pointer;opacity:0;transition:opacity .18s ease}
.ku-cport-pick .ku-ico{width:26px;height:26px}
.ku-cport-x{position:absolute;top:5px;right:5px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:color-mix(in srgb,var(--k-bg) 78%,transparent);color:var(--k-text);cursor:pointer;opacity:0;transition:opacity .18s ease}
.ku-cport-x .ku-ico{width:13px;height:13px}
.ku-cport-wrap:hover .ku-cport-pick,.ku-cport-wrap:focus-within .ku-cport-pick,.ku-cport-wrap:hover .ku-cport-x,.ku-cport-wrap:focus-within .ku-cport-x{opacity:1}
.ku-cport-x:hover{background:var(--k-warn)}
.ku-cnoport{display:grid;place-items:center;font-size:44px;font-weight:700;color:var(--k-accent)}
.ku-cclans{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:2px 0}
.ku-cclan{display:inline-flex;align-items:center;gap:6px;padding:2px 4px 2px 10px;border:1px solid var(--k-line);border-radius:999px;font-size:13px}
.ku-cclan .btn{min-height:24px;padding:0 8px}
.ku-cclan-pick{max-width:260px}
.ku-cbirthline{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;flex:1 1 380px;min-width:0}
.ku-cfields .ku-cbirthline .ku-cclan-pick{flex:1 1 120px;width:auto;min-width:120px;max-width:240px}
.ku-cfoot>.ku-cfoot-tool,.ku-cfoot>.ku-cfoot-del{width:44px;min-width:44px;height:44px;align-self:center}
.ku-hint a{color:var(--k-accent)}
.ku-ctop-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:8px}
.ku-cfields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) minmax(0,1.25fr);gap:10px 14px;align-items:start}
.ku-ccol{display:flex;flex-direction:column;gap:8px;min-width:0}
.ku-ctop-main{container-type:inline-size}
@container (max-width:700px){.ku-cfields{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (max-width:420px){.ku-cfields{grid-template-columns:minmax(0,1fr)}}
.ku-cfields .ku-cclan-pick{width:100%;max-width:100%}
.ku-cfields .ku-cclans{flex-direction:column;align-items:stretch;gap:6px;margin:0}
.ku-cfields .ku-cclan{box-sizing:border-box;justify-content:space-between;width:100%;min-height:38px;padding:4px 6px 4px 10px;border-radius:8px;background:var(--k-inset)}
.ku-cfields .ku-tags-label{display:none}
.ku-cfields .ku-tags input.ku-tags-new{box-sizing:border-box;width:100%;flex:1 0 100%;min-height:38px;padding:8px 10px;font-size:inherit;border-radius:8px}
.ku-clook{width:100%;margin-top:6px;white-space:normal;line-height:1.2}
.ku-cport-box{width:124px}
.ku-embedded .ku-cport-box{width:96px}
.ku-cnavtools{display:flex;gap:6px;padding:0 4px 8px}
.ku-cnavtool{-webkit-appearance:none;appearance:none;display:grid;place-items:center;width:38px;height:38px;padding:0;border:1px solid var(--k-line);border-radius:12px;background:var(--k-inset);box-shadow:none;color:var(--k-muted);cursor:pointer}
.ku-cnavtool .ku-ico{width:18px;height:18px}
.ku-cnavtool:hover,.ku-cnavtool.on{color:var(--k-text);border-color:var(--k-accent)}
.ku-cfields input,.ku-cfields select{width:100%;min-width:0;min-height:38px}
.ku-cfields input[type=checkbox]{width:auto;min-height:0}
.ku-cfield{min-width:0;display:flex;flex-direction:column;gap:4px}
.ku-cpane .ku-cbasic{display:flex;flex-direction:column;align-items:stretch;gap:12px;flex:0 0 auto;max-width:400px}
.ku-cbirthrow{display:flex;gap:14px;align-items:flex-start}
.ku-cbirthrow>.ku-cfield{flex:1 1 0;min-width:0}
.ku-cbirthrow>.ku-cfield:last-child{flex:0 0 auto}
.ku-cpane .ku-cbirthrow .ku-cbodyrow input{flex:0 0 76px;width:76px}
.ku-cfield-note{font-size:11.5px;line-height:1.35}
.ku-cbodyrow{display:flex;gap:6px;align-items:center}
.ku-cbodyrow input{flex:1 1 0;min-width:0;margin:0}
.ku-cbirth{display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex:0 0 auto}
.ku-cnarr{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px}
.ku-cnarr-chip{display:inline-flex;align-items:center;gap:4px}
.ku-cnarr select{flex:0 0 auto;width:auto;max-width:220px;min-height:32px}
.ku-cfields .ku-cbirth select{flex:1 1 70px;min-width:0;width:auto}
.ku-cfields .ku-cfolder{text-overflow:ellipsis}
.ku-cname{font-size:18px;font-weight:700}
.ku-ctop-tools{display:flex;gap:6px;align-items:center}
.ku-ctop-tools .ku-gear{width:38px;height:38px;min-height:38px;border:1px solid var(--k-line);border-radius:12px;background:var(--k-inset);color:var(--k-muted)}
.ku-ctop-tools .ku-gear:hover{color:var(--k-text);border-color:var(--k-accent-line);background:var(--k-inset)}
.ku-cbodybox{flex:1 1 auto;min-height:0;display:flex}
.ku-cnavbox{flex:0 0 260px;box-sizing:border-box;padding:16px 14px;border-right:1px solid var(--k-line);display:flex;flex-direction:column;gap:4px;overflow:auto}
.ku-cnavhead{padding:0 8px 8px}
.ku-cnavbox>*{flex-shrink:0}
.ku-cnavsep{height:1px;margin:12px 4px 8px;background:var(--k-line)}
.ku-cnavgroup{display:flex;align-items:center;gap:8px;padding:0 4px 4px 8px}
.ku-cnavgroup-title{font-size:12.5px;font-weight:600;color:var(--k-text);overflow-wrap:anywhere}
.ku-cnav-add{width:28px;height:28px;border:1px solid var(--k-line);border-radius:50%}
.ku-cnav-add:hover{color:var(--k-text);border-color:var(--k-accent-line)}
.ku-crec{height:auto;min-height:40px;align-items:flex-start;padding:8px 12px;line-height:1.3}
.ku-crec .ku-crec-title{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;word-break:break-word}
.ku-crec .ku-crec-title.empty{color:var(--k-muted);font-style:italic}
.ku-crec.off,.ku-cnav.off{opacity:.55}
.ku-cnavrow{display:flex;align-items:center;gap:8px}
.ku-cnavrow>.ku-cnav{flex:1 1 auto;width:auto;min-width:0}
.ku-cnavrow>.ku-switch.ku-switch{flex:0 0 auto;display:grid;place-items:center;width:24px;height:24px;border-radius:8px;background:transparent;border:0;box-shadow:none}
.ku-cnavrow>.ku-switch.ku-switch::before{content:none}
.ku-cnavrow>.ku-switch.ku-switch::after{content:"✕";position:static;width:auto;height:auto;border-radius:0;background:none;opacity:1;color:var(--k-muted);font-size:16px;line-height:1;font-weight:700}
.ku-cnavrow>.ku-switch.ku-switch:checked{background:transparent}
.ku-cnavrow>.ku-switch.ku-switch:checked::after{content:"✓";left:auto;background:none;color:var(--k-accent)}
.ku-chead{display:flex;gap:10px;align-items:flex-start;justify-content:flex-end;flex-wrap:wrap}
.ku-gfold{flex:1 1 260px;min-width:0}
.ku-gfold>summary{cursor:pointer;font-size:13.5px;font-weight:600;padding:7px 0}
.ku-gfold[open]>summary{margin-bottom:8px}
.ku-copts.ku-cwhen{flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px}
.ku-cwhen>.ku-clabel{flex:1 0 100%}
.ku-cwhen>.ku-copt{align-items:center;padding:8px 12px}
.ku-cwhen>.ku-copt input[type=radio]{margin:0}
.ku-cwhen>select{flex:1 1 200px;width:auto}
.ku-cwhen>select[hidden]{display:none}
.ku-cclanbox{max-width:560px;flex:0 0 auto}
.ku-cclanbox .ku-cclans{display:flex;flex-direction:column;align-items:stretch;gap:6px;margin:0}
.ku-cclanbox .ku-cclan{display:flex;align-items:center;gap:8px;box-sizing:border-box;width:100%;min-height:40px;margin:0;padding:4px 6px 4px 12px;border:1px solid var(--k-line);border-radius:10px;background:var(--k-inset);font-size:13.5px}
.ku-cclanbox .ku-cclan>span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.ku-cclanbox .ku-cclan>button.btn{flex:0 0 auto;display:grid;place-items:center;width:28px;min-width:0;height:28px;min-height:0;margin:0;padding:0;border:0;border-radius:8px;background:transparent;box-shadow:none;color:var(--k-muted)}
.ku-cclanbox .ku-cclan>button.btn:hover{color:var(--k-text);background:var(--k-accent-soft)}
.ku-cclanbox .ku-cclan-pick{order:1;box-sizing:border-box;width:100%;max-width:100%;min-height:40px;margin:0;border-radius:10px}
.ku-cnavrow .ku-cnav-title{white-space:normal;line-height:1.25}
.ku-gerror{color:var(--k-danger,var(--k-text));font-size:13px}
.ku-crecwrap{position:relative;flex:0 0 auto}
.ku-crecwrap .ku-crec{padding-right:34px}
.ku-crec-x{position:absolute;top:6px;right:6px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:transparent;color:var(--k-muted);cursor:pointer;opacity:0;transition:opacity .15s ease,color .15s ease,background-color .15s ease}
.ku-crec-x .ku-ico{width:12px;height:12px}
.ku-crecwrap:hover .ku-crec-x,.ku-crec-x:focus-visible{opacity:1}
.ku-crec-x:hover{color:var(--k-warn);background:var(--k-inset)}
.ku-crec .ku-ico{flex:0 0 auto;width:14px;height:14px;margin-top:2px;color:var(--k-muted)}
.ku-cnav{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:var(--k-text);font-size:13.5px;text-align:left;cursor:pointer}
.ku-cnav:hover{background:var(--k-inset)}
.ku-cnav.on{background:var(--k-accent-soft);color:var(--k-accent);font-weight:600;box-shadow:inset 3px 0 0 var(--k-accent)}
.ku-keys{width:100%;box-sizing:border-box;resize:vertical;min-height:48px;font-family:inherit;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}
.ku-wsel{flex:1 1 200px;min-width:0}
.ku-wsel select{width:100%}
.ku-closet-row{display:flex;align-items:center;gap:10px;padding:6px 8px;border:1px solid var(--k-line);border-radius:8px;margin-bottom:6px}
.ku-closet-row.on{border-color:var(--k-accent)}
.ku-genbadge{display:flex;align-items:center;gap:8px;align-self:flex-start;max-width:100%;padding:5px 12px;border:1px solid var(--k-accent);border-radius:999px;background:var(--k-accent-soft);color:var(--k-accent);font-size:12px;font-weight:600}
.ku-genbadge span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ku-genspin{flex:0 0 12px;width:12px;height:12px;border:2px solid var(--k-accent);border-right-color:transparent;border-radius:50%;animation:rs-spin 0.9s linear infinite}
.ku-closet-name{flex:1 1 auto;min-width:0}
.ku-closet-own{position:absolute;top:6px;left:6px;padding:1px 7px;border-radius:20px;background:var(--k-accent);color:var(--k-bg);font-size:10.5px}
.ku-closet-tile{position:relative}
.ku-closet-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px;margin-top:8px}
.ku-closet-sticky{position:sticky;top:-22px;z-index:3;padding:8px 0 10px;display:flex;flex-direction:column;gap:6px;background-color:var(--k-bg);background-image:linear-gradient(var(--k-bg),var(--k-bg)),linear-gradient(var(--k-bg),var(--k-bg)),linear-gradient(var(--k-bg),var(--k-bg))}
.ku-closet-filters{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ku-closet-filters .ku-search{flex:1 1 170px;min-width:130px;width:auto}
.ku-closet-filters select{flex:0 1 auto;width:auto;max-width:180px;min-width:0}
.ku-cpane,.ku-cnavbox,.ku-closet-grid{overscroll-behavior:contain}
.ku-wlayer{overscroll-behavior:contain;backdrop-filter:blur(5px)}
.ku-closet-tile{display:flex;flex-direction:column;gap:4px;padding:4px;border:2px solid transparent;border-radius:10px;background:var(--k-inset);color:var(--k-text);cursor:pointer;text-align:center;font:inherit}
.ku-closet-tile.on{border-color:var(--k-accent)}
.ku-closet-tile img,.ku-closet-noimg{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;display:flex;align-items:center;justify-content:center;background:var(--k-track)}
.ku-closet-cap{font-size:12.5px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ku-pickbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;margin:6px 0;border:1px solid var(--k-accent);border-radius:10px;background:var(--k-inset)}
.ku-pickbox{margin:0 8px 0 0;flex:0 0 auto;pointer-events:none}
.ku-place-card.picked{outline:2px solid var(--k-accent)}
.ku-cstrip{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:8px 14px;border-bottom:1px solid var(--k-line);background:var(--k-inset)}
.ku-cstrip.stale{background:color-mix(in srgb,var(--k-accent) 16%,transparent)}
.ku-cstrip-note{flex:1 1 220px;min-width:0}
.ku-stale{background:color-mix(in srgb,var(--k-accent) 28%,transparent);color:var(--k-text)}
.ku-notesbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;margin:6px 0;border:1px solid var(--k-line);border-radius:10px}
.ku-notesbar.stale{border-color:var(--k-accent)}
.ku-cnav-title{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-cdot{flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:var(--k-accent)}
.ku-cdot.empty{background:transparent;border:2px solid var(--k-muted);box-sizing:border-box;padding:0;min-width:0;border-radius:50%} /* the studio's global .empty (padding 28px) used to blow this dot up to a big circle */
.ku-cnavbox .ku-push{flex:1 1 auto;min-height:10px}
.ku-cnavbox .btn{margin-top:6px;min-height:40px}
.ku-cpane{flex:1 1 auto;min-width:0;box-sizing:border-box;padding:22px 28px;display:flex;flex-direction:column;gap:22px;overflow:auto}
.ku-ctitlerow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.ku-closet-row input[type=checkbox],.ku-copt input[type=checkbox],.ku-fact-text input[type=checkbox],.ku-wlayer input[type=checkbox]:not(.ku-switch):not(.set-switch):not(.ku-pickbox),.ku-lib input[type=checkbox]:not(.ku-switch):not(.set-switch):not(.ku-pickbox){width:18px;height:18px;min-height:0;padding:0;margin:0;flex:0 0 auto;accent-color:var(--k-accent)}
.ku-cfolder{max-width:100%}
.ku-aunotice{display:grid;gap:6px;margin-top:8px;padding:8px 10px;border:1px solid var(--k-warn);border-radius:10px;background:var(--k-warn-soft)}
.ku-aunotice p{margin:0;font-size:12.5px}
.ku-pill{position:fixed;left:14px;bottom:14px;z-index:2147483003;display:flex;align-items:center;gap:8px;max-width:min(420px,calc(100vw - 28px));padding:9px 14px;border:1px solid var(--k-line);border-radius:999px;background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;cursor:pointer;box-shadow:0 4px 18px var(--k-shadow)}
.ku-pill[hidden]{display:none}
.ku-pill span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ku-pill.busy{border-color:var(--k-ok)}
.ku-refbox{display:flex;flex-direction:column;gap:4px;min-width:0}
.ku-refhead,.ku-clabelrow{display:flex;align-items:center;gap:6px}
.ku-refcopy{width:26px;height:26px;min-height:26px;padding:0}
.ku-refcopy .ku-ico{width:15px;height:15px}
.ku-refframe{height:150px;display:grid;place-items:center;overflow:hidden;border:1px solid var(--k-line);border-radius:10px;background:var(--k-inset)}
.ku-refempty{-webkit-appearance:none;appearance:none;border-style:dashed;box-shadow:none;color:var(--k-muted);cursor:pointer;font:inherit}
.ku-refthumb{width:100%;height:150px;object-fit:contain;cursor:zoom-in}
.ku-refzoom{position:fixed;inset:0;z-index:2147483004;display:grid;place-items:center;padding:16px;background:var(--k-backdrop);cursor:zoom-out}
.ku-refzoom img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px}
.ku-savenote{align-self:center;font-size:12px;color:var(--k-ok);white-space:nowrap}
.ku-savenote[data-state="saving"]{color:var(--k-muted)}
.ku-savenote[data-state="failed"]{color:var(--k-danger)}
.ku-textwrap{position:relative}
.ku-splitplaque{position:absolute;z-index:3;display:flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;border:1px solid var(--k-line);border-radius:10px;background:var(--k-panel);box-shadow:0 4px 14px var(--k-shadow);white-space:nowrap}
.ku-splitplaque[hidden]{display:none}
.ku-clearpanel{margin:0 12px 6px}
.ku-clearlist{display:grid;gap:2px;max-height:150px;overflow:auto}
.ku-clearrow{display:flex;align-items:center;gap:4px}
.ku-aupanel{display:grid;gap:10px;margin:8px 0 14px;padding:12px 14px;border:1px solid var(--k-line);border-radius:12px}
.ku-aupanel textarea{min-height:60px}
.ku-gbar{display:grid;gap:4px;margin:6px 0 10px;padding:8px 10px;border:1px solid var(--k-line);border-radius:10px}
.ku-gbar .ku-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ku-gbar .ku-row input[type=text]{flex:1 1 220px;min-width:0}
.ku-gbar p{margin:0}
.ku-plook{flex-direction:column;align-items:stretch;justify-content:flex-start;width:min(680px,100%);gap:12px;padding:18px 20px;overflow:auto;text-align:left;background:var(--k-bg)}
.ku-plook>*{flex:0 0 auto;min-width:0}
.ku-plook .ku-row{align-items:center;flex-wrap:wrap;gap:8px}
.ku-plook p{margin:0}
.ku-plook-opt{display:flex;align-items:center;gap:10px}
.ku-plook-opt>span{display:flex;flex-direction:column;gap:2px}
.ku-plook textarea{width:100%}
.ku-plook-pic{display:flex;gap:14px;align-items:center;text-align:left}
.ku-plook-pic img,.ku-plook-pic .ku-cport{width:84px;height:84px;border-radius:12px;object-fit:cover;flex:0 0 auto}
.ku-plook-picinfo{display:flex;flex-direction:column;gap:6px}
.ku-plook-opt{padding:10px 12px;border:1px solid var(--k-line);border-radius:10px;background:var(--k-inset)}
.ku-plook-layer{z-index:2147483004;grid-template-rows:minmax(0,100%)}
.ku-ctitle{margin:0;font-size:22px}
.ku-fld{display:flex;flex-direction:column;gap:6px}
.ku-clabel{font-size:13px;font-weight:700}
.ku-hint{margin:0;font-size:12.5px;line-height:1.5;color:var(--k-muted)}
.ku-cpane textarea{min-height:170px;line-height:1.6;resize:vertical;padding:12px 14px}
.ku-cpane input[type=text],.ku-cpane select{min-height:42px}
.ku-copts{display:flex;flex-direction:column;gap:10px}
.ku-copt{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border:1px solid var(--k-line);border-radius:12px;cursor:pointer}
.ku-copt.on{border-color:var(--k-accent);background:var(--k-accent-soft)}
.ku-copt input[type=radio]{margin-top:3px;flex:0 0 auto;width:18px;height:18px;accent-color:var(--k-accent)}
.ku-copt>span{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1 1 auto}
.ku-cmore summary{cursor:pointer;font-size:13.5px;font-weight:600;padding:6px 0}
.ku-cmore .ku-fld{margin-top:12px}
.ku-ctools{display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:14px;border-top:1px solid var(--k-line)}
.ku-cfoot{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;padding:12px 24px;border-bottom:1px solid var(--k-line)}
.ku-cfoot{position:relative}
.ku-cfoot>.btn{align-self:center}
.ku-cfoot>.ku-chip{align-self:center}
.ku-pstate{white-space:nowrap}
.ku-cfoot-tools{display:flex;flex:0 0 auto;gap:8px;align-items:center}
.ku-cfoot-tool,.ku-cfoot-del{flex:0 0 44px;width:44px;min-width:44px;height:44px;align-self:center;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--k-line);border-radius:12px;background:var(--k-inset);color:var(--k-muted);cursor:pointer;transition:color .15s ease,border-color .15s ease,background-color .15s ease}
.ku-cfoot-tool .ku-ico,.ku-cfoot-del .ku-ico{width:21px;height:21px}
.ku-cfoot-tool:hover{color:var(--k-text);border-color:var(--k-accent-line)}
.ku-cfoot-tool.on{color:var(--k-accent);border-color:var(--k-accent);background:var(--k-accent-soft)}
.ku-cfoot-del:hover{color:var(--k-warn);border-color:var(--k-warn)}
.ku-cstrip-note{display:none}
.ku-cfoot .ku-wear .muted{display:none}
.ku-attach{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
@media (max-width:760px){.ku-ctop{flex-wrap:wrap}.ku-cbodybox{flex-direction:column;overflow:auto}.ku-cnavbox{flex-basis:auto;border-right:0;border-bottom:1px solid var(--k-line)}}
@container (max-width:700px){.ku-lib .ku-wsec{width:100%}.ku-lnew{flex:1 1 100%}}
`;
