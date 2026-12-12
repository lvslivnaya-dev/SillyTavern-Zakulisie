/**
 * Smoke test of the Studio in a fake browser (jsdom): every tab renders in
 * both window modes without throwing or logging errors. It guards refactors
 * of the UI, where a lost closure variable only fails at runtime.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  addHeadcanons, applyOperations, createDefaultState, createEntity, createOperation, relationshipId,
} from '../src/core/index.js';

const dom = new JSDOM('<!doctype html><html><body><div id="top-settings-holder"><div id="persona-management-button" class="drawer"></div><div id="rightNavHolder" class="drawer"></div></div></body></html>', { pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
// Browser classes the UI checks with instanceof (ShadowRoot, HTMLElement, File…).
// Node's own versions (Event, Blob…) are replaced too, so instanceof matches jsdom's objects.
for (const name of Object.getOwnPropertyNames(window)) {
  if (/^[A-Z]/.test(name) && typeof window[name] === 'function') {
    try { globalThis[name] = window[name]; } catch { /* read-only global */ }
  }
}
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
window.requestAnimationFrame = globalThis.requestAnimationFrame;

const { createRelationshipStudio } = await import('../src/ui/studio.js');
const { NAV_TABS, PENDING_TABS, MOVED_TABS } = await import('../src/ui/layout.js');
const { mountTopBarButton } = await import('../src/integration/shell.js');

function sampleState() {
  const ran = createEntity('Ран');
  const suzu = createEntity('Судзу');
  const mikey = createEntity('Майки');
  const ranToSuzu = relationshipId(ran.id, suzu.id);
  let state = applyOperations(createDefaultState(), [
    createOperation('entity.upsert', ran),
    createOperation('entity.upsert', suzu),
    createOperation('entity.upsert', mikey),
    createOperation('relationship.upsert', { from: ran.id, to: suzu.id }, { id: 'rel:1' }),
    createOperation('relationship.upsert', { from: mikey.id, to: suzu.id }, { id: 'rel:2' }),
    createOperation('scale.delta', { relationshipId: ranToSuzu, scaleId: 'trust', value: 30 }, { id: 'scale:1' }),
    createOperation('memory.add', { relationshipId: ranToSuzu, item: { id: 'm1', text: 'Разговор в подворотне' } }, { id: 'mem:1' }),
    createOperation('tension.add', { relationshipId: ranToSuzu, item: { id: 't1', text: 'Недоговорённость' } }, { id: 'ten:1' }),
  ]);
  const withHeadcanon = addHeadcanons(state, `${ran.id}|${suzu.id}`, ['Зовёт её по фамилии']);
  state = { ...state, ui: { ...state.ui, headcanons: withHeadcanon.headcanons } };
  return {
    ...state,
    pairs: Object.values(state.relationships),
    tavernPersonas: [],
    lorebooks: { available: ['Токийские мстители'], selected: [], cardWorlds: [], status: '' },
    settings: { autoTrack: false, widgetEnabled: true, maxPromptCharacters: 4000, headcanonLimit: 8, aux: { mode: 'off', purposes: {} }, embeddings: { mode: 'off' } },
    promptPreview: 'превью',
    analysisTokens: {},
  };
}

function captureErrors(run) {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args.map(String).join(' '));
  try { run(); } catch (error) { errors.push(error?.stack || String(error)); }
  finally { console.error = original; }
  return errors;
}

for (const mode of ['window']) {
  for (const [tab, label] of NAV_TABS) {
    test(`${mode}: tab «${label}» renders`, () => {
      let studio;
      const snapshot = sampleState();
      const moved = Boolean(MOVED_TABS[tab]);
      const errors = captureErrors(() => {
        // a page that lives in the settings window of the tavern is drawn as an embedded page, not as a tab of the Studio
        studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { tab }, ...(moved ? { embedPage: { tab } } : {}) });
      });
      try {
        assert.deepEqual(errors, [], errors.join('\n'));
        const shadow = studio.element.shadowRoot;
        if (moved) { assert.ok(shadow.querySelector('.content'), 'content area'); return; }
        const panel = shadow.querySelector('.studio');
        assert.equal(shadow.querySelector('.mode-toggle'), null, 'no docking to the side');
        assert.ok(shadow.querySelector('.content'), 'content area');
        assert.equal(shadow.querySelector('.nav button.active')?.getAttribute('aria-current'), 'page');
        if (PENDING_TABS.has(tab)) assert.ok(shadow.querySelector('.pending'), 'pending note');
        assert.ok(panel, 'the window is drawn');
      } finally {
        studio?.destroy();
      }
    });
  }
}

test('switching tabs reports the layout and keeps rendering', () => {
  const changes = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({
      store: { getSnapshot: sampleState }, open: true, layout: { tab: 'setup' },
      onLayoutChange: value => changes.push(value),
    });
    const shadow = studio.element.shadowRoot;
    [...shadow.querySelectorAll('.nav button')].find(node => node.textContent.includes('Хроника')).click();
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    assert.deepEqual(changes.map(({ tab }) => tab), ['setup', 'chronicle'], 'opening is reported too');
  } finally {
    studio?.destroy();
  }
});

test('Esc typed in the chat does not close the floating window; inside it does', () => {
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: sampleState }, open: true, layout: { tab: 'overview' } });
  });
  try {
    assert.deepEqual(errors, []);
    const textarea = document.createElement('textarea');
    document.body.append(textarea);
    textarea.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    assert.equal(studio.isOpen(), true, 'chat Esc ignored');
    studio.element.shadowRoot.querySelector('.content').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    assert.equal(studio.isOpen(), false, 'Esc inside the panel closes it');
    textarea.remove();
  } finally {
    studio?.destroy();
  }
});

test('Esc typed in another window of the extension that stays open (the help) does not close the Studio window beside it', () => {
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: sampleState }, open: true, layout: { mode: 'window', tab: 'overview' } });
  });
  try {
    assert.deepEqual(errors, []);
    const win = document.createElement('section');
    win.className = 'pud-win';
    const field = document.createElement('input');
    win.append(field);
    document.body.append(win);
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    assert.equal(studio.isOpen(), true, 'Esc in the help is the help\'s own business');
    studio.element.shadowRoot.querySelector('.content').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    assert.equal(studio.isOpen(), false, 'Esc inside the Studio still closes it');
    win.remove();
  } finally {
    studio?.destroy();
  }
});

test('top bar button sits after the persona button and mirrors the open state', () => {
  let toggled = 0;
  const bar = mountTopBarButton({ onToggle: () => { toggled += 1; } });
  try {
    const node = document.getElementById('ku-topbar-button');
    assert.equal(node.previousElementSibling?.id, 'persona-management-button');
    const iconNode = node.querySelector('.drawer-icon');
    assert.ok(iconNode.classList.contains('closedIcon'));
    iconNode.click();
    assert.equal(toggled, 1);
    bar.setOpen(true);
    assert.ok(iconNode.classList.contains('openIcon') && !iconNode.classList.contains('closedIcon'));
    assert.equal(iconNode.getAttribute('aria-pressed'), 'true');
  } finally {
    bar.unmount();
  }
  assert.equal(document.getElementById('ku-topbar-button'), null);
});

test('factors sheet opens with the line end point, and saving sends it for that line only', async () => {
  const saved = [];
  let studio;
  const snapshot = sampleState();
  const line = snapshot.pairs[0];
  line.goal = 'Ран признаёт её равной';
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({
      store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'overview' },
      onSetFactors: payload => { saved.push(payload); },
      onPairTropes: () => [],
      directionPresets: () => [{ id: 'romance', label: 'Романтика' }],
    });
    const shadow = studio.element.shadowRoot;
    shadow.querySelector('.gear-toggle').click(); // the gear of the line holds the growth factors
    [...shadow.querySelectorAll('button')].find(node => node.textContent === 'Факторы роста…').click();
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const goal = shadow.querySelector('.factors-sheet .goal-field');
    assert.ok(goal, 'end point field is in the sheet');
    assert.equal(goal.value, 'Ран признаёт её равной');
    goal.value = 'Новая цель';
    [...shadow.querySelectorAll('.factors-sheet button')].find(node => node.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].goal, 'Новая цель');
    assert.equal(saved[0].sourceId, line.from);
    assert.equal(saved[0].targetId, line.to);
  } finally {
    studio?.destroy();
  }
});

test('the eye of a line in «Обзор пар» hides it in the drawer (not in a widget): it asks for that line only and tells the state', async () => {
  const asked = [];
  let studio;
  const snapshot = sampleState();
  const line = snapshot.pairs[0];
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({
      store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'overview' },
      onToggleLineHidden: payload => { asked.push(payload); },
      onPairTropes: () => [],
    });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const eye = shadow.querySelector('.eye-toggle');
    assert.ok(eye, 'the eye is on the card');
    assert.match(eye.title, /обзоре пар шторки/);
    assert.doesNotMatch(eye.title, /виджет/i);
    eye.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(asked.length, 1);
    assert.ok(asked[0].relationshipId, 'the id of the line is sent');
    assert.ok(line, 'the sample has a line');
  } finally {
    studio?.destroy();
  }
});

test('headcanons: ticking three characters opens a group', () => {
  const asked = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({
      store: { getSnapshot: sampleState }, open: true, layout: { mode: 'window', tab: 'headcanons' },
      // The page also asks for each line's pair key ({ firstId, secondId }) while it renders.
      onHeadcanonKey: ({ ids, firstId, secondId }) => { if (ids) asked.push(ids); return [...(ids ?? [firstId, secondId])].sort().join('|'); },
    });
    const shadow = studio.element.shadowRoot;
    [...shadow.querySelectorAll('button')].find(node => node.textContent.startsWith('Хедканон'))?.click(); // the chat's own headcanons show under the chosen type
    const boxes = [...shadow.querySelectorAll('.roster-item input')];
    for (const box of boxes) { box.checked = true; box.dispatchEvent(new window.Event('change')); }
    const open = [...shadow.querySelectorAll('button')].find(node => node.textContent === 'Открыть');
    if (!open || boxes.length !== 3) throw new Error(`boxes=${boxes.length}; buttons: ${[...shadow.querySelectorAll('.content button')].map(node => node.textContent).join(' | ')}`);
    open.click();
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    assert.equal(asked[0].length, 3);
  } finally {
    studio?.destroy();
  }
});

