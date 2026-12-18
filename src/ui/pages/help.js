import { button, element } from '../helpers.js';
import { ENTRY_GROUPS } from '../../core/worlds.js';
import { GROUP_LABELS, TYPE_LABELS } from './encyclopedia.js';
import { openLightbox } from './help-lightbox.js';
import { createObsidianPanel } from './encyclopedia-obsidian.js';
import { helpCategories } from './help-content.js';
import { isImageCover, setCategoryEdit, addCustomCard, addSection, applyHelpEdits, clearCardEdit, clearOrder, hideCard, isEmptyEdits, moveCard, moveSection, placeCard, removeCustomCard, removeSection, sectionKey, setCardEdit, setSectionEdit, showCard, showSection, updateCustomCard } from '../../core/help-edits.js';
import { createMemoryHelpStore } from '../../integration/help-store.js';
import { fileToDataUrl, imageUrl, shrinkDataUrl } from '../../integration/wardrobe-images.js';
import { applyFormat, linkTo, parseBlocks, parseGoTarget } from '../../core/rich-text.js';
import { MOVED_SECTIONS, NAV_TABS, WINDOWS } from '../layout.js';
import { SETTINGS_PAGES, TOP_BAR_BUTTONS, linkGroups } from './help-links.js';
import { searchCards, searchWords } from '../../core/help-search.js';

/**
 * Окно «Справочник»: карточки по всем возможностям Закулисья (обложка-значок, заголовок, одна строка), поиск по словам и разделы слева.
 * Нажатие на карточку открывает её целиком. Содержимое: help-content.js. Стили карточек и списка слева общие с энциклопедией (ke-*).
 *
 * Любую карточку можно поправить прямо здесь (✎ Править), спрятать или сделать свою: правки лежат отдельно от встроенного текста
 * (файл user/files/zakulisie-help.json, см. integration/help-store.js), «Вернуть как было» убирает правку.
 */
const FORMAT_BUTTONS = Object.freeze([
  ['bold', 'Ж', 'Жирный (Ctrl+B)'], ['italic', 'К', 'Курсив (Ctrl+I)'], ['strike', 'З', 'Зачёркнутый'], ['code', '‹›', 'Как код'],
  ['h1', 'Заголовок', 'Крупный заголовок строки'], ['h2', 'Подзаголовок', 'Заголовок помельче'],
  ['ul', '• Список', 'Список с точками'], ['ol', '1. Список', 'Нумерованный список'], ['quote', '❝ Цитата', 'Цитата'], ['link', '🔗 Ссылка', 'Ссылка на сайт (Ctrl+K)'], ['hr', '— Черта', 'Разделительная черта'],
]);

