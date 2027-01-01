import { tagFilter as tagBar, tagRow } from '../tag-ui.js';
import { collectTags, hasTags, tagKey } from '../../core/tags.js';
import { createTags, listOf, removeTagFrom, setTags } from '../../shared/tag-hub.js';
import { lacksTags, tagGroupsFor } from '../../core/wardrobe-tags.js';
import { personaGone } from '../../core/world-cards.js';
import { button, characterId, characterName, element } from '../helpers.js';
import { icon } from '../icons.js';
import { PLACED_CATEGORIES, WARDROBE_CATEGORIES, hasTag, wardrobeTags, WARDROBE_GENDERS, cardLabel, cardsOf, composeOutfit, personalPieces, searchCards } from '../../core/index.js';
import { wardrobeFocus } from '../wardrobe-focus.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';
import { LOOKS_RANGE, normalizeLooksLimits } from '../../integration/world-prompt.js';

/**
 * «Гардероб»: a gallery of pictures (descriptions open on click, in a card over the
 * window), a ready outfit as one card, and the look composer. One wardrobe for all:
 * female / unisex / male, then sections (no split into persona and characters).
 * Everything goes through act().
 */
export function createWardrobePages(ctx) {
  const act = (...args) => ctx.act(...args);
  const render = (...args) => ctx.render(...args);
  const setStatus = (...args) => ctx.setStatus(...args);

  const snapshot = () => ctx.snapshot;
  const wardrobe = () => snapshot().wardrobe ?? { cards: [], looks: [] };
  const characters = () => snapshot().characters || [];
  const personaId = () => snapshot().personaId || '';
  const worn = () => snapshot().world?.wardrobe ?? {};
  const world = () => snapshot().world ?? { items: [] };
  const nameOf = id => characterName(characters().find(character => characterId(character) === id), id);
  const SECTION = Object.fromEntries(WARDROBE_CATEGORIES);

  let gender = 'female';
  const THINGS = '__things'; // the section «Вещи»: things of every kind (not clothes): the library and what is in the chat only
  let chatThingsOpen = false; // the fold «Вещи в этом чате» on the section «Вещи»
  let section = ''; // '' = everything
  let query = '';
  // How the cards are ordered: by section (as always), what is worn first, by character (whose it is), newest first.
  let sortMode = 'section';
  let closetSort = 'order'; // the things of a closet: as they are listed or the newest first
  let looksSort = 'order'; // the looks: as they are listed or the newest first
  let sortPerson = ''; // in the «by character» order: one person's things only ('' = everyone, grouped)
  const CLOSETS = '__closets'; // the section «Шкафы»: whose pieces and outfits are in each character's closet, put together here
  let closetFor = ''; // the card whose closet is open
  let closetQuery = '';
  let closetCat = '';
  let closetLimit = 240;
  let closetGenderPick = '';
  let closetWho = ''; // search by name in the list of whose closet
  let closetWorld = ''; // first the world, then the hero: '' = every world, '__archive' = cards of no world, else a world id
  let closetOnly = false; // show only what is already in the closet
  let closetTag = '';
  let tagging = null; // the run of «Подобрать теги»
  let bulkTag = ''; // the tag picked for the ticked pieces
  let goneOpen = false;
  let closetTab = ''; // 'chat' | 'characters' | 'personas'; '' = the tab of the open closet
  let facesScroll = 0; // the list of faces keeps its place through a redraw
  const closetDrafts = new Map(); // card id → the closet as changed on this page and not saved yet
  let tagFilter = ''; // the wardrobe shows the pieces of one tag ('' = all)
  const LOOKS = '__looks'; // the section «Образы»: outfits as collages of their pieces, and the board to put one together
  let editing = false; // the board of an outfit is open (a new one, or the one of `lookId`)
  let pickCat = ''; // the section of the picker on the board ('' = all)
  let pickQuery = '';
  const picked = new Set();
  /** Who translates now, for the hints of the buttons. */
  let whoCache = { at: 0, text: '' };
  const modelOfTranslation = () => {
    // asked once in a while, not on every redraw
    if (!whoCache.text || Date.now() - whoCache.at > 15000) {
      try { whoCache = { at: Date.now(), text: String(ctx.facade.invoke('onWhoDoes', { purpose: 'translation' }) ?? 'основная модель чата') }; } catch { whoCache = { at: Date.now(), text: 'основная модель чата' }; }
    }
    return whoCache.text;
  };
  // «Выбрать»: tick several cards to describe or translate only them (not the same as `picked`, which builds an outfit)
  let selecting = false;
  const chosen = new Set();
  const preparedFolders = new Set();
  let lookId = '';
  let lookName = '';
  let target = '';
  let wearMode = 'replace';
  let openId = '';
  let askReplace = false;
  const DESCRIBE_KEY = 'kulisy.describeOnUpload';
  // «Описывать сразу» is remembered across reloads (browser storage; when it is blocked the switch just starts off).
  let describeOnUpload = (() => { try { return globalThis.localStorage?.getItem(DESCRIBE_KEY) === '1'; } catch { return false; } })();
  const rememberDescribe = value => { describeOnUpload = value; try { globalThis.localStorage?.setItem(DESCRIBE_KEY, value ? '1' : '0'); } catch { /* storage blocked: the choice lives until reload */ } };
  let redescribing = false;
  let translating = null; // { text } while the model translates the shown cards
  let importing = false;
  // What was typed into the open card: kept through any redraw until saved or closed.
  let draft = null; // { cardId, fields }
  let focusedId = ''; // the card whose name got the focus when it opened (only then, not on every redraw)

  /** Run an action; a synchronous error lands in the status line too. */
  let clearing = false;
  /** «Очистить всё»: the whole wardrobe at once, by one click. */
  function clearButton() {
    const node = button(clearing ? 'Очищаю…' : 'Очистить всё', 'btn small danger', () => {
      if (clearing) return;
      clearing = true;
      openId = ''; chosen.clear(); closetDrafts.clear();
      attempt(async () => {
        try { return await act('onWardrobeClear', {}, 'wardrobe-remove'); }
        finally { clearing = false; }
      }, result => result && `Гардероб очищен: карточек ${result.cards}${result.failed ? `, не удалилось файлов или папок: ${result.failed} — нажмите ещё раз` : ''}`);
      render();
    }, 'Сразу, без вопросов: стереть все карточки, образы, шкафы персонажей и все картинки в папках гардероба. Вернуть нельзя');
    node.disabled = clearing;
    return node;
  }

  /** What the model is busy with, and how its last answer went, per card: the status line is behind the open card. */
  const thinking = new Map();
  const answered = new Map();
  async function ofModel(cardId, text, work, done) {
    if (thinking.has(cardId)) return;
    thinking.set(cardId, text);
    answered.delete(cardId);
    render();
    await attempt(async () => {
      try {
        const result = await work();
        const said = typeof done === 'function' ? done(result) : done;
        if (said) answered.set(cardId, { text: said });
        return result;
      } catch (error) {
        answered.set(cardId, { text: error?.message || String(error), bad: true });
        throw error;
      } finally {
        thinking.delete(cardId);
      }
    }, done);
  }
  function modelBadge(cardId) {
    const busy = thinking.get(cardId);
    if (busy) return element('div', { className: 'ku-genbadge', role: 'status' }, [element('span', { className: 'ku-genspin', 'aria-hidden': 'true' }), element('span', { text: busy })]);
    const said = answered.get(cardId);
    return said ? element('p', { className: said.bad ? 'ku-gerror' : 'ku-small muted', role: 'status', text: said.text }) : null;
  }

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

  /** Who may wear a thing: everybody of the chat, the persona last (the wardrobe is one for all). */
  function wearers() {
    const persona = personaId();
    return characters().map(characterId).sort((left, right) => Number(left === persona) - Number(right === persona));
  }

  /** The most a description can take: only the common volume cuts below this. */
  const limits = () => normalizeLooksLimits({ card: LOOKS_RANGE.card[1], character: LOOKS_RANGE.character[1] });

  /** What to do when the clothes did not fit. */
  function needText() {
    return 'Не хватило общего объёма: подними его в «Настройки → Что получает модель».';
  }

  /** Does the narrator get the descriptions of what `id` wears? A line, with «Увеличить объём» when they did not fit. */
  function looksNote(id, { withName = false } = {}) {
    const fit = snapshot().looksFit ?? {};
    const who = withName ? `${nameOf(id)}: ` : '';
    const raise = () => button('Увеличить объём', 'btn small', () => { openId = ''; draft = null; ctx.openSettingsSection?.('prompt', { focus: 'Общий объём' }); },
      'Открыть «Настройки → Что получает модель»');
    if (fit.off) return element('p', { className: 'ku-fit muted ku-small', text: `${who}сцена не отправляется модели (выключено в «Настройках»).` });
    const status = fit[id];
    if (!status) return null;
    const text = {
      full: 'описания надетого уходят модели целиком.',
      cut: `модель получает начало описаний: до ${limits().card} символов на вещь и ${limits().character} на всё надетое. Главное пишите в начале.`,
      dropped: 'описания не влезли в сцену: модель знает только, во что одет(а), без подробностей.',
      offstage: 'не на сцене — сейчас модель описаний не получает.',
    }[status];
    if (!text) return null;
    const line = element('div', { className: `ku-fit ku-row ${status}` }, [element('span', { className: 'ku-small', text: `${who}${withName ? text : text[0].toLocaleUpperCase('ru-RU') + text.slice(1)}` })]);
    if (status === 'dropped') {
      line.append(element('span', { className: 'ku-small', text: needText(fit) }), raise());
    }
    return line;
  }

  const wearersOf = cardId => Object.entries(worn()).filter(([, entry]) => entry.cardIds?.includes(cardId)).map(([id]) => id);

  function seg(options, value, label, onPick) {
    const box = element('div', { className: 'ku-seg', role: 'tablist', 'aria-label': label });
    for (const [key, text] of options) {
      const node = button(text, key === value ? 'on' : '', () => onPick(key));
      node.setAttribute('role', 'tab');
      node.setAttribute('aria-selected', String(key === value));
      box.append(node);
    }
    return box;
  }

  function filePicker(label, { multiple = true, className = 'btn small', onFiles }) {
    const input = element('input', { type: 'file', accept: 'image/*', multiple, hidden: true, 'aria-label': label });
    input.addEventListener('change', () => { const files = [...(input.files ?? [])]; input.value = ''; if (files.length) onFiles(files); });
    const trigger = button(label, className, () => input.click());
    return element('span', { className: 'ku-filepick' }, [trigger, input]);
  }

  /** New cards from pictures, in the open section ('sets' for a ready outfit). */
  async function addPictures(files, { asOutfit = false } = {}) {
    const images = files.filter(file => /^image\//.test(file.type)).slice(0, 30);
    if (!images.length) { setStatus('Это не картинки.', true); return; }
    const category = asOutfit ? 'sets' : section;
    let added = 0;
    for (const file of images) {
      try {
        const imageDataUrl = await fileToDataUrl(file);
        setStatus(`Сохраняю картинку ${added + 1} из ${images.length}…`);
        await act('onWardrobeAddCard', {
          gender, category: category || 'top', imageDataUrl,
          describe: describeOnUpload, adoptSection: !category,
        }, 'wardrobe-add');
        added += 1;
      } catch (error) {
        setStatus(error?.message || 'Картинка не добавилась', true);
      }
    }
    if (added) setStatus(`Добавлено карточек: ${added}${describeOnUpload ? '' : '. Описание — в карточке, кнопкой «Описать по картинке»'}`);
    render();
  }

  /** Pictures dropped into the folder «Гардероб» become cards (onWardrobeImportInbox). */
  function importInbox() {
    if (importing) return;
    importing = true;
    render();
    attempt(async () => {
      await ctx.facade.invoke('onWardrobeInboxRefresh', {});
      return act('onWardrobeImportInbox', {
        describe: describeOnUpload,
        onProgress: (done, total, stage) => setStatus(stage === 'describe' ? `Описываю картинки из папки: ${done} из ${total}…` : `Делаю карточки из папки: ${done} из ${total}…`),
      }, 'wardrobe-import-inbox');
    }, result => {
      if (!result) return '';
      const notes = [`новых карточек: ${result.added}`];
      if (result.things) notes.push(`новых вещей: ${result.things}`);
      if (result.described) notes.push(`описано: ${result.described}`);
      if (result.failed) notes.push(`не вышло: ${result.failed}`);
      if (result.undescribed) notes.push(`не описалось: ${result.undescribed} (опишите в карточке или «Переписать описания»)`);
      if (result.skipped.length) notes.push(`пропущено (непонятная папка): ${result.skipped.length} — ${result.skipped[0].problem}`);
      return `Из папки: ${notes.join(', ')}`;
    }).finally(() => { importing = false; render(); });
  }

  /** Where the new pictures of the folder lie: «Персона · Женское · Верх — 2», «Вещи — 3»; the same picture list feeds the badges of the sections. */
  function inboxWhere(inbox) {
    const counts = new Map();
    for (const place of inbox.places ?? []) {
      const label = [WARDROBE_GENDERS[place.gender], SECTION[place.category]].filter(Boolean).join(' · ') || 'без раздела';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const parts = [...counts].map(([label, count]) => `${label} — ${count}`);
    return parts.length > 8 ? `${parts.slice(0, 8).join('; ')}; и ещё в ${parts.length - 8} разд.` : parts.join('; ');
  }

  function renderInboxBanner() {
    const inbox = snapshot().inbox;
    if (!inbox?.available || !inbox.count) return null;
    const take = button(importing ? 'Забираю…' : 'Забрать', 'btn primary small', importInbox, 'Сделать карточки и вещи из картинок папки «Гардероб»');
    take.disabled = importing;
    return element('div', { className: 'ku-row ku-inbox' }, [
      icon('download'),
      element('span', { text: `В папке «Гардероб» новых картинок: ${inbox.count}. Где: ${inboxWhere(inbox)}. Раздел, пол и полку карточки получат по папке, в которой лежит картинка (из папки «Вещи» получаются вещи библиотеки); сами картинки останутся на месте.${describeOnUpload ? ' Модель сразу их опишет.' : ''}` }),
      element('span', { className: 'ku-push' }),
      take,
    ]);
  }

  /**
   * Whose a card is: cardId → [{ key, name }] — the characters whose closet it is in (the library card's «Шкаф», the pieces of its sets)
   * and those who have it on in this chat. A person is 'e:<chat character>' when the library card is switched on in this chat, else 'c:<card>'.
   */
  function ownersOf() {
    const map = new Map();
    const add = (cardId, key, name) => {
      const list = map.get(cardId) ?? [];
      if (!list.some(person => person.key === key)) list.push({ key, name });
      map.set(cardId, list);
    };
    const entityOfCard = new Map(Object.entries(snapshot().cardByEntity ?? {}).map(([entityId, linked]) => [linked.id, entityId]));
    for (const card of snapshot().locationLibrary?.characters ?? []) {
      if (!card.closet) continue;
      const entityId = entityOfCard.get(card.id);
      const key = entityId ? `e:${entityId}` : `c:${card.id}`;
      const name = entityId ? nameOf(entityId) : card.name;
      for (const id of card.closet.cardIds) add(id, key, name);
      for (const lookId of card.closet.lookIds) for (const id of wardrobe().looks.find(look => look.id === lookId)?.cardIds ?? []) add(id, key, name);
    }
    for (const [entityId, entry] of Object.entries(worn())) for (const id of entry?.cardIds ?? []) add(id, `e:${entityId}`, nameOf(entityId));
    return map;
  }

  const SORTS = [['section', 'По разделам'], ['worn', 'Надетое сначала'], ['character', 'По персонажу'], ['new', 'Новое сначала']];

  /** The cards in the chosen order (the default order is the one cardsOf gives: section, then name). */
  function inOrder(list) {
    if (sortMode === 'new') {
      // The wardrobe keeps cards in the order they were added.
      const at = new Map(wardrobe().cards.map((card, index) => [card.id, index]));
      return [...list].sort((left, right) => at.get(right.id) - at.get(left.id));
    }
    if (sortMode === 'worn') return [...list].sort((left, right) => Number(wearersOf(right.id).length > 0) - Number(wearersOf(left.id).length > 0));
    if (sortMode === 'character') {
      const owners = ownersOf();
      if (sortPerson) return list.filter(card => owners.get(card.id)?.some(person => person.key === sortPerson));
      // Everyone, grouped: by the first owner's name, things of nobody last.
      const first = card => owners.get(card.id)?.[0]?.name ?? '';
      return [...list].sort((left, right) => (first(left) ? 0 : 1) - (first(right) ? 0 : 1) || first(left).localeCompare(first(right), 'ru'));
    }
    return list;
  }

  const galleryTags = new Set();
  const lookTags = new Set();

  function visibleCards() {
    const all = query.trim() ? searchCards(wardrobe(), query) : cardsOf(wardrobe(), { gender });
    const here = section && !query.trim() ? all.filter(card => card.category === section) : all;
    return inOrder(here.filter(card => hasTags(card, galleryTags) && (!tagFilter || hasTag(card, tagFilter))));
  }

  function tile(card) {
    const ticked = selecting && chosen.has(card.id);
    const node = element('button', { type: 'button', className: `ku-tile${openId === card.id ? ' on' : ''}${ticked ? ' picked' : ''}`, 'aria-label': selecting ? `${cardLabel(card)} — ${ticked ? 'снять отметку' : 'отметить'}` : `${cardLabel(card)} — открыть`, ...(selecting ? { 'aria-pressed': String(ticked) } : {}) });
    if (selecting) node.append(element('span', { className: 'ku-tick', 'aria-hidden': 'true', text: ticked ? '✓' : '' }));
    const picture = card.image
      ? element('img', { className: 'ku-pic', src: imageUrl(card.image), alt: '', loading: 'lazy', draggable: false })
      : element('span', { className: 'ku-pic ku-nopic', 'aria-hidden': 'true' }, [icon('shirt'), element('span', { text: SECTION[card.category] })]);
    node.append(picture);
    if (sortMode === 'character') {
      const owners = ownersOf().get(card.id) ?? [];
      if (owners.length) node.append(element('span', { className: 'ku-owner', title: owners.map(person => person.name).join(', '), text: `у: ${owners.length > 1 ? `${owners[0].name} +${owners.length - 1}` : owners[0].name}` }));
    }
    const who = wearersOf(card.id);
    if (who.length) node.append(element('span', { className: 'ku-worn', text: who.length > 1 ? `${nameOf(who[0])} +${who.length - 1}` : nameOf(who[0]) }));
    node.append(element('span', { className: 'ku-cap', text: cardLabel(card) }));
    node.addEventListener('click', () => {
      if (selecting) { if (chosen.has(card.id)) chosen.delete(card.id); else chosen.add(card.id); render(); return; }
      openId = card.id; askReplace = false; draft = null;
      render();
    });
    return node;
  }

  /** The categories of this piece: a press puts a tag on or takes it off. */
  function tagChips(card) {
    return tagGroupsFor(card.category).map(item => element('div', { className: 'ku-tags-row', role: 'group', 'aria-label': item.title }, [
      element('span', { className: 'ku-tags-label', text: item.title }),
      ...item.tags.map(tag => {
        const on = hasTag(card, tag);
        const chip = element('button', { type: 'button', className: `ku-tag pick${on ? ' on' : ''}`, 'aria-pressed': String(on), text: tag });
        chip.addEventListener('click', () => attempt(async () => {
          await setTags('wardrobe', card.id, on ? card.tags.filter(own => tagKey(own) !== tagKey(tag)) : [...(card.tags ?? []), tag]);
        }));
        return chip;
      }),
    ]));
  }

  /** «Подобрать теги» for what is shown, and a tag renamed everywhere. */
  function tagTools(list) {
    const lacking = list.filter(card => card.image && lacksTags(card));
    const auto = Object.assign(button(tagging ? tagging.text : `🏷 Подобрать теги (${lacking.length})`, 'btn small', () => {
      if (tagging) return;
      tagging = { text: 'Подбираю теги…' };
      render();
      attempt(() => act('onWardrobeAutoTags', {
        cardIds: list.map(card => card.id),
        onProgress: (done, total) => { if (tagging) { tagging.text = `Подбираю теги: ${done + 1} из ${total}…`; render(); } },
      }, 'wardrobe-tags'), result => (result === null ? '' : `Теги подобраны: ${result.tagged}${result.failed ? `, не вышло: ${result.failed}` : ''}`)).finally(() => { tagging = null; render(); });
    }, 'Модель посмотрит на картинки и отметит категории там, где они пустые. Уже отмеченное не меняется.'), { disabled: Boolean(tagging) || !lacking.length });
    const tags = wardrobeTags(wardrobe());
    if (!tags.length) return element('div', { className: 'ku-row' }, [auto]);
    const from = element('select', { 'aria-label': 'Какой тег переименовать' }, [element('option', { value: '', text: 'Переименовать тег…' }), ...tags.map(tag => element('option', { value: tag, text: `#${tag}` }))]);
    const to = element('input', { type: 'text', maxLength: 40, placeholder: 'новое название', 'aria-label': 'Новое название тега', hidden: true });
    const apply = Object.assign(button('Переименовать', 'btn small', () => attempt(async () => {
      const old = from.value;
      const done = await act('onWardrobeRenameTag', { from: old, to: to.value }, 'wardrobe-tags');
      if (tagKey(old) !== tagKey(done.name)) { await removeTagFrom('wardrobe', '', old); createTags('wardrobe', '', [done.name]); }
    }, 'Тег переименован'), 'Если такой тег уже есть, два сольются в один'), { hidden: true });
    from.addEventListener('change', () => { to.hidden = apply.hidden = !from.value; if (from.value) to.focus(); });
    return element('div', { className: 'ku-row' }, [auto, from, to, apply]);
  }

  /** «Все теги» and the tags of the wardrobe; null while no piece has one. */
  function tagSelect(value, onPick) {
    const tags = wardrobeTags(wardrobe());
    if (!tags.length) return null;
    const pick = element('select', { 'aria-label': 'Тег', title: 'Показать вещи с этим тегом' }, [element('option', { value: '', text: 'Все теги', selected: !value }), ...tags.map(tag => element('option', { value: tag, text: `#${tag}`, selected: tag === value }))]);
    pick.addEventListener('change', () => onPick(pick.value));
    return pick;
  }

  /** «Сортировка» and, in the order by character, whose things to show. */
  function sortControls() {
    const pick = element('select', { 'aria-label': 'Сортировка', title: 'Порядок карточек' }, SORTS.map(([key, text]) => element('option', { value: key, text, selected: key === sortMode })));
    pick.addEventListener('change', () => { sortMode = pick.value; render(); });
    const controls = [pick];
    if (sortMode === 'character') {
      const people = new Map();
      for (const list of ownersOf().values()) for (const person of list) people.set(person.key, person.name);
      if (sortPerson && !people.has(sortPerson)) sortPerson = '';
      const who = element('select', { 'aria-label': 'Чьи вещи', title: 'Вещи из шкафа персонажа и то, что на нём надето' }, [
        element('option', { value: '', text: 'Все персонажи', selected: !sortPerson }),
        ...[...people].sort((left, right) => left[1].localeCompare(right[1], 'ru')).map(([key, name]) => element('option', { value: key, text: name, selected: key === sortPerson })),
      ]);
      who.addEventListener('change', () => { sortPerson = who.value; render(); });
      controls.push(who);
    }
    return element('span', { className: 'ku-sort' }, controls);
  }

  /** «Сейчас в сцене»: who is on stage and what each wears; a click shows their things (the order «По персонажу»), a second click lets go. */
  function sceneStrip() {
    const here = (snapshot().knowledge?.scene?.presentIds ?? []).filter(id => characters().some(character => characterId(character) === id));
    const bar = element('div', { className: 'ku-scenebar', role: 'group', 'aria-label': 'Сейчас в сцене' }, [element('span', { className: 'ku-small muted', text: 'Сейчас в сцене:' })]);
    if (!here.length) { bar.append(element('span', { className: 'ku-small muted', text: 'никого' })); return bar; }
    for (const id of here) {
      const key = `e:${id}`;
      const on = sortMode === 'character' && sortPerson === key && section !== THINGS;
      const pieces = (worn()[id]?.cardIds ?? []).map(cardId => wardrobe().cards.find(card => card.id === cardId)).filter(Boolean);
      const held = (world().items ?? []).filter(item => item.ownerId === id && !item.off);
      const title = `${pieces.length ? `Надето: ${pieces.map(cardLabel).join(', ')}` : 'Пока ничего не надето'}${held.length ? `. В руках и при себе: ${held.map(item => item.name).join(', ')}` : ''}`;
      const chip = element('button', { type: 'button', className: `ku-schip${on ? ' on' : ''}`, 'aria-pressed': String(on), title }, [
        element('span', { className: 'ku-sdots', 'aria-hidden': 'true' }, pieces.slice(0, 3).map(card => (card.image ? element('img', { src: imageUrl(card.image), alt: '' }) : element('span', { className: 'ku-sblank' })))),
        element('span', { text: nameOf(id) }),
        element('i', { text: String(pieces.length) }),
        ...(held.length ? [element('i', { className: 'ku-sheld', title: 'Вещей при себе' }, [icon('bag'), String(held.length)])] : []),
      ]);
      chip.addEventListener('click', () => {
        if (on) { sortMode = 'section'; sortPerson = ''; } else { sortMode = 'character'; sortPerson = key; section = ''; }
        render();
      });
      bar.append(chip);
    }
    return bar;
  }

  /** «Вещи»: the library of things is the base; what the chat holds (and what is not in the library yet) is one quiet folded line above it. */
  function renderThings() {
    const pane = element('div', { className: 'ku-wgal' });
    const inChat = world().items ?? [];
    const loose = inChat.filter(item => !item.libraryId).length;
    const fold = element('details', { className: 'fold ku-chatthings' }, [
      element('summary', { text: `Вещи в этом чате · ${inChat.length}${loose ? `, не в библиотеке: ${loose}` : ''}` }),
      element('div', { className: 'fold-body' }, [
        element('p', { className: 'muted ku-small', text: 'Что сейчас у героев. В библиотеку вещь попадает только когда вы выберете папку: сама она туда не переносится.' }),
        ctx.renderItems(),
      ]),
    ]);
    fold.open = chatThingsOpen;
    fold.addEventListener('toggle', () => { chatThingsOpen = fold.open; });
    pane.append(fold);
    return pane;
  }

  // ---- «Шкафы»: put together the closet of a character ---------------------------------------------

  /** The closet of a card as the card keeps it: { cardIds, lookIds, ownIds, fixedIds }. */
  const closetOfCard = card => ({ cardIds: [...(card?.closet?.cardIds ?? [])], lookIds: [...(card?.closet?.lookIds ?? [])], ownIds: [...(card?.closet?.ownIds ?? [])], fixedIds: [...(card?.closet?.fixedIds ?? [])] });

  const sameCloset = (left, right) => ['cardIds', 'lookIds', 'ownIds', 'fixedIds'].every(key => [...left[key]].sort().join('|') === [...right[key]].sort().join('|'));

  /** A change of a closet waits on the page until «Сохранить шкаф». */
  function changeCloset(card, closet) {
    const inside = id => closet.cardIds.includes(id);
    const next = { ...closet, ownIds: closet.ownIds.filter(inside), fixedIds: (closet.fixedIds ?? []).filter(inside) };
    if (sameCloset(next, closetOfCard(card))) closetDrafts.delete(card.id); else closetDrafts.set(card.id, next);
    render();
  }

  function saveCloset(card, closet) {
    return attempt(async () => {
      await act('onLibraryUpdateCharacter', { cardId: card.id, changes: { closet } }, 'library-update-character');
      closetDrafts.delete(card.id);
      render();
    }, `Шкаф «${card.name}» сохранён`);
  }

  function renderClosets() {
    const pane = element('div', { className: 'ku-wgal ku-closets' });
    const library = snapshot().locationLibrary?.characters ?? [];
    const entityOf = new Map(Object.entries(snapshot().cardByEntity ?? {}).map(([entityId, card]) => [card.id, entityId]));
    if (!library.length) { pane.append(element('p', { className: 'muted', text: 'В библиотеке пока нет карточек персонажей: сначала создайте карточку в окне «Библиотека персонажей», и для неё здесь можно будет собрать шкаф.' })); return pane; }
    // The persona of this chat is «in this chat» even when no card of it is switched on; other personas are not.
    const mine = library.some(item => item.id === snapshot().personaCardId) ? snapshot().personaCardId : '';
    if (mine && !entityOf.has(mine) && personaId()) entityOf.set(mine, personaId());
    const inChat = item => item.id === mine || (entityOf.has(item.id) && !(mine && item.persona));
    const ordered = [...library].sort((left, right) => Number(right.id === mine) - Number(left.id === mine) || Number(inChat(right)) - Number(inChat(left)) || Number(Boolean(right.persona)) - Number(Boolean(left.persona)) || left.name.localeCompare(right.name, 'ru'));
    const here = ordered.find(item => !personaGone(item, snapshot().tavernAvatars));
    if (!library.some(card => card.id === closetFor)) closetFor = (here ?? ordered[0]).id;
    const card = library.find(item => item.id === closetFor);
    for (const id of [...closetDrafts.keys()]) if (!library.some(item => item.id === id)) closetDrafts.delete(id);
    const draft = closetDrafts.get(card.id);
    const closet = draft ?? closetOfCard(card);

    // Who: tabs «in this chat / characters / personas» and a row of faces, so nobody is buried at the end of one long list.
    const who = element('nav', { className: 'ku-closet-who', 'aria-label': 'Чей шкаф' });
    const folders = snapshot().locationLibrary?.folders ?? [];
    const folderName = id => folders.find(folder => folder.id === id)?.name ?? '';
    const encyclopedia = ctx.options?.encyclopedia;
    if (encyclopedia?.status === 'idle') Promise.resolve(encyclopedia.load()).then(() => render()).catch(() => {});
    const worlds = [...(encyclopedia?.data?.worlds ?? [])].filter(world => !world.archived).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const inWorld = new Set(worlds.map(world => world.id));
    if (closetWorld && closetWorld !== '__archive' && !inWorld.has(closetWorld)) closetWorld = '';
    const ofWorld = item => !closetWorld || (closetWorld === '__archive' ? !inWorld.has(item.worldId) : item.worldId === closetWorld);
    const gone = item => personaGone(item, snapshot().tavernAvatars);
    const inTab = {
      chat: inChat,
      characters: item => !item.persona,
      personas: item => Boolean(item.persona),
    };
    if (!closetTab) closetTab = inChat(card) ? 'chat' : card.persona ? 'personas' : 'characters';
    const worldShown = closetTab !== 'chat';
    const tabs = seg([['chat', 'В этом чате'], ['characters', 'Персонажи'], ['personas', 'Персоны']]
      .map(([key, label]) => [key, `${label} · ${ordered.filter(item => inTab[key](item) && !gone(item)).length}`]),
    closetTab, 'Чьи шкафы показать', key => { closetTab = key; closetWho = ''; facesScroll = 0; render(); });
    const whoSearch = element('input', { type: 'search', value: closetWho, placeholder: 'Найти по имени (среди всех)', 'aria-label': 'Найти героя или персону', className: 'ku-search' });
    const whoWorld = element('select', { 'aria-label': 'Мир' }, [
      element('option', { value: '', text: 'Все миры', selected: !closetWorld }),
      ...worlds.map(world => element('option', { value: world.id, text: world.name, selected: closetWorld === world.id })),
      element('option', { value: '__archive', text: 'Архив (без мира)', selected: closetWorld === '__archive' }),
    ]);
    whoWorld.addEventListener('change', () => {
      closetWorld = whoWorld.value;
      facesScroll = 0;
      // the hero follows the world: the first one of it on this tab
      closetFor = ordered.find(item => inTab[closetTab](item) && !gone(item) && ofWorld(item))?.id ?? closetFor;
      render();
    });
    const faces = element('div', { className: 'ku-faces' });
    faces.addEventListener('scroll', () => { facesScroll = faces.scrollTop; });
    const face = item => {
      const count = (item.closet?.cardIds?.length ?? 0) + (item.closet?.lookIds?.length ?? 0);
      const node = element('button', { type: 'button', className: `ku-face${item.id === closetFor ? ' on' : ''}`, 'aria-current': item.id === closetFor ? 'true' : null, title: `${item.name} · в шкафу ${count}${item.persona ? ' · персона' : ''} · ${inChat(item) ? 'в этом чате' : 'не в этом чате'}${folderName(item.folderId) ? ` · папка «${folderName(item.folderId)}»` : ''}` }, [
        element('span', { className: 'ku-face-pic' }, [
          item.image ? element('img', { src: imageUrl(item.image), alt: '', loading: 'lazy' }) : element('span', { className: 'ku-face-letter', 'aria-hidden': 'true', text: item.name.slice(0, 1) }),
          element('i', { text: String(count) }),
        ]),
        element('span', { className: 'ku-face-name', text: item.name }),
        ...(closetDrafts.has(item.id) ? [element('b', { className: 'ku-wsb-dirty', text: 'не сохранён' })] : []),
      ]);
      node.addEventListener('click', () => { closetFor = item.id; render(); });
      return node;
    };
    // The search goes through every tab; it refills the faces only, so the field keeps the cursor while typing.
    const fillFaces = () => {
      const text = closetWho.trim().toLocaleLowerCase('ru-RU');
      const found = ordered.filter(item => (!worldShown || ofWorld(item))
        && (text ? `${item.name} ${(item.aliases ?? []).join(' ')}`.toLocaleLowerCase('ru-RU').includes(text) : inTab[closetTab](item)));
      const here = found.filter(item => !gone(item));
      const removed = found.filter(gone);
      faces.replaceChildren(...here.map(face));
      if (!here.length && !removed.length) faces.append(element('p', { className: 'muted ku-small', text: closetTab === 'chat' && !text ? 'В этом чате нет включённых карточек: загляните в «Персонажи» или «Персоны».' : 'Никого не нашлось.' }));
      if (removed.length) {
        // folded: these personas were removed in SillyTavern, their cards stay in the library until removed in the Archive
        const into = element('details', { className: 'ku-closet-gone', title: 'Эти персоны удалены в самой таверне, а их карточки и шкафы сохранены. Удалить карточки насовсем можно в «Энциклопедия миров → Архив».' }, [
          element('summary', { className: 'ku-closet-group', text: `Нет в таверне · ${removed.length}` }),
          element('div', { className: 'ku-faces-gone' }, removed.map(face)),
        ]);
        into.open = goneOpen || removed.some(item => item.id === closetFor);
        into.addEventListener('toggle', () => { goneOpen = into.open; });
        faces.append(into);
      }
    };
    whoSearch.addEventListener('input', () => { closetWho = whoSearch.value; facesScroll = 0; fillFaces(); });
    fillFaces();
    who.append(element('div', { className: 'ku-row ku-closet-whobar' }, [tabs, whoSearch, ...(worldShown ? [whoWorld] : [])]), faces);
    queueMicrotask(() => { faces.scrollTop = facesScroll; });

    const main = element('div', { className: 'ku-closet-main' });
    const owner = entityOf.get(card.id) ?? '';
    const taken = personalPieces({ characters: library });
    const another = id => taken.has(id) && taken.get(id) !== card.id;
    const everything = wardrobe().cards.filter(item => !another(item.id));
    const looks = wardrobe().looks.filter(look => !look.cardIds.some(another));
    main.append(element('div', { className: 'ku-row' }, [
      element('h3', { text: `Шкаф: ${card.name}`, style: { margin: '0' } }),
      element('span', { className: 'muted ku-small', text: `вещей ${closet.cardIds.length}, образов ${closet.lookIds.length}${owner ? '' : ' · карточка не включена в этом чате'}` }),
    ]));
    main.append(element('p', { className: 'muted ku-small', style: { margin: '0 0 6px' }, text: 'Нажимайте на вещи и образы, чтобы положить их в шкаф (повторное нажатие убирает), потом «Сохранить шкаф». Кнопка 📌 на вещи закрепляет её за этим героем: в чужие шкафы она не попадёт. В чате герой выбирает одежду из своего шкафа. Замок 🔒 делает вещь несъёмной (татуировка, шрам, примета): она на герое в каждом чате с самого начала и всегда описана модели. Замок сохраняет шкаф сразу, вместе с остальными изменениями.' }));
    if (draft) main.append(element('div', { className: 'ku-row ku-ask ku-closet-save', role: 'status' }, [
      element('span', { className: 'ku-small', text: 'Есть несохранённые изменения.' }),
      element('span', { className: 'ku-push' }),
      button('Отменить', 'btn small', () => { closetDrafts.delete(card.id); render(); }, 'Вернуть шкаф, каким он сохранён'),
      button('Сохранить шкаф', 'btn primary small', () => saveCloset(card, draft)),
    ]));

    // Filters and quick actions.
    const search = element('input', { type: 'search', value: closetQuery, placeholder: 'Найти вещь', 'aria-label': 'Поиск вещи для шкафа', className: 'ku-search' });
    search.addEventListener('change', () => { closetQuery = search.value; closetLimit = 240; render(); });
    const category = element('select', { 'aria-label': 'Раздел' }, [element('option', { value: '', text: 'Все разделы' }), ...WARDROBE_CATEGORIES.map(([id, label]) => element('option', { value: id, text: label, selected: id === closetCat }))]);
    category.addEventListener('change', () => { closetCat = category.value; closetLimit = 240; render(); });
    const genderSelect = element('select', { 'aria-label': 'Пол вещей' }, [element('option', { value: '', text: 'Любой пол' }), ...Object.entries(WARDROBE_GENDERS).map(([id, label]) => element('option', { value: id, text: label, selected: id === closetGenderPick }))]);
    genderSelect.addEventListener('change', () => { closetGenderPick = genderSelect.value; render(); });
    const sortPick = element('select', { 'aria-label': 'Сортировка', title: 'Порядок вещей' }, [['order', 'По разделам'], ['new', 'Новое сначала']].map(([key, label]) => element('option', { value: key, text: label, selected: key === closetSort })));
    sortPick.addEventListener('change', () => { closetSort = sortPick.value; render(); });
    const text = closetQuery.trim().toLocaleLowerCase('ru-RU');
    const shown0 = everything.filter(item => (!closetCat || item.category === closetCat) && (!closetGenderPick || item.gender === closetGenderPick)
      && (!closetOnly || closet.cardIds.includes(item.id)) && (!closetTag || hasTag(item, closetTag)) && (!text || `${cardLabel(item)} ${item.description ?? ''}`.toLocaleLowerCase('ru-RU').includes(text)));
    // the wardrobe keeps cards in the order they were added: the newest first is that order read from the end
    const addedAt = new Map(wardrobe().cards.map((item, index) => [item.id, index]));
    const shown = closetSort === 'new' ? [...shown0].sort((left, right) => (addedAt.get(right.id) ?? -1) - (addedAt.get(left.id) ?? -1)) : shown0;
    const wornNow = owner ? (worn()[owner]?.cardIds ?? []).filter(id => everything.some(item => item.id === id)) : [];
    const tie = (list, ids, on) => { const set = new Set(list); for (const id of ids) { if (on) set.add(id); else set.delete(id); } return [...set]; };
    main.append(element('div', { className: 'ku-row ku-wtools ku-closet-tools' }, [
      search, category, genderSelect, sortPick, ...[tagSelect(closetTag, value => { closetTag = value; render(); })].filter(Boolean),
      Object.assign(button(closetOnly ? 'Показаны только выбранные' : 'Только выбранные', `btn small${closetOnly ? ' primary' : ''}`, () => { closetOnly = !closetOnly; render(); }, 'Спрятать всё, чего ещё нет в шкафу'), {}),
    ]));
    main.append(element('div', { className: 'ku-row' }, [
      button(`Положить всё показанное (${shown.length})`, 'btn small', () => changeCloset(card, { ...closet, cardIds: tie(closet.cardIds, shown.map(item => item.id), true) }), 'Все вещи, которые видны сейчас по фильтрам'),
      button('Убрать всё показанное', 'btn small', () => changeCloset(card, { ...closet, cardIds: tie(closet.cardIds, shown.map(item => item.id), false) })),
      ...(owner ? [Object.assign(button(`Взять то, что надето сейчас (${wornNow.length})`, 'btn small', () => changeCloset(card, { ...closet, cardIds: tie(closet.cardIds, wornNow, true) }), 'Вещи, которые на герое в этом чате'), { disabled: !wornNow.length })] : []),
      ...(closet.cardIds.length || closet.lookIds.length ? [button('Очистить шкаф', 'btn small', () => changeCloset(card, { cardIds: [], lookIds: [], ownIds: [], fixedIds: [] }), 'Убрать из шкафа всё: вещи и образы')] : []),
    ]));

    // Outfits.
    if (looks.length) {
      main.append(element('p', { className: 'section-title', style: { margin: '10px 0 6px' }, text: `Образы · ${looks.length}` }));
      const row = element('div', { className: 'ku-closet-looks' });
      for (const look of looks) {
        const on = closet.lookIds.includes(look.id);
        const chip = element('button', { type: 'button', className: `ku-chip ku-knower${on ? ' seen' : ''}`, 'aria-pressed': String(on), title: `${look.cardIds.length} вещей` }, [`${on ? '✓ ' : ''}${look.name}`]);
        chip.addEventListener('click', () => changeCloset(card, { ...closet, lookIds: tie(closet.lookIds, [look.id], !on) }));
        row.append(chip);
      }
      main.append(row);
    }

    // Things: one tap puts a thing into the closet.
    main.append(element('p', { className: 'section-title', style: { margin: '10px 0 6px' }, text: `Вещи · ${shown.length}` }));
    const grid = element('div', { className: 'ku-tiles ku-closet-tiles' });
    for (const item of shown.slice(0, closetLimit)) {
      const on = closet.cardIds.includes(item.id);
      const tileNode = element('button', { type: 'button', className: `ku-tile ku-ctile${on ? ' in' : ''}`, 'aria-pressed': String(on), 'aria-label': `${cardLabel(item)}: ${on ? 'убрать из шкафа' : 'положить в шкаф'}` });
      tileNode.append(item.image
        ? element('img', { className: 'ku-pic', src: imageUrl(item.image), alt: '', loading: 'lazy', draggable: false })
        : element('span', { className: 'ku-pic ku-nopic', 'aria-hidden': 'true' }, [icon('shirt'), element('span', { text: SECTION[item.category] })]));
      tileNode.append(element('span', { className: 'ku-cap', text: cardLabel(item) }), element('span', { className: 'ku-closet-tick', 'aria-hidden': 'true', text: on ? '✓' : '' }));
      tileNode.addEventListener('click', () => changeCloset(card, { ...closet, cardIds: tie(closet.cardIds, [item.id], !on) }));
      const pinned = closet.ownIds.includes(item.id);
      const pin = on ? button('📌', `ku-cpin${pinned ? ' on' : ''}`, () => changeCloset(card, { ...closet, ownIds: tie(closet.ownIds, [item.id], !pinned) }), pinned ? `${cardLabel(item)}: открепить, вещь снова могут брать другие` : `${cardLabel(item)}: закрепить только за этим героем`) : null;
      pin?.setAttribute('aria-pressed', String(pinned));
      const fixed = closet.fixedIds.includes(item.id);
      const lock = on ? button('🔒', `ku-cpin ku-cfix${fixed ? ' on' : ''}`, () => saveCloset(card, { ...closet, fixedIds: tie(closet.fixedIds, [item.id], !fixed) }), fixed ? `${cardLabel(item)}: сейчас не снимается; нажмите, чтобы снова можно было снимать` : `${cardLabel(item)}: сделать несъёмной, всегда на этом герое`) : null;
      lock?.setAttribute('aria-pressed', String(fixed));
      grid.append(element('div', { className: 'ku-cwrap' }, [tileNode, ...(pin ? [pin, lock] : [])]));
    }
    main.append(grid);
    if (!shown.length) main.append(element('p', { className: 'muted ku-small', text: everything.length ? 'Под такие фильтры вещей нет.' : 'В гардеробе пока нет вещей: добавьте картинки в разделах слева.' }));
    if (shown.length > closetLimit) {
      main.append(element('p', { className: 'muted ku-small', text: `Показано ${closetLimit} из ${shown.length}: сузьте поиск или раздел, либо покажите ещё.` }));
      main.append(button('Показать ещё 240', 'btn small', () => { closetLimit += 240; render(); }), button('Показать все', 'btn small', () => { closetLimit = shown.length; render(); }));
    }
    pane.append(who, main);
    return pane;
  }

  /** A tag for all the ticked pieces at once: put it on or take it off. Picked from the tags of the whole wardrobe. */
  function tagChosen() {
    if (!chosen.size) return [];
    const known = collectTags([{ tags: listOf('wardrobe').map(entry => entry.tag) }, ...wardrobe().cards]).map(entry => entry.tag);
    const NEW = '__new';
    const pick = element('select', { 'aria-label': 'Тег для отмеченных' }, [
      element('option', { value: '', text: 'Выберите тег' }),
      ...known.map(tag => element('option', { value: tag, text: `#${tag}`, selected: tag === bulkTag })),
      element('option', { value: NEW, text: '＋ Новый тег…', selected: bulkTag === NEW }),
    ]);
    const name = element('input', { type: 'text', maxLength: 40, placeholder: 'новый тег', 'aria-label': 'Новый тег для отмеченных', hidden: bulkTag !== NEW });
    pick.addEventListener('change', () => { bulkTag = pick.value; name.hidden = bulkTag !== NEW; if (!name.hidden) name.focus(); });
    const apply = add => attempt(async () => {
      const tag = (pick.value === NEW ? name.value : pick.value).trim();
      if (!tag) throw new TypeError('Выберите тег');
      for (const card of wardrobe().cards.filter(item => chosen.has(item.id))) {
        const tags = (card.tags ?? []).filter(item => tagKey(item) !== tagKey(tag));
        await act('onWardrobeUpdateCard', { cardId: card.id, changes: { tags: add ? [...tags, tag] : tags } }, 'wardrobe-update');
      }
      if (add) { try { createTags('wardrobe', '', [tag]); } catch { /* tags are not set up: the cards keep theirs anyway */ } }
      bulkTag = tag;
      render();
    }, add ? 'Тег добавлен отмеченным' : 'Тег убран у отмеченных');
    return [pick, name, button('＋ Тег', 'btn small', () => apply(true), 'Добавить тег всем отмеченным'), button('− Тег', 'btn small', () => apply(false), 'Убрать этот тег у всех отмеченных')];
  }

  function renderWardrobe() {
    const view = element('div', { className: 'ku-wardrobe' });
    // The drawer asked for a closet: open this section on it.
    if (wardrobeFocus.closets) {
      section = CLOSETS;
      if (wardrobeFocus.cardId) { closetFor = wardrobeFocus.cardId; closetTab = ''; closetWho = ''; closetWorld = ''; }
      wardrobeFocus.closets = false;
      wardrobeFocus.cardId = '';
    }
    // The drawer asked for a piece (a double tap on it): show everything and open its card.
    if (wardrobeFocus.pieceId) {
      const wanted = wardrobe().cards.find(card => card.id === wardrobeFocus.pieceId);
      wardrobeFocus.pieceId = '';
      if (wanted) { section = ''; query = ''; tagFilter = ''; openId = wanted.id; askReplace = false; draft = null; }
    }
    view.append(sceneStrip());
    const things = section === THINGS;
    const looksTab = section === LOOKS;
    const closetsTab = section === CLOSETS;
    const cards = wardrobe().cards;
    if (openId && !cards.some(card => card.id === openId)) { openId = ''; draft = null; }
    if (!openId) focusedId = '';
    for (const id of [...picked]) if (!cards.some(card => card.id === id)) picked.delete(id);
    for (const id of [...chosen]) if (!cards.some(card => card.id === id)) chosen.delete(id);

    const search = element('input', { type: 'search', value: query, placeholder: 'Поиск', 'aria-label': 'Поиск по гардеробу', className: 'ku-search' });
    search.addEventListener('change', () => { query = search.value; render(); });
    const auto = element('input', { type: 'checkbox', className: 'ku-switch', checked: describeOnUpload, 'aria-label': 'Описывать картинки сразу' });
    auto.addEventListener('change', () => rememberDescribe(auto.checked));
    if (!things && !looksTab && !closetsTab) view.append(element('div', { className: 'ku-row ku-wtools' }, [
      seg(Object.entries(WARDROBE_GENDERS), gender, 'Женское, унисекс или мужское', key => { gender = key; render(); }),
      search,
      sortControls(),
      button('+ Создать карточку', 'btn primary small', () => attempt(async () => {
        const card = await act('onWardrobeAddCard', { gender, category: section || 'top', name: 'Новая карточка' }, 'wardrobe-add');
        openId = card?.id ?? '';
      }), 'Новая карточка: картинку и описание добавите в ней (картинки можно и просто перетащить в галерею)'),
      filePicker('+ Готовый образ', { multiple: false, onFiles: files => addPictures(files, { asOutfit: true }) }),
      button(selecting ? 'Готово' : 'Выбрать', selecting ? 'btn primary small' : 'btn small', () => { selecting = !selecting; chosen.clear(); render(); }, 'Отметить галочками несколько карточек: описать, перевести или удалить только их'),
      element('label', { className: 'ku-inline ku-small', title: 'Сразу просить модель описать новые картинки (тратит запрос на каждую)' }, [auto, 'описывать сразу']),
      ...(snapshot().inbox?.available ? [button(importing ? 'Забираю…' : 'Из папки', 'btn small', importInbox, 'Забрать картинки, которые вы положили в папку «Гардероб» на компьютере')] : []),
      clearButton(),
    ]));
    const banner = renderInboxBanner();
    if (banner) view.append(banner);

    const body = element('div', { className: 'ku-wbody' });
    const sections = element('nav', { className: 'ku-wsec', 'aria-label': 'Подразделы' });
    const ofShelf = cardsOf(wardrobe(), { gender });
    const waiting = (snapshot().inbox?.places ?? []).filter(place => !place.gender || place.gender === gender);
    const fresh = count => (count ? [element('b', { className: 'ku-wnew', text: `+${count}`, title: 'Новых картинок в папке «Гардероб»: нажмите «Забрать»' })] : []);
    const closetsCount = (snapshot().locationLibrary?.characters ?? []).filter(item => item.closet?.cardIds?.length || item.closet?.lookIds?.length).length;
    const closetsNode = element('button', { type: 'button', className: `ku-wsb ku-wsb-closets${closetsTab ? ' on' : ''}`, 'aria-current': closetsTab ? 'true' : null, title: 'Шкафы персонажей: соберите, какие вещи и образы есть у каждого героя' }, [element('span', { text: 'Шкафы' }), element('i', { text: String(closetsCount) })]);
    closetsNode.addEventListener('click', () => { section = CLOSETS; render(); });
    sections.append(closetsNode);
    for (const [key, label] of [['', 'Всё'], ...WARDROBE_CATEGORIES]) {
      const count = key ? ofShelf.filter(card => card.category === key).length : ofShelf.length;
      const node = element('button', { type: 'button', className: `ku-wsb${section === key ? ' on' : ''}`, 'aria-current': section === key ? 'true' : null }, [element('span', { text: label }), ...fresh(key ? waiting.filter(place => place.category === key).length : waiting.length), element('i', { text: String(count) })]);
      node.addEventListener('click', () => { section = key; render(); });
      sections.append(node);
    }
    const looksCount = wardrobe().looks.length;
    const looksNode = element('button', { type: 'button', className: `ku-wsb ku-wsb-things${looksTab ? ' on' : ''}`, 'aria-current': looksTab ? 'true' : null, title: 'Готовые образы: что в них входит видно по картинкам. Здесь же образ собирается и надевается.' }, [element('span', { text: 'Образы' }), element('i', { text: String(looksCount) })]);
    looksNode.addEventListener('click', () => { section = LOOKS; render(); });
    sections.append(looksNode);
    body.append(sections);
    if (things) { body.append(renderThings()); view.append(body); return view; }
    if (looksTab) { body.append(renderLooksTab()); view.append(body); return view; }
    if (closetsTab) { body.append(renderClosets()); view.append(body); return view; }

    // The folder for pictures of this section is made when it is opened (not all of them up front): once per section.
    if (section && snapshot().inbox?.available) {
      const key = `${gender}/${section}`;
      if (!preparedFolders.has(key)) {
        preparedFolders.add(key);
        Promise.resolve(ctx.facade.invoke('onWardrobePrepareFolder', { gender, category: section })).catch(() => preparedFolders.delete(key));
      }
    }
    const gallery = element('div', { className: 'ku-wgal' });
    const filterRow = tagBar(cardsOf(wardrobe(), { gender }).filter(card => !section || card.category === section), galleryTags, render);
    if (filterRow) gallery.append(filterRow);
    const list = visibleCards();
    gallery.append(tagTools(selecting && chosen.size ? list.filter(card => chosen.has(card.id)) : list));
    const title = element('p', { className: 'section-title', text: `${query.trim() ? 'Найдено' : (section ? SECTION[section] : 'Всё')} · ${list.length}` });
    // The translation of what is shown here (the open shelf, gender and section): always on the page, even for cards without pictures.
    const targets = selecting && chosen.size ? list.filter(card => chosen.has(card.id)) : list;
    const ticked = selecting && chosen.size > 0;
    const translate = Object.assign(button(translating ? 'Перевожу…' : ticked ? `Перевести выбранные (${targets.length})` : 'Проверить на перевод и перевести непереведённые', 'btn small', () => {
      if (translating || !targets.length) return;
      translating = { text: 'Проверяю карточки…' };
      render();
      attempt(() => act('onWardrobeTranslateMissing', {
        cardIds: targets.map(card => card.id),
        onProgress: (done, total, name) => { if (translating) { translating.text = `Перевожу «${name}» (${done + 1} из ${total})…`; render(); } },
      }, 'wardrobe-translate'), result => (result === null ? '' : result?.missing
        ? `Проверено карточек: ${result.checked}, переведено: ${result.done}`
        : `Проверено карточек: ${result?.checked ?? 0}. Всё уже на английском, переводить нечего.`)).finally(() => { translating = null; render(); });
    }, `${ticked ? `Только отмеченные карточки: ${targets.length}. ` : ''}Работает на то, что открыто сейчас: ${query.trim() ? 'найденное' : section ? `раздел «${SECTION[section]}»` : 'все разделы'} (${list.length}). Что уже на английском, остаётся; русские описания переводит модель, названия не трогает. Переводит: ${modelOfTranslation()}`), { disabled: Boolean(translating) || !targets.length });
    const redo = targets.some(card => card.image) ? (() => {
      // Every card shown here, described again from its picture: the description only.
      const node = button(redescribing ? 'Переписываю…' : ticked ? `Описать выбранные (${targets.length})` : 'Переписать описания', 'btn small', () => {
        redescribing = true;
        attempt(() => act('onWardrobeRedescribe', {
          cardIds: targets.map(card => card.id),
          onProgress: (done, total) => setStatus(`Переписываю описания: ${done} из ${total}…`),
        }, 'wardrobe-redescribe'), result => (result
          ? `Описания переписаны: ${result.done}${result.failed ? `, не вышло: ${result.failed}` : ''}${result.skipped ? `, без картинки пропущено: ${result.skipped}` : ''}`
          : '')).finally(() => { redescribing = false; render(); });
      }, ticked ? 'Модель заново опишет по картинкам только отмеченные карточки. Меняется только описание.' : 'Модель заново опишет по картинкам все карточки, которые сейчас видны. Меняется только описание.');
      node.disabled = redescribing;
      return node;
    })() : null;
    if (translating) gallery.append(element('div', { className: 'ku-genbadge ku-joblane', role: 'status' }, [element('span', { className: 'ku-genspin', 'aria-hidden': 'true' }), element('span', { text: translating.text })]));
    if (selecting) {
      gallery.append(element('div', { className: 'ku-row ku-ask' }, [
        element('span', { className: 'ku-small', text: chosen.size ? `Отмечено: ${chosen.size}. Кнопки справа работают только на них.` : 'Отметьте карточки галочками: их можно описать, перевести или удалить.' }),
        button('Все показанные', 'btn small', () => { for (const card of list) chosen.add(card.id); render(); }),
        button('Снять отметки', 'btn small', () => { chosen.clear(); render(); }),
        ...tagChosen(),
        ...(chosen.size ? [moveChosen()] : []),
        ...(chosen.size ? [button(`Удалить отмеченные (${chosen.size})`, 'btn small danger', () => attempt(
          () => act('onWardrobeRemoveCards', { cardIds: [...chosen] }, 'wardrobe-remove'),
          count => { if (count) { chosen.clear(); openId = ''; } return count ? `Удалено карточек: ${count}` : ''; }), 'Удалить все отмеченные карточки; сначала спросит')] : []),
      ]));
    }
    gallery.append(element('div', { className: 'ku-row' }, [title, element('span', { className: 'ku-push' }), translate, ...(redo ? [redo] : [])]));
    const grid = element('div', { className: 'ku-tiles' }, list.map(tile));
    const drop = filePicker('Перетащите картинки сюда или нажмите', { className: 'ku-tile ku-drop', onFiles: files => addPictures(files) });
    grid.append(drop);
    grid.addEventListener('dragover', event => { event.preventDefault(); grid.classList.add('over'); });
    grid.addEventListener('dragleave', () => grid.classList.remove('over'));
    grid.addEventListener('drop', event => { event.preventDefault(); grid.classList.remove('over'); addPictures([...(event.dataTransfer?.files ?? [])]); });
    gallery.append(grid);
    if (!cards.length) gallery.append(element('p', { className: 'muted', text: 'Гардероб пуст. Добавьте картинки — по одной вещи или готовый образ целиком. Вставить картинку можно и через Ctrl+V.' }));
    body.append(gallery);
    view.append(body);
    const opened = cards.find(card => card.id === openId);
    if (opened) view.append(renderCard(opened, list));
    return view;
  }

  // ---- The card over the window ------------------------------------------------

  function renderCard(card, list) {
    const layer = element('div', { className: 'ku-wlayer' });
    const close = () => { answered.delete(card.id); openId = ''; askReplace = false; draft = null; focusedId = ''; render(); };
    layer.addEventListener('click', event => { if (event.target === layer) close(); });
    const dialog = element('section', { className: 'ku-wcard', role: 'dialog', 'aria-modal': 'true', 'aria-label': cardLabel(card) });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    });
    const index = list.findIndex(item => item.id === card.id);
    const go = step => { const next = list[index + step]; if (next) { openId = next.id; askReplace = false; draft = null; render(); } };

    const view = element('div', { className: 'ku-wview' }, [
      card.image ? element('img', { src: imageUrl(card.image), alt: cardLabel(card) }) : element('span', { className: 'ku-nopic big', 'aria-hidden': 'true' }, [icon('shirt'), element('span', { text: 'Нет картинки' })]),
      element('div', { className: 'ku-wview-tools' }, [
        filePicker(card.image ? 'Заменить' : 'Добавить картинку', { multiple: false, className: 'btn small', onFiles: async files => {
          await attempt(async () => act('onWardrobeSetImage', { cardId: card.id, imageDataUrl: await fileToDataUrl(files[0]) }, 'wardrobe-image'), 'Картинка заменена');
        } }),
        ...(card.image ? [button('Убрать картинку', 'btn small', () => attempt(() => act('onWardrobeRemoveImage', { cardId: card.id }, 'wardrobe-image'), 'Картинка убрана'))] : []),
        element('span', { className: 'ku-push' }),
        Object.assign(button('‹', 'btn small', () => go(-1), 'Предыдущая карточка'), { disabled: index <= 0 }),
        Object.assign(button('›', 'btn small', () => go(1), 'Следующая карточка'), { disabled: index < 0 || index >= list.length - 1 }),
      ]),
    ]);

    const typed = draft?.cardId === card.id ? draft.fields : {};
    const name = element('input', { type: 'text', value: typed.name ?? card.name, 'aria-label': 'Название', placeholder: 'Название' });
    const genderSelect = element('select', { 'aria-label': 'Женское, унисекс или мужское' }, Object.entries(WARDROBE_GENDERS).map(([key, text]) => element('option', { value: key, text, selected: key === (typed.gender ?? card.gender) })));
    const sectionSelect = element('select', { 'aria-label': 'Подраздел' }, WARDROBE_CATEGORIES.map(([key, text]) => element('option', { value: key, text, selected: key === (typed.category ?? card.category) })));
    const description = element('textarea', { rows: 7, value: typed.description ?? card.description, 'aria-label': 'Описание', placeholder: 'Как выглядит: цвет, ткань, крой, детали. Можно написать самой или попросить модель по картинке.' });
    // Tattoos, jewellery, accessories: where it is — the description and the narrator use it.
    const placement = element('input', { type: 'text', value: typed.placement ?? card.placement ?? '', 'aria-label': 'Где находится', placeholder: 'например: левое предплечье, вдоль позвоночника, за ухом' });
    const placementField = element('div', { className: 'field' }, [element('label', { text: 'Где находится' }), placement,
      element('p', { className: 'muted ku-small ku-hint', text: '«Описать по картинке» напишет именно это место, рассказчик получит его вместе с названием вещи.' })]);
    const showPlacement = () => { placementField.hidden = !PLACED_CATEGORIES.includes(sectionSelect.value); };
    sectionSelect.addEventListener('change', showPlacement);
    showPlacement();
    const fields = () => ({ name: name.value, gender: genderSelect.value, category: sectionSelect.value, description: description.value, placement: placement.value });
    for (const node of [name, genderSelect, sectionSelect, description, placement]) {
      for (const type of ['input', 'change']) node.addEventListener(type, () => { draft = { cardId: card.id, fields: fields() }; });
    }
    // How much of it the narrator gets: the start only, past the limit.
    const counter = element('p', { className: 'ku-count muted ku-small', 'aria-live': 'polite' });
    const count = () => {
      const length = description.value.replace(/\s+/g, ' ').trim().length;
      counter.textContent = length > limits().card
        ? `${length} символов · модель получит первые ${limits().card} — главное пишите в начале`
        : `${length} из ${limits().card} символов, которые уходят модели`;
      counter.classList.toggle('over', length > limits().card);
    };
    description.addEventListener('input', count);
    count();
    const saveFirst = async () => {
      const saved = await act('onWardrobeUpdateCard', { cardId: card.id, changes: fields() }, 'wardrobe-update');
      draft = null;
      return saved;
    };
    // Saved first, so a name typed by hand stays: the model renames only a card it named itself.
    const describe = () => ofModel(card.id, 'Модель думает: смотрит на картинку…', async () => { await saveFirst(); askReplace = false; return act('onWardrobeDescribe', { cardId: card.id, overwrite: true }, 'wardrobe-describe'); }, 'Описание готово — проверьте и поправьте, если нужно');
    const describeButton = button('Описать по картинке', 'btn small', () => {
      if (description.value.trim()) { askReplace = true; render(); return; }
      describe();
    });
    describeButton.disabled = !card.image || thinking.has(card.id);
    if (!card.image) describeButton.title = 'Сначала добавьте картинку';
    // This card only: saved first (what is typed is what gets translated), then the model translates the description into English.
    const translateOne = button('Перевести на английский', 'btn small', () => ofModel(card.id, 'Модель думает: переводит…', async () => {
      await saveFirst();
      return act('onWardrobeTranslateMissing', { cardIds: [card.id] }, 'wardrobe-translate');
    }, result => (result === null ? '' : result?.missing ? 'Описание переведено' : 'Описание уже на английском, переводить нечего')), `Перевести описание только этой карточки. Переводит: ${modelOfTranslation()}`);
    translateOne.disabled = !description.value.trim() || thinking.has(card.id);
    description.addEventListener('input', () => { translateOne.disabled = !description.value.trim() || thinking.has(card.id); });
    const replaceRow = askReplace ? element('div', { className: 'ku-row ku-ask' }, [
      element('span', { className: 'ku-small', text: 'Описание уже есть. Заменить его новым?' }),
      button('Заменить описание', 'btn primary small', describe),
      button('Оставить', 'btn small', () => { askReplace = false; render(); }),
    ]) : null;

    const who = new Set(wearersOf(card.id));
    const people = wearers();
    const wearBox = element('div', { className: 'ku-wear' }, [element('strong', { className: 'ku-small', text: 'Носит в этом чате' })]);
    if (!people.length) {
      wearBox.append(element('p', { className: 'muted ku-small', text: 'В чате пока некого одевать.' }));
    } else {
      wearBox.append(element('div', { className: 'ku-row' }, people.map(id => {
        const on = who.has(id);
        const node = button(nameOf(id), `ku-who${on ? ' on' : ''}`, () => attempt(() => (on
          ? act('onTakeOff', { entityId: id, cardId: card.id }, 'wardrobe-take-off')
          : act('onWear', { entityId: id, cardIds: [card.id], mode: 'add' }, 'wardrobe-wear')), on ? `${nameOf(id)}: снято` : `${nameOf(id)}: надето`), on ? `Снять с: ${nameOf(id)}` : `Надеть поверх: ${nameOf(id)}`);
        node.setAttribute('aria-pressed', String(on));
        return node;
      })), element('p', { className: 'muted ku-small', text: 'Клик — надеть поверх того, что надето, или снять. Остальная одежда не меняется.' }));
      for (const id of people.filter(person => who.has(person))) { const note = looksNote(id, { withName: true }); if (note) wearBox.append(note); }
    }

    const form = element('div', { className: 'ku-wform' }, [
      element('div', { className: 'ku-row' }, [
        element('span', { className: 'muted ku-small', text: `${WARDROBE_GENDERS[card.gender]} · ${SECTION[card.category]}` }),
        element('span', { className: 'ku-push' }),
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Закрыть', title: 'Закрыть' }, [icon('close')]), { onclick: close }),
      ]),
      modelBadge(card.id),
      element('div', { className: 'field' }, [element('label', { text: 'Название' }), name]),
      element('div', { className: 'ku-row ku-wselects' }, [genderSelect, sectionSelect]),
      placementField,
      ...tagChips(card),
      tagRow('wardrobe', card.id, { changed: render, report: setStatus }),
      element('div', { className: 'field' }, [element('div', { className: 'ku-row' }, [element('label', { text: 'Описание' }), element('span', { className: 'ku-push' }), translateOne, describeButton]), description, counter]),
      replaceRow,
      wearBox,
      element('div', { className: 'ku-row ku-wfoot' }, [
        button('Удалить карточку', 'btn small danger', () => attempt(async () => { const removed = await act('onWardrobeRemoveCard', { cardId: card.id }, 'wardrobe-remove'); if (removed) openId = ''; })),
        element('span', { className: 'ku-push' }),
        button('В образ…', 'btn small', () => { startLook(card.id); openId = ''; render(); }, 'Положить эту вещь в образ: откроется вкладка «Образы»'),
        // «Сохранить» closes the card; a failed save keeps it open with what was typed.
        button('Сохранить', 'btn primary small', () => attempt(async () => { await saveFirst(); openId = ''; askReplace = false; }, 'Карточка сохранена')),
      ]),
    ]);
    dialog.append(view, form);
    layer.append(dialog);
    if (focusedId !== card.id) {
      focusedId = card.id;
      setTimeout(() => { if (dialog.isConnected && !dialog.contains(ctx.shadow?.activeElement)) name.focus({ preventScroll: true }); }, 0);
    }
    return layer;
  }

  // ---- The look composer ----------------------------------------------------------

  // ---- The outfits: a tab of collages and a board to put one together --------------------

  function startLook(cardId = '', person = '') {
    section = LOOKS; editing = true; picked.clear(); lookId = ''; lookName = ''; pickCat = ''; pickQuery = '';
    if (cardId) picked.add(cardId);
    if (person) target = person;
  }
  function openLook(look) {
    section = LOOKS; editing = true; lookId = look.id; lookName = look.name; pickCat = ''; pickQuery = '';
    picked.clear();
    look.cardIds.forEach(id => picked.add(id));
  }
  function closeLook() { editing = false; picked.clear(); lookId = ''; lookName = ''; }

  /** An outfit at a glance: up to four of its pieces side by side as one picture, «+N» for the rest. */
  function collage(cardIds, cards) {
    const pieces = cardIds.map(id => cards.find(card => card.id === id)).filter(Boolean);
    const shown = [...pieces.filter(card => card.image), ...pieces.filter(card => !card.image)].slice(0, 4);
    const box = element('span', { className: `ku-lkcollage n${shown.length}`, 'aria-hidden': 'true' }, shown.map(card => (card.image
      ? element('img', { src: imageUrl(card.image), alt: '', loading: 'lazy', draggable: false })
      : element('span', { className: 'ku-lkblank' }, [icon('shirt')]))));
    if (!shown.length) box.append(element('span', { className: 'ku-lkblank' }, [icon('shirt')]));
    if (pieces.length > 4) box.append(element('span', { className: 'ku-lkmore', text: `+${pieces.length - 4}` }));
    return box;
  }

  function renderLooksTab() {
    const root = element('div', { className: 'ku-wgal ku-lk' });
    const cards = wardrobe().cards;
    for (const id of [...picked]) if (!cards.some(card => card.id === id)) picked.delete(id);
    const looks = wardrobe().looks;
    root.append(element('div', { className: 'ku-row ku-wtools' }, [
      seg(Object.entries(WARDROBE_GENDERS), gender, 'Женское, унисекс или мужское', key => { gender = key; render(); }),
      (() => { const pick = element('select', { 'aria-label': 'Сортировка образов', title: 'Порядок образов' }, [['order', 'Как есть'], ['new', 'Новое сначала']].map(([key, label]) => element('option', { value: key, text: label, selected: key === looksSort }))); pick.addEventListener('change', () => { looksSort = pick.value; render(); }); return pick; })(),
      element('span', { className: 'ku-push' }),
      button('+ Новый образ', 'btn primary small', () => { startLook(); render(); }),
    ]));
    const lookBar = tagBar(looks, lookTags, render);
    const shownLooks0 = looks.filter(look => hasTags(look, lookTags));
    const shownLooks = looksSort === 'new' ? [...shownLooks0].reverse() : shownLooks0;
    root.append(element('p', { className: 'section-title', text: `Образы · ${shownLooks.length}` }));
    if (lookBar) root.append(lookBar);
    if (!looks.length) root.append(element('p', { className: 'muted', text: 'Образов пока нет. «+ Новый образ»: отметьте вещи по картинкам, и они сложатся в один образ.' }));
    root.append(element('div', { className: 'ku-lkgrid' }, shownLooks.map(look => {
      const node = element('button', { type: 'button', className: `ku-lkcard${editing && lookId === look.id ? ' on' : ''}`, title: composeOutfit(wardrobe(), look.cardIds) }, [
        collage(look.cardIds, cards),
        element('span', { className: 'ku-lkname', text: look.name || 'Без названия' }),
        element('span', { className: 'muted ku-small', text: `вещей: ${look.cardIds.length}` }),
      ]);
      node.addEventListener('click', () => { openLook(look); render(); });
      return node;
    })));
    if (editing) root.append(...(looks.some(look => look.id === lookId) ? [tagRow('look', lookId, { changed: render, report: setStatus })] : []), renderLookBoard());
    return root;
  }

  /** The board: the name, the pieces as pictures (what the outfit is made of), who wears it; under it the picker of every piece. */
  function renderLookBoard() {
    const cards = wardrobe().cards;
    const chosen = cardsOf({ cards: cards.filter(card => picked.has(card.id)), looks: [] });
    const box = element('section', { className: 'ku-lked', 'aria-label': 'Сборка образа' });

    const name = element('input', { type: 'text', value: lookName, 'aria-label': 'Название образа', placeholder: 'Название образа, например: форма Тосвы' });
    name.addEventListener('input', () => { lookName = name.value; });
    const save = button(lookId ? 'Сохранить' : 'Сохранить образ', 'btn primary small', () => attempt(async () => {
      if (lookId) await act('onWardrobeUpdateLook', { lookId, changes: { name: lookName, cardIds: [...picked] } }, 'wardrobe-look');
      else { const look = await act('onWardrobeAddLook', { name: lookName, cardIds: [...picked] }, 'wardrobe-look'); lookId = look?.id ?? ''; }
    }, 'Образ сохранён'));
    save.disabled = !chosen.length;
    const head = element('div', { className: 'ku-lkhead' }, [
      name, save,
      ...(lookId ? [button('Удалить', 'btn small danger', () => attempt(async () => {
        await act('onWardrobeRemoveLook', { lookId }, 'wardrobe-look');
        closeLook();
      }, 'Образ удалён'))] : []),
      Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': 'Закрыть сборку', title: 'Закрыть сборку (несохранённое пропадёт)' }, [icon('close')]), { onclick: () => { closeLook(); render(); } }),
    ]);

    const board = element('div', { className: 'ku-lkboard' }, chosen.length ? chosen.map(card => {
      const piece = element('div', { className: 'ku-lkpiece' }, [
        card.image ? element('img', { src: imageUrl(card.image), alt: '', draggable: false }) : element('span', { className: 'ku-lkblank', 'aria-hidden': 'true' }, [icon('shirt')]),
        element('span', { className: 'ku-lkpiece-cap' }, [element('strong', { text: SECTION[card.category] }), element('span', { text: cardLabel(card) })]),
      ]);
      const drop = element('button', { type: 'button', className: 'ku-lkpiece-x', 'aria-label': `Убрать из образа: ${cardLabel(card)}`, title: 'Убрать из образа' }, [icon('close')]);
      drop.addEventListener('click', () => { picked.delete(card.id); render(); });
      piece.append(drop);
      return piece;
    }) : [element('p', { className: 'ku-lkempty', text: 'Образ пока пуст. Нажимайте на картинки ниже: выбранные вещи появятся здесь.' })]);

    const people = wearers();
    if (!people.includes(target)) target = people[0] ?? '';
    const dress = element('div', { className: 'ku-lkwear' });
    if (!people.length) {
      dress.append(element('span', { className: 'muted ku-small', text: 'В чате пока некого одевать: надеть образ пока некому.' }));
    } else {
      const who = element('select', { 'aria-label': 'Кому надеть' }, people.map(id => element('option', { value: id, text: nameOf(id), selected: id === target })));
      who.addEventListener('change', () => { target = who.value; });
      const go = button('Надеть в этом чате', 'btn small', () => attempt(() => act('onWear', { entityId: target, cardIds: [...picked], mode: wearMode }, 'wardrobe-wear'), `${nameOf(target)}: образ надет`));
      go.disabled = !chosen.length;
      dress.append(who, seg([['replace', 'Вместо надетого'], ['add', 'Поверх']], wearMode, 'Как надеть', key => { wearMode = key; render(); }), go);
    }
    box.append(element('div', { className: 'ku-lkstick' }, [
      head, board,
      ...(chosen.length ? [element('p', { className: 'ku-line ku-small', text: `Рассказчик получит: «${composeOutfit(wardrobe(), [...picked])}» и описания вещей, если хватит места.` })] : []),
      dress,
    ]));

    // the picker: every piece of the shelf, by pictures; a click puts it in or takes it out
    const ofShelf = cardsOf(wardrobe(), { gender });
    const search = element('input', { type: 'search', value: pickQuery, placeholder: 'Поиск вещи', 'aria-label': 'Поиск вещи для образа', className: 'ku-search' });
    search.addEventListener('change', () => { pickQuery = search.value; render(); });
    const cats = element('div', { className: 'ku-lkcats', role: 'group', 'aria-label': 'Раздел' }, [['', 'Всё'], ...WARDROBE_CATEGORIES].map(([key, label]) => {
      const count = key ? ofShelf.filter(card => card.category === key).length : ofShelf.length;
      const chip = element('button', { type: 'button', className: `ku-lkcat${pickCat === key ? ' on' : ''}`, 'aria-pressed': String(pickCat === key) }, [element('span', { text: label }), element('i', { text: String(count) })]);
      chip.addEventListener('click', () => { pickCat = key; render(); });
      return chip;
    }));
    const pool = pickQuery.trim() ? searchCards(wardrobe(), pickQuery) : ofShelf.filter(card => !pickCat || card.category === pickCat);
    const grid = element('div', { className: 'ku-lkpick' }, pool.map(card => {
      const on = picked.has(card.id);
      const tileNode = element('button', { type: 'button', className: `ku-tile${on ? ' on' : ''}`, 'aria-pressed': String(on), 'aria-label': `${cardLabel(card)} — ${on ? 'убрать из образа' : 'в образ'}` }, [
        card.image ? element('img', { className: 'ku-pic', src: imageUrl(card.image), alt: '', loading: 'lazy', draggable: false })
          : element('span', { className: 'ku-pic ku-nopic', 'aria-hidden': 'true' }, [icon('shirt'), element('span', { text: SECTION[card.category] })]),
        element('span', { className: 'ku-check', 'aria-hidden': 'true' }, on ? [icon('check')] : []),
        element('span', { className: 'ku-cap', text: cardLabel(card) }),
      ]);
      tileNode.addEventListener('click', () => { if (picked.has(card.id)) picked.delete(card.id); else picked.add(card.id); render(); });
      return tileNode;
    }));
    box.append(element('div', { className: 'ku-row ku-lkfind' }, [element('p', { className: 'section-title', text: `Вещи · ${pool.length}` }), element('span', { className: 'ku-push' }), search]), cats, grid);
    if (!pool.length) box.append(element('p', { className: 'muted', text: pickQuery.trim() ? 'Ничего не нашлось.' : 'В этом разделе пока пусто.' }));
    return box;
  }

  // ---- Ctrl+V of a picture while the wardrobe is open -------------------------------

  function onPaste(event) {
    try {
      if (ctx.tab !== 'wardrobe' || !ctx.shadow?.host?.isConnected) return;
      const files = [...(event.clipboardData?.files ?? [])].filter(file => /^image\//.test(file.type));
      if (!files.length) return; // text pasted into a field is the field's own business (a picture cannot go into a text field, so it is taken here)
      event.preventDefault();
      // An open card takes the picture as its own (the old one goes); with none open, every picture is a new card.
      const open = openId ? wardrobe().cards.find(card => card.id === openId) : null;
      if (open) {
        attempt(async () => act('onWardrobeSetImage', { cardId: open.id, imageDataUrl: await fileToDataUrl(files[0]) }, 'wardrobe-image'), 'Картинка карточки заменена на вставленную');
      } else addPictures(files);
    } catch (error) {
      console.error('[Kulisy] Paste into the wardrobe failed.', error);
    }
  }
  document.addEventListener('paste', onPaste);

  /** The worn cards of one character, for the dossier: pictures with «снять». */
  /** How much of this card's description reaches the narrator, when not all of it. */
  function deliveryNote(entityId, cardId) {
    const part = (snapshot().looksFit?.parts?.[entityId] ?? []).find(item => item.cardId === cardId);
    if (!part || part.sent >= part.total) return null;
    return element('span', { className: 'ku-small ku-delivery', text: part.sent ? `модели доходит ${part.sent} из ${part.total} символов` : 'описание до модели не доходит' });
  }

  /**
   * One box for the "Проверка" page and the settings: whether every description of the
   * characters on stage reaches the narrator whole, and if not, the exact values that
   * would do it, with a button that sets them.
   */
  function looksAdvice() {
    const fit = snapshot().looksFit ?? {};
    if (fit.off) return null;
    const onStage = Object.entries(fit).filter(([key, status]) => key !== 'parts' && key !== 'need' && key !== 'needLooks' && status !== 'offstage');
    if (!onStage.length) return null;
    const need = fit.needLooks;
    if (!need) {
      return element('div', { className: 'ku-fit full ku-row' }, [icon('check'), element('span', { className: 'ku-small', text: 'Сейчас описания надетого у всех на сцене доходят до модели целиком.' })]);
    }
    const box = element('div', { className: 'ku-fit dropped ku-looks-advice' });
    for (const item of need.tooLong ?? []) {
      box.append(element('p', { className: 'ku-small', text: `«${item.label}» у ${nameOf(item.entityId)} — ${item.total} символов, а на одну вещь можно не больше 3000: целиком не уйдёт, сократите описание.` }));
    }
    for (const id of need.overCharacter ?? []) {
      box.append(element('p', { className: 'ku-small', text: `У ${nameOf(id)} все описания вместе больше 16000 символов: целиком не уйдут, сократите или снимите лишнее.` }));
    }
    if (!(need.tooLong ?? []).length && !(need.overCharacter ?? []).length) {
      box.append(element('p', { className: 'ku-small', text: needText() }),
        button('Увеличить объём', 'btn primary small', () => ctx.openSettingsSection?.('prompt', { focus: 'Общий объём' })));
    }
    return box;
  }

  function renderWornCards(id) {
    const entry = worn()[id];
    const cards = (entry?.cardIds ?? []).map(cardId => wardrobe().cards.find(card => card.id === cardId)).filter(Boolean);
    const box = element('div', { className: 'ku-worn-row' });
    const note = cards.length ? looksNote(id) : null;
    if (note) box.append(note);
    for (const card of cards) {
      box.append(element('div', { className: 'ku-part' }, [
        card.image ? element('img', { src: imageUrl(card.image), alt: '' }) : element('span', { className: 'ku-part-blank', 'aria-hidden': 'true' }),
        element('span', { className: 'ku-part-text' }, [element('strong', { text: cardLabel(card) }), element('span', { className: 'muted ku-small', text: SECTION[card.category] }), deliveryNote(id, card.id)].filter(Boolean)),
        Object.assign(element('button', { type: 'button', className: 'ku-ib', 'aria-label': `Снять: ${cardLabel(card)}`, title: 'Снять' }, [icon('close')]), { onclick: () => attempt(() => act('onTakeOff', { entityId: id, cardId: card.id }, 'wardrobe-take-off')) }),
      ]));
    }
    box.append(button(cards.length ? 'Открыть гардероб' : 'Одеть из гардероба', 'btn small', () => {
      startLook('', id);
      ctx.setTab('wardrobe');
    }));
    return box;
  }

  /** «Перенести отмеченные в…»: the ticked pieces move to another shelf (female / unisex / male); the section stays. */
  function moveChosen() {
    const pick = element('select', { 'aria-label': 'Перенести отмеченные в раздел пола', title: 'Перенести отмеченные вещи в женское, унисекс или мужское; раздел (верх, обувь…) не меняется' }, [
      element('option', { value: '', text: 'Перенести в…' }),
      ...Object.entries(WARDROBE_GENDERS).filter(([key]) => key !== gender).map(([key, text]) => element('option', { value: key, text })),
    ]);
    pick.addEventListener('change', () => {
      const target = pick.value;
      if (!target) return;
      const ids = wardrobe().cards.filter(item => chosen.has(item.id) && item.gender !== target).map(item => item.id);
      attempt(async () => {
        for (const cardId of ids) await act('onWardrobeUpdateCard', { cardId, changes: { gender: target } }, 'wardrobe-update');
        chosen.clear();
        return ids.length;
      }, count => `Перенесено вещей: ${count}, в «${WARDROBE_GENDERS[target]}»`);
    });
    return pick;
  }

  /** The page «Гардероб» on its section «Вещи» (the library of things lives there). */
  function openWardrobeThings() { section = THINGS; ctx.setTab('wardrobe'); }

  /** The window was closed: the next opening starts from the first page. Closets not saved yet and a card being typed stay. */
  function resetWardrobe() {
    section = ''; query = ''; sortMode = 'section'; sortPerson = ''; closetFor = ''; closetQuery = ''; closetWho = ''; closetWorld = ''; closetTab = ''; facesScroll = 0; tagFilter = ''; lookId = ''; target = '';
    if (!draft) openId = '';
  }

  return { resetWardrobe, needText, looksAdvice, renderWardrobe, renderWornCards, openWardrobeThings, destroyWardrobe: () => document.removeEventListener('paste', onPaste) };
}

/** Styles of the wardrobe; colours only from the theme tokens. */
export const WARDROBE_STYLE = `
.ku-wardrobe{display:flex;flex-direction:column;gap:12px;container-type:inline-size}
.ku-delivery{color:var(--k-warn);display:block}
.ku-looks-advice{display:grid;gap:6px}
.ku-looks-advice p{margin:0}
.ku-looks-parts{margin:4px 0 8px;padding-left:18px;display:grid;gap:3px}
.ku-wtools{gap:8px}
.ku-inbox{gap:10px;margin:8px 0;padding:10px 12px;border-radius:12px;border:1px solid color-mix(in srgb,var(--k-accent) 45%,var(--k-line));background:color-mix(in srgb,var(--k-accent) 9%,var(--k-panel));font-size:13px}
.ku-inbox>span:not(.ku-push){flex:1 1 220px;min-width:0}
.ku-seg{display:inline-flex;padding:3px;border-radius:11px;background:var(--k-inset);border:1px solid var(--k-line);gap:2px}
.ku-seg button{min-height:30px;padding:0 12px;border-radius:8px;border:0;background:transparent;color:var(--k-muted);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.ku-seg button.on{background:var(--k-panel);color:var(--k-text);box-shadow:0 1px 3px var(--k-shadow)}
.ku-filepick{display:inline-flex}
.ku-wbody{display:flex;gap:14px;align-items:flex-start;min-width:0}
.ku-wsec{width:170px;flex:0 0 auto;display:flex;flex-direction:column;gap:1px;position:sticky;top:0}
.ku-wsb{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:31px;padding:0 10px;border-radius:8px;border:0;background:transparent;color:var(--k-muted);font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer}
.ku-wsb:hover{color:var(--k-text);background:var(--k-inset)}
.ku-wsb.on{background:var(--k-accent-soft);color:var(--k-accent);font-weight:800}
.ku-wsb i{font-style:normal;font-size:11px;opacity:.8}
.ku-wsb .ku-wnew{margin-left:auto;padding:0 6px;border-radius:999px;background:var(--k-accent);color:var(--k-bg);font-size:10.5px;font-weight:800;line-height:16px}
.ku-chatthings{margin-bottom:8px}
.ku-closet-who{display:flex;flex-direction:column;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--k-line)}
.ku-closet-whobar{gap:8px;flex-wrap:wrap}
.ku-closet-whobar .ku-search{flex:1 1 180px;min-width:140px;width:auto}
.ku-closet-whobar select{width:auto;max-width:200px}
.ku-faces{display:flex;flex-wrap:wrap;align-content:flex-start;gap:4px;max-height:218px;overflow-y:auto;overscroll-behavior:contain}
.ku-face{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;width:80px;height:auto;padding:6px 2px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--k-muted);font:inherit;font-size:12px;font-weight:600;line-height:1.2;text-align:center;cursor:pointer}
.ku-face:hover{color:var(--k-text);background:var(--k-inset)}
.ku-face.on{background:var(--k-accent-soft);border-color:var(--k-accent);color:var(--k-accent);font-weight:800}
.ku-face-pic{position:relative;display:block;width:52px;height:52px;flex:none}
.ku-face-pic img,.ku-face-letter{width:52px;height:52px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:var(--k-inset);font-size:20px}
.ku-face-pic i{position:absolute;right:-4px;bottom:-2px;min-width:18px;padding:0 4px;border-radius:999px;border:1px solid var(--k-line);background:var(--k-bg);color:var(--k-text);font-style:normal;font-size:10.5px;line-height:16px}
.ku-face-name{max-width:100%;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ku-closet-gone{flex:1 1 100%}
.ku-closet-tools{flex-wrap:wrap}
.ku-closet-tools .ku-search{flex:1 1 180px;min-width:140px;width:auto}
.ku-closet-tools select{flex:0 1 auto;width:auto;max-width:200px;min-width:0}
.ku-faces-gone{display:flex;flex-wrap:wrap;gap:4px}
.ku-closet-group{margin:8px 0 2px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--k-muted)}
.ku-closet-main{min-width:0;display:flex;flex-direction:column;gap:8px}
.ku-closet-looks{display:flex;flex-wrap:wrap;gap:6px}
.ku-ctile.in{border-color:var(--k-accent);box-shadow:0 0 0 2px var(--k-accent-soft)}
.ku-cwrap{position:relative;display:flex;min-width:0}
.ku-cwrap>.ku-ctile{flex:1 1 auto;min-width:0}
.ku-cpin{position:absolute;left:6px;top:6px;width:28px;height:28px;min-height:28px;padding:0;border-radius:50%;border:1px solid var(--k-line);background:var(--rs-panel);cursor:pointer;opacity:.55;font-size:13px}
.ku-cpin.on{opacity:1;border-color:var(--k-accent);background:var(--k-accent-soft)}
.ku-cpin.ku-cfix{top:40px}
.ku-closet-save{position:sticky;top:0;z-index:3;background:var(--rs-panel)}
.ku-wsb-dirty{font-size:11px;font-weight:600;color:var(--k-accent)}
.ku-closet-tick{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:var(--k-bg);color:var(--k-accent);border:1px solid var(--k-line)}
.ku-ctile.in .ku-closet-tick{background:var(--k-accent);color:var(--k-bg);border-color:var(--k-accent)}
.ku-wsb-closets{margin-bottom:8px;border-bottom:1px solid var(--k-line);border-radius:8px 8px 0 0}
.ku-wsb-things{margin-top:8px;border-top:1px solid var(--k-line);border-radius:0 0 8px 8px}
.ku-wsb-things+.ku-wsb-things{margin-top:0;border-top:0;border-radius:8px}
.ku-scenebar{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.ku-schip{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px 0 4px;border-radius:999px;border:1px solid var(--k-line);background:transparent;color:var(--k-text);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.ku-schip:hover{background:var(--k-inset)}
.ku-schip.on{border-color:var(--k-accent);background:var(--k-accent-soft);color:var(--k-accent)}
.ku-schip i{font-style:normal;font-size:11px;opacity:.8}
.ku-sdots{display:inline-flex}
.ku-sheld{display:inline-flex;align-items:center;gap:2px}
.ku-sheld svg{width:12px;height:12px}
.ku-sdots img,.ku-sblank{width:24px;height:24px;border-radius:50%;object-fit:cover;border:2px solid var(--k-panel);background:var(--k-inset);box-sizing:border-box}
.ku-sdots>*+*{margin-left:-8px}
.ku-sdots:empty{display:none}
.ku-wgal{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:10px}
.ku-looks{display:flex;gap:8px;flex-wrap:wrap}
.ku-look{display:inline-flex;align-items:center;gap:8px;padding:4px 12px 4px 4px;border-radius:12px;border:1px solid var(--k-line);background:var(--k-inset);color:var(--k-text);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.ku-look.on,.ku-look:hover{border-color:var(--k-accent-line)}
.ku-mini{display:flex;gap:2px}
.ku-mini img,.ku-mini span{width:20px;height:26px;border-radius:4px;object-fit:cover;background:var(--k-line)}
.ku-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(176px,1fr));gap:12px;border-radius:14px}
.ku-tiles.over{outline:2px dashed var(--k-accent);outline-offset:4px}
.ku-tile.picked{outline:2px solid var(--k-accent);outline-offset:-2px}
.ku-tick{position:absolute;top:6px;left:6px;z-index:2;width:22px;height:22px;display:grid;place-items:center;border-radius:6px;border:2px solid var(--k-accent);background:color-mix(in srgb,var(--k-panel) 80%,transparent);color:var(--k-accent);font-weight:700}
.ku-tile{position:relative;padding:0;border:1px solid var(--k-line);border-radius:13px;overflow:hidden;background:var(--k-inset);color:var(--k-text);font:inherit;text-align:left;display:flex;flex-direction:column;cursor:pointer;min-width:0}
.ku-tile:hover{border-color:var(--k-accent-line)}
.ku-tile.on{border-color:var(--k-accent);box-shadow:0 0 0 3px var(--k-accent-soft)}
.ku-pic{width:100%;aspect-ratio:3/4;object-fit:cover;display:block;background:var(--k-panel)}
.ku-nopic{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--k-muted);font-size:11px;border-bottom:1px dashed var(--k-line)}
.ku-nopic.big{width:100%;height:100%;font-size:13px}
.ku-cap{padding:6px 8px;font-size:11.5px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-sort{display:inline-flex;gap:6px;flex-wrap:wrap}
.ku-owner{position:absolute;top:6px;left:6px;max-width:calc(100% - 12px);padding:2px 8px;border-radius:20px;background:var(--k-panel);color:var(--k-text);font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ku-worn{position:absolute;top:6px;right:6px;max-width:calc(100% - 12px);padding:2px 8px;border-radius:20px;background:var(--k-panel);color:var(--k-text);font-size:10.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border:1px solid var(--k-accent-line)}
.ku-check{position:absolute;top:7px;left:7px;width:22px;height:22px;border-radius:7px;border:2px solid var(--k-text);background:var(--k-panel);display:grid;place-items:center;color:var(--k-accent)}
.ku-tile.on .ku-check{border-color:var(--k-accent)}
.ku-drop{border-style:dashed;align-items:center;justify-content:center;min-height:120px;color:var(--k-muted);font-weight:700;font-size:12px;text-align:center;padding:10px;width:100%}
.ku-part{display:flex;align-items:center;gap:10px;padding:6px;border-radius:11px;border:1px solid var(--k-line);background:var(--k-inset);min-width:0}
.ku-part img,.ku-part-blank{width:34px;height:44px;border-radius:7px;object-fit:cover;flex:0 0 auto;background:var(--k-line)}
.ku-part-text{display:flex;flex-direction:column;min-width:0;flex:1 1 auto}
.ku-part-text strong{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ku-line{margin:0;padding:9px 11px;border-radius:10px;border:1px dashed var(--k-line);color:var(--k-muted);line-height:1.45}
.ku-wear{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;border:1px solid var(--k-line);background:var(--k-inset)}
.ku-who{min-height:30px;padding:0 12px;border-radius:20px;border:1px solid var(--k-line);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.ku-who.on{border-color:var(--k-accent);background:var(--k-accent-soft);color:var(--k-accent)}
.ku-lkgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
.ku-lkcard{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--k-line);border-radius:14px;background:var(--k-inset);color:var(--k-text);font:inherit;text-align:left;cursor:pointer;min-width:0}
.ku-lkcard:hover{border-color:var(--k-accent-line)}
.ku-lkcard.on{border-color:var(--k-accent);box-shadow:0 0 0 3px var(--k-accent-soft)}
.ku-lkname{font-size:13.5px;font-weight:800;line-height:1.25;overflow-wrap:anywhere}
.ku-lkcollage{position:relative;display:grid;gap:3px;aspect-ratio:1;border-radius:10px;overflow:hidden;background:var(--k-panel)}
.ku-lkcollage.n0,.ku-lkcollage.n1{grid-template-columns:1fr}
.ku-lkcollage.n2{grid-template-columns:1fr 1fr}
.ku-lkcollage.n3,.ku-lkcollage.n4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.ku-lkcollage.n3>:first-child{grid-row:span 2}
.ku-lkcollage img,.ku-lkblank{width:100%;height:100%;min-height:0;object-fit:cover;display:flex;align-items:center;justify-content:center;background:var(--k-line);color:var(--k-muted)}
.ku-lkcollage .ku-lkblank .ku-ico{width:24px;height:24px}
.ku-lkmore{position:absolute;right:6px;bottom:6px;padding:2px 8px;border-radius:20px;background:var(--k-panel);color:var(--k-text);font-size:11.5px;font-weight:800}
.ku-lked{display:flex;flex-direction:column;gap:12px;padding:14px;border:1px solid var(--k-line);border-radius:16px;background:var(--k-panel)}
.ku-lkstick{position:sticky;top:0;z-index:3;display:flex;flex-direction:column;gap:10px;margin:-14px -14px 0;padding:14px;border-radius:16px 16px 0 0;background:var(--k-panel);border-bottom:1px solid var(--k-line)}
.ku-lkhead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ku-lkhead input{flex:1 1 220px;min-width:0}
.ku-lkboard{display:flex;flex-wrap:wrap;gap:10px;min-height:150px;padding:10px;border:1px dashed var(--k-line);border-radius:14px;background:var(--k-inset)}
.ku-lkempty{margin:auto;color:var(--k-muted);text-align:center}
.ku-lkpiece{position:relative;width:104px;display:flex;flex-direction:column;border:1px solid var(--k-line);border-radius:11px;overflow:hidden;background:var(--k-panel)}
.ku-lkpiece img,.ku-lkpiece .ku-lkblank{width:100%;aspect-ratio:3/4;object-fit:cover;display:flex}
.ku-lkpiece-cap{display:flex;flex-direction:column;gap:1px;padding:4px 6px 5px;font-size:11px;line-height:1.2;min-width:0}
.ku-lkpiece-cap strong{color:var(--k-accent);font-size:10.5px}
.ku-lkpiece-cap span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ku-lkpiece-x{position:absolute;top:4px;right:4px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:color-mix(in srgb,var(--k-panel) 80%,transparent);color:var(--k-text);cursor:pointer;opacity:0;transition:opacity .15s ease}
.ku-lkpiece-x .ku-ico{width:12px;height:12px}
.ku-lkpiece:hover .ku-lkpiece-x,.ku-lkpiece-x:focus-visible{opacity:1}
.ku-lkwear{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ku-lkwear select{flex:0 1 220px;width:auto}
.ku-lkfind .ku-search{flex:1 1 220px;max-width:340px}
.ku-lkcats{display:flex;gap:6px;flex-wrap:wrap}
.ku-lkcat{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--k-line);background:transparent;color:var(--k-muted);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.ku-lkcat i{font-style:normal;font-size:11px;opacity:.8}
.ku-lkcat:hover{color:var(--k-text);background:var(--k-inset)}
.ku-lkcat.on{border-color:var(--k-accent);background:var(--k-accent-soft);color:var(--k-accent)}
.ku-lkpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(176px,1fr));gap:12px}
.ku-wlayer{position:fixed;inset:0;z-index:2147483002;background:var(--k-backdrop);display:grid;place-items:center;padding:16px}
.ku-wcard{width:min(940px,100%);max-height:100%;display:flex;border:1px solid var(--k-line);border-radius:18px;background:var(--k-bg);box-shadow:0 30px 80px var(--k-shadow);overflow:hidden}
.ku-wview{flex:0 0 42%;position:relative;background:var(--k-inset);display:grid;place-items:center;min-height:360px}
.ku-wview img{width:100%;height:100%;max-height:80vh;object-fit:contain;display:block}
.ku-wview-tools{position:absolute;left:12px;right:12px;bottom:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ku-wform{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:12px;padding:18px 20px;overflow:auto}
.ku-wselects select{flex:1 1 120px;width:auto}
.ku-wfoot{margin-top:auto}
.ku-ask{padding:8px 10px;border:1px solid var(--k-accent-line);border-radius:10px}
.ku-worn-row{display:flex;flex-direction:column;gap:6px}
.ku-count,.ku-hint{margin:4px 0 0}
.ku-count.over{color:var(--k-accent)}
.ku-fit{gap:8px;padding:7px 10px;border-radius:10px;border:1px solid var(--k-line);margin:0}
.ku-fit.dropped{border-color:var(--k-accent-line);background:var(--k-accent-soft)}
.ku-flash{outline:2px solid var(--k-accent);outline-offset:4px;border-radius:10px}
@container (max-width:700px){.ku-wbody{flex-direction:column}.ku-wsec{width:100%;flex-direction:row;flex-wrap:wrap;position:static}}
@media (max-width:760px){.ku-wcard{flex-direction:column;overflow:auto}.ku-wview{flex-basis:auto;min-height:240px}}
`;
