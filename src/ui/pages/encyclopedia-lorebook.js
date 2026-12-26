import { ENTRY_TYPES } from '../../core/worlds.js';
import { importLorebook, planLorebook, readLorebook } from '../../integration/lorebook-import.js';
import { button, element } from '../helpers.js';

/**
 * «Загрузить лорбук»: a lorebook file of classic SillyTavern is read, every entry gets a type and a rule («когда уходит модели»),
 * and the person sees the whole list before anything is added: ticks, the type and the rule of each entry can be changed.
 * The original keys of an entry stay in its section, so the rule «По ключевым словам» can be chosen later from the card.
 * The reading and the sorting are in integration/lorebook-import.js, here is only the page.
 */
const RULES = Object.freeze(['always', 'mention', 'keys', 'near', 'never']);
const PERSON = 'person';

export function createLorebookPane({ ctx, enc, attempt, setStatus, typeLabels, ruleLabels, afterImport = () => {} }) {
  const o = { plan: null, name: '', file: '', query: '', bulkRule: 'keys' };

  const typeName = type => (type === PERSON ? 'Персонаж (не переносить)' : typeLabels[type] ?? type);

  function pickFile() {
    const input = element('input', { type: 'file', hidden: true, accept: '.json,application/json', 'aria-label': 'Файл лорбука' });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      attempt(async () => {
        const parsed = readLorebook(await file.text());
        o.plan = planLorebook(parsed);
        o.name = parsed.name;
        o.file = file.name;
        o.query = '';
        ctx.render();
        setStatus(`Лорбук прочитан: записей ${parsed.entries.length}${parsed.skipped ? `, пустых пропущено ${parsed.skipped}` : ''}. Проверьте список и нажмите «Добавить».`);
      });
    });
    const trigger = button('Выбрать файл лорбука…', 'btn primary', () => input.click(), 'Файл .json из «Мир / Лорбук» таверны или лорбук внутри карточки персонажа');
    return element('span', { className: 'ku-filepick' }, [trigger, input]);
  }

  function summary() {
    const plan = o.plan ?? [];
    const on = plan.filter(item => item.include);
    const count = rule => on.filter(item => item.rule === rule).length;
    const history = on.filter(item => item.type === 'event').length;
    return `Отмечено ${on.length} из ${plan.length}. На ключах: ${count('keys')}, всегда: ${count('always')}, при упоминании: ${count('mention')}, в «Истории»: ${history}.`;
  }

  function row(item, refresh) {
    const tick = element('input', { type: 'checkbox', checked: item.include, 'aria-label': `Добавить «${item.title}»` });
    tick.addEventListener('change', () => { item.include = tick.checked; refresh(); });
    const type = element('select', { 'aria-label': `Тип: ${item.title}`, className: 'ke-lb-type' }, [PERSON, ...ENTRY_TYPES].map(value => element('option', { value, text: typeName(value) })));
    type.value = item.type;
    type.addEventListener('change', () => {
      item.type = type.value;
      if (item.type === PERSON) { item.include = false; tick.checked = false; }
      refresh();
    });
    const rule = element('select', { 'aria-label': `Когда уходит модели: ${item.title}`, className: 'ke-lb-rule' }, RULES.map(value => element('option', { value, text: ruleLabels[value] ?? value })));
    rule.value = item.rule;
    rule.addEventListener('change', () => { item.rule = rule.value; refresh(); });
    const keys = item.keys.length || item.secondary.length
      ? `Ключи: ${item.keys.join(', ') || '—'}${item.secondary.length ? ` · вторые («и»): ${item.secondary.join(', ')}` : ''}`
      : 'Ключей нет';
    const node = element('div', { className: 'ke-lb-row' }, [
      element('label', { className: 'ke-lb-title' }, [tick, element('b', { text: item.title })]),
      element('div', { className: 'ke-lb-pick' }, [type, rule]),
      element('div', { className: 'muted ku-small ke-lb-keys', text: keys }),
      element('div', { className: 'muted ku-small ke-lb-why', text: item.why }),
      ...(item.warnings.length ? [element('div', { className: 'ku-small ke-lb-warn', text: `⚠ ${item.warnings.join('; ')}` })] : []),
      element('details', { className: 'ke-lb-text' }, [element('summary', { text: `Текст (${item.content.length} знаков)` }), element('div', { className: 'ke-lb-body', text: item.content.slice(0, 1500) + (item.content.length > 1500 ? '…' : '') })]),
    ]);
    node.dataset.title = item.title.toLocaleLowerCase('ru');
    return node;
  }

  function renderPlan(world, back) {
    const count = element('div', { className: 'muted ku-small', text: summary() });
    const refresh = () => { count.textContent = summary(); };
    const list = element('div', { className: 'ke-lb-list' }, o.plan.map(item => row(item, refresh)));
    const find = element('input', { type: 'search', placeholder: 'Найти запись…', 'aria-label': 'Найти запись лорбука', className: 'ke-lb-find' });
    find.addEventListener('input', () => {
      o.query = find.value.toLocaleLowerCase('ru').trim();
      for (const node of list.children) node.hidden = Boolean(o.query) && !node.dataset.title.includes(o.query);
    });
    const setAll = value => { for (const item of o.plan) item.include = value && item.type !== PERSON; ctx.render(); };
    const bulk = element('select', { 'aria-label': 'Правило для отмеченных' }, RULES.map(value => element('option', { value, text: ruleLabels[value] ?? value })));
    bulk.value = o.bulkRule;
    bulk.addEventListener('change', () => { o.bulkRule = bulk.value; });
    const add = button('Добавить в мир «' + world.name + '»', 'btn primary', () => attempt(async () => {
      const result = enc().apply(data => importLorebook(data, o.plan, { worldId: world.id, name: o.name, file: o.file }));
      o.plan = null;
      afterImport();
      back();
      const extra = [result.duplicates ? `уже были: ${result.duplicates}` : '', result.skipped.length ? `не перенесены: ${result.skipped.join(', ')}` : ''].filter(Boolean).join('; ');
      setStatus(`Из лорбука добавлено записей: ${result.added}${extra ? `. ${extra}` : ''}. Они помечены тегом «лорбук». Все записи лорбука лежат в блокноте мира.`, !result.added);
    }), 'Записи появятся в нужных категориях мира, оригинальные ключи сохранятся в разделах');
    return [
      element('p', { className: 'muted ku-small keep', text: `Файл «${o.file}»${o.name ? `, лорбук «${o.name}»` : ''}. Тип и правило подобраны по названию, началу текста и ключам; всё можно поменять до добавления. Оригинальные ключи сохраняются в каждой записи при любом правиле.` }),
      count,
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, [
        find,
        button('Отметить все', 'btn small', () => setAll(true)),
        button('Снять все', 'btn small', () => setAll(false)),
        bulk,
        button('Правило отмеченным', 'btn small', () => { for (const item of o.plan) if (item.include) item.rule = o.bulkRule; ctx.render(); }, 'Поставить выбранное правило всем отмеченным записям'),
      ]),
      list,
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [add, button('Другой файл', 'btn', () => { o.plan = null; ctx.render(); }), button('Закрыть', 'btn', back)]),
    ];
  }

  function render(world, back) {
    const body = o.plan
      ? renderPlan(world, back)
      : [
        element('p', { className: 'muted keep', text: 'Выберите файл лорбука из классической таверны (раздел «Мир / Лорбук» → экспорт, .json) или файл карточки персонажа со своим лорбуком. Записи сами разложатся по категориям: события пойдут в «Историю», постоянные записи — «Всегда», записи с ключами-именами — «Когда упомянут», записи с ключами-триггерами останутся на ключах. Перед добавлением вы увидите весь список и сможете всё поправить.' }),
        element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap' } }, [pickFile(), button('← Назад', 'btn', back)]),
      ];
    return element('div', { className: 'ke-page ke-lorebook' }, [element('h3', { text: `Лорбук → мир «${world.name}»` }), ...body]);
  }

  return { render, reset() { o.plan = null; o.name = ''; o.file = ''; o.query = ''; } };
}

export const LOREBOOK_STYLE = `
.ke-lorebook{display:flex;flex-direction:column;gap:10px;min-width:0}
.ke-lb-list{display:flex;flex-direction:column;gap:8px;min-width:0}
.ke-lb-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;padding:8px 10px;border:1px solid var(--rs-line);border-radius:10px;background:var(--rs-panel)}
.ke-lb-row[hidden]{display:none}
.ke-lb-title{display:flex;align-items:center;gap:8px;min-width:0}
.ke-lb-pick{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.ke-lb-pick select{width:auto;max-width:210px}
.ke-lb-keys,.ke-lb-why,.ke-lb-warn,.ke-lb-text{grid-column:1 / -1;min-width:0;overflow-wrap:anywhere}
.ke-lb-warn{font-weight:600}
.ke-lb-body{white-space:pre-wrap;margin-top:4px;font-size:12.5px}
.ke-lb-find{flex:1 1 180px;min-width:0}
`;
