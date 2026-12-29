/**
 * «Отношения» of a character card as a gallery: a wide plate for every chosen character — the picture on the left, how the owner of the card
 * treats them on the right, and the plate's own «когда отправлять модели».
 *
 * A plate is a section of the draft with `about` (integration/card-bonds.js); the word «кто это» is the link of the cards (draft.links).
 * A linked card without a text is a plate too: its section appears with the first letter typed.
 */
import { CARD_WHEN, splitKeys } from '../core/index.js';
import { RELATION_KINDS } from '../core/relation-kinds.js';
import { isBond, leftoverLines, lineFor, makeBond, splitBonds } from '../integration/card-bonds.js';
import { button, element } from './helpers.js';

const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
const label = card => (card.persona ? `${card.name} (персона)` : card.name);

/** The plates to write or to fix all at once; a linked character without a text gets its section here. The switched off ones are left alone. */
export function plateJobs(draft, cards, fresh) {
  if (fresh) for (const link of draft.links) {
    const card = cards.find(item => item.id === link.id);
    if (card && !draft.sections.some(section => isBond(section) && section.about === card.id)) draft.sections.push(makeBond(card));
  }
  return draft.sections.filter(section => isBond(section) && !section.off && (fresh || section.text.trim())).map(section => ({ section, fresh }));
}

/** The general text goes to the plates of the people it names. → how many plates took something. */
export function spreadText(draft, general, cards) {
  const { items, rest } = splitBonds(general.text, cards);
  for (const { card, text } of items) {
    const had = draft.sections.find(section => isBond(section) && section.about === card.id);
    if (had) had.text = [had.text.trim(), text].filter(Boolean).join('\n');
    else draft.sections.push({ ...makeBond(card, text), ...(general.when ? { when: general.when } : {}), ...(general.keys?.length ? { keys: [...general.keys] } : {}) });
    if (!draft.links.some(link => link.id === card.id)) draft.links.push({ id: card.id });
  }
  if (items.length) general.text = rest;
  return items.length;
}

/**
 * deps: { draft, general (the section without `about`), cards (all), offered (whom may be added), whenLabels, whenRule (the words of the
 *   common rule), persona, status (sectionId → what the prompter did), picture(card) → node, bar(section) → the «write with the model» line,
 *   openCard(card), view (state kept between redraws), redraw, setStatus }
 */
/** What the other card says about the owner of this one: its own plate, or the lines of its general text that name the owner. */
export function otherSide(other, owner) {
  const plate = (other.sections ?? []).find(section => isBond(section) && section.about === owner.id);
  const general = (other.sections ?? []).find(section => section.kind === 'relationships' && !isBond(section));
  const text = plate?.text.trim() || splitBonds(general?.text ?? '', [owner]).items.map(item => item.text).join('\n').trim();
  return { note: (other.links ?? []).find(link => link.id === owner.id)?.note ?? '', text };
}

