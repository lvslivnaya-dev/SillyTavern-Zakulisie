import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  ALL, LEGACY_PERSONA_KEYS, NO_FOLDER, buildPersonas, connect, createFolder, deleteFolder, disconnect, exportPayload,
  filterPersonas, folderCounts, folderOf, forgetPersona, importLegacyPersonas, moveToFolder, parsePersonaFile,
} from '../src/pud/core/personas.js';
import { migrateSettings } from '../src/pud/core/settings.js';
import { NATIVE_PERSONA_DRAWER, startPersonas } from '../src/pud/ui/personas.js';

const characters = [{ avatar: 'ran.png', name: 'Ран' }, { avatar: 'luffy.png', name: 'Луффи' }];
const groups = [{ id: 'g1', name: 'Бонтен' }];
const makePower = () => ({
  personas: { 'suzu.png': 'Хайтани Судзу', 'hina.png': 'Акаши Хина', 'vesper.png': 'Веспер' },
  persona_descriptions: {
    'suzu.png': { description: 'дерзкая и тихая', lorebook: 'Судзу', title: 'бариста', connections: [{ type: 'character', id: 'ran.png' }, { type: 'group', id: 'g1' }] },
    'hina.png': { description: '', connections: [{ type: 'character', id: 'luffy.png' }] },
    'vesper.png': { description: 'рассказчик' },
  },
  persona_allow_multi_connections: false,
});

test('персоны собираются с именами привязанных персонажей и групп', () => {
  const list = buildPersonas(makePower(), { characters, groups });
  const suzu = list.find(persona => persona.avatar === 'suzu.png');
  assert.deepEqual(suzu.connections.map(item => item.name), ['Ран', 'Бонтен']);
  assert.equal(suzu.title, 'бариста');
  assert.equal(list.find(persona => persona.avatar === 'vesper.png').connections.length, 0);
});

test('фильтры: архив отдельно, избранные первыми, папки, поиск по описанию, привязанные к персонажу', () => {
  const settings = migrateSettings({});
  const list = buildPersonas(makePower(), { characters, groups });
  settings.favorites.personas.push('vesper.png');
  settings.archive.personas.push('hina.png');
  const folder = createFolder(settings, '  Токийские   мстители ');
  assert.equal(folder.name, 'Токийские мстители');
  moveToFolder(settings, 'suzu.png', folder.id);
  const names = options => filterPersonas(list, settings, options).map(persona => persona.avatar);
  assert.deepEqual(names({}), ['vesper.png', 'suzu.png'], 'избранная Веспер сверху, Хина в архиве');
  assert.deepEqual(names({ view: 'archive' }), ['hina.png']);
  assert.deepEqual(names({ view: 'fav' }), ['vesper.png']);
  assert.deepEqual(names({ folder: folder.id }), ['suzu.png']);
  assert.deepEqual(names({ folder: NO_FOLDER }), ['vesper.png']);
  assert.deepEqual(names({ query: 'ДЕРЗКАЯ' }), ['suzu.png']);
  const ran = { type: 'character', id: 'ran.png' };
  assert.deepEqual(names({ view: 'linked', connection: ran }), ['suzu.png']);
  assert.deepEqual(names({ sort: 'linked', connection: ran }), ['suzu.png', 'vesper.png']);
  assert.deepEqual(folderCounts(list, settings), { [ALL]: 2, [NO_FOLDER]: 1, [folder.id]: 1 });
  deleteFolder(settings, folder.id);
  assert.equal(folderOf(settings, 'suzu.png'), '', 'персона осталась без папки');
});

