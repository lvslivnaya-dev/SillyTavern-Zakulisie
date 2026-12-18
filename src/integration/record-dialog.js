/**
 * A passage selected in the chat → a fact, a memory or a tension: a small window with the text and the people it is about.
 *
 * It lives in SillyTavern's popup and its DOM (styled by style.css with theme variables only). All text is set with textContent.
 *
 * openRecordDialog(ctx, { kind, text, roster: [{ id, name }], presentIds }) → { text, ids } or null (cancelled).
 */
export const RECORD_KINDS = Object.freeze({
  // a fact is put by the model where it belongs (src/integration/fact-compose.js): «Канон», «Было» or «Заведено» of a pair or a company
  fact: { title: 'Новый факт', button: 'Факт', min: 1, who: 'О ком (один — в «Канон», двое и больше — ещё и «Между ними»)' },
  // a memory is a milestone of a relationship among the events now (core/milestones.js)
  memory: { title: 'Новая веха отношений', button: 'Веха', min: 2, who: 'Между кем (хотя бы двое)' },
  tension: { title: 'Новое напряжение', button: 'Напряжение', min: 1, who: 'Между кем напряжение' },
});
export const RECORD_TEXT_LIMIT = 400;

/** Who of the roster is named in the text (by the stem of the name, for the Russian endings). */
export function namedIn(text, roster) {
  const lower = String(text ?? '').toLocaleLowerCase('ru-RU');
  return roster.filter(entry => {
    const first = String(entry.name).toLocaleLowerCase('ru-RU').split(/\s+/)[0];
    return first.length >= 2 && lower.includes(first.length >= 5 ? first.slice(0, -1) : first);
  }).map(entry => entry.id);
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

export async function openRecordDialog(ctx, { kind, text = '', roster = [], presentIds = [], ids = null, places = null, place = '', note = '' }) {
  const info = RECORD_KINDS[kind];
  if (!info) throw new Error('Неизвестный вид записи.');
  const present = new Set(presentIds);
  const chosen = new Set(ids ?? namedIn(text, roster));
  // where a fact goes: with one person only «Канон»; the place is kept while it still fits the people
  let where = place;
  const placesBox = places ? node('div', 'ku-sd-pills') : null;
  const fits = id => id === 'canon' || chosen.size >= 2;
  const renderPlaces = () => placesBox?.replaceChildren(...places.map(entry => {
    const usable = fits(entry.id);
    const on = usable && where === entry.id;
    const pill = node('button', `ku-sd-pill${on ? ' on' : ''}`, entry.label);
    pill.type = 'button';
    pill.disabled = !usable;
    pill.setAttribute('aria-pressed', String(on));
    pill.addEventListener('click', () => { where = entry.id; renderPlaces(); });
    return pill;
  }));
  const area = node('textarea', 'text_pole ku-sd-text');
  area.rows = 4;
  area.maxLength = RECORD_TEXT_LIMIT;
  area.value = String(text).replace(/\s+/g, ' ').trim().slice(0, RECORD_TEXT_LIMIT);
  area.setAttribute('aria-label', 'Текст записи');
  const pills = node('div', 'ku-sd-pills');
  const ordered = [...roster].sort((left, right) => Number(present.has(right.id)) - Number(present.has(left.id)) || left.name.localeCompare(right.name, 'ru-RU'));
  const render = () => pills.replaceChildren(...ordered.map(entry => {
    const on = chosen.has(entry.id);
    const pill = node('button', `ku-sd-pill${on ? ' on' : ''}`, entry.name);
    pill.type = 'button';
    pill.setAttribute('aria-pressed', String(on));
    if (present.has(entry.id)) pill.append(node('small', null, ' · в сцене'));
    pill.addEventListener('click', () => {
      if (on) chosen.delete(entry.id); else chosen.add(entry.id);
      if (!fits(where)) where = 'canon';
      render();
      renderPlaces();
    });
    return pill;
  }));
  render();
  if (!fits(where)) where = 'canon';
  renderPlaces();
  const body = node('div', 'ku-sd');
  const textField = node('div', 'ku-sd-field');
  textField.append(node('label', 'ku-sd-label', 'Текст'), area, node('div', 'ku-sd-hint', 'Выделенное можно переписать короче: модель получает запись как есть.'));
  const whoField = node('div', 'ku-sd-field');
  whoField.append(node('label', 'ku-sd-label', info.who), pills);
  body.append(node('h3', 'ku-sd-title', info.title), textField, whoField);
  if (placesBox) {
    const placeField = node('div', 'ku-sd-field');
    placeField.append(node('label', 'ku-sd-label', 'Куда записать'), placesBox);
    body.append(placeField);
  }
  if (note) body.append(node('div', 'ku-sd-hint', note));
  const popup = new ctx.Popup(body, ctx.POPUP_TYPE.TEXT, '', {
    okButton: 'Сохранить',
    cancelButton: 'Отмена',
    leftAlign: true,
    allowVerticalScrolling: true,
    onClosing: closing => {
      if (closing.result !== ctx.POPUP_RESULT.AFFIRMATIVE) return true;
      if (!area.value.trim()) { globalThis.toastr?.warning?.('Текст записи пуст.', 'Закулисье'); return false; }
      if (chosen.size < info.min) { globalThis.toastr?.warning?.(info.min > 1 ? 'Отметь хотя бы двоих.' : 'Отметь, кого это касается.', 'Закулисье'); return false; }
      return true;
    },
  });
  const result = await popup.show();
  if (result !== ctx.POPUP_RESULT.AFFIRMATIVE) return null;
  return { text: area.value.trim(), ids: [...chosen].sort(), place: places ? (fits(where) ? where : 'canon') : '' };
}