export function renderBondGallery({ ownerId, draft, general, cards, offered, whenLabels, whenRule, persona, status, picture, bar, openCard, view, redraw, setStatus }) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const bonds = draft.sections.filter(isBond);
  const shown = [
    ...bonds.map(section => ({ id: section.about, section })),
    ...draft.links.filter(link => byId.has(link.id) && !bonds.some(section => section.about === link.id)).map(link => ({ id: link.id, section: null })),
  ];

  const plate = ({ id, section: had }) => {
    let section = had;
    const card = byId.get(id);
    const name = card ? card.name : (had?.title ?? '').replace(/^Отношения:\s*/, '') || 'Карточка удалена';
    const ensure = () => { if (!section) draft.sections.push(section = makeBond(card)); return section; };

    const owner = byId.get(ownerId);
    const back = card && owner ? (() => {
      const { note, text: said } = otherSide(card, owner);
      const words = [note ? `Кто это, по карточке ${name}: ${note}.` : '', said || `В карточке ${name} про это пока ничего не написано.`].filter(Boolean).join('\n');
      return element('span', { className: `ku-bond-other${said ? ' told' : ''}`, tabIndex: 0, role: 'note', 'aria-label': `Другая сторона, ${name}: ${words}` }, [
        element('span', { 'aria-hidden': 'true', text: '?' }),
        element('span', { className: 'ku-bond-tip', 'aria-hidden': 'true' }, [element('strong', { text: `${name} → ${owner.name}` }), element('span', { text: words })]),
      ]);
    })() : null;

    const role = element('input', { type: 'text', className: 'ku-bond-role', value: draft.links.find(link => link.id === id)?.note ?? '', maxLength: 80, placeholder: 'кто это: брат, враг, начальница…', 'aria-label': `Кем приходится ${name}` });
    role.setAttribute('list', 'ku-bond-roles');
    role.addEventListener('input', () => {
      let link = draft.links.find(item => item.id === id);
      if (!link) draft.links.push(link = { id });
      if (role.value.trim()) link.note = role.value; else delete link.note;
    });

    const text = element('textarea', { rows: 3, className: 'ku-bond-text', value: section?.text ?? '', 'aria-label': `Отношение к герою ${name}`,
      placeholder: `Как относится к ${name}: кем считает и чего хочет, как обращается, какие у них ритуалы и договорённости, что не так и о чём молчит` });
    const size = element('span', { className: 'ku-hint', text: section?.text.trim() ? `${section.text.trim().length} зн.` : '' });
    const fit = () => { text.style.height = 'auto'; text.style.height = `${Math.max(84, text.scrollHeight + 4)}px`; };
    text.addEventListener('input', () => { ensure().text = text.value; size.textContent = text.value.trim() ? `${text.value.trim().length} зн.` : ''; fit(); });
    setTimeout(fit, 0);

    const keys = element('input', { type: 'text', value: (section?.keys ?? []).join(', '), placeholder: 'слова через запятую', 'aria-label': `Ключевые слова: ${name}`, hidden: section?.when !== 'keys' });
    keys.addEventListener('input', () => { const list = splitKeys(keys.value); if (list.length) ensure().keys = list; else delete ensure().keys; });
    const when = element('select', { 'aria-label': `Когда отправлять модели: ${name}` }, [
      element('option', { value: '', text: `как у всех: ${whenRule}`, selected: !section?.when }),
      ...CARD_WHEN.map(key => element('option', { value: key, text: key === 'pair' ? 'если этот герой в сцене или назван' : whenLabels[key] ?? key, selected: section?.when === key })),
    ]);
    when.addEventListener('change', () => { if (when.value) ensure().when = when.value; else delete ensure().when; keys.hidden = when.value !== 'keys'; });

    const now = section && status?.get(section.id);
    const writing = view.bar === id;
    const removing = view.removing === id;
    const remove = () => {
      if (section?.text.trim() && !removing) { view.removing = id; redraw(); return; }
      if (section) draft.sections.splice(draft.sections.indexOf(section), 1);
      const at = draft.links.findIndex(link => link.id === id);
      if (at >= 0) draft.links.splice(at, 1);
      view.removing = '';
      redraw();
    };
    const face = card ? picture(card) : element('span', { className: 'ku-pic ku-nopic' });
    const photo = card ? element('button', { type: 'button', className: 'ku-bond-photo', title: `Открыть карточку: ${name}`, 'aria-label': `Открыть карточку: ${name}` }, [face]) : element('span', { className: 'ku-bond-photo' }, [face]);
    if (card) photo.addEventListener('click', () => openCard(card));

    return element('article', { className: `ku-bond${section?.off ? ' off' : ''}`, 'aria-label': name }, [
      photo,
      element('div', { className: 'ku-bond-body' }, [
        element('div', { className: 'ku-row' }, [
          element('strong', { className: 'ku-bond-name', text: card ? label(card) : `${name} (карточки больше нет)` }), ...(back ? [back] : []), role,
          ...(now ? [element('span', { className: `ku-chip${now.action === 'force' ? ' told' : ''}`, text: now.action === 'force' ? 'сейчас уходит' : now.action === 'trim' ? 'не влезло' : 'придержано', title: now.why || null })] : []),
        ]),
        text,
        ...(writing && section ? [bar(section)] : []),
        element('div', { className: 'ku-row ku-bond-foot' }, [
          ...(persona ? [] : [element('label', { className: 'ku-inline ku-bond-when' }, [element('span', { className: 'ku-hint', text: 'Отправлять:' }), when]), keys]),
          element('span', { className: 'ku-push' }), size,
          ...(card ? [button(writing ? 'Скрыть' : '✨ Написать с моделью', 'btn small', () => { ensure(); view.bar = writing ? '' : id; redraw(); }, 'Модель прочитает обе карточки и напишет отношение по вашему пожеланию')] : []),
          button(section?.off ? 'Включить' : 'Выключить', 'btn small', () => { const own = ensure(); if (own.off) delete own.off; else own.off = true; redraw(); }, 'Выключенная плашка остаётся здесь, но модели не уходит'),
          button(removing ? 'Точно убрать?' : 'Убрать', 'btn small danger', remove, `Убрать плашку: ${name}`),
        ]),
      ]),
    ]);
  };

  const { items } = splitBonds(general.text, offered);
  const give = (card, text) => {
    const had = draft.sections.find(section => isBond(section) && section.about === card.id);
    if (had) had.text = [had.text.trim(), text].filter(Boolean).join('\n'); else draft.sections.push(makeBond(card, text));
    if (!draft.links.some(link => link.id === card.id)) draft.links.push({ id: card.id });
  };
  // The old general text has no field any more: what names no card is sorted out line by line, and nothing is lost silently.
  const left = items.length ? [] : leftoverLines(general.text);
  const character = draft.sections.find(section => section.kind === 'character');
  const leftRow = (line, index) => {
    const drop = () => { general.text = left.filter((_, at) => at !== index).join('\n'); };
    const where = element('select', { 'aria-label': `Куда перенести: ${line.slice(0, 40)}` }, [
      element('option', { value: '', text: 'Перенести…', selected: true }),
      ...(character ? [element('option', { value: 'character', text: 'в раздел «Характер»' })] : []),
      ...[...offered].sort((one, two) => one.name.localeCompare(two.name, 'ru')).map(card => element('option', { value: `card:${card.id}`, text: `к плашке: ${label(card)}` })),
    ]);
    where.addEventListener('change', () => {
      if (where.value === 'character') character.text = [character.text.trim(), line.replace(/^[-*•]\s+/, '')].filter(Boolean).join('\n');
      else { const card = byId.get(where.value.slice(5)); if (!card) return; give(card, lineFor(line, card)); }
      drop();
      redraw();
    });
    return element('div', { className: 'ku-bond-left' }, [element('p', { text: line }), element('div', { className: 'ku-row' }, [where, button('Удалить', 'btn small danger', () => { drop(); redraw(); }, 'Строка исчезнет из карточки после «Сохранить»')])]);
  };
  const box = element('div', { className: 'ku-bonds' }, [
    element('datalist', { id: 'ku-bond-roles' }, RELATION_KINDS.map(kind => element('option', { value: kind }))),
    ...(items.length ? [element('div', { className: 'ku-aunotice', role: 'status' }, [
      element('p', { text: `В старом тексте узнаны карточки: ${items.map(item => item.card.name).join(', ')}. Можно разложить его по плашкам: слова не меняются, строки о тех, у кого нет карточки, останутся в общем тексте.` }),
      element('div', { className: 'ku-row' }, [button(`Разложить по карточкам (${items.length})`, 'btn small primary', () => {
        const done = spreadText(draft, general, offered);
        setStatus(`Разложено плашек: ${done}. Проверьте и нажмите «Сохранить».`);
        redraw();
      })]),
    ])] : []),
    ...shown.map(plate),
    ...(left.length ? [element('div', { className: 'ku-bond-rest' }, [
      element('div', { className: 'ku-clabel', text: `Осталось от старого текста: ${left.length}` }),
      element('p', { className: 'ku-hint', text: 'Для этих строк карточка не нашлась. Перенесите их или удалите, и блок исчезнет. Пока они здесь, модель их получает, как раньше.' }),
      ...left.map(leftRow),
    ])] : []),
  ]);

  const add = button(view.open ? 'Готово' : '＋ Добавить персонажа', 'btn', () => { view.open = !view.open; view.query = ''; redraw(); });
  box.append(element('div', { className: 'ku-row' }, [add]));
  if (view.open) {
    const taken = new Set(shown.map(item => item.id));
    const free = offered.filter(card => !taken.has(card.id)).sort((left, right) => left.name.localeCompare(right.name, 'ru'));
    const search = element('input', { type: 'search', value: view.query ?? '', placeholder: 'Имя', 'aria-label': 'Найти карточку' });
    const list = element('div', { className: 'ku-bond-picks' });
    const fill = () => {
      const wanted = lower(view.query).trim();
      const found = free.filter(card => !wanted || lower([card.name, ...(card.aliases ?? [])].join(' ')).includes(wanted));
      list.replaceChildren(...found.map(card => {
        const choose = element('button', { type: 'button', className: 'ku-bond-pick' }, [picture(card), element('span', { text: label(card) })]);
        choose.addEventListener('click', () => { if (!draft.links.some(link => link.id === card.id)) draft.links.push({ id: card.id }); draft.sections.push(makeBond(card)); redraw(); });
        return choose;
      }));
      if (!found.length) list.append(element('p', { className: 'ku-hint', text: free.length ? 'Никого не нашлось.' : 'Все карточки этого мира уже здесь.' }));
    };
    search.addEventListener('input', () => { view.query = search.value; fill(); });
    fill();
    box.append(search, list);
  }
  return box;
}