test('"what the model gets": one card per block in request order, each saying what and where from, content in words, exact text apart', async () => {
  const { describeBlocks } = await import('../src/integration/prompt-overview.js');
  const knowledge = '[KULISY — WHO KNOWS WHAT, NARRATOR CONTROL DATA]\nscene: present=Майки; place=гараж\nstrangers[Майки & Судзу]\nunknown[Майки]: (secret) Разговор в подворотне\n\nRules:\n- unknown[X] lists events X did NOT witness.\n[/KULISY]';
  const relationships = 'Майки>Судзу;affection=42(теплеет),fear=-2\nshared-memories[Майки,Судзу]=Драка у моста [known only to: Майки,Судзу,Ран; everyone else is unaware]';
  let studio;
  const snapshot = {
    ...sampleState(),
    promptBlocks: describeBlocks({
      parts: { knowledge, relationships },
      tokens: { knowledge: 480, relationships: 1500 },
      enabled: { calendar: 'Выключено: «Календарь в промпт».' },
    }),
    loreGateReport: null,
  };
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'settings' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    // Settings open on «Модули»: four module cards, switches instead of a save form.
    assert.equal(root.querySelectorAll('.set-module').length, 6);
    assert.equal(root.querySelector('form.settings'), null);
    const section = label => [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === label);
    section('Что получает модель').click();
    const titles = [...root.querySelectorAll('.pm-block .pm-title')].map(node => node.textContent);
    assert.deepEqual(titles.slice(0, 15), [
      'Хроника: что было раньше', 'Сцена: время, место, одежда, вещи', 'Календарь: какое сегодня число', 'Кто что знает',
      'Карточки: кто эти люди', 'Энциклопедия: места, существа, народы, правила мира', 'Персона: что в ней видно', 'Записи: напряжения, хедканоны, вехи', 'Имена: как писать и склонять', 'Квесты: что в игре', 'Ассистент: о чём вы договорились', 'Телефон: переписка', 'Песни: как звучат и что поют', 'Отношения: чувства, вехи, напряжения', 'Подсказка режиссёра',
    ]);
    assert.ok(!titles.some(title => /Лорбук/.test(title)), 'the old block about lorebooks is gone');
    const blocks = [...root.querySelectorAll('.pm-block')];
    const knowledgeCard = blocks[3];
    assert.match(knowledgeCard.querySelector('.pm-pill').textContent, /уходит модели/);
    assert.match(knowledgeCard.querySelector('.pm-tokens').textContent, /480/);
    const meta = knowledgeCard.querySelector('.pm-meta').textContent;
    assert.match(meta, /Что это/);
    assert.match(meta, /Откуда берётся/);
    assert.match(meta, /Где в запросе/);
    assert.match(meta, /Знания в промпт/, 'как выключить: настоящее название переключателя');
    // The content in words: «Майки не знает», not the raw «unknown[Майки]:».
    const words = knowledgeCard.querySelector('.pm-fold').textContent;
    assert.match(words, /Майки не знает/);
    assert.match(words, /Разговор в подворотне/);
    assert.match(words, /Манджиро|Майки и Судзу/);
    assert.doesNotMatch(knowledgeCard.querySelector('.pm-items').textContent, /unknown\[/);
    // The exact text stays one fold away.
    assert.match(knowledgeCard.querySelector('.pm-raw').textContent, /unknown\[Майки\]: \(secret\)/);
    // Feelings as labelled numbers; the record says who else knows.
    const relation = blocks[13].textContent;
    assert.match(relation, /Привязанность 42/);
    assert.match(relation, /Страх -2/);
    assert.match(relation, /знают: Майки, Судзу, Ран/);
    // A switched-off block says why and shows no content; an empty one says it is empty.
    assert.match(blocks[2].querySelector('.pm-pill').textContent, /выключено/);
    assert.match(blocks[2].textContent, /Календарь в промпт/);
    assert.equal(blocks[2].querySelector('.pm-fold'), null);
    assert.match(blocks[1].querySelector('.pm-pill').textContent, /пока пусто/);
    // The bar and the total count only what is sent.
    assert.match(root.querySelector('.set-total').textContent, /1\s?980 токенов/);
  } finally {
    studio?.destroy();
  }
});

test('settings: a switch applies at once, "?" unfolds its hint, the chronicle section shows presets and the ladder', () => {
  const calls = [];
  const snapshot = { ...sampleState(), settings: { ...sampleState().settings, autoTrack: false, chronicle: { enabled: true, preset: 'balanced' } } };
  const callbacks = {
    onSettingsChange: payload => { calls.push(['settings', payload.settings]); },
    onChronicleSettings: payload => { calls.push(['chronicle', payload.changes]); },
    onChronicleGet: () => ({
      config: { enabled: true, preset: 'balanced', sceneEvery: 15, chapterOf: 4, arcOf: 4, keepRecent: 20, hideSummarized: true, maxPromptCharacters: 6000 },
      stats: { messages: 140, scenes: 9, chapters: 2, arcs: 0, pending: 3 }, running: false,
    }),
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, callbacks, open: true, layout: { mode: 'window', tab: 'settings' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    const section = label => [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === label);
    section('Автоматика').click();
    const first = root.querySelector('.set-item');
    const help = first.querySelector('.set-help');
    assert.ok(help.dataset.tip.length > 10, 'the explanation is in the "?" next to the name and shows when you point at it');
    assert.equal(first.querySelector('.set-hint'), null, 'no hint line under the name');
    assert.equal(help.parentElement.classList.contains('set-label'), true, 'the "?" stands right after the name');
    const switchInput = first.querySelector('.set-switch');
    switchInput.checked = true;
    switchInput.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls[0], ['settings', { autoTrack: true }]);
    section('Хроника и сжатие').click();
    assert.equal(root.querySelector('.set-segment button.on strong').textContent, 'Сбалансированно');
    assert.deepEqual([...root.querySelectorAll('.set-step strong')].map(node => node.textContent), ['140', '9', '2', '0']);
    [...root.querySelectorAll('.set-segment button')].find(node => node.textContent.startsWith('Экономно')).click();
    assert.deepEqual(calls.at(-1), ['chronicle', { preset: 'economy' }]);
  } finally {
    studio?.destroy();
  }
});

test('settings → models: the wardrobe picture model is chosen, tested and saved', async () => {
  const calls = [];
  const snapshot = { ...sampleState(), visionChoices: { settings: { mode: 'main', maxTokens: 700 }, profiles: [{ id: 'p1', name: 'Gemini' }], mainChatCompletion: false, mainModel: '' } };
  const callbacks = {
    onSettingsChange: payload => { calls.push(['settings', payload.settings]); },
    onTestVision: async payload => { calls.push(['test', payload.vision]); return 'Модель видит картинки: «red»'; },
    onAuxProfiles: () => [], onAuxPurposes: () => ({}),
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, callbacks, open: true, layout: { mode: 'window', tab: 'settings' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === 'Модели и API').click();
    const mode = root.querySelector('select[aria-label="Чем описывать картинки"]');
    assert.ok(mode);
    assert.match(root.textContent, /не Chat Completion API/);
    mode.value = 'profile';
    mode.dispatchEvent(new window.Event('change'));
    const profile = root.querySelector('select[aria-label="Профиль для картинок"]');
    profile.value = 'p1';
    const card = mode.closest('.card');
    [...card.querySelectorAll('button')].find(node => node.textContent === 'Проверить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['test', { mode: 'profile', profileId: 'p1', url: '', key: '', model: '', maxTokens: 700 }]);
    [...card.querySelectorAll('button')].find(node => node.textContent === 'Сохранить').click();
    assert.equal(calls.at(-1)[1].wardrobeVision.mode, 'profile');
  } finally {
    studio?.destroy();
  }
});

test('settings → data: Horae records are found, shown and moved with the chosen parts', async () => {
  const calls = [];
  const snapshot = { ...sampleState(), chatKey: 'chat-1' };
  const callbacks = {
    onHoraeScan: () => ({ found: true, clock: '10/3, 23:10', day: 3, location: 'Храм', present: ['Майки'], outfits: 2, items: 0, places: 1, summaries: 4, unknown: ['Хина'] }),
    onHoraeImport: async options => { calls.push(options); return { operations: 5, scenes: 4, places: 1, created: ['Хина'], skippedScenes: 0 }; },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, callbacks, open: true, layout: { mode: 'window', tab: 'settings' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === 'Данные').click();
    [...root.querySelectorAll('button')].find(node => node.textContent === 'Найти записи Хорае в этом чате').click();
    const items = [...root.querySelectorAll('input[type=checkbox]')].find(node => node.getAttribute('aria-label').startsWith('Вещи'));
    assert.equal(items.disabled, true, 'nothing to bring is not offered');
    const outfits = [...root.querySelectorAll('input[type=checkbox]')].find(node => node.getAttribute('aria-label').startsWith('Одежда'));
    outfits.checked = false;
    [...root.querySelectorAll('button')].find(node => node.textContent === 'Перенести').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls[0], { chronicle: true, events: false, unhide: false, scene: true, outfits: false, items: false, places: true, createCharacters: true });
    assert.match(root.querySelector('.status').textContent, /сводок в хронику: 4[\s\S]*выключить Хорае/);
  } finally {
    studio?.destroy();
  }
});

test('settings → data: where pictures go — install hint without the plugin; folder, browse and move with it', async () => {
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const calls = [];
  let plugin = { installed: false };
  const snapshot = { ...sampleState(), settings: { ...(sampleState().settings ?? {}), imageStorage: 'server' } };
  const callbacks = {
    onImageStorageStatus: async () => ({ storage: snapshot.settings.imageStorage, plugin, counts: { server: 2, folder: 0 } }),
    onBrowseImageFolder: async () => 'D:\Картинки',
    onSetImageFolder: async ({ folder }) => { calls.push(['folder', folder]); plugin = { ...plugin, folder, ready: true, error: '' }; return folder; },
    onMoveImages: async ({ to }) => { calls.push(['move', to]); return { moved: 2, failed: 0, leftovers: 0 }; },
    onSettingsChange: ({ settings }) => { calls.push(['settings', settings]); Object.assign(snapshot.settings, settings); },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, callbacks, open: true, layout: { mode: 'window', tab: 'settings' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === 'Данные').click();
    await tick();
    const select = () => root.querySelector('select[aria-label="Где хранить картинки"]');
    assert.equal(select().querySelector('option[value=folder]').disabled, true, 'no plugin, no folder choice');
    assert.match(root.textContent, /server-plugin\/kulisy-images/);

    plugin = { installed: true, folder: '', ready: false, error: 'Папка не выбрана.', canBrowse: true, admin: true, version: '0.1.0' };
    studio.render?.();
    [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === 'Данные').click();
    await tick();
    select().value = 'folder';
    select().dispatchEvent(new window.Event('change'));
    assert.equal(select().value, 'server', 'a folder that is not ready cannot be chosen');
    assert.equal(calls.length, 0);
    [...root.querySelectorAll('button')].find(node => node.textContent === 'Обзор…').click();
    await tick();
    assert.equal(root.querySelector('input[aria-label="Папка для картинок"]').value, 'D:\Картинки');
    [...root.querySelectorAll('button')].find(node => node.textContent === 'Сохранить папку').click();
    await tick(); await tick();
    assert.deepEqual(calls[0], ['folder', 'D:\Картинки']);
    select().value = 'folder';
    select().dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls[1], ['settings', { imageStorage: 'folder' }]);
    studio.render?.();
    [...root.querySelectorAll('.set-nav button')].find(node => node.textContent === 'Данные').click();
    await tick();
    [...root.querySelectorAll('button')].find(node => node.textContent === 'Перенести в папку (2)').click();
    await tick(); await tick();
    assert.deepEqual(calls[2], ['move', 'folder']);
    assert.match(root.querySelector('.status').textContent, /перенесено: 2/);
  } finally {
    studio?.destroy();
  }
});

