import test from 'node:test';
import assert from 'node:assert/strict';
import { addToAlbum, albumChats, findInAlbum, mergeChatAlbum, normalizeAlbumBook, removeFromAlbum, updateAlbumItem } from '../src/core/album.js';

test('альбом: момент со словами или картинкой, двойник того же чата не берётся, из другого чата — берётся', () => {
  let book = addToAlbum([], { id: 'a', text: ' «Ты моя» ', chatId: 'c1', chat: 'Ран', added: '2026-12-08' });
  assert.equal(book[0].text, '«Ты моя»');
  assert.throws(() => addToAlbum(book, { id: 'b', text: '«ты моя»', chatId: 'c1' }), /уже в альбоме/);
  book = addToAlbum(book, { id: 'b', text: '«Ты моя»', chatId: 'c2', chat: 'Риндо' });
  book = addToAlbum(book, { id: 'p', image: 'user/images/kulisy-album/x.png', caption: 'скрин' });
  assert.equal(book.length, 3);
  assert.throws(() => addToAlbum(book, { id: 'e', text: '  ' }), /Нечего сохранить/);
  assert.equal(normalizeAlbumBook([{ id: 'x' }, { text: 'без id' }, null]).length, 0);
});

test('альбом: подпись, удаление, поиск и список чатов', () => {
  let book = normalizeAlbumBook([
    { id: 'a', text: 'сковородка', chatId: 'c1', chat: 'Ран', speaker: 'Ран' },
    { id: 'b', text: 'кот на шкафу', chatId: 'c2', chat: 'Риндо' },
    { id: 'c', text: 'снова сковородка', chatId: 'c1', chat: 'Ран' },
  ]);
  book = updateAlbumItem(book, 'b', { caption: 'ахаха' });
  assert.equal(book.find(item => item.id === 'b').caption, 'ахаха');
  assert.deepEqual(findInAlbum(book, { query: 'сковород' }).map(item => item.id), ['c', 'a'], 'новые сверху');
  assert.deepEqual(findInAlbum(book, { query: 'ахах' }).map(item => item.id), ['b'], 'ищет и по подписи');
  assert.deepEqual(findInAlbum(book, { chatId: 'c2' }).map(item => item.id), ['b']);
  assert.deepEqual(albumChats(book), [{ chatId: 'c1', chat: 'Ран', count: 2 }, { chatId: 'c2', chat: 'Риндо', count: 1 }]);
  assert.equal(removeFromAlbum(book, 'a').length, 2);
});

test('альбом: моменты из старого альбома чата переезжают один раз, без двойников', () => {
  const old = [{ id: 'moment-1', text: 'у плиты', speaker: '', when: 'день 2', cast: ['Ран'] }, { id: 'moment-2', text: '' }];
  const first = mergeChatAlbum([], old, { chatId: 'c1', chat: 'Ран' });
  assert.equal(first.moved, 1);
  assert.deepEqual(first.book[0], { id: 'c1:moment-1', text: 'у плиты', chatId: 'c1', chat: 'Ран', when: 'день 2', cast: ['Ран'] });
  const again = mergeChatAlbum(first.book, old, { chatId: 'c1', chat: 'Ран' });
  assert.equal(again.moved, 0);
  assert.equal(again.book.length, 1);
});

test('окно «Альбом»: карточки, поиск по чату, «Вспомнить» только в своём чате, удаление в два нажатия', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="host"></div>');
  const before = { document: globalThis.document, Node: globalThis.Node };
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  try {
    const { createAlbumPages } = await import('../src/ui/pages/album.js');
    const calls = [];
    const host = dom.window.document.getElementById('host');
    const ctx = {
      snapshot: { albumChatId: 'c1', album: [
        { id: 'a', text: 'сковородка', chatId: 'c1', chat: 'Ран', speaker: 'Ран' },
        { id: 'b', text: 'кот на шкафу', chatId: 'c2', chat: 'Риндо' },
        { id: 'p', image: 'user/images/kulisy-album/x.png', caption: 'скрин' },
      ] },
      act: (name, payload) => { calls.push([name, payload]); return Promise.resolve(); },
      setStatus: () => {},
      render: () => { host.replaceChildren(page.renderAlbum()); },
    };
    const page = createAlbumPages(ctx);
    ctx.render();
    assert.equal(host.querySelectorAll('.ku-album-card').length, 3);
    assert.match(host.textContent, /Альбом · 3/);
    const buttons = label => [...host.querySelectorAll('button')].filter(item => item.textContent === label);
    assert.equal(buttons('📌 Вспомнить').length, 1, 'вспомнить можно только момент этого чата');
    buttons('📌 Вспомнить')[0].click();
    assert.deepEqual(calls.at(-1), ['onAlbumRecall', { id: 'a' }]);
    const select = host.querySelector('select');
    select.value = 'c2';
    select.dispatchEvent(new dom.window.Event('change'));
    assert.equal(host.querySelectorAll('.ku-album-card').length, 1);
    assert.match(host.textContent, /кот на шкафу/);
    host.querySelector('.ku-album-card button[title="Убрать из альбома"]').click();
    assert.equal(calls.filter(([name]) => name === 'onAlbumRemove').length, 0, 'первое нажатие только спрашивает');
    buttons('Точно убрать?')[0].click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls.at(-1), ['onAlbumRemove', { id: 'b' }]);
  } finally { Object.assign(globalThis, before); }
});
