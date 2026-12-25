/**
 * The window of one chronicle record, at the top of the screen: a new chapter (messages #from–#to read into a text),
 * a new arc (the ticked chapters squeezed into a text), or a saved chapter or arc being edited.
 * One window, one record: reading anew («свайп») replaces what is in it. «Сохранить» writes it down, ✕ throws it away.
 * textContent only.
 */

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/**
 * @param deps { call(op, payload) → promise (the callbacks of the chronicle), notify(text, danger),
 *   changed() — the drawer is redrawn after a save, openBook() }
 * @returns { open(options), close(), isOpen() }
 *   options: { kind: 'chapter' | 'arc', id?, from?, to?, ids?, title?, text?, read?: boolean — read at once (a new chapter does not: she picks the size first) }
 */
export function createChronicleWindow({ call, notify, changed, openBook, openSplit }) {
  let box = null;
  let win = null;

  const fields = {};
  // how long the chapter comes out; her choice is kept for the next one
  const VOLUMES = [['short', 'Коротко'], ['normal', 'Обычно'], ['long', 'Подробно']];
  const KEY = 'ku-chronicle-volume';
  let volume = 'normal';
  try { const kept = globalThis.localStorage?.getItem(KEY); if (VOLUMES.some(([id]) => id === kept)) volume = kept; } catch { /* no storage: the usual size */ }

  function close() {
    box?.remove();
    box = null;
    win = null;
  }

  function setBusy(label) {
    win.busy = label;
    for (const element of Object.values(fields)) {
      if (!element || !('disabled' in element) || element === fields.close) continue;
      // the numbers of a saved chapter never change
      element.disabled = (element === fields.from || element === fields.to) && win.id ? true : Boolean(label);
    }
    for (const chip of fields.volumes ?? []) chip.disabled = Boolean(label);
    fields.status.textContent = label;
    fields.text.disabled = Boolean(label);
  }

  function paintVolumes() {
    for (const chip of fields.volumes ?? []) {
      const on = chip.dataset.volume === volume;
      chip.classList.toggle('ku-lg-main', on);
      chip.setAttribute('aria-pressed', String(on));
    }
  }

  /** Another size picked: the text is written anew at once, unless she has already changed it by hand. */
  function pickVolume(next) {
    if (!win || win.busy || next === volume) return;
    volume = next;
    try { globalThis.localStorage?.setItem(KEY, next); } catch { /* kept for this window only */ }
    paintVolumes();
    // nothing written yet: the size is only chosen, «Написать» starts the model
    if (!win.id && !win.read) return;
    const text = fields.text.value;
    if (text && text !== win.written) { notify?.('Текст изменён вручную: нажмите «свайп», чтобы модель написала его заново.'); return; }
    read({ sameList: true });
  }

  /** Nothing to save in a new record with no text: the button at the foot writes it then. */
  function paintSave() {
    fields.save.textContent = !win.id && !fields.text.value.trim() ? 'Написать' : 'Сохранить';
  }

  async function read({ sameList = false } = {}) {
    if (!win) return;
    const current = win;
    const saved = Boolean(current.id);
    let failed = '';
    setBusy(current.kind === 'arc' ? 'Читаю главы и сжимаю в арку…' : 'Читаю сообщения и пишу текст…');
    try {
      let result;
      if (saved) result = await call('onChronicleRead', { id: current.id, volume });
      else if (current.kind === 'arc') result = await call('onChronicleArcDraft', { ids: current.ids, volume });
      else {
        current.from = Number(fields.from.value);
        current.to = Number(fields.to.value);
        // only the size changed: the list of what happened is already read, one request is enough
        if (sameList && current.drafted === `${current.from}-${current.to}`) result = await call('onChronicleDraftSummary', { volume });
        else result = await call('onChronicleChapterDraft', { from: current.from, to: current.to, volume });
        current.drafted = `${result?.from}-${result?.to}`;
      }
      if (win !== current || !result) return;
      fields.text.value = result.text ?? '';
      current.written = fields.text.value;
      // a title she wrote or kept stays; a title the model wrote before is replaced by the new one
      if (result.title && (!fields.title.value.trim() || fields.title.value === current.generated)) { fields.title.value = result.title; current.generated = result.title; }
      current.read = true;
      fields.swipe.textContent = 'свайп';
    } catch (error) {
      failed = error?.message || String(error);
      notify?.(failed, true);
    } finally {
      // the reason stays in the window: a notice on the screen is gone in a few seconds
      if (win === current) { setBusy(''); fields.status.textContent = failed; paintSave(); }
    }
  }

  async function save() {
    const current = win;
    const text = fields.text.value.trim();
    if (!text && !current.id) { read(); return; }
    if (!text) { notify?.(`Текст пустой: напишите его или нажмите «${fields.swipe.textContent}».`, true); return; }
    const title = fields.title.value.trim();
    if (!current.id && current.kind === 'chapter' && current.drafted !== `${Number(fields.from.value)}-${Number(fields.to.value)}`) {
      notify?.(current.drafted ? 'Номера сообщений изменились: нажмите «свайп», чтобы модель прочитала эти сообщения.' : 'Сначала нажмите «Написать»: модель должна прочитать эти сообщения.', true);
      return;
    }
    setBusy('Записываю…');
    try {
      if (current.id) await call('onChronicleMeta', { id: current.id, text, title });
      else if (current.kind === 'arc') await call('onChronicleArcSave', { ids: current.ids, text, title });
      else await call('onChronicleDraftAccept', { text, title });
      notify?.(current.id ? 'Сохранено' : (current.kind === 'arc' ? 'Арка записана' : 'Глава записана'));
      close();
      changed?.();
    } catch (error) {
      notify?.(error?.message || String(error), true);
      if (win === current) setBusy('');
    }
  }

  function number(label, value, locked) {
    const wrap = node('label', 'ku-cw-num');
    wrap.append(node('span', null, label));
    const input = node('input', 'text_pole');
    input.type = 'number';
    input.min = '0';
    input.value = value == null ? '' : String(value);
    input.disabled = locked;
    input.setAttribute('aria-label', `${label} номер сообщения`);
    wrap.append(input);
    return { wrap, input };
  }

  function open(options = {}) {
    close();
    const kind = options.kind === 'arc' ? 'arc' : 'chapter';
    win = { kind, id: options.id ?? null, ids: options.ids ?? [], from: options.from, to: options.to, busy: '', generated: '' };
    box = node('div', 'ku-cw');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', kind === 'arc' ? 'Арка' : 'Глава');

    const head = node('div', 'ku-cw-head');
    const name = kind === 'arc' ? (win.id ? 'Арка · правка' : 'Новая арка') : (win.id ? 'Глава · правка' : 'Новая глава');
    head.append(node('b', null, name));
    fields.close = node('button', 'ku-lg-btn ku-lg-del', '✕');
    fields.close.type = 'button';
    fields.close.title = 'Закрыть без сохранения';
    fields.close.addEventListener('click', close);
    head.append(fields.close);

    const bar = node('div', 'ku-cw-bar');
    if (kind === 'chapter') {
      const from = number('С', win.from, Boolean(win.id));
      const to = number('по', win.to, Boolean(win.id));
      fields.from = from.input;
      fields.to = to.input;
      bar.append(from.wrap, to.wrap);
    } else {
      bar.append(node('span', 'ku-lg-badge', win.id ? 'Арка из глав' : `Глав: ${win.ids.length}`));
      fields.from = fields.to = null;
    }
    fields.swipe = node('button', 'ku-lg-btn ku-lg-main', win.id || options.read || options.text ? 'свайп' : 'Написать');
    fields.swipe.type = 'button';
    fields.swipe.title = kind === 'arc' ? 'Перечитать главы и сделать текст заново' : (win.id ? 'Перечитать сообщения главы и сделать текст заново' : 'Перечитать эти сообщения и сделать текст заново');
    fields.swipe.addEventListener('click', () => read());
    fields.title = node('input', 'text_pole ku-cw-title');
    fields.title.placeholder = kind === 'arc' ? 'Назови арку…' : 'Назови главу…';
    fields.title.value = options.title ?? '';
    fields.title.setAttribute('aria-label', 'Название');
    fields.book = node('button', 'ku-lg-btn', '📖');
    fields.book.type = 'button';
    fields.book.title = 'Книга: все главы и арки';
    fields.book.addEventListener('click', () => openBook?.());
    bar.append(fields.swipe, fields.title, fields.book);
    if (win.id && openSplit) {
      fields.split = node('button', 'ku-lg-btn', '✂ В записи');
      fields.split.type = 'button';
      fields.split.title = 'Разобрать на короткие записи «Между ними» и «Канона»';
      fields.split.addEventListener('click', () => openSplit({ id: win.id, title: fields.title.value.trim(), label: kind === 'arc' ? 'Арка' : 'Глава' }));
      bar.append(fields.split);
    }

    fields.volumes = [];
    const sizes = node('div', 'ku-cw-bar ku-cw-volume');
    {
      sizes.setAttribute('role', 'group');
      sizes.setAttribute('aria-label', kind === 'arc' ? 'Объём арки' : 'Объём главы');
      sizes.append(node('span', 'ku-lg-note', 'Объём'));
      for (const [id, label] of VOLUMES) {
        const chip = node('button', 'ku-lg-btn', label);
        chip.type = 'button';
        chip.dataset.volume = id;
        chip.addEventListener('click', () => pickVolume(id));
        fields.volumes.push(chip);
        sizes.append(chip);
      }
      paintVolumes();
    }

    fields.text = node('textarea', 'text_pole ku-cw-text');
    fields.text.placeholder = 'Текст саммари';
    fields.text.value = options.text ?? '';
    win.written = fields.text.value;
    fields.text.setAttribute('aria-label', 'Текст саммари');

    const foot = node('div', 'ku-cw-foot');
    fields.status = node('span', 'ku-lg-note');
    fields.save = node('button', 'ku-lg-btn ku-lg-main', 'Сохранить');
    fields.save.type = 'button';
    fields.save.addEventListener('click', save);
    fields.text.addEventListener('input', paintSave);
    paintSave();
    foot.append(fields.status, fields.save);

    box.append(head, bar, sizes, fields.text, foot);
    document.body.append(box);
    if (options.read) read();
    else {
      if (kind === 'chapter' && !win.id) fields.status.textContent = 'Выберите объём и нажмите «Написать».';
      fields.text.focus();
    }
  }

  return { open, close, isOpen: () => Boolean(box) };
}