test('secrets page: knower chips, scene status and waiting reveals', () => {
  const base = sampleState();
  const [ran, suzu] = Object.values(base.entities);
  const state = applyOperations(base, [
    createOperation('event.add', { item: { id: 'scars', text: 'Шрамы Судзу', witnessIds: [suzu.id], secret: true, lore: { book: 'Судзу', uid: 1 }, detail: 'Под одеждой шрамы' } }),
  ]);
  const snapshot = { ...state, pairs: base.pairs, reveals: [{ messageIndex: 3, entityId: ran.id, eventId: 'scars', name: 'Ран', eventText: 'Шрамы Судзу', how: '' }] };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'secrets' }, callbacks: { onSetSecretKnower: payload => { calls.push(payload); } } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const card = shadow.querySelector('.ku-secret-card');
    assert.ok(card, 'the secret is listed');
    assert.match(card.textContent, /из чата · в сцене никто не знает: модель молчит/);
    assert.equal(shadow.querySelectorAll('.ku-knower[aria-pressed="true"]').length, 1, 'only Судзу knows');
    assert.match(shadow.textContent, /Ждут ответа · 1/);
  } finally { studio?.destroy(); }
});

test('triangle setup: every line gets its own per-scale pace editor', () => {
  const base = sampleState();
  const [ran, suzu, mikey] = Object.values(base.entities);
  const snapshot = { ...base, ui: { ...base.ui, triangles: [{ id: 'tri', name: 'Тест', centerId: suzu.id, firstId: ran.id, secondId: mikey.id }] } };
  const lines = base.pairs.map(pair => ({ relationshipId: pair.id, label: `${pair.from}→${pair.to}` }));
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'triangles' }, callbacks: { onTriangleLines: () => lines, onPairTropes: () => [], onTriangleTropes: () => [] } });
    [...studio.element.shadowRoot.querySelectorAll('button')].find(item => item.textContent === 'Цель и факторы')?.click();
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const editors = studio.element.shadowRoot.querySelectorAll('.pace-editor');
    assert.equal(editors.length, lines.length);
    assert.ok(editors[0].querySelectorAll('select').length >= 10, 'a select per scale');
  } finally { studio?.destroy(); }
});

test('line factors: the model\'s reading of the pair is shown, list factors keep their lines', () => {
  const base = sampleState();
  const pair = base.pairs[0];
  pair.factors = [{ scaleId: 'trust', direction: 'up', text: 'Слово:\n• держит слово\n• прикрывает\n• молчит о тайне' }];
  const snapshot = { ...base, ui: { ...base.ui, analyses: { [pair.id]: { subject: 'Ран ценит силу.', object: 'Судзу тихая.', dynamic: 'Он старше.' } } } };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'overview' }, callbacks: { onPairTropes: () => [], onDirectionPresets: () => [] } });
    studio.open?.();
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    shadow.querySelector('.gear-toggle').click();
    const open = [...shadow.querySelectorAll('button')].find(item => /Факторы роста/.test(item.textContent));
    assert.ok(open, 'a factors button in the gear of the line');
    open.click();
    const box = shadow.querySelector('.factor-analysis');
    assert.ok(box && !box.hidden, 'analysis shown');
    assert.match(box.textContent, /Чьи чувства: Ран ценит силу/);
    assert.match(shadow.querySelector('.factor-row textarea').value, /\n• прикрывает\n/);
  } finally { studio?.destroy(); }
});

const embeddedPersona = (extra = {}, { library, options = {} } = {}) => {
  const base = sampleState();
  const card = { id: 'pc1', folderId: 'f1', name: 'Судзу', aliases: [], persona: true, avatar: 'suzu.png', sections: [], records: [], ...extra };
  const snapshot = {
    ...base, personaBoundName: 'Судзу', personaAvatar: 'suzu.png', personaPrivate: 'Колючая', tavernPersonas: [{ avatarId: 'suzu.png', name: 'Судзу' }], personaCardId: 'pc1',
    locationLibrary: library ?? { folders: [{ id: 'f1', name: 'Персоны', persona: true }], locations: [], items: [], characters: [card] },
    personaCards: { enabled: true, cards: [] },
  };
  return { snapshot, options };
};

test('persona window, the embedded card: no strip of its own, the foot says whether she is the one you wear; the hidden character lives in the card', () => {
  const { snapshot } = embeddedPersona();
  const place = document.createElement('div');
  document.body.append(place);
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, container: place, embedCard: true });
    studio.showCard('pc1');
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    assert.equal(shadow.querySelector('.ku-embed-strip'), null, 'no strip over the card: the card has all the room');
    assert.equal(shadow.querySelector('select[aria-label="Персона SillyTavern для этого чата"]'), null, 'nothing to choose or tie: the worn persona is the persona of the chat');
    assert.equal(shadow.querySelector('.ku-pstate'), null, 'inside the tavern the top of the window already says whether she is worn');
    assert.equal(shadow.querySelector('.ku-cfoot-au'), null, 'no AU button any more');
    assert.ok(!NAV_TABS.some(([id]) => id === 'personas'), 'no page «Персоны» in the Studio any more');
    assert.equal(shadow.querySelector('textarea[aria-label="Скрытый характер персоны"]'), null, 'it lives in the card of the persona');
    studio.showWindow?.('relations');
  } finally { studio?.destroy(); place.remove(); }

  let host;
  try {
    host = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'overview' } });
    assert.ok([...host.element.shadowRoot.querySelectorAll('.sidebar button')].some(item => item.textContent === 'Персона: Судзу'), 'the relations window keeps the persona link at hand');
  } finally { host?.destroy(); }
});

test('persona window, the embedded card: the looks are described from a picture, the records are a part of the card and are saved with it', async () => {
  const sections = [{ id: 's1', kind: 'visual', title: 'Внешность', text: 'Рыжая' }];
  const { snapshot } = embeddedPersona({ sections, records: [{ id: 'r1', text: 'Рэн видит в ней сестру', about: ['Рэн'], knows: [] }] });
  const place = document.createElement('div');
  document.body.append(place);
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, container: place, embedCard: true, callbacks: {
      onLibraryUpdateCharacter: payload => { calls.push(payload); },
    } });
    studio.showCard('pc1');
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const lookButton = [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Описать по картинке…');
    assert.ok(lookButton, 'the looks section of a persona can be described from a picture');
    lookButton.click();
    assert.ok(shadow.querySelector('[aria-label="Внешность по картинке"] textarea[aria-label="Пожелания к внешности"]'), 'the window with the wishes');
    assert.ok([...shadow.querySelectorAll('[aria-label="Внешность по картинке"] button')].some(item => item.textContent === 'Описать'));
    assert.ok(shadow.querySelector('[aria-label="Внешность по картинке"] select[aria-label="Чем описывать"]'), 'the line to choose the model that describes');
    [...shadow.querySelectorAll('[aria-label="Внешность по картинке"] button')].find(item => item.getAttribute('aria-label') === 'Закрыть').click();
    assert.equal(shadow.querySelector('[aria-label="Внешность по картинке"]'), null);
    assert.ok(shadow.querySelector('.ku-cnavgroup .ku-cnav-add'), 'the records of the persona: a title with a plus, the records go below as a list');
    const nav = [...shadow.querySelectorAll('.ku-crec')].find(node => node.textContent.startsWith('Рэн видит в ней сестру'));
    assert.ok(nav, 'a record is a row of the list, named by its text');
    nav.click();
    const field = shadow.querySelector('textarea[aria-label="Запись 1"]');
    assert.equal(field.value, 'Рэн видит в ней сестру');
    field.value = 'Рэн видит в ней младшую сестру';
    field.dispatchEvent(new window.Event('input'));
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls[0].changes.records[0].text, 'Рэн видит в ней младшую сестру');
    assert.deepEqual(calls[0].changes.records[0].about, ['Рэн']);
  } finally { studio?.destroy(); place.remove(); }
});

