/**
 * The two pieces of tags every page shows: the row of a card (its tags and a field that offers the tags of its
 * subcategory) and the filter over a list. They redraw themselves; the page is told only to redraw what depends on tags.
 */
import { element } from './helpers.js';
import { hasTags, tagKey, withoutTag } from '../core/tags.js';
import { groupTags, shelfOf, worthShelving } from '../core/tag-groups.js';
import { canTag, setTags, tagsAround, tagsOf } from '../shared/tag-hub.js';

const press = (text, className, onClick, title = '') => {
  const node = element('button', { type: 'button', className, text, ...(title ? { title, 'aria-label': title } : {}) });
  node.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); onClick(); });
  return node;
};

/** What is half typed while the page redraws itself. */
const drafts = new Map();
/** The field a tag has just been added in: its list stays open for the next one, however the page redraws itself. */
let staying = null;

/**
 * «Теги» of one card: its own tags (a press takes one off) and a field; while it is being typed in, the tags of the
 * subcategory are offered under it. `changed()` runs after anything was written; `report(text, danger)` tells the
 * person.
 */
export function tagRow(kind, id, { changed = () => {}, report = () => {} } = {}) {
  const box = element('div', { className: 'ku-tags' });
  if (!canTag(kind)) return box;
  const key = `${kind}:${id}`;
  const run = async work => {
    try { await work(); draw(); changed(); }
    catch (error) { report(error?.message || String(error), true); draw(); }
  };
  function draw() {
    const own = tagsOf(kind, id);
    const mine = new Set(own.map(tagKey));
    const list = tagsAround(kind, id);
    const field = element('input', { type: 'text', className: 'ku-tags-new', maxLength: 200, placeholder: '＋ тег', autocomplete: 'off', 'aria-label': 'Добавить тег', value: drafts.get(key) ?? '' });
    const offer = element('div', { className: 'ku-tags-offer', hidden: true });
    // pressing in the offered list must not take the cursor out of the field
    offer.addEventListener('mousedown', event => event.preventDefault());
    const add = typed => {
      if (!typed.length) return;
      drafts.delete(key);
      field.value = '';
      staying = { key, until: Date.now() + 3000 };
      // a tag that is already in the list keeps its spelling
      run(() => setTags(kind, id, [...tagsOf(kind, id), ...typed.map(item => list.find(entry => tagKey(entry.tag) === tagKey(item))?.tag ?? item)]));
    };
    const split = () => field.value.split(',').map(item => item.trim()).filter(Boolean);
    const show = () => {
      const typed = field.value.split(',').at(-1).trim().replace(/^#+\s*/, '');
      const wanted = tagKey(typed);
      const found = list.filter(entry => !mine.has(tagKey(entry.tag)) && tagKey(entry.tag).includes(wanted));
      const fresh = typed && !list.some(entry => tagKey(entry.tag) === wanted);
      offer.replaceChildren(
        ...found.map(({ tag }) => press(`#${tag}`, 'ku-tag pick', () => { field.value = split().slice(0, -(wanted ? 1 : 0) || undefined).join(', '); add([...split(), tag]); })),
        ...(fresh ? [press(`＋ создать «${typed}»`, 'ku-tag pick fresh', () => add(split()))] : []),
        ...(!found.length && !fresh ? [element('span', { className: 'ku-tags-hint', text: list.length ? 'Все теги подкатегории уже стоят. Впишите новый и нажмите Enter.' : 'В этой подкатегории тегов пока нет. Впишите новый и нажмите Enter.' })] : []),
      );
      offer.hidden = false;
    };
    // is a button of the mouse (or a finger) down right now? Asked when the field loses the cursor.
    let held = false;
    const hold = () => { held = true; };
    const release = () => { held = false; };
    const watch = on => {
      const method = on ? 'addEventListener' : 'removeEventListener';
      field.ownerDocument[method]('pointerdown', hold, true);
      for (const type of ['pointerup', 'pointercancel']) field.ownerDocument[method](type, release, true);
    };
    const close = () => {
      if (field.getRootNode().activeElement === field) return;
      offer.hidden = true;
      watch(false);
    };
    field.addEventListener('focus', () => { watch(true); show(); });
    field.addEventListener('click', show);
    field.addEventListener('input', () => { drafts.set(key, field.value); show(); });
    field.addEventListener('blur', () => {
      // Closing the list moves the page up. While the press that took the cursor away is still going on, that would
      // pull the pressed button from under the pointer and lose the press: the list closes after it.
      if (held) {
        const after = () => {
          for (const type of ['pointerup', 'pointercancel']) field.ownerDocument.removeEventListener(type, after, true);
          setTimeout(close, 0);
        };
        for (const type of ['pointerup', 'pointercancel']) field.ownerDocument.addEventListener(type, after, true);
      } else close();
      // left by the person (the field is still on the page), not taken away by a redraw
      setTimeout(() => { if (field.isConnected && field.getRootNode().activeElement !== field && staying?.key === key) staying = null; }, 0);
    });
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); add(split()); }
      if (event.key === 'Escape' && !offer.hidden) { event.preventDefault(); event.stopPropagation(); staying = null; offer.hidden = true; }
    });
    box.replaceChildren(element('div', { className: 'ku-tags-row' }, [
      element('span', { className: 'ku-tags-label', text: 'Теги' }),
      ...own.map(tag => press(`#${tag} ×`, 'ku-tag pick on', () => run(() => setTags(kind, id, withoutTag(tagsOf(kind, id), tag))), `Убрать тег «${tag}» с этой карточки`)),
      field,
    ]), offer);
    if (staying?.key === key) {
      setTimeout(() => {
        if (staying?.key !== key || Date.now() > staying.until || !field.isConnected) return;
        field.focus({ preventScroll: true });
        show();
      }, 0);
    }
  }
  draw();
  return box;
}

