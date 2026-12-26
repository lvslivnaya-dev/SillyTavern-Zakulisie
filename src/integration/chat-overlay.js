/**
 * Kulisy inside SillyTavern's own chat, outside the Studio:
 *   - the scene drawer above the message box: who is on stage, and the stage directions
 *     («пнуть» a character, a scene event). Opened, it stays open until its arrow is clicked;
 *   - a note under a reply where the chronicler found a leak, with its three answers;
 *   - a note under a reply where a character seems to die: mark it, or not;
 *   - a note under a reply where someone seems to learn a lorebook secret: mark it, or not;
 *   - a note under a reply where the chronicler thinks something is a secret: open the window to check it, or not.
 *
 * It lives in ST's DOM (not a shadow root), so it is styled by style.css with
 * ST theme variables only. All markup is built with textContent: names and
 * quotes come from the chat and are never parsed as HTML.
 */

const CHIPS_ID = 'ku-scene-chips';

/** Страницы шторки от других модулей (Закулисье): { id, icon, name, title, render(container) }. Плитки в рейке и страницы панели. */
export const extraPanes = new Map();
/** The buttons of the drawer that can be switched off in the settings (the scene's own is always there). */
export const DRAWER_TILES = [
  { id: 'scene', label: 'Новый кадр' }, { id: 'songs', label: 'Медиа' }, { id: 'state', label: 'Состояние' }, { id: 'wardrobe', label: 'Одежда' },
  { id: 'threads', label: 'Нити' }, { id: 'records', label: 'Между ними' }, { id: 'canon', label: 'Канон' },
  { id: 'trifles', label: 'Мелочи (кто где, дневник, локации, связи, слухи)' },
  { id: 'time', label: 'Время (календарь, женский календарь, погода)' },
  { id: 'quests', label: 'Квесты' }, { id: 'secrets', label: 'Секреты' }, { id: 'chronicle', label: 'Хроника' },
  { id: 'setup', label: 'Настройка (рассказчику, повторы, что уходит)' },
];
const TILE_OF_PANE = { 'wardrobe-persona': 'wardrobe', 'wardrobe-heroes': 'wardrobe', relgraph: 'trifles', diary: 'trifles', places: 'trifles', journey: 'trifles', rumors: 'trifles', note: 'setup', repeats: 'setup', sent: 'setup', weather: 'time', cycle: 'time' };
/** One button of the drawer with tabs inside: the pages it holds (the ones that are there) and the names of the tabs. */
const PANE_GROUPS = [
  { id: 'wardrobe', icon: '👗', name: 'Одежда', title: 'Гардеробная: во что одеты персона и герои и что можно надеть', members: { 'wardrobe-persona': 'Персона', 'wardrobe-heroes': 'Герои' } },
  { id: 'trifles', icon: '🧩', name: 'Мелочи', title: 'Мелочи: кто где и за кадром, рост, дневник, локации, связи, слухи', members: { trifles: 'Кто где', diary: 'Дневник', places: 'Локации', journey: 'Путь', relgraph: 'Связи', rumors: 'Слухи' } },
  { id: 'setup', icon: '⚙️', name: 'Настройка', title: 'Настройка чата, указание рассказчику, повторы и что уходит модели', members: { setup: 'Чат', note: 'Указание', repeats: 'Повторы', sent: 'Что уходит' } },
];
/** The pages of the drawer built into this file (the others come from other modules through extraPanes). */
const OWN_PAGES = new Set(['note', 'trifles', 'diary', 'setup', 'sent']);
/** The three pages that are not windows but drawers glued above the scene card at the left wall (2026-12-18): a new frame, between them, canon. */
const DOCK_PANES = ['scene', 'records', 'canon', 'dicebar'];
const DOCK_KEY = 'zakulisie-dock';
/** Связь с отрисовкой шторки: перерисовать и узнать, какая страница открыта. */
export const extraPaneHooks = { rerender: null, current: () => '', shows: null, show: null, where: null, placeNames: null };
/** The playlist of the media library, drawn under the songs on the tab «Медиа» of the drawer (index.js sets render and now). */
export const mediaSection = { render: null, now: () => '', suggest: null };
/** Under «Нити»: the agreements, what is still to echo and the first times (integration/overlay-ledger.js sets render). */
export const threadsSection = { render: null };
/** The guess about a trip from the last post (index.js sets suggest): { kind, key, text, quote } or null. */
export const journeySection = { suggest: null };

function extraPaneBody(item) {
  const box = node('div', 'pud-pane-host');
  try { item.render(box); } catch (error) { console.error('[Kulisy] Extra pane failed.', error); box.textContent = 'Не получилось показать страницу.'; }
  if (item.id !== 'threads' || !threadsSection.render) return box;
  // «Нити»: what the story remembers stands over the threads written there
  const page = node('div', 'ku-lg-threads');
  const own = node('div');
  try { threadsSection.render(own); } catch (error) { console.error('[Kulisy] The ledger of «Нити» failed.', error); }
  page.append(own, box);
  return page;
}
const STRIP_ID = 'ku-scene-strip';
const KIND_LABELS = { holiday: 'Праздник', birthday: 'День рождения', quest: 'Квест', sentimental: 'Сентиментальный день' };
/** The steps shown in the drawer's «Настройка» page (the full list is on the page «Настройка чата»). */
const BANNER_STEPS = new Set(['persona', 'characters', 'calendar', 'weather', 'wardrobe']);

const LEAK_CLASS = 'ku-leak';
const MOVES_CLASS = 'ku-scene-moves';
const STORY_CLASS = 'ku-story-note';
const TURN_CLASS = 'ku-turn';
const SLIP_CLASS = 'ku-slip';
const DEATH_CLASS = 'ku-death-note-chat';
const QUEST_HINT_CLASS = 'ku-quest-note-chat';
const MEDIA_OFFER_CLASS = 'ku-media-note-chat';
const JOURNEY_CLASS = 'ku-journey-note-chat';
const REVEAL_CLASS = 'ku-reveal-note';
const SECRET_HINT_CLASS = 'ku-secret-hint';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function actionButton(label, action, data, title) {
  const button = node('button', 'menu_button ku-leak-button', label);
  button.type = 'button';
  button.dataset.kuAction = action;
  for (const [key, value] of Object.entries(data)) button.dataset[key] = String(value);
  if (title) button.title = title;
  return button;
}

import { STORY_LIMITS } from '../core/story.js';
import { SWIPE_WISHES } from '../core/turn-extras.js';
import { PHASES as CYCLE_PHASES } from '../core/cycle.js';
import { WEATHER_KINDS, WEATHER_KIND_IDS } from '../core/weather.js';
import { EVENT_GENRES } from '../core/direction.js';
import { questFocus } from '../ui/wardrobe-focus.js';
import { PLAN_UNITS, PLAN_UNIT_IDS, plural } from '../core/event-plan.js';
import { attachTimeMask } from '../shared/time-mask.js';
import { customIcon, onCustomIcons } from '../shared/custom-icons.js';
import { timed } from './diagnostics.js';
import { createHud } from './overlay-hud.js';
import { mountStartNudge } from './start-nudge.js';

/** Her own picture of a slot (Закулисье → Оформление → Иконки), as a small <img>, or null when the slot keeps its usual glyph. */
function ownPicture(slot) {
  const data = slot ? customIcon('chat', slot) : '';
  if (!data) return null;
  const image = document.createElement('img');
  image.className = 'ku-own-ico';
  image.src = data;
  image.alt = '';
  image.draggable = false;
  return image;
}
/** The glyph at the head of a note under a reply: the Font Awesome one, or her own picture. */
function noteGlyph(slot, faClass) {
  return ownPicture(slot) ?? node('i', faClass);
}
/** The icon of a button of the drawer: the emoji, or her own picture. */
function tileGlyph(className, slot, fallback) {
  const holder = node('span', className);
  const picture = ownPicture(slot);
  if (picture) holder.append(picture); else holder.textContent = String(fallback ?? '');
  return holder;
}

const MODE_LABEL = { calm: 'Быт', fight: 'Бой', intim: 'Близость' };
const MODE_MARK = { calm: '☕', fight: '⚔', intim: '🔥' };
const MODE_HINT = {
  calm: 'Обычная сцена: быт и разговор',
  fight: 'Бой: модели уходят боевые разделы анкет',
  intim: 'Близость: модели уходят разделы анкет для интимных сцен',
};

/** The two lists of the «Рассказчику» tab: the pinned ones are open until folded, the saved ones are folded until opened. */
function noteIsOpen(ui, which) {
  return which === 'lib' ? ui.noteFold?.lib === true : ui.noteFold?.pins !== false;
}

function chipButton(text, action, data = {}, title = '', className = 'ku-dir-btn') {
  const button = node('button', className, text);
  button.type = 'button';
  button.dataset.kuAction = action;
  for (const [key, value] of Object.entries(data)) button.dataset[key] = String(value);
  if (title) button.title = title;
  return button;
}

/**
 * view = {
 *   chips: boolean,                       // the setting
 *   cast: [{ id, name, present, persona, silent, badges }],
 *   dice: { groups: [{ id, label, icon, multi, options: [{ id, text, custom }] }], picks: [{ group, id, text }], locked: [groupId], sent } | null,
 *   clock: { time: 'HH:MM', day, label },            // the story clock the «Время» panel edits
 *   weather: { kind, temp, source, badge } | null,   // the weather in force; the drawer shows it and sets it
 *   sceneMode: 'calm' | 'fight' | 'intim',   // the kind of scene (decides which lorebook sections go out)
 *   location: string, time: string, secrets: number, waitingReveals: number,
 *   director: { open, silenceAfter, hotkeys, canKick, favorites: [text],
 *               cues: [{ id, entityId, label, badge, used, wait }], others: [{ id, name }] },
 *   leaks: [{ messageIndex, entityId, eventId, name, eventText, quote, canSwipe }],
 * }
 * describe(id) → { persona, present, name, reactTargets: [{ id, name }],
 *                  lines: [{ targetId, targetName, factors: [{ label, text }] }],
 *                  secrets: [{ eventId, label, text }] }
 * eventIdeas() → [text]: today's calendar events, offered as ready scene events.
 */
