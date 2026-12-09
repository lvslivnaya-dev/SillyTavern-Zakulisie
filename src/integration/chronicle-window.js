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
 *   options: { kind: 'chapter' | 'arc', id?, from?, to?, ids?, title?, text?, read?: boolean — read at once }
 */
export function createChronicleWindow({ call, notify, changed, openBook }) {
  let box = null;
  let win = null;

  const fields = {};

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
    fields.status.textContent = label;
    fields.text.disabled = Boolean(label);
  }

  async function read() {
    if (!win) return;
    const current = win;
    const saved = Boolean(current.id);
    setBusy(current.kind === 'arc' ? 'Читаю главы и сжимаю в арку…' : 'Читаю сообщения и пишу текст…');
    try {
      let result;
      if (saved) result = await call('onChronicleRead', { id: current.id });
      else if (current.kind === 'arc') result = await call('onChronicleArcDraft', { ids: current.ids });
      else {
        current.from = Number(fields.from.value);
        current.to = Number(fields.to.value);
        result = await call('onChronicleChapterDraft', { from: current.from, to: current.to });
        current.drafted = `${result?.from}-${result?.to}`;
      }
      if (win !== current || !result) return;
      fields.text.value = result.text ?? '';
      // a title she wrote or kept stays; a title the model wrote before is replaced by the new one
      if (result.title && (!fields.title.value.trim() || fields.title.value === current.generated)) { fields.title.value = result.title; current.generated = result.title; }
      current.read = true;
    } catch (error) {
      notify?.(error?.message || String(error), true);
    } finally {
      if (win === current) setBusy('');
    }
  }

  async function save() {
    const current = win;
    const text = fields.text.value.trim();
    if (!text) { notify?.('Текст пустой: напишите его или нажмите «свайп».', true); return; }
    const title = fields.title.value.trim();
    if (!current.id && current.kind === 'chapter' && current.drafted !== `${Number(fields.from.value)}-${Number(fields.to.value)}`) {
      notify?.('Номера сообщений изменились: нажмите «свайп», чтобы модель прочитала эти сообщения.', true);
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
    fields.swipe = node('button', 'ku-lg-btn ku-lg-main', 'свайп');
    fields.swipe.type = 'button';
    fields.swipe.title = kind === 'arc' ? 'Перечитать главы и сделать текст заново' : (win.id ? 'Перечитать сообщения главы и сделать текст заново' : 'Перечитать эти сообщения и сделать текст заново');
    fields.swipe.addEventListener('click', read);
    fields.title = node('input', 'text_pole ku-cw-title');
    fields.title.placeholder = kind === 'arc' ? 'Назови арку…' : 'Назови главу…';
    fields.title.value = options.title ?? '';
    fields.title.setAttribute('aria-label', 'Название');
    fields.book = node('button', 'ku-lg-btn', '📖');
    fields.book.type = 'button';
    fields.book.title = 'Книга: все главы и арки';
    fields.book.addEventListener('click', () => openBook?.());
    bar.append(fields.swipe, fields.title, fields.book);

    fields.text = node('textarea', 'text_pole ku-cw-text');
    fields.text.placeholder = 'Текст саммари';
    fields.text.value = options.text ?? '';
    fields.text.setAttribute('aria-label', 'Текст саммари');

    const foot = node('div', 'ku-cw-foot');
    fields.status = node('span', 'ku-lg-note');
    fields.save = node('button', 'ku-lg-btn ku-lg-main', 'Сохранить');
    fields.save.type = 'button';
    fields.save.addEventListener('click', save);
    foot.append(fields.status, fields.save);

    box.append(head, bar, fields.text, foot);
    document.body.append(box);
    if (options.read) read();
    else fields.text.focus();
  }

  return { open, close, isOpen: () => Boolean(box) };
}