/** The filters the person has opened (by the Set of picked tags a page keeps). */
const openFilters = new WeakSet();

/**
 * The filter over a list: folded into one button, with the picked tags beside it; opened, it shows the tags carried by these cards, any number of them picked (a card has to carry all).
 * `picked` is a Set the page keeps; null while there is nothing to filter by.
 * `open` (true/false) is for a page with a button of its own: there is no fold line then, closed it shows only the picked tags.
 */
export function tagFilter(cards, picked, changed, { open: forced } = {}) {
  const found = new Map();
  for (const card of cards) for (const tag of card?.tags ?? []) if (!found.has(tagKey(tag))) found.set(tagKey(tag), tag);
  // a picked tag nothing carries any more is let go
  for (const tag of [...picked]) if (!found.has(tagKey(tag))) picked.delete(tag);
  if (!found.size) return null;
  if (worthShelving([...found.values()])) return shelvedFilter(cards, [...found.values()], picked, changed, forced);
  const shown = cards.filter(card => hasTags(card, picked));
  const chips = [...found.values()].sort((a, b) => a.localeCompare(b, 'ru')).flatMap(tag => {
    const on = picked.has(tag);
    // a tag no card carries together with the picked ones would only empty the list
    if (!on && picked.size && !shown.some(card => hasTags(card, [tag]))) return [];
    const chip = press(`#${tag}`, `ku-tag pick${on ? ' on' : ''}`, () => { if (on) picked.delete(tag); else picked.add(tag); changed(); });
    chip.setAttribute('aria-pressed', String(on));
    return [chip];
  });
  const list = element('div', { className: 'ku-tagfilter-list' }, chips);
  const fold = press('', 'ku-tags-open ku-tags-fold', () => {
    if (openFilters.has(picked)) openFilters.delete(picked); else openFilters.add(picked);
    show();
  });
  function show() {
    const open = forced ?? openFilters.has(picked);
    fold.hidden = forced !== undefined;
    fold.textContent = `${open ? '▾' : '▸'} Фильтр по тегам · ${chips.length}`;
    fold.setAttribute('aria-expanded', String(open));
    for (const chip of chips) chip.hidden = !open && !chip.classList.contains('on');
    list.classList.toggle('open', open);
  }
  show();
  return element('div', { className: 'ku-tagfilter', role: 'group', 'aria-label': 'Фильтр по тегам' }, [
    fold, list,
    ...(picked.size ? [press('Сбросить', 'ku-tags-open', () => { picked.clear(); changed(); })] : []),
  ]);
}

/** What the person did inside a shelved filter, kept while the page redraws itself: the typed word, the unfolded shelves, the scroll. */
const shelfStates = new WeakMap();
/** How many tags of a long shelf show before «ещё». */
const SHELF_SHOWN = 12;