test('calendar page: month grid with events, a day, the editor and the generator drafts', async () => {
  const base = sampleState();
  const snapshot = {
    ...base,
    world: { clock: { day: 2, time: '14:20' } },
    calendarToday: '2025-04-08',
    calendar: { anchor: '2025-04-07', events: [
      { id: 'e1', title: 'Контрольная по анатомии', date: '2025-04-08', time: '10:00', repeat: 'none', must: true },
      { id: 'e2', title: 'Анатомия', date: '2025-04-07', repeat: 'weekly', weekdays: [2, 4] },
    ] },
    calendarTemplates: [{ id: 't1', name: 'Ветеринар', startMonth: 4, events: [{ title: 'Сессия', date: '07-20', repeat: 'none' }] }],
  };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onCalendarGenerate: async () => ({ name: 'Год', startMonth: 4, events: [{ title: 'Церемония поступления', date: '04-05', repeat: 'none', must: true }] }),
      onCalendarApplyTemplate: payload => { calls.push(payload); return Promise.resolve(1); },
      onCalendarSaveEvent: payload => { calls.push(payload); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    assert.equal(shadow.querySelectorAll('.ku-cal-cell').length, 42);
    assert.ok(shadow.querySelector('.ku-cal-cell.today.must'), 'today is marked, with a must event');
    assert.equal(shadow.querySelector('select.ku-cal-pick[aria-label="Месяц"]').selectedOptions[0].textContent, 'Апрель', 'the month and the year are chosen apart');
    assert.equal(shadow.querySelector('input.ku-cal-pick[aria-label="Год"]').value, '2025');
    assert.match(shadow.textContent, /10:00 · Контрольная по анатомии/);
    assert.match(shadow.textContent, /Сегодня в истории: вторник, 8 апреля 2025 \(день 2\)/);
    [...shadow.querySelectorAll('button')].find(item => item.textContent === '+ Событие').click();
    const title = shadow.querySelector('.ku-cal-editor input');
    title.value = 'Практика';
    title.dispatchEvent(new window.Event('input'));
    [...shadow.querySelectorAll('.ku-cal-editor button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls[0].event.title, 'Практика');
    assert.equal(calls[0].event.date, '2025-04-08');
    // the generator is a small button: a window with the wishes opens, and «Сгенерируй» does the work
    assert.equal(shadow.querySelector('.ku-cal-layer'), null, 'the window is closed until asked for');
    [...shadow.querySelectorAll('button')].find(item => item.textContent === '✨ Сгенерировать год').click();
    assert.ok(shadow.querySelector('.ku-cal-layer textarea'), 'the field for wishes');
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Сгенерируй').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.match(shadow.textContent, /Церемония поступления/);
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Добавить отмеченные в календарь').click();
    assert.deepEqual(calls.at(-1).indexes, [0]);
    assert.equal(Number(calls.at(-1).year), 2025);
  } finally { studio?.destroy(); }
});

test('calendar page with the weather: icons in the month, a day or a stretch set by hand or handed back to the forecast', async () => {
  const snapshot = {
    ...sampleState(),
    world: { clock: { day: 2, time: '14:20' } },
    calendarToday: '2025-04-08',
    calendar: { anchor: '2025-04-07', events: [] },
    weatherSet: null,
    weatherPlan: { climateId: 'tokyo', month: 0, scenarios: [{ id: 'hand-4-1-heat', name: 'Жара', startDay: 4, days: 1, kind: 'heat', temp: 35, text: '', manual: true }] },
    weatherClimates: [{ id: 'tokyo', name: 'Токио', builtin: true, months: Array.from({ length: 12 }, () => ({ min: 10, max: 20, kinds: { clear: 1 } })) }],
  };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onWeatherPaint: payload => { calls.push(['paint', payload]); return Promise.resolve(); },
      onWeatherClear: payload => { calls.push(['clear', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    assert.ok(shadow.querySelectorAll('.ku-cal-wx').length >= 20, 'the days of the story have their weather in the grid');
    const cell = day => [...shadow.querySelectorAll('.ku-cal-cell')].find(item => new RegExp(`${day} апреля 2025`).test(item.getAttribute('aria-label')));
    assert.match(cell(10).getAttribute('aria-label'), /Погода: жара, \+35°.*\(вручную\)/, 'a hand-set day says so');
    assert.equal(cell(6).querySelector('.ku-cal-wx'), null, 'before the story there is no weather');
    cell(9).click();
    const box = () => shadow.querySelector('.ku-cal-wxbox');
    assert.ok(box(), 'the weather of the chosen day is under its events');
    [...box().querySelectorAll('.ku-wx-kind')].find(item => /Дождь/.test(item.textContent)).click();
    const temp = box().querySelector('input[type="number"]');
    temp.value = '8';
    temp.dispatchEvent(new window.Event('input'));
    const to = box().querySelector('input[type="date"]');
    to.value = '2025-04-11';
    to.dispatchEvent(new window.Event('input'));
    [...box().querySelectorAll('button')].find(item => item.textContent === 'Поставить погоду').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['paint', { startDay: 3, days: 3, kind: 'rain', temp: '8', text: '' }]);
    cell(9).click();
    [...box().querySelectorAll('button')].find(item => item.textContent === 'Вернуть прогнозу').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['clear', { startDay: 3, days: 1 }]);
    // the weather can be hidden from the grid
    [...shadow.querySelectorAll('button')].find(item => /Погода: видна/.test(item.textContent)).click();
    assert.equal(shadow.querySelectorAll('.ku-cal-wx').length, 0);
  } finally { studio?.destroy(); }
});

test('the weather planner under the calendar: stretches of a day, a template, the generator, and a birthday of a card among the events', async () => {
  const snapshot = {
    ...sampleState(),
    world: { clock: { day: 2, time: '14:20' } },
    calendarToday: '2025-04-08',
    calendar: { anchor: '2025-04-07', events: [{ id: 'bday:c1', title: 'День рождения: Юта', date: '1600-04-12', repeat: 'yearly', kind: 'birthday', intensity: 2, fromCard: true, cardId: 'c1' }] },
    weatherSet: null,
    weatherPlan: { climateId: '', month: 0, scenarios: [] },
    weatherClimates: [],
  };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onWeatherPaint: payload => { calls.push(['paint', payload]); return Promise.resolve(); },
      onWeatherTemplate: payload => { calls.push(['template', payload]); return Promise.resolve(); },
      onWeatherGenerateDays: async payload => { calls.push(['generate', payload]); return { days: [{ parts: [{ from: '00:00', kind: 'rain', temp: 9, text: 'морось' }] }, { parts: [{ from: '00:00', kind: 'clear', temp: 12, text: '' }, { from: '15:00', kind: 'wind', temp: 10, text: 'свежо' }] }] }; },
      onWeatherDays: payload => { calls.push(['days', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const cell = day => [...shadow.querySelectorAll('.ku-cal-cell')].find(item => new RegExp(`${day} апреля 2025`).test(item.getAttribute('aria-label')));
    const plan = () => shadow.querySelector('.ku-wxplan');
    assert.ok(plan(), 'the planner is on the same page as the calendar');
    assert.ok(shadow.querySelector('.studio').classList.contains('single'), 'one window, one page: no tabs');
    // a birthday from a card stands among the events, with a link to the card instead of the edit buttons
    cell(12).click();
    assert.match(shadow.textContent, /День рождения: Юта/);
    assert.ok([...shadow.querySelectorAll('.ku-cal-event button')].some(item => item.textContent === 'К карточке'));
    assert.ok(![...shadow.querySelectorAll('.ku-cal-event button')].some(item => item.textContent === 'Изменить'));
    // a day with up to three stretches of weather
    cell(10).click();
    const section = () => [...plan().querySelectorAll('.ku-wx-part')];
    assert.equal(section().length, 1);
    [...plan().querySelectorAll('button')].find(item => /погода меняется в течение дня/.test(item.textContent)).click();
    assert.equal(section().length, 2);
    const pick = (row, kind) => { const select = row.querySelector('select'); select.value = kind; select.dispatchEvent(new window.Event('change')); };
    pick(section()[0], 'clear');
    pick(section()[1], 'rain');
    const time = section()[1].querySelector('input[type="time"]');
    time.value = '18:30';
    time.dispatchEvent(new window.Event('input'));
    [...plan().querySelectorAll('.ku-cal-quick button')].find(item => item.textContent === '3 дня').click();
    [...plan().querySelectorAll('button')].find(item => item.textContent === 'Поставить погоду').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1)[1].parts.map(part => [part.from, part.kind]), [['00:00', 'clear'], ['18:30', 'rain']]);
    assert.equal(calls.at(-1)[1].startDay, 4);
    assert.equal(calls.at(-1)[1].days, 3);
    // a ready template for one day starts with the first chosen day
    [...plan().querySelectorAll('.ku-wxtpl button')].find(item => item.textContent === 'Ясно, к вечеру дождь').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['template', { templateId: 'd-eveningrain', startDay: 4 }]);
    assert.ok([...plan().querySelectorAll('.ku-wxtpl-head')].map(item => item.textContent).join('|').includes('На 7 дней'), 'templates for one, three and seven days');
    // the generator: a city or a wish for the chosen days, a preview, then it is set
    const wish = plan().querySelector('textarea');
    wish.value = 'Токио, ранняя осень';
    wish.dispatchEvent(new window.Event('input'));
    [...plan().querySelectorAll('button')].find(item => /^Сочинить на/.test(item.textContent)).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.find(item => item[0] === 'generate')[1], { description: 'Токио, ранняя осень', startDay: 4, count: 3 });
    assert.equal(plan().querySelectorAll('.ku-wxgen-day').length, 2);
    assert.match(plan().querySelector('.ku-wxgen').textContent, /с 15:00/);
    [...plan().querySelectorAll('button')].find(item => item.textContent === 'Поставить эту погоду').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls.at(-1)[0], 'days');
    assert.equal(calls.at(-1)[1].startDay, 4);
    assert.equal(calls.at(-1)[1].days.length, 2);
  } finally { studio?.destroy(); }
});

test('the year generator window: «Только праздники» asks what kind, needs a fandom when it is ticked, and its drafts stand in a clean column', async () => {
  const snapshot = { ...sampleState(), world: { clock: { day: 2, time: '14:20' } }, calendarToday: '2025-04-08', calendar: { anchor: '2025-04-07', events: [] } };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onCalendarGenerateHolidays: async payload => { calls.push(payload); return { name: 'Праздники', startMonth: 1, events: [{ title: 'Новый год', date: '01-01', repeat: 'yearly', kind: 'holiday' }, { title: 'Танабата, очень-очень длинное название праздника, которое занимает несколько строк', date: '07-07', repeat: 'yearly', kind: 'holiday', note: 'Звёзды' }] }; },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const press = text => [...shadow.querySelectorAll('button')].find(item => item.textContent === text);
    press('✨ Сгенерировать год').click();
    press('Только праздники').click();
    assert.ok(shadow.querySelector('.ku-cal-layer input[type="checkbox"]'));
    // the universe is ticked, but no fandom named: it is refused
    const labels = () => [...shadow.querySelectorAll('.ku-cal-layer .ku-cal-check')];
    labels().find(item => /вселенной/.test(item.textContent)).querySelector('input').click();
    press('Найти праздники').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls.length, 0, 'no fandom: nothing is asked');
    assert.match(shadow.textContent, /Впишите фандом/);
    const fandom = shadow.querySelector('.ku-cal-layer input[aria-label="Фандом"]');
    fandom.value = 'Магическая битва';
    fandom.dispatchEvent(new window.Event('input'));
    press('Найти праздники').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls[0], { international: true, place: '', fandom: 'Магическая битва' });
    const drafts = [...shadow.querySelectorAll('.ku-cal-draft')];
    assert.equal(drafts.length, 2);
    for (const row of drafts) assert.ok(row.firstElementChild.matches('input[type="checkbox"]'), 'the tick is the first cell of its row, always in the same column');
  } finally { studio?.destroy(); }
});

test('wardrobe: «Шкафы» — собрать шкаф персонажу: вещи и образы по нажатию, всё показанное, надетое сейчас; окно открывается сразу на нужном шкафе', async () => {
  const cards = [
    { id: 'w1', shelf: 'characters', gender: 'male', category: 'top', name: 'Рубашка', description: '', image: '' },
    { id: 'w2', shelf: 'characters', gender: 'male', category: 'outerwear', name: 'Пальто', description: '', image: '' },
    { id: 'w3', shelf: 'characters', gender: 'male', category: 'top', name: 'Только Рана', description: '', image: '' },
  ];
  const snapshot = {
    ...sampleState(),
    wardrobe: { cards, looks: [{ id: 'l1', shelf: 'characters', name: 'Выходной', cardIds: ['w2'] }] },
    world: { clock: { day: 1 }, wardrobe: { ent1: { cardIds: ['w1'], outfit: '' } } },
    cardByEntity: { ent1: { id: 'c1', name: 'Мидзуки' } },
    locationLibrary: { folders: [{ id: 'f', name: 'Папка' }], locations: [], items: [], characters: [
      { id: 'c1', folderId: 'f', name: 'Мидзуки', aliases: [], sections: [], closet: { cardIds: ['w1'], lookIds: [] } },
      { id: 'c2', folderId: 'f', name: 'Ран', aliases: [], sections: [], closet: { cardIds: ['w3'], lookIds: [], ownIds: ['w3'] } },
    ] },
  };
  const calls = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks: {
      onLibraryUpdateCharacter: payload => { calls.push(payload); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    [...shadow.querySelectorAll('.ku-wsb')].find(item => /^Шкафы/.test(item.textContent)).click();
    assert.ok(shadow.querySelector('.ku-closets'), 'the section «Шкафы»');
    // the first one is the character who is in the chat; Ran is not in the chat
    assert.match(shadow.querySelector('.ku-closet-who .ku-face.on').textContent, /Мидзуки/);
    assert.match(shadow.querySelector('.ku-closet-main').textContent, /Шкаф: Мидзуки/);
    const tiles = () => [...shadow.querySelectorAll('.ku-ctile')];
    assert.deepEqual(tiles().map(item => item.querySelector('.ku-cap').textContent), ['Рубашка', 'Пальто'], 'a thing that is personal to another character is not offered');
    // a tap puts a thing into the closet
    const press = text => [...shadow.querySelectorAll('button')].find(item => item.textContent === text).click();
    tiles().find(item => /Пальто/.test(item.textContent)).click();
    assert.equal(calls.length, 0, 'nothing is saved until the button');
    assert.match(shadow.querySelector('.ku-closet-who .ku-face.on').textContent, /не сохранён/);
    // pinned to this character
    shadow.querySelector('.ku-cpin').click();
    press('Сохранить шкаф');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), { cardId: 'c1', changes: { closet: { cardIds: ['w1', 'w2'], lookIds: [], ownIds: ['w1'], fixedIds: [] } } });
    // an outfit
    [...shadow.querySelectorAll('.ku-closet-looks button')].find(item => /Выходной/.test(item.textContent)).click();
    press('Сохранить шкаф');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1).changes.closet.lookIds, ['l1']);
    // what is worn now goes in as well; «clear» empties the closet
    assert.ok([...shadow.querySelectorAll('button')].some(item => /Взять то, что надето сейчас \(1\)/.test(item.textContent)));
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Очистить шкаф').click();
    // the snapshot of the test does not change: undo brings the saved closet back
    press('Отменить');
    assert.equal(shadow.querySelector('.ku-closet-save'), null);
    assert.equal(calls.length, 2);
    const press2 = pattern => [...shadow.querySelectorAll('button')].find(item => pattern.test(item.textContent)).click();
    // another character: not in this chat, so on the tab «Персонажи»; the search finds him from any tab
    const faces = () => [...shadow.querySelectorAll('.ku-closet-who .ku-face')].map(item => item.querySelector('.ku-face-name').textContent);
    assert.deepEqual(faces(), ['Мидзуки'], 'the tab «В этом чате» is open');
    const who = shadow.querySelector('.ku-closet-whobar .ku-search');
    who.value = 'ран';
    who.dispatchEvent(new window.Event('input'));
    assert.deepEqual(faces(), ['Ран']);
    who.value = '';
    who.dispatchEvent(new window.Event('input'));
    press2(/^Персонажи/);
    assert.deepEqual(faces(), ['Мидзуки', 'Ран']);
    [...shadow.querySelectorAll('.ku-closet-who .ku-face')].find(item => /Ран/.test(item.textContent)).click();
    assert.match(shadow.querySelector('.ku-closet-main').textContent, /Шкаф: Ран/);
    assert.ok(tiles().some(item => /Только Рана/.test(item.textContent)), 'his own piece is his');
  } finally { studio?.destroy(); }
});

