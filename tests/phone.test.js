/** «Телефон»: the correspondence kept in the chat and the window inside the posts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PHONE_EXTRA, PHONE_READ, PHONE_PASSES, dropPhoneReadings, pendingPhone, replyWithPhone, storyText, buildPhonePrompt, buildReplyRequest, parseReplies, parseScene, witnessedPosts, readPhone, splitPhoneBlocks, threadOfBlock, threadOfChoice } from '../src/core/phone.js';
import { mountPhone } from '../src/integration/phone.js';

const people = [
  { name: 'Уно', names: ['Уно'], persona: true },
  { name: 'Коко', names: ['Коконой Хаджиме'], image: '/koko.png' },
  { name: 'Инупи', names: [] },
];
const options = { people, personaName: 'Уно' };
const post = 'Телефон мигнул.\n\n<phone chat="Коко" time="23:14">\n💬 Коко: ты где\n💬 Коко: ответь\n</phone>\n\nУно вздохнула.';

test('a block of a post becomes a conversation; the same talk headed by the persona is the same one', () => {
  const { marked, blocks } = splitPhoneBlocks(post);
  assert.equal(blocks.length, 1);
  assert.match(marked, /⟦zkphone:0⟧/);
  assert.doesNotMatch(marked, /<phone|💬/);
  assert.equal(threadOfBlock(blocks[0], options).key, 'dm:коко');
  assert.equal(threadOfBlock({ chat: 'Уно', lines: [{ from: 'Коконой Хаджиме', text: 'а' }] }, options).key, 'dm:коко');
  assert.equal(threadOfBlock({ chat: 'Бонтен', lines: [{ from: 'Коко', text: 'а' }] }, options).key, 'g:бонтен');
  assert.equal(threadOfBlock({ chat: 'Инупи', lines: [{ from: 'Коко', text: 'а' }, { from: 'Инупи', text: 'б' }] }, options).key, 'g:инупи', 'a talk between two others is not the persona’s own');
  assert.equal(splitPhoneBlocks('<phone chat="x">\n</phone>').blocks.length, 0);
});

test('a conversation of one and a group', () => {
  assert.deepEqual(threadOfChoice(['Коконой Хаджиме'], '', options), { key: 'dm:коко', title: 'Коко', members: ['Коко'] });
  assert.deepEqual(threadOfChoice(['Коко', 'Инупи'], 'Свои', options), { key: 'g:свои', title: 'Свои', members: ['Коко', 'Инупи'] });
  assert.equal(threadOfChoice([], '', options), null);
});

test('answers: only members speak, never the persona; in a talk of two an unsigned line is theirs', () => {
  const dm = { key: 'dm:коко', title: 'Коко', members: ['Коко'] };
  assert.deepEqual(parseReplies('<think>х</think>\n💬 Коко: «еду»\nУно: нет\nпять минут', { thread: dm, ...options }), [{ from: 'Коко', text: 'еду' }, { from: 'Коко', text: 'пять минут' }]);
  const group = { key: 'g:свои', title: 'Свои', members: ['Коко', 'Инупи'] };
  assert.deepEqual(parseReplies('💬 Инупи: ок\nчто-то без имени\n💬 Чужой: привет', { thread: group, ...options }), [{ from: 'Инупи', text: 'ок' }]);
});

test('the narrator is told what was typed in the window, who knows it, and how to write correspondence', () => {
  const chat = [{ mes: post }, { mes: 'дальше', extra: { [PHONE_EXTRA]: { messages: [{ key: 'dm:коко', title: 'Коко', members: ['Коко'], id: 'a', from: 'Уно', text: 'дома', mine: true }] } } }];
  const phone = readPhone(chat, options);
  assert.equal(phone.threads.get('dm:коко').entries.length, 3);
  assert.equal(phone.threads.get('dm:коко').last, 1);
  const { block, cut } = buildPhonePrompt(phone, { personaName: 'Уно', latest: 1 });
  assert.match(block, /only these know it: Уно, Коко/);
  assert.match(block, /\(just now\) Уно: дома/);
  assert.doesNotMatch(block, /ты где/, 'what the posts already hold is not sent twice');
  assert.match(block, /Never write messages from Уно/);
  assert.equal(cut, 0);
  assert.equal(buildPhonePrompt(phone, { format: false, characters: 5 }).block, '');
  assert.equal(buildPhonePrompt(phone, { characters: 5 }).cut, 1);
  const request = buildReplyRequest({ thread: phone.threads.get('dm:коко'), personaName: 'Уно', wait: false });
  assert.match(request[1].content, /Коко: ты где/);
});

function stage() {
  const dom = new JSDOM('<div id="chat"><div class="mes" mesid="0"><div class="mes_text">сырое</div></div></div><div id="leftSendForm"></div>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.MutationObserver = dom.window.MutationObserver;
  globalThis.requestAnimationFrame = fn => setTimeout(fn, 0);
  const chat = [{ name: 'Рассказчик', mes: post }];
  let saved = 0;
  const context = {
    chat, name1: 'Уно', getCurrentChatId: () => 'c', saveChat: async () => { saved += 1; },
    messageFormatting: text => text.split('\n\n').filter(Boolean).map(part => `<p>${part.replace(/</g, '&lt;')}</p>`).join(''),
  };
  const asked = [];
  const phone = mountPhone({
    getContext: () => context, enabled: () => true, people: () => people, contacts: () => people.filter(person => !person.persona),
    config: () => ({ format: true, profileId: '' }), setConfig() {}, profiles: () => [], time: () => '23:20',
    request: ({ thread }) => thread, generate: async thread => { asked.push(thread.entries.at(-1)?.text); return '💬 Коко: понял'; },
  });
  return { phone, chat, asked, saved: () => saved };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('the window stands where the block was; a message typed in it is answered and kept in the post', async () => {
  const { phone, chat, asked, saved } = stage();
  phone.draw();
  const text = document.querySelector('.mes_text');
  assert.equal(text.querySelectorAll('.ku-phone').length, 1);
  assert.doesNotMatch(text.textContent, /zkphone|<phone/);
  assert.match(text.textContent, /Телефон мигнул.*ты где.*Уно вздохнула/s);
  assert.equal(text.querySelector('.ku-phone-face img').getAttribute('src'), '/koko.png');
  const input = text.querySelector('textarea');
  input.value = 'дома';
  input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await settle();
  assert.deepEqual(asked, ['дома']);
  assert.deepEqual(chat[0].extra[PHONE_EXTRA].messages.map(item => [item.from, item.text, item.mine]), [['Уно', 'дома', true], ['Коко', 'понял', false]]);
  assert.ok(saved() >= 2);
  phone.draw();
  assert.match(text.textContent, /понял/);
  assert.equal(text.querySelectorAll('.ku-phone').length, 1);
  const before = text.innerHTML;
  phone.draw();
  assert.equal(text.innerHTML, before, 'a second drawing changes nothing');
  phone.unmount();
});

test('writing first: the button opens the choice under the last post, and the new window takes input', async () => {
  const { phone, chat } = stage();
  chat[0].mes = 'Тихий вечер.';
  document.getElementById('ku-phone-button').click();
  const box = document.querySelector('.ku-phone-picker input[type=checkbox]');
  box.checked = true;
  box.dispatchEvent(new window.Event('change'));
  await settle();
  [...document.querySelectorAll('.ku-phone-picker button')].find(item => item.textContent === 'Открыть чат').click();
  await settle();
  assert.equal(chat[0].extra[PHONE_EXTRA].open[0].key, 'dm:коко');
  assert.equal(document.querySelectorAll('.ku-phone').length, 1);
  assert.ok(document.querySelector('.ku-phone textarea'));
  [...document.querySelectorAll('.ku-phone button')].find(item => item.title === 'Убрать это окно из поста').click();
  await settle();
  assert.equal(chat[0].extra[PHONE_EXTRA], undefined);
  assert.equal(document.querySelector('.ku-phone'), null);
  assert.match(document.querySelector('.mes_text').textContent, /Тихий вечер/);
  phone.unmount();
});

test('the chronicler reads what was typed in the window once, with the next reply', () => {
  const typed = (id, text) => ({ [PHONE_EXTRA]: { messages: [{ key: 'dm:коко', title: 'Коко', members: ['Коко'], id, from: 'Уно', text, mine: true }] } });
  const chat = [{ mes: 'первый', extra: typed('a', 'буду в семь') }, { mes: 'мой пост', is_user: true }, { mes: 'второй' }];
  const read = replyWithPhone(chat, 2);
  assert.deepEqual(read.ids, ['a']);
  assert.match(read.text, /PHONE MESSAGES[\s\S]*Уно: буду в семь[\s\S]*второй$/);
  chat[2].extra = { [PHONE_READ]: read.ids, ...typed('b', 'уже иду') };
  chat.push({ mes: 'третий' });
  assert.deepEqual(replyWithPhone(chat, 3).ids, ['b'], 'what the second reply took in is not read again');
  assert.deepEqual(replyWithPhone(chat, 2).ids, ['a', 'b'], 'a check of that reply by hand reads its own again');
  assert.match(storyText(chat[0]), /^первый[\s\S]*буду в семь/);
  assert.equal(storyText({ mes: 'просто' }), 'просто');
});

test('what nobody has read yet waits for the chronicler, bound to the post of the newest message', () => {
  const typed = id => ({ messages: [{ key: 'dm:коко', title: 'Коко', members: ['Коко'], id, from: 'Уно', text: id, mine: true }] });
  const chat = [{ mes: 'а', extra: { [PHONE_EXTRA]: typed('a'), [PHONE_READ]: ['a'] } }, { mes: 'б', extra: { [PHONE_EXTRA]: typed('b') } }, { mes: 'в' }];
  const pending = pendingPhone(chat);
  assert.deepEqual([pending.ids, pending.at], [['b'], 1]);
  assert.match(pending.text, /Уно: b/);
  chat[1].extra[PHONE_READ] = ['b'];
  assert.deepEqual(pendingPhone(chat), { text: '', ids: [], at: -1 });
});

test('a removed message takes along what was read from it; the rest of that reading waits again', () => {
  const chat = [{ mes: 'а', extra: {
    [PHONE_READ]: ['a', 'b', 'c'],
    zk: { operationIds: ['reply', 'p1', 'p2'], reveals: [{ n: 1 }] },
    [PHONE_PASSES]: [{ id: 'x', ids: ['a', 'b'], operationIds: ['p1', 'p2'], reveals: [{ n: 1 }] }],
  } }, { mes: 'б', extra: { [PHONE_READ]: ['d'] } }];
  const first = dropPhoneReadings(chat, ['b'], 'zk');
  assert.deepEqual([...first.operationIds], ['p1', 'p2']);
  assert.deepEqual(first.replies, []);
  assert.deepEqual(chat[0].extra[PHONE_READ], ['c'], 'a counts as unread again');
  assert.deepEqual(chat[0].extra.zk, { operationIds: ['reply'], reveals: [] });
  assert.deepEqual(chat[0].extra[PHONE_PASSES], []);
  assert.deepEqual(dropPhoneReadings(chat, ['d'], 'zk').replies, [1], 'read with the reply itself: that reply is analysed again');
});

test('a removed phone message takes away the headcanon and tension proposals of its reading', () => {
  const hint = { id: 'h1', kind: 'headcanon', key: 'a|b', text: 'Пишет без точек' };
  const own = { id: 'h0', kind: 'tension-close', owner: { shared: true, itemId: 't' } };
  const chat = [{ extra: { zk: { records: [own, hint] }, [PHONE_READ]: ['x'], [PHONE_PASSES]: [{ id: 'p', ids: ['x'], operationIds: [], records: [hint] }] } }];
  dropPhoneReadings(chat, ['x'], 'zk');
  assert.deepEqual(chat[0].extra.zk.records, [own], 'the proposals of the reply itself stay');
});

test('a hero away writes first: their window opens under the last post and the answer is kept there', async () => {
  const { phone, chat, saved } = stage();
  assert.equal(await phone.reachOut('Коко'), true);
  await settle();
  assert.equal(chat[0].extra.zk_phone.messages.at(-1).text, 'понял');
  assert.ok(saved() > 0);
  phone.unmount();
});

test('posts are marked with who was there: the scene journal tells it', () => {
  const chat = [{ name: 'Р', mes: 'раз' }, { name: 'Уно', mes: 'два' }, { name: 'Р', mes: 'три' }];
  const scene = (messageIndex, presentIds) => ({ type: 'scene.set', messageIndex, payload: { presentIds } });
  const writers = [{ name: 'Коко', id: 'koko' }];
  const posts = witnessedPosts(chat, [scene(0, ['koko']), scene(2, [])], writers, { recent: 1, own: 5 });
  assert.deepEqual(posts.map(post => post.witnesses), [['Коко'], ['Коко'], ['Коко']], 'the one who leaves in a post saw its start');
  assert.deepEqual(witnessedPosts(chat, [], writers)[0].witnesses, null);
  const request = buildReplyRequest({ thread: { members: ['Коко'], title: 'Коко', entries: [] }, personaName: 'Уно', posts, wait: true, numbers: { known: false, holders: ['Инупи'] }, auto: true });
  assert.match(request[1].content, /\[Коко: WAS THERE\]\nР: раз/);
  assert.match(request[1].content, /how they get it right now[\s\S]*Инупи already text with Уно[\s\S]*PASS/);
  assert.match(request[0].content, /<scene>/);
  const known = buildReplyRequest({ thread: { members: ['Коко'], title: 'Коко', entries: [] }, personaName: 'Уно', wait: true, numbers: { known: true } });
  assert.match(known[1].content, /Do not invent how they got it/);
  assert.doesNotMatch(known[1].content, /PASS/);
});

test('the parallel scene is told apart from the messages', () => {
  assert.deepEqual(parseScene('<scene>Коко сидел.\n\nПотом взял телефон.</scene>\n💬 Коко: ты где\nпослесловие'), { scene: 'Коко сидел.\n\nПотом взял телефон.', rest: '💬 Коко: ты где', pass: false });
  assert.equal(parseScene('<scene>Коко сидел.\n💬 Коко: ау').scene, 'Коко сидел.');
  assert.equal(parseScene('просто проза без сообщений').rest, '');
  assert.equal(parseScene('PASS').pass, true);
});

test('writing first: the scene stands above the window, reaches the chronicler and the narrator, and survives a deletion', async () => {
  const { chat } = stage();
  let answerText = 'PASS';
  const asked = [];
  const phone = mountPhone({
    getContext: () => ({ chat, name1: 'Уно', getCurrentChatId: () => 'c', saveChat: async () => {}, messageFormatting: text => `<p>${text.replace(/</g, '&lt;')}</p>` }),
    enabled: () => true, people: () => people, contacts: () => [], config: () => ({}), setConfig() {}, profiles: () => [], time: () => '',
    request: options => { asked.push(options.wait); return options; }, generate: async () => answerText,
  });
  chat.splice(0, chat.length, { name: 'Р', mes: 'пост' });
  assert.equal(await phone.reachOut('Коко'), false);
  assert.equal(chat[0].extra, undefined, 'nothing appears when they decide not to write');
  answerText = '<scene>Коко долго смотрел на номер.</scene>\n💬 Коко: это Коко\n💬 Коко: спишь?';
  assert.equal(await phone.reachOut('Коко'), true);
  phone.draw();
  assert.match(document.querySelector('.ku-phone-scene').textContent, /Тем временем · Коко.*долго смотрел/);
  assert.match(storyText(chat[0]), /Behind the scenes[\s\S]*долго смотрел/);
  assert.match(buildPhonePrompt(readPhone(chat, options), { personaName: 'Уно' }).block, /did not see it: Коко долго смотрел/);
  document.querySelector('.ku-phone-row .ku-phone-del').click();
  await settle();
  assert.equal(chat[0].extra[PHONE_EXTRA].messages[0].scene, 'Коко долго смотрел на номер.');
  [...document.querySelectorAll('.ku-phone-chip')].find(item => item.textContent === 'Ответить заново')?.click();
  await settle();
  assert.equal(asked.at(-1), true, 'redoing what nobody asked for writes first again');
  phone.unmount();
});


test('only one the persona has written to may text first by themselves', async () => {
  const { personaTexted } = await import('../src/core/phone.js');
  const thread = (members, ...mine) => ({ members, entries: mine.map(value => ({ mine: value })) });
  const phone = { threads: new Map([['a', thread(['Санзу'], false, false)], ['b', thread(['Коко', 'Ран'], false, true)]]) };
  assert.equal(personaTexted(phone, ['Санзу']), false, 'only they wrote: the persona may have no phone at all');
  assert.equal(personaTexted(phone, ['коко']), true);
  assert.equal(personaTexted(phone, ['Хаитани Ран', 'Ран']), true);
  assert.equal(personaTexted(phone, ['Манджиро']), false);
  assert.equal(personaTexted({ threads: new Map() }, ['Коко']), false);
});

test('a parallel scene is taken away with its messages, and the window with them', async () => {
  const { chat } = stage();
  const gone = [];
  const phone = mountPhone({
    getContext: () => ({ chat, name1: 'Уно', getCurrentChatId: () => 'c', saveChat: async () => {}, messageFormatting: text => `<p>${text}</p>` }),
    enabled: () => true, people: () => people, contacts: () => [], config: () => ({}), setConfig() {}, profiles: () => [], time: () => '',
    request: options => options, generate: async () => '<scene>Коко ждал.</scene>\n💬 Коко: это Коко\n💬 Коко: спишь?', removed: ids => gone.push(...ids),
  });
  chat.splice(0, chat.length, { name: 'Р', mes: 'пост' });
  assert.equal(await phone.reachOut('Коко'), true);
  phone.draw();
  document.querySelector('.ku-phone-scene-del').click();
  await settle();
  phone.draw();
  assert.equal(chat[0].extra.zk_phone, undefined);
  assert.equal(gone.length, 2);
  assert.equal(document.querySelector('.ku-phone-scene, .ku-phone'), null);
  phone.unmount();
});
