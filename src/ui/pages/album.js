import { button, element } from '../helpers.js';
import { albumChats, findInAlbum } from '../../core/album.js';
import { fileToDataUrl, imageUrl } from '../../integration/wardrobe-images.js';

/**
 * «Альбом» (its own window on the top bar): funny and dear moments from all chats. A moment comes from a selection in a message
 * (the heart in the «…» menu or the chip over the selection), or is added here: a picture (a screenshot, a photo) or words by hand.
 * Nothing here goes to the model; «Вспомнить» asks the narrator to bring a moment back, in the chat it came from.
 * Every change goes through the handlers in index.js (albumCallbacks).
 */
export function createAlbumPages(ctx) {
  const render = (...args) => ctx.render(...args);
  const setStatus = (...args) => ctx.setStatus(...args);
  const act = (...args) => ctx.act(...args);
  const snapshot = () => ctx.snapshot;

  let query = '';
  let chatFilter = '';
  let armed = ''; // the moment whose delete button was pressed once
  let editing = ''; // the moment whose caption is open
  let writing = false; // the little form «Записать момент»
  let big = ''; // the picture shown large

  async function attempt(run, done) {
    try { const result = await run(); if (done) setStatus(done); return result; }
    catch (error) { setStatus(error?.message || String(error), true); return undefined; }
  }

  function card(item, here) {
    const meta = [item.chat, item.speaker && item.speaker !== item.chat ? item.speaker : '', item.when, item.added ? item.added.split('-').reverse().join('.') : ''].filter(Boolean).join(' · ');
    const body = element('div', { className: 'ku-album-card' });
    if (item.image) {
      const picture = element('img', { className: 'ku-album-img', src: imageUrl(item.image), alt: item.caption || 'Картинка из альбома', draggable: false });
      picture.addEventListener('click', () => { big = item.id; render(); });
      body.append(picture);
    }
    if (item.text) body.append(element('blockquote', { className: 'ku-album-quote', text: item.text }));
    if (editing === item.id) {
      const field = element('textarea', { rows: 2, value: item.caption ?? '', placeholder: 'Подпись: почему это смешно или дорого', 'aria-label': 'Подпись' });
      body.append(field, element('div', { className: 'ku-row' }, [
        button('Сохранить', 'btn small primary', () => { editing = ''; attempt(() => act('onAlbumEdit', { id: item.id, patch: { caption: field.value } }, 'album-edit'), 'Подпись сохранена'); }),
        button('Отмена', 'btn small', () => { editing = ''; render(); }),
      ]));
      setTimeout(() => field.focus(), 0);
    } else if (item.caption) body.append(element('p', { className: 'ku-album-caption', text: item.caption }));
    if (meta) body.append(element('div', { className: 'muted ku-small', text: meta }));
    const acts = element('div', { className: 'ku-row ku-album-acts' }, [
      button('✎', 'btn icon small', () => { editing = item.id; render(); }, item.caption ? 'Изменить подпись' : 'Добавить подпись'),
      ...(item.text && (!item.chatId || item.chatId === here) && here ? [button('📌 Вспомнить', 'btn small', () => attempt(() => act('onAlbumRecall', { id: item.id }, 'album-recall')), 'Со следующим ответом рассказчик вернёт этот момент в сцену')] : []),
      element('span', { className: 'ku-push' }),
      button(armed === item.id ? 'Точно убрать?' : '✕', `btn small${armed === item.id ? ' danger' : ' icon'}`, () => {
        if (armed !== item.id) { armed = item.id; render(); return; }
        armed = '';
        attempt(() => act('onAlbumRemove', { id: item.id }, 'album-remove'), 'Убрано из альбома');
      }, 'Убрать из альбома'),
    ]);
    body.append(acts);
    return body;
  }

  function writer() {
    const text = element('textarea', { rows: 3, placeholder: 'Что было: цитата, шутка, момент', 'aria-label': 'Момент' });
    const caption = element('input', { type: 'text', placeholder: 'Подпись (можно пусто)', 'aria-label': 'Подпись' });
    setTimeout(() => text.focus(), 0);
    return element('div', { className: 'card ku-album-writer' }, [
      element('h3', { text: 'Записать момент' }),
      text, caption,
      element('div', { className: 'ku-row' }, [
        button('В альбом', 'btn small primary', () => attempt(async () => { await act('onAlbumNote', { text: text.value, caption: caption.value }, 'album-note'); writing = false; render(); }, 'Момент в альбоме')),
        button('Отмена', 'btn small', () => { writing = false; render(); }),
      ]),
    ]);
  }

  function renderAlbum() {
    const book = snapshot().album ?? [];
    const here = snapshot().albumChatId ?? '';
    const chats = albumChats(book);
    if (chatFilter && !chats.some(item => item.chatId === chatFilter)) chatFilter = '';
    const found = findInAlbum(book, { query, chatId: chatFilter });
    const view = element('div', { className: 'ku-album' });

    const picker = element('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'Картинки в альбом' });
    picker.addEventListener('change', () => {
      const files = [...(picker.files ?? [])];
      picker.value = '';
      if (files.length) attempt(async () => { for (const file of files) await act('onAlbumPhoto', { imageDataUrl: await fileToDataUrl(file) }, 'album-photo'); }, files.length > 1 ? `Картинок в альбоме: ${files.length}` : 'Картинка в альбоме');
    });
    const search = element('input', { type: 'search', value: query, placeholder: 'Поиск по словам, подписям, именам', 'aria-label': 'Поиск по альбому' });
    search.addEventListener('change', () => { query = search.value; render(); });
    const which = element('select', { 'aria-label': 'Из какого чата' }, [
      element('option', { value: '', text: 'Все чаты' }),
      ...chats.map(item => element('option', { value: item.chatId, text: `${item.chat} · ${item.count}`, selected: item.chatId === chatFilter })),
    ]);
    which.addEventListener('change', () => { chatFilter = which.value; render(); });

    view.append(element('div', { className: 'card' }, [
      element('div', { className: 'ku-row' }, [
        element('h3', { text: `Альбом · ${book.length}${query || chatFilter ? ` · найдено ${found.length}` : ''}` }),
        element('span', { className: 'ku-push' }),
        button('＋ Картинка', 'btn small', () => picker.click(), 'Скриншот или фото с компьютера: можно несколько сразу'),
        button('＋ Записать', 'btn small', () => { writing = true; render(); }, 'Вписать момент руками'),
        picker,
      ]),
      element('div', { className: 'ku-row ku-album-filters' }, [search, ...(chats.length > 1 ? [which] : [])]),
      ...(book.length ? [] : [element('p', { className: 'muted ku-small', text: 'Пока пусто. Выделите в сообщении смешной момент и нажмите «💗 В альбом» (или сердечко в меню «…» под сообщением), либо добавьте картинку. Альбом один на все чаты и не стирается вместе с чатом.' })]),
      ...(book.length && !found.length ? [element('p', { className: 'muted ku-small', text: 'Ничего не нашлось.' })] : []),
    ]));
    if (writing) view.append(writer());
    view.append(element('div', { className: 'ku-album-grid' }, found.map(item => card(item, here))));

    const shown = big ? book.find(item => item.id === big && item.image) : null;
    if (shown) {
      const close = () => { big = ''; render(); };
      const layer = element('div', { className: 'ku-cal-layer ku-album-big', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Картинка' }, [
        element('img', { src: imageUrl(shown.image), alt: shown.caption || '' }),
        ...(shown.caption ? [element('p', { className: 'ku-album-caption', text: shown.caption })] : []),
      ]);
      layer.tabIndex = -1;
      layer.addEventListener('click', close);
      layer.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
      setTimeout(() => layer.focus(), 0);
      view.append(layer);
    }
    return view;
  }

  return { renderAlbum };
}

export const ALBUM_STYLE = `
.ku-album{display:flex;flex-direction:column;gap:12px}
.ku-album-filters{gap:8px}.ku-album-filters input{flex:1;min-width:160px}
.ku-album-grid{columns:3 260px;column-gap:12px}
.ku-album-card{break-inside:avoid;margin:0 0 12px;display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--k-line);border-radius:12px;background:var(--k-panel)}
.ku-album-img{width:100%;border-radius:8px;display:block;cursor:zoom-in}
.ku-album-quote{margin:0;padding:4px 0 4px 10px;border-left:3px solid var(--k-accent);white-space:pre-wrap;overflow-wrap:anywhere;font-style:italic}
.ku-album-caption{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ku-album-acts{gap:6px}
.ku-album-writer{display:flex;flex-direction:column;gap:8px}
.ku-album-big{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;cursor:zoom-out}
.ku-album-big img{max-width:92%;max-height:84%;border-radius:10px;object-fit:contain}
.ku-album-big .ku-album-caption{max-width:80%;text-align:center;padding:6px 12px;border-radius:8px;background:var(--k-panel);color:var(--k-text)}
`;