test('wardrobe: «Шкафы» — на вкладке «В этом чате» персона этого чата, первой; чужих персон там нет', () => {
  const card = (id, name, persona) => ({ id, folderId: '', name, persona, aliases: [], sections: [], closet: { cardIds: [], lookIds: [] } });
  const snapshot = {
    ...sampleState(),
    wardrobe: { cards: [], looks: [] },
    world: { clock: { day: 1 }, wardrobe: {} },
    cardByEntity: { ent1: { id: 'c1', name: 'Мидзуки' }, ent2: { id: 'p2', name: 'Старая' } },
    personaCardId: 'p1',
    locationLibrary: { folders: [], locations: [], items: [], characters: [card('c1', 'Мидзуки', false), card('p1', 'Юки', true), card('p2', 'Старая', true)] },
  };
  const studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks: {} });
  try {
    const shadow = studio.element.shadowRoot;
    [...shadow.querySelectorAll('.ku-wsb')].find(item => /^Шкафы/.test(item.textContent)).click();
    assert.deepEqual([...shadow.querySelectorAll('.ku-face-name')].map(item => item.textContent), ['Юки', 'Мидзуки']);
    assert.match(shadow.querySelector('.ku-face.on').textContent, /Юки/);
  } finally { studio.destroy(); }
});

test('wardrobe: отмеченные вещи переносятся между «Женское», «Унисекс», «Мужское»', async () => {
  const cards = [
    { id: 'w1', shelf: 'characters', gender: 'female', category: 'top', name: 'Блуза', description: '', image: '' },
    { id: 'w2', shelf: 'characters', gender: 'female', category: 'shoes', name: 'Кеды', description: '', image: '' },
  ];
  const calls = [];
  const snapshot = { ...sampleState(), wardrobe: { cards, looks: [] }, world: { clock: { day: 1 }, wardrobe: {} }, locationLibrary: { folders: [], locations: [], items: [], characters: [] } };
  const studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'wardrobe' }, callbacks: {
    onWardrobeUpdateCard: payload => { calls.push(payload); return Promise.resolve(); },
  } });
  try {
    const shadow = studio.element.shadowRoot;
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Выбрать').click();
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Все показанные').click();
    const pick = shadow.querySelector('select[aria-label^="Перенести"]');
    assert.ok(pick, 'the move list appears when something is ticked');
    assert.deepEqual([...pick.options].map(item => item.value), ['', 'unisex', 'male'], 'the shelf the pieces are on now is not offered');
    pick.value = 'unisex';
    pick.dispatchEvent(new window.Event('change'));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls, [{ cardId: 'w1', changes: { gender: 'unisex' } }, { cardId: 'w2', changes: { gender: 'unisex' } }]);
  } finally { studio.destroy(); }
});

test('names page: the library card, adding a name, editing a form, the switches', async () => {
  const calls = [];
  const snapshot = {
    ...sampleState(),
    names: { version: 1, enabled: true, entries: [
      { id: 'n1', name: 'Рён Хайтани', aliases: ['Рён'], gender: 'm', off: false, words: [
        { word: 'Рён', same: false, gen: 'Рёна', dat: '', acc: '', ins: '', pre: '' },
        { word: 'Хайтани', same: true, gen: '', dat: '', acc: '', ins: '', pre: '' },
      ] },
    ] },
    namesChatOff: false,
    namesTokens: 42,
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'names' }, callbacks: {
      onNamesAdd: payload => { calls.push(['add', payload]); return Promise.resolve(); },
      onNamesUpdate: payload => { calls.push(['update', payload]); return Promise.resolve(); },
      onNamesChatOff: payload => { calls.push(['chat', payload]); return Promise.resolve(); },
      onNamesRemove: payload => { calls.push(['remove', payload]); return Promise.resolve(); },
      onNamesFill: async () => ({ filled: 1, failed: 0, asked: 1 }),
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    assert.match(root.textContent, /Библиотека · 1/);
    assert.match(root.textContent, /Сейчас в запросе: 42 ток\./);
    assert.match(root.querySelector('.ku-names-card summary').textContent, /Рён Хайтани.*не все падежи/);
    // Add a name with other spellings.
    const [name, aliases] = root.querySelectorAll('.ku-names-add input');
    name.value = 'Манджиро Сано';
    name.dispatchEvent(new window.Event('input'));
    aliases.value = 'Майки, Манджиро';
    aliases.dispatchEvent(new window.Event('input'));
    [...root.querySelectorAll('button')].find(item => item.textContent === 'Добавить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls[0], ['add', { name: 'Манджиро Сано', aliases: ['Майки', 'Манджиро'], gender: '', folderId: '' }]);
    // A form typed into a card goes as one word.
    const details = root.querySelector('.ku-names-card');
    details.open = true;
    const dative = details.querySelector('input[aria-label="Рён: дат."]');
    dative.value = 'Рёну';
    dative.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['update', { id: 'n1', patch: { words: [{ word: 'Рён', dat: 'Рёну' }] } }]);
    // A word that does not decline has no form fields.
    assert.equal(details.querySelectorAll('.ku-names-word')[1].querySelector('.ku-names-forms'), null);
    // «Выключить в этом чате».
    const chat = [...root.querySelectorAll('.ku-names-opt input')][1];
    chat.checked = true;
    chat.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['chat', { off: true }]);
    // Bulk delete: tick, press once (it asks), press again.
    const remove = () => [...root.querySelectorAll('.ku-names-bulk button')].find(item => /^(Удалить|Точно удалить)/.test(item.textContent));
    assert.equal(remove().disabled, true);
    root.querySelector('.ku-names-pick').click();
    assert.match(remove().textContent, /Удалить \(1\)/);
    remove().click();
    assert.match(remove().textContent, /Точно удалить 1\?/);
    assert.equal(calls.filter(call => call[0] === 'remove').length, 0, 'the first press deletes nothing');
    remove().click();
    assert.deepEqual(calls.at(-1), ['remove', { ids: ['n1'] }]);
  } finally { studio?.destroy(); }
});

test('names page: folders hold names, switch as a whole, and the ticked ones are switched and moved together', async () => {
  const calls = [];
  const word = text => ({ word: text, same: true, gen: '', dat: '', acc: '', ins: '', pre: '' });
  const entry = (id, name, folderId, off = false) => ({ id, name, aliases: [], gender: '', off, folderId, words: [word(name)] });
  const snapshot = {
    ...sampleState(),
    names: { version: 1, enabled: true, folders: [{ id: 'f1', name: 'Токийские мстители', off: false }, { id: 'f2', name: 'Магическая битва', off: true }], entries: [entry('a', 'Майки', 'f1'), entry('b', 'Санзу', 'f1'), entry('c', 'Юта', 'f2'), entry('d', 'Мими', '')] },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'names' }, callbacks: {
      onNamesFolderAdd: payload => { calls.push(['folder-add', payload]); return Promise.resolve(); },
      onNamesFolderUpdate: payload => { calls.push(['folder-update', payload]); return Promise.resolve(); },
      onNamesFolderRemove: payload => { calls.push(['folder-remove', payload]); return Promise.resolve(); },
      onNamesBulk: payload => { calls.push(['bulk', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    const groups = [...root.querySelectorAll('.ku-names-group')];
    assert.deepEqual(groups.map(group => group.querySelector('.ku-names-folder-name, .ku-names-folder-title').value ?? group.querySelector('.ku-names-folder-title').textContent), ['Токийские мстители', 'Магическая битва', 'Без папки']);
    assert.deepEqual(groups.map(group => group.querySelectorAll('.ku-names-card').length), [2, 1, 1]);
    assert.ok(groups[1].querySelector('.ku-names-folder.off'), 'the folder is off');
    assert.ok(groups[1].querySelector('.ku-names-card.off'), 'its names look off too');
    // A new folder.
    const input = root.querySelector('.ku-names-bulk input');
    input.value = 'One Piece';
    [...root.querySelectorAll('.ku-names-bulk button')].find(item => item.textContent === 'Создать папку').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['folder-add', { name: 'One Piece' }]);
    // The whole folder off, renamed, deleted.
    groups[0].querySelector('.ku-names-send').click();
    assert.deepEqual(calls.at(-1), ['folder-update', { id: 'f1', off: true }]);
    const name = groups[0].querySelector('.ku-names-folder-name');
    name.value = 'ТМ';
    name.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['folder-update', { id: 'f1', name: 'ТМ' }]);
    groups[0].querySelector('.ku-names-folder button[title^="Удалить папку"]').click();
    assert.deepEqual(calls.at(-1), ['folder-remove', { id: 'f1' }]);
    // Tick the whole first folder: switch off / on / move.
    const barButton = label => [...root.querySelectorAll('.ku-names-bulk button')].find(item => item.textContent === label);
    assert.equal(barButton('Выключить').disabled, true, 'nothing ticked yet');
    root.querySelectorAll('.ku-names-group')[0].querySelector('.ku-names-folder .ku-names-pick').click();
    barButton('Выключить').click();
    assert.deepEqual(calls.at(-1), ['bulk', { ids: ['a', 'b'], off: true }]);
    barButton('Включить').click();
    assert.deepEqual(calls.at(-1), ['bulk', { ids: ['a', 'b'], off: false }]);
    const move = root.querySelector('.ku-names-move');
    move.value = 'f2';
    move.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['bulk', { ids: ['a', 'b'], folderId: 'f2' }]);
  } finally { studio?.destroy(); }
});

