/**
 * Вкладка «Пресеты для модели»: готовые пресеты чата Закулисья (Флешка, Дипсик) с их регексами.
 * Нажала «Установить» — пресет появился в таверне как обычный (можно выбрать там же); регексы пресета разрешаются сразу.
 * Подключение и модель в пресетах не хранятся: ничего из твоих настроек API не меняется.
 */
import { report } from '../core/guard.js';
import { MODEL_PRESETS, allowPresetRegex, checkPresetFile, presetById } from '../core/model-presets.js';

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const FOLDER = new URL('../../../presets/', import.meta.url);

/**
 * @param {Document} doc
 * @param {{ context: any, save: () => void, hub?: any, load?: (file: string) => Promise<any> }} deps
 */
export function startModelPresets(doc, { context, save, hub, load } = {}) {
  const tab = hub?.addTab?.('mpresets', 'Пресеты для модели', 'doc');
  if (!tab) return () => {};
  const live = () => globalThis.SillyTavern?.getContext?.() ?? context;
  const fetchPreset = load ?? (async file => {
    const response = await fetch(new URL(encodeURIComponent(file), FOLDER));
    if (!response.ok) throw new Error(`Файл ${file} не открылся (${response.status}).`);
    return response.json();
  });
  let notice = '';
  let busy = '';

  const manager = () => {
    const found = live().getPresetManager?.('openai');
    if (!found) throw new Error('В этой версии таверны нет менеджера пресетов.');
    return found;
  };
  const installed = item => { try { return Boolean(manager().findPreset(item.name) != null || manager().getAllPresets?.().includes(item.name)); } catch { return false; } };

  const render = () => {
    tab.pane.innerHTML = `
      <h3>Пресеты для модели</h3>
      <p class="pud-hint">Готовые пресеты чата для Закулисья: промпты рассказчика и свои регексы. Выбери под свою модель. Подключение и модель в пресетах не хранятся, твои настройки API не меняются. Установленный пресет появляется в таверне в списке пресетов чата.</p>
      ${notice ? '<p class="pud-hint pud-mp-note" role="status"></p>' : ''}
      <div class="pud-mps">
        ${MODEL_PRESETS.map(item => `<div class="pud-card pud-mp" data-preset="${escapeHtml(item.id)}">
            <div><b>${escapeHtml(item.title)}</b> <span class="pud-hint">${escapeHtml(item.model)}${installed(item) ? ' · уже стоит' : ''}</span>
              <p class="pud-hint">${escapeHtml(item.hint)}</p></div>
            <div class="pud-native-btns">
              <button type="button" class="menu_button" data-mp="install"${busy ? ' disabled' : ''}>${installed(item) ? 'Поставить заново' : 'Установить'}</button>
              <button type="button" class="menu_button" data-mp="select"${busy ? ' disabled' : ''} title="Поставить и сразу выбрать в таверне">Установить и выбрать</button>
            </div>
          </div>`).join('')}
      </div>`;
    const line = tab.pane.querySelector('.pud-mp-note');
    if (line) line.textContent = notice;
  };

  async function install(item, choose) {
    const st = live();
    const presets = manager();
    const exists = installed(item);
    if (exists) {
      const answer = await st.Popup?.show?.confirm?.('Пресет уже есть', `<p>Пресет «${escapeHtml(item.name)}» уже стоит в таверне. Заменить его готовым? Твои правки в нём пропадут.</p>`);
      if (answer !== st.POPUP_RESULT?.AFFIRMATIVE) { notice = 'Ничего не менял: пресет остался как был.'; return; }
    }
    const data = checkPresetFile(await fetchPreset(item.file));
    await presets.savePreset(item.name, data);
    allowPresetRegex(st.extensionSettings, 'openai', item.name);
    try { save?.(); } catch (error) { report('пресеты модели: сохранение', error); }
    if (choose) await presets.selectPreset(presets.findPreset(item.name));
    notice = `Пресет «${item.name}» установлен${choose ? ' и выбран' : ''}. Регексов внутри: ${item.regexes}, они разрешены.`;
  }

  const onClick = async event => {
    const button = event.target.closest?.('[data-mp]');
    const item = presetById(button?.closest('[data-preset]')?.dataset.preset);
    if (!button || !item || busy) return;
    busy = item.id;
    render();
    try { await install(item, button.dataset.mp === 'select'); }
    catch (error) { report(`пресет «${item.name}»`, error); notice = `Не получилось: ${error?.message ?? error}`; }
    busy = '';
    render();
  };
  tab.pane.addEventListener('click', onClick);
  render();
  return () => { tab.pane.removeEventListener('click', onClick); tab.remove?.(); };
}