const SUGGESTIONS = 8;
export function createHelpPage(ctx) {
  const h = { catEdit: null, secEdit: '', cat: '', query: '', cardId: '', hiddenView: false, edit: null, armed: '', loading: false };
  const fallback = createMemoryHelpStore();
  const store = () => ctx.options?.help ?? fallback;
  const setStatus = (...args) => ctx.setStatus(...args);

  async function attempt(run, done) {
    try { await run(); if (done) setStatus(done); } catch (error) { setStatus(error?.message || String(error), true); }
    ctx.render();
  }
  const change = (fn, done) => attempt(() => store().apply(fn), done);
  const caption = text => element('span', { className: 'ke-lbl', text });
  /** The files of Obsidian (the set, the world as notes, the changes from a folder): they live in the tab «Obsidian и ИИ» of this help. */
  const obsidian = createObsidianPanel({ ctx, enc: () => ctx.options?.encyclopedia ?? null, attempt, setStatus });

  function everything() {
    const base = helpCategories({ typeLabels: TYPE_LABELS, groupLabels: GROUP_LABELS, entryGroups: ENTRY_GROUPS });
    const { categories, hiddenCards, hiddenSections } = applyHelpEdits(base, store().data);
    const cards = categories.flatMap(category => category.sections.flatMap(section => section.cards.map(card => ({ card, category, section }))));
    return { categories, cards, hiddenCards, hiddenSections };
  }

  /** The cover of a card: the sign typed in, or the picture the user loaded. */
  const coverNode = (cover, className) => (isImageCover(cover)
    ? element('span', { className: `${className} has-img`, 'aria-hidden': 'true' }, [element('img', { src: imageUrl(cover), alt: '', loading: 'lazy' })])
    : element('span', { className: className, text: cover, 'aria-hidden': 'true' }));

  function cardButton(entry, withCategory) {
    const { card, category } = entry;
    const node = element('button', { type: 'button', className: 'ke-gcard', title: card.title }, [
      coverNode(card.cover, 'ke-gcover'),
      element('span', { className: 'ke-gbody' }, [
        element('span', { className: 'ke-gtitle', text: card.title }),
        ...(withCategory || card.badge ? [element('span', { className: 'ke-badge', text: withCategory ? category.title : card.badge })] : []),
        ...(card.edited || card.custom ? [element('span', { className: 'ke-badge ke-mine', text: card.custom ? 'моя' : 'изменена' })] : []),
        element('span', { className: 'ke-gsum', text: card.summary }),
      ]),
    ]);
    // the place in the list is remembered: «Назад» comes back to it, not to the top
    node.addEventListener('click', () => { h.listScroll = ctx.readScroll?.() ?? 0; h.cardId = card.id; h.armed = ''; ctx.nextScroll?.(0); ctx.render(); });
    // a cross in the corner: the card goes without opening it (the first press asks, the second does it)
    const sure = h.armed === card.id;
    const del = element('button', { type: 'button', className: `ke-gdel${sure ? ' sure' : ''}`, title: sure ? 'Нажмите ещё раз: карточка будет удалена' : 'Удалить карточку', 'aria-label': `Удалить карточку «${card.title}»`, text: sure ? 'Точно?' : '✕' });
    del.addEventListener('click', event => { event.stopPropagation(); removeCard(card); });
    const wrap = element('div', { className: 'ke-gwrap' }, [node, del]);
    // in a section (not in the results of a search) the card can be moved: arrows in the corner, or taken by the hand and put before another one
    const { section } = entry;
    if (!withCategory && section) {
      const key = sectionKey(category.id, section.id);
      const ids = section.cards.map(item => item.id);
      const at = ids.indexOf(card.id);
      const put = to => change(edits => moveCard(edits, key, ids, card.id, to), 'Карточка переставлена');
      const arrow = (text, title, to, off) => { const b = element('button', { type: 'button', className: 'ke-gmv', title, 'aria-label': title, text }); if (off) b.disabled = true; b.addEventListener('click', event => { event.stopPropagation(); put(to); }); return b; };
      if (ids.length > 1) wrap.append(element('div', { className: 'ke-gmoves' }, [arrow('⇤', 'В начало раздела', 0, at === 0), arrow('◀', 'Левее', at - 1, at === 0), arrow('▶', 'Правее', at + 1, at === ids.length - 1), arrow('⇥', 'В конец раздела', ids.length - 1, at === ids.length - 1)]));
      wrap.draggable = true;
      wrap.addEventListener('dragstart', event => { h.drag = { key, id: card.id }; wrap.classList.add('dragging'); try { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', card.id); } catch { /* not every browser lets this be set */ } });
      wrap.addEventListener('dragend', () => { h.drag = null; wrap.classList.remove('dragging'); });
      wrap.addEventListener('dragover', event => { if (h.drag?.key === key && h.drag.id !== card.id) { event.preventDefault(); wrap.classList.add('over'); } });
      wrap.addEventListener('dragleave', () => wrap.classList.remove('over'));
      wrap.addEventListener('drop', event => {
        wrap.classList.remove('over');
        if (h.drag?.key !== key || h.drag.id === card.id) return;
        event.preventDefault();
        const from = ids.indexOf(h.drag.id);
        const moving = h.drag.id;
        h.drag = null;
        if (from >= 0) change(edits => moveCard(edits, key, ids, moving, at), 'Карточка переставлена');
      });
    }
    return wrap;
  }

  /** «Удалить»: one's own card goes for good, a built-in one is put away (the extension brings it back with a new version, and «Удалённые» returns it at once). Asks twice. */
  function removeCard(card) {
    if (h.armed !== card.id) { h.armed = card.id; ctx.render(); return; }
    h.armed = ''; h.cardId = '';
    if (card.custom) change(edits => removeCustomCard(edits, card.id), 'Карточка удалена');
    else change(edits => hideCard(edits, card.id), 'Карточка удалена. Вернуть можно слева, в списке «Удалённые»');
  }

  /** The marks of a line (bold, italic, a link…) as nodes. Nothing is taken as HTML: only the known marks are drawn. */
  const marks = kids => kids.map(kid => {
    if (kid.t === 'text') return document.createTextNode(kid.text);
    if (kid.t === 'code') return element('code', { className: 'ke-gcode', text: kid.text });
    const go = kid.t === 'a' ? parseGoTarget(kid.href) : null;
    if (go) {
      // a link inside the extension: to a card of the help, a page of the extension or a section of the settings
      const node = element('a', { href: '#', className: 'ke-golink', role: 'link', title: 'Перейти' }, marks(kid.kids));
      node.addEventListener('click', event => { event.preventDefault(); navigate(go); });
      return node;
    }
    const tag = { b: 'strong', i: 'em', s: 'del', a: 'a' }[kid.t];
    return element(tag, kid.t === 'a' ? { href: kid.href, target: '_blank', rel: 'noopener noreferrer' } : {}, marks(kid.kids));
  });

  /** Where a link inside the extension leads. Nothing is guessed: an unknown place only says so. */
  function navigate({ kind, id }) {
    try {
      if (kind === 'card') {
        const found = everything().cards.find(entry => entry.card.id === id);
        if (!found) { setStatus('Такой карточки в справочнике больше нет.', true); return; }
        Object.assign(h, { query: '', cat: '', cardId: id, hiddenView: false, edit: null, armed: '' });
        ctx.render();
        return;
      }
      if (kind === 'tab') {
        if (!NAV_TABS.some(([tab]) => tab === id)) { setStatus('Такой страницы нет.', true); return; }
        if (ctx.options?.onOpenTab) ctx.options.onOpenTab(id); else ctx.setTab?.(id);
        return;
      }
      if (kind === 'window') {
        const own = TOP_BAR_BUTTONS.find(item => item.id === id);
        if (own) {
          if (ctx.options?.onOpenButton?.(own.buttonId) !== true) setStatus(`Не получилось открыть «${own.title}».`, true);
          return;
        }
        const window = WINDOWS.find(item => item.id === id);
        if (!window) { setStatus('Такой кнопки на верхней панели нет.', true); return; }
        if (ctx.options?.onOpenWindow) ctx.options.onOpenWindow(id); else ctx.setTab?.(window.tabs[0]);
        return;
      }
      if (kind === 'hub') {
        if (!SETTINGS_PAGES.has(id)) { setStatus('Такой страницы в настройках нет.', true); return; }
        if (ctx.options?.onMoved?.(id, { section: '', focus: '' }) !== true) setStatus('Не получилось открыть настройки.', true);
        return;
      }
      if (kind === 'settings') {
        const page = MOVED_SECTIONS[id];
        const opened = page ? ctx.options?.onMoved?.(page, { section: id, focus: '' }) : false;
        if (opened !== true) setStatus('Не получилось открыть настройки.', true);
      }
    } catch (error) { setStatus(error?.message || 'Не получилось перейти.', true); }
  }

  /** A text of a card as blocks: paragraphs, headings, lists, a quote, a line (the formatting is in core/rich-text.js). */
  const paragraphs = body => parseBlocks(body).map(block => {
    if (block.type === 'hr') return element('hr', { className: 'ke-ghr' });
    if (block.type === 'h') return element(`h${block.level + 3}`, { className: `ke-gh ke-gh${block.level}` }, marks(block.kids));
    if (block.type === 'quote') return element('blockquote', { className: 'ke-gquote' }, marks(block.kids));
    if (block.type === 'ul' || block.type === 'ol') return element(block.type, { className: 'ke-glist' }, block.items.map(item => element('li', {}, marks(item))));
    return element('p', { className: 'ke-gp' }, marks(block.kids));
  });

  /** A step inside a part: its number (1, or 1.1 for a sub-step), the pictures of the step beside the text that belongs to them (in a narrow window the text goes under the pictures), then its sub-steps. */
  function stepNode(number, body, image, subs) {
    const pictures = imagesOf(image);
    const text = paragraphs(body);
    return element('section', { className: `ke-step${String(number).includes('.') ? ' ke-substep' : ''}` }, [
      element('div', { className: 'ke-stepnum', text: String(number), 'aria-hidden': 'true' }),
      element('div', { className: 'ke-stepmain' }, [
        ...(pictures.length || text.length ? [element('div', { className: 'ke-steprow' }, [
          ...(pictures.length ? [element('div', { className: 'ke-gimgs ke-steppics' }, pictures.map(path => pictureNode(path, '')))] : []),
          ...(text.length ? [element('div', { className: 'ke-steptext' }, text)] : []),
        ])] : []),
        ...(subs?.length ? [element('div', { className: 'ke-substeps' }, subs.map(([subText, subPictures], at) => stepNode(`${number}.${at + 1}`, subText, subPictures)))] : []),
      ]),
    ]);
  }

  /** A part of a card: the label as a heading, its own pictures and text, then its steps (if it has any). */
  function partNode([label, body, image, steps]) {
    return element('div', { className: 'ke-gpart' }, [
      ...(label ? [element('div', { className: 'ke-glab', text: label })] : []),
      ...(imagesOf(image).length ? [element('div', { className: 'ke-gimgs' }, imagesOf(image).map(path => pictureNode(path, label)))] : []),
      ...paragraphs(body),
      ...(steps?.length ? [element('div', { className: 'ke-steps' }, steps.map(([text, pictures, subs], at) => stepNode(at + 1, text, pictures, subs)))] : []),
    ]);
  }

  /** A part for the editor: copies, so that the card itself is not changed before «Сохранить». */
  const draftPart = ([label, body, image, steps]) => {
    const pictures = [...imagesOf(image)];
    const inner = (steps ?? []).map(([text, list, subs]) => (subs?.length ? [text, [...imagesOf(list)], subs.map(([subText, subList]) => [subText, [...imagesOf(subList)]])] : [text, [...imagesOf(list)]]));
    return inner.length ? [label, body, pictures, inner] : pictures.length ? [label, body, pictures] : [label, body];
  };
  /** All the pictures of some parts (those of the steps too). */
  const picturesOfParts = parts => parts.flatMap(part => [...imagesOf(part[2]), ...(part[3] ?? []).flatMap(step => [...imagesOf(step[1]), ...(step[2] ?? []).flatMap(sub => imagesOf(sub[1]))])]);
  const hasContent = part => Boolean(String(part[1] ?? '').trim() || imagesOf(part[2]).length || (part[3] ?? []).some(step => String(step[0] ?? '').trim() || imagesOf(step[1]).length || (step[2] ?? []).some(sub => String(sub[0] ?? '').trim() || imagesOf(sub[1]).length)));

  /** The places a link can lead to, in the order of the top bar: a button, and under it its tabs (help-links.js). */
  const placeGroups = () => linkGroups(everything().cards);
  /** «🧭 Ссылка на страницу»: a list of places; the choice turns the selected words into a link. `apply(target, name)` is told the place and its name. */
  function placePicker(apply) {
    const groups = placeGroups();
    const indent = '\u00a0\u00a0\u00a0\u00a0';
    const select = element('select', { className: 'ke-placepick', 'aria-label': 'Ссылка на страницу', title: 'Выделите слово и выберите, куда оно будет вести: сначала кнопка верхней панели, под ней её вкладки' }, [
      element('option', { value: '', text: '🧭 Ссылка на страницу…' }),
      ...groups.map(group => element('optgroup', { label: group.label }, group.options.map(option => element('option', { value: option.value, text: `${option.level ? indent : ''}${option.label}` })))),
    ]);
    select.addEventListener('change', () => {
      const value = select.value;
      const name = (select.selectedOptions?.[0]?.textContent ?? '').replace(/\u00a0/g, ' ').trim();
      select.value = '';
      if (!value) return;
      apply(value, name);
    });
    return select;
  }
  /** The text with the selection turned into a link to `target`. */
  const applyPlace = (value, start, end, target, name) => linkTo(value, start, end, target, name);

  /** The pictures of a part (an old single path is a list of one). */
  const imagesOf = value => (Array.isArray(value) ? value : value ? [value] : []);

  /** A picture of a part: a click makes it big or small again. */
  function pictureNode(path, label) {
    const node = element('img', { className: 'ke-gimg', src: imageUrl(path), alt: label || '', loading: 'lazy', title: 'Нажмите, чтобы рассмотреть крупно: колесо мыши приближает, картинку можно двигать' });
    // the picture opens big over the window; the arrows there go through the other pictures of the same card
    node.addEventListener('click', () => {
      try {
        const scope = node.closest('.ke-gdetail') ?? node.closest('.ke-help') ?? node.parentNode;
        const shown = [...scope.querySelectorAll('.ke-gimg:not(.lost)')];
        openLightbox(node, shown.map(item => ({ src: item.currentSrc || item.src, alt: item.alt })), Math.max(0, shown.indexOf(node)));
      } catch (error) { setStatus(`Не получилось открыть картинку: ${error?.message || error}`, true); }
    });
    node.addEventListener('error', () => { node.alt = 'Картинка не нашлась на сервере'; node.classList.add('lost'); });
    return node;
  }

  /** `direct`: the section holds this one card only, so its text stands on the section page itself and «Назад» leads to all the sections. */
  function detail(entry, direct = false) {
    const { card, category } = entry;
    const actions = element('div', { className: 'ku-row ke-gactions' }, [
      button('✎ Править', 'btn small', () => { const place = entry.section ? sectionKey(category.id, entry.section.id) : ''; h.edit = { id: card.id, category: category.id, place, placeInitial: place, custom: Boolean(card.custom), draft: { cover: card.cover, title: card.title, summary: card.summary, parts: card.parts.map(draftPart) } }; h.edit.initial = [...picturesOfParts(card.parts), ...(isImageCover(card.cover) ? [card.cover] : [])]; h.edit.uploaded = []; h.edit.preview = new Set(); ctx.render(); }, 'Поправить текст этой карточки'),
      ...(card.edited ? [button('↺ Как было', 'btn small', () => change(edits => clearCardEdit(edits, card.id), 'Карточка возвращена как была'), 'Убрать вашу правку и вернуть встроенный текст')] : []),
      button(h.armed === card.id ? 'Точно удалить?' : '🗑 Удалить', 'btn small danger', () => removeCard(card), card.custom ? 'Убрать свою карточку насовсем' : 'Убрать карточку: вернуть можно слева, в списке «Удалённые»'),
    ]);
    return element('div', { className: 'ke-gdetail' }, [
      button('← Назад', 'btn small ke-back', () => { h.cardId = ''; h.armed = ''; if (direct) h.cat = ''; ctx.nextScroll?.(direct ? 0 : h.listScroll ?? 0); ctx.render(); }, direct ? 'Ко всем разделам' : 'К карточкам раздела'),
      element('div', { className: 'ke-ghead' }, [
        coverNode(card.cover, 'ke-gbig'),
        element('div', {}, [element('h3', { text: card.title }), element('span', { className: 'ke-badge', text: card.badge || category.title }), ...(card.edited || card.custom ? [element('span', { className: 'ke-badge ke-mine', text: card.custom ? 'моя карточка' : 'изменена вами' })] : [])]),
      ]),
      ...card.parts.map(partNode),
      actions,
    ]);
  }

  /**
   * The field of a sign: typed or pasted symbols, or a picture of one's own (a file or the clipboard; shrunk to an icon, a gif stays as it is).
   * `target[prop]` holds the sign or the path; `uploaded` collects the paths put on the server in this editing (they go off it if not kept).
   */
  function coverField(target, prop, uploaded, names = { sign: 'Значок на обложке', file: 'Файл картинки для значка' }) {
    const cover = element('input', { type: 'text', value: isImageCover(target[prop]) ? '' : (target[prop] ?? ''), maxLength: 12, placeholder: '🙂', 'aria-label': names.sign, className: 'ke-covin' });
    cover.addEventListener('input', () => { target[prop] = cover.value; });
    const load = files => attempt(async () => {
      const file = [...files][0];
      if (!file) return;
      if (!/^image\//.test(file.type)) throw new Error('Нужна картинка: PNG, JPEG, WebP, GIF или SVG.');
      const send = store().uploadImage;
      if (!send) throw new Error('Хранение картинок здесь не подключено.');
      let url = await fileToDataUrl(file, 10_000_000);
      // a browser that can draw (not a bare test page) shrinks it; a picture that does not open in three seconds goes as it is
      if (!/^data:image\/(gif|svg)/.test(url) && typeof createImageBitmap === 'function') { try { url = await Promise.race([shrinkDataUrl(url, 256), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))]); } catch { /* the picture is sent as it is */ } }
      const path = await send(url);
      uploaded.push(path);
      target[prop] = path;
    }, 'Значок загружен');
    cover.addEventListener('paste', event => {
      const files = [...(event.clipboardData?.files ?? [])].filter(item => /^image\//.test(item.type));
      if (!files.length) return;
      event.preventDefault();
      load(files);
    });
    const file = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg', hidden: true, 'aria-label': names.file });
    file.addEventListener('change', () => { const chosen = [...(file.files ?? [])]; file.value = ''; if (chosen.length) load(chosen); });
    return element('div', { className: 'ke-covbox' }, isImageCover(target[prop])
      ? [coverNode(target[prop], 'ke-covpic'), button('Другая картинка', 'btn small', () => file.click(), 'Выбрать другой файл для значка'), button('✕ Вернуть значок-символ', 'btn small', () => { target[prop] = '📄'; ctx.render(); }, 'Убрать картинку и снова вписывать символ'), file]
      : [cover, button('🖼 Загрузить', 'btn small', () => file.click(), 'Своя картинка вместо символа: PNG, JPEG, WebP, GIF или SVG; её можно и вставить из буфера обмена в поле слева'), file]);
  }

  /** The editor of a card: a sign, a title, a short line, and the parts (a label and a text each). */
  function editor(categoryTitle, categories = []) {
    const e = h.edit;
    const draft = e.draft;
    const coverBox = coverField(draft, 'cover', e.uploaded);
    const title = element('input', { type: 'text', value: draft.title ?? '', maxLength: 120, 'aria-label': 'Заголовок карточки' });
    title.addEventListener('input', () => { draft.title = title.value; });
    const summary = element('input', { type: 'text', value: draft.summary ?? '', maxLength: 160, placeholder: 'пусто: возьмётся первое предложение текста', 'aria-label': 'Короткая строка на карточке' });
    summary.addEventListener('input', () => { draft.summary = summary.value; });
    const caption = text => element('span', { className: 'ke-lbl', text });
    /**
     * One text with its pictures: the formatting buttons, the pictures (each with a cross), the field, the preview and the button of pictures.
     * `owner` is the array in the draft (a part or a step); the text and the pictures stand at `textAt` and `imagesAt` of it.
     */
    const textBlock = (owner, textAt, imagesAt, { key, name, pictureName, caption: alt }) => {
      const body = element('textarea', { rows: imagesAt === 2 ? 10 : 6, maxLength: 8000, 'aria-label': name, placeholder: 'Текст. Картинку можно вставить сюда из буфера (Ctrl+V) или добавить кнопкой ниже.' });
      body.value = owner[textAt] ?? '';
      const preview = element('div', { className: 'ke-gpreview' });
      const showing = e.preview.has(key);
      const paintPreview = () => preview.replaceChildren(...paragraphs(body.value));
      // in the preview the links only show: leaving the editor would lose what is typed
      preview.addEventListener('click', event => { if (event.target.closest?.('.ke-golink')) { event.preventDefault(); event.stopPropagation(); setStatus('В предпросмотре ссылки не работают: они заработают в самой карточке.'); } }, true);
      if (showing) paintPreview();
      body.addEventListener('input', () => { owner[textAt] = body.value; if (showing) paintPreview(); });
      /** A mark put on the selected words (or on the lines the selection touches) without leaving the field. */
      const format = kind => {
        const next = applyFormat(body.value, body.selectionStart, body.selectionEnd, kind);
        body.value = next.value;
        owner[textAt] = next.value;
        body.focus();
        body.setSelectionRange(next.start, next.end);
        if (showing) paintPreview();
      };
      body.addEventListener('keydown', event => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
        const kind = { b: 'bold', i: 'italic', k: 'link' }[event.key.toLowerCase()];
        if (kind) { event.preventDefault(); format(kind); }
      });
      /** Pictures from files or the clipboard (as many as wanted) go to the server one by one; the text keeps their paths. */
      const attach = files => attempt(async () => {
        const list = [...files];
        if (!list.length || list.some(file => !/^image\//.test(file.type))) throw new Error('Нужна картинка: PNG, JPEG, WebP, GIF или SVG.');
        const send = store().uploadImage;
        if (!send) throw new Error('Хранение картинок здесь не подключено.');
        for (const file of list) {
          const path = await send(await fileToDataUrl(file));
          e.uploaded.push(path);
          owner[imagesAt] = [...imagesOf(owner[imagesAt]), path];
        }
      }, 'Картинки добавлены');
      body.addEventListener('paste', event => {
        const files = [...(event.clipboardData?.files ?? [])].filter(item => /^image\//.test(item.type));
        if (!files.length) return;
        event.preventDefault();
        attach(files);
      });
      const file = element('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg', multiple: true, hidden: true, 'aria-label': pictureName });
      file.addEventListener('change', () => { const chosen = [...(file.files ?? [])]; file.value = ''; if (chosen.length) attach(chosen); });
      const pictures = imagesOf(owner[imagesAt]);
      const drop = at => {
        const rest = pictures.filter((_, i) => i !== at);
        if (rest.length) owner[imagesAt] = rest;
        else if (imagesAt === 2 && owner[3]?.length) owner[2] = [];
        else if (imagesAt === 1 && owner[2]?.length) owner[1] = [];
        else owner.length = imagesAt;
        ctx.render();
      };
      // The formatting bar appears beside the mouse when words are selected (a long text is not scrolled back to a bar at the top); the keys still work.
      const bar = element('div', { className: 'ke-fmtbar ke-float', role: 'toolbar', 'aria-label': 'Форматирование текста', hidden: true }, [
          ...FORMAT_BUTTONS.map(([kind, label, hint]) => button(label, `btn small ke-fmt ke-fmt-${kind}`, () => format(kind), hint)),
          placePicker((target, name) => {
            const next = applyPlace(body.value, body.selectionStart, body.selectionEnd, target, name);
            body.value = next.value;
            owner[textAt] = next.value;
            body.focus();
            body.setSelectionRange(next.start, next.end);
            if (showing) paintPreview();
          }),
        ]);
      const wrap = element('div', { className: 'ke-tawrap' }, [body, bar]);
      bar.addEventListener('mousedown', event => { if (event.target.closest?.('button')) event.preventDefault(); }); // a press does not take the selection away from the field
      const hideBar = () => { bar.hidden = true; };
      body.addEventListener('mouseup', event => {
        const x = event.clientX;
        const y = event.clientY;
        setTimeout(() => {
          if (body.selectionStart === body.selectionEnd) { hideBar(); return; }
          const box = wrap.getBoundingClientRect();
          bar.hidden = false;
          const width = bar.offsetWidth || 0;
          const height = bar.offsetHeight || 44;
          const left = Math.max(0, Math.min(x - box.left - width / 2, box.width - width));
          const above = y - box.top - height - 14;
          Object.assign(bar.style, { left: `${left}px`, top: `${above >= 0 ? above : y - box.top + 20}px` });
        }, 0);
      });
      body.addEventListener('keyup', () => { if (body.selectionStart === body.selectionEnd) hideBar(); });
      body.addEventListener('input', () => { if (body.selectionStart === body.selectionEnd) hideBar(); });
      body.addEventListener('blur', () => setTimeout(() => { const active = wrap.getRootNode()?.activeElement; if (!active || !bar.contains(active)) hideBar(); }, 200));
      return [
        ...(pictures.length ? [element('div', { className: 'ke-gimgs' }, pictures.map((path, at) => element('div', { className: 'ke-eimg' }, [pictureNode(path, alt), button('✕', 'btn small', () => drop(at), 'Убрать эту картинку')])))] : []),
        wrap,
        ...(showing ? [preview] : []),
        element('div', { className: 'ku-row' }, [
          button(pictures.length ? '🖼 Добавить ещё картинки' : '🖼 Добавить картинки', 'btn small', () => file.click(), 'Можно выбрать сразу несколько: PNG, JPEG, WebP или GIF; или вставить из буфера обмена (Ctrl+V) в текст'), file,
          button(showing ? '👁 Скрыть вид' : '👁 Как будет выглядеть', 'btn small', () => { if (showing) e.preview.delete(key); else e.preview.add(key); ctx.render(); }, 'Показать текст так, как он будет в карточке'),
        ]),
      ];
    };
    const move = (list, at, to) => { list.splice(to, 0, list.splice(at, 1)[0]); ctx.render(); };
    const parts = draft.parts.map((part, index) => {
      const label = element('input', { type: 'text', value: part[0] ?? '', maxLength: 80, placeholder: 'заголовок записи (можно пусто)', 'aria-label': `Подпись части ${index + 1}` });
      label.addEventListener('input', () => { part[0] = label.value; });
      const steps = Array.isArray(part[3]) ? part[3] : [];
      /** The sub-steps of a step (one level): numbered 1.1, 1.2…, each with its own text and pictures. */
      const subBoxes = (step, at) => {
        const subs = Array.isArray(step[2]) ? step[2] : [];
        return [
          ...subs.map((sub, k) => element('div', { className: 'ke-estep ke-esub' }, [
            element('div', { className: 'ku-row ke-estephead' }, [
              element('span', { className: 'ke-epartno', text: `Подшаг ${at + 1}.${k + 1}` }),
              ...(k > 0 ? [button('↑', 'btn small', () => move(subs, k, k - 1), 'Поднять подшаг')] : []),
              ...(k < subs.length - 1 ? [button('↓', 'btn small', () => move(subs, k, k + 1), 'Опустить подшаг')] : []),
              button('✕ Убрать подшаг', 'btn small', () => { subs.splice(k, 1); if (!subs.length) step.length = 2; ctx.render(); }),
            ]),
            ...textBlock(sub, 0, 1, { key: `${index}.${at}.${k}`, name: `Текст подшага ${at + 1}.${k + 1} части ${index + 1}`, pictureName: `Файлы картинок для подшага ${at + 1}.${k + 1} части ${index + 1}`, caption: '' }),
          ])),
          element('div', { className: 'ku-row' }, [button('＋ Подшаг', 'btn small', () => { if (!step[1]) step[1] = []; (step[2] ??= []).push(['', []]); ctx.render(); }, 'Шаг внутри этого шага: он будет с номером 1.1, 1.2 и так далее')]),
        ];
      };
      const stepBoxes = steps.map((step, at) => element('div', { className: 'ke-estep' }, [
        element('div', { className: 'ku-row ke-estephead' }, [
          element('span', { className: 'ke-epartno', text: `Шаг ${at + 1}` }),
          ...(at > 0 ? [button('↑', 'btn small', () => move(steps, at, at - 1), 'Поднять шаг')] : []),
          ...(at < steps.length - 1 ? [button('↓', 'btn small', () => move(steps, at, at + 1), 'Опустить шаг')] : []),
          button('✕ Убрать шаг', 'btn small', () => { steps.splice(at, 1); if (!steps.length) part.length = imagesOf(part[2]).length ? 3 : 2; ctx.render(); }),
        ]),
        ...textBlock(step, 0, 1, { key: `${index}.${at}`, name: `Текст шага ${at + 1} части ${index + 1}`, pictureName: `Файлы картинок для шага ${at + 1} части ${index + 1}`, caption: '' }),
        ...subBoxes(step, at),
      ]));
      return element('div', { className: 'ke-epart' }, [
        element('div', { className: 'ke-epartno', text: `Часть ${index + 1}` }),
        label,
        ...textBlock(part, 1, 2, { key: String(index), name: `Текст части ${index + 1}`, pictureName: `Файлы картинок для части ${index + 1}`, caption: part[0] }),
        ...(stepBoxes.length ? [element('div', { className: 'ke-estepshead', text: 'Шаги внутри этой записи: у каждого шага свои картинки и свой текст рядом с ними' }), ...stepBoxes] : []),
        element('div', { className: 'ku-row' }, [
          button('🪜 Добавить шаг', 'btn small', () => { if (!part[2]) part[2] = []; (part[3] ??= []).push(['', []]); ctx.render(); }, 'Шаг внутри этой записи: текст и картинки, которые к нему относятся'),
          ...(index > 0 ? [button('↑', 'btn small', () => move(draft.parts, index, index - 1), 'Поднять часть')] : []),
          ...(index < draft.parts.length - 1 ? [button('↓', 'btn small', () => move(draft.parts, index, index + 1), 'Опустить часть')] : []),
          button('✕ Убрать часть', 'btn small', () => { draft.parts.splice(index, 1); ctx.render(); }),
        ]),
      ]);
    });
    const save = () => {
      const patch = { cover: draft.cover, title: draft.title, summary: draft.summary, parts: draft.parts };
      if (!String(draft.title ?? '').trim()) { setStatus('У карточки должно быть название.', true); return; }
      if (!draft.parts.some(hasContent)) { setStatus('Впишите текст или добавьте картинку хотя бы в одну часть.', true); return; }
      const finish = id => {
        // pictures no card shows any more go off the server (the ones the person took out, or put in and then cancelled)
        const kept = new Set([...picturesOfParts(draft.parts), ...(isImageCover(draft.cover) ? [draft.cover] : [])]);
        for (const path of [...e.initial, ...e.uploaded]) if (!kept.has(path)) store().dropImage?.(path);
        h.edit = null; h.cardId = id; ctx.nextScroll?.(0);
      };
      if (e.id === '') {
        attempt(async () => { let made; await store().apply(edits => { made = addCustomCard(edits, { category: e.category, ...patch, cover: draft.cover || '📄' }); return e.place ? placeCard(made.edits, made.id, e.place) : made.edits; }); finish(made?.id ?? ''); }, 'Карточка добавлена');
      } else if (e.custom) {
        attempt(async () => { await store().apply(edits => { const done = updateCustomCard(edits, e.id, { ...patch, category: e.category }); return e.place && e.place !== e.placeInitial ? placeCard(done, e.id, e.place) : done; }); finish(e.id); }, 'Сохранено');
      } else {
        attempt(async () => { await store().apply(edits => { const done = setCardEdit(edits, e.id, patch); return e.place && e.place !== e.placeInitial ? placeCard(done, e.id, e.place) : done; }); finish(e.id); }, 'Сохранено');
      }
    };
    return element('div', { className: 'ke-gdetail ke-editing' }, [
      element('h3', { text: e.id === '' ? `Новая карточка в разделе «${categoryTitle}»` : 'Правка карточки' }),
      // the place of the card: any section of any category (a new card, one of your own and a built-in one alike)
      ...(categories.length ? [(() => {
        const options = categories.flatMap(item => item.sections.map(section => element('option', { value: sectionKey(item.id, section.id), text: `${isImageCover(item.icon) ? '' : `${item.icon} `}${item.title}${section.title === item.title ? '' : ` → ${section.title}`}`, selected: sectionKey(item.id, section.id) === e.place })));
        const where = element('select', { 'aria-label': 'В каком разделе будет карточка' }, options);
        where.addEventListener('change', () => { e.place = where.value; e.category = where.value.split('/')[0]; ctx.render(); });
        return element('label', { className: 'ke-field' }, [caption('Раздел'), where]);
      })()] : []),
      element('div', { className: 'ke-erow' }, [element('div', { className: 'ke-field' }, [caption('Значок'), coverBox]), element('label', { className: 'ke-field ke-egrow' }, [caption('Заголовок'), title])]),
      element('label', { className: 'ke-field' }, [caption('Короткая строка на карточке'), summary]),
      ...parts,
      button('＋ Ещё часть', 'btn small', () => { draft.parts.push(['', '']); ctx.render(); }),
      element('p', { className: 'muted ku-small', text: 'Каждая строка текста станет отдельным абзацем. Выделите слова мышкой: рядом с курсором появится панель (Ctrl+B жирный, Ctrl+I курсив, Ctrl+K ссылка). Вручную: **жирный**, *курсив*, ~~зачёркнутый~~, # заголовок, - список, 1. нумерованный, > цитата, [слово](https://адрес). Чтобы слово вело на кнопку верхней панели, на её вкладку, в настройки или к другой карточке справочника, выделите его и выберите место в списке «🧭 Ссылка на страницу»: сначала идёт кнопка, под ней её вкладки.' }),
      element('div', { className: 'ku-row' }, [button('Сохранить', 'btn primary', save), button('Отмена', 'btn', () => { for (const path of e.uploaded) if (!e.initial.includes(path)) store().dropImage?.(path); h.edit = null; ctx.render(); })]),
    ]);
  }

  const firstPlace = category => sectionKey(category.id, category.sections[0]?.id ?? '');
  const addCardButton = category => button('＋ Своя карточка', 'btn small', () => { h.edit = { id: '', category: category.id, place: firstPlace(category), placeInitial: '', custom: true, draft: { cover: '📄', title: '', summary: '', parts: [['', '']] }, initial: [], uploaded: [], preview: new Set() }; ctx.render(); }, 'Добавить свою карточку в этот раздел');

  const catEditButton = category => (h.catEdit?.id === category.id ? element('span') : button('✎ Значок и название', 'btn small', () => { h.catEdit = { id: category.id, icon: category.icon, title: category.title, initial: isImageCover(category.icon) ? [category.icon] : [], uploaded: [] }; ctx.render(); }, 'Свой значок (символ или картинка) и название этой категории в левом списке'));

  /** The rows of the list that are not categories ( «Все разделы», «Удалённые» ) have a sign and a name of their own too: kept like those of a category, under a reserved id. */
  const NAV_ROWS = { __all: ['Все разделы', '📚'], __deleted: ['Удалённые', '🗑️'] };
  const navMeta = id => {
    const mine = store().data.categories?.[id] ?? {};
    const [title, icon] = NAV_ROWS[id];
    return { id, title: mine.title ?? title, icon: mine.icon ?? icon, edited: Boolean(store().data.categories?.[id]) };
  };

  /** The sign and the name of a category: typed, or a picture of one's own; «Как было» gives the built-in ones back. */
  function categoryEditor(category) {
    const c = h.catEdit;
    const title = element('input', { type: 'text', value: c.title ?? '', maxLength: 80, 'aria-label': 'Название категории' });
    title.addEventListener('input', () => { c.title = title.value; });
    const sign = coverField(c, 'icon', c.uploaded, { sign: 'Значок категории', file: 'Файл картинки для значка категории' });
    const close = () => { h.catEdit = null; ctx.render(); };
    const dropUnused = kept => { for (const path of [...c.initial, ...c.uploaded]) if (!kept.includes(path)) store().dropImage?.(path); };
    return element('div', { className: 'ke-sechead editing ke-cateditor' }, [
      element('div', { className: 'ke-field' }, [caption('Значок'), sign]),
      element('label', { className: 'ke-field ke-egrow' }, [caption('Название'), title]),
      element('div', { className: 'ku-row' }, [
        button('Сохранить', 'btn primary small', () => {
          const icon = c.icon;
          change(edits => setCategoryEdit(edits, category.id, { icon, title: c.title }), 'Категория сохранена');
          dropUnused(isImageCover(icon) ? [icon] : []);
          h.catEdit = null;
        }),
        button('Отмена', 'btn small', () => { dropUnused(c.initial); close(); }),
        ...(category.edited ? [button('↺ Как было', 'btn small', () => { dropUnused([]); change(edits => setCategoryEdit(edits, category.id, {}), 'Категория возвращена как была'); h.catEdit = null; }, 'Вернуть встроенные значок и название')] : []),
      ]),
    ]);
  }

  /** A section of a category: the heading (renamed, moved, taken away right here), the line under it, the cards. A card dragged onto it comes into it. */
  function renderSection(category, section, index) {
    const key = sectionKey(category.id, section.id);
    const ids = category.sections.map(item => item.id);
    const armed = h.armed === `sec:${key}`;
    let head = null;
    if (h.secEdit === key) {
      const title = element('input', { type: 'text', value: section.title, maxLength: 80, 'aria-label': 'Название раздела' });
      const note = element('input', { type: 'text', value: section.note ?? '', maxLength: 300, placeholder: 'строка под названием (можно пустую)', 'aria-label': 'Строка под названием раздела' });
      const save = () => { h.secEdit = ''; change(edits => setSectionEdit(edits, key, { title: title.value, note: note.value }), 'Раздел сохранён'); };
      title.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); save(); } });
      head = element('div', { className: 'ke-sechead editing' }, [
        element('label', { className: 'ke-field ke-egrow' }, [caption('Название раздела'), title]),
        element('label', { className: 'ke-field ke-egrow' }, [caption('Строка под названием'), note]),
        element('div', { className: 'ku-row' }, [button('Сохранить', 'btn primary small', save), button('Отмена', 'btn small', () => { h.secEdit = ''; ctx.render(); })]),
      ]);
    } else if (category.sections.length > 1 || section.title !== category.title || section.edited || section.custom) {
      const tool = (text, title, run, off = false) => { const b = button(text, 'btn small ke-sectool', run, title); if (off) b.disabled = true; return b; };
      head = element('div', { className: 'ke-sechead' }, [
        element('h3', { text: section.title }),
        element('div', { className: 'ke-sectools' }, [
          tool('✎', 'Переименовать раздел', () => { h.secEdit = key; ctx.render(); }),
          tool('↑', 'Поднять раздел', () => change(edits => moveSection(edits, category.id, ids, section.id, index - 1), 'Раздел поднят'), index === 0),
          tool('↓', 'Опустить раздел', () => change(edits => moveSection(edits, category.id, ids, section.id, index + 1), 'Раздел опущен'), index === ids.length - 1),
          ...(category.sections.length > 1 ? [button(armed ? 'Точно удалить?' : '🗑', 'btn small ke-sectool danger', () => { if (!armed) { h.armed = `sec:${key}`; ctx.render(); return; } h.armed = ''; change(edits => removeSection(edits, key), 'Раздел удалён, его карточки перешли в первый раздел. Вернуть можно слева, в «Удалённые»'); }, 'Удалить раздел: его карточки не пропадут, а перейдут в первый раздел')] : []),
        ]),
      ]);
    }
    const node = element('section', { className: 'ke-gsec' }, [
      ...(head ? [head] : []),
      ...(section.note && h.secEdit !== key ? [element('p', { className: 'muted ku-small ke-gnote', text: section.note })] : []),
      section.cards.length
        ? element('div', { className: 'ke-gcards' }, section.cards.map(card => cardButton({ card, category, section }, false)))
        : element('p', { className: 'muted ku-small', text: 'Здесь пока пусто: перетащите сюда карточку из другого раздела или нажмите «＋ Своя карточка».' }),
      ...(store().data.order?.[key] ? [element('div', { className: 'ku-row' }, [button('↺ Порядок как был', 'btn small', () => change(edits => clearOrder(edits, key), 'Порядок карточек возвращён'), 'Вернуть встроенный порядок карточек этого раздела (свои карточки встанут в конец)')])] : []),
    ]);
    // a card taken by the hand and dropped on the section (anywhere in it) comes into it
    node.addEventListener('dragover', event => { if (h.drag && h.drag.key !== key) { event.preventDefault(); node.classList.add('dropping'); } });
    node.addEventListener('dragleave', event => { if (!node.contains(event.relatedTarget)) node.classList.remove('dropping'); });
    node.addEventListener('drop', event => {
      node.classList.remove('dropping');
      if (!h.drag || h.drag.key === key) return;
      event.preventDefault();
      const moving = h.drag.id;
      h.drag = null;
      change(edits => placeCard(edits, moving, key), 'Карточка перенесена в раздел «' + section.title + '»');
    });
    return node;
  }

  /** The part of the page under the search field: the front page, a section, the results of a search or one opened card. */
  function renderBody(data) {
    const { categories, cards, hiddenCards } = data;
    if (h.edit) return editor(categories.find(item => item.id === h.edit.category)?.title ?? '', categories);
    const words = searchWords(h.query);
    const open = h.cardId ? cards.find(entry => entry.card.id === h.cardId) : null;
    // a section with one card only shows its text at once (no card to press)
    const single = categories.find(item => item.id === h.cat);
    const singleCards = single ? single.sections.flatMap(section => section.cards) : [];
    const direct = !words.length && !h.hiddenView && singleCards.length === 1 && (!open || open.card.id === singleCards[0].id);
    if (direct) {
      const entry = cards.find(item => item.card.id === singleCards[0].id);
      if (entry) return element('div', { className: 'ke-guide' }, [element('div', { className: 'ku-row' }, [catEditButton(single)]), ...(h.catEdit?.id === single.id ? [categoryEditor(single)] : []), detail(entry, true), element('div', { className: 'ku-row' }, [addCardButton(single)])]);
    }
    if (open) return detail(open);
    if (h.hiddenView) {
      return element('div', { className: 'ke-gsec' }, [
        element('h3', { text: `Удалённые карточки: ${hiddenCards.length}` }),
        ...(hiddenCards.length ? hiddenCards.map(({ card, category }) => element('div', { className: 'ke-hiddenrow' }, [
          element('span', { className: 'ke-hname' }, [coverNode(card.cover, 'ke-hcover'), document.createTextNode(` ${card.title}`)]), element('span', { className: 'muted ku-small', text: category.title }),
          button('Вернуть', 'btn small', () => change(edits => showCard(edits, card.id), 'Карточка снова видна')),
        ])) : [element('p', { className: 'muted', text: 'Удалённых карточек нет.' })]),
        ...(data.hiddenSections.length ? [
          element('h3', { text: `Удалённые разделы: ${data.hiddenSections.length}`, style: { marginTop: '18px' } }),
          ...data.hiddenSections.map(({ section, category, key }) => element('div', { className: 'ke-hiddenrow' }, [
            element('span', { text: section.title }), element('span', { className: 'muted ku-small', text: category.title }),
            button('Вернуть', 'btn small', () => change(edits => showSection(edits, key), 'Раздел снова виден')),
          ])),
        ] : []),
      ]);
    }
    if (words.length) {
      const found = searchCards(cards, h.query).map(item => item.entry);
      return element('div', { className: 'ke-gsec' }, [
        element('h3', { text: found.length ? `Найдено: ${found.length}` : 'Ничего не найдено' }),
        ...(found.length ? [element('div', { className: 'ke-gcards' }, found.map(entry => cardButton(entry, true)))] : [element('p', { className: 'muted', text: 'Попробуйте другие слова или часть слова: например, «карт», «булав», «секрет», «путь».' })]),
      ]);
    }
    const category = categories.find(item => item.id === h.cat);
    if (!category) {
      // the front page: the sections as big cards
      return element('div', { className: 'ke-gsec' }, [
        element('h3', { text: 'О чём вам рассказать?' }),
        element('p', { className: 'muted ku-small ke-gnote', text: 'Выберите раздел слева или найдите по слову. Внутри разделов карточки: нажмите на любую, чтобы прочитать целиком. Любую карточку можно поправить (✎ Править) или добавить свою.' }),
        element('div', { className: 'ke-gcards' }, categories.map(item => {
          const count = item.sections.reduce((sum, section) => sum + section.cards.length, 0);
          const node = element('button', { type: 'button', className: 'ke-gcard', title: item.title }, [
            coverNode(item.icon, 'ke-gcover'),
            element('span', { className: 'ke-gbody' }, [element('span', { className: 'ke-gtitle', text: item.title }), element('span', { className: 'ke-gsum', text: `Карточек: ${count}` })]),
          ]);
          node.addEventListener('click', () => { h.cat = item.id; ctx.render(); });
          return node;
        })),
      ]);
    }
    return element('div', { className: 'ke-guide' }, [
      element('div', { className: 'ku-row' }, [button('← Назад', 'btn small ke-back', () => { h.cat = ''; h.catEdit = null; ctx.render(); }, 'Ко всем разделам'), catEditButton(category)]),
      ...(h.catEdit?.id === category.id ? [categoryEditor(category)] : []),
      ...(category.id === 'obsidian' ? [element('div', { className: 'ke-obsblock' }, [element('h3', { text: 'Файлы: набор, выгрузка мира и загрузка правок' }), obsidian.render()])] : []),
      ...category.sections.map((section, index) => renderSection(category, section, index)),
      element('div', { className: 'ku-row' }, [addCardButton(category), button('＋ Раздел', 'btn small', () => attempt(async () => { let made; await store().apply(edits => { made = addSection(edits, { category: category.id }); return made.edits; }); h.secEdit = sectionKey(category.id, made.id); }), 'Добавить свой раздел: заголовок, под которым стоят карточки')]),
    ]);
  }

  /** A copy of the corrections to the clipboard: to be shown to whoever keeps the help (the file is also in the user files of the tavern). */
  async function copyEdits() {
    const text = JSON.stringify(store().data, null, 2);
    try { await navigator.clipboard.writeText(text); setStatus('Правки скопированы. Они лежат и в файле user/files/zakulisie-help.json'); }
    catch { setStatus('Не удалось скопировать: файл с правками лежит в user/files/zakulisie-help.json', true); }
  }

  function renderHelp() {
    const s = store();
    if (s.status === 'idle' && !h.loading) { h.loading = true; Promise.resolve(s.load()).finally(() => { h.loading = false; ctx.render(); }); }
    const data = everything();
    const view = element('div', { className: 'ke-page ke-help' });
    const body = element('div', { className: 'ke-helpbody' });
    const paint = () => body.replaceChildren(...(h.catEdit && NAV_ROWS[h.catEdit.id] ? [categoryEditor(navMeta(h.catEdit.id))] : []), renderBody(data));

    const search = element('input', { type: 'search', className: 'ke-search', placeholder: 'Поиск по словам: например, «карта», «секрет», «путь»', 'aria-label': 'Поиск по справочнику', value: h.query });
    // While typing, the topics that fit are offered under the field (best first); Enter shows all the results as cards.
    const list = element('div', { className: 'ke-suggest', role: 'listbox', 'aria-label': 'Подходящие темы', hidden: true });
    let shown = [];
    let active = -1;
    const closeList = () => { list.hidden = true; active = -1; };
    const openFound = entry => { Object.assign(h, { query: '', cat: '', cardId: entry.card.id, hiddenView: false, edit: null, armed: '' }); search.value = ''; closeList(); ctx.render(); };
    const showAll = () => { Object.assign(h, { query: search.value, cardId: '', hiddenView: false, edit: null, armed: '' }); closeList(); paint(); };
    const mark = ({ before, hit, after }) => [document.createTextNode(before), element('mark', { text: hit }), document.createTextNode(after)];
    const paintList = () => {
      active = -1;
      if (!searchWords(search.value).length) { closeList(); return; }
      const found = searchCards(data.cards, search.value);
      shown = found.slice(0, SUGGESTIONS);
      list.replaceChildren(...(shown.length
        ? [
          ...shown.map(item => {
            const { card, category } = item.entry;
            const option = element('button', { type: 'button', className: 'ke-sitem', role: 'option' }, [
              coverNode(card.cover, 'ke-scover'),
              element('span', { className: 'ke-sbody' }, [
                element('span', { className: 'ke-stitle', text: card.title }),
                element('span', { className: 'ke-scat', text: ` · ${category.title}` }),
                element('span', { className: 'ke-ssnip' }, item.snippet ? mark(item.snippet) : [document.createTextNode(card.summary)]),
              ]),
            ]);
            // a press does not take the focus away from the field, so the list is still there for the click
            option.addEventListener('mousedown', event => event.preventDefault());
            option.addEventListener('click', () => openFound(item.entry));
            return option;
          }),
          ...(found.length > shown.length ? [button(`Показать все: ${found.length} →`, 'btn small ke-smore', showAll)] : []),
        ]
        : [element('div', { className: 'ke-snone', text: 'Такой темы нет. Попробуйте другие слова или только начало слова.' })]));
      list.hidden = false;
    };
    const mark1 = at => { active = at; [...list.querySelectorAll('.ke-sitem')].forEach((node, index) => { node.classList.toggle('on', index === at); if (index === at) node.scrollIntoView?.({ block: 'nearest' }); }); };
    search.addEventListener('input', () => {
      // an emptied field takes the results off the page
      if (!search.value.trim() && h.query) { h.query = ''; paint(); }
      paintList();
    });
    search.addEventListener('focus', () => { if (search.value.trim()) paintList(); });
    search.addEventListener('blur', closeList);
    search.addEventListener('keydown', event => {
      const count = list.hidden ? 0 : shown.length;
      if (event.key === 'ArrowDown' && count) { event.preventDefault(); mark1((active + 1) % count); }
      else if (event.key === 'ArrowUp' && count) { event.preventDefault(); mark1((active - 1 + count) % count); }
      else if (event.key === 'Enter') { event.preventDefault(); if (active >= 0 && shown[active]) openFound(shown[active].entry); else showAll(); }
      else if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); closeList(); }
    });

    const total = data.cards.length;
    /** A row of the list; `editFor` gives it a pencil (on hover): the sign and the name of the row can be changed right there. */
    const row = (label, count, on, onClick, title = label, icon = '', editFor = null) => {
      const node = element('button', { type: 'button', className: `ke-navitem${on ? ' on' : ''}`, title }, [...(icon ? [coverNode(icon, 'ke-navico')] : []), element('span', { className: 'ke-navname', text: label }), ...(count != null ? [element('span', { className: 'ke-navn', text: String(count) })] : [])]);
      node.addEventListener('click', onClick);
      if (!editFor) return node;
      const pen = button('✎', 'ke-navpen', () => {
        const { id, icon: mark, title: name } = editFor;
        Object.assign(h, { cat: NAV_ROWS[id] ? '' : id, query: '', cardId: '', hiddenView: id === '__deleted', edit: null, armed: '' });
        h.catEdit = { id, icon: mark, title: name, initial: isImageCover(mark) ? [mark] : [], uploaded: [] };
        ctx.render();
      }, 'Изменить значок и название');
      pen.setAttribute('aria-label', `Изменить значок и название: ${label}`);
      return element('div', { className: 'ke-navline' }, [node, pen]);
    };
    const go = patch => () => { Object.assign(h, { cat: '', query: '', cardId: '', hiddenView: false, edit: null, armed: '' }, patch); ctx.render(); };
    const nav = element('nav', { className: 'ke-nav', 'aria-label': 'Разделы справочника' }, [
      element('div', { className: 'ke-navhead', text: 'Разделы' }),
      (() => { const all = navMeta('__all'); return row(all.title, total, !h.cat && !h.query && !h.hiddenView, go({}), all.title, all.icon, all); })(),
      ...data.categories.map(category => row(category.title, category.sections.reduce((sum, section) => sum + section.cards.length, 0), h.cat === category.id && !h.query && !h.hiddenView, go({ cat: category.id }), category.title, category.icon, category)),
      ...(data.hiddenCards.length + data.hiddenSections.length ? [(() => { const gone = navMeta('__deleted'); return row(gone.title, data.hiddenCards.length + data.hiddenSections.length, h.hiddenView, go({ hiddenView: true }), 'Карточки, которые вы удалили: вернуть можно здесь', gone.icon, gone); })()] : []),
      ...(!isEmptyEdits(s.data) ? [element('div', { className: 'ke-navhead', text: 'Мои правки' }), row('Скопировать правки', null, false, copyEdits, 'Скопировать все ваши правки справочника в буфер обмена', '📋')] : []),
    ]);
    paint();
    view.append(
      element('div', { className: 'ke-toolbar' }, [
        element('div', { className: 'ke-searchbox' }, [search, list]),
        // from any page: a new card in the section that is open (or the first one, the section can be changed in the editor)
        button('＋ Новая карточка', 'btn small', () => { const into = data.categories.find(item => item.id === h.cat) ?? data.categories[0]; if (!into) return; h.edit = { id: '', category: into.id, place: firstPlace(into), placeInitial: '', custom: true, draft: { cover: '📄', title: '', summary: '', parts: [['', '']] }, initial: [], uploaded: [], preview: new Set() }; h.cardId = ''; h.armed = ''; ctx.render(); }, 'Добавить свою карточку в любой раздел справочника'),
      ]),
      ...(s.status === 'error' || s.status === 'broken' ? [element('p', { className: 'ke-warn', text: `Правки справочника не загрузились: ${s.error}` })] : []),
      element('div', { className: 'ke-shell' }, [nav, element('div', { className: 'ke-shellmain' }, [body])]),
    );
    return view;
  }

  return { renderHelp };
}