test('dice page: groups with their options, switching, hiding and adding your own', async () => {
  const calls = [];
  const snapshot = {
    ...sampleState(),
    dice: { avoidRepeat: true, historyCount: 2, groups: [
      { id: 'pace', label: 'Темп', icon: '🕰', off: false, options: [{ id: 'tender', text: 'нежно', hidden: false }, { id: 'rough', text: 'грубо', hidden: true }, { id: 'c1', text: 'под дождём', hidden: false, custom: true }] },
      { id: 'mood', label: 'Настроение', icon: '🎭', off: true, options: [{ id: 'shy', text: 'смущённо', hidden: false }] },
    ] },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'dice' }, callbacks: {
      onDiceSettings: payload => { calls.push(payload.patch); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    assert.match(root.textContent, /персона никогда не ведёт/);
    assert.equal(root.querySelectorAll('.ku-dice-group').length, 2);
    assert.ok(root.querySelectorAll('.ku-dice-group')[1].classList.contains('off'));
    assert.ok(root.querySelector('.ku-dice-option.off'), 'a hidden option looks struck out');
    const groups = [...root.querySelectorAll('.ku-dice-group')];
    // Hide an option.
    groups[0].querySelectorAll('.ku-dice-option input')[0].click();
    assert.deepEqual(calls.at(-1), { group: 'pace', option: 'tender', hidden: true });
    // Switch a group.
    groups[1].querySelector('.ku-dice-head input').click();
    assert.deepEqual(calls.at(-1), { group: 'mood', off: false });
    // Add your own.
    const input = groups[0].querySelector('.row input');
    input.value = 'в тишине';
    input.dispatchEvent(new window.Event('input'));
    [...groups[0].querySelectorAll('button')].find(item => item.textContent === 'Добавить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), { group: 'pace', addCustom: 'в тишине' });
    // Remove an own one; forget the history.
    groups[0].querySelector('.ku-dice-option button').click();
    assert.deepEqual(calls.at(-1), { group: 'pace', removeCustom: 'c1' });
    [...root.querySelectorAll('button')].find(item => /Забыть прошлые броски \(2\)/.test(item.textContent)).click();
    assert.deepEqual(calls.at(-1), { clearHistory: true });
  } finally { studio?.destroy(); }
});

test('own calendar: the grid follows its weekdays and months, dates are typed as day / month / year', async () => {
  const { normalizeSystem } = await import('../src/core/calendar-system.js');
  const system = normalizeSystem({
    id: 's1', name: 'Мой мир', era: 'эры Огня', startWeekday: 1,
    weekdays: ['Первень', 'Второй', 'Третий', 'Четвёртый', 'Пятый'].map(name => ({ name, short: name.slice(0, 2) })),
    seasons: [{ id: 'warm', name: 'Тепло', min: 14, max: 24, kinds: { clear: 4 } }],
    months: [{ name: 'Льдов', days: 20, season: 'warm' }, { name: 'Цветов', days: 25, season: 'warm' }],
  });
  const calls = [];
  const soundCalls = [];
  const soundApi = { view: () => ({ available: true, enabled: false, volume: 35, status: '', testing: false, kinds: [{ kind: 'rain', icon: '🌧', label: 'Дождь', file: '' }] }), subscribe: () => () => {}, setEnabled: on => soundCalls.push(['enabled', on]), setVolume() {}, pick: async () => {}, remove: async () => {}, test: async () => {}, endTest() {} };
  const snapshot = {
    ...sampleState(),
    world: { clock: { day: 3, time: '14:20' } },
    calendarToday: '0014-02-03',
    calendar: { anchor: '0014-02-01', system, events: [{ id: 'e1', title: 'Праздник цветов', date: '0014-02-03', repeat: 'none', must: true }] },
    calendarTemplates: [],
    calendarSystems: [{ ...system, ready: true, id: 'ready-x', name: 'Готовый' }, { ...system, id: 'mine', name: 'Мой сохранённый' }],
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onCalendarSaveEvent: payload => { calls.push(['event', payload]); return Promise.resolve(); },
      onCalendarSetToday: payload => { calls.push(['today', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    assert.deepEqual([...root.querySelectorAll('.ku-cal-head')].map(node => node.textContent), ['Пе', 'Вт', 'Тр', 'Че', 'Пя']);
    assert.equal(root.querySelector('select.ku-cal-pick[aria-label="Месяц"]').selectedOptions[0].textContent, 'Цветов');
    assert.equal(root.querySelector('input.ku-cal-pick[aria-label="Год"]').value, '14');
    assert.match(root.textContent, /эры Огня/);
    // Month 2 of year 14 has 25 days in a five-day week: five full rows, and day 3 is marked.
    assert.equal(root.querySelectorAll('.ku-cal-cell').length, 25);
    assert.ok(root.querySelector('.ku-cal-cell.today.must'));
    assert.match(root.textContent, /Сегодня в истории: .*3 Цветов, 14 год эры Огня/);
    // The date of the story is three fields, not the browser's picker.
    const today = root.querySelector('.ku-cal-date');
    assert.ok(today, 'day / month / year');
    assert.equal(root.querySelector('input[type="date"]'), null);
    assert.equal(today.value, '0014-02-03');
    const [day] = today.querySelectorAll('input');
    day.value = '7';
    assert.equal(today.value, '0014-02-07');
    [...root.querySelectorAll('button')].find(item => item.textContent === 'Запомнить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['today', { date: '0014-02-07', time: '14:20' }]);
    // The templates window explains why it is empty here.
    [...root.querySelectorAll('button')].find(item => item.textContent === 'Шаблоны · 0').click();
    assert.match(root.querySelector('.ku-cal-layer').textContent, /Шаблоны и генератор года сделаны для земного календаря/);
    root.querySelector('.ku-cal-layer button[title="Закрыть"]').click();
    assert.equal(root.querySelector('.ku-cal-layer'), null);
    // Next month of the last month goes round to the first one: the year stays, it has its own arrows.
    [...root.querySelectorAll('button')].find(item => item.getAttribute('title') === 'Следующий месяц (год не меняется)').click();
    assert.equal(root.querySelector('select.ku-cal-pick[aria-label="Месяц"]').selectedOptions[0].textContent, 'Льдов');
    assert.equal(root.querySelector('input.ku-cal-pick[aria-label="Год"]').value, '14');
    [...root.querySelectorAll('button')].find(item => item.getAttribute('title') === 'Следующий год').click();
    assert.equal(root.querySelector('input.ku-cal-pick[aria-label="Год"]').value, '15');
  } finally { studio?.destroy(); }
});

test('calendar page: another calendar put into the chat while the page is open (December on screen, ten months there)', () => {
  const snapshot = { ...sampleState(), world: { clock: { day: 0, time: '' } }, calendarToday: '', calendar: { anchor: '2026-12-01', events: [] }, calendarTemplates: [], calendarSystems: [] };
  snapshot.calendarToday = '2026-12-01';
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    snapshot.calendarToday = '';
    snapshot.calendar = { anchor: '', events: [], system: { id: 'ten', name: 'Десять', startWeekday: 1, weekdays: [{ name: 'Раз', short: 'Рз' }, { name: 'Два', short: 'Дв' }], seasons: [], months: Array.from({ length: 10 }, (_, index) => ({ name: `М${index + 1}`, days: 36 })) } };
    studio.update(snapshot);
    assert.doesNotMatch(root.textContent, /Не получилось показать страницу/);
    assert.equal(root.querySelector('select.ku-cal-pick[aria-label="Месяц"]').selectedOptions[0].textContent, 'М1');
    // and back to the earthly one
    delete snapshot.calendar.system;
    studio.update({ ...snapshot });
    assert.doesNotMatch(root.textContent, /Не получилось показать страницу/);
    assert.ok(root.querySelector('select.ku-cal-pick[aria-label="Месяц"]'));
  } finally { studio?.destroy(); }
});

test('calendar builder: make one, change it, apply with a second press, keep it, copy a ready one', async () => {
  const calls = [];
  const snapshot = {
    ...sampleState(),
    world: { clock: { day: 0, time: '' } },
    calendarToday: '',
    calendar: { anchor: '', events: [] },
    calendarTemplates: [],
    calendarSystems: [{
      id: 'ready-x', name: 'Готовый мир', ready: true, startWeekday: 1,
      weekdays: [{ name: 'Раз', short: 'Рз' }, { name: 'Два', short: 'Дв' }],
      seasons: [{ id: 'a', name: 'Весна', min: 5, max: 15, kinds: { rain: 2 } }],
      months: [{ name: 'Месяц-один', days: 40, season: 'a' }],
    }],
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'calendar' }, callbacks: {
      onCalendarSetSystem: payload => { calls.push(['set', payload]); return Promise.resolve(); },
      onCalendarSaveSystem: payload => { calls.push(['save', payload]); return Promise.resolve('id'); },
    } });
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    const press = label => [...root.querySelectorAll('button')].find(item => item.textContent === label);
    assert.equal(root.querySelector('.ku-cal-layer'), null, 'the editor of calendars is its own window');
    press('Свой календарь').click();
    assert.match(root.textContent, /земной календарь/);
    press('Создать свой календарь').click();
    assert.equal(root.querySelectorAll('.ku-cb-editor .ku-cb-row').length, 7 + 12, 'seven weekdays and twelve months to start from');
    assert.equal(root.querySelectorAll('.ku-cb-season').length, 4);
    // Change the name, a weekday and a month; add a month; remove a weekday.
    const name = root.querySelector('.ku-cb-editor input[aria-label="Название календаря"]');
    name.value = 'Мир Пепла';
    name.dispatchEvent(new window.Event('input'));
    const dayName = root.querySelector('.ku-cb-editor input[aria-label="День недели 1: название"]');
    dayName.value = 'Солнцедень';
    dayName.dispatchEvent(new window.Event('input'));
    press('+ Месяц').click();
    assert.equal(root.querySelectorAll('.ku-cb-month').length, 13);
    root.querySelector('.ku-cb-editor button[title="Убрать день недели"]').click();
    assert.equal(root.querySelectorAll('.ku-cb-editor .ku-cb-row:not(.ku-cb-month)').length, 6);
    // A season's weather is taken from a ready climate.
    root.querySelector('.ku-cb-season button[title^="Скопировать температуру"]').click();
    assert.match(root.querySelector('.ku-cb-season summary').textContent, /-?\d+…-?\d+°/);
    // Apply: the first press only asks.
    press('Применить к этому чату').click();
    assert.equal(calls.length, 0);
    press('Точно применить? Дата и события чата очистятся').click();
    await settle();
    assert.equal(calls.at(-1)[0], 'set');
    const applied = calls.at(-1)[1].system;
    assert.equal(applied.name, 'Мир Пепла');
    assert.equal(applied.weekdays.length, 6);
    assert.equal(applied.weekdays[0].name, 'День 2', 'the first weekday was removed (the renamed one with it)');
    assert.equal(applied.months.length, 13);
    assert.ok(applied.seasons[0].kinds, 'the weather of the first season is in');
    // Keep in the library.
    press('Создать свой календарь').click();
    press('Сохранить в библиотеку').click();
    await settle();
    assert.equal(calls.at(-1)[0], 'save');
    // A ready calendar: «Копию править» makes a new calendar; «Применить» asks twice.
    press('Закрыть редактор').click();
    press('Копию править').click();
    assert.match(root.querySelector('.ku-cb-editor input[aria-label="Название календаря"]').value, /Готовый мир \(моя копия\)/);
    press('Закрыть редактор').click();
    [...root.querySelectorAll('.ku-fact button')].find(item => item.textContent === 'Применить').click();
    assert.equal(calls.filter(call => call[0] === 'set').length, 1, 'the first press only asks');
    [...root.querySelectorAll('.ku-fact button')].find(item => /^Точно/.test(item.textContent)).click();
    await settle();
    assert.equal(calls.at(-1)[1].system.id, 'ready-x');
  } finally { studio?.destroy(); }
});

test('quests page: steps tick, a step is pushed, ending asks for a note and the promised shifts, a new quest is typed in', async () => {
  const calls = [];
  const base = sampleState();
  const lineId = Object.keys(base.relationships)[0];
  const quests = [
    { id: 'q1', name: 'Найти сестру', text: 'пропала на прошлой неделе', status: 'active', dueDay: 9, steps: [{ id: 's1', text: 'расспросить соседей', done: true }, { id: 's2', text: 'осмотреть склад', done: false }],
      reward: { text: 'Судзу доверяет Рану', shifts: [{ relationshipId: lineId, scaleId: 'trust', value: 5 }] } },
    { id: 'q2', name: 'Старый долг', text: '', status: 'done', steps: [], outcome: 'вернули' },
  ];
  const snapshot = { ...base, quests, questToday: 10 };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'quests' }, callbacks: {
      onQuestStep: payload => { calls.push(['step', payload]); return Promise.resolve(); },
      onQuestPush: payload => { calls.push(['push', payload]); return Promise.resolve(); },
      onCloseQuest: payload => { calls.push(['close', payload]); return Promise.resolve(); },
      onAddQuest: payload => { calls.push(['add', payload]); return Promise.resolve(); },
      onUpdateQuest: payload => { calls.push(['update', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    assert.equal(root.querySelectorAll('.ku-quest').length, 2);
    const card = root.querySelector('.ku-quest.active');
    assert.match(card.textContent, /шаги 1\/2/);
    assert.match(card.textContent, /просрочен на 1 день/);
    assert.ok(card.classList.contains('late'));
    assert.ok(card.querySelector('.ku-q-step.now'), 'the current step stands out');
    // Tick the second step.
    card.querySelectorAll('.ku-q-step input')[1].click();
    assert.deepEqual(calls.at(-1), ['step', { questId: 'q1', stepId: 's2', done: true }]);
    // Bring the step in now.
    [...card.querySelectorAll('button')].find(item => /Ввести шаг/.test(item.textContent)).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['push', { questId: 'q1' }]);
    // Ending: a note and the promised shift.
    [...card.querySelectorAll('button')].find(item => /Выполнен/.test(item.textContent)).click();
    const closing = root.querySelector('.ku-q-closing');
    assert.match(closing.textContent, /Судзу доверяет Рану/);
    assert.match(closing.textContent, /Применить сдвиги отношений \(1\)/);
    const note = closing.querySelector('input:not([type=checkbox])');
    note.value = 'сестра нашлась';
    note.dispatchEvent(new window.Event('input'));
    [...closing.querySelectorAll('button')].find(item => /Закрыть как/.test(item.textContent)).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['close', { questId: 'q1', status: 'done', outcome: 'сестра нашлась', apply: true }]);
    // A new quest.
    [...root.querySelectorAll('button')].find(item => item.textContent === '＋ Квест').click();
    const editor = root.querySelector('.ku-q-editor');
    const fill = (node, value) => { node.value = value; node.dispatchEvent(new window.Event('input')); };
    fill(editor.querySelector('input[aria-label="Название квеста"]'), 'Тайный долг');
    fill(editor.querySelector('textarea[aria-label="Шаги квеста"]'), 'вернуть деньги\nпромолчать');
    fill(editor.querySelector('input[aria-label="Срок: через сколько дней"]'), '3');
    [...editor.querySelectorAll('button')].find(item => item.textContent === 'Добавить квест').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    const added = calls.at(-1);
    assert.equal(added[0], 'add');
    assert.equal(added[1].name, 'Тайный долг');
    assert.deepEqual(added[1].steps, ['вернуть деньги', 'промолчать']);
    assert.equal(added[1].dueDay, 13);
    assert.equal(added[1].secret, false);
  } finally { studio?.destroy(); }
});

test('the old settings window is gone: its pages are embedded pages, a link to one asks the settings window of the tavern to open it', () => {
  const asked = [];
  const place = document.createElement('div');
  document.body.append(place);
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, open: true, layout: { mode: 'window', tab: 'scene' }, onMoved: (page, extra) => { asked.push([page, extra]); return true; } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    const items = [...root.querySelectorAll('.nav button .nav-label')].map(node => node.textContent);
    assert.ok(!items.includes('Имена') && !items.includes('Настройки') && !items.includes('Кубик'), 'no pages of the old window in the menu');
    assert.ok(!items.includes('Лорбуки') && items.includes('Настройка чата'), 'the lorebooks went to the settings, the setup of the chat joined «Сцена»');
    studio.show('dice');
    studio.show('settings');
    studio.openSettings('models', { focus: 'x' });
    studio.openSettings('scene', {});
    assert.deepEqual(asked, [['k-dice', {}], ['k-modules', {}], ['k-models', { section: 'models', focus: 'x' }], ['k-modules', { section: 'scene', focus: '' }]]);
  } finally { studio?.destroy(); place.remove(); }
});

test('songs page: the library, the recognition check, adding a song, saving a field, the switches', async () => {
  const calls = [];
  const song = { id: 's1', title: 'Ласточка', artist: 'Кино', aliases: [], keys: [], mood: '', sound: '', lyrics: 'Ласточка моя, улетай за море\nТам, где нет зимы, там, где нет печали', off: false, folderId: '' };
  const snapshot = {
    ...sampleState(),
    songs: { version: 1, enabled: true, minWords: 4, lookback: 4, maxCharacters: 5000, folders: [], songs: [song] },
    songsTokens: 120,
    songsReport: { entries: [{ songId: 's1', title: 'Ласточка', artist: 'Кино', state: 'lyrics', why: 'lyrics', singerId: '', quoted: 2, characters: 60, trimmed: false }], found: [] },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'songs' }, callbacks: {
      onSongAdd: payload => { calls.push(['add', payload]); return { id: 's2' }; },
      onSongUpdate: payload => { calls.push(['update', payload]); return Promise.resolve(); },
      onSongsSettings: payload => { calls.push(['settings', payload]); return Promise.resolve(); },
      onSongRemove: payload => { calls.push(['remove', payload]); return Promise.resolve(); },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const root = studio.element.shadowRoot;
    assert.match(root.textContent, /Библиотека · 1/);
    const tool = title => root.querySelector(`.header button[title="${title}"]`);
    assert.equal(root.querySelector('textarea[aria-label="Текст для проверки узнавания"]'), null, 'the check and the settings hide behind small buttons of the header');
    tool('Настройки песен').click();
    assert.match(root.querySelector('.ku-cal-layer').textContent, /Сейчас в запросе: 120 ток\./);
    tool('Настройки песен').click();
    assert.equal(root.querySelector('.ku-cal-layer'), null);
    assert.match(root.querySelector('.ku-names-card summary').textContent, /Ласточка.*нет описания/);
    // The check: a few lines of the song are enough.
    tool('Проверить узнавание').click();
    const probe = root.querySelector('textarea[aria-label="Текст для проверки узнавания"]');
    probe.value = 'Она запела: там, где нет зимы, там, где нет печали';
    probe.dispatchEvent(new window.Event('input'));
    assert.match(root.querySelector('.ku-songs-probe').textContent, /Узнана: «Ласточка — Кино» \(по словам, дошли до строки 2 из 2\)/);
    probe.value = 'Просто вечер.';
    probe.dispatchEvent(new window.Event('input'));
    assert.match(root.querySelector('.ku-songs-probe').textContent, /Ничего не узнано/);
    tool('Проверить узнавание').click();
    // Add a song.
    const press = text => [...root.querySelectorAll('button')].find(item => item.textContent === text).click();
    press('＋ Добавить песню'); // one button opens the whole form
    const typeInto = (label, value) => { const control = root.querySelector(`[aria-label="${label}"]`); control.value = value; control.dispatchEvent(new window.Event('input')); };
    typeInto('Название песни', 'Дождь');
    typeInto('Исполнитель', 'Сплин');
    typeInto('Слова песни', 'Дождь идёт');
    press('Сохранить песню');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls[0][0], 'add');
    assert.deepEqual([calls[0][1].title, calls[0][1].artist, calls[0][1].lyrics, calls[0][1].folderId], ['Дождь', 'Сплин', 'Дождь идёт', '']);
    // A text typed into a song is saved as it is; keys go as a list.
    const details = root.querySelector('.ku-names-card');
    details.open = true;
    const mood = details.querySelector('textarea[aria-label="Атмосфера песни"]');
    mood.value = 'Светлая грусть';
    mood.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['update', { id: 's1', patch: { mood: 'Светлая грусть' } }]);
    const keys = details.querySelector('input[aria-label="Ключевые слова"]');
    keys.value = 'песня про вокзал, про вокзал';
    keys.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['update', { id: 's1', patch: { keys: ['песня про вокзал', 'про вокзал'] } }]);
    // The switches: the song, and the whole library.
    const send = details.querySelector('summary input');
    send.checked = false;
    send.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['update', { id: 's1', patch: { off: true } }]);
    tool('Настройки песен').click();
    const all = root.querySelector('.ku-names-opt input');
    all.checked = false;
    all.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls.at(-1), ['settings', { enabled: false }]);
    // Deleting asks twice.
    const remove = () => [...details.querySelectorAll('button')].find(item => /Удалить песню|Точно удалить/.test(item.textContent));
    remove().click();
    assert.equal(calls.filter(call => call[0] === 'remove').length, 0, 'the first press deletes nothing');
    remove().click();
    assert.deepEqual(calls.at(-1), ['remove', { ids: ['s1'] }]);
  } finally { studio?.destroy(); }
});