test('привязка: без «нескольких персон» снимается с других; отвязка', () => {
  const power = makePower();
  const unlinked = connect(power.persona_descriptions, 'vesper.png', { type: 'character', id: 'ran.png' }, false);
  assert.deepEqual(unlinked, ['suzu.png']);
  assert.deepEqual(power.persona_descriptions['vesper.png'].connections, [{ type: 'character', id: 'ran.png' }]);
  assert.equal(power.persona_descriptions['suzu.png'].connections.some(item => item.id === 'ran.png'), false);
  assert.deepEqual(connect(power.persona_descriptions, 'hina.png', { type: 'character', id: 'ran.png' }, true), [], 'с несколькими — никого не отвязывает');
  disconnect(power.persona_descriptions, 'hina.png', { type: 'character', id: 'ran.png' });
  assert.deepEqual(power.persona_descriptions['hina.png'].connections, [{ type: 'character', id: 'luffy.png' }]);
});

test('файл одной персоны: экспорт и разбор, чужой JSON не принимается', () => {
  const [suzu] = buildPersonas(makePower(), { characters, groups });
  const payload = exportPayload(suzu, 'data:image/png;base64,AAA');
  const back = parsePersonaFile(JSON.parse(JSON.stringify(payload)));
  assert.equal(back.name, 'Хайтани Судзу');
  assert.equal(back.image, 'data:image/png;base64,AAA');
  assert.equal(parsePersonaFile({ personas: {} }), null, 'бэкап таверны — не наш формат');
  assert.equal(parsePersonaFile({ ...payload, image: 'javascript:alert(1)' }).image, '', 'картинка только data:image');
});

test('избранное и папки из Persona Panel переносятся один раз; удалённая персона забывается', () => {
  const settings = migrateSettings({});
  const legacy = {
    [LEGACY_PERSONA_KEYS.favorites]: '["suzu.png"]',
    [LEGACY_PERSONA_KEYS.folders]: JSON.stringify({ folders: [{ id: 'x1', name: 'One Piece' }], assignments: { 'hina.png': 'x1' } }),
  };
  assert.equal(importLegacyPersonas(settings, key => legacy[key] ?? null), true);
  assert.deepEqual(settings.favorites.personas, ['suzu.png']);
  assert.equal(settings.folders.personas[0].name, 'One Piece');
  assert.equal(folderOf(settings, 'hina.png'), settings.folders.personas[0].id);
  assert.equal(importLegacyPersonas(settings, key => legacy[key] ?? null), false);
  forgetPersona(settings, 'suzu.png');
  assert.deepEqual(settings.favorites.personas, []);
});

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('своего окна у персон нет: родная шторка уводит к энциклопедии, а по просьбе открывается сама', async () => {
  const { window } = new JSDOM(`<div id="top-settings-holder"><div id="${NATIVE_PERSONA_DRAWER}" class="drawer">
    <div class="drawer-toggle"><div class="drawer-icon closedIcon"></div></div><div class="drawer-content closedDrawer"></div></div></div>`);
  const { document } = window;
  const native = document.getElementById(NATIVE_PERSONA_DRAWER);
  const icon = native.querySelector('.drawer-icon');
  native.querySelector('.drawer-toggle').addEventListener('click', () => icon.classList.replace('closedIcon', 'openIcon'));
  let led = 0;
  const shared = {};
  const bridge = { openWorldPersonas: () => { led++; }, personaWindow: {} };
  const undo = startPersonas(document, { bridge, shared });
  assert.ok(native.classList.contains('pud-replaced'));
  assert.equal(document.querySelector('.pud-personas'), null);

  native.querySelector('.drawer-toggle').click();
  await tick();
  assert.equal(led, 1);
  assert.ok(icon.classList.contains('closedIcon'));

  bridge.personaWindow.native();
  await tick();
  assert.equal(led, 1);
  assert.ok(icon.classList.contains('openIcon'));
  assert.equal(native.classList.contains('pud-replaced'), false, 'видна, пока открыта');
  icon.classList.replace('openIcon', 'closedIcon');
  await tick();
  assert.ok(native.classList.contains('pud-replaced'));

  undo();
  assert.equal(shared.personas, undefined);
  assert.equal(bridge.personaWindow.native, null);
  assert.equal(native.classList.contains('pud-replaced'), false);
});
