/** «Отношения» as a gallery of plates, and «Углубить характер»: the split of an old text, what goes to the narrator, the page. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
for (const name of Object.getOwnPropertyNames(dom.window)) { if (/^[A-Z]/.test(name) && typeof dom.window[name] === 'function') { try { globalThis[name] = dom.window[name]; } catch { /* read-only */ } } }
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame = callback => setTimeout(callback, 0);

const { addFolder, addLibraryCharacter, applyOperations, createDefaultState, createOperation, emptyLibrary, filledSections, makeSection, normalizeLibrary, updateLibraryCharacter } = await import('../src/core/index.js');
const { bondsOf, makeBond, splitBonds } = await import('../src/integration/card-bonds.js');
const { buildDeepenPrompt, deepenCharacter, neighboursOf } = await import('../src/integration/card-deepen.js');
const { guideFor } = await import('../src/integration/card-generate.js');
const { linkCards } = await import('../src/integration/card-links.js');
const { planCards } = await import('../src/integration/card-prompt.js');
const { routedContext } = await import('../src/integration/llm.js');
const { createRelationshipStudio } = await import('../src/ui/studio.js');

const OLD = '- Санзу: правая рука, прощает ему всё.\n- **Ran** (адмирал): дразнит, но верит.\n- Шиничиро: брат, которого нет.\nЧужих не подпускает.';
function world() {
  const { library: base, folder } = addFolder(emptyLibrary(), { name: 'Бонтен' });
  let library = base; const ids = {};
  for (const [key, name, aliases] of [['mikey', 'Майки', ['Manjiro']], ['sanzu', 'Санзу Харучиё', ['Санзу']], ['ran', 'Ран', []], ['kaku', 'Какучо', []]]) {
    const added = addLibraryCharacter(library, { folderId: folder.id, name, aliases }); library = added.library; ids[key] = added.character.id;
  }
  const set = (key, sections, more = {}) => { library = updateLibraryCharacter(library, ids[key], { sections, ...more }); };
  set('mikey', [makeSection({ kind: 'character', title: 'Характер и психология', text: 'Злится: бьёт без слов.' }), makeSection({ kind: 'relationships', title: 'Отношения', text: OLD })]);
  set('sanzu', [makeSection({ kind: 'character', title: 'Характер и психология', text: 'Предан до безумия.' })]);
  return { library, ids, folder, set, get: () => library };
}

test('an old text is split by the cards it names; strangers and general words stay', () => {
  const { library, ids } = world();
  const { items, rest } = splitBonds(OLD, library.characters.filter(card => card.id !== ids.mikey));
  assert.deepEqual(items.map(item => [item.card.id, item.text]), [[ids.sanzu, 'правая рука, прощает ему всё.'], [ids.ran, 'дразнит, но верит.']]);
  assert.equal(rest, '- Шиничиро: брат, которого нет.\nЧужих не подпускает.');
  const twins = [{ id: '1', name: 'Хайтани Ран' }, { id: '2', name: 'Хайтани Риндо' }];
  assert.equal(splitBonds('Хайтани: братья.', twins).items.length, 0, 'a family name of two is nobody’s');
});