test('headcanons page, the library: records of the library with a type, cards and AU; saving and migration go to the callbacks', async () => {
  const calls = [];
  const base = sampleState();
  const snapshot = {
    ...base, personaAu: [],
    locationLibrary: { folders: [{ id: 'f1', name: 'Все' }], locations: [], items: [], characters: [
      { id: 'c1', folderId: 'f1', name: 'Ран', aliases: [], sections: [] }, { id: 'c2', folderId: 'f1', name: 'Судзу', aliases: [], persona: true, sections: [] }],
    bonds: [{ id: 'b1', type: 'memory', text: 'Они помнят дождь', cardIds: ['c1', 'c2'], au: ['au1'] }, { id: 'b2', type: 'tension', text: 'Спор о деньгах', cardIds: ['c1'], au: [] }] },
    personaCards: { enabled: true, au: [{ id: 'au1', name: 'Универ' }], cards: [] },
    bondsNow: ['b2'], bondsChat: { headcanon: { ready: 2, skipped: 1 }, memory: { ready: 1, skipped: 0 }, tension: { ready: 0, skipped: 0 } },
  };
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'headcanons' }, callbacks: {
      onBondSave: payload => { calls.push(['save', payload]); },
      onBondsMigrate: () => { calls.push(['migrate']); return { moved: 2, skipped: 1 }; },
    } });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const text = shadow.textContent;
    assert.match(text, /Они помнят дождь/);
    assert.match(text, /Ран · Судзу \(персона\)/, 'the persona is told apart');
    assert.match(text, /сейчас уходит модели/);
    assert.ok([...shadow.querySelectorAll('button')].some(item => item.textContent.startsWith('Напряжение · ') && item.title.startsWith('В библиотеке: 1')), 'chips of the types: library + this chat, told apart in the title');
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Перенести в библиотеку').click();
    assert.equal(calls[0][0], 'migrate');
    assert.match(shadow.textContent, /хедканонов: 3/, 'what the chat holds, by type');
  assert.doesNotMatch(shadow.textContent, /воспоминаний:/, 'memories are milestones among the events now');
    [...shadow.querySelectorAll('button')].find(item => item.textContent === '+ Запись').click();
    const field = shadow.querySelector('textarea[aria-label="Текст записи"]');
    field.value = 'Ран провожает её домой';
    field.dispatchEvent(new window.Event('input'));
    [...shadow.querySelectorAll('.ku-bond-form button')].find(item => item.textContent.startsWith('Герои')).click(); // the heroes are ticked in a little window
    const tick = shadow.querySelector('.ku-bond-form input[aria-label="Ран"]');
    tick.checked = true;
    tick.dispatchEvent(new window.Event('change'));
    [...shadow.querySelectorAll('button')].find(item => item.textContent === 'Сохранить').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    const saved = calls.find(call => call[0] === 'save')[1];
    assert.deepEqual([saved.fields.type, saved.fields.text, saved.fields.cardIds], ['headcanon', 'Ран провожает её домой', ['c1']]);
  } finally { studio?.destroy(); }
});

