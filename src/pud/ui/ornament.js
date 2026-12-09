/** Узор на верхнем крае окон: ставит переменные на <html> и ведёт вкладку «Оформление → Узор на окнах». */
import { report } from '../core/guard.js';
import { ORNAMENT_LIMITS, isOrnamentImage, normalizeOrnament, ornamentVars } from '../core/ornament.js';

function readFile(view, file) {
  return new Promise((resolve, reject) => {
    const reader = new view.FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * @param {Document} doc
 * @param {{ settings: any, save: () => void, hub?: any }} deps
 */
export function startOrnament(doc, { settings, save, hub }) {
  const view = doc.defaultView;
  const root = doc.documentElement;
  const apply = () => {
    settings.ornament = normalizeOrnament(settings.ornament);
    for (const [name, value] of Object.entries(ornamentVars(settings.ornament))) {
      if (value === null) root.style.removeProperty(name);
      else root.style.setProperty(name, value);
    }
  };
  const clear = () => { for (const name of Object.keys(ornamentVars({ on: false }))) root.style.removeProperty(name); };
  apply();

  const tab = hub?.addTab('ornament', 'Узор на окнах', 'image');
  if (!tab) return clear;
  const pane = tab.pane;
  let notice = '';

  const set = patch => {
    settings.ornament = { ...settings.ornament, ...patch };
    apply();
    try { save(); } catch (error) { report('узор на окнах: сохранение', error); }
    render();
  };

  const render = () => {
    const { on, image, tint } = settings.ornament;
    pane.innerHTML = `
      <div class="pud-card pud-card-col">
        <div>
          <b>Узор на верхнем крае окон</b>
          <p class="pud-hint">Украшение посередине верхнего края каждого окна Закулисья, включая окошко ассистента.</p>
          ${notice ? '<p class="pud-hint pud-orn-note" role="status"></p>' : ''}
        </div>
        <label class="checkbox_label"><input type="checkbox" data-orn="on"${on ? ' checked' : ''}> Показывать узор</label>
        ${on ? '<div class="pud-orn-preview" aria-hidden="true"></div>' : ''}
        <div class="pud-native-btns">
          <label class="menu_button" title="PNG, WebP, GIF, JPG или SVG с прозрачным фоном, широкая картинка примерно 8:1">Своя картинка<input type="file" accept="image/png,image/webp,image/gif,image/jpeg,image/svg+xml" hidden data-orn="file"></label>
          ${image ? '<button type="button" class="menu_button" data-orn="reset">Вернуть веточки</button>' : ''}
        </div>
        ${image ? `<label class="checkbox_label" title="От картинки берётся только форма, цвет берётся из палитры"><input type="checkbox" data-orn="tint"${tint ? ' checked' : ''}> Красить свою картинку в цвет палитры</label>` : ''}
        <p class="pud-hint">Свою картинку берите ту, на которую у вас есть право: нарисованную вами или сгенерированную для себя.</p>
      </div>`;
    const note = pane.querySelector('.pud-orn-note');
    if (note) note.textContent = notice;
  };

  const onChange = async event => {
    const control = event.target.closest?.('[data-orn]');
    if (!control) return;
    try {
      notice = '';
      if (control.dataset.orn === 'on') { set({ on: control.checked }); return; }
      if (control.dataset.orn === 'tint') { set({ tint: control.checked }); return; }
      const [file] = control.files ?? [];
      if (!file) return;
      const image = await readFile(view, file);
      if (!isOrnamentImage(image)) {
        notice = image.length > ORNAMENT_LIMITS.image ? 'Картинка слишком тяжёлая: нужна примерно до 140 КБ. Уменьшите её и загрузите снова.' : 'Этот файл не похож на картинку PNG, WebP, GIF, JPG или SVG.';
        render();
        return;
      }
      set({ image });
    } catch (error) {
      report('узор на окнах', error);
      notice = 'Не получилось прочитать файл. Подробности в консоли (F12).';
      render();
    }
  };
  const onClick = event => {
    if (event.target.closest?.('button[data-orn="reset"]')) { notice = ''; set({ image: '', tint: false }); }
  };
  pane.addEventListener('change', onChange);
  pane.addEventListener('click', onClick);
  render();

  return () => {
    pane.removeEventListener('change', onChange);
    pane.removeEventListener('click', onClick);
    clear();
  };
}