test('a plate goes out only when its own person is in play, or by its own rule; the word «кто это» goes along', () => {
  const { ids, set, get } = world();
  const card = key => get().characters.find(item => item.id === ids[key]);
  set('mikey', [{ ...makeBond(card('sanzu'), 'Прощает ему всё.') }, { ...makeBond(card('ran'), 'Верит ему.') }, { ...makeBond(card('kaku'), 'Опора.'), when: 'always' }], { links: [{ id: ids.sanzu, note: 'правая рука' }] });
  const library = normalizeLibrary(JSON.parse(JSON.stringify(get())));
  assert.equal(bondsOf(library.characters.find(item => item.id === ids.mikey)).length, 3, 'kept through the store');
  let state = applyOperations(createDefaultState(), ['mikey', 'sanzu', 'ran'].map(id => createOperation('entity.upsert', { id, name: library.characters.find(item => item.id === ids[id]).name })));
  state = linkCards(state, library, [ids.mikey, ids.sanzu, ids.ran]).state;
  const { block } = planCards({ state, library, presentIds: ['mikey', 'sanzu'], turn: 1 });
  assert.match(block, /### Отношения: Санзу Харучиё \(правая рука\)\nПрощает ему всё\./);
  assert.match(block, /Опора\./);
  assert.doesNotMatch(block, /Верит ему/);
});

test('«Углубить характер»: neighbours for contrast, an own model or the one that writes cards', async () => {
  const { library, ids } = world();
  const card = library.characters.find(item => item.id === ids.mikey);
  const neighbours = neighboursOf(card, library.characters);
  assert.deepEqual(neighbours.map(item => item.id), [ids.sanzu]);
  const [, user] = buildDeepenPrompt({ card, text: 'Злится.', neighbours, wishes: 'мягче' });
  assert.match(user.content, /WISHES[\s\S]*мягче[\s\S]*Предан до безумия[\s\S]*Злится\./);
  assert.deepEqual(await deepenCharacter({ generateRaw: async () => 'Хочет дома.\nNOTE: проверьте' }, { card, title: 'Характер', text: 'Злится.' }), { text: 'Хочет дома.', note: 'проверьте' });
  await assert.rejects(deepenCharacter({ generateRaw: async () => '' }, { card, title: 'Характер', text: 'Злится.' }), /пустой ответ/);
  const context = { generateRaw: async () => '' };
  const aux = { mode: 'custom', url: 'https://x.test/v1', model: 'm', purposes: { cardgen: false } };
  assert.equal(routedContext(context, { aux }, 'deepen'), context, 'off: as the writing of cards');
  assert.notEqual(routedContext(context, { aux: { ...aux, purposes: {} } }, 'deepen'), context);
  assert.equal(routedContext(context, { aux: { ...aux, purposes: {} }, deepModel: { mode: 'main' } }, 'deepen'), context);
  assert.notEqual(routedContext(context, { aux, deepModel: { mode: 'profile', profileId: 'p' } }, 'deepen'), context);
  assert.match(guideFor({ kind: 'relationships', about: 'x' }).holds, /rituals/);
});

test('the page: the text is spread over plates, a plate has its rule, the character is replaced only by consent', async () => {
  const { library: start, ids } = world();
  let library = start;
  const calls = [];
  const callbacks = new Proxy({}, { get: (_, name) => (typeof name === 'string' && name.startsWith('on') ? async payload => {
    calls.push([name, JSON.parse(JSON.stringify(payload ?? null))]);
    if (name === 'onLibraryUpdateCharacter') library = updateLibraryCharacter(library, payload.cardId, payload.changes);
    if (name === 'onCardGenerate') return { results: payload.sections.map(item => ({ id: item.id, title: item.title, text: 'Новое.' })), failed: null };
    if (name === 'onCardDeepen') return { text: 'Хочет, чтобы дом не пустел.', note: '' };
    return undefined;
  } : undefined) });
  const snapshot = () => ({ ...createDefaultState(), pairs: [], settings: {}, lorebooks: { available: [], selected: [], cardWorlds: [] }, characters: [], locationLibrary: library, linkedLocationIds: [], linkedItemIds: [], linkedCharacterIds: [], cardByEntity: {} });
  const studio = createRelationshipStudio({ store: { getSnapshot: snapshot }, open: true, layout: { mode: 'window', tab: 'cards' }, callbacks });
  const root = studio.element.shadowRoot;
  const shot = part => fs.writeFileSync(process.env.KU_SHOT.replace('.html', `${part}.html`), `<!doctype html><meta charset=utf-8><body style="margin:0;background:#222"><div class="${studio.element.className}" style="${studio.element.getAttribute('style') ?? ''}"><template shadowrootmode="open">${root.innerHTML}</template></div>`);
  const press = start => { const node = [...root.querySelectorAll('button')].find(item => item.textContent.startsWith(start)); assert.ok(node, start); node.click(); };
  const flush = () => new Promise(resolve => setTimeout(resolve, 5));
  const nav = title => [...root.querySelectorAll('.ku-cnav')].find(node => node.textContent.startsWith(title)).click();
  try {
    root.querySelector('.ku-folder').click();
    [...root.querySelectorAll('.ku-place-card')].find(node => node.textContent.includes('Майки')).querySelector('.ku-place-open').click();
    nav('Отношения');
    press('Разложить по карточкам (2)');
    assert.equal(root.querySelectorAll('.ku-bond').length, 2);
    assert.equal(root.querySelectorAll('.ku-cnav:not(.ku-cbasicnav)').length, 2, 'plates are not in the list of sections');
    assert.equal(root.querySelector('#ku-card-text'), null, 'no general text in «Отношения»');
    const pane = root.querySelector('.ku-cpane');
    assert.ok(pane.children[0].querySelector('.ku-gfold:not([open]) .ku-gbar'), 'the bar of the model is on top, folded');
    assert.deepEqual([...root.querySelectorAll('.ku-bond-left p')].map(node => node.textContent), ['- Шиничиро: брат, которого нет.\nЧужих не подпускает.']);
    const move = root.querySelector('.ku-bond-left select'); move.value = 'character'; move.dispatchEvent(new dom.window.Event('change'));
    assert.equal(root.querySelector('.ku-bond-left'), null);
    press('＋ Добавить персонажа');
    assert.deepEqual([...root.querySelectorAll('.ku-bond-pick')].map(node => node.textContent.trim().slice(-6)), ['Какучо']);
    root.querySelector('.ku-bond-pick').click();
    const last = [...root.querySelectorAll('.ku-bond')].at(-1);
    const text = last.querySelector('textarea'); text.value = 'Единственный, кого слушает.'; text.dispatchEvent(new dom.window.Event('input'));
    const when = last.querySelector('select'); when.value = 'always'; when.dispatchEvent(new dom.window.Event('change'));
    if (process.env.KU_SHOT) shot('');
    press('Сохранить'); await flush();
    const saved = bondsOf(library.characters.find(card => card.id === ids.mikey));
    assert.deepEqual(saved.map(section => [section.about, section.when ?? '']), [[ids.sanzu, ''], [ids.ran, ''], [ids.kaku, 'always']]);
    assert.equal(saved[2].text, 'Единственный, кого слушает.');

    studio.update(); // the real store tells the window about the saved card
    const reopen = () => { if (!root.querySelector('.ku-cnav')) [...root.querySelectorAll('.ku-place-card')].find(node => node.textContent.includes('Майки')).querySelector('.ku-place-open').click(); };
    reopen();
    nav('Характер');
    assert.equal(root.querySelectorAll('.ku-gbar').length, 1, 'one field for the three buttons');
    assert.deepEqual([...root.querySelectorAll('.ku-gbar .ku-row button')].slice(0, 3).map(node => node.textContent), ['Заново', 'Исправить', '✨ Углубить']);
    const ask = root.querySelector('.ku-gbar input'); ask.value = 'ленивый'; ask.dispatchEvent(new dom.window.Event('input'));
    press('✨ Углубить'); await flush();
    assert.equal(calls.find(([name]) => name === 'onCardDeepen')[1].wishes, 'ленивый');
    if (process.env.KU_SHOT) shot('-char');
    const now = () => library.characters.find(card => card.id === ids.mikey).sections.find(section => section.kind === 'character').text;
    const old = 'Злится: бьёт без слов.\nШиничиро: брат, которого нет.\nЧужих не подпускает.';
    assert.equal(now(), old, 'nothing is replaced yet');
    assert.match(root.querySelector('.ku-deepen').textContent, /Было[\s\S]*Стало/);
    press('Заменить'); await flush();
    assert.equal(now(), 'Хочет, чтобы дом не пустел.');
    press('Вернуть прежний текст');
    assert.equal(root.querySelector('#ku-card-text').value, old);

    // the bar over the gallery: every plate is its own request, the wish goes to each
    nav('Отношения');
    const wish = root.querySelector('.ku-gbar input'); wish.value = 'теплее'; wish.dispatchEvent(new dom.window.Event('input'));
    press('Исправить по пожеланиям'); await flush();
    const asked = calls.filter(([name]) => name === 'onCardGenerate').at(-1)[1].sections;
    assert.deepEqual(asked.map(item => item.about), [ids.sanzu, ids.ran, ids.kaku]);
    assert.ok(asked.every(item => item.text && item.wishes.startsWith('теплее')));
    assert.deepEqual([...root.querySelectorAll('.ku-bond-text')].map(node => node.value.slice(0, 5)), ['Новое', 'Новое', 'Новое']);
  } finally { studio.destroy(); }
});

test('«Отношения» switched off in the list switch off all the plates', () => {
  const { ids, get } = world();
  const holder = makeSection({ kind: 'relationships', title: 'Отношения', text: '' });
  const plate = makeBond(get().characters.find(card => card.id === ids.ran), 'Верит ему.');
  assert.equal(filledSections({ sections: [holder, plate] }).length, 1);
  assert.equal(filledSections({ sections: [{ ...holder, off: true }, plate] }).length, 0);
});

test('a line about two people goes to both; «Отношения» written from nothing land on plates and can be taken back', async () => {
  const twins = [{ id: '1', name: 'Ран' }, { id: '2', name: 'Риндо' }];
  assert.deepEqual(splitBonds('- Ran and Rindo: братья.\n- Ран и Коко: спорят.', twins), { items: [{ card: twins[0], text: 'братья.' }, { card: twins[1], text: 'братья.' }], rest: '- Ран и Коко: спорят.' });
  const { freshGeneration, runGeneration, renderSectionBar } = await import('../src/ui/card-generate-pane.js');
  const { spreadText } = await import('../src/ui/bond-gallery.js');
  const holder = makeSection({ kind: 'relationships', title: 'Отношения', text: '' });
  const draft = { sections: [holder], links: [] };
  const gen = freshGeneration(draft);
  const deps = { draft, card: { name: 'Майки' }, entryId: 'x', describe: null, setStatus() {}, redraw() {}, where: { fandom: () => '', folderAu: () => null },
    generate: async () => ({ results: [{ id: holder.id, title: 'Отношения', text: 'Ран: дразнит.\nКоко: считает деньги.' }], failed: null }), spread: section => spreadText(draft, section, twins) };
  await runGeneration(gen, { ...deps, jobs: [{ section: holder, fresh: true }], wishes: () => '' });
  assert.deepEqual(bondsOf(draft).map(section => [section.about, section.text]), [['1', 'дразнит.']]);
  assert.equal(holder.text, 'Коко: считает деньги.');
  const bar = renderSectionBar({ ...deps, gen, section: holder, openPage() {}, group: { count: 1, has: true, jobs: () => [] } });
  [...bar.querySelectorAll('button')].find(node => node.textContent.startsWith('Вернуть')).click();
  assert.deepEqual([bondsOf(draft).length, draft.links.length, holder.text], [0, 0, '']);
});