test('a redraw keeps where every scrolled list was (the content, and a list inside it)', async () => {
  let studio;
  const snapshot = sampleState();
  try {
    studio = createRelationshipStudio({ store: { getSnapshot: () => snapshot }, open: true, layout: { mode: 'window', tab: 'overview' } });
    const shadow = studio.element.shadowRoot;
    const content = shadow.querySelector('.content');
    const list = document.createElement('div');
    list.className = 'inner-list';
    content.append(list);
    content.scrollTop = 240;
    studio.update(snapshot);
    const again = shadow.querySelector('.content');
    assert.notEqual(again, content, 'the page was rebuilt');
    assert.equal(again.scrollTop, 240, 'the page stays where it was');
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(shadow.querySelector('.content').scrollTop, 240, 'and after the next frames');
  } finally {
    studio?.destroy();
  }
});

test('a page of the settings window of the tavern: only its own sections, nothing is drawn while it is hidden, and it is drawn when shown', () => {
  const place = document.createElement('div');
  document.body.append(place);
  let visible = false;
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, container: place, embedPage: { tab: 'settings', section: 'models', sections: ['models'] }, isVisible: () => visible });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    assert.equal(shadow.querySelector('.set-shell'), null, 'hidden: nothing is drawn');
    assert.equal(studio.isStale(), true);
    visible = true;
    studio.refresh();
    assert.ok(shadow.querySelector('.set-shell'), 'shown: the page is there');
    assert.equal(shadow.querySelector('.set-nav'), null, 'one section: no menu of sections');
    assert.match(shadow.textContent, /Модели и API|Вспомогательн/, 'the section is the one asked for');
    assert.equal(shadow.querySelector('.header'), null, 'no window chrome of the Studio');
  } finally { studio?.destroy(); place.remove(); }
  // Several sections: the cards of the modules open their pages here; «Автоматика» is the old «Как работает».
  const second = document.createElement('div');
  document.body.append(second);
  let modules;
  try {
    modules = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, container: second, embedPage: { tab: 'settings', section: 'modules', sections: ['modules', 'behaviour', 'scene'] } });
    const shadow = modules.element.shadowRoot;
    // the cards are the menu: six of them, no side menu inside the page
    assert.equal(shadow.querySelector('.set-nav'), null, 'no menu inside the page');
    assert.deepEqual([...shadow.querySelectorAll('.set-module .set-module-title strong')].map(item => item.textContent), ['Отношения', 'Знания и сцена', 'Хроника', 'Суфлёр', 'Энциклопедия миров', 'Автоматика']);
    // a card opens its page in the same window, with a way back
    [...shadow.querySelectorAll('.set-module')].find(card => card.textContent.includes('Автоматика')).click();
    assert.ok(shadow.querySelector('.set-back'), 'the way back to the cards');
    assert.match(shadow.textContent, /Как работает/);
    shadow.querySelector('.set-back').click();
    assert.equal(shadow.querySelectorAll('.set-module').length, 6);
  } finally { modules?.destroy(); second.remove(); }
});

test('a window of the Studio is carried out to a window of the browser and comes back; the cross closes it with the window', () => {
  const other = new JSDOM('<!doctype html><html><head></head><body></body></html>', { pretendToBeVisual: true });
  const realOpen = window.open;
  window.open = () => other.window;
  let studio;
  try {
    studio = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, open: true, layout: { mode: 'window', tab: 'scene' } });
    const host = studio.element;
    const shadow = host.shadowRoot;
    const press = () => [...shadow.querySelectorAll('.header button')].find(node => /отдельное окно|Вернуть окно/.test(node.title)).click();
    press();
    assert.equal(host.ownerDocument, other.window.document, 'the window stands in the new window of the browser');
    assert.equal(shadow.querySelector('.backdrop').classList.contains('popped'), true);
    press();
    assert.equal(host.ownerDocument, document, 'the same button brings it back');
    assert.equal(shadow.querySelector('.backdrop').classList.contains('popped'), false);
    press();
    [...shadow.querySelectorAll('.header button')].find(node => node.title === 'Закрыть Закулисье').click();
    assert.equal(host.ownerDocument, document, 'closing the window brings the element home first');
  } finally { window.open = realOpen; studio?.destroy(); }
});

test('«Оформление → Расположение»: the bar, the side of the drawer and its buttons live there, and «Автоматика» has none of them', () => {
  const place = document.createElement('div');
  document.body.append(place);
  let layout;
  try {
    layout = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, container: place, embedPage: { tab: 'settings', section: 'layout', sections: ['layout'] } });
    const text = layout.element.shadowRoot.textContent;
    assert.match(text, /Верхняя панель кнопок/);
    assert.doesNotMatch(text, /Сторона рейки сцены/, 'the drawers have their walls now');
    assert.match(text, /Кнопки шторки/);
  } finally { layout?.destroy(); place.remove(); }
  const second = document.createElement('div');
  document.body.append(second);
  let behaviour;
  try {
    behaviour = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, container: second, embedPage: { tab: 'settings', section: 'behaviour', sections: ['behaviour'] } });
    const text = behaviour.element.shadowRoot.textContent;
    assert.match(text, /Проверять ответы сами/);
    assert.doesNotMatch(text, /Верхняя панель кнопок|Сторона рейки|Кнопки шторки|Пульт сцены над вводом/);
  } finally { behaviour?.destroy(); second.remove(); }
});

test('«Проанализировать историю» and «Проверить последний ответ» stand only on the pages the analysis is about', () => {
  const buttonsOn = tab => {
    const studio = createRelationshipStudio({ store: { getSnapshot: () => sampleState() }, open: true, layout: { mode: 'window', tab } });
    try { return [...studio.element.shadowRoot.querySelectorAll('.header button')].map(node => node.textContent).filter(text => /Проанализировать историю|Проверить последний ответ/.test(text)).length; }
    finally { studio.destroy(); }
  };
  assert.equal(buttonsOn('scene'), 2);
  assert.equal(buttonsOn('overview'), 2);
  assert.equal(buttonsOn('wardrobe'), 0);
  assert.equal(buttonsOn('calendar'), 0);
});

test('the window of the Studio floats: no dimmed lid, moved by the header, resized by the edges, folded to a pill and brought back; the place is kept', () => {
  const changes = [];
  let studio;
  const errors = captureErrors(() => {
    studio = createRelationshipStudio({ store: { getSnapshot: sampleState }, open: true, layout: { mode: 'window', tab: 'overview', win: { left: 300, top: 100, width: 600, height: 500 } }, onLayoutChange: value => changes.push(value) });
  });
  try {
    assert.deepEqual(errors, [], errors.join('\n'));
    const shadow = studio.element.shadowRoot;
    const backdrop = shadow.querySelector('.backdrop');
    const panel = shadow.querySelector('.studio');
    assert.equal(backdrop.classList.contains('floating'), true, 'the window mode floats');
    assert.equal(backdrop.getAttribute('aria-modal'), 'false', 'it is not a modal');
    assert.ok(Number(backdrop.style.zIndex) > 3000, 'it stands among the windows by the shared counter');
    const left0 = parseFloat(panel.style.left);
    const width0 = parseFloat(panel.style.width);
    assert.ok(width0 >= 560 && Number.isFinite(left0), 'it has a place and a size of its own');
    // a press beside the window does nothing to it
    backdrop.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    assert.equal(studio.isOpen(), true, 'no lid to click on');
    // moved by the header
    const header = shadow.querySelector('.header');
    header.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 300, clientY: 40 }));
    panel.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 260, clientY: 70 }));
    panel.dispatchEvent(new window.MouseEvent('pointerup', { bubbles: true }));
    const moved = changes.at(-1).win;
    assert.ok(moved, 'the place is reported');
    assert.ok(moved.left < left0, 'it moved to the left');
    assert.equal(moved.left, Math.round(parseFloat(panel.style.left)));
    // resized by an edge
    const east = shadow.querySelector('.zk-resize-e');
    assert.ok(east, 'the edges have handles');
    const width1 = parseFloat(panel.style.width);
    east.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 900, clientY: 300 }));
    east.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 840, clientY: 300 }));
    east.dispatchEvent(new window.MouseEvent('pointerup', { bubbles: true }));
    assert.ok(parseFloat(panel.style.width) < width1, 'the east edge made it narrower');
    assert.equal(changes.at(-1).win.width, Math.round(parseFloat(panel.style.width)), 'and the size is reported');
    assert.equal(shadow.querySelectorAll('.zk-resize').length, 8, 'eight handles: four edges and four corners');
    // folded and brought back
    const fold = [...shadow.querySelectorAll('.header button')].find(node => /Свернуть/.test(node.title));
    assert.ok(fold, 'the window can be folded');
    fold.click();
    assert.equal(studio.isOpen(), false);
    const pill = shadow.querySelector('.ku-pill');
    assert.equal(pill.hidden, false, 'a pill stands in for the folded window');
    pill.click();
    assert.equal(studio.isOpen(), true, 'the pill brings it back');
    assert.equal(shadow.querySelector('.ku-pill').hidden, true);
    assert.ok(Math.abs(parseFloat(panel.style.width) - changes.at(-1).win.width) < 2, 'where it was left');
    // Esc typed in the chat does not close a floating window; inside it does
    const chat = document.createElement('textarea');
    document.body.append(chat);
    chat.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    assert.equal(studio.isOpen(), true, 'the chat is in use beside the window');
    chat.remove();
  } finally { studio?.destroy(); }
});

test('the names the screen is given never repeat, so that one list cannot replace another', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../index.js', import.meta.url), 'utf8');
  const start = source.indexOf('function uiState()');
  const body = source.slice(start, source.indexOf('modelBusyLabel:', start));
  const keys = [...body.matchAll(/^ {6}(\w+):/gm)].map(match => match[1]);
  assert.ok(keys.length > 40);
  assert.deepEqual(keys.filter((key, index) => keys.indexOf(key) !== index), []);
});
