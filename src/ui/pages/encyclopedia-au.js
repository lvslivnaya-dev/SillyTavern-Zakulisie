/**
 * «Описание АУ» — техническая папка мира: что в этом мире иначе, чем в каноне. Те же четыре поля, что и АУ папки персонажей
 * (core/au-notes.js), и общие с ней шаблоны. Модель читает это, когда пишет что-то в карточку этого мира; рассказчику в чат само
 * описание не уходит.
 *
 * deps: { ctx, enc(), attempt, setStatus, invoke(name, payload) }
 */
import { button, element } from '../helpers.js';
import { AU_FIELDS, normalizeAu, sameAu } from '../../core/au-notes.js';
import { updateWorld } from '../../core/worlds.js';

export function createWorldAuPane({ ctx, enc, attempt, setStatus, invoke }) {
  let draft = null; // { worldId, fields, raw, extra, busy, template }

  function render(world) {
    if (draft?.worldId !== world.id) draft = { worldId: world.id, fields: normalizeAu(world.au), raw: '', extra: [], busy: false, template: '' };
    const d = draft;
    const templates = ctx.snapshot.locationLibrary?.auTemplates ?? [];
    const labelled = (label, control, hint) => element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), control, ...(hint ? [element('span', { className: 'muted ku-small keep', text: hint })] : [])]);

    const raw = element('textarea', { rows: 3, value: d.raw, placeholder: 'Напишите как угодно: «все старше на пять лет, магии нет, до арки Поднебесья»', 'aria-label': 'АУ своими словами', disabled: d.busy });
    raw.addEventListener('input', () => { d.raw = raw.value; });
    const sort = button(d.busy ? 'Разбираю…' : 'Разложить по полям', 'btn small', () => attempt(async () => {
      if (!d.raw.trim()) throw new TypeError('Сначала напишите своими словами, что в этом мире иначе');
      d.busy = true; ctx.render();
      try {
        const done = await invoke('onFolderAuParse', { text: d.raw, folderName: world.name });
        if (!done?.au) throw new Error('Модель для разбора здесь не подключена.');
        // what is already in a field stays; the new text is added after it
        for (const field of AU_FIELDS) {
          const add = done.au[field.id];
          if (add && !d.fields[field.id].includes(add)) d.fields[field.id] = d.fields[field.id] ? `${d.fields[field.id]}\n${add}` : add;
        }
        d.extra = done.extra ?? [];
        d.raw = '';
        setStatus('Разобрано по полям: проверьте и нажмите «Сохранить АУ».');
      } finally { d.busy = false; ctx.render(); }
    }), 'Модель разложит ваш текст по полям ниже; ничего не сохраняется, пока вы не нажмёте «Сохранить АУ»');
    sort.disabled = d.busy;

    const fields = AU_FIELDS.map(field => {
      const area = element('textarea', { rows: 2, value: d.fields[field.id], placeholder: field.placeholder, 'aria-label': field.label, disabled: d.busy });
      area.addEventListener('input', () => { d.fields[field.id] = area.value; });
      return labelled(field.label, area, field.hint.replace('папки', 'мира'));
    });

    const pick = element('select', { 'aria-label': 'Шаблон АУ' }, [element('option', { value: '', text: templates.length ? '— выбрать шаблон —' : '— шаблонов пока нет —' }), ...templates.map(item => element('option', { value: item.id, text: item.name }))]);
    pick.value = d.template;
    pick.addEventListener('change', () => { d.template = pick.value; ctx.render(); });
    const chosen = templates.find(item => item.id === d.template);
    const take = button('Взять шаблон', 'btn small', () => { if (!chosen) return; d.fields = normalizeAu(chosen.au); d.extra = []; ctx.render(); }, 'Поля заменятся текстом шаблона; в мире ничего не меняется, пока вы не нажмёте «Сохранить АУ»');
    take.disabled = !chosen;
    const templateName = element('input', { type: 'text', maxLength: 80, placeholder: chosen?.name ?? 'название шаблона', 'aria-label': 'Название шаблона' });
    const keep = button('Сохранить как шаблон', 'btn small', () => attempt(async () => {
      await invoke('onLibrarySaveAuTemplate', { name: templateName.value.trim() || chosen?.name || '', au: d.fields });
      ctx.render();
    }, 'Шаблон сохранён'), 'Шаблоны общие с АУ папок персонажей');

    const save = button('Сохранить АУ', 'btn primary', () => attempt(async () => {
      enc().apply(current => updateWorld(current, world.id, { au: d.fields }));
      draft = null;
      ctx.render();
    }, 'АУ мира сохранено'));
    const changed = !sameAu(d.fields, world.au);

    return element('section', { className: 'ke-au', 'aria-label': 'Описание АУ' }, [
      element('h3', { text: 'Отличия от канона (АУ)' }),
      element('p', { className: 'muted ku-small', text: 'Что в этом мире иначе, чем в каноне. Модель учитывает это, когда описывает картинку для любой карточки мира. Рассказчику в чат само это описание не уходит.' }),
      labelled('Своими словами', raw),
      element('div', { className: 'ku-row' }, [sort]),
      ...(d.extra.length ? [element('p', { className: 'muted ku-small keep', text: `Про отдельных героев (впишите в их карточки, а не сюда): ${d.extra.join('; ')}` })] : []),
      ...fields,
      element('div', { className: 'ku-row' }, [save, element('span', { className: 'muted ku-small keep', text: changed ? 'Есть несохранённые изменения' : '' })]),
      labelled('Шаблоны АУ', pick),
      element('div', { className: 'ku-row' }, [take, templateName, keep]),
    ]);
  }

  return { render };
}