/** The filter of many tags: opened, a field to find a tag and the tags on their shelves with the number of cards. */
function shelvedFilter(cards, tags, picked, changed, forced) {
  const state = shelfStates.get(picked) ?? { query: '', unfolded: new Set(), scroll: 0 };
  shelfStates.set(picked, state);
  const shown = cards.filter(card => hasTags(card, picked));
  const counts = new Map();
  for (const card of shown) for (const key of new Set((card?.tags ?? []).map(tagKey))) counts.set(key, (counts.get(key) ?? 0) + 1);
  const chip = (tag, count) => {
    const on = picked.has(tag);
    const node = press(`#${tag}`, `ku-tag pick${on ? ' on' : ''}`, () => { if (on) picked.delete(tag); else picked.add(tag); changed(); });
    node.dataset.shelf = shelfOf(tag);
    node.setAttribute('aria-pressed', String(on));
    if (count != null) node.append(element('span', { className: 'ku-tag-count', text: String(count) }));
    return node;
  };
  // a tag no card carries together with the picked ones would only empty the list
  const offered = tags.map(tag => ({ tag, count: counts.get(tagKey(tag)) ?? 0 })).filter(entry => entry.count || picked.has(entry.tag));
  const shelves = element('div', { className: 'ku-shelves' });
  function fill() {
    const wanted = tagKey(state.query.trim().replace(/^#+\s*/, ''));
    const blocks = groupTags(offered.filter(entry => tagKey(entry.tag).includes(wanted))).map(shelf => {
      const long = !shelf.ordered && shelf.tags.length > SHELF_SHOWN + 2;
      const all = Boolean(wanted) || !long || state.unfolded.has(shelf.id);
      const visible = all ? shelf.tags : shelf.tags.filter((entry, at) => at < SHELF_SHOWN || picked.has(entry.tag));
      const rest = shelf.tags.length - visible.length;
      return element('section', { className: 'ku-shelf', dataset: { shelf: shelf.id } }, [
        element('div', { className: 'ku-shelf-name', text: shelf.title }),
        element('div', { className: 'ku-shelf-tags' }, [
          ...visible.map(entry => chip(entry.tag, entry.count)),
          ...(rest ? [press(`ещё ${rest}`, 'ku-tags-open', () => { state.unfolded.add(shelf.id); fill(); })] : []),
          ...(long && !wanted && state.unfolded.has(shelf.id) ? [press('свернуть', 'ku-tags-open', () => { state.unfolded.delete(shelf.id); fill(); })] : []),
        ]),
      ]);
    });
    shelves.replaceChildren(...(blocks.length ? blocks : [element('span', { className: 'ku-tags-hint', text: 'Такого тега нет.' })]));
  }
  const search = element('input', { type: 'search', className: 'ku-tagfind', value: state.query, placeholder: 'Найти тег…', autocomplete: 'off', 'aria-label': 'Найти тег' });
  search.addEventListener('input', () => { state.query = search.value; fill(); });
  const panel = element('div', { className: 'ku-tagpanel' }, [search, shelves]);
  panel.addEventListener('scroll', () => { state.scroll = panel.scrollTop; });
  const chosen = element('div', { className: 'ku-tagchosen' }, [...picked].map(tag => chip(tag)));
  const fold = press('', 'ku-tags-open ku-tags-fold', () => {
    if (openFilters.has(picked)) openFilters.delete(picked); else openFilters.add(picked);
    show();
  });
  function show() {
    const open = forced ?? openFilters.has(picked);
    fold.hidden = forced !== undefined;
    fold.textContent = `${open ? '▾' : '▸'} Фильтр по тегам · ${offered.length}`;
    fold.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    chosen.hidden = !picked.size;
    if (!open) return;
    fill();
    if (state.scroll) setTimeout(() => { panel.scrollTop = state.scroll; }, 0);
  }
  show();
  return element('div', { className: 'ku-tagfilter shelved', role: 'group', 'aria-label': 'Фильтр по тегам' }, [
    fold, chosen,
    ...(picked.size ? [press('Сбросить', 'ku-tags-open', () => { picked.clear(); changed(); })] : []),
    panel,
  ]);
}

/** A filter opened by a button closes by a click anywhere else or by Esc; the picked tags stay. `close` is told once. */
export function closeTagsOutside(node, close) {
  const doc = node.ownerDocument;
  if (!doc?.addEventListener) return;
  const stop = () => { doc.removeEventListener('click', onClick, true); doc.removeEventListener('keydown', onKey, true); };
  const done = () => {
    stop();
    for (const part of node.querySelectorAll('.ku-tagpanel,.ku-tagfilter-list')) { part.hidden = true; part.classList.remove('open'); }
    for (const chip of node.querySelectorAll('.ku-tagfilter-list .ku-tag:not(.on)')) chip.hidden = true;
    close();
  };
  function onClick(event) {
    if (!node.isConnected) { stop(); return; }
    const inside = event.composedPath().some(part => part === node || part.classList?.contains('ku-tagfilter') || part.classList?.contains('ke-tagbtn'));
    if (!inside) done();
  }
  function onKey(event) {
    if (!node.isConnected) { stop(); return; }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    done();
  }
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('keydown', onKey, true);
}

export const TAGS_STYLE = `
.ku-tagfilter-list[hidden],.ku-tagfilter button.ku-tags-fold[hidden]{display:none}
.ku-tags{display:flex;flex-direction:column;gap:6px;min-width:0}
.ku-tags-row,.ku-tagfilter{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.ku-tagfilter{margin:4px 0 8px}
.ku-tagfilter-list{display:contents}
.ku-tagfilter-list.open{display:flex;flex-wrap:wrap;gap:6px;flex:1 0 100%;order:1;max-height:160px;overflow:auto}
.ku-tagfilter .ku-tag[hidden]{display:none}
.ku-tags-offer{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px;border:1px dashed color-mix(in srgb,var(--k-accent) 45%,transparent);border-radius:12px;max-height:170px;overflow:auto}
.ku-tags-offer[hidden]{display:none}
.ku-tag.fresh{border-style:dashed}
.ku-tags-label,.ku-tags-hint{font-size:12px;color:var(--k-muted)}
.ku-tag{display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:1.4;padding:2px 4px 2px 10px;border-radius:999px;border:1px solid color-mix(in srgb,var(--k-accent) 45%,transparent);color:var(--k-text);background:transparent}
.ku-tag.on{background:color-mix(in srgb,var(--k-accent) 26%,transparent);border-color:var(--k-accent)}
.ku-tag.armed{border-color:var(--k-danger);border-style:dashed}
button.ku-tag.pick{cursor:pointer;font-family:inherit;padding:3px 10px;width:auto;min-height:0}
.ku-tags button.ku-tags-open,.ku-tagfilter button.ku-tags-open{cursor:pointer;font:inherit;font-size:12px;color:inherit;background:transparent;border:0;padding:0 4px;width:auto;min-height:0;opacity:.8}
.ku-tags-open:hover{opacity:1}
.ku-tagchosen{display:contents}
.ku-tagchosen[hidden]{display:none}
.ku-tagpanel{box-sizing:border-box;flex:1 0 100%;display:flex;flex-direction:column;gap:10px;min-width:0;max-height:min(460px,55vh);overflow:auto;padding:12px;border:1px solid var(--k-line);border-radius:16px;background:var(--k-accent-soft)}
.ku-tagpanel[hidden]{display:none}
.ku-tagpanel input.ku-tagfind{flex:0 0 auto;width:min(260px,100%);min-height:0;padding:5px 14px;font-size:13px;border-radius:999px}
.ku-shelves{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:10px;align-items:start}
.ku-shelf{display:flex;flex-direction:column;gap:7px;min-width:0;padding:10px 12px;border:1px solid var(--k-line);border-radius:12px;background:var(--k-panel)}
.ku-shelf-name{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--k-accent)}
.ku-shelf[data-shelf="danger"] .ku-shelf-name,.ku-shelf[data-shelf="harm"] .ku-shelf-name{color:var(--k-danger)}
.ku-shelf-tags{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.ku-tag-count{font-size:10px;font-weight:700;color:var(--k-muted)}
.ku-tagfilter.shelved button.ku-tag.pick{border-color:var(--k-line)}
.ku-tagfilter.shelved button.ku-tag.pick:hover{border-color:var(--k-accent)}
.ku-tagfilter.shelved button.ku-tag.pick.on{border-color:var(--k-accent);background:var(--k-accent-soft)}
.ku-tags input.ku-tags-new,.ke-tagrow input.ku-tags-new{width:160px;flex:0 1 160px;min-height:0;padding:3px 10px;font-size:12px;border-radius:999px}
`;