export const BOND_STYLE = `
.ku-bonds{display:flex;flex-direction:column;gap:14px;container-type:inline-size}
.ku-bond{display:grid;grid-template-columns:136px minmax(0,1fr);border:1px solid var(--k-line);border-radius:14px;background:var(--k-inset);overflow:hidden}
.ku-bond.off{opacity:.6}
.ku-bond-photo{position:relative;display:block;min-height:180px;height:100%;padding:0;border:0;background:transparent;overflow:hidden}
button.ku-bond-photo{cursor:pointer}
.ku-bond-photo .ku-pic{position:absolute;inset:0;width:100%;height:100%;max-height:340px;object-fit:cover;object-position:top}
.ku-bond-body{display:flex;flex-direction:column;gap:10px;padding:14px;min-width:0}
.ku-bond-name{font-size:16px;overflow-wrap:anywhere}
.ku-bond-other{position:relative;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:22px;height:22px;border:1px solid var(--k-line);border-radius:50%;color:var(--k-text);font-size:13px;cursor:help}
.ku-bond-other.told{border-color:var(--k-accent);color:var(--k-accent)}
.ku-bond-tip{display:none;position:absolute;top:100%;left:0;z-index:5;width:min(320px,70cqw);max-height:150px;overflow:auto;box-sizing:border-box;padding:10px 12px;flex-direction:column;gap:6px;border:1px solid var(--k-line);border-radius:11px;background:var(--k-bg);backdrop-filter:blur(18px);color:var(--k-text);font-size:13px;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;cursor:auto}
.ku-bond-other:hover .ku-bond-tip,.ku-bond-other:focus .ku-bond-tip,.ku-bond-other:focus-within .ku-bond-tip{display:flex}
.ku-bond input.ku-bond-role{flex:1 1 150px;width:auto;min-width:0}
.ku-bond textarea.ku-bond-text{min-height:84px;width:100%;box-sizing:border-box;resize:vertical;overflow:hidden}
.ku-bond-when{flex:0 1 auto;min-width:0;gap:6px}
.ku-bond-when select{width:auto;max-width:260px;min-width:0}
.ku-bond-foot input{flex:1 1 140px;width:auto;min-width:0}
.ku-bond-rest{display:flex;flex-direction:column;gap:10px;order:1}
.ku-bond-left{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--k-line);border-radius:11px;background:var(--k-inset)}
.ku-bond-left p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ku-bond-left select{flex:1 1 180px;width:auto;min-width:0}
.ku-bond-picks{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px;max-height:380px;overflow:auto}
.ku-bond-pick{display:flex;flex-direction:column;gap:6px;padding:0 0 8px;border:1px solid var(--k-line);border-radius:11px;background:var(--k-inset);color:var(--k-text);font:inherit;font-size:13px;overflow:hidden;cursor:pointer}
.ku-bond-pick:hover{border-color:var(--k-accent)}
.ku-bond-pick .ku-pic{width:100%;height:120px;object-fit:cover;object-position:top}
.ku-bond-pick>span:last-child{padding:0 6px;overflow-wrap:anywhere}
@container (max-width:520px){.ku-bond{grid-template-columns:minmax(0,1fr)}.ku-bond-photo{min-height:150px;height:150px}}
.ku-deepen{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.ku-deepen textarea{width:100%;box-sizing:border-box;min-height:260px}
`;