export function mountChatOverlay({ onTemplates, onWhere, onConditionOff, onCycle, onHeight, onDiceRelease, onStage, onHeat, onQuestHint, onMediaOffer, onQuestStep, onSong, onQuestPush, onDiceRoll, onDiceToggle, onDiceLock, onDiceRole, onDiceAuto, onDiceAdd, onDiceSend, onDiceClear, onSetTime, onWeather, onSceneMode, onTogglePresent, onLeak, onSlip, onDeath, onJourney, onReveal, onSceneMove, onStory, onUndoChange, onFork, onWish, onIdea, onSecretHint, onOpenStudio, onOpenPersonas, onSetupOff, onNudgeOff, onCalendarSave, onCalendarRemove, onCalendarToday,
  onCue, onRemoveCue, onKickNow, onToggleOpen, onRoll, onSecret, onCastLook, onCompanion, onFavorite, onNotes, onPlan, describe, eventIdeas }) {
  // The panel's own state: what is selected and typed survives every re-render.
  const fresh = () => ({ diceWho: '', diceOpen: '', pop: '', popAt: null, popPane: '', stageNote: null, diceAdd: '', diceDraft: '', clock: null, selected: '', pane: '', wait: 0, draft: '', eventDraft: '', sceneDraft: '', noteDraft: '', noteEvery: 0, frameMore: false, noteFold: {}, noteEdit: null, planAmount: 1, planUnit: 'day', planWithin: false, planText: '', planGenre: '', wxFrom: 0, wxDays: 1, wxTemp: '', wxText: '', placeDraft: '', placeId: '', skip: 'none', sceneCast: [], songFind: '', calDay: '', calForm: null, story: false, steps: [''] });
  const ui = fresh();
  let lastView = null;
  let lastChatId = null; // a new chat opens with a clean drawer: no pane, no drafts, no selected hero of the old one
  let lastMenu = null;
  /** The chronicle window (the book) stays open until the book is pressed again; it is not a part of the menu that resets. */
  let bookOpen = false;
  /** Which drawers of the dock are rolled down; kept between visits (not reset with the menu). */
  const dockOpen = (() => {
    const open = { scene: false, records: false, canon: false, dicebar: false };
    try { Object.assign(open, JSON.parse(localStorage.getItem(DOCK_KEY) ?? '{}')); } catch { /* all drawers are rolled up */ }
    return open;
  })();
  const setDock = (id, value) => {
    // one drawer at a time: the dock must not outgrow the screen
    if (value) for (const other of DOCK_PANES) dockOpen[other] = false;
    dockOpen[id] = Boolean(value);
    try { localStorage.setItem(DOCK_KEY, JSON.stringify(dockOpen)); } catch { /* the taste is not worth an error */ }
  };
  let clickRect = null;
    const startNudge = mountStartNudge({ onOff: id => onNudgeOff?.({ id }) });
  const hud = createHud({
    onClosePopover: () => { if (!ui.pop) return; ui.pop = ''; ui.popPane = ''; ui.selected = ''; rerender(); },
    bind: node => { node.addEventListener('input', event => onInput(event)); node.addEventListener('keydown', event => onKey(event)); node.addEventListener('change', event => onChange(event)); },
  });

  // the frame of length stays as she set it, from story to story
  // «Три варианта» and the opened line of changes live through redraws
  const forks = { list: [], busy: false, error: '' };
  const changesOpen = new Set();
  // the wish typed for a swipe, and whose earlier thoughts are unfolded in the diary
  const wishBox = { open: false, text: '' };
  const diaryOpen = new Set();
  // The cards of the drawer: which are folded and in what order, her own taste, kept between visits (not reset with the menu).
  const LAYOUT_KEY = 'zakulisie-drawer-layout';
  const layout = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}');
      return { folded: new Set(Array.isArray(raw.folded) ? raw.folded.map(String) : []), order: raw.order && typeof raw.order === 'object' ? raw.order : {} };
    } catch { return { folded: new Set(), order: {} }; }
  })();
  const saveLayout = () => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ folded: [...layout.folded], order: layout.order })); } catch { /* the taste is not worth a failed redraw */ } };
  /** The movable cards of each page as they are shown now (top to bottom), so that «выше/ниже» knows the neighbours. */
  const arranged = new Map();
  /**
   * Cards of one page, each with a head: its name (a tap folds it) and the arrows. The pinned ones stay on top and do not move;
   * the rest follow the order she set. items: [{ id, card, title?, native? }].
   */
  const arrange = (pane, items, { pinned = [] } = {}) => {
    try {
      const saved = Array.isArray(layout.order[pane]) ? layout.order[pane] : [];
      const rank = item => { const at = saved.indexOf(item.id); return at < 0 ? 1e9 : at; };
      const top = pinned.map(id => items.find(item => item.id === id)).filter(Boolean);
      const rest = items.filter(item => !pinned.includes(item.id)).sort((left, right) => rank(left) - rank(right));
      arranged.set(pane, rest.map(item => item.id));
      const headOf = card => [...card.children].find(child => child.classList?.contains('ku-dir-card-head'));
      const decorate = (item, at, movable) => {
        const { card } = item;
        const key = `${pane}:${item.id}`;
        const old = headOf(card);
        const title = item.title ?? old?.textContent ?? '';
        const folded = layout.folded.has(key);
        const bar = node('div', 'ku-dir-card-head ku-card-bar');
        if (item.native) {
          // a card that already folds by itself (a <details>): only the arrows are added into its summary
          if (movable) for (const [sign, arrow, hint] of [[-1, '↑', 'Выше'], [1, '↓', 'Ниже']]) old?.append(chipButton(arrow, 'dir-card-move', { pane, id: item.id, dir: String(sign) }, hint, 'ku-dir-btn ku-card-move'));
          return card;
        }
        const toggle = chipButton(`${folded ? '▸' : '▾'} ${title}`, 'dir-card-fold', { key }, folded ? 'Развернуть' : 'Свернуть', 'ku-dir-btn ku-dir-fold ku-card-title');
        toggle.setAttribute('aria-expanded', String(!folded));
        bar.append(toggle);
        if (movable) {
          for (const [sign, arrow, hint, off] of [[-1, '↑', 'Поднять выше', at === 0], [1, '↓', 'Опустить ниже', at === rest.length - 1]]) {
            const button = chipButton(arrow, 'dir-card-move', { pane, id: item.id, dir: String(sign) }, hint, 'ku-dir-btn ku-card-move');
            if (off) button.setAttribute('disabled', '');
            bar.append(button);
          }
        }
        old?.remove();
        card.prepend(bar);
        if (folded) card.classList.add('ku-card-folded');
        return card;
      };
      return [...top.map(item => decorate(item, 0, false)), ...rest.map((item, at) => decorate(item, at, true))];
    } catch (error) {
      console.error('[Kulisy] Arranging the cards failed.', error);
      return items.map(item => item.card);
    }
  };
  // a story is allowed to run long from the start: the frame is on and goes up to 15 000 signs; it is changed here, in the same place
  const storyLength = { on: true, min: String(STORY_LIMITS.defaultMin), max: '15000' };
  const resetMenu = () => Object.assign(ui, fresh());
  /** Arm a cue; then (optionally) send right away, like «▶ Пнуть сейчас». */
  const arm = (cue, { now = false } = {}) => {
    Promise.resolve(onCue?.({ ...cue, wait: ui.wait })).then(ok => {
      if (ok === false) return;
      resetMenu();
      rerender();
      if (now) onKickNow?.(now === 'silent' ? { silent: true } : undefined);
    }).catch(error => console.error('[Kulisy] Cue failed.', error));
  };
  const sceneCue = () => {
    const place = ui.placeDraft.trim();
    const known = (lastView?.director?.places ?? []).find(item => item.id === ui.placeId);
    return {
      kind: 'scene', text: ui.sceneDraft.trim(), skip: ui.skip, castIds: [...ui.sceneCast],
      ...(known ? { placeId: known.id, place: place || known.name } : place ? { place } : {}),
    };
  };

  /**
   * «Новый кадр»: the one function that was «Сцена» and «Событие». A time jump, a place or a cast makes it a new scene;
   * without them it is an event in the scene that goes on (the text only, or nothing: the narrator invents it).
   */
  const frameCue = () => {
    const scene = sceneCue();
    if (ui.story) {
      return { ...scene, kind: 'story', steps: ui.steps.map(step => step.trim()).filter(Boolean), ...(storyLength.on ? { length: { min: storyLength.min, max: storyLength.max } } : {}) };
    }
    if (scene.skip !== 'none' || scene.place || scene.castIds.length) return scene;
    return { kind: 'event', ...(scene.text ? { text: scene.text } : {}) };
  };

  /** The drafts of the «Время» panel; they start from the clock and survive re-renders. */
  const clockDraft = () => {
    if (!ui.clock) {
      ui.clock = { time: lastView?.clock?.time ?? '', day: lastView?.clock?.day ? String(lastView.clock.day) : '', label: lastView?.clock?.label ?? '' };
      // what the draft started from: only the fields she changed are written (a stale day or time never overwrites the live clock)
      ui.clockBase = { ...ui.clock };
    }
    return ui.clock;
  };
  function saveClock() {
    const draft = clockDraft();
    ui.dayEdit = false;
    // a date typed by hand is saved after the time: it belongs to the day just written
    const typed = String(ui.calToday ?? '').trim();
    const date = typed && typed !== (lastView?.calendar?.todayIso ?? '') ? typed : '';
    const base = ui.clockBase ?? {};
    const changed = key => String(draft[key] ?? '').trim() !== String(base[key] ?? '').trim();
    const payload = {
      ...(changed('time') ? { time: draft.time.trim() } : {}),
      ...(changed('day') ? { day: draft.day.trim() } : {}),
      ...(!(lastView?.calendar || date) && changed('label') ? { label: draft.label.trim() } : {}),
    };
    return Promise.resolve(Object.keys(payload).length ? onSetTime?.(payload) : true)
      .then(async ok => {
        if (ok === false) return false;
        if (date) { await onCalendarToday?.({ date }); ui.calMonth = ''; }
        ui.calToday = undefined;
        ui.clock = null;
        rerender();
        return true;
      })
      .catch(error => { globalThis.toastr?.error?.(error?.message || String(error), 'Закулисье'); return false; });
  }
  const pickIso = ({ year, month }) => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
  /** The month the picker opens on: the one of today's date, else the first one of the story's year. */
  function pickStart() {
    const data = lastView?.datePick;
    const [year, month] = String(data?.todayIso ?? '').split('-').map(Number);
    return year ? { year, month } : { year: data?.year ?? 1, month: 1 };
  }
  /** «🎲»: a date, a time or both with the weather of that day; a date is drawn inside the year on the picker. */
  function drawRandom(what) {
    const data = lastView?.datePick;
    if (!data) return;
    const start = data.random(ui.pick?.year ?? pickStart().year);
    if (what !== 'date') clockDraft().time = start.time;
    if (what !== 'time') ui.calToday = start.date;
    ui.pick = null;
    // «всё»: the weather too, and the woman's calendar of a female persona (the tile is there only for her) gets a random day of the cycle
    // «D» and «T» only fill the fields: the roll may be thrown again and again, and the day changes when «Сохранить» is pressed
    if (what === 'date' || what === 'time') { rerender(); return; }
    const female = Boolean(lastView?.cycle);
    saveClock()
      .then(ok => (ok && what === 'all' ? Promise.resolve(onWeather?.({ random: true, from: 0, days: 1 })).then(() => (female ? onCycle?.({ op: 'random' }) : null)) : null))
      .then(() => rerender());
  }
  /** «+1 ч»: whole minutes forward; past midnight the day goes up too (when the day is known). */
  function shiftClock(minutes) {
    const draft = clockDraft();
    const match = /^(\d{1,2}):(\d{2})$/.exec(draft.time.trim());
    if (!match || !Number.isFinite(minutes)) return;
    const total = Number(match[1]) * 60 + Number(match[2]) + minutes;
    const days = Math.floor(total / 1440);
    const within = ((total % 1440) + 1440) % 1440;
    draft.time = `${String(Math.floor(within / 60)).padStart(2, '0')}:${String(within % 60).padStart(2, '0')}`;
    if (days && Number(draft.day) > 0) draft.day = String(Number(draft.day) + days);
    return saveClock();
  }
  /** «⏭ Таймскип»: the clock moves on and the narrator carries on at once, from the new moment (the clock's reminder goes with it). */
  function timeSkip(kind) {
    const draft = clockDraft();
    const match = /^(\d{1,2}):(\d{2})$/.exec(draft.time.trim());
    if (!match || !(Number(draft.day) > 0)) {
      globalThis.toastr?.warning?.('Сначала поставьте день и время истории и нажмите «Сохранить».', 'Таймскип');
      return;
    }
    const now = Number(match[1]) * 60 + Number(match[2]);
    const until = target => ((target - now) % 1440 + 1440) % 1440 || 1440;
    const minutes = { hour: 60, evening: until(18 * 60), morning: until(8 * 60), day: 1440 }[kind];
    if (!minutes) return;
    const skip = { hour: 'hour', evening: 'evening', morning: 'nextday', day: 'nextday' }[kind];
    const moved = new Date(0, 0, 0, 0, now + minutes);
    const at = `${String(moved.getHours()).padStart(2, '0')}:${String(moved.getMinutes()).padStart(2, '0')}`;
    // the clock moves, then a scene cue (the strongest thing the narrator gets) orders the new moment, and the narrator carries on at once
    Promise.resolve(shiftClock(minutes)).then(ok => {
      if (ok) arm({ kind: 'scene', skip, text: `TIME SKIP: the story clock now reads ${at}. Everything that happened between is over and done: open the scene at ${at}, not a minute before`, castIds: [] }, { now: 'silent' });
    });
  }

  /** The weather the user picked goes onto the chosen days (from today by default, one day); the typed temperature and words go with it. */
  function applyWeather(kind) {
    const temp = ui.wxTemp.trim();
    const single = ui.wxFrom === 0 && ui.wxDays === 1;
    Promise.resolve(onWeather?.({ kind, temp: temp === '' || !Number.isFinite(Number(temp)) ? '' : Number(temp), text: ui.wxText.trim(), lock: single && lastView?.weather?.source === 'lock', from: ui.wxFrom, days: ui.wxDays }))
      .then(() => { ui.wxTemp = ''; ui.wxText = ''; ui.wxFrom = 0; ui.wxDays = 1; rerender(); });
  }

  const isOpen = () => Boolean(lastView?.director?.open);
  /** Unfold or fold the drawer. */
  function openSide(side, open) { onToggleOpen?.(open, side); }
  function directorAction(action, data) {
    switch (action) {
      case 'dir-weather': applyWeather(data.kind); return true;
      case 'dir-wx-apply': if (lastView?.weather?.kind) applyWeather(lastView.weather.kind); return true;
      case 'dir-wx-from': ui.wxFrom = Math.max(0, Math.round(Number(data.from)) || 0); rerender(); return true;
      case 'dir-wx-days': ui.wxDays = Math.max(1, Math.round(Number(data.days)) || 1); rerender(); return true;
      case 'dir-wx-random': Promise.resolve(onWeather?.({ random: true, from: ui.wxFrom, days: ui.wxDays })).then(() => rerender()); return true;
      case 'dir-weather-alerts': Promise.resolve(onWeather?.({ alerts: lastView?.weatherAlerts === false })).then(() => rerender()); return true;
      case 'dir-weather-clear': Promise.resolve(onWeather?.({ clear: true, from: ui.wxFrom, days: ui.wxDays })).then(() => { ui.wxFrom = 0; ui.wxDays = 1; rerender(); }); return true;
      case 'dir-weather-lock': Promise.resolve(onWeather?.({ kind: lastView?.weather?.kind, temp: lastView?.weather?.temp, lock: lastView?.weather?.source !== 'lock' })).then(() => rerender()); return true;
      case 'dir-dice-roll': Promise.resolve(onDiceRoll?.({ only: data.group || '' })).then(() => rerender()); return true;
      case 'dir-dice-pick': Promise.resolve(onDiceToggle?.({ group: data.group, option: data.option, ...(data.who ? { who: data.who } : {}) })).then(() => rerender()); return true;
      case 'dir-dice-lock': Promise.resolve(onDiceLock?.({ group: data.group })).then(() => rerender()); return true;
      case 'dir-dice-role': Promise.resolve(onDiceRole?.({ id: data.id })).then(() => rerender()); return true;
      case 'dir-dice-auto': Promise.resolve(onDiceAuto?.()).then(() => rerender()); return true;
      case 'dir-dice-who': ui.diceWho = data.id || ''; rerender(); return true;
      case 'dir-dice-fold': ui.diceOpen = ui.diceOpen === data.group ? '' : data.group; rerender(); return true;
      case 'dir-heat': {
        const payload = data.value !== undefined ? { value: Number(data.value) } : { delta: Number(data.delta) };
        Promise.resolve(onHeat?.(payload)).then(() => rerender());
        return true;
      }
      case 'dir-where-edit': {
        const line = [...(lastView?.positions ?? []), ...(lastView?.offstage ?? [])].find(item => item.entityId === data.entityId);
        ui.whereEdit = `${data.kind}:${data.entityId}`;
        ui.whereDraft = line?.text ?? '';
        rerender();
        return true;
      }
      case 'dir-where-cancel': ui.whereEdit = ''; ui.whereDraft = ''; rerender(); return true;
      case 'dir-where-save': saveWhere(); return true;
      case 'dir-condition-off': Promise.resolve(onConditionOff?.({ entityId: data.entityId, conditionId: data.conditionId })).then(() => rerender()); return true;
      case 'dir-dice-release': Promise.resolve(onDiceRelease?.({ group: data.group, option: data.option })).then(() => rerender()); return true;
      case 'dir-stage-note': {
        const text = (ui.stageNote ?? lastView?.dice?.stage?.note ?? '').trim();
        Promise.resolve(onStage?.({ note: text })).then(() => { ui.stageNote = null; rerender(); });
        return true;
      }
      case 'dir-stage': Promise.resolve(onStage?.({ stage: data.stage })).then(() => rerender()); return true;
      case 'dir-stage-step': Promise.resolve(onStage?.({ delta: Number(data.delta) })).then(() => rerender()); return true;
      case 'dir-stage-lock': Promise.resolve(onStage?.({ lock: !lastView?.dice?.stage?.lock })).then(() => rerender()); return true;
      case 'dir-stage-clear': Promise.resolve(onStage?.({ clear: true })).then(() => rerender()); return true;
      case 'dir-heat-lock': Promise.resolve(onHeat?.({ lock: !lastView?.heat?.lock })).then(() => rerender()); return true;
      case 'dir-heat-clear': Promise.resolve(onHeat?.({ clear: true })).then(() => rerender()); return true;
      case 'dir-quest-step': Promise.resolve(onQuestStep?.({ questId: data.questId, stepId: data.stepId, done: data.done !== 'false' })).then(() => rerender()); return true;
      case 'dir-song-fav': Promise.resolve(onSong?.({ op: 'favorite', songId: data.songId })).then(() => rerender()); return true;
      case 'dir-song-pin': Promise.resolve(onSong?.({ op: 'pin', songId: data.songId, mode: data.mode || 'sound', singerId: data.singerId || '' })).then(() => rerender()); return true;
      case 'dir-song-unpin': Promise.resolve(onSong?.({ op: 'unpin', songId: data.songId })).then(() => rerender()); return true;
      case 'dir-song-mute': Promise.resolve(onSong?.({ op: 'mute', songId: data.songId })).then(() => rerender()); return true;
      case 'dir-song-unmute': Promise.resolve(onSong?.({ op: 'unmute', songId: data.songId })).then(() => rerender()); return true;
      case 'dir-quest-push': Promise.resolve(onQuestPush?.({ questId: data.questId })).then(() => rerender()); return true;
      case 'dir-quest-new': questFocus.fresh = { push: data.push === 'yes' }; onOpenStudio?.('quests'); return true;
      case 'dir-dice-send': Promise.resolve(onDiceSend?.()).then(() => rerender()); return true;
      case 'dir-dice-templates': onTemplates?.('dice'); return true;
      case 'dir-dice-clear': Promise.resolve(onDiceClear?.()).then(() => rerender()); return true;
      case 'dir-dice-add-open': ui.diceAdd = ui.diceAdd === data.group ? '' : data.group; ui.diceDraft = ''; rerender(); return true;
      case 'dir-dice-add-save': {
        const text = ui.diceDraft.trim();
        if (!text) return true;
        const group = ui.diceAdd;
        Promise.resolve(onDiceAdd?.({ group, text })).then(() => { ui.diceAdd = ''; ui.diceDraft = ''; rerender(); });
        return true;
      }
      case 'dir-clock-save': saveClock(); return true;
      case 'dir-clock-shift': shiftClock(Number(data.minutes)); return true;
      case 'dir-timeskip': timeSkip(data.kind); return true;
      case 'dir-mode': Promise.resolve(onSceneMode?.(data.mode)).then(() => rerender()); return true;
      case 'dir-roll': onRoll?.('left', data.rolled === 'true'); return true;
      case 'dir-secret': {
        const payload = { op: data.op, kind: data.kind, eventId: data.eventId, entityId: data.entityId, entryId: data.entryId, sectionId: data.sectionId, name: data.name, on: data.on === 'true' };
        Promise.resolve(onSecret?.(payload)).then(() => rerender()).catch(error => console.error('[Kulisy] The secret was not changed.', error));
        return true;
      }
      case 'dir-toggle': {
        openSide('left', !isOpen());
        return true;
      }
      case 'dir-castlook': onCastLook?.(lastView?.castLook === 'icons' ? 'list' : 'icons'); return true;
      case 'dir-companion': onCompanion?.(data.entryId); return true;
      case 'dir-select':
        if (ui.selected === data.entityId && ui.pop === 'hero') resetMenu();
        else Object.assign(ui, { selected: data.entityId, pop: 'hero', popPane: '', draft: '', popAt: ui.popAt && ui.pop ? ui.popAt : { x: clickRect?.left ?? 80, y: (clickRect?.bottom ?? 80) + 4 } });
        rerender();
        return true;
      case 'dir-pop-others':
        if (ui.pop === 'others') resetMenu(); else Object.assign(ui, { selected: '', pop: 'others', popPane: '', popAt: { x: clickRect?.left ?? 80, y: (clickRect?.bottom ?? 80) + 4 } });
        rerender();
        return true;
      case 'dir-book': bookOpen = !bookOpen; rerender(); return true;
      case 'dir-pane': {
        // the sub-pages of a hero's menu live in the popover, not in the drawer
        if (ui.pop === 'hero' && ui.selected && ['react', 'custom', 'factor', 'secret'].includes(data.pane)) { ui.popPane = ui.popPane === data.pane ? '' : data.pane; rerender(); return true; }
        // a new frame, between them and canon are drawers of the dock: the press rolls the drawer down or up
        if (DOCK_PANES.includes(data.pane)) { setDock(data.pane, !dockOpen[data.pane]); rerender(); return true; }
        const side = 'left';
        const open = isOpen();
        {
          // The tab that is already on: a second press folds the panel back into the rail.
          // «+ Позвать» is a part of «Сцена»: its second press only closes the list of those to call.
          if (open && !ui.selected && data.pane === 'others' && ui.pane === 'others') { ui.pane = 'who'; rerender(); return true; }
          if (open && !ui.selected && (ui.pane || 'who') === data.pane) { openSide(side, false); return true; }
          ui.pane = data.pane;
          // the sub-pages of a hero's menu keep the hero; every other page of the drawer leaves him
          if (!['react', 'custom', 'factor', 'secret'].includes(data.pane)) { ui.selected = ''; ui.pop = ''; ui.popPane = ''; }
          if (data.pane === 'time') ui.clock = null;
        }
        if (!open) openSide(side, true);
        rerender();
        return true;
      }
      case 'dir-media-tab': ui.mediaTab = data.tab; rerender(); return true;
      case 'dir-tab': ui.pane = data.pane; ui.selected = ''; rerender(); return true;
      case 'dir-wait': ui.wait = Number(data.wait) || 0; rerender(); return true;
      case 'dir-cue': {
        const cue = { kind: data.kind, entityId: ui.selected };
        if (data.target) cue.targetId = data.target;
        if (data.kind === 'factor') {
          const factor = lastMenu?.lines?.[Number(data.line)]?.factors?.[Number(data.index)];
          if (!factor) return true;
          const line = lastMenu.lines[Number(data.line)];
          Object.assign(cue, { targetId: line.targetId, text: factor.text, label: factor.label });
          if (line.side === 'out') cue.side = 'out';
        }
        if (data.kind === 'secret') {
          const secret = lastMenu?.secrets?.[Number(data.index)];
          if (!secret) return true;
          Object.assign(cue, { eventId: secret.eventId, text: secret.text, label: secret.label });
        }
        if (data.kind === 'event') { delete cue.entityId; if (data.text) cue.text = data.text; if (data.genre) cue.genre = data.genre; }
        arm(cue);
        return true;
      }
      case 'dir-custom': {
        const text = (data.text ?? ui.draft).trim();
        if (text) arm({ kind: 'custom', entityId: ui.selected, text });
        return true;
      }
      case 'dir-frame': {
        if (ui.skip === 'plan') {
          Promise.resolve(onPlan?.({ action: 'add', text: ui.sceneDraft.trim(), genre: ui.planGenre, amount: ui.planAmount, unit: ui.planUnit, within: ui.planWithin })).then(ok => { if (ok) { ui.sceneDraft = ''; ui.planGenre = ''; rerender(); } });
        } else arm(frameCue(), { now: data.now === 'true' });
        return true;
      }
      case 'dir-skip': ui.skip = data.skip; rerender(); return true;
      case 'dir-story': ui.story = data.story === 'true'; if (ui.story && ui.skip === 'plan') ui.skip = 'none'; rerender(); return true;
      case 'dir-step-add': ui.steps = [...ui.steps, '']; rerender(); return true;
      case 'dir-step-del': ui.steps = ui.steps.filter((_, index) => index !== Number(data.index)); if (!ui.steps.length) ui.steps = ['']; rerender(); return true;
      case 'dir-fork': {
        if (forks.busy) return true;
        Object.assign(forks, { busy: true, error: '', list: [] });
        rerender();
        Promise.resolve(onFork?.(ui.sceneDraft.trim()))
          .then(list => { forks.list = list ?? []; }, error => { forks.error = String(error?.message ?? error); })
          .finally(() => { forks.busy = false; rerender(); });
        return true;
      }
      case 'dir-fork-pick': {
        const option = forks.list[Number(data.index)];
        if (!option) return true;
        ui.sceneDraft = option.text;
        if (ui.story) ui.steps = option.steps.length ? [...option.steps] : [''];
        forks.list = [];
        rerender();
        return true;
      }
      case 'dir-fork-close': forks.list = []; forks.error = ''; rerender(); return true;
      case 'dir-card-fold': { const key = String(data.key); if (!layout.folded.delete(key)) layout.folded.add(key); saveLayout(); rerender(); return true; }
      case 'dir-card-move': {
        const ids = [...(arranged.get(data.pane) ?? [])];
        const at = ids.indexOf(data.id);
        const to = at + Number(data.dir);
        if (at < 0 || to < 0 || to >= ids.length) return true;
        [ids[at], ids[to]] = [ids[to], ids[at]];
        layout.order[data.pane] = ids;
        saveLayout();
        rerender();
        return true;
      }
      case 'dir-diary-open': if (!diaryOpen.delete(data.entityId)) diaryOpen.add(data.entityId); rerender(); return true;
      case 'dir-story-length': storyLength.on = !storyLength.on; rerender(); return true;
      // Carry on without a post: what is written in the frame goes with it; an empty frame just continues the story.
      case 'dir-silent': {
        const filled = ui.story || ui.sceneDraft.trim() || ui.skip !== 'none' || ui.placeDraft.trim() || ui.placeId || ui.sceneCast.length;
        if (filled && ui.skip !== 'plan') arm(frameCue(), { now: 'silent' });
        else onKickNow?.({ silent: true });
        return true;
      }
      case 'dir-cycle': {
        const op = { op: data.op, ...(data.safe ? { safe: data.safe === 'true' } : {}), ...(data.id ? { id: data.id } : {}), ...(data.send ? { send: data.send === 'true' } : {}), ...(data.value ? { value: data.value } : {}), ...(data.op === 'act' ? { partner: ui.cyclePartner ?? '' } : {}), ...(data.op === 'birth' || data.op === 'child-add' ? { name: ui.childName ?? '', sex: ui.childSex ?? '', years: ui.childYears ?? '' } : {}) };
        if (data.op === 'birth' || data.op === 'child-add') { ui.childName = ''; ui.childYears = ''; }
        Promise.resolve(onCycle?.(op)).then(() => rerender());
        return true;
      }
      case 'dir-height-all': ui.heightAll = data.all === 'true'; rerender(); return true;
      case 'dir-height-send': Promise.resolve(onHeight?.({ send: data.send === 'true' })).then(() => rerender()); return true;
      case 'dir-height-reset': delete ui.heightDraft?.[data.entityId]; Promise.resolve(onHeight?.({ entityId: data.entityId, cm: '' })).then(() => rerender()); return true;
      case 'dir-cast': {
        const id = data.entityId;
        ui.sceneCast = ui.sceneCast.includes(id) ? ui.sceneCast.filter(item => item !== id) : [...ui.sceneCast, id];
        rerender();
        return true;
      }
      case 'dir-cal-day': { ui.calDay = ui.calDay === data.iso ? '' : data.iso; ui.calForm = null; rerender(); return true; }
      case 'dir-month': {
        const [year, month] = String(data.from).split('-').map(Number);
        if (year && month) {
          const total = year * 12 + month - 1 + Number(data.step);
          ui[data.which] = `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}-01`;
          rerender();
        }
        return true;
      }
      case 'dir-cycle-date': { ui.cycleDate = ui.cycleDate === data.iso ? '' : data.iso; rerender(); return true; }
      case 'dir-pick-open': ui.pick = ui.pick ? null : pickStart(); rerender(); return true;
      case 'dir-pick-step': {
        const count = lastView?.datePick?.months?.length;
        if (!ui.pick || !count) return true;
        let { year, month } = ui.pick;
        month += Number(data.step) || 0;
        if (month < 1) { month = count; year -= 1; }
        if (month > count) { month = 1; year += 1; }
        ui.pick = { year: Math.max(1, Math.min(9999, year)), month };
        rerender();
        return true;
      }
      case 'dir-pick-day': ui.calToday = data.iso; ui.pick = null; rerender(); return true; // a day chosen on the little calendar waits for «Сохранить»
      case 'dir-random': drawRandom(data.what); return true;
      case 'dir-cal-new': { ui.calForm = { title: '', date: ui.calDay || lastView?.calendar?.todayIso || '', kind: '', intensity: 2, time: '', repeat: 'none' }; rerender(); return true; }
      case 'dir-cal-edit': {
        const shown = (ui.calMonth && lastView?.calendar?.monthOf?.(ui.calMonth)) || lastView?.calendar?.month;
        const found = (shown?.days?.[ui.calDay] ?? lastView?.calendar?.days?.[ui.calDay] ?? []).find(item => item.id === data.id);
        if (found) { ui.calForm = { ...found }; rerender(); }
        return true;
      }
      case 'dir-cal-cancel': { ui.calForm = null; rerender(); return true; }
      case 'dir-cal-save': {
        const form = ui.calForm;
        if (!form || !String(form.title ?? '').trim()) return true;
        Promise.resolve(onCalendarSave?.({ ...form, title: form.title.trim(), date: form.date || ui.calDay })).then(() => { ui.calForm = null; rerender(); }).catch(error => globalThis.toastr?.error?.(error?.message || String(error), 'Закулисье'));
        return true;
      }
      case 'dir-cal-del': Promise.resolve(onCalendarRemove?.({ id: data.id })).then(() => rerender()); return true;
      case 'dir-note': {
        const text = ui.noteDraft.trim();
        if (text) arm({ kind: 'note', text });
        return true;
      }
      case 'dir-note-save': { const text = ui.noteDraft.trim(); if (text) Promise.resolve(onNotes?.({ action: 'save', text, every: ui.noteEvery })).then(ok => { if (ok) { ui.noteDraft = ''; rerender(); } }); return true; }
      case 'dir-note-pin-all': { const text = ui.noteDraft.trim(); if (text) Promise.resolve(onNotes?.({ action: 'pin-all', text, every: ui.noteEvery })).then(ok => { if (ok) { ui.noteDraft = ''; rerender(); } }); return true; }
      case 'dir-note-pin-all-saved': Promise.resolve(onNotes?.({ action: 'pin-all-saved', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-unpin-all': Promise.resolve(onNotes?.({ action: 'unpin-all', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-fold': ui.noteFold = { ...ui.noteFold, [data.which]: !noteIsOpen(ui, data.which) }; rerender(); return true;
      case 'dir-note-pin': { const text = ui.noteDraft.trim(); if (text) Promise.resolve(onNotes?.({ action: 'pin', text, every: ui.noteEvery })).then(ok => { if (ok) { ui.noteDraft = ''; rerender(); } }); return true; }
      case 'dir-note-send': Promise.resolve(onNotes?.({ action: 'send', id: data.id, wait: ui.wait })).then(() => rerender()); return true;
      case 'dir-note-pin-saved': Promise.resolve(onNotes?.({ action: 'pin-saved', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-unpin': Promise.resolve(onNotes?.({ action: 'unpin', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-del': Promise.resolve(onNotes?.({ action: 'delete', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-edit': ui.noteEdit = { scope: data.scope, id: data.id, text: data.text ?? '', every: Math.max(0, Math.round(Number(data.every)) || 0) }; rerender(); return true;
      case 'dir-note-edit-cancel': ui.noteEdit = null; rerender(); return true;
      case 'dir-note-edit-save': {
        const edit = ui.noteEdit;
        if (!edit || !edit.text.trim()) return true;
        Promise.resolve(onNotes?.({ action: 'edit', scope: edit.scope, id: edit.id, text: edit.text.trim(), every: edit.every })).then(ok => { if (ok) { ui.noteEdit = null; rerender(); } });
        return true;
      }
      case 'dir-plan-when': ui.planWithin = data.within === 'true'; rerender(); return true;
      case 'dir-plan-genre': ui.planGenre = ui.planGenre === data.genre ? '' : data.genre; rerender(); return true;
      case 'dir-plan-del': Promise.resolve(onPlan?.({ action: 'remove', id: data.id })).then(() => rerender()); return true;
      case 'dir-note-load': ui.noteDraft = data.text ?? ''; ui.noteEvery = Math.max(0, Math.round(Number(data.every)) || 0); rerender(); return true;
      case 'dir-fav-save': if (ui.draft.trim()) onFavorite?.(ui.draft.trim(), true); return true;
      case 'dir-fav-del': onFavorite?.(data.text, false); return true;
      case 'dir-remove': onRemoveCue?.(data.cueId); return true;
      // A frame that waits for the next post goes back into the form: edit it, then send it again the way you like.
      case 'dir-cue-edit': {
        const cue = (lastView?.director?.cues ?? []).find(item => item.id === data.cueId);
        const frame = cue?.frame;
        if (!frame) return true;
        Promise.resolve(onRemoveCue?.(cue.id)).catch(() => {});
        Object.assign(ui, {
          sceneDraft: frame.text, story: cue.kind === 'story', steps: frame.steps.length ? [...frame.steps] : [''], skip: frame.skip,
          sceneCast: [...frame.castIds], placeDraft: frame.place, placeId: frame.placeId, wait: cue.wait ?? 0, selected: '', frameMore: true,
        });
        if (frame.length) Object.assign(storyLength, { on: true, min: String(frame.length.min), max: String(frame.length.max) });
        setDock('scene', true);
        rerender();
        return true;
      }
      case 'dir-kick': onKickNow?.(); return true;
      default: return false;
    }
  }

  const onClick = event => {
    const target = event.target instanceof Element ? event.target.closest('[data-ku-action]') : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    clickRect = target.getBoundingClientRect();
    const { kuAction: action, entityId, eventId, messageIndex, slipIndex } = target.dataset;
    try {
      if (action.startsWith('dir-')) directorAction(action, target.dataset);
      else if (action === 'present') onTogglePresent(entityId, target.dataset.present !== 'true');
      else if (action === 'studio') onOpenStudio?.(target.dataset.tab);
      else if (action === 'open-personas') onOpenPersonas?.(target.dataset.avatar ?? '');
      else if (action === 'wish-send') onWish?.({ messageIndex: Number(messageIndex), wish: target.dataset.wish });
      else if (action === 'wish-own') { if (wishBox.text.trim()) onWish?.({ messageIndex: Number(messageIndex), wish: wishBox.text.trim() }); }
      else if (action.startsWith('idea-')) onIdea?.(action.slice(5), { messageIndex: Number(messageIndex) });
      else if (action === 'turn-undo') onUndoChange?.({ messageIndex: Number(messageIndex), operationId: eventId });
      else if (action.startsWith('story-')) onStory?.(action.slice(6), { messageIndex: Number(messageIndex) });
      else if (action.startsWith('moves-')) onSceneMove?.(action.slice(6), { messageIndex: Number(messageIndex), entityId });
      else if (action.startsWith('reveal-')) onReveal?.(action.slice(7), { messageIndex: Number(messageIndex), entityId, eventId });
      else if (action.startsWith('secret-')) onSecretHint?.(action.slice(7), { messageIndex: Number(messageIndex), eventId });
      else if (action.startsWith('media-')) onMediaOffer?.(action.slice(6), { id: target.dataset.mediaId });
      else if (action.startsWith('quest-')) onQuestHint?.(action.slice(6), { messageIndex: Number(messageIndex), hintId: target.dataset.hintId });
      else if (action.startsWith('death-')) onDeath?.(action.slice(6), { messageIndex: Number(messageIndex), entityId });
      else if (action.startsWith('journey-')) onJourney?.(action.slice(8), { key: target.dataset.key });
      else if (action.startsWith('slip-')) onSlip?.(action.slice(5), { messageIndex: Number(messageIndex), slipIndex: Number(slipIndex) });
      else onLeak(action, { messageIndex: Number(messageIndex), entityId, eventId });
    } catch (error) {
      console.error('[Kulisy] Chat overlay action failed.', error);
    }
  };
  document.addEventListener('click', onClick, true);
  /** The right button on a hero's face or on the heat scale opens its menu next to the pointer. */
  const onContext = event => {
    const target = event.target instanceof Element ? event.target.closest('[data-ku-menu]') : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const [kind, id = ''] = String(target.dataset.kuMenu).split(':');
    ui.popAt = { x: event.clientX + 4, y: event.clientY + 4 };
    if (kind === 'hero' && id) Object.assign(ui, { selected: id, pop: 'hero', popPane: '', draft: '' });
    else if (kind === 'heat') Object.assign(ui, { selected: '', pop: 'heat', popPane: '' });
    else return;
    rerender();
  };
  document.addEventListener('contextmenu', onContext, true);

  // Typing in the panel's fields: kept in ui, Enter sends.
  const onInput = event => {
    const field = event.target?.dataset?.kuField;
    if (field === 'custom') ui.draft = event.target.value;
    if (field === 'scene') ui.sceneDraft = event.target.value;
    if (field?.startsWith('step-')) ui.steps[Number(field.slice(5))] = event.target.value;
    if (field === 'story-min') storyLength.min = event.target.value;
    if (field === 'story-max') storyLength.max = event.target.value;
    if (field === 'note') ui.noteDraft = event.target.value;
    if (field === 'note-edit' && ui.noteEdit) ui.noteEdit.text = event.target.value;
    if (field === 'note-edit-every' && ui.noteEdit) ui.noteEdit.every = Math.max(0, Math.min(99, Math.round(Number(event.target.value)) || 0));
    if (field === 'cycle-partner') ui.cyclePartner = event.target.value;
    if (field === 'cycle-childname') ui.childName = event.target.value;
    if (field === 'cycle-childsex') ui.childSex = event.target.value;
    if (field === 'cycle-childyears') ui.childYears = event.target.value;
    if (field?.startsWith('height-')) ui.heightDraft = { ...ui.heightDraft, [field.slice(7)]: event.target.value };
    if (field === 'plan-amount') ui.planAmount = Math.max(1, Math.min(99, Math.round(Number(event.target.value)) || 1));
    if (field === 'plan-unit' && PLAN_UNIT_IDS.includes(event.target.value)) { ui.planUnit = event.target.value; rerender(); }
    if (field === 'wx-temp') ui.wxTemp = event.target.value;
    if (field === 'wx-text') ui.wxText = event.target.value;
    if (field === 'note-every') ui.noteEvery = Math.max(0, Math.min(99, Math.round(Number(event.target.value)) || 0));
    if (field === 'place') ui.placeDraft = event.target.value;
    if (field === 'where-edit') ui.whereDraft = event.target.value;
    if (field === 'song-find') {
      ui.songFind = event.target.value;
      ui.mediaTab = 'songs';
      rerender();
      const again = event.target.ownerDocument?.querySelector?.('[data-ku-field="song-find"]');
      if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch { /* not a text field */ } }
    }
    if (field === 'dice-add') ui.diceDraft = event.target.value;
    if (field === 'stage-note') ui.stageNote = event.target.value;
    if (field === 'cal-title' && ui.calForm) ui.calForm.title = event.target.value;
    if (field === 'cal-time' && ui.calForm) ui.calForm.time = event.target.value;
    if (field === 'cal-date' && ui.calForm) ui.calForm.date = event.target.value;
    if (field === 'cal-today') ui.calToday = event.target.value;
    if (field === 'cal-kind' && ui.calForm) ui.calForm.kind = event.target.value;
    if (field === 'cal-intensity' && ui.calForm) ui.calForm.intensity = Number(event.target.value) || 2;
    if (field === 'clock-time') clockDraft().time = event.target.value;
    if (field === 'clock-day') clockDraft().day = event.target.value;
    if (field === 'clock-label') clockDraft().label = event.target.value;
    if (field === 'place-id') {
      ui.placeId = event.target.value;
      const place = (lastView?.director?.places ?? []).find(item => item.id === ui.placeId);
      ui.placeDraft = place ? place.name : '';
      rerender();
    }
  };
  // Enter sends from one-line fields; the scene's text is a textarea, Enter there is a new line.
  const ENTER_ACTIONS = { 'where-edit': 'dir-where-save', custom: 'dir-custom', scene: 'dir-frame', note: 'dir-note', 'note-edit': 'dir-note-edit-save', 'note-edit-every': 'dir-note-edit-save', 'wx-text': 'dir-wx-apply', 'wx-temp': 'dir-wx-apply', 'dice-add': 'dir-dice-add-save', 'stage-note': 'dir-stage-note', 'clock-time': 'dir-clock-save', 'clock-day': 'dir-clock-save', 'clock-label': 'dir-clock-save', 'cal-today': 'dir-clock-save', 'cal-title': 'dir-cal-save' };
  /** «Кто где»: the line corrected by hand replaces the chronicler's one (an empty line removes it). */
  function saveWhere() {
    const [kind, ...rest] = String(ui.whereEdit ?? '').split(':');
    const entityId = rest.join(':');
    if (!kind || !entityId) return;
    const text = ui.whereDraft ?? '';
    ui.whereEdit = '';
    ui.whereDraft = '';
    Promise.resolve(onWhere?.({ kind, entityId, text })).then(() => rerender()).catch(error => console.error('[Kulisy] Whereabouts save failed.', error));
  }
  /** A height typed by hand is saved on Enter or when the field is left. */
  function saveHeight(entityId) {
    const value = ui.heightDraft?.[entityId];
    if (value === undefined) return;
    delete ui.heightDraft[entityId];
    Promise.resolve(onHeight?.({ entityId, cm: value })).then(() => rerender()).catch(error => console.error('[Kulisy] Height save failed.', error));
  }
  const onChange = event => {
    const field = event.target?.dataset?.kuField;
    if (field?.startsWith('height-')) saveHeight(field.slice(7));
    if (field === 'wx-climate') { Promise.resolve(onWeather?.({ climateId: event.target.value })).then(() => rerender()); return; }
    if (field === 'wx-count') { ui.wxDays = Math.max(1, Math.min(31, Math.round(Number(event.target.value)) || 1)); rerender(); }
    if (field === 'pick-month' && ui.pick) { ui.pick = { ...ui.pick, month: Number(event.target.value) || 1 }; rerender(); return; }
    if (field === 'pick-year' && ui.pick) { ui.pick = { ...ui.pick, year: Math.max(1, Math.min(9999, Math.round(Number(event.target.value)) || 1)) }; rerender(); return; }
    if (field === 'cycle-partner') ui.cyclePartner = event.target.value;
    // a number of the calendar («день цикла», «длина») is saved when the field is left
    else if (field?.startsWith('cycle-') && !field.startsWith('cycle-child')) Promise.resolve(onCycle?.({ op: field.slice(6), value: event.target.value })).then(() => rerender()).catch(error => console.error('[Kulisy] Cycle save failed.', error));
  };
  /** A double click on «день N» of the page «Время»: the day is edited right there. */
  const onDoubleClick = event => {
    if (!event.target?.closest?.('[data-ku-dbl="day"]')) return;
    event.preventDefault();
    clockDraft();
    ui.dayEdit = true;
    rerender();
  };
  const onKey = event => {
    if (event.key === 'Escape' && event.target?.dataset?.kuField === 'clock-day') {
      event.preventDefault();
      event.stopPropagation();
      ui.dayEdit = false;
      ui.clock = null;
      rerender();
      return;
    }
    if (event.key === 'Enter' && event.target?.dataset?.kuField?.startsWith('height-')) {
      event.preventDefault();
      event.stopPropagation();
      saveHeight(event.target.dataset.kuField.slice(7));
      return;
    }
    const action = ENTER_ACTIONS[event.target?.dataset?.kuField];
    // in a story Enter is a new line: a long text is not sent by accident
    if (action && !(ui.story && event.target.dataset.kuField === 'scene') && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      directorAction(action, {});
    }
  };
  // Alt+1…9: the n-th character on stage steps in (again: the kick is taken back).
  const onHotkey = event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const digit = /^Digit([1-9])$/.exec(event.code ?? '')?.[1];
    if (!digit || !lastView?.chips || !lastView.director?.hotkeys) return;
    const kickable = lastView.cast.filter(person => person.present && !person.persona);
    const person = kickable[Number(digit) - 1];
    if (!person) return;
    event.preventDefault();
    event.stopPropagation();
    const armed = (lastView.director.cues ?? []).find(cue => cue.kind === 'enter' && cue.entityId === person.id && !cue.used);
    if (armed) onRemoveCue?.(armed.id);
    else Promise.resolve(onCue?.({ kind: 'enter', entityId: person.id, wait: 0 })).catch(error => console.error('[Kulisy] Hotkey cue failed.', error));
  };
  document.addEventListener('keydown', onHotkey, true);

  function rerender() { if (lastView) renderChips(lastView); }
  extraPaneHooks.rerender = rerender;
  extraPaneHooks.current = () => ui.pane || 'who';
  extraPaneHooks.shows = id => (DOCK_PANES.includes(id) ? dockOpen[id] : (ui.pane || 'who') === id) || (id === 'chronicle' && bookOpen);
  extraPaneHooks.show = id => {
    if (DOCK_PANES.includes(id)) { setDock(id, true); rerender(); return; }
    ui.pane = id; ui.selected = '';
    if (!isOpen()) openSide('left', true);
    rerender();
  };

  // «На сцене» as big faces (the name shows when you point at one) instead of a list of names; set from the view at every draw.
  let castIcons = false;
  /** A companion of someone on stage: a card of the encyclopedia, not a hero of the chat; a click opens the card. */
  function companionChip(pet) {
    const label = `${pet.name}: компаньон (${pet.owners.join(', ')}) · нажмите — открыть карточку`;
    const chip = chipButton('', 'dir-companion', { entryId: pet.id }, label, 'ku-chip on ku-chip-pet');
    chip.setAttribute('aria-label', label);
    if (pet.image) {
      const face = node('img', 'ku-chip-ava');
      face.src = pet.image;
      face.alt = '';
      face.draggable = false;
      chip.append(face);
    } else chip.append(node('span', 'ku-chip-initial', '🐾'));
    if (!castIcons) chip.append(node('span', 'ku-chip-name', pet.name));
    return chip;
  }

  /** away: the chronicler wrote down what this one does elsewhere (the scene's «За кадром»). */
  function personChip(person, director, away = false) {
    const chip = chipButton('', 'dir-select', { entityId: person.id }, '', `ku-chip${person.present ? ' on' : ' near'}${away && !person.present ? ' away' : ''}${ui.selected === person.id ? ' selected' : ''}`);
    chip.dataset.kuMenu = `hero:${person.id}`;
    chip.setAttribute('aria-pressed', String(ui.selected === person.id));
    if (person.portrait) {
      const face = node('img', 'ku-chip-ava');
      face.src = person.portrait;
      face.alt = '';
      face.draggable = false;
      chip.append(face);
    } else if (castIcons) chip.append(node('span', 'ku-chip-initial', (person.name || '?').slice(0, 1).toUpperCase()));
    chip.setAttribute('aria-label', person.name);
    if (!castIcons) chip.append(node('span', 'ku-chip-name', person.name));
    if (person.persona && !castIcons) chip.append(node('span', 'ku-chip-note', 'персона'));
    for (const cue of (director.cues ?? []).filter(item => item.entityId === person.id)) {
      const badge = node('span', `ku-chip-badge${cue.used ? ' used' : ''}`, `${cue.wait ? `⏳${cue.wait}` : ''}${cue.badge}`);
      badge.title = cue.used ? `${cue.label} — действует для свайпов этого ответа` : cue.label;
      chip.append(badge);
    }
    const sleepy = person.present && !person.persona && director.silenceAfter > 0 && person.silent >= director.silenceAfter;
    if (sleepy) {
      chip.classList.add('sleepy');
      chip.append(node('span', 'ku-chip-badge', `💤${person.silent}`));
    }
    chip.title = [
      person.present ? `${person.name}: на сцене` : (away ? `${person.name}: не на сцене, занят своим (красная черта)` : `${person.name}: рядом, но не на сцене (затемнён)`),
      sleepy ? `молчит уже ${person.silent} ${person.silent < 5 ? 'хода' : 'ходов'}` : '',
      'правая кнопка — что сделать, ввести или вывести',
    ].filter(Boolean).join(' · ');
    return chip;
  }

  function waitRow() {
    const row = node('div', 'ku-dir-row ku-dir-when');
    row.append(node('span', 'ku-dir-caption', 'Когда:'));
    for (const [value, text] of [[0, 'в этом ответе'], [1, 'через 1'], [2, 'через 2'], [3, 'через 3']]) {
      const button = chipButton(text, 'dir-wait', { wait: value }, value ? `Пропустить ${value} ${value === 1 ? 'ответ' : 'ответа'}, потом сработать` : 'В следующем ответе', `ku-dir-seg${ui.wait === value ? ' on' : ''}`);
      row.append(button);
    }
    return row;
  }

  /** Fields whose text may be long: they wrap onto new lines and grow, instead of running sideways. Enter still sends, Shift+Enter breaks the line. */
  const WRAP_FIELDS = new Set(['custom', 'note', 'stage-note', 'dice-add', 'place', 'wx-text', 'scene']);

  function textField(field, value, placeholder) {
    const wrap = WRAP_FIELDS.has(field) || field.startsWith('step-');
    const input = node(wrap ? 'textarea' : 'input', `text_pole ku-dir-input${wrap ? ' ku-dir-wrap' : ''}`);
    if (wrap) {
      input.rows = 1;
      const fit = () => { if (input.scrollHeight > 0) { input.style.height = 'auto'; input.style.height = `${input.scrollHeight}px`; } };
      input.addEventListener('input', fit);
      globalThis.requestAnimationFrame?.(fit);
    } else input.type = 'text';
    input.dataset.kuField = field;
    input.value = value;
    input.placeholder = placeholder;
    // «Новый кадр» takes as much as she writes
    if (field !== 'scene' && !field.startsWith('step-')) input.maxLength = 400;
    return input;
  }

  function characterMenu(director) {
    let info = null;
    try { info = describe?.(ui.selected) ?? null; } catch (error) { console.error('[Kulisy] Character menu failed.', error); }
    lastMenu = info;
    if (!info) { ui.selected = ''; return null; }
    const card = node('div', 'ku-dir-card');
    const head = node('div', 'ku-dir-card-head');
    head.append(node('b', null, info.name), node('span', 'ku-dir-caption', info.present ? 'на сцене' : 'не на сцене'));
    card.append(head);
    const presentToggle = chipButton(info.present ? '✖ Убрать тихо' : '➕ Отметить тихо', 'present', { entityId: ui.selected, present: info.present },
      info.present ? 'Просто снять с площадки, рассказчику ничего не говорить' : 'Просто отметить на площадке, рассказчику ничего не говорить');
    if (info.persona) {
      card.append(node('p', 'ku-dir-caption', 'Персону не пинают: за неё играешь ты.'), presentToggle);
      return card;
    }
    const row = node('div', 'ku-dir-row');
    if (info.present) {
      row.append(
        chipButton('👟 Вступить', 'dir-cue', { kind: 'enter' }, 'Сам заговорит или что-то сделает'),
        chipButton('💬 Отреагировать…', 'dir-pane', { pane: 'react' }, 'На кого-то из сцены или на последнюю реплику', `ku-dir-btn${ui.pane === 'react' ? ' on' : ''}`),
        chipButton('✍ Своё…', 'dir-pane', { pane: 'custom' }, 'Написать, что ему сделать', `ku-dir-btn${ui.pane === 'custom' ? ' on' : ''}`),
      );
      if (info.lines.length) row.append(chipButton('❤ Двинуть отношения…', 'dir-pane', { pane: 'factor' }, 'Поступок из факторов роста линии', `ku-dir-btn${ui.pane === 'factor' ? ' on' : ''}`));
      if (info.secrets.length) row.append(chipButton('🔒 На грани секрета…', 'dir-pane', { pane: 'secret' }, 'Почти проговорится, но не раскроет', `ku-dir-btn${ui.pane === 'secret' ? ' on' : ''}`));
      const quiet = node('div', 'ku-dir-row');
      quiet.append(
        chipButton('🤐 Молчит', 'dir-cue', { kind: 'hold' }, 'В сцене, но в этом ответе без реплик'),
        chipButton('🎯 Только он', 'dir-cue', { kind: 'focus' }, 'Ответ про него, остальные на фоне'),
        chipButton('🔥 Вкусы', 'dir-cue', { kind: 'tastes' }, 'Акцент на том, что его привлекает: вкусы и фетиши из «Канона» и карточки'),
        chipButton('🚪 Увести', 'dir-cue', { kind: 'leave' }, 'Уйдёт со сцены с понятной причиной'),
        presentToggle,
      );
      card.append(row, quiet);
    } else {
      row.append(chipButton('🚪 Позвать в сцену', 'dir-cue', { kind: 'call' }, 'Рассказчик введёт его и объяснит, откуда он взялся'), presentToggle);
      card.append(row);
    }
    if (ui.pane === 'react') {
      const targets = node('div', 'ku-dir-row ku-dir-sub');
      targets.append(chipButton('на последнее', 'dir-cue', { kind: 'react', target: 'last' }, 'На то, что только что произошло'));
      for (const target of info.reactTargets) targets.append(chipButton(target.name, 'dir-cue', { kind: 'react', target: target.id }));
      card.append(targets);
    }
    if (ui.pane === 'custom') {
      const sub = node('div', 'ku-dir-sub');
      const line = node('div', 'ku-dir-row ku-dir-field');
      line.append(textField('custom', ui.draft, 'пусть приревнует…'),
        chipButton('👟', 'dir-custom', {}, 'Пнуть с этим текстом (Enter)'),
        chipButton('⭐', 'dir-fav-save', {}, 'Сохранить в избранные'));
      sub.append(line);
      if (director.favorites?.length) {
        const favorites = node('div', 'ku-dir-row');
        for (const text of director.favorites) {
          const item = node('span', 'ku-dir-fav');
          item.append(chipButton(text, 'dir-custom', { text }, 'Пнуть с этим текстом', 'ku-dir-fav-text'), chipButton('×', 'dir-fav-del', { text }, 'Убрать из избранных', 'ku-dir-fav-del'));
          favorites.append(item);
        }
        sub.append(favorites);
      }
      card.append(sub);
    }
    if (ui.pane === 'factor') {
      const sub = node('div', 'ku-dir-sub');
      info.lines.forEach((line, lineIndex) => {
        sub.append(node('div', 'ku-dir-caption', line.side === 'out'
          ? `Его линия к ${line.targetName} — будет открыт к такому моменту:`
          : `Что он может сделать, чтобы сдвинулся ${line.targetName}:`));
        const row2 = node('div', 'ku-dir-row');
        line.factors.forEach((factor, index) => row2.append(chipButton(factor.label, 'dir-cue', { kind: 'factor', line: lineIndex, index }, factor.text)));
        sub.append(row2);
      });
      card.append(sub);
    }
    if (ui.pane === 'secret') {
      const sub = node('div', 'ku-dir-row ku-dir-sub');
      info.secrets.forEach((secret, index) => sub.append(chipButton(`🔒 ${secret.label}`, 'dir-cue', { kind: 'secret', index }, secret.text)));
      card.append(sub);
    }
    card.append(waitRow());
    return card;
  }

  /** «Новый кадр»: what happens next, when, and (if you want) where and who. One form for what were «Сцена» and «Событие». */
  function frameMenu(director) {
    const story = ui.story;
    const planning = !story && ui.skip === 'plan';
    const card = node('div', 'ku-dir-card ku-dir-frame');
    card.append(node('div', 'ku-dir-card-head', '🎬 Новый кадр'));
    card.querySelector('.ku-dir-card-head').title = 'Что происходит дальше. Срок, место или состав делают это новой сценой, без них это событие в текущей.';
    // What already waits for the next post: it can be taken back here, edited and put again.
    const waiting = (director.cues ?? []).filter(cue => cue.frame);
    if (waiting.length) {
      const queue = node('div', 'ku-dir-queue');
      queue.append(node('span', 'ku-dir-caption', 'Ждёт твоего поста:'));
      for (const cue of waiting) {
        const tag = node('div', 'ku-dir-tag');
        const text = cue.frame.text || cue.label;
        const body = node('span', 'ku-dir-waittext', `${cue.badge} ${cue.kind === 'story' ? `${cue.label}` : text}`);
        body.title = [cue.frame.text, ...cue.frame.steps.map((step, index) => `${index + 1}. ${step}`)].filter(Boolean).join('\n') || cue.label;
        tag.append(body, chipButton('✎ Править', 'dir-cue-edit', { cueId: cue.id }, 'Вернуть в поле ниже: поправь и отправь снова', 'ku-dir-btn ku-dir-mini'), chipButton('×', 'dir-remove', { cueId: cue.id }, 'Снять, не отправляя', 'ku-dir-fav-del'));
        queue.append(tag);
      }
      card.append(queue);
    }
    const modes = node('div', 'ku-dir-row ku-dir-when');
    modes.append(
      chipButton('🎬 Кадр', 'dir-story', { story: 'false' }, 'Обычный ход: сцена или событие', `ku-dir-seg${story ? '' : ' on'}`),
      chipButton('📖 Рассказ', 'dir-story', { story: 'true' }, 'Длинный ответ по этапам, пока твоя персона не участвует', `ku-dir-seg${story ? ' on' : ''}`),
    );
    card.append(modes);
    const field = node('div', 'ku-dir-row ku-dir-field');
    field.append(textField('scene', ui.sceneDraft, story ? 'о чём рассказ (пока персона спит…)' : planning ? 'что случится (пусто — рассказчик придумает сам)' : 'утро после драки… в дверь звонят… Зоро чинит катану… (можно пусто: рассказчик придумает сам)'));
    card.append(field);
    if (story) {
      card.append(node('span', 'ku-dir-caption', 'Этапы, по порядку:'));
      ui.steps.forEach((step, index) => {
        const row = node('div', 'ku-dir-row ku-dir-field ku-dir-step');
        row.append(node('span', 'ku-dir-caption', `${index + 1}.`), textField(`step-${index}`, step, index ? 'что дальше' : 'с чего начинается'),
          chipButton('✕', 'dir-step-del', { index }, 'Убрать этап', 'ku-dir-btn ku-dir-mini'));
        card.append(row);
      });
      const add = node('div', 'ku-dir-row');
      add.append(chipButton('＋ Этап', 'dir-step-add', {}, 'Добавить ещё один этап', 'ku-dir-btn'));
      card.append(add);

      const length = node('div', 'ku-dir-row ku-dir-length');
      const toggle = chipButton(`${storyLength.on ? '☑' : '☐'} Свой объём ответа`, 'dir-story-length', {}, 'Включено: рамки в знаках с пробелами заменяют объём из пресета. Длиннее — обрежется по абзацу, короче — рассказ допишется (ещё запрос).', `ku-dir-seg${storyLength.on ? ' on' : ''}`);
      toggle.setAttribute('aria-pressed', String(storyLength.on));
      length.append(toggle);
      if (storyLength.on) {
        for (const [key, label] of [['min', 'от'], ['max', 'до']]) {
          const input = node('input', 'text_pole ku-dir-input ku-dir-chars');
          input.type = 'number';
          input.min = String(STORY_LIMITS.min);
          input.max = String(STORY_LIMITS.max);
          input.step = '500';
          input.value = storyLength[key];
          input.dataset.kuField = `story-${key}`;
          input.setAttribute('aria-label', `Знаков ${label}`);
          length.append(node('span', 'ku-dir-caption', label), input);
        }
        length.append(node('span', 'ku-dir-caption', 'знаков'));
      }
      card.append(length);
    }

    // Who: right under the text (optional): it makes the frame a new scene. Then when it works, and the buttons that send it.
    if (!planning) {
      const who = node('div', 'ku-dir-row');
      who.append(node('span', 'ku-dir-caption', 'Кто:'));
      for (const person of director.people ?? []) {
        const on = ui.sceneCast.includes(person.id);
        const chip = chipButton(`${on ? '✓ ' : ''}${person.name}`, 'dir-cast', { entityId: person.id }, on ? 'Убрать из кадра' : 'Будет в кадре', `ku-chip${on ? ' on' : ''}`);
        chip.setAttribute('aria-pressed', String(on));
        who.append(chip);
      }
      who.append(node('span', 'ku-dir-caption', ui.sceneCast.length ? '' : '(не отмечено — решит рассказчик)'));
      card.append(who, waitRow());
    } else {
      const mode = node('div', 'ku-dir-row ku-dir-when');
      mode.append(
        chipButton('Ровно через', 'dir-plan-when', { within: 'false' }, 'В точно назначенный срок', `ku-dir-seg${ui.planWithin ? '' : ' on'}`),
        chipButton('В любой момент в течение', 'dir-plan-when', { within: 'true' }, 'Случайный момент внутри срока: заранее неизвестно, когда', `ku-dir-seg${ui.planWithin ? ' on' : ''}`),
      );
      const span = node('div', 'ku-dir-row ku-dir-planspan');
      const amount = node('input', 'text_pole ku-dir-input ku-dir-every');
      amount.type = 'number';
      amount.min = '1';
      amount.max = '99';
      amount.value = String(ui.planAmount);
      amount.dataset.kuField = 'plan-amount';
      amount.setAttribute('aria-label', 'Сколько');
      const unit = node('select', 'text_pole ku-dir-plan-unit');
      unit.dataset.kuField = 'plan-unit';
      unit.setAttribute('aria-label', 'В чём считать срок');
      for (const id of PLAN_UNIT_IDS) {
        const option = node('option', null, plural(ui.planAmount, PLAN_UNITS[id].forms));
        option.value = id;
        option.selected = id === ui.planUnit;
        unit.append(option);
      }
      span.append(amount, unit);
      card.append(mode, span);
    }

    const go = node('div', 'ku-dir-row');
    if (planning) go.append(chipButton('🗓 Запланировать', 'dir-frame', { now: false }, 'Поставить в план (Enter в поле)', 'ku-dir-btn ku-dir-kick'));
    else go.append(
      chipButton('▶ Без моего поста', 'dir-silent', {}, 'Рассказчик пишет сейчас, в чат от твоего имени ничего не уходит; набранное в поле ввода остаётся. Пустой кадр — просто продолжить историю', 'ku-dir-btn ku-dir-kick'),
      chipButton('С моим постом', 'dir-frame', { now: false }, 'Уйдёт вместе с твоим следующим постом'),
      ...(story ? [] : [chipButton('🚩 Квестом', 'dir-quest-new', { push: 'yes' }, 'Событие сразу квестом: откроет окно квеста с шагами, участниками и наградой; после сохранения первый шаг уйдёт со следующим ответом')]),
    );
    card.append(go);
    if (planning) {
      const hint = !director.planClock ? 'Сначала нужен день истории: задайте его в «Сцене» (время).'
        : ui.planUnit === 'hour' && !director.planHours ? 'Для часов нужно время истории: задайте его в «Сцене».'
          : ui.sceneDraft.trim() ? 'Кадр будет твой: рассказчик подаст его через сюжет.'
            : ui.planGenre ? `Рассказчик придумает событие в жанре «${EVENT_GENRES[ui.planGenre].label.toLowerCase()}».` : 'Событие придумает рассказчик.';
      card.append(node('span', 'ku-dir-caption', hint));
      const plans = director.plans ?? [];
      if (plans.length) {
        card.append(node('span', 'ku-dir-caption ku-dir-gap', `В плане · ${plans.length}`));
        const list = node('div', 'ku-dir-notelist');
        for (const plan of plans) {
          const row = node('div', 'ku-dir-noterow');
          const body = node('div', 'ku-dir-notebody');
          const line = node('div', 'ku-dir-notetext', plan.title);
          line.title = plan.title;
          body.append(line, node('div', 'ku-dir-notemeta', `${plan.when}${plan.left ? ` · ${plan.left}` : ''}`));
          const buttons = node('div', 'ku-dir-notebtns');
          buttons.append(chipButton('✕', 'dir-plan-del', { id: plan.id }, 'Убрать из плана', 'ku-dir-btn ku-dir-mini'));
          row.append(node('span', 'ku-dir-plan-ico', plan.within ? '🎲' : '🗓'), body, buttons);
          list.append(row);
        }
        card.append(list);
      }
    }

    // «Три варианта»: one small row (the genre icons and the dice that stood here are gone: she did not use them).
    const genres = node('div', 'ku-dir-row ku-dir-genres');
    const fork = chipButton(forks.busy ? '⏳ Считаю…' : '🔀 Три варианта', 'dir-fork', {}, 'Три варианта: модель предложит три разных продолжения (один запрос). Напиши текст в поле, и они будут про него.', 'ku-dir-btn');
    fork.setAttribute('aria-label', 'Три варианта');
    genres.append(fork);
    if (forks.list.length || forks.error) genres.append(chipButton('✕', 'dir-fork-close', {}, 'Убрать варианты', 'ku-dir-btn ku-dir-mini'));
    card.append(genres);
    if (forks.error) card.append(node('span', 'ku-dir-caption', forks.error));
    forks.list.forEach((option, index) => {
      const choice = chipButton('', 'dir-fork-pick', { index }, 'Взять этот вариант в кадр: текст можно поправить перед отправкой', 'ku-dir-btn ku-dir-fork');
      choice.append(node('b', null, option.title), node('span', null, option.text));
      card.append(choice);
    });
    if (!planning && !story) {
      let fromCalendar = [];
      try { fromCalendar = eventIdeas?.() ?? []; } catch (error) { console.error('[Kulisy] Calendar ideas failed.', error); }
      if (fromCalendar.length) {
        const events = node('div', 'ku-dir-row ku-dir-events');
        events.append(node('span', 'ku-dir-caption', 'Из календаря:'));
        for (const text of fromCalendar) events.append(chipButton(`📅 ${text}`, 'dir-cue', { kind: 'event', text }, 'Из календаря на сегодня'));
        card.append(events);
      }
    }

    // Where and when (a jump in the story time, or a plan by the story clock): at the very bottom, folded.
    const fold = node('details', 'ku-dir-more ku-dir-wherewhen');
    fold.open = Boolean(ui.whereWhenOpen) || planning || ui.skip !== 'none' || Boolean(ui.placeId || ui.placeDraft.trim());
    fold.addEventListener('toggle', () => { ui.whereWhenOpen = fold.open; });
    fold.append(node('summary', 'ku-dir-caption', 'Где и когда'));
    if (!planning) {
      const where = node('div', 'ku-dir-row ku-dir-field');
      where.append(node('span', 'ku-dir-caption', 'Где:'));
      if (director.places?.length) {
        const select = node('select', 'text_pole ku-dir-select');
        select.dataset.kuField = 'place-id';
        select.setAttribute('aria-label', 'Место из чата');
        select.append(node('option', null, '— место чата —'));
        select.firstChild.value = '';
        for (const place of director.places) {
          const option = node('option', null, place.name);
          option.value = place.id;
          option.selected = place.id === ui.placeId;
          select.append(option);
        }
        where.append(select);
      }
      where.append(textField('place', ui.placeDraft, 'или словами: камбуз «Санни»'));
      fold.append(where);
    }
    const when = node('div', 'ku-dir-row');
    when.append(node('span', 'ku-dir-caption', 'Через сколько:'));
    for (const [value, label] of [['none', 'сразу'], ['hour', 'через час'], ['evening', 'вечером'], ['nextday', 'на следующий день'], ['week', 'неделю спустя'], ...(story ? [] : [['plan', 'запланировать…']])]) {
      when.append(chipButton(label, 'dir-skip', { skip: value }, value === 'plan' ? 'Кадр придёт, когда время ИСТОРИИ дойдёт до срока' : '', `ku-dir-seg${ui.skip === value ? ' on' : ''}`));
    }
    fold.append(when);
    card.append(fold);
    return card;
  }

  /** Where everyone is and what the absent are busy with, as the chronicler last wrote it. */
  function whereaboutsCard(view) {
    // «Кто где» is always there: whoever is on stage without a line gets an empty one to fill in by hand.
    const placed = new Set((view.positions ?? []).map(line => line.entityId));
    const blank = (view.cast ?? []).filter(person => person.present && !placed.has(person.id)).map(person => ({ entityId: person.id, name: person.name, text: '', blank: true }));
    const parts = [['where', '📍 Кто где', [...(view.positions ?? []), ...blank]], ['off', '🚪 За кадром', view.offstage ?? []]].filter(([id, , lines]) => id === 'where' || lines.length);
    return parts.map(([id, title, lines]) => {
      const card = node('div', 'ku-dir-card ku-dir-where');
      card.append(node('div', 'ku-dir-card-head', title));
      const kind = id === 'where' ? 'positions' : 'offstage';
      for (const line of lines) {
        const row = node('div', 'ku-dir-whereline');
        if (ui.whereEdit === `${kind}:${line.entityId}`) {
          row.append(node('b', null, line.name), textField('where-edit', ui.whereDraft ?? line.text, 'где и что делает (пусто — убрать строку)'),
            chipButton('Сохранить', 'dir-where-save', {}, 'Enter тоже сохраняет', 'ku-dir-btn ku-dir-mini'), chipButton('✕', 'dir-where-cancel', {}, 'Не менять', 'ku-dir-btn ku-dir-mini'));
        } else {
          row.append(node('b', null, line.name), node('span', line.blank ? 'ku-dir-caption' : null, line.blank ? ' — не записано ' : ` — ${line.text} `),
            chipButton('✎', 'dir-where-edit', { kind, entityId: line.entityId }, line.blank ? 'Вписать, где он и что делает: модель получит твою строку' : 'Поправить эту строку: модель получит твою', 'ku-dir-btn ku-dir-mini'));
        }
        card.append(row);
      }
      return { id, card };
    });
  }

  /** «Сцена»: what each of those on stage thought last (the chronicler writes it after every reply); the persona has none. */
  function sceneThoughtsCard(view) {
    const here = new Set((view.cast ?? []).filter(person => person.present).map(person => person.id));
    const people = (view.diary ?? []).filter(person => here.has(person.entityId) && person.pages?.length);
    const card = node('div', 'ku-dir-card ku-dir-thoughts');
    card.append(node('div', 'ku-dir-card-head', '💭 О чём думают'));
    if (!people.length) {
      card.append(node('span', 'ku-dir-caption', 'Пока тихо: мысли героев на сцене появятся после ближайшего ответа, когда летописец разберёт пост.'));
      return { id: 'thoughts', card };
    }
    for (const person of people) {
      const [now] = person.pages;
      const row = node('div', 'ku-dir-moment');
      row.append(node('b', null, person.name), node('div', 'ku-dir-moment-text', now.text));
      if (!now.latest) row.append(node('div', 'ku-dir-notemeta', `ещё из поста №${now.index}`));
      card.append(row);
    }
    card.append(node('span', 'ku-dir-caption', 'Раньше думали: страница «Дневник».'));
    return { id: 'thoughts', card };
  }

  /**
   * The button «Состояние»: every character, those on stage first: everything temporary
   * (illness, injuries, moods, weather, the women's journal of the persona) with the day it ends. The persona's plate goes
   * to the model only so that the others react to it: nothing is written for her.
   */
  function statesCard(view) {
    const people = view.states ?? [];
    if (!people.length) {
      const empty = node('div', 'ku-dir-card');
      empty.append(node('span', 'ku-dir-caption', 'Пока нет ни одного героя. Они появятся, когда летописец разберёт историю.'));
      return [empty];
    }
    // the persona's plate is always on top and stays there; the rest can be moved
    const personaId = people.find(person => person.persona)?.entityId;
    const items = people.map(person => {
      const card = node('div', 'ku-dir-card ku-dir-states');
      card.append(node('div', 'ku-dir-card-head', `${person.name}${person.persona ? ' · персона' : ''}${person.here ? '' : ' · не на сцене'}`));
      const temp = node('div', 'ku-dir-whereline');
      temp.append(node('b', null, 'Временное: '));
      for (const item of person.items) {
        const tag = node('span', 'ku-dir-state', `${item.text} · ${item.until}`);
        tag.append(chipButton('×', 'dir-condition-off', { entityId: person.entityId, conditionId: item.id }, 'Прошло: снять', 'ku-dir-fav-del'));
        temp.append(tag);
      }
      for (const note of person.notes) temp.append(node('span', 'ku-dir-state', note.text));
      if (temp.childNodes.length === 1) temp.append(node('span', 'ku-dir-caption', 'ничего'));
      card.append(temp);
      if (person.persona) card.append(node('span', 'ku-dir-caption', 'Модель видит это, чтобы герои правильно реагировали; за персону она ничего не пишет.'));
      return { id: person.entityId, card };
    });
    return arrange('state', items, { pinned: personaId ? [personaId] : [] });
  }

  /** «Дневник»: what each of them was thinking, post by post. Only she reads it all. */
  function diaryCard(view) {
    const people = view.diary ?? [];
    if (!people.length) {
      const empty = node('div', 'ku-dir-card');
      empty.append(node('span', 'ku-dir-caption', 'Пусто. Мысли героев появляются вместе с новыми ответами: летописец записывает их, когда разбирает пост.'));
      return [empty];
    }
    const items = people.map(person => {
      const card = node('div', 'ku-dir-card ku-dir-thoughts');
      card.append(node('div', 'ku-dir-card-head', person.name));
      const [now, ...past] = person.pages;
      card.append(node('div', 'ku-dir-moment-text', now.text));
      if (!now.latest) card.append(node('div', 'ku-dir-notemeta', `это ещё из поста №${now.index}`));
      if (past.length) {
        const open = diaryOpen.has(person.entityId);
        card.append(chipButton(`${open ? '▾' : '▸'} Раньше · ${past.length}`, 'dir-diary-open', { entityId: person.entityId }, 'О чём этот человек думал в прошлых постах', 'ku-dir-btn ku-dir-fold'));
        if (open) {
          for (const page of past) {
            const row = node('div', 'ku-dir-moment');
            row.append(node('div', 'ku-dir-notemeta', `пост №${page.index}`), node('div', 'ku-dir-moment-text', page.text));
            card.append(row);
          }
        }
      }
      return { id: person.entityId, card };
    });
    return arrange('diary', items);
  }

  /** Under the last reply: how long it took, and what the chronicler changed, each line with a way back. */
  function renderTurn(view) {
    for (const old of document.querySelectorAll(`#chat .${TURN_CLASS}`)) old.remove();
    const turn = view.turn;
    if (view.chips === false || !turn) return;
    const block = document.querySelector(`#chat .mes[mesid="${turn.messageIndex}"] .mes_block`);
    if (!block) return;
    const box = node('div', TURN_CLASS);
    if (turn.speed) {
      box.append(node('div', 'ku-turn-speed', turn.speed.text));
      if (turn.speed.warn) box.append(node('div', 'ku-turn-warn', `⚠ ${turn.speed.warn}`));
    }
    if (turn.changes.length) {
      const fold = node('details', 'ku-turn-changes');
      fold.open = changesOpen.has(turn.messageIndex);
      fold.addEventListener('toggle', () => { if (fold.open) changesOpen.add(turn.messageIndex); else changesOpen.delete(turn.messageIndex); });
      fold.append(node('summary', null, `Что изменилось за ход · ${turn.changes.length}`));
      for (const change of turn.changes) {
        const row = node('div', 'ku-turn-row');
        row.append(node('span', null, change.text), actionButton('Отменить', 'turn-undo', { messageIndex: turn.messageIndex, eventId: change.id }, 'Убрать только это изменение'));
        fold.append(row);
      }
      box.append(fold);
    }
    if (turn.canSwipe) box.append(wishFold(turn.messageIndex));
    if (turn.idea) {
      const idea = node('div', 'ku-turn-idea');
      const data = { messageIndex: turn.messageIndex };
      idea.append(node('span', null, `💡 ${turn.idea.name}${turn.idea.away ? ' (не на сцене)' : ''}: «${turn.idea.about}»`));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        actionButton('Ввести в сцену', 'idea-take', data, 'Со следующим ответом герой сам это поднимет'),
        actionButton('Другое', 'idea-other', data, 'Показать другую задумку'),
        actionButton('Не сейчас', 'idea-drop', data, 'Убрать'),
      );
      idea.append(actions);
      box.append(idea);
    }
    if (box.childElementCount) block.append(box);
  }

  /** «Свайп с пожеланием»: folded; one press redoes the reply with that wish, for that swipe only. */
  function wishFold(messageIndex) {
    const fold = node('details', 'ku-turn-wish');
    fold.open = wishBox.open;
    fold.addEventListener('toggle', () => { wishBox.open = fold.open; });
    fold.append(node('summary', null, '↻ Свайп с пожеланием'));
    const row = node('div', 'ku-leak-actions');
    for (const wish of SWIPE_WISHES) row.append(actionButton(wish.label, 'wish-send', { messageIndex, wish: wish.id }, 'Перегенерировать ответ с этим пожеланием'));
    const own = node('div', 'ku-turn-row');
    const field = node('input', 'text_pole ku-turn-input');
    field.type = 'text';
    field.placeholder = 'своё: пусть Ран не уступает…';
    field.value = wishBox.text;
    field.addEventListener('input', () => { wishBox.text = field.value; });
    field.addEventListener('keydown', event => { if (event.key === 'Enter' && field.value.trim()) { event.preventDefault(); onWish?.({ messageIndex, wish: field.value.trim() }); } });
    own.append(field, actionButton('↻', 'wish-own', { messageIndex }, 'Перегенерировать с этим пожеланием'));
    fold.append(row, own);
    return fold;
  }

  function noteMenu(director) {
    const card = node('div', 'ku-dir-card ku-dir-notes');
    const head = node('div', 'ku-dir-card-head', '📝 Рассказчику');
    head.title = 'Указание модели. 📝 уйдёт один раз; 📌 закрепит в этом чате (идёт с каждым ответом, а с кд раз в N ответов); 🌐 закрепит во всех чатах; 💾 только сохранит в «Мои указания».';
    card.append(head);
    const field = node('div', 'ku-dir-row ku-dir-field');
    field.append(textField('note', ui.noteDraft, 'что сказать рассказчику…'));
    const actions = node('div', 'ku-dir-row ku-dir-noteacts');
    actions.append(
      chipButton('📝 раз', 'dir-note', {}, 'Отправить один раз (Enter)'),
      chipButton('📌 чат', 'dir-note-pin', {}, 'Закрепить в этом чате: идёт с ответами, пока не открепите'),
      chipButton('🌐 все', 'dir-note-pin-all', {}, 'Закрепить во всех чатах'),
      chipButton('💾', 'dir-note-save', {}, 'Только сохранить в «Мои указания» (в чат не отправляется)'));
    const timing = node('div', 'ku-dir-row ku-dir-notetiming');
    const every = node('input', 'text_pole ku-dir-input ku-dir-every');
    every.type = 'number';
    every.min = '0';
    every.max = '99';
    every.value = String(ui.noteEvery);
    every.dataset.kuField = 'note-every';
    every.title = 'Кулдаун: раз в сколько ответов указание может уйти. 0 — без кулдауна (закреплённое идёт с каждым ответом)';
    timing.append(node('span', 'ku-dir-caption', 'кд'), every);
    for (const [value, text] of [[0, 'сейчас'], [1, '+1'], [2, '+2'], [3, '+3']]) {
      timing.append(chipButton(text, 'dir-wait', { wait: value }, value ? `Для разовой отправки: пропустить ${value} ${value === 1 ? 'ответ' : 'ответа'}, потом сработать` : 'Разовое: в следующем ответе', `ku-dir-btn ku-dir-mini${ui.wait === value ? ' on' : ''}`));
    }
    card.append(field, actions, timing);

    const notes = director.notes ?? { library: [], pins: [] };
    const everyText = value => (value > 0 ? `раз в ${value}` : 'каждый');
    const section = (which, title, count, rows) => {
      const open = noteIsOpen(ui, which);
      const header = chipButton(`${open ? '▾' : '▸'} ${title} · ${count}`, 'dir-note-fold', { which }, open ? 'Свернуть' : 'Развернуть', 'ku-dir-btn ku-dir-fold');
      card.append(header);
      if (open) {
        const list = node('div', 'ku-dir-notelist');
        if (!count) list.append(node('div', 'ku-dir-caption', which === 'lib' ? 'Пока пусто: впишите указание и нажмите 💾.' : 'Ничего не закреплено.'));
        list.append(...rows);
        card.append(list);
      }
    };
    const rowOf = (lead, text, meta, buttons, scope = '', id = '', every = 0) => {
      // The row being edited turns into a small form: a text, a cooldown, «save» and «cancel». The save changes the note in place.
      if (ui.noteEdit && ui.noteEdit.scope === scope && ui.noteEdit.id === id && id) {
        const form = node('div', 'ku-dir-noteedit');
        const area = node('textarea', 'text_pole ku-dir-input ku-dir-noteedit-text');
        area.dataset.kuField = 'note-edit';
        area.value = ui.noteEdit.text;
        area.rows = 3;
        area.maxLength = 400;
        const foot = node('div', 'ku-dir-row');
        const cooldown = node('input', 'text_pole ku-dir-input ku-dir-every');
        cooldown.type = 'number';
        cooldown.min = '0';
        cooldown.max = '99';
        cooldown.value = String(ui.noteEdit.every);
        cooldown.dataset.kuField = 'note-edit-every';
        cooldown.title = 'Кулдаун: раз в сколько ответов указание может уйти. 0 — без кулдауна';
        foot.append(node('span', 'ku-dir-caption', 'кд'), cooldown,
          chipButton('✓ Сохранить', 'dir-note-edit-save', {}, 'Сохранить правку (Enter)', 'ku-dir-btn ku-dir-kick'),
          chipButton('Отмена', 'dir-note-edit-cancel', {}, 'Не менять', 'ku-dir-btn'));
        form.append(area, foot);
        return form;
      }
      const row = node('div', 'ku-dir-noterow');
      const body = node('div', 'ku-dir-notebody');
      const line = node('div', 'ku-dir-notetext', text);
      line.title = text;
      body.append(line, node('div', 'ku-dir-notemeta', meta));
      row.append(...(lead ? [lead] : []), body, node('div', 'ku-dir-notebtns'));
      row.lastChild.append(...buttons);
      return row;
    };
    const mini = (text, action, data, title) => chipButton(text, action, data, title, 'ku-dir-btn ku-dir-mini');
    section('pins', '📌 Закреплено', notes.pins.length, notes.pins.map(pin => rowOf(null, pin.text,
      `${pin.scope === 'all' ? '🌐 все чаты' : 'этот чат'} · ${everyText(pin.every)} · ${pin.left > 0 ? `через ${pin.left}` : 'со следующим ответом'}`,
      [mini('✎', 'dir-note-edit', { scope: pin.scope, id: pin.id, text: pin.text, every: pin.every }, 'Поправить здесь же: правка сохранится в этом закреплении'),
        mini('✕', pin.scope === 'all' ? 'dir-note-unpin-all' : 'dir-note-unpin', { id: pin.id }, pin.scope === 'all' ? 'Открепить от всех чатов' : 'Открепить в этом чате')], pin.scope, pin.id, pin.every)));
    section('lib', '💾 Мои указания', notes.library.length, notes.library.map(item => {
      const cooling = item.left > 0;
      const send = mini(cooling ? `⏳${item.left}` : '▶', 'dir-note-send', { id: item.id }, cooling ? `Остывает: ещё ${item.left} отв.` : 'Отправить сейчас (со следующим ответом)');
      send.disabled = cooling;
      return rowOf(send, item.text, item.every > 0 ? `кд ${item.every}` : 'без кд',
        [mini('📌', 'dir-note-pin-saved', { id: item.id }, 'Закрепить в этом чате'),
          mini('🌐', 'dir-note-pin-all-saved', { id: item.id }, 'Закрепить во всех чатах'),
          mini('✎', 'dir-note-edit', { scope: 'lib', id: item.id, text: item.text, every: item.every }, 'Поправить здесь же: правка сохранится в этом указании'),
          mini('✕', 'dir-note-del', { id: item.id }, 'Удалить из сохранённых')], 'lib', item.id, item.every);
    }));
    return card;
  }

  function othersMenu(director) {
    const card = node('div', 'ku-dir-card');
    card.append(node('div', 'ku-dir-card-head', 'Кого позвать'));
    const row = node('div', 'ku-dir-row');
    if (!director.others?.length) row.append(node('span', 'ku-dir-caption', 'Все известные персонажи уже здесь.'));
    for (const person of director.others ?? []) row.append(chipButton(person.name, 'dir-select', { entityId: person.id }, 'Выбрать'));
    card.append(row);
    return card;
  }

  /** The dice window's content: the ladder of the scene, the roll, the groups with their chips. */
  /** «Секреты» of the drawer: what waits for an answer, every secret with who knows it, one tap to change. */
  function secretsCard(view) {
    const card = node('div', 'ku-dir-card ku-dir-secrets');
    for (const item of view.reveals ?? []) {
      const row = node('div', 'ku-dir-secret waiting');
      row.append(node('span', null, `${item.name} узнаёт: ${item.eventText}`));
      const buttons = node('div', 'ku-dir-row');
      const data = { messageIndex: item.messageIndex, entityId: item.entityId, eventId: item.eventId };
      buttons.append(chipButton('Отметить', 'reveal-confirm', data, 'Записать, что он теперь знает', 'ku-dir-btn on'), chipButton('Нет', 'reveal-dismiss', data, 'Не знает'));
      row.append(buttons);
      card.append(row);
    }
    const list = view.secretList ?? [];
    if (!list.length) card.append(node('span', 'ku-dir-caption', 'Секретов пока нет. Их приносят раздел энциклопедии с правилом «Секрет», выделенный в чате текст и подсказки летописца.'));
    for (const secret of list) {
      const row = node('div', `ku-dir-secret${secret.off ? ' off' : ''}`);
      const ids = secret.kind === 'enc' ? { kind: 'enc', entryId: secret.entryId, sectionId: secret.sectionId } : { kind: 'chat', eventId: secret.eventId };
      row.append(node('b', null, secret.title), node('span', 'ku-dir-caption', secret.status));
      const people = node('div', 'ku-dir-row ku-dir-knowers');
      for (const person of secret.people) {
        const chip = chipButton(`${person.on ? '✓ ' : ''}${person.name}`, 'dir-secret', { op: 'know', ...ids, entityId: person.id ?? '', name: person.name, on: String(!person.on) }, person.on ? `${person.name} знает — убрать` : `${person.name} не знает — отметить, что знает`, `ku-chip${person.on ? ' on' : ''}`);
        chip.setAttribute('aria-pressed', String(Boolean(person.on)));
        people.append(chip);
      }
      row.append(people);
      if (secret.text) {
        const more = node('details', 'ku-dir-secret-text');
        const key = secret.eventId || `${secret.entryId}:${secret.sectionId}`;
        more.open = ui.secretOpen === key;
        more.addEventListener('toggle', () => { if (more.open) ui.secretOpen = key; else if (ui.secretOpen === key) ui.secretOpen = ''; });
        more.append(node('summary', null, 'Текст секрета'), node('div', null, secret.text));
        row.append(more);
      }
      if (secret.kind !== 'enc') row.append(chipButton(secret.off ? 'Включить' : 'Выключить', 'dir-secret', { op: 'switch', ...ids, on: String(Boolean(secret.off)) }, secret.off ? 'Модель снова получает этот секрет' : 'Модель перестанет получать этот секрет', 'ku-dir-btn'));
      card.append(row);
    }
    card.append(chipButton('Все настройки секретов', 'studio', { tab: 'secrets' }, 'Большое окно: условие раскрытия, новый секрет, другие имена', 'ku-dir-btn'));
    return card;
  }

  /**
   * «Близость» in the dock, above the canon: the ladder as icons, the people with their roles, one line for each group
   * (a press unfolds the options), the roll and «авто». The big window of the dice stays for the fine work.
   */
  function diceBar(view) {
    const dice = view.dice;
    const bar = node('div', 'ku-db');
    if (!dice) return bar;
    const stage = dice.stage;
    if (stage) {
      const ladder = node('div', 'ku-db-ladder');
      const at = stage.stages.findIndex(item => item.id === stage.id);
      stage.stages.forEach((item, index) => {
        const chip = chipButton(item.icon, 'dir-stage', { stage: item.id }, `${item.label}: ${item.hint}`, `ku-db-st${item.id === stage.id ? ' on' : ''}${at > index ? ' done' : ''}`);
        chip.setAttribute('aria-pressed', String(item.id === stage.id));
        ladder.append(chip);
      });
      const hold = chipButton(stage.lock ? '🔒' : '🔓', 'dir-stage-lock', {}, stage.lock ? 'Летописец стадию не предлагает: нажми, чтобы отдать ему' : 'Не давать летописцу менять стадию', 'ku-db-st ku-db-hold');
      hold.hidden = !stage.id;
      ladder.append(hold);
      bar.append(ladder, node('div', 'ku-db-hint', stage.id ? `${stage.label}: ${stage.hint}` : 'Стадия не выбрана: сцена пишется как обычно'));
    }
    const ROLE = { lead: ['👑', 'ведёт'], watch: ['👁', 'смотрит'], out: ['✕', 'не участвует'], '': ['', 'участвует'] };
    // Every stage of the ladder has its own buttons (`dice.shown`), and at every stage the people are marked: who leads, who only watches, who stays out.
    const intimate = view.sceneMode === 'intim';
    const shownHere = item => (dice.shown ? dice.shown.includes(item.id) : (intimate ? item.id !== 'start' : item.id === 'start'));
    if (dice.people?.length) {
      const people = node('div', 'ku-db-people');
      for (const person of dice.people) {
        const [mark, label] = ROLE[person.role] ?? ROLE[''];
        const chip = chipButton('', 'dir-dice-role', { id: person.id }, `${person.name}: ${label}. Нажми, чтобы поменять роль`, `ku-db-who ${person.role || 'in'}`);
        chip.append(node('span', 'ku-db-ini', Array.from(person.name)[0] ?? '?'), node('span', 'ku-db-nm', person.name));
        if (mark) chip.append(node('i', 'ku-db-mark', mark));
        people.append(chip);
      }
      bar.append(people);
    }
    // «Для кого»: the lines below are for everyone in the scene, or, under a name, for that character only.
    if (dice.people?.length > 1) {
      if (ui.diceWho && !dice.people.some(person => person.id === ui.diceWho)) ui.diceWho = '';
      const tabs = node('div', 'ku-db-opts ku-db-tabs');
      for (const [id, name] of [['', 'Все'], ...dice.people.map(person => [person.id, person.name])]) {
        const count = id ? dice.picks.filter(pick => pick.who === id).length : 0;
        const tab = chipButton(`${name}${count ? ` · ${count}` : ''}`, 'dir-dice-who', { id }, id ? `Кнопки ниже относятся только к ${name}` : 'Кнопки ниже для всех в сцене', `ku-db-tab${ui.diceWho === id ? ' on' : ''}`);
        tab.setAttribute('aria-pressed', String(ui.diceWho === id));
        tabs.append(tab);
      }
      bar.append(node('div', 'ku-db-hint', 'Для кого кнопки'), tabs);
    } else ui.diceWho = '';
    const byGroup = new Map();
    for (const pick of dice.picks.filter(item => (item.who ?? '') === ui.diceWho)) byGroup.set(pick.group, [...(byGroup.get(pick.group) ?? []), pick]);
    const burning = new Set(dice.picks.filter(pick => (pick.who ?? '') === ui.diceWho).map(pick => `${pick.group}:${pick.id}`));
    for (const group of dice.groups.filter(item => item.id !== 'initiative' && shownHere(item))) {
      const open = ui.diceOpen === group.id;
      const locked = dice.locked.includes(group.id);
      const line = node('div', `ku-db-line${open ? ' open' : ''}`);
      const value = chipButton('', 'dir-dice-fold', { group: group.id }, 'Показать варианты', 'ku-db-val');
      value.append(node('span', 'ku-db-gl', `${group.icon} ${group.label}`), node('span', 'ku-db-pick', (byGroup.get(group.id) ?? []).map(pick => pick.text).join(' · ') || '—'));
      value.setAttribute('aria-expanded', String(open));
      line.append(value,
        chipButton(locked ? '🔒' : '🔓', 'dir-dice-lock', { group: group.id }, locked ? 'Закреплено: бросок это не меняет' : 'Закрепить: бросок это не меняет', 'ku-db-ic'),
        chipButton('↻', 'dir-dice-roll', { group: group.id }, 'Бросить заново только эту группу', 'ku-db-ic'));
      bar.append(line);
      if (open) {
        const options = node('div', 'ku-db-opts');
        for (const option of group.options) {
          const chip = chipButton(option.text, 'dir-dice-pick', { group: group.id, option: option.id, who: ui.diceWho }, group.multi ? 'Можно несколько' : '', `ku-db-opt${burning.has(`${group.id}:${option.id}`) ? ' on' : ''}`);
          chip.setAttribute('aria-pressed', String(burning.has(`${group.id}:${option.id}`)));
          options.append(chip);
        }
        bar.append(options);
      }
    }
    const foot = node('div', 'ku-db-foot');
    const auto = chipButton(dice.autoEach ? '☑ авто' : '☐ авто', 'dir-dice-auto', {}, 'Каждый ответ в сцене близости новый бросок: место остаётся, закрепленное остаётся', `ku-db-auto${dice.autoEach ? ' on' : ''}`);
    auto.setAttribute('aria-pressed', String(Boolean(dice.autoEach)));
    foot.append(chipButton(dice.picks.length ? '🎲 Перебросить' : '🎲 Бросить', 'dir-dice-roll', {}, 'Бросить заново всё, кроме закреплённого', 'ku-db-roll'),
      chipButton(dice.sent ? '✓' : '▶', 'dir-dice-send', {}, dice.sent ? 'Отправлено: действует на следующий ответ' : 'Отправить выбранное на следующий ответ', 'ku-db-send'), auto,
      chipButton('⚙', 'dir-dice-templates', {}, 'Шаблоны: свои варианты кубика и наборы вкусов', 'ku-db-tpl'));
    bar.append(foot);
    return bar;
  }

  function diceCard(view) {
    const dice = view.dice ?? { groups: [], picks: [], locked: [], sent: false };
    const card = node('div', 'ku-dir-card ku-dir-dice');
    const ladderCol = node('div', 'ku-dice-ladder');
    const rollCol = node('div', 'ku-dice-rollcol');
    const foot = node('div', 'ku-dice-foot');
    // Every stage of the ladder has its own buttons (`dice.shown`); a view without them shows the act's, or only the spark outside an intimate scene.
    const intimate = view.sceneMode === 'intim';
    const shownHere = item => (dice.shown ? dice.shown.includes(item.id) : (intimate ? item.id !== 'start' : item.id === 'start'));
      // The ladder: where the scene stands. The narrator writes only that stage (core/intimacy-stage.js).
    if (dice.stage) {
      const stage = dice.stage;
      const ladder = node('div', 'ku-dir-row ku-stage-row');
      ladder.append(node('span', 'ku-dir-caption ku-dice-label', 'Стадия'));
      const chips = node('span', 'ku-dice-chips');
      for (const item of stage.stages) {
        const on = item.id === stage.id;
        const chip = chipButton(`${item.icon} ${item.label}`, 'dir-stage', { stage: item.id }, item.hint, `ku-dir-btn ku-stage-chip${on ? ' on' : ''}`);
        chip.setAttribute('aria-pressed', String(on));
        chips.append(chip);
      }
      ladder.append(chips);
      ladderCol.append(ladder);
      const moves = node('div', 'ku-dir-row');
      moves.append(
        chipButton('◂ Назад', 'dir-stage-step', { delta: -1 }, 'Стадия назад', 'ku-dir-btn'),
        chipButton('Дальше ▸', 'dir-stage-step', { delta: 1 }, 'Следующая стадия: рассказчик подводит к ней', 'ku-dir-btn ku-dir-kick'),
      );
      if (stage.id) {
        const hold = chipButton(stage.lock ? '🔒 Держу' : '🔓 Держать', 'dir-stage-lock', {}, stage.lock ? 'Летописец стадию не предлагает: нажми, чтобы отдать ему' : 'Не давать летописцу предлагать стадию', `ku-dir-btn${stage.lock ? ' on' : ''}`);
        hold.setAttribute('aria-pressed', String(Boolean(stage.lock)));
        moves.append(hold, chipButton('Сцена закончена', 'dir-stage-clear', {}, 'Снять лесенку: рассказчик пишет сцену как раньше'));
      }
      ladderCol.append(moves);
      const hint = node('span', 'ku-dir-caption ku-dice-hint', stage.id ? `Рассказчик получает: ${stage.ru || stage.hint}` : 'Лесенка не запущена: сцена пишется как обычно. Выбери стадию или нажми «Дальше ▸».');
      if (stage.id) hint.title = 'Один шаг за ответ. Летописец сам предложит следующую стадию плашкой под ответом, а ты можешь нажать «Дальше».';
      rollCol.append(hint);
    if (stage.id) {
      // The user's own line for the scene: it goes to the narrator with the stage until it is changed or emptied.
      const note = node('div', 'ku-dir-row ku-dir-field');
      note.append(textField('stage-note', ui.stageNote ?? stage.note ?? '', 'заметка к сцене, например: пусть он замирает, когда она касается шеи'), chipButton('Записать', 'dir-stage-note', {}, 'Заметка уйдёт рассказчику со стадией (Enter). Пустая снимает её'));
      rollCol.append(note);
    }
    }
    const top = node('div', 'ku-dir-row');
    top.append(
      chipButton(dice.picks.length ? '🎲 Перебросить' : '🎲 Бросить', 'dir-dice-roll', {}, 'Бросить заново всё, кроме закреплённого замком', 'ku-dir-btn ku-dir-kick'),
      chipButton(dice.sent ? '✓ Отправлено' : '▶ Отправить', 'dir-dice-send', {}, 'Поставить выбранное направлением на следующий ответ', `ku-dir-btn${dice.sent ? ' on' : ''}`),
      chipButton('Сбросить', 'dir-dice-clear', {}, 'Убрать выбранное и снять направление'),
    );
    foot.append(top);
    // Picks from a later stage wait here: «сейчас» lets one through at once.
    const held = dice.picks.filter(pick => pick.ahead);
    if (held.length) {
      const waiting = node('div', 'ku-dir-row ku-dice-held');
      waiting.append(node('span', 'ku-dir-caption ku-dice-label', '⏳ В запасе'));
      const chips = node('span', 'ku-dice-chips');
      for (const pick of held) chips.append(chipButton(`${pick.text} · сейчас`, 'dir-dice-release', { group: pick.group, option: pick.id }, 'Это дальше текущей стадии, рассказчик только подводит к нему. Нажми, чтобы он писал это уже сейчас', 'ku-dir-btn'));
      waiting.append(chips);
      rollCol.append(waiting);
    }
    // Tabs: «Все» (what goes for everyone in the scene) and one for each character: the buttons pressed under a name are for that character only.
    const people = dice.people ?? [];
    if (ui.diceWho && !people.some(person => person.id === ui.diceWho)) ui.diceWho = '';
    if (people.length > 1) {
      const tabs = node('div', 'ku-dir-row ku-dice-who');
      tabs.append(node('span', 'ku-dir-caption ku-dice-label', '👤 Для кого'));
      const names = node('span', 'ku-dice-chips');
      for (const [id, name] of [['', 'Все'], ...people.map(person => [person.id, person.name])]) {
        const count = id ? dice.picks.filter(pick => pick.who === id).length : 0;
        const tab = chipButton(`${name}${count ? ` · ${count}` : ''}`, 'dir-dice-who', { id }, id ? `Кнопки, нажатые здесь, относятся только к ${name}` : 'Кнопки для всех в сцене', `ku-dir-btn ku-dice-tab${ui.diceWho === id ? ' on' : ''}`);
        tab.setAttribute('aria-pressed', String(ui.diceWho === id));
        names.append(tab);
      }
      tabs.append(names);
      rollCol.append(tabs);
    }
    const burning = new Set(dice.picks.filter(pick => (pick.who ?? '') === ui.diceWho).map(pick => `${pick.group}:${pick.id}`));
    const aheadKeys = new Set(dice.picks.filter(pick => pick.ahead && (pick.who ?? '') === ui.diceWho).map(pick => `${pick.group}:${pick.id}`));
    // «Кто ведёт» is for the whole scene: it has no tab of a character
    for (const group of dice.groups.filter(item => shownHere(item) && !(ui.diceWho && item.id === 'initiative'))) {
      const row = node('div', 'ku-dir-row ku-dir-dice-row');
      const locked = dice.locked.includes(group.id);
      row.append(node('span', 'ku-dir-caption ku-dice-label', `${group.icon} ${group.label}`));
      const chips = node('span', 'ku-dice-chips');
      for (const option of group.options) {
        const on = burning.has(`${group.id}:${option.id}`);
        const chip = chipButton(option.text, 'dir-dice-pick', { group: group.id, option: option.id, who: ui.diceWho }, aheadKeys.has(`${group.id}:${option.id}`) ? 'Впереди текущей стадии: в запасе, пока сцена не дойдёт' : group.multi ? 'Можно выбрать несколько' : 'Выбрать (ещё раз: снять)', `ku-dir-btn ku-dice-chip${on ? ' on' : ''}${on && aheadKeys.has(`${group.id}:${option.id}`) ? ' ahead' : ''}`);
        chip.setAttribute('aria-pressed', String(on));
        chips.append(chip);
      }
      chips.append(chipButton('+', 'dir-dice-add-open', { group: group.id }, 'Добавить свой вариант', `ku-dir-btn ku-dir-add${ui.diceAdd === group.id ? ' on' : ''}`));
      row.append(chips,
        chipButton(locked ? '🔒' : '🔓', 'dir-dice-lock', { group: group.id }, locked ? 'Закреплено: бросок это не меняет' : 'Закрепить: бросок это не меняет', `ku-dir-btn${locked ? ' on' : ''}`),
        chipButton('↻', 'dir-dice-roll', { group: group.id }, 'Бросить заново только эту группу'));
      rollCol.append(row);
      if (ui.diceAdd === group.id) {
        const add = node('div', 'ku-dir-row ku-dir-field');
        add.append(textField('dice-add', ui.diceDraft, 'свой вариант: например, «под дождём»'), chipButton('Добавить', 'dir-dice-add-save', {}, 'Добавить в группу и выбрать (Enter)'));
        rollCol.append(add);
      }
    }
    rollCol.append(node('span', 'ku-dir-caption ku-dice-hint', dice.sent ? 'Выбранное ушло и действует на следующий ответ.' : 'Выбери или брось. «Отправить» поставит выбранное на следующий ответ.'));
    const cols = node('div', `ku-dice-cols${dice.stage ? ' with-ladder' : ''}`);
    cols.append(...(dice.stage ? [ladderCol] : []), rollCol);
    card.append(cols, foot);
    return card;
  }

  /**
   * «Что уходит модели»: what goes out with the next post, what went with the last request, which library entries went.
   * It lives in a tile of the panel (the strip above the message box is too small a target for it).
   */
  function sentDetails(view) {
    const director = view.director ?? {};
    // What goes out with the next post.
    const out = [];
    const stage = view.dice?.stage;
    if (stage?.id) out.push(`${stage.label}: ${stage.ru || stage.hint}${stage.note ? ` · заметка: ${stage.note}` : ''}`);
    const picks = view.dice?.picks ?? [];
    // Sent, it already stands among the queued directions above; only a roll that has not gone out is listed here.
    if (picks.length && !view.dice?.sent) {
      const text = picks.map(pick => pick.text).join(' · ');
      out.push(`🎲 ${text.length > 90 ? `${text.slice(0, 89)}…` : text}${view.dice.sent ? '' : ' (не отправлен)'}`);
    }
    const sendLine = node('span', 'ku-ss-out');
    sendLine.append(node('b', null, 'Уйдёт модели: '));
    if (out.length) for (const text of out) sendLine.append(node('span', 'ku-ss-tag', text));
    else if (!(director.cues ?? []).length) sendLine.append(node('span', 'ku-ss-none', 'ничего заготовленного'));
    const details = [sendLine];
    // What really went with the last request (read back from the prompt when it was built).
    if (view.lastSent) {
      const last = view.lastSent;
      const sent = [];
      if (last.stage) sent.push(`стадия «${last.stage.label}»${last.stage.note ? `, заметка «${last.stage.note}»` : ''}`);
      sent.push(...last.cues);
      const line = node('span', 'ku-ss-last');
      line.append(node('b', null, 'В последний запрос ушло: '), node('span', sent.length ? 'ku-ss-tag' : 'ku-ss-none', sent.length ? sent.join(' · ') : 'ничего от Закулисья, кроме обычной сцены'));
      details.push(line);
      // Library entries: the sections of the character cards and the place, so that «was it used» is seen, not guessed.
      const lib = node('span', 'ku-ss-last ku-ss-lib');
      lib.append(node('b', null, 'Из библиотеки ушло: '));
      let any = false;
      for (const card of last.cards ?? []) {
        const tag = node('span', card.sent.length ? 'ku-ss-tag' : 'ku-ss-none', card.sent.length ? `📇 ${card.name}: ${card.sent.join(', ')}` : `📇 ${card.name}: ничего`);
        if (card.held.length) tag.setAttribute('title', `Не ушло: ${card.held.map(item => `${item.title}${item.why ? ` (${item.why})` : ''}`).join('; ')}`);
        lib.append(tag);
        any = true;
      }
      if (last.cardsLimit) {
        const lost = (last.cardsLimit.parts ?? []).map(part => `${part.name}: ${part.title} (${part.size} зн.)`).join('; ');
        const tag = node('span', 'ku-ss-tag', `⚠ карточки упёрлись в лимит: занято ${last.cardsLimit.used} из ${last.cardsLimit.limit} зн.${lost ? `, не влезло: ${lost}` : `, не всё ушло у ${last.cardsLimit.names.join(', ')}`}. Лимит: Настройки → Знания и сцена → Карточки`);
        tag.setAttribute('title', 'Поднять можно в «Настройки → Что получает модель»');
        lib.append(tag);
        any = true;
      }
      if (last.cardsOff) { lib.append(node('span', 'ku-ss-none', '📇 карточки выключены в настройках')); any = true; }
      for (const miss of last.noCard ?? []) {
        const tag = node('span', 'ku-ss-none', miss.inLibrary ? `📇 ${miss.name}: карточка есть, но не подключена к нему` : `📇 ${miss.name}: карточки нет`);
        tag.setAttribute('title', miss.inLibrary ? 'Библиотека персонажей: включите переключатель на карточке, и она привяжется к этому персонажу чата' : 'В библиотеке нет карточки с таким именем или прозвищем');
        lib.append(tag);
        any = true;
      }
      if (last.place) { lib.append(node('span', 'ku-ss-tag', `📍 ${last.place.name || 'место'}${last.place.parts.length ? `: ${last.place.parts.join(', ')}` : ': только название'}`)); any = true; }
      for (const thing of last.things ?? []) { lib.append(node('span', 'ku-ss-tag', `👗 ${thing}`)); any = true; }
      if (!any) lib.append(node('span', 'ku-ss-none', 'ни одной карточки или локации'));
      details.push(lib);
    }
    if (view.build) details.push(node('span', 'ku-ss-ver', `Закулисье ${view.build}`));
    details.push(chipButton('Что получает модель ▸', 'studio', { tab: 'prompt' }, 'Страница со всеми блоками, которые Закулисье добавляет к запросу, и сколько токенов в каждом', 'ku-dir-btn ku-sb-go'));
    return details;
  }

  /** The strip above the message box is gone: everything it said (time, place, who is here) lives in the drawer. Old copies are taken off. */
  /** The heroes as small faces above the chat: bright on stage, dim near, a red line under those busy elsewhere. */
  function buildCastBar(view, director, cast, here) {
    const bar = node('div', 'ku-cast-row');
    const away = new Set((view.offstage ?? []).map(line => line.entityId));
    if (view.sceneBusy) bar.append(node('span', 'ku-cast-busy', '⏳'));
    if (!here.length) bar.append(node('span', 'ku-cast-empty', 'на сцене никого'));
    for (const person of cast) bar.append(personChip(person, director, away.has(person.id)));
    for (const pet of view.companions ?? []) bar.append(companionChip(pet));
    bar.append(chipButton('＋', 'dir-pop-others', {}, 'Позвать того, кого сейчас нет в сцене', `ku-cast-add${ui.pop === 'others' ? ' on' : ''}`));
    return bar;
  }

  function renderStrip() {
    document.getElementById(STRIP_ID)?.remove();
  }

  /** The drawer: a slim bar when closed; opened, it stays until its arrow is clicked. */
  function renderChips(view) {
    const show = view.chips && view.chatId !== '';
    if (!show) {
      hud.render({ show: false });
      document.getElementById(CHIPS_ID)?.remove();
      document.documentElement.style.removeProperty('--ku-rail-left');
      document.documentElement.style.removeProperty('--ku-rail-right');
      return;
    }
    // Other pieces keep clear of the rails (they read these two lengths); a rolled up drawer takes no room.
    document.documentElement.style.setProperty('--ku-rail-left', '0px');
    // one drawer only (2026-12-13): the right one of the old pair is gone; the variable stays for the pieces that still read it
    document.documentElement.style.setProperty('--ku-rail-right', '0px');
    document.getElementById('ku-scene-tech')?.remove();
    castIcons = true;
    renderDrawer(view, 'left');
  }

  /** A page of the drawer is a window of Закулисье: it floats, is dragged by its head and stretched by the corner; its place is remembered. */
  function makePanelWindow(panel, head) {
    const KEY = 'zakulisie-pane-window';
    const apply = box => {
      const width = Math.max(300, Math.min(window.innerWidth - 12, box.width));
      const height = Math.max(220, Math.min(window.innerHeight - 12, box.height));
      Object.assign(panel.style, {
        width: `${width}px`, height: `${height}px`,
        left: `${Math.max(0, Math.min(window.innerWidth - 80, box.left))}px`,
        top: `${Math.max(0, Math.min(window.innerHeight - 40, box.top))}px`,
      });
    };
    let box = { left: Math.max(20, Math.min(360, window.innerWidth - 440)), top: 90, width: 400, height: Math.min(620, Math.round(window.innerHeight * 0.7)) };
    try { const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (raw && [raw.left, raw.top, raw.width, raw.height].every(Number.isFinite)) box = raw; } catch { /* the first place is used */ }
    apply(box);
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight })); } catch { /* the place is not worth an error */ } };
    let drag = null;
    head.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button, input, select, textarea, a')) return;
      drag = { x: event.clientX - panel.offsetLeft, y: event.clientY - panel.offsetTop };
      head.setPointerCapture?.(event.pointerId);
    });
    head.addEventListener('pointermove', event => {
      if (!drag) return;
      panel.style.left = `${Math.max(0, Math.min(window.innerWidth - 80, event.clientX - drag.x))}px`;
      panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, event.clientY - drag.y))}px`;
    });
    head.addEventListener('pointerup', () => { if (drag) { drag = null; save(); } });
    try { if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (panel.offsetWidth > 0) save(); }).observe(panel); } catch { /* the size is kept at the next move */ }
  }

  function renderDrawer(view, side) {
    let bar = document.getElementById(CHIPS_ID);
    if (!bar) {
      bar = node('div', 'ku-director ku-side');
      bar.id = CHIPS_ID;
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Сцена и режиссура');
      const panel = node('div', 'ku-panel ku-win');
      const headElement = node('div', 'ku-dir-head ku-win-head');
      const body = node('div', 'ku-dir-body');
      body.append(node('div', 'ku-dir-inner'));
      panel.append(headElement, body);
      // One column of tabs beside the panel; under the tiles the little buttons of Закулисье (the sound, «пнуть») live in .pud-sidebar.
      const column = node('div', 'ku-rail2');
      // at the foot of the column: the arrow that rolls the whole drawer up, and brings it back
      column.append(node('div', 'ku-rail'), node('div', 'pud-sidebar'), chipButton('▴', 'dir-roll', { side, rolled: 'true' }, '', 'ku-roll'));
      bar.append(column, panel);
      makePanelWindow(panel, headElement);
      bar.addEventListener('input', onInput);
      bar.addEventListener('keydown', onKey);
      bar.addEventListener('dblclick', onDoubleClick);
      bar.addEventListener('change', onChange);
      document.body.append(bar);
    }
    const director = { cues: [], others: [], favorites: [], silenceAfter: 0, ...(view.director ?? {}) };
    const open = Boolean(director.open);
    const rolled = false; // the hub has no rolled-up state: the round button is always there
    bar.classList.toggle('open', open && !rolled);
    bar.classList.toggle('ku-rolled', rolled);
    const handle = bar.querySelector('.ku-roll');
    handle.textContent = rolled ? '▾' : '▴';
    handle.dataset.rolled = String(!rolled);
    handle.title = rolled ? 'Показать шторку' : 'Спрятать шторку наверх';
    handle.setAttribute('aria-label', handle.title);
    handle.setAttribute('aria-expanded', String(!rolled));
    const focused = document.activeElement?.dataset?.kuField ?? '';
    const caret = focused ? document.activeElement.selectionStart : null;
    // Read before anything is rebuilt: the same page drawn again stays where it was scrolled to.
    const scroller = bar.querySelector('.ku-dir-inner');
    const scrolled = { page: scroller.dataset.kuPage ?? '', top: scroller.scrollTop };

    const headElement = bar.querySelector('.ku-dir-head');
    // the short summary stands over the scene drawer only
    const places = [
    // the time, the weather and the place stand on the scene card of the dock, the kind of scene and the secrets on the buttons around the chat: the window's head repeats none of them
      ...(() => { try { const pick = extraPaneHooks.where?.(); return pick ? [pick] : []; } catch { return []; } })(),
    ];
    const cast = [...view.cast].sort((left, right) => Number(right.present) - Number(left.present));
    const inner = bar.querySelector('.ku-dir-inner');
    const here = cast.filter(item => item.present);
    const castBar = buildCastBar(view, director, cast, here);
    const LEGACY_PANE = { mode: 'who', heat: 'who', event: 'scene', calendar: 'time', weather: 'time', cycle: 'time' };
    const hiddenTiles = new Set(view.drawerHidden ?? []);
    const asked = ui.pane;
    const wanted = DOCK_PANES.includes(asked) ? 'who' : (LEGACY_PANE[asked] ?? (asked || 'who'));
    // the dice has its button always: the spark that starts an intimate scene is rolled before the scene is one
    const diceNow = Boolean(view.dice) || view.sceneMode === 'intim' || Boolean(view.dice?.stage?.id);
    const gone = hiddenTiles.has(TILE_OF_PANE[wanted] ?? wanted) || (wanted === 'dice' && !diceNow);
    // a switched-off page is not shown, even when it was the open one
    const pane = gone ? 'who' : wanted;
    const mode = view.sceneMode || 'calm';
    const tile = (icon, name, value, action, data, { on = false, kick = false, title = '', slot = '' } = {}) => {
      const button = chipButton('', action, data, title, `ku-tile${on ? ' on' : ''}${kick ? ' kick' : ''}`);
      button.append(tileGlyph('ku-tile-ico', slot, icon), node('span', 'ku-tile-name', name), node('span', 'ku-tile-val', value));
      if (action === 'dir-pane') button.setAttribute('aria-pressed', String(on));
      if (slot) button.dataset.slot = slot;
      return button;
    };
    // The tiles that hold tabs: one button for several pages (the pages that exist now), it opens the tab used last.
    const setupProgressText = () => (view.setup && view.setup.total ? `${view.setup.done}/${view.setup.total}` : '');
    const hasPage = id => OWN_PAGES.has(id) || extraPanes.has(id);
    const groupOf = id => PANE_GROUPS.find(group => id in group.members);
    const groupedIds = new Set(PANE_GROUPS.flatMap(group => Object.keys(group.members)));
    const groupTiles = () => PANE_GROUPS.flatMap(group => {
      const ids = Object.keys(group.members).filter(hasPage);
      if (!ids.length) return [];
      const current = ids.includes(pane) ? pane : (ids.includes(ui.groupTab?.[group.id]) ? ui.groupTab[group.id] : ids[0]);
      const button = tile(group.icon, group.name, group.id === 'setup' ? setupProgressText() : '', 'dir-pane', { pane: current }, { on: ids.includes(pane), title: group.title, slot: `tile-${group.id}` });
      button.dataset.members = ids.join(' ');
      return [button];
    });
    const extraTile = id => {
      const item = extraPanes.get(id);
      return item ? [tile(item.icon, item.name, (() => { try { return item.value?.() ?? ''; } catch { return ''; } })(), 'dir-pane', { pane: id }, { on: pane === id, title: item.title, slot: `tile-${id}` })] : [];
    };
    const group = id => groupTiles().filter(button => button.dataset.members.split(' ').some(member => PANE_GROUPS.find(item => item.id === id).members[member]));
    // the pages of other modules that have no set place stand after «Связи»
    const placed = new Set(['places', 'journey', 'threads', 'rumors', 'records', 'canon', 'chronicle', 'relgraph', ...groupedIds]);
    const grid = node('div', 'ku-dir-grid');
    // one drawer (2026-12-13): the scene on top, under the line the clock, the quests, the secrets, the settings
    grid.append(
      tile('👥', 'Сцена', `${view.sceneBusy ? '⏳ ' : ''}${here.length ? `${here.length} на сцене` : 'никого'}`, 'dir-pane', { pane: 'who' }, { on: pane === 'who' || Boolean(ui.selected), title: 'Сцена: кто на месте, погода сейчас, тип сцены и накал', slot: 'tile-who' }),
      ...(diceNow ? [tile('🎲', 'Кубик', '', 'dir-pane', { pane: 'dice' }, { on: pane === 'dice', title: 'Кубик близости', slot: 'tile-dice' })] : []),
      tile('🎬', 'Новый кадр', 'дальше', 'dir-pane', { pane: 'scene' }, { on: pane === 'scene', title: 'Что происходит дальше: новая сцена или событие, сразу или по плану', slot: 'tile-scene' }),
      tile('🎵', 'Медиа', view.songs?.playing?.length ? `▶ ${view.songs.playing.length}` : view.songs?.found?.some(item => !item.muted) ? 'слышно' : 'тихо', 'dir-pane', { pane: 'songs' }, { on: pane === 'songs', title: 'Песни: что звучит, кто поёт, какая узнана в постах', slot: 'tile-songs' }),
      tile('🩹', 'Состояние', view.states?.some(person => person.items.length || person.notes.length) ? 'есть' : 'в порядке', 'dir-pane', { pane: 'state' }, { on: pane === 'state', title: 'Состояние: временное (болезни, раны, эмоции, погода, женский журнал) с датой окончания, у каждого героя и у персоны', slot: 'tile-state' }),
      ...group('wardrobe'),
      ...extraTile('threads'),
      ...extraTile('records'),
      ...extraTile('canon'),
      ...group('trifles'),
      ...[...extraPanes.keys()].filter(id => !placed.has(id)).flatMap(extraTile),
      node('div', 'ku-rail-sep'),
      tile('🕐', 'Время', view.clock?.time || '', 'dir-pane', { pane: 'time' }, { on: pane === 'time', title: `Время, календарь, женский календарь и погода${view.clock?.time ? `: сейчас ${view.clock.time}` : ''}`, slot: 'tile-time' }),
      tile('🚩', 'Квесты', view.quests?.length ? `${view.quests.length} идут` : 'нет', 'dir-pane', { pane: 'quests' }, { on: pane === 'quests', title: 'Квесты: отметить шаг, ввести его в сюжет', slot: 'tile-quests' }),
      tile('🔒', 'Секреты', `${view.secrets || 0}${view.waitingReveals ? ` · ждут ${view.waitingReveals}` : ''}`, 'dir-pane', { pane: 'secrets' }, { on: pane === 'secrets', title: 'Секреты: кто что знает', slot: 'tile-secrets' }),
      ...extraTile('chronicle'),
      ...group('setup'),
      tile('▶', 'Пнуть', 'сейчас', 'dir-kick', {}, { kick: true, title: director.canKick ? 'Отправить: с твоим текстом из поля, а если оно пустое — без поста' : 'Сейчас идёт генерация', slot: 'tile-kick' }),
    );
    const heatCard = () => {
      const heat = view.heat ?? { value: 0, label: 'спокойно', lock: false, why: '' };
      const card = node('div', 'ku-dir-card ku-dir-heat');
      card.append(node('div', 'ku-dir-card-head', `🔥 Накал сцены: ${heat.value} · ${heat.label}`));
      const bar = node('div', 'ku-heat-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `Накал ${heat.value} из 100`);
      const fill = node('div', 'ku-heat-fill');
      fill.style.width = `${Math.max(0, Math.min(100, heat.value))}%`;
      bar.append(fill);
      card.append(bar);
      if (heat.why) card.append(node('span', 'ku-dir-caption', heat.why));
      const row = node('div', 'ku-dir-row');
      for (const delta of [-10, -5, 5, 10]) row.append(chipButton(`${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, 'dir-heat', { delta }, 'Поправить накал', 'ku-dir-btn'));
      for (const value of [0, 30, 60, 90]) row.append(chipButton(String(value), 'dir-heat', { value }, `Поставить ${value}`, 'ku-dir-btn'));
      card.append(row);
      const foot = node('div', 'ku-dir-row');
      const lock = chipButton(heat.lock ? '🔒 Держу' : '🔓 Держать', 'dir-heat-lock', {}, heat.lock ? 'Летописец накал не трогает: нажмите, чтобы отдать ему' : 'Не давать летописцу менять накал', `ku-dir-btn${heat.lock ? ' on' : ''}`);
      lock.setAttribute('aria-pressed', String(Boolean(heat.lock)));
      foot.append(lock, chipButton('Сбросить', 'dir-heat-clear', {}, 'Убрать накал и вернуть его летописцу'));
      card.append(foot, node('span', 'ku-dir-caption', 'Летописец сам оценивает накал после каждого ответа и снижает его только по причине в сюжете.'));
      return card;
    };
    const questsCard = () => {
      const card = node('div', 'ku-dir-card ku-dir-quests');
      card.append(node('div', 'ku-dir-card-head', '🚩 Квесты'));
      if (!view.quests?.length) card.append(node('span', 'ku-dir-caption', 'Сейчас ничего не идёт.'));
      card.append(chipButton('＋ Квест пинком', 'dir-quest-new', { push: 'yes' }, 'Откроет окно квеста: шаги, участники, награда. После сохранения первый шаг уйдёт со следующим ответом', 'ku-dir-btn'));
      for (const quest of view.quests ?? []) {
        const row = node('div', 'ku-dir-quest');
        const title = node('div', 'ku-dir-quest-title');
        title.append(node('b', null, `${quest.secret ? '🔒 ' : ''}${quest.name}`), node('span', 'ku-dir-caption', [quest.progress, quest.due].filter(Boolean).join(' · ')));
        row.append(title);
        // every step with its box, ticked and unticked right here; the one the story is at is marked
        const steps = node('div', 'ku-dir-quest-steps');
        for (const step of quest.steps ?? []) {
          const line = chipButton('', 'dir-quest-step', { questId: quest.id, stepId: step.id, done: String(!step.done) }, step.done ? 'Снять отметку' : 'Отметить шаг сделанным', `ku-dir-quest-line${step.done ? ' done' : ''}${step.id === quest.stepId ? ' now' : ''}`);
          line.setAttribute('role', 'checkbox');
          line.setAttribute('aria-checked', String(Boolean(step.done)));
          const mark = node('span', 'ku-dir-quest-box', step.done ? '☑' : '☐');
          mark.setAttribute('aria-hidden', 'true');
          line.append(mark, node('span', 'ku-dir-quest-step', step.text));
          steps.append(line);
        }
        if (steps.children.length) row.append(steps);
        else row.append(node('span', 'ku-dir-caption', 'Шагов у квеста нет.'));
        if (steps.children.length && !quest.stepId) row.append(node('span', 'ku-dir-caption', 'Все шаги отмечены: закрыть квест можно кнопкой «Открыть».'));
        const buttons = node('div', 'ku-dir-row');
        buttons.append(
          chipButton('▶ Ввести сейчас', 'dir-quest-push', { questId: quest.id }, 'Следующий ответ подаст этот шаг через сюжет', `ku-dir-btn${quest.pushed ? ' on' : ''}`),
          chipButton('Открыть', 'studio', { tab: 'quests' }, 'Страница квестов: закрыть, править, награда'),
        );
        row.append(buttons);
        card.append(row);
      }
      return card;
    };
    /** «Женский календарь» of the persona on the page «Время»: the month with the phases is the calendar above, here is what it does not say. */
    const SVG_NS = 'http://www.w3.org/2000/svg';
    /** A pregnancy test: a stick with a cap, a little window with two lines. */
    const pregnancyTestIcon = () => {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '1.25em');
      svg.setAttribute('height', '1.25em');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('class', 'ku-test-ico');
      const add = (tag, attrs) => { const element = document.createElementNS(SVG_NS, tag); for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value); svg.append(element); };
      add('rect', { x: 8.5, y: 1, width: 7, height: 5.5, rx: 1.2, fill: 'currentColor', opacity: '.5' });
      add('rect', { x: 7.5, y: 6, width: 9, height: 17, rx: 2.2, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' });
      add('rect', { x: 9.5, y: 9, width: 5, height: 6, rx: 1, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.1' });
      add('line', { x1: 10.4, y1: 10.8, x2: 13.6, y2: 10.8, stroke: 'currentColor', 'stroke-width': '1.3' });
      add('line', { x1: 10.4, y1: 13, x2: 13.6, y2: 13, stroke: 'currentColor', 'stroke-width': '1.3' });
      add('circle', { cx: 12, cy: 19, r: 1.2, fill: 'currentColor' });
      return svg;
    };
    const cycleCard = () => {
      const data = view.cycle;
      const fold = node('details', 'ku-dir-card ku-cycle');
      fold.open = ui.cycleOpen !== false;
      fold.addEventListener('toggle', () => { ui.cycleOpen = fold.open; });
      fold.append(node('summary', 'ku-dir-card-head', data.on && data.day ? `🌸 ${data.label} · день ${data.day} из ${data.length}` : '🌸 Женский календарь'));
      const act = (label, op, title, extra = {}, className = 'ku-dir-btn') => chipButton(label, 'dir-cycle', { op, ...extra }, title, className);
      const line = (...children) => { const row = node('div', 'ku-dir-row'); row.append(...children); return row; };
      const caption = text => node('span', 'ku-dir-caption', text);
      if (!(data.today > 0)) {
        fold.append(caption('Календарь живёт по дням истории: задайте день истории (двойной щелчок по «день …» вверху этой страницы).'));
        return fold;
      }
      if (!data.on) {
        fold.append(caption(`Цикл персоны (${data.name}) по дням истории, отметки о близости, тесты. Пока выключен: модели ничего не уходит.`), line(act('Начать вести', 'on', 'Включить календарь в этом чате', {}, 'ku-dir-btn ku-dir-kick')));
        return fold;
      }
      if (!data.monthOf) {
        const grid = node('div', 'ku-cycle-grid');
        for (const cell of data.cells) {
          const square = node('span', `ku-cycle-day ${data.stopped ? 'calm' : cell.phase}${cell.today ? ' today' : ''}`, String(cell.day));
          square.title = `День ${cell.day}: ${CYCLE_PHASES[cell.phase].ru.toLowerCase()}${cell.today ? ' (сегодня)' : ''}`;
          grid.append(square);
        }
        fold.append(grid, cycleLegend(), caption('Задайте дату истории, и дни цикла лягут на числа календаря.'));
      } else if (data.stopped) fold.append(caption('Цикл остановлен: даты впереди не считаются.'));
      else if (data.ahead?.length) {
        const ahead = node('details', 'ku-dir-more ku-cycle-ahead');
        ahead.open = Boolean(ui.cycleAhead);
        ahead.addEventListener('toggle', () => { ui.cycleAhead = ahead.open; });
        ahead.append(node('summary', null, 'Что впереди'));
        for (const item of data.ahead) {
          const row = node('div', 'ku-dir-row');
          row.append(node('span', `ku-cycle-dot ${item.phase}`), node('b', null, item.label), node('span', 'ku-dir-caption', `${item.now ? 'идёт: ' : ''}${item.from}${item.to ? ` — ${item.to}` : ''}`));
          ahead.append(row);
        }
        fold.append(ahead);
      }
      // the course of a known pregnancy: day and week, what she feels, what others notice
      if (data.course?.list?.length) {
        const course = node('details', 'ku-dir-more ku-cycle-course');
        course.open = ui.courseOpen !== false;
        course.addEventListener('toggle', () => { ui.courseOpen = course.open; });
        course.append(node('summary', null, `🤰 Симптомы по дням · день ${data.course.days}, ${data.course.week}-я неделя`));
        const list = node('div', 'ku-dir-sub');
        for (const item of data.course.list) {
          const row = node('div', `ku-course-row${item.now ? ' now' : ''}${item.done ? '' : ' ahead'}`);
          row.append(node('b', null, `День ${item.from} · ${item.week}-я нед.: `), document.createTextNode(item.ru));
          if (item.seenRu) row.append(node('span', 'ku-course-seen', ` — со стороны: ${item.seenRu}`));
          list.append(row);
        }
        course.append(list);
        // who knows: the narrator treats everyone else as not knowing
        const knownBy = data.course.knownBy ?? [];
        const names = [...new Set([...knownBy, ...(data.people ?? [])])];
        if (names.length) {
          const known = node('div', 'ku-dir-sub ku-cycle-knows');
          known.append(node('div', 'ku-dir-caption', knownBy.length ? 'О беременности знают (кроме неё):' : 'Пока не знает никто, кроме неё. Нажмите на тех, кому она рассказала или кто узнал сам:'));
          const row = node('div', 'ku-dir-row');
          for (const name of names) row.append(chipButton(`${knownBy.includes(name) ? '✓ ' : ''}${name}`, 'dir-cycle', { op: 'knows', value: name }, knownBy.includes(name) ? 'Знает: нажмите, чтобы убрать' : 'Не знает: нажмите, чтобы отметить', `ku-dir-btn${knownBy.includes(name) ? ' on' : ''}`));
          known.append(row);
          const here = (data.here ?? []).filter(name => !knownBy.includes(name));
          if (here.length) known.append(chipButton(`➕ Все, кто на сцене (${here.length})`, 'dir-cycle', { op: 'knows-many', value: here.join('\n') }, 'Отметить, что о беременности знают все, кто сейчас на сцене', 'ku-dir-btn'));
          course.append(known);
        }
        fold.append(course);
      }
      // the signs: only the chosen ones are on view, the rest hide in a list
      if (data.signs) {
        const chosen = data.signs.filter(sign => sign.on);
        const rest = data.signs.filter(sign => !sign.on);
        const seen = node('div', 'ku-dir-sub ku-cycle-signs');
        if (chosen.length || data.signText) {
          const chips = node('div', 'ku-dir-row');
          for (const sign of chosen) {
            const chip = act(`${sign.ru} ×`, 'sign', 'Убрать этот признак', { id: sign.id }, 'ku-chip on');
            chip.setAttribute('aria-pressed', 'true');
            chips.append(chip);
          }
          if (data.signText) chips.append(node('span', 'ku-chip on', data.signText));
          seen.append(chips);
        }
        if (rest.length) {
          const pick = node('details', 'ku-dir-more ku-sign-pick');
          pick.open = Boolean(ui.signPick);
          pick.addEventListener('toggle', () => { ui.signPick = pick.open; });
          pick.append(node('summary', null, '＋ Что заметно'));
          const list = node('div', 'ku-dir-row');
          for (const sign of rest) list.append(act(sign.ru, 'sign', 'Добавить: это заметно со стороны, модель получит', { id: sign.id }, 'ku-chip'));
          pick.append(list);
          seen.append(pick);
        }
        fold.append(seen);
      }
      for (const item of data.infections) fold.append(line(node('span', 'ku-dir-tag', `🦠 Проявилось: ${item.name}`), act('Вылечено', 'cure', 'Убрать эту болезнь', { id: item.id })));

      const partner = node('select', 'text_pole ku-dir-select');
      partner.dataset.kuField = 'cycle-partner';
      partner.setAttribute('aria-label', 'С кем');
      for (const [value, label] of [['', 'С кем: не указано'], ...data.people.map(name => [name, name])]) {
        const option = node('option', null, label);
        option.value = value;
        option.selected = value === (ui.cyclePartner ?? '');
        partner.append(option);
      }
      const pair = (...children) => { const row = node('div', 'ku-cycle-pair'); row.append(...children); return row; };
      const intimacy = node('div', 'ku-dir-sub ku-cycle-intimacy');
      intimacy.append(node('div', 'ku-dir-card-head', 'Была близость'), partner,
        pair(act('🛡 С защитой', 'act', 'Записать: без риска', { safe: 'true' }), act('⚠ Без защиты', 'act', 'Записать: расширение тайно бросит кубик на зачатие и болезни', { safe: 'false' })));
      fold.append(intimacy);
      if (data.acts.length) {
        const list = node('div', 'ku-dir-row ku-dir-queue');
        for (const item of data.acts) {
          const tag = node('span', 'ku-dir-tag');
          tag.append(node('span', null, `${item.safe ? '🛡' : '⚠'} ${item.ago === 0 ? 'сегодня' : `${item.ago} дн. назад`}${item.partner ? ` · ${item.partner}` : ''}`), chipButton('×', 'dir-cycle', { op: 'remove-act', id: item.id }, 'Отметка по ошибке: убрать вместе с тем, что выпало на кубике', 'ku-dir-fav-del'));
          list.append(tag);
        }
        intimacy.append(list);
      }
      // the tests are short buttons: a pregnancy test (a stick) and the blood analysis (a drop)
      const checks = node('div', 'ku-dir-row ku-cycle-checks');
      const testButton = act('', 'test', 'Тест на беременность: видит её через 12 дней после акта', {}, 'ku-dir-btn ku-cycle-test');
      testButton.append(pregnancyTestIcon());
      testButton.setAttribute('aria-label', 'Тест на беременность');
      const analysisButton = act('🩸', 'analysis', 'Анализы: видят заражение через 3 дня', {}, 'ku-dir-btn ku-cycle-test');
      analysisButton.setAttribute('aria-label', 'Анализы');
      checks.append(node('span', 'ku-dir-caption', 'Проверки:'), testButton, analysisButton);
      fold.append(checks);
      if (data.test) fold.append(caption(`Последний тест (${data.test.ago === 0 ? 'сегодня' : `${data.test.ago} дн. назад`}): ${data.test.positive ? 'две полоски' : 'отрицательный'}.`));
      // the children: after a birth (the pregnancy ends with it) or written in by hand
      const kids = node('div', 'ku-dir-sub ku-cycle-kids');
      kids.append(node('div', 'ku-dir-card-head', data.pregnant ? (data.dueIn ? `Дети · роды примерно через ${data.dueIn} дн.` : 'Дети · срок родов подошёл') : 'Дети'));
      for (const child of data.children ?? []) {
        const tag = node('span', 'ku-dir-tag');
        tag.append(node('span', null, `👶 ${child.name}${child.sex ? ` · ${child.sex}` : ''} · ${child.age} · ${child.stage}`), chipButton('×', 'dir-cycle', { op: 'child-remove', id: child.id }, 'Убрать ребёнка из календаря', 'ku-dir-fav-del'));
        const row = node('div', 'ku-dir-row ku-dir-queue'); row.append(tag); kids.append(row);
      }
      const childName = node('input', 'text_pole ku-dir-select');
      childName.type = 'text'; childName.maxLength = 40; childName.placeholder = 'Имя ребёнка'; childName.value = ui.childName ?? '';
      childName.dataset.kuField = 'cycle-childname'; childName.setAttribute('aria-label', 'Имя ребёнка');
      const childSex = node('select', 'text_pole ku-dir-select');
      childSex.dataset.kuField = 'cycle-childsex'; childSex.setAttribute('aria-label', 'Пол ребёнка');
      for (const [value, label] of [['', 'Пол: не указан'], ['girl', 'Девочка'], ['boy', 'Мальчик']]) { const option = node('option', null, label); option.value = value; option.selected = value === (ui.childSex ?? ''); childSex.append(option); }
      kids.append(childName, childSex);
      if (data.pregnant) kids.append(line(act('👶 Ребёнок родился', 'birth', 'Роды: рождается ребёнок, шесть недель цикл стоит, потом месячные вернутся. Модель узнаёт возраст ребёнка по дням истории и что он умеет', {}, 'ku-dir-btn ku-dir-kick')));
      else {
        const years = node('input', 'text_pole ku-dir-select');
        years.type = 'number'; years.min = '0'; years.max = '17'; years.placeholder = 'Сколько лет (0 — только что родился)'; years.value = ui.childYears ?? '';
        years.dataset.kuField = 'cycle-childyears'; years.setAttribute('aria-label', 'Возраст ребёнка в годах');
        kids.append(years, line(act('＋ Записать ребёнка', 'child-add', 'Ребёнок, который уже есть в истории: растёт сам по дням истории', {}, 'ku-dir-btn')));
      }
      fold.append(kids);
      if (data.pregnant) fold.append(line(act('Беременность прервалась', 'end-pregnancy', 'Потеря или прерывание: цикл начнётся заново с сегодняшнего дня')));
      else fold.append(line(act('Месячные начались', 'start-period', 'Сегодня первый день: цикл считается заново с него')));
      return fold;
    };
    /** The key to the colours of the calendar: the squares of the phases. */
    const cycleLegend = () => {
      const legend = node('div', 'ku-dir-row ku-cycle-legend');
      for (const [phase, label] of [['period', 'месячные'], ['fertile', 'фертильные'], ['ovulation', 'овуляция'], ['pms', 'ПМС']]) {
        const item = node('span', 'ku-cycle-key');
        item.append(node('span', `ku-cycle-day ${phase}`, ' '), node('span', 'ku-dir-caption', label));
        legend.append(item);
      }
      return legend;
    };
    /** The fine tuning of the women's calendar, away from the page of the time (tab «Чат» of the settings): the cycle, the days, the risk, the own sign. */
    const cycleSettingsCard = () => {
      const data = view.cycle;
      if (!data?.on) return null;
      const card = node('div', 'ku-dir-card ku-cycle-settings');
      card.append(node('div', 'ku-dir-card-head', '🌸 Женский календарь: тонкая настройка'));
      const number = (name, label, value, [min, max]) => {
        const input = node('input', 'text_pole ku-dir-input ku-dir-every');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.value = String(value);
        input.dataset.kuField = `cycle-${name}`;
        input.setAttribute('aria-label', label);
        const field = node('label', 'ku-cycle-field');
        field.append(node('span', 'ku-dir-caption', label), input);
        return field;
      };
      card.append(
        ...(data.today > 0 ? [number('day', 'Сегодня день цикла', data.day, [1, data.length])] : []),
        number('length', 'Длина цикла, дней', data.length, [21, 40]),
        number('period', 'Месячные, дней', data.period, [2, 8]),
        number('risk', 'Риск болезни без защиты, %', data.risk, [0, 100]),
      );
      const own = textField('cycle-sign-text', data.signText ?? '', 'свой признак: прихрамывает, прячет руки…');
      own.setAttribute('aria-label', 'Свой признак');
      const ownBox = node('label', 'ku-cycle-field wide');
      ownBox.append(node('span', 'ku-dir-caption', 'Свой признак, который заметят'), own);
      const send = chipButton(`${data.send ? '✓ ' : ''}Говорить модели`, 'dir-cycle', { op: 'send', send: String(!data.send) }, 'Модель получает день цикла и симптомы, а тайное с пометкой «никто в истории ещё не знает»', `ku-chip${data.send ? ' on' : ''}`);
      send.setAttribute('aria-pressed', String(data.send));
      const row = node('div', 'ku-dir-row');
      row.append(send, chipButton('Выключить календарь', 'dir-cycle', { op: 'off' }, 'Записи сохранятся, модели ничего не уходит', 'ku-dir-btn'));
      card.append(ownBox, row, node('span', 'ku-dir-caption', 'Список признаков, которые видны со стороны, выбирается на странице «Время».'));
      return card;
    };
    /** A date field: the native one for the earthly calendar, plain «ГГГГ-ММ-ДД» for a calendar of its own. */
    const dateField = (name, value, label) => {
      const input = node('input', 'text_pole ku-dir-input ku-cal-date');
      input.type = view.calendarCustom ? 'text' : 'date';
      input.placeholder = 'ГГГГ-ММ-ДД или 15.3.4136';
      input.value = value ?? '';
      input.dataset.kuField = name;
      input.setAttribute('aria-label', label);
      input.title = label;
      return input;
    };
    /** A month by dates with arrows. `mark(iso)` gives extra classes and a title; `action` is what a tap does. */
    const monthGrid = (month, { which, action, selected, mark }) => {
      const box = node('div', 'ku-cal-box');
      const head = node('div', 'ku-dir-row ku-cal-head');
      const first = month.cells.find(cell => cell.iso && !cell.other)?.iso ?? '';
      head.append(chipButton('◂', 'dir-month', { which, step: -1, from: first }, 'Месяц назад', 'ku-dir-btn'), node('b', 'ku-cal-title', month.title), chipButton('▸', 'dir-month', { which, step: 1, from: first }, 'Месяц вперёд', 'ku-dir-btn'));
      const grid = node('div', 'ku-cal-mini');
      grid.style.gridTemplateColumns = `repeat(${month.weekdays.length}, minmax(0, 1fr))`;
      for (const label of month.weekdays) grid.append(node('span', 'ku-cal-mini-head', label));
      for (const cell of month.cells) {
        if (!cell.iso) { grid.append(node('span', 'ku-cal-mini-cell other', '')); continue; }
        const extra = mark?.(cell.iso) ?? {};
        grid.append(chipButton(String(cell.day), action, { iso: cell.iso }, [extra.title, cell.count ? `Событий: ${cell.count}` : ''].filter(Boolean).join(' · ') || 'Открыть день', `ku-cal-mini-cell${cell.other ? ' other' : ''}${cell.today ? ' today' : ''}${cell.count ? ' has' : ''}${selected === cell.iso ? ' on' : ''}${extra.className ? ` ${extra.className}` : ''}`));
      }
      box.append(head, grid);
      return box;
    };
    /** The drop-down calendar of the time card: a month and a year to choose, a tap on a day sets today. */
    const datePicker = data => {
      const month = data.monthOf(pickIso(ui.pick));
      const box = node('div', 'ku-cal-box ku-pick');
      const head = node('div', 'ku-dir-row ku-cal-head');
      const select = node('select', 'text_pole ku-dir-input ku-pick-month');
      select.dataset.kuField = 'pick-month';
      select.setAttribute('aria-label', 'Месяц');
      data.months.forEach((name, index) => {
        const option = node('option', null, name);
        option.value = String(index + 1);
        select.append(option);
      });
      select.value = String(ui.pick.month);
      const year = node('input', 'text_pole ku-dir-input ku-pick-year');
      year.type = 'number';
      year.min = '1';
      year.max = '9999';
      year.value = String(ui.pick.year);
      year.dataset.kuField = 'pick-year';
      year.setAttribute('aria-label', 'Год');
      head.append(chipButton('◂', 'dir-pick-step', { step: -1 }, 'Месяц назад'), select, year, chipButton('▸', 'dir-pick-step', { step: 1 }, 'Месяц вперёд'));
      box.append(head);
      if (!month) return box;
      const grid = node('div', 'ku-cal-mini');
      grid.style.gridTemplateColumns = `repeat(${month.weekdays.length}, minmax(0, 1fr))`;
      for (const label of month.weekdays) grid.append(node('span', 'ku-cal-mini-head', label));
      for (const cell of month.cells) {
        if (!cell.iso || cell.other) { grid.append(node('span', 'ku-cal-mini-cell other', '')); continue; }
        grid.append(chipButton(String(cell.day), 'dir-pick-day', { iso: cell.iso }, 'Сделать этот день сегодняшним', `ku-cal-mini-cell${cell.today ? ' today' : ''}`));
      }
      box.append(grid);
      return box;
    };
    /** «Песни для рассказчика» looks like the player: the line of what sounds, a search, one list (pinned, noticed, favorites, the rest) with a star on each. */
    const songsCard = () => {
      const songs = view.songs ?? { enabled: false, playing: [], found: [], muted: [], library: [] };
      const people = [...(director.people ?? [])].sort((left, right) => Number(Boolean(right.persona)) - Number(Boolean(left.persona))).slice(0, 24);
      const root = node('div', 'pud-media-pane ku-dir-songs');
      const now = node('div', 'pud-media-now');
      now.append(node('span', `pud-media-nowtext${songs.playing.length ? '' : ' pud-media-idle'}`, songs.enabled ? (songs.playing.length ? `♪ ${songs.playing.map(item => item.title).join(', ')}` : 'Ничего не закреплено') : 'Песни выключены: «Мир → Песни»'));
      root.append(now);
      root.append(node('p', 'pud-media-hint', 'Песня подхватывается сама, когда в постах цитируют её строки или называют её. Закрепить нужно, если она звучит или поётся без цитат.'));
      const find = textField('song-find', ui.songFind, 'Поиск по названию и исполнителю');
      find.classList.add('pud-media-search');
      find.setAttribute('aria-label', 'Найти песню в библиотеке');
      root.append(find);
      const playing = new Map(songs.playing.map(item => [item.songId, item]));
      const found = new Map(songs.found.map(item => [item.songId, item]));
      const silenced = new Set(songs.muted.map(item => item.songId));
      const WHY = { lyrics: 'узнана по словам', title: 'узнана по названию', key: 'узнана по ключу' };
      const rank = item => (playing.has(item.songId) ? 0 : found.has(item.songId) ? 1 : item.favorite ? 2 : 3);
      const query = ui.songFind.trim().toLocaleLowerCase('ru-RU');
      const items = songs.library
        .filter(item => !query || `${item.title} ${item.artist}`.toLocaleLowerCase('ru-RU').includes(query))
        .map((item, index) => ({ item, index }))
        .sort((left, right) => rank(left.item) - rank(right.item) || left.index - right.index)
        .map(entry => entry.item);
      const list = node('div', 'pud-media-list');
      if (!songs.library.length) list.append(node('p', 'pud-media-empty', 'В библиотеке пока нет песен. Добавьте их на странице «Мир → Песни».'));
      else if (!items.length) list.append(node('p', 'pud-media-empty', 'Ничего не нашлось.'));
      for (const item of items) {
        const pin = playing.get(item.songId);
        const seen = found.get(item.songId);
        const muted = silenced.has(item.songId);
        const row = node('div', `pud-media-row${pin ? ' playing' : ''}${item.favorite ? ' pinned' : ''}`);
        const state = pin ? (pin.mode === 'sung' ? `поёт ${pin.singerId ? (people.find(person => person.id === pin.singerId)?.name ?? 'кто-то') : 'кто-то'}` : 'звучит')
          : muted ? 'заглушена в этом чате' : seen ? WHY[seen.why] ?? 'узнана' : '';
        const main = chipButton('', pin ? 'dir-song-unpin' : 'dir-song-pin', { songId: item.songId, mode: 'sound' }, pin ? 'Песня закреплена: нажми, чтобы убрать' : 'Закрепить: песня играет в сцене', 'pud-media-play');
        main.append(node('span', 'pud-media-title', item.title), node('span', 'pud-media-sub', [item.artist, state].filter(Boolean).join(' · ')));
        row.append(main);
        if (muted) row.append(chipButton('↺', 'dir-song-unmute', { songId: item.songId }, 'Снова узнавать эту песню в этом чате', 'pud-media-pin'));
        else if (seen && !pin) row.append(chipButton('✕', 'dir-song-mute', { songId: item.songId }, 'Это не та песня: не узнавать её в этом чате', 'pud-media-pin'));
        const star = chipButton(item.favorite ? '★' : '☆', 'dir-song-fav', { songId: item.songId }, item.favorite ? 'Убрать из избранного' : 'В избранное: песня выше в списке', 'pud-media-pin');
        star.setAttribute('aria-pressed', String(Boolean(item.favorite)));
        row.append(star);
        list.append(row);
        if (pin) {
          // who sings it: a line of chips under the song
          const how = node('div', 'ku-dir-row ku-song-how');
          const pressed = (button, on) => { button.setAttribute('aria-pressed', String(on)); return button; };
          how.append(pressed(chipButton('🔊 Звучит', 'dir-song-pin', { songId: item.songId, mode: 'sound' }, 'Песня играет в сцене: из колонки, на улице, по радио', `ku-dir-btn${pin.mode === 'sound' ? ' on' : ''}`), pin.mode === 'sound'));
          how.append(pressed(chipButton('🎤 Кто-то', 'dir-song-pin', { songId: item.songId, mode: 'sung', singerId: '' }, 'Её поёт кто-то из героев, модель решит кто', `ku-dir-btn${pin.mode === 'sung' && !pin.singerId ? ' on' : ''}`), pin.mode === 'sung' && !pin.singerId));
          for (const person of people) {
            const on = pin.mode === 'sung' && pin.singerId === person.id;
            how.append(pressed(chipButton(`🎤 ${person.name}`, 'dir-song-pin', { songId: item.songId, mode: 'sung', singerId: person.id }, `${person.name} поёт эту песню`, `ku-dir-btn${on ? ' on' : ''}`), on));
          }
          list.append(how);
        }
      }
      root.append(list);
      const add = chipButton('Библиотека ▸', 'studio', { tab: 'songs' }, 'Страница песен: описания, слова, ключи', 'pud-media-add');
      root.append(add);
      return root;
    };
    /** «Настройка чата» in the drawer: the steps of the guide, each one opens its page. */
    const setupCard = () => {
      const setup = view.setup;
      const card = node('div', 'ku-dir-card ku-dir-setup');
      card.append(node('div', 'ku-dir-card-head', '📋 Настройка чата'));
      if (!setup) { card.append(node('span', 'ku-dir-caption', 'Закулисье для этого чата выключено.')); return card; }
      card.append(node('span', 'ku-dir-caption', setup.done >= setup.total ? 'Обязательное настроено. Остальные шаги по желанию.' : `Обязательных шагов сделано: ${setup.done} из ${setup.total}.`));
      for (const step of setup.steps ?? []) {
        if (step.done === null || !BANNER_STEPS.has(step.id)) continue;
        const row = chipButton(`${step.done ? '✓ ' : '○ '}${step.title}${step.done || step.required ? '' : ' (по желанию)'}`, 'studio', { tab: step.tab }, 'Открыть страницу этого шага', `ku-dir-btn ku-sb-step${step.done ? ' done' : ''}`);
        card.append(row);
      }
      card.append(chipButton('Подробно ▸', 'studio', { tab: 'setup' }, 'Открыть «Настройка чата»: что нажать и зачем', 'ku-dir-btn ku-sb-go'));
      return card;
    };
    /**
     * «Время»: the whole page in one place (2026-12-13). On top: the little icons (dice, event, the big calendar),
     * the clock and the date in one row, «Сохранить», the time skip; under them the calendar in a fold (with the colours
     * of the women's days), then the women's calendar, then the weather. The day of the story is edited by a double click on «день N».
     */
    const timeCard = () => {
      const draft = clockDraft();
      const data = view.calendar;
      const card = node('div', 'ku-dir-card ku-dir-time ku-dir-calendar');
      const field = (name, value, placeholder, label) => {
        const input = textField(name, value, placeholder);
        input.setAttribute('aria-label', label);
        return input;
      };
      const tools = node('div', 'ku-dir-row ku-time-tools');
      const tool = (label, action, dataset, title) => {
        const button = chipButton(label, action, dataset, title, 'ku-dir-btn ku-time-tool');
        button.setAttribute('aria-label', title);
        return button;
      };
      if (view.datePick) tools.append(
        tool('🎲D', 'dir-random', { what: 'date' }, 'Случайный день года, который сейчас в календарике'),
        tool('🎲T', 'dir-random', { what: 'time' }, 'Случайное время суток'),
        tool('🎲All', 'dir-random', { what: 'all' }, 'Случайные дата, время и погода: ночью, утром, днём и вечером своя; у героини — и день женского календаря'),
      );
      if (data) tools.append(tool('＋', 'dir-cal-new', {}, 'Добавить событие: дату можно выбрать любую'));
      tools.append(tool('📖', 'studio', { tab: 'calendar' }, 'Открыть календарь: события, шаблоны, свой календарь'));
      card.append(tools);
      // the moment of the story: the day can be changed on the spot, by a double click
      const head = node('div', 'ku-dir-card-head ku-time-now');
      head.append(`🕑 ${[view.clock?.time, data?.today].filter(Boolean).join(' · ') || 'Время и дата не заданы'} · `);
      if (ui.dayEdit) {
        const input = field('clock-day', draft.day, 'день', 'Номер дня истории (Enter — записать, Esc — отмена)');
        input.classList.add('ku-time-dayfield');
        head.append(input);
        globalThis.requestAnimationFrame?.(() => { if (input.isConnected) { input.focus({ preventScroll: true }); input.select(); } });
      } else {
        const day = node('span', 'ku-time-day', view.clock?.day ? `день ${view.clock.day}` : 'день —');
        day.dataset.kuDbl = 'day';
        day.title = 'Двойной щелчок — изменить день истории';
        head.append(day);
      }
      card.append(head);
      const row = node('div', 'ku-time-row');
      const clockField = attachTimeMask(field('clock-time', draft.time, '__:__', 'Время, часы и минуты'));
      clockField.classList.add('ku-time-clock');
      row.append(clockField, dateField('cal-today', ui.calToday ?? data?.todayIso ?? '', 'Какое сегодня число в истории'));
      card.append(row);
      // without a calendar date the day may still be named by words
      if (!data) card.append(field('clock-label', draft.label, 'или словами: вторник, 8 апреля', 'Дата или день недели'));
      card.append(chipButton('Сохранить', 'dir-clock-save', {}, 'Записать время и дату (Enter)', 'ku-dir-btn ku-dir-kick'));
      const skipRow = node('div', 'ku-dir-row');
      skipRow.append(node('span', 'ku-dir-caption', '⏭ Таймскип:'));
      for (const [label, kind, hint] of [['+1 ч', 'hour', 'час спустя'], ['до вечера', 'evening', 'до 18:00'], ['до утра', 'morning', 'до 08:00'], ['+1 день', 'day', 'то же время на следующий день']]) {
        skipRow.append(chipButton(label, 'dir-timeskip', { kind }, `Сдвинуть часы (${hint}) и сразу продолжить историю с нового момента`, 'ku-dir-btn'));
      }
      card.append(skipRow);
      // the calendar folds: the little «choose a date» calendar and the month live inside
      const fold = node('details', 'ku-dir-more ku-time-fold');
      fold.open = Boolean(ui.calOpen);
      fold.addEventListener('toggle', () => { ui.calOpen = fold.open; });
      fold.append(node('summary', null, '📅 Календарь'));
      card.append(fold);
      if (view.datePick) {
        const open = chipButton('📅', 'dir-pick-open', {}, 'Выбрать дату: выпадающий календарик этой истории', `ku-dir-btn ku-time-tool${ui.pick ? ' on' : ''}`);
        open.setAttribute('aria-expanded', String(Boolean(ui.pick)));
        open.setAttribute('aria-label', 'Выбрать дату');
        fold.append(open);
        if (ui.pick) fold.append(datePicker(view.datePick));
      }
      if (!data) {
        fold.append(node('span', 'ku-dir-caption', 'Задайте дату, и здесь появится календарь с событиями.'));
        return card;
      }
      const month = (ui.calMonth && data.monthOf?.(ui.calMonth)) || data.month;
      const cycleOn = Boolean(view.cycle?.on && view.cycle.phaseOn);
      const phases = cycleOn ? iso => { const found = view.cycle.phaseOn(iso); return found?.phase ? { className: `cyc-${found.phase}`, title: found.label } : {}; } : undefined;
      fold.append(monthGrid(month, { which: 'calMonth', action: 'dir-cal-day', selected: ui.calDay, mark: phases }));
      if (cycleOn && !view.cycle.stopped) fold.append(cycleLegend());
      const form = ui.calForm;
      if (form) {
        const input = (name, value, placeholder, type = 'text') => { const box = node('input', 'text_pole ku-dir-input'); box.type = type; box.value = value ?? ''; box.placeholder = placeholder; box.dataset.kuField = name; return box; };
        const select = (name, options, value) => { const box = node('select', 'text_pole'); box.dataset.kuField = name; for (const [key, label] of options) { const option = node('option', null, label); option.value = String(key); option.selected = String(key) === String(value); box.append(option); } return box; };
        const formRow = node('div', 'ku-dir-row ku-cal-form');
        formRow.append(
          input('cal-title', form.title, 'Что случится'), dateField('cal-date', form.date, 'Дата события'), input('cal-time', form.time, 'время', 'time'),
          select('cal-kind', [['', 'Обычное'], ...Object.entries(KIND_LABELS)], form.kind ?? ''), select('cal-intensity', [[1, 'слабо'], [2, 'заметно'], [3, 'сильно']], form.intensity ?? 2),
          chipButton(form.id ? 'Сохранить' : 'Добавить', 'dir-cal-save', {}, 'Записать событие', 'ku-dir-btn ku-sb-go'), chipButton('Отмена', 'dir-cal-cancel', {}, 'Закрыть форму', 'ku-dir-btn'),
        );
        card.append(formRow);
      }
      if (ui.calDay) {
        const day = node('div', 'ku-cal-day');
        day.append(node('b', null, ui.calDay.split('-').reverse().join('.')));
        const events = month.days?.[ui.calDay] ?? [];
        if (!events.length) day.append(node('span', 'ku-dir-caption', ' ничего не записано'));
        for (const event of events) {
          const eventRow = node('div', 'ku-dir-row');
          eventRow.append(node('span', null, `${event.time ? `${event.time} ` : ''}${event.title}`), node('span', 'ku-dir-caption', event.kind ? ` · ${KIND_LABELS[event.kind] ?? ''}` : ''));
          if (event.fromQuest) eventRow.append(chipButton('К квестам', 'studio', { tab: 'quests' }, 'Срок записан у квеста', 'ku-dir-btn'));
          else eventRow.append(chipButton('✎', 'dir-cal-edit', { id: event.id }, 'Изменить', 'ku-dir-btn'), chipButton('×', 'dir-cal-del', { id: event.id }, 'Удалить событие', 'ku-dir-btn'));
          day.append(eventRow);
        }
        // the women's calendar speaks about the chosen day too: which day of the cycle it is, and «the period began here»
        const picked = cycleOn ? view.cycle.phaseOn(ui.calDay) : null;
        if (picked?.number) {
          day.append(node('span', 'ku-dir-caption', `день цикла ${picked.number}${picked.label ? `, ${picked.label.toLowerCase()}` : ''}`));
          if (picked.past) day.append(chipButton('Месячные начались в этот день', 'dir-cycle', { op: 'start-on', value: String(picked.day) }, 'Пересчитать цикл от этой даты', 'ku-dir-btn'));
        }
        card.append(day);
      }
      if (!data.next.length) card.append(node('span', 'ku-dir-caption', 'Ближайшие две недели: ничего не запланировано.'));
      for (const event of data.next) {
        const eventRow = node('div', 'ku-dir-cal-row');
        eventRow.append(node('b', null, event.when), node('span', null, ` ${event.title}`), ...(event.kind ? [node('span', 'ku-dir-caption', ` · ${event.kind}`)] : []));
        card.append(eventRow);
      }
      return card;
    };
    /** «Рост»: the people side by side, their bars to scale, the tallest first; a height may be corrected under each. */
    const heightCard = () => {
      const everybody = view.heights ?? [];
      const shown = everybody.filter(person => ui.heightAll || person.present || person.persona).sort((left, right) => (right.cm || 0) - (left.cm || 0));
      const fold = node('details', 'ku-dir-card ku-heights');
      fold.open = Boolean(ui.heightOpen);
      fold.addEventListener('toggle', () => { ui.heightOpen = fold.open; });
      const known = shown.filter(person => person.cm);
      fold.append(node('summary', 'ku-dir-card-head', known.length > 1 ? `📏 Рост: выше всех ${known[0].name}` : '📏 Рост'));
      const scope = node('div', 'ku-dir-row');
      for (const [all, label] of [[false, 'На сцене'], [true, 'Все в чате']]) scope.append(chipButton(label, 'dir-height-all', { all: String(all) }, '', `ku-dir-seg${Boolean(ui.heightAll) === all ? ' on' : ''}`));
      const send = view.sendHeights !== false;
      const sendButton = chipButton(`${send ? '✓ ' : ''}Говорить модели`, 'dir-height-send', { send: String(!send) }, 'Модель получает строку «кто кого выше» по тем, кто в сцене (вместе с блоком «кто что знает»)', `ku-chip${send ? ' on' : ''}`);
      sendButton.setAttribute('aria-pressed', String(send));
      scope.append(sendButton);
      const row = node('div', 'ku-heights-row');
      const tallest = known[0]?.cm ?? 0;
      shown.forEach(person => {
        const column = node('div', `ku-height${person.cm ? '' : ' unknown'}`);
        column.title = person.cm ? `${person.name}: ${person.cm} см${person.manual ? ' (вписано вручную)' : ' (из карточки)'}${tallest > person.cm ? `, на ${tallest - person.cm} см ниже, чем ${known[0].name}` : ''}` : `${person.name}: рост в карточке не найден, впишите`;
        const stand = node('div', 'ku-height-stand');
        const bar = node('div', 'ku-height-bar');
        bar.style.height = person.cm && tallest ? `${Math.max(6, Math.round(person.cm / tallest * 100))}%` : '0';
        if (person.portrait) { const image = node('img', 'ku-height-face'); image.src = person.portrait; image.alt = ''; bar.append(image); }
        stand.append(bar);
        const input = node('input', 'text_pole ku-dir-input ku-height-cm');
        input.type = 'number';
        input.min = '20';
        input.max = '1000';
        input.value = ui.heightDraft?.[person.id] ?? (person.cm ? String(person.cm) : '');
        input.placeholder = 'см';
        input.dataset.kuField = `height-${person.id}`;
        input.setAttribute('aria-label', `Рост, см: ${person.name}`);
        column.append(stand, input, node('span', 'ku-height-name', person.name));
        if (person.manual) column.append(chipButton('↺', 'dir-height-reset', { entityId: person.id }, 'Убрать вписанное: брать рост из карточки', 'ku-dir-fav-del'));
        row.append(column);
      });
      fold.append(scope, shown.length ? row : node('span', 'ku-dir-caption', 'На сцене никого.'), node('span', 'ku-dir-caption', 'Рост берётся из «Внешности» карточки. Если там словами или неверно, впишите число под столбиком.'));
      return fold;
    };
    /**
     * The drawer's weather: what is in force, the week ahead (click a day to start from it), how many days, the temperature and words,
     * and the eight kinds: a kind goes onto every chosen day. By default it is «today, one day», like before.
     */
    const weatherCard = (part = 'rest') => {
      const card = node('div', 'ku-dir-card ku-dir-weather');
      const now = view.weather;
      const info = now ? WEATHER_KINDS[now.kind] : null;
      const SOURCE = { lock: 'держится', set: 'выбрана', scenario: 'заготовка', forecast: 'по прогнозу' };
      const tempOf = value => (value == null ? '' : `${value > 0 ? '+' : ''}${value}°`);
      // the board on top, as on a phone: now, the day by hours, the warnings and what is going to change
      const board = node('div', 'ku-wx-board');
      board.append(node('div', 'ku-dir-card-head ku-wx-place', info ? `Сегодня · ${now.manual ? 'вручную' : (SOURCE[now.source] ?? '')}${now.scenario && !now.manual ? ` «${now.scenario}»` : ''}` : '🌤 Погоды пока нет'));
      if (now) {
        const main = node('div', 'ku-wx-main');
        const words = node('div', 'ku-wx-about');
        words.append(node('b', 'ku-wx-kindname', info?.label ?? ''));
        if (now.text) words.append(node('p', 'ku-wx-words', now.text));
        main.append(node('span', 'ku-wx-big', info?.icon ?? '·'), node('span', 'ku-wx-deg', tempOf(now.temp)), words);
        board.append(main);
        for (const item of now.alerts ?? []) {
          const alert = node('div', 'ku-wx-alert');
          alert.setAttribute('role', 'alert');
          alert.append(node('b', null, `⚠ ${item.when === 'today' ? 'Сегодня' : 'Завтра'}${item.at !== '00:00' ? ` с ${item.at}` : ''}: ${item.title.toLowerCase()}`), node('span', null, item.advice));
          board.append(alert);
        }
        if (now.parts?.length > 1) {
          const parts = node('div', 'ku-wx-parts');
          for (const item of now.parts) {
            const cell = node('div', `ku-wx-partcell${(item.on ?? item.part === view.dayPart) ? ' on' : ''}`);
            cell.title = WEATHER_KINDS[item.kind]?.label ?? '';
            cell.append(node('span', 'ku-wx-lab', item.label), node('span', 'ku-wx-ico', WEATHER_KINDS[item.kind]?.icon ?? '·'), node('span', 'ku-wx-t', tempOf(item.temp)));
            parts.append(cell);
          }
          board.append(parts);
        }
        const changes = now.changes ?? (now.later ?? []).map(item => `С ${item.at}: ${(WEATHER_KINDS[item.kind]?.label ?? '').toLowerCase()}${item.temp == null ? '' : `, ${tempOf(item.temp)}`}`);
        for (const line of changes) board.append(node('span', 'ku-dir-caption ku-wx-change', line));
        if (now.climate && (now.source === 'forecast' || now.source === 'scenario')) board.append(node('span', 'ku-dir-caption', `Климат «${now.climate}»`));
        const warn = chipButton(view.weatherAlerts === false ? '📱 Предупреждения выключены' : '📱 Предупреждения включены', 'dir-weather-alerts', {}, 'Когда погода по-настоящему плохая, предупреждение получают персонажи (модель), всплывает у тебя и видно в телефоне', `ku-dir-seg${view.weatherAlerts === false ? '' : ' on'}`);
        warn.setAttribute('aria-pressed', String(view.weatherAlerts !== false));
        board.append(warn);
      }
      // «board»: only the board, for the page «Сцена»; «rest»: everything under it, for the page «Время»
      if (part === 'board') return now ? (card.append(board), card) : null;
      // the climate of the place: the forecast and the random days count from it
      if ((view.weatherClimates ?? []).length) {
        const climate = node('select', 'text_pole ku-dir-select ku-wx-climate');
        climate.dataset.kuField = 'wx-climate';
        climate.setAttribute('aria-label', 'Климат');
        climate.title = 'Климат места: по нему считается прогноз и «случайные дни»';
        const none = node('option', null, 'Климат не выбран');
        none.value = '';
        climate.append(none);
        for (const item of view.weatherClimates) { const option = node('option', null, `Климат: ${item.name}`); option.value = item.id; climate.append(option); }
        climate.value = view.weatherClimateId ?? '';
        const climateRow = node('div', 'ku-dir-row ku-wx-climaterow');
        climateRow.append(node('span', 'ku-dir-caption', '🌍 Климат места:'), climate);
        card.append(climateRow);
        if (!view.weatherClimateId) card.append(node('span', 'ku-dir-caption', 'Климат не выбран: прогноз и «случайная погода» не посчитаются, пока не выберешь.'));
      }
      const today = view.weatherDay ?? 0;
      const week = view.weatherWeek ?? [];
      if (today > 0 && week.length) {
        card.append(node('span', 'ku-dir-caption', 'Для каких дней (нажми день, с которого начать):'));
        const strip = node('div', 'ku-wx-strip');
        for (const item of week) {
          const offset = item.day - today;
          const inside = offset >= ui.wxFrom && offset < ui.wxFrom + ui.wxDays;
          const day = chipButton('', 'dir-wx-from', { from: offset }, `${offset === 0 ? 'Сегодня' : item.label}: начать с этого дня`, `ku-wx-day${inside ? ' on' : ''}${offset === ui.wxFrom ? ' first' : ''}`);
          day.setAttribute('aria-pressed', String(inside));
          day.append(node('span', 'ku-wx-lab', offset === 0 ? 'сегодня' : offset === 1 ? 'завтра' : item.label), node('span', 'ku-wx-ico', WEATHER_KINDS[item.kind]?.icon ?? '·'), node('span', 'ku-wx-t', tempOf(item.temp)));
          strip.append(day);
        }
        const spans = node('div', 'ku-dir-row');
        spans.append(node('span', 'ku-dir-caption', 'Сколько дней:'));
        for (const [days, label] of [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [7, 'неделя'], [14, '2 нед.']]) {
          spans.append(chipButton(label, 'dir-wx-days', { days }, days === 1 ? 'Только этот день' : `${days} дней подряд`, `ku-dir-seg${ui.wxDays === days ? ' on' : ''}`));
        }
        const custom = node('input', 'text_pole ku-dir-input ku-wx-count');
        custom.type = 'number';
        custom.min = '1';
        custom.max = '31';
        custom.value = String(ui.wxDays);
        custom.dataset.kuField = 'wx-count';
        custom.setAttribute('aria-label', 'Сколько дней, числом');
        spans.append(custom);
        const dice = chipButton(`🎲 Случайная погода: ${ui.wxDays} дн.`, 'dir-wx-random', {}, 'Придумать погоду на выбранные дни по климату: ночь, утро, день и вечер, каждый раз по-новому', 'ku-dir-btn ku-wx-random');
        card.append(strip, spans, dice);
      }
      const fields = node('div', 'ku-dir-row ku-dir-field');
      const temp = node('input', 'text_pole ku-dir-input ku-wx-temp');
      temp.type = 'number';
      temp.min = '-60';
      temp.max = '60';
      temp.value = ui.wxTemp;
      temp.placeholder = '°C';
      temp.dataset.kuField = 'wx-temp';
      temp.setAttribute('aria-label', 'Температура, градусы');
      temp.title = 'Температура. Пусто — как даёт прогноз';
      const words = textField('wx-text', ui.wxText, 'как выглядит: моросит, лужи');
      words.setAttribute('aria-label', 'Как выглядит погода');
      fields.append(temp, words, chipButton('✓', 'dir-wx-apply', {}, now ? 'Применить температуру и слова к текущей погоде на выбранные дни (Enter)' : 'Сначала выберите, какая погода', 'ku-dir-btn'));
      const row = node('div', 'ku-dir-row ku-wx-kinds');
      for (const id of WEATHER_KIND_IDS) {
        const on = now?.kind === id && ui.wxFrom === 0;
        const button = chipButton(WEATHER_KINDS[id].icon, 'dir-weather', { kind: id }, `${WEATHER_KINDS[id].label}: на выбранные дни`, `ku-dir-btn ku-wx-kind${on ? ' on' : ''}`);
        button.setAttribute('aria-pressed', String(on));
        button.setAttribute('aria-label', WEATHER_KINDS[id].label);
        row.append(button);
      }
      const tools = node('div', 'ku-dir-row ku-wx-tools');
      if (now && ui.wxFrom === 0 && ui.wxDays === 1) {
        const locked = now.source === 'lock';
        const lockButton = chipButton(locked ? '🔒' : '🔓', 'dir-weather-lock', {}, locked ? 'Погода держится: нажмите, чтобы отпустить' : 'Держать эту погоду: летописец и прогноз её не меняют', `ku-dir-btn ku-wx-tool${locked ? ' on' : ''}`);
        lockButton.setAttribute('aria-label', locked ? 'Погода держится' : 'Держать погоду');
        lockButton.setAttribute('aria-pressed', String(locked));
        tools.append(lockButton);
      }
      const reset = chipButton('↺', 'dir-weather-clear', {}, 'Сбросить: снять ручную погоду и заготовки с выбранных дней, они снова считаются по прогнозу', 'ku-dir-btn ku-wx-tool');
      reset.setAttribute('aria-label', 'Сбросить погоду');
      tools.append(reset);
      const calendarButton = chipButton('📅', 'studio', { tab: 'calendar' }, 'Календарь с погодой по дням: на любое число или промежуток, заготовки на 1, 3 и 7 дней, сочинить прогноз', 'ku-dir-btn ku-wx-tool ku-wx-calendar');
      calendarButton.setAttribute('aria-label', 'Открыть календарь и погоду');
      tools.append(calendarButton);
      card.append(fields, row, tools);
      if (today > 0) card.append(node('span', 'ku-dir-caption', ui.wxFrom === 0 && ui.wxDays === 1 ? 'Выбери погоду: она встанет на сегодня. Чтобы на несколько дней или на завтра — выбери дни выше.' : 'Выбери погоду: она встанет на отмеченные дни.'));
      return card;
    };
    // The pages are icons in the right columns (2026-12-18; the round hub is gone). A new frame, between them and canon are not windows: they are
    // the drawers of the dock at the left wall, glued above the scene card.
    const hudTiles = { secrets: null, quests: null, setup: null };
    const dockHeads = {};
    const others = [];
    for (const child of grid.children) {
      const key = child.dataset?.members ? (TILE_OF_PANE[child.dataset.pane] ?? child.dataset.pane) : child.dataset?.pane;
      if (key && key !== 'who' && hiddenTiles.has(key)) continue;
      const tilePane = child.dataset?.pane;
      if (DOCK_PANES.includes(tilePane)) dockHeads[tilePane] = child;
      else if (tilePane === 'secrets') hudTiles.secrets = child;
      else if (tilePane === 'quests') hudTiles.quests = child;
      else if (tilePane === 'chronicle') continue;
      else if (tilePane === 'who') { child.hidden = true; others.push(child); } // the scene stands in the dock: the old page stays reachable, but has no icon
      else if (child.dataset?.members?.split(' ').includes('setup')) hudTiles.setup = child;
      else if (child.dataset?.kuAction) others.push(child);
    }
    bar.querySelector('.ku-rail').replaceChildren();
    bar.classList.add('ku-hub-mode');
    const bookItem = extraPanes.get('chronicle');
    const hudRight = [];
    if (bookItem) {
      const book = chipButton('📖', 'dir-book', {}, bookOpen ? 'Хроника открыта: нажми, чтобы закрыть окно' : 'Хроника: открыть окно (оно стоит, пока снова не нажмёшь на книжечку)', `ku-hud-btn ku-hud-book${bookOpen ? ' on' : ''}`);
      book.append(node('span', 'ku-hud-ribbon'));
      book.setAttribute('aria-pressed', String(bookOpen));
      book.classList.toggle('on', bookOpen);
      hudRight.push(book);
    }
    // an icon has no words: the name and the state go to its hint
    for (const tile of [hudTiles.secrets, hudTiles.quests, hudTiles.setup, ...others]) {
      if (!tile) continue;
      const name = tile.querySelector('.ku-tile-name')?.textContent ?? '';
      const value = tile.querySelector('.ku-tile-val')?.textContent ?? '';
      tile.title = [[name, value].filter(Boolean).join(' · '), tile.title].filter(Boolean).join(' — ');
      tile.setAttribute('aria-label', name || tile.title);
      tile.classList.add('ku-hud-btn');
      hudRight.push(tile);
    }
    // the right side stands in two columns: the pages (book, secrets, quests, settings) and the kind of scene with the heat meter
    const hudModes = [];
    for (const [id, label] of Object.entries(MODE_LABEL)) {
      const button = chipButton(MODE_MARK[id], 'dir-mode', { mode: id }, `${label}: ${MODE_HINT[id]}`, `ku-hud-btn${mode === id ? ' on' : ''}`);
      button.setAttribute('aria-pressed', String(mode === id));
      hudModes.push(button);
    }
    {
      const heat = view.heat ?? { value: 0, label: 'спокойно', lock: false };
      const meter = node('div', `ku-heat-meter${heat.lock ? ' locked' : ''}`);
      meter.dataset.kuMenu = 'heat';
      meter.title = `Накал ${heat.value} · ${heat.label}${heat.lock ? ' · держится' : ''} — правая кнопка: поправить`;
      meter.setAttribute('role', 'img');
      meter.setAttribute('aria-label', `Накал ${heat.value} из 100`);
      const fill = node('div', 'ku-heat-fill-v');
      fill.style.height = `${Math.max(0, Math.min(100, heat.value))}%`;
      meter.append(fill);
      hudModes.push(meter, node('span', 'ku-heat-num', String(heat.value)));
    }
    const stack = (items, name) => { const box = node('div', `ku-hud-stack ${name}`); box.append(...items); return box; };
    let popover = null;
    let popTitle = '';
    if (ui.pop === 'hero' && ui.selected) {
      const savedPane = ui.pane;
      ui.pane = ui.popPane;
      try { popover = characterMenu(director); } finally { ui.pane = savedPane; }
      if (!popover) ui.pop = '';
      popTitle = lastMenu?.name ?? '';
    } else if (ui.pop === 'others') { popover = othersMenu(director); popTitle = 'Позвать в сцену'; }
    else if (ui.pop === 'heat') { popover = heatCard(); popTitle = 'Накал сцены'; }
    // The dock at the left wall: the drawers (what is rolled down is built, the rest is only a header) and the scene card under them.
    const scrolls = {};
    for (const scroller of document.querySelectorAll('#ku-dock .ku-dk-inner')) scrolls[scroller.dataset.dock] = scroller.scrollTop;
    const dockNodes = [];
    // While she types in a drawer it is not built anew: the caret, the place in the text and the stretched field stay as they are.
    const writing = document.activeElement?.matches?.('textarea, input[type="text"]') ? document.activeElement.closest('#ku-dock .ku-dk-drawer') : null;
    // «Близость»: a drawer above the canon while the scene is intimate (or a stage is running)
    if (view.dice) {
      const head = chipButton('', 'dir-pane', { pane: 'dicebar' }, 'Кубик близости: стадия, участники, варианты', 'ku-tile');
      head.append(tileGlyph('ku-tile-ico', '', '🎲'), node('span', 'ku-tile-name', 'Близость'), node('span', 'ku-tile-val', view.dice.stage?.label || ''));
      dockHeads.dicebar = head;
    }
    for (const id of ['dicebar', 'canon', 'records', 'scene']) {
      const head = dockHeads[id];
      if (!head) continue;
      const opened = Boolean(dockOpen[id]);
      if (opened && writing?.dataset.dock === id && writing.dataset.chat === String(view.chatId ?? '')) { dockNodes.push(writing); continue; }
      head.classList.add('ku-dk-head');
      head.setAttribute('aria-expanded', String(opened));
      head.setAttribute('aria-pressed', String(opened));
      head.classList.toggle('on', opened);
      head.append(node('span', 'ku-dk-chev', opened ? '▾' : '▴'));
      const drawerInner = node('div', 'ku-dk-inner');
      drawerInner.dataset.dock = id;
      if (opened) {
        try { drawerInner.append(id === 'scene' ? frameMenu(director) : id === 'dicebar' ? diceBar(view) : extraPaneBody(extraPanes.get(id))); } catch (error) { console.error('[Kulisy] A drawer of the dock failed.', error); }
      }
      const drawerBody = node('div', 'ku-dk-body');
      drawerBody.append(drawerInner);
      const drawer = node('section', `ku-dk-drawer${opened ? ' open' : ''}`);
      drawer.dataset.dock = id;
      drawer.dataset.chat = String(view.chatId ?? '');
      drawer.append(head, drawerBody);
      dockNodes.push(drawer);
    }
    {
      // the scene card: the time, the date, the weather and the place are always on view; a press opens the page «Время»
      const clockTime = view.clock?.time || '';
      const date = String(view.time ?? '').split(' · ').filter(part => part && part !== clockTime).join(' · ');
      const card = chipButton('', 'dir-pane', { pane: 'time' }, 'Время, календарь и погода: открыть окно', 'ku-dk-scene');
      const clock = node('div', 'ku-dk-clock');
      clock.append(node('b', clockTime ? 'ku-dk-time' : 'ku-dk-time empty', clockTime || '—:—'), node('span', date ? 'ku-dk-date' : 'ku-dk-date empty', date || 'дата не задана'));
      card.append(clock,
        node('div', view.weather?.badge ? 'ku-dk-wx' : 'ku-dk-wx empty', view.weather?.badge || 'погода не задана'),
        node('div', view.location ? 'ku-dk-place' : 'ku-dk-place empty', view.location ? `📍 ${view.location}` : '📍 место не задано'));
      dockNodes.push(card);
    }
    if (view.cycle?.pregnant && view.cycle.course) {
      // pregnancy that is known: the day, the week and what is happening now, right under the place (not in the story, only for the eyes)
      const course = view.cycle.course;
      const now = course.list?.find(item => item.now);
      const note = chipButton('', 'dir-pane', { pane: 'time' }, 'Симптомы по дням: открыть женский календарь', 'ku-dk-preg');
      note.append(node('b', 'ku-dk-preg-head', `🤰 День ${course.days} · ${course.week}-я нед.`));
      if (now?.ru) note.append(node('div', 'ku-dk-preg-ru', now.ru));
      if (now?.seenRu) note.append(node('div', 'ku-dk-preg-seen', `со стороны: ${now.seenRu}`));
      dockNodes.push(note);
    }
    // under the dock: what the model gets, with every block and its tokens
    {
      const sent = chipButton('', 'studio', { tab: 'prompt' }, 'Что получает модель: все блоки Закулисья и сколько в них токенов', 'ku-dk-preg ku-dk-sent');
      sent.append(node('b', 'ku-dk-preg-head', '🧮 Что получает модель'), node('div', 'ku-dk-preg-ru ku-dk-sent-nums', view.tokenLine || ''));
      if (view.tokenTitle) sent.title = view.tokenTitle;
      dockNodes.push(sent);
    }
    hud.render({
      show: true, cast: castBar, dock: dockNodes, left: [], right: [stack(hudRight, 'ku-hud-pages'), stack(hudModes, 'ku-hud-modes')], popover, popAt: ui.popAt, popTitle,
      book: { open: bookOpen && Boolean(bookItem), body: bookOpen && bookItem ? extraPaneBody(bookItem) : null, title: '📖 Хроника' },
    });
    startNudge.update(view.startCheck ?? []);
    // what she scrolled and was typing in a drawer stays where it was
    const putScrollsBack = () => { for (const scroller of document.querySelectorAll('#ku-dock .ku-dk-inner')) if (scrolls[scroller.dataset.dock]) scroller.scrollTop = scrolls[scroller.dataset.dock]; };
    putScrollsBack();
    // the long fields of the drawer grow to their text a frame later, and until then the drawer is too short to hold the place
    if (Object.values(scrolls).some(Boolean)) globalThis.requestAnimationFrame?.(() => globalThis.requestAnimationFrame?.(putScrollsBack));
    if (focused) {
      const dockField = document.querySelector(`#ku-dock [data-ku-field="${focused}"]`);
      if (dockField) {
        dockField.focus({ preventScroll: true });
        try { if (caret != null && typeof dockField.setSelectionRange === 'function') dockField.setSelectionRange(caret, caret); } catch { /* a select has no caret */ }
      }
    }
    const TAB_TITLES = { who: 'Сцена', trifles: 'Мелочи', others: 'Позвать', dice: 'Кубик близости', secrets: 'Секреты', time: 'Время и календарь', cycle: 'Женский календарь', weather: 'Погода', quests: 'Квесты', diary: 'Дневник', state: 'Состояние', songs: 'Медиа', scene: 'Новый кадр', setup: 'Настройка чата', note: 'Рассказчику / повторы', repeats: 'Рассказчику / повторы', 'wardrobe-persona': 'Одежда', 'wardrobe-heroes': 'Одежда', sent: 'Что уходит модели' };
    // a hero's menu is in the popover; the drawer never shows it
    const selected = '';
    const winClose = chipButton('✕', 'dir-toggle', {}, 'Закрыть окно', 'ku-win-close');
    winClose.setAttribute('aria-label', 'Закрыть окно');
    headElement.replaceChildren(node('strong', 'ku-dir-title ku-win-title', selected ? 'Персонаж' : (TAB_TITLES[pane] ?? extraPanes.get(pane)?.head ?? extraPanes.get(pane)?.title ?? 'Сцена')), ...places, winClose);
    // the summary stands over the scene only; on every other page it goes to the foot of the drawer
    // the head of a window stands on top of it, on every page (the old drawer let it sink to the foot)
    bar.classList.remove('ku-head-low');
    if (!open) { inner.replaceChildren(); return; }
    const parts = [];
    if (pane === 'who' || pane === 'others') {
      // The state of the scene: who is here, the kind of scene and the heat (the clock is on the right, the dice has its own button).
      // Every card folds and moves; who is where and the heights live on their own button «Мелочи».
      // the heroes, the kind of scene and the heat now stand around the chat; this page keeps the weather and what they think
      parts.push(...[weatherCard('board')].filter(Boolean), ...arrange('who', [sceneThoughtsCard(view)]));
    } else if (pane === 'trifles') {
      const items = [...whereaboutsCard(view), ...(view.heights?.length ? [{ id: 'height', card: heightCard(), native: true }] : [])];
      if (items.length) parts.push(...arrange('trifles', items));
      else { const empty = node('div', 'ku-dir-card'); empty.append(node('span', 'ku-dir-caption', 'Пока пусто: кто где и рост появятся, когда летописец разберёт историю.')); parts.push(empty); }
    }
    else if (pane === 'dice') parts.push(diceCard(view));
    else if (pane === 'secrets') parts.push(secretsCard(view));
    else if (pane === 'diary') parts.push(...diaryCard(view));
    else if (pane === 'state') parts.push(...statesCard(view));
    else if (pane === 'time') parts.push(timeCard(), ...(view.cycle ? [cycleCard()] : []), weatherCard());
    else if (pane === 'quests') parts.push(questsCard());
    else if (pane === 'songs') {
      // «Медиа»: the songs the narrator hears (as before) and, under them, the playlist to play from
      const tab = node('div', 'ku-media-tab');
      // Two tabs, like the wardrobe: the playlist to play from, and the songs the narrator hears (a tab of their own without a player).
      const hasPlayer = Boolean(mediaSection.render);
      const mediaTab = hasPlayer ? (ui.mediaTab === 'songs' ? 'songs' : 'player') : 'songs';
      if (hasPlayer) {
        const tabs = node('div', 'ku-dir-row ku-dir-tabs');
        for (const [id, label] of [['player', 'Плеер'], ['songs', 'Песни для рассказчика']]) tabs.append(chipButton(label, 'dir-media-tab', { tab: id }, '', `ku-dir-seg${id === mediaTab ? ' on' : ''}`));
        tab.append(tabs);
      }
      if (mediaTab === 'player') { const host = node('div', 'pud-pane-host ku-media-host'); try { mediaSection.render(host, view); } catch (error) { console.error('[Kulisy] Media list failed.', error); } tab.append(host); }
      else tab.append(songsCard());
      parts.push(tab);
    }
    else if (pane === 'setup') parts.push(setupCard(), ...[cycleSettingsCard()].filter(Boolean));
    else if (pane === 'sent') { const card = node('div', 'ku-dir-card ku-dir-sent'); card.append(...sentDetails(view)); parts.push(card); }
    else if (pane === 'note') parts.push(noteMenu(director));
    else if (extraPanes.has(pane)) parts.push(extraPaneBody(extraPanes.get(pane)));
    // The queue of directions lives only on «Что уходит»: nowhere else it is in the way.
    if (pane === 'sent' && director.cues?.length) {
      const queue = node('div', 'ku-dir-row ku-dir-queue');
      queue.append(node('span', 'ku-dir-caption', 'Режиссура:'));
      for (const cue of director.cues) {
        const tag = node('span', `ku-dir-tag${cue.used ? ' used' : ''}`);
        tag.title = cue.used ? 'Уже в силе: действует для свайпов этого ответа, сгорит с твоим следующим постом'
          : cue.wait ? `Сработает через ${cue.wait}` : 'Уйдёт с твоим следующим постом';
        tag.append(node('span', null, `${cue.wait ? `⏳${cue.wait} ` : ''}${cue.badge} ${cue.label}${cue.used ? ' ✓' : ''}`));
        if (cue.frame) tag.append(chipButton('✎', 'dir-cue-edit', { cueId: cue.id }, 'Вернуть в «Новый кадр», чтобы поправить', 'ku-dir-fav-del'));
        tag.append(chipButton('×', 'dir-remove', { cueId: cue.id }, 'Снять', 'ku-dir-fav-del'));
        queue.append(tag);
      }
      parts.push(queue);
    }
    const tabbed = selected ? null : groupOf(pane);
    if (tabbed) {
      ui.groupTab = { ...ui.groupTab, [tabbed.id]: pane };
      const ids = Object.keys(tabbed.members).filter(hasPage);
      if (ids.length > 1) {
        const tabs = node('div', 'ku-dir-row ku-dir-tabs');
        for (const id of ids) tabs.append(chipButton(tabbed.members[id], 'dir-tab', { pane: id }, '', `ku-dir-seg${id === pane ? ' on' : ''}`));
        parts.unshift(tabs);
      }
    }
    inner.replaceChildren(...parts);
    inner.dataset.kuPage = selected || pane;
    if (focused) {
      const field = inner.querySelector(`[data-ku-field="${focused}"]`);
      if (field) {
        field.focus({ preventScroll: true });
        try { if (caret != null && typeof field.setSelectionRange === 'function') field.setSelectionRange(caret, caret); } catch { /* a select has no caret */ }
      }
    }
    const top = scrolled.page === inner.dataset.kuPage ? scrolled.top : 0;
    inner.scrollTop = top;
    // the long text fields grow to their text a frame later: put the place back once more then
    if (top) globalThis.requestAnimationFrame?.(() => globalThis.requestAnimationFrame?.(() => { inner.scrollTop = top; }));
  }

  function renderLeaks(view) {
    for (const old of document.querySelectorAll(`#chat .${LEAK_CLASS}`)) old.remove();
    const byMessage = new Map();
    for (const leak of view.leaks) {
      if (!byMessage.has(leak.messageIndex)) byMessage.set(leak.messageIndex, []);
      byMessage.get(leak.messageIndex).push(leak);
    }
    for (const [messageIndex, leaks] of byMessage) {
      const block = document.querySelector(`#chat .mes[mesid="${messageIndex}"] .mes_block`);
      if (!block) continue; // not rendered (older messages are loaded on scroll)
      for (const leak of leaks) {
        const data = { messageIndex, entityId: leak.entityId, eventId: leak.eventId };
        const note = node('div', LEAK_CLASS);
        note.setAttribute('role', 'note');
        const text = node('div', 'ku-leak-text');
        text.append(
          noteGlyph('note-leak', 'fa-solid fa-triangle-exclamation'),
          node('b', null, ' Возможная утечка. '),
          `${leak.name} ведёт себя так, будто знает: «${leak.eventText}». В сцене этого не видел(а), и никто не рассказывал.`,
        );
        if (leak.quote) text.append(node('span', 'ku-leak-quote', ` «${leak.quote}»`));
        const actions = node('div', 'ku-leak-actions');
        if (leak.canSwipe) actions.append(actionButton('Свайп', 'swipe', data, 'Перегенерировать этот ответ'));
        actions.append(
          actionButton('Он знает', 'knows', data, 'Это не ошибка: записать, что он знает'),
          actionButton('Не утечка', 'dismiss', data, 'Убрать отметку, ничего не записывая'),
        );
        note.append(text, actions);
        const anchor = block.querySelector('.mes_text');
        if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
      }
    }
  }

  function renderSecretHints(view) {
    for (const old of document.querySelectorAll(`#chat .${SECRET_HINT_CLASS}`)) old.remove();
    for (const hint of view.secretHints ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${hint.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: hint.messageIndex, eventId: hint.eventId };
      const note = node('div', `${LEAK_CLASS} ${SECRET_HINT_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-secret', 'fa-solid fa-user-secret'), node('b', null, ' Похоже на секрет: '), `«${hint.text}»`);
      if (hint.names) text.append(node('span', 'ku-leak-quote', ` Знают: ${hint.names}.`));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        actionButton('Открыть в окне', 'secret-open', data, 'Составить секрет: проверишь текст и знающих, потом сохранишь. Без твоего «Сохранить» ничего не записывается'),
        actionButton('Это не секрет', 'secret-dismiss', data, 'Убрать отметку, ничего не записывая'),
      );
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  function renderSlips(view) {
    for (const old of document.querySelectorAll(`#chat .${SLIP_CLASS}`)) old.remove();
    for (const slip of view.slips ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${slip.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: slip.messageIndex, slipIndex: slip.slipIndex };
      const note = node('div', `${LEAK_CLASS} ${SLIP_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-slip', 'fa-solid fa-shirt'), node('b', null, ` Возможный ляп: ${slip.label}${slip.name ? ` — ${slip.name}` : ''}. `), `«${slip.quote}»`);
      if (slip.note) text.append(node('span', 'ku-leak-quote', ` ${slip.note}`));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        slip.canSwipe ? actionButton('Свайп', 'slip-swipe', data, 'Перегенерировать этот ответ') : actionButton('Править', 'slip-edit', data, 'Открыть сообщение для правки'),
        ...(slip.kind === 'world' || slip.kind === 'persona' ? [] : [actionButton('Так и есть', 'slip-accept', data, 'Текст верный: переписать запись под него')]),
        actionButton('Не ляп', 'slip-dismiss', data, 'Убрать отметку, ничего не меняя'),
        actionButton('Напомнить', 'slip-remind', data, 'Текст не трогать, но в следующем ответе сказать рассказчику, как на самом деле'),
      );
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  /** The chronicler's guesses about quests: a task taken up, a step done, a quest over. Only proposals. */
  function renderQuestHints(view) {
    for (const old of document.querySelectorAll(`#chat .${QUEST_HINT_CLASS}`)) old.remove();
    for (const hint of view.questHints ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${hint.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: hint.messageIndex, hintId: hint.id };
      const note = node('div', `${LEAK_CLASS} ${QUEST_HINT_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-quest', `fa-solid ${hint.icon ?? 'fa-flag'}`), node('b', null, ` ${hint.title} `));
      if (hint.detail) text.append(node('span', 'ku-leak-quote', hint.detail));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        actionButton(hint.confirm, 'quest-confirm', data, hint.confirmTitle),
        actionButton('Нет', 'quest-dismiss', data, 'Убрать отметку, ничего не записывая'),
      );
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  /** A link of the media library that suits the scene: a note under the last reply, like the quests the chronicler finds. Only a proposal. */
  function renderMediaOffer(view) {
    for (const old of document.querySelectorAll(`#chat .${MEDIA_OFFER_CLASS}`)) old.remove();
    const offer = view.chips === false ? null : mediaSection.suggest?.(view);
    if (!offer) return;
    const last = [...document.querySelectorAll('#chat .mes')].at(-1);
    if (!last || last.getAttribute('is_user') === 'true') return; // the reply is not here yet
    const block = last.querySelector('.mes_block');
    if (!block) return;
    const data = { mediaId: offer.id };
    const note = node('div', `${LEAK_CLASS} ${MEDIA_OFFER_CLASS}`);
    note.setAttribute('role', 'note');
    const text = node('div', 'ku-leak-text');
    text.append(noteGlyph('note-media', 'fa-solid fa-music'), node('b', null, ' Подходит под вайб, включить? '), node('span', 'ku-leak-quote', `${offer.title}${offer.reason ? ` · ${offer.reason}` : ''}`));
    const actions = node('div', 'ku-leak-actions');
    actions.append(actionButton('▶ Включить', 'media-play', data, 'Играть в плеере шторки'), actionButton('Нет', 'media-dismiss', data, 'Не предлагать это в этой сцене'));
    note.append(text, actions);
    const anchor = block.querySelector('.mes_text');
    if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
  }

  /** The heroes seem to have set out / arrived: a note under the last post, only a proposal (the trip tracker of the encyclopedia). */
  function renderJourney(view) {
    for (const old of document.querySelectorAll(`#chat .${JOURNEY_CLASS}`)) old.remove();
    const hint = view.chips === false ? null : journeySection.suggest?.(view);
    if (!hint) return;
    const last = [...document.querySelectorAll('#chat .mes')].at(-1);
    const block = last?.querySelector('.mes_block');
    if (!block) return;
    const note = node('div', `${LEAK_CLASS} ${JOURNEY_CLASS}`);
    note.setAttribute('role', 'note');
    const text = node('div', 'ku-leak-text');
    text.append(noteGlyph('note-journey', 'fa-solid fa-route'), node('b', null, ` ${hint.text} `));
    if (hint.quote) text.append(node('span', 'ku-leak-quote', `«${hint.quote}»`));
    const actions = node('div', 'ku-leak-actions');
    actions.append(
      actionButton('Принять', 'journey-accept', { key: hint.key }, hint.kind === 'start' ? 'Запустить путь: модель узнает про дорогу, места маршрута получат описания' : hint.kind === 'move' ? 'Отметить на пути: модель узнает, где теперь герои и сколько до остальных мест' : 'Закончить путь: модель перестанет считать героев в дороге'),
      actionButton('Нет', 'journey-dismiss', { key: hint.key }, 'Не спрашивать про это снова'),
    );
    note.append(text, actions);
    const anchor = block.querySelector('.mes_text');
    if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
  }

  function renderDeaths(view) {
    for (const old of document.querySelectorAll(`#chat .${DEATH_CLASS}`)) old.remove();
    for (const death of view.deaths ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${death.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: death.messageIndex, entityId: death.entityId };
      const note = node('div', `${LEAK_CLASS} ${DEATH_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-death', 'fa-solid fa-cross'), node('b', null, ` Похоже, ${death.name} умирает${death.note ? `: ${death.note}` : ''}. `));
      if (death.quote) text.append(node('span', 'ku-leak-quote', `«${death.quote}»`));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        actionButton('Отметить', 'death-confirm', data, 'Персонаж умер: уходит со сцены, модель больше не выводит его живым. Удаление или свайп этого ответа снимут отметку.'),
        actionButton('Нет', 'death-dismiss', data, 'Не умер: убрать отметку, ничего не записывая'),
      );
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  /** Who the chronicler brought on stage or took off it, with a way back; and whom it wanted off without proof. */
  function renderSceneMoves(view) {
    for (const old of document.querySelectorAll(`#chat .${MOVES_CLASS}`)) old.remove();
    if (view.chips === false) return;
    for (const plaque of view.sceneMoves ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${plaque.messageIndex}"] .mes_block`);
      if (!block) continue;
      const note = node('div', `${LEAK_CLASS} ${MOVES_CLASS}`);
      note.setAttribute('role', 'note');
      const head = node('div', 'ku-leak-text');
      head.append(noteGlyph('note-moves', 'fa-solid fa-people-arrows'), node('b', null, ' Сцена после этого ответа'));
      note.append(head);
      for (const row of plaque.rows) {
        const data = { messageIndex: plaque.messageIndex, entityId: row.entityId };
        const line = node('div', 'ku-leak-actions');
        const said = row.kind === 'came' ? `Пришёл: ${row.name}` : row.kind === 'left' ? `Ушёл: ${row.name}` : `Остался: ${row.name} (летописец убрал бы, но ухода не показал)`;
        const text = node('span', 'ku-leak-text', said);
        if (row.kind === 'left') text.append(node('span', 'ku-leak-quote', row.quote ? ` «${row.quote}»` : ' (сцена переехала)'));
        line.append(text, row.kind === 'left'
          ? actionButton('Вернуть', 'moves-back', data, 'Оставить на сцене')
          : actionButton('Убрать', 'moves-away', data, 'Убрать со сцены'));
        note.append(line);
      }
      const actions = node('div', 'ku-leak-actions');
      actions.append(actionButton('Всё верно', 'moves-ok', { messageIndex: plaque.messageIndex }, 'Закрыть плашку, ничего не меняя'));
      note.append(actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  /** The frame of a story under its reply: the length it came to, and what was done to fit it. */
  function renderStories(view) {
    for (const old of document.querySelectorAll(`#chat .${STORY_CLASS}`)) old.remove();
    if (view.chips === false) return;
    for (const story of view.stories ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${story.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: story.messageIndex };
      const note = node('div', `${LEAK_CLASS} ${STORY_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-story', 'fa-solid fa-book-open'), node('b', null, ' Рассказ: '), story.text);
      const actions = node('div', 'ku-leak-actions');
      if (story.canRestore) actions.append(actionButton('Вернуть целиком', 'story-restore', data, 'Показать ответ без обрезки'));
      if (story.canContinue) actions.append(actionButton('Дописать', 'story-more', data, 'Ещё один запрос: продолжить до нижней границы'));
      actions.append(actionButton('Скрыть', 'story-ok', data, 'Убрать пометку'));
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  function renderReveals(view) {
    for (const old of document.querySelectorAll(`#chat .${REVEAL_CLASS}`)) old.remove();
    for (const reveal of view.reveals ?? []) {
      const block = document.querySelector(`#chat .mes[mesid="${reveal.messageIndex}"] .mes_block`);
      if (!block) continue;
      const data = { messageIndex: reveal.messageIndex, entityId: reveal.entityId, eventId: reveal.eventId };
      const note = node('div', `${LEAK_CLASS} ${REVEAL_CLASS}`);
      note.setAttribute('role', 'note');
      const text = node('div', 'ku-leak-text');
      text.append(noteGlyph('note-reveal', 'fa-solid fa-key'), node('b', null, ` Похоже, ${reveal.name} узнаёт секрет: `), `«${reveal.eventText}»`);
      if (reveal.how) text.append(node('span', 'ku-leak-quote', ` (${reveal.how})`));
      const actions = node('div', 'ku-leak-actions');
      actions.append(
        actionButton('Отметить', 'reveal-confirm', data, 'Да, теперь знает: дальше получает текст секрета. Удаление этого ответа снимет отметку.'),
        actionButton('Нет', 'reveal-dismiss', data, 'Не узнал(а): убрать отметку, ничего не записывая'),
      );
      note.append(text, actions);
      const anchor = block.querySelector('.mes_text');
      if (anchor?.nextSibling) block.insertBefore(note, anchor.nextSibling); else block.append(note);
    }
  }

  const overlay = {
    render(view) {
      lastView = view;
      if (view?.chatId !== undefined) {
        if (lastChatId !== null && view.chatId !== lastChatId) resetMenu();
        lastChatId = view.chatId;
      }
      try {
        // each part is timed: a slow one leaves a line «Медленно: шторка — …» in the diagnostics
        timed('шторка — рейка и панель', () => renderChips(view), 80);
        timed('шторка — полоска', () => renderStrip(view), 80);
        timed('шторка — утечки', () => renderLeaks(view), 80);
        timed('шторка — смерти и квесты', () => { renderDeaths(view); renderQuestHints(view); extraPaneHooks.plaque?.(); }, 80);
        timed('шторка — песня', () => renderMediaOffer(view), 80);
        timed('шторка — дорога', () => renderJourney(view), 80);
        timed('шторка — секреты и ляпы', () => { renderReveals(view); renderSecretHints(view); renderSlips(view); renderSceneMoves(view); renderStories(view); renderTurn(view); }, 80);
      } catch (error) {
        console.error('[Kulisy] Chat overlay render failed.', error);
      }
    },
    unmount() {
      extraPaneHooks.rerender = null;
      extraPaneHooks.current = () => '';
      extraPaneHooks.shows = null;
      extraPaneHooks.show = null;
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('contextmenu', onContext, true);
      document.removeEventListener('keydown', onHotkey, true);
      startNudge.unmount();
      hud.unmount();
      document.getElementById(CHIPS_ID)?.remove();
      document.getElementById('ku-scene-tech')?.remove();
      document.getElementById(STRIP_ID)?.remove();
      for (const old of document.querySelectorAll(`.${LEAK_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${SLIP_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${DEATH_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${QUEST_HINT_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${MEDIA_OFFER_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${REVEAL_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${SECRET_HINT_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${MOVES_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${STORY_CLASS}`)) old.remove();
      for (const old of document.querySelectorAll(`.${TURN_CLASS}`)) old.remove();
      stopIcons();
    },
  };
  // her own pictures for the drawer and the notes: paint again as soon as they change
  const stopIcons = onCustomIcons(() => { if (lastView) overlay.render(lastView); });
  return overlay;
}
