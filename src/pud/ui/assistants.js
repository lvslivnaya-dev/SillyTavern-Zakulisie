/**
 * Вкладка «Сиеста» в окне настроек Закулисья: единственная помощница, с которой автор разговаривает в маленьком чате
 * (кнопка справа от строки ввода). Характер у неё один и не меняется; здесь настраиваются обращения, пол автора,
 * «карточка автора» (уходит только ей), журнал ошибок, API и общие правила. Данные идут через bridge.assistant.
 */
import { report } from '../core/guard.js';
import { assistantAvatar } from './assistant-art.js';

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/**
 * @param {Document} doc
 * @param {{ bridge?: any, shared?: any, hub?: { addTab: Function } }} deps
 */
export function startAssistants(doc, { bridge, hub }) {
  const api = bridge?.assistant;
  const tab = api ? hub?.addTab('assistants', 'Сиеста', 'chat') : null;
  if (!tab) return () => {};
  const pane = tab.pane;
  const undo = [() => tab.remove()];
  let data = api.view();

  const render = () => {
    pane.innerHTML = `
      <div class="pud-card pud-siesta-head">
        <img class="pud-asst-ava" src="${escapeHtml(assistantAvatar())}" alt="">
        <div>
          <b>Сиеста</b>
          <p class="pud-hint">Ваша единственная помощница: с ней вы разговариваете в маленьком чате (кнопка с её лицом справа от строки ввода). Она хитрая, ехидная и сентиментальная, и характер у неё один на всех. Она видит последние сообщения игры, но разговор не попадает ни в игровой чат, ни к рассказчику: рассказчику уходит только то, что вы приняли («Да») на плашке «Вывод».</p>
        </div>
      </div>
      <div class="pud-card pud-asst-api">
        <div>
          <b>Как она к вам обращается</b>
          <p class="pud-hint">Слова через запятую: она будет чередовать их, не вставляя в каждую фразу.</p>
        </div>
        <input class="text_pole" data-field="addresses" value="${escapeHtml(data.settings.addresses.join(', '))}" placeholder="например: зайка, босс, подруга" aria-label="Обращения">
      </div>
      <div class="pud-card pud-asst-api">
        <div>
          <b>Кто вы</b>
          <p class="pud-hint">От этого зависит род в её ответах: «ты сделала» или «ты сделал».</p>
        </div>
        <select class="text_pole" data-field="gender" aria-label="Ваш пол">
          <option value="f" ${data.settings.userGender === 'f' ? 'selected' : ''}>Женщина</option>
          <option value="m" ${data.settings.userGender === 'm' ? 'selected' : ''}>Мужчина</option>
          <option value="n" ${data.settings.userGender === 'n' ? 'selected' : ''}>Не указывать (без рода)</option>
        </select>
      </div>
      <div class="pud-card pud-asst-prompt">
        <div>
          <b>Карточка автора</b>
          <p class="pud-hint">Расскажите о себе: вкусы, что любите и не любите в играх, нюансы. Это читает только Сиеста, чтобы знать, с кем говорит. Рассказчику и основной модели карточка никогда не уходит.</p>
        </div>
        <textarea class="text_pole" data-field="card" rows="6" maxlength="4000" placeholder="Например: люблю медленный огонь отношений, не люблю, когда героев ломают через колено...">${escapeHtml(data.settings.authorCard)}</textarea>
      </div>
      <label class="pud-card pud-asst-api pud-opt">
        <span><b>Смотреть журнал ошибок</b><small>Когда вы пишете Сиесте о поломке (ошибка, не работает, API, подключение, оборвался пост), она читает то, что показала бы консоль F12: ошибки, сбои запросов, остановки генерации, и объясняет их простыми словами. Ключи и секреты вырезаются, журнал живёт в памяти страницы.</small></span>
        <input type="checkbox" data-field="console" ${data.settings.seeConsole !== false ? 'checked' : ''}>
      </label>
      <div class="pud-card pud-asst-api">
        <div>
          <b>Через какой API отвечает</b>
          <p class="pud-hint">«Основной» подходит, если вы переписываетесь между постами. Чтобы болтать с Сиестой, пока модель пишет пост, выберите отдельный профиль подключения (Connection Manager): у него свой запрос, и две модели не мешают друг другу.</p>
        </div>
        <select class="text_pole" data-field="profile" aria-label="API Сиесты">
          <option value="" ${data.settings.profileId === '' ? 'selected' : ''}>Как остальные запросы Закулисья (вспомогательный API, если он включён)</option>
          <option value="main" ${data.settings.profileId === 'main' ? 'selected' : ''}>Основной API чата</option>
          ${data.profiles.map(item => `<option value="${escapeHtml(item.id)}" ${data.settings.profileId === item.id ? 'selected' : ''}>Профиль: ${escapeHtml(item.name)}</option>`).join('')}
          ${data.settings.profileId && data.settings.profileId !== 'main' && !data.profiles.some(item => item.id === data.settings.profileId) ? `<option value="${escapeHtml(data.settings.profileId)}" selected>Профиль не найден</option>` : ''}
        </select>
      </div>
      <details class="pud-card pud-asst-prompt">
        <summary>Общие правила Сиесты (для тех, кто знает, что делает)</summary>
        <p class="pud-hint">Пусто значит встроенные: они стоят серым в поле. Свой текст заменяет их целиком; в конце должно остаться правило про строку «===ВЫВОД===», иначе она не сможет предлагать выводы. Характер и обращения добавляются сами.</p>
        <textarea class="text_pole" data-field="prompt" rows="8" placeholder="${escapeHtml(data.defaultPrompt)}">${escapeHtml(data.settings.prompt)}</textarea>
      </details>`;
  };

  const typing = () => { const active = doc.activeElement; return pane.contains(active) && active?.matches?.('input[type="text"], input:not([type]), textarea'); };
  const run = async (what, task) => {
    try { await task(); } catch (error) { report(`Сиеста: ${what}`, error); globalThis.toastr?.error?.(error?.message || 'Не получилось. Подробности в консоли (F12).', 'Закулисье'); }
  };

  pane.addEventListener('change', event => {
    const field = event.target.dataset?.field;
    if (field === 'console') run('журнал ошибок', () => api.saveSettings({ seeConsole: event.target.checked }));
    else if (field === 'gender') run('пол', () => api.saveSettings({ userGender: event.target.value }));
    else if (field === 'addresses') run('обращения', () => api.saveSettings({ addresses: event.target.value }));
    else if (field === 'card') run('карточка автора', () => api.saveSettings({ authorCard: event.target.value }));
    else if (field === 'profile') run('API', () => api.saveSettings({ profileId: event.target.value }));
    else if (field === 'prompt') run('правила', () => api.saveSettings({ prompt: event.target.value }));
  });

  const stop = api.subscribe(next => {
    data = next;
    // пока человек печатает в поле, вкладка не перерисовывается: она обновится после ввода
    if (!pane.hidden && !typing()) render();
  });
  undo.push(stop);
  const observer = new doc.defaultView.MutationObserver(() => { if (!pane.hidden) { data = api.view(); render(); } });
  observer.observe(pane, { attributes: true, attributeFilter: ['hidden'] });
  undo.push(() => observer.disconnect());
  render();

  return () => { for (const fn of undo.reverse()) { try { fn(); } catch (error) { report('откат Сиесты', error); } } };
}