export const HELP_STYLE = `
.ke-help .ke-shell{grid-template-columns:minmax(170px,230px) minmax(0,1fr);margin-left:0}
@media (max-width:760px){.ke-help .ke-shell{grid-template-columns:minmax(0,1fr)}}
.ke-helptitle{margin:0;font:700 clamp(24px,3.4vw,34px)/1.1 var(--k-font)}
.ke-help .ke-search{max-width:none;width:100%}
.ke-searchbox{position:relative;flex:1 1 320px;max-width:560px}
.ke-suggest{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:40;display:flex;flex-direction:column;gap:2px;max-height:min(70vh,520px);overflow:auto;padding:6px;border:1px solid var(--rs-line);border-radius:14px;background:var(--rs-panel);box-shadow:0 14px 40px var(--k-shadow)}
.ke-suggest[hidden]{display:none}
.ke-sitem{display:grid;grid-template-columns:34px minmax(0,1fr);gap:10px;align-items:center;text-align:left;padding:8px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer;font:inherit}
.ke-sitem:hover,.ke-sitem.on{background:var(--k-accent-soft)}
.ke-scover{display:grid;place-items:center;font-size:22px;line-height:1}
.ke-sbody{min-width:0}
.ke-stitle{font-weight:700}
.ke-scat{font-size:12px;color:var(--k-muted)}
.ke-ssnip{display:block;margin-top:2px;font-size:13px;line-height:1.35;color:var(--k-muted);overflow-wrap:anywhere}
.ke-ssnip mark{background:color-mix(in srgb,var(--rs-accent) 30%,transparent);color:inherit;border-radius:3px;padding:0 1px}
.ke-smore{align-self:flex-start;margin:4px 0 2px 6px}
.ke-snone{padding:10px;color:var(--k-muted);font-size:14px}
.ke-helpbody{min-width:0}
.ke-gactions{margin-top:6px}
.ke-mine{border-color:var(--k-accent);color:var(--k-accent)}
.ke-help .ke-gdetail{max-width:none;width:100%;align-items:stretch}
.ke-gdetail.ke-editing{max-width:none;width:100%;align-items:stretch;gap:14px}
.ke-editing input[type=text]{width:100%;box-sizing:border-box;font-size:15px;padding:9px 12px}
.ke-editing .ke-field{width:100%}
.ke-editing .ke-lbl{margin-bottom:2px}
.ke-editing textarea{width:100%;box-sizing:border-box;min-height:220px;resize:vertical;line-height:1.6;font-size:15px;padding:10px 12px}
.ke-erow{display:grid;grid-template-columns:110px minmax(0,1fr);gap:14px}
.ke-covbox{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ke-covpic{display:grid;place-items:center;width:56px;height:56px;border-radius:12px;background:var(--k-accent-soft);overflow:hidden}
/* a picture of one's own has no size of its own to count on (an svg may have none at all): its height is set, the width follows, and the box cuts what does not fit */
.ke-gcover.has-img,.ke-gbig.has-img,.ke-scover.has-img,.ke-navico.has-img,.ke-hcover.has-img{overflow:hidden}
.ke-gcover.has-img img{height:54px;width:auto;max-width:90%;object-fit:contain}
.ke-gbig.has-img img{height:64px;width:auto;max-width:90%;object-fit:contain}
.ke-covpic img{height:44px;width:auto;max-width:90%;object-fit:contain}
.ke-scover.has-img{width:24px;height:24px}
.ke-scover.has-img img{height:22px;width:auto;max-width:100%;object-fit:contain}
.ke-navline{position:relative;display:flex}
.ke-navline>.ke-navitem{flex:1 1 auto;min-width:0}
.ke-navpen{position:absolute;right:6px;top:50%;transform:translateY(-50%);display:none;place-items:center;width:26px;height:26px;padding:0;border:1px solid var(--rs-line);border-radius:8px;background:var(--rs-panel);color:var(--k-text);font:inherit;font-size:13px;cursor:pointer}
.ke-navline:hover .ke-navpen,.ke-navline:focus-within .ke-navpen{display:inline-grid}
.ke-navline:hover .ke-navn{visibility:hidden}
.ke-navpen:hover{border-color:var(--k-accent)}
.ke-navico{display:inline-grid;place-items:center;width:22px;height:22px;flex:none;line-height:1;font-size:16px}
.ke-navico.has-img img{height:20px;width:auto;max-width:100%;object-fit:contain}
.ke-cateditor{margin:8px 0}
.ke-hname{display:inline-flex;align-items:center;gap:6px}
.ke-hcover.has-img{display:inline-grid;width:22px;height:22px}
.ke-hcover.has-img img{height:20px;width:auto;max-width:100%;object-fit:contain}
.ke-editing .ke-covin{text-align:center;font-size:24px;font-family:'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',var(--k-font)}
.ke-epart{display:flex;flex-direction:column;align-items:stretch;gap:8px;padding:12px;border:1px solid var(--rs-line);border-radius:12px;background:var(--k-inset)}
.ke-gimg{display:block;max-width:100%;max-height:560px;object-fit:contain;border-radius:12px;border:1px solid var(--rs-line);cursor:zoom-in;margin:4px 0}
.ke-gimg.lost{min-height:60px;padding:10px;color:var(--k-muted);font-size:13px}
.ke-check input{width:18px;height:18px;flex:0 0 auto}
.ke-epartno{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--k-accent)}
.ke-steps{display:flex;flex-direction:column;margin-top:6px}
.ke-step{display:grid;grid-template-columns:38px minmax(0,1fr);gap:12px;width:100%;padding:12px 0;border-top:1px solid var(--rs-line)}
.ke-estep{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid var(--rs-line);border-left:4px solid var(--k-accent);border-radius:10px;background:var(--rs-panel)}
.ke-estephead{align-items:center}
.ke-estepshead{font-size:13px;color:var(--k-muted)}
.ke-stepnum{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:color-mix(in srgb,var(--rs-accent) 30%,var(--rs-panel));border:2px solid var(--rs-accent);color:var(--rs-text);font-weight:700}
.ke-steprow{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
.ke-steppics{flex:1 1 260px;min-width:0}
.ke-steptext{flex:1 1 260px;min-width:0}
.ke-steppics .ke-gimg{max-height:260px}
.ke-gdetail{gap:22px}
.ke-gdetail .ke-gpart{gap:8px}
.ke-gdetail .ke-glab{margin:6px 0 2px;padding:6px 0 6px 12px;border-left:4px solid var(--k-accent);font-size:19px;font-weight:700;letter-spacing:0;text-transform:none;line-height:1.25;color:var(--k-text)}
.ke-golink{color:var(--k-accent);text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px;cursor:pointer;font-weight:600}
.ke-golink:hover{text-decoration-style:solid}
.ke-placepick{max-width:230px;padding:4px 8px;border-radius:10px;border:1px solid var(--rs-line);background:var(--k-inset);color:var(--k-text);font:inherit;font-size:13px}
.ke-fmtbar{display:flex;flex-wrap:wrap;gap:6px}
.ke-tawrap{position:relative}
.ke-float{position:absolute;z-index:30;max-width:min(620px,100%);padding:6px;border:1px solid var(--rs-line);border-radius:12px;background:var(--rs-panel);box-shadow:0 10px 28px var(--k-shadow)}
.ke-float[hidden]{display:none}
.ke-stepmain{min-width:0;display:flex;flex-direction:column;gap:10px}
.ke-substeps{display:flex;flex-direction:column;border-left:2px solid var(--rs-line);padding-left:10px}
.ke-substep{grid-template-columns:44px minmax(0,1fr);padding:8px 0}
.ke-substep .ke-stepnum{width:38px;height:28px;border-radius:14px;font-size:13px}
.ke-esub{margin-left:18px;border-left-color:var(--rs-line)}
.ke-fmt-bold{font-weight:800}.ke-fmt-italic{font-style:italic}.ke-fmt-strike{text-decoration:line-through}
.ke-gpreview{padding:10px 12px;border:1px dashed var(--rs-line);border-radius:10px;background:var(--rs-panel)}
.ke-gh{margin:10px 0 4px;line-height:1.25}.ke-gh1{font-size:20px}.ke-gh2{font-size:17px}.ke-gh3{font-size:15px;color:var(--k-muted)}
.ke-glist{margin:0 0 6px;padding-left:22px;line-height:1.55}.ke-glist li{margin:2px 0}
.ke-gquote{margin:4px 0 8px;padding:6px 12px;border-left:3px solid var(--k-accent);background:var(--k-accent-soft);border-radius:0 8px 8px 0;line-height:1.55}
.ke-gcode{padding:1px 5px;border-radius:5px;background:var(--k-inset);font-family:ui-monospace,Consolas,monospace;font-size:.92em}
.ke-ghr{border:0;border-top:1px solid var(--rs-line);margin:10px 0}
.ke-gdetail a{color:var(--k-accent)}
.ke-gimgs{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start}
.ke-gimgs .ke-gimg{max-width:100%}
.ke-eimg{position:relative}
.ke-eimg .btn{position:absolute;top:8px;right:8px}
.ke-epart .ke-gimg{max-height:200px;max-width:320px}
.ke-hiddenrow{display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--rs-line)}
.ke-hiddenrow span:first-child{flex:1 1 auto;min-width:0}
`;
