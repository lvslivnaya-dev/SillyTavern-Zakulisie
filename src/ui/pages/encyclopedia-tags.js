/**
 * «🏷 Теги» of the encyclopedia: the list of every subcategory in one place. Tags are created here for a subcategory
 * and only here deleted for good; a card merely picks from its list (ui/tag-ui.js).
 */
import { button, element } from '../helpers.js';
import { listOf, canTag, createTags, removeTagFrom } from '../../shared/tag-hub.js';
import { tagKey } from '../../core/tags.js';

/** Blocks of subcategories, in the order of the side menu: [{ title, rows: [[kind, group, name]] }]. The wardrobe, the songs and the player are not here: they are no part of the encyclopedia. */
export function tagScopes(groups, groupLabels, typeLabels) {
  const rows = types => types.map(type => ['entry', type, typeLabels[type]]);
  return [
    { title: 'Герои', rows: [['character', 'character', 'Персонажи'], ['character', 'persona', 'Персоны'], ...rows(groups.kin ?? [])] },
    ...Object.entries(groups).filter(([group]) => group !== 'kin').map(([group, types]) => ({ title: groupLabels[group], rows: rows(types) })),
  ];
}

/** `state`: { armed, drafts: Map, query } kept by the page. */
export function renderTagManager({ scopes, state, back, report }) {
  const body = element('div', { className: 'ke-tagblocks' });
  const attempt = async work => {
    try { await work(); }
    catch (error) { report(error?.message || String(error), true); }
    draw();
  };
  const wanted = () => tagKey(String(state.query ?? '').trim().replace(/^#+\s*/, ''));
  const found = (kind, group) => listOf(kind, group).filter(({ tag }) => tagKey(tag).includes(wanted()));
  const row = ([kind, group, name]) => {
    const key = `${kind}|${group}`;
    const list = found(kind, group);
    const field = element('input', { type: 'text', className: 'ku-tags-new', maxLength: 200, placeholder: '＋ тег (Enter)', autocomplete: 'off', 'aria-label': `Новый тег: ${name}`, value: state.drafts.get(key) ?? '' });
    field.addEventListener('input', () => { state.drafts.set(key, field.value); });
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault(); event.stopPropagation();
      const typed = field.value.split(',').map(item => item.trim()).filter(Boolean);
      if (!typed.length) return;
      state.drafts.delete(key);
      attempt(async () => {
        createTags(kind, group, typed);
        setTimeout(() => body.querySelector(`input[data-scope="${key}"]`)?.focus(), 0);
      });
    });
    field.dataset.scope = key;
    return element('div', { className: 'ke-tagrow' }, [
      element('strong', { text: name }),
      element('div', { className: 'ku-tags-row' }, [
        ...list.map(({ tag, count }) => {
          const mark = `${key}|${tagKey(tag)}`;
          const sure = state.armed === mark;
          const chip = element('button', { type: 'button', className: `ku-tag pick${sure ? ' armed' : ''}`, text: sure ? `Удалить «${tag}»?${count ? ` Стоит на ${count}` : ''}` : `#${tag}${count ? ` · ${count}` : ''} ×`, title: 'Удалить тег из списка (нажать дважды)' });
          chip.addEventListener('click', () => {
            if (!sure) { state.armed = mark; draw(); return; }
            state.armed = '';
            attempt(async () => { const gone = await removeTagFrom(kind, group, tag); report(gone ? `Тег «${tag}» удалён, снят с карточек: ${gone}` : `Тег «${tag}» удалён`); });
          });
          return chip;
        }),
        field,
      ]),
    ]);
  };
  function draw() {
    const blocks = scopes.flatMap(block => {
      // while a tag is looked for, only the subcategories that have it stay
      const rows = block.rows.filter(([kind, group]) => canTag(kind) && (!wanted() || found(kind, group).length));
      return rows.length ? [element('section', { className: 'ke-tagblock' }, [element('h4', { text: block.title }), element('div', { className: 'ke-tagcards' }, rows.map(row))])] : [];
    });
    body.replaceChildren(...(blocks.length || !wanted() ? blocks : [element('div', { className: 'ke-empty', text: 'Такого тега нет ни в одной подкатегории.' })]));
  }
  const search = element('input', { type: 'search', className: 'ke-search', value: state.query ?? '', placeholder: 'Найти тег', autocomplete: 'off', 'aria-label': 'Найти тег' });
  search.addEventListener('input', () => { state.query = search.value; draw(); });
  draw();
  return element('div', { className: 'ke-tagmanager' }, [
    element('div', { className: 'ke-toolbar' }, [button('← Назад', 'btn small', back), element('h3', { text: '🏷 Теги' }), search]),
    element('p', { className: 'muted ku-small keep', text: 'У каждой подкатегории свой список. Создайте теги здесь, а в карточке выбирайте их из подсказки. Чтобы удалить тег совсем, нажмите на него дважды: он пропадёт из списка и с карточек этой подкатегории.' }),
    body,
  ]);
}

export const TAG_MANAGER_STYLE = `
.ke-tagmanager{display:flex;flex-direction:column;gap:12px;min-width:0}
.ke-tagblocks{display:flex;flex-direction:column;gap:26px}
.ke-tagblock{display:flex;flex-direction:column;gap:10px}
.ke-tagblock h4{margin:0;padding-bottom:6px;font-size:17px;color:var(--k-accent);border-bottom:2px solid color-mix(in srgb,var(--k-accent) 45%,transparent)}
.ke-tagcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;align-items:stretch}
.ke-tagrow{display:flex;flex-direction:column;min-width:0;border:1px solid color-mix(in srgb,var(--k-accent) 38%,transparent);border-radius:14px;background:var(--rs-panel);overflow:hidden}
.ke-tagrow>strong{padding:7px 12px;background:var(--k-accent-soft);border-bottom:1px solid color-mix(in srgb,var(--k-accent) 38%,transparent)}
.ke-tagrow>.ku-tags-row{padding:10px 12px;align-content:flex-start}
`;
