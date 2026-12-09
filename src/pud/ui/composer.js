/**
 * Поле ввода по макету Ани: слева полароид текущей персоны (фото, наклейка, имя), а кнопка телефона
 * переезжает из ряда у поля в «пузырёк с точками» над его правым краем. Остальную раскладку делает style/pud.css.
 */
import { report } from '../core/guard.js';
import { personaApi } from '../integration/personas-api.js';

export const CARD_ID = 'pud-mecard';
const PHONE_ID = 'ku-phone-button';
const EVENTS = ['CHAT_CHANGED', 'PERSONA_CHANGED', 'PERSONA_UPDATED', 'PERSONA_RENAMED', 'SETTINGS_UPDATED'];

/**
 * @param {Document} doc
 * @param {{ context: any, bridge?: any, api?: typeof personaApi }} deps
 */
export function startComposer(doc, { context, bridge = null, api = personaApi }) {
  const form = doc.getElementById('send_form');
  const row = doc.getElementById('nonQRFormItems');
  if (!form || !row) return () => {};
  const view = doc.defaultView;
  const live = () => globalThis.SillyTavern?.getContext?.() ?? context;

  const card = doc.createElement('button');
  card.type = 'button';
  card.id = CARD_ID;
  card.hidden = true;
  card.innerHTML = '<span class="pud-mecard-tape" aria-hidden="true"></span><img alt="" draggable="false"><span class="pud-mecard-name"></span>';
  row.prepend(card);
  const image = card.querySelector('img');
  const name = card.querySelector('.pud-mecard-name');
  image.addEventListener('error', () => { image.style.visibility = 'hidden'; });
  card.addEventListener('click', () => {
    try { bridge?.openWorldPersonas?.(); } catch (error) { report('персоны энциклопедии с поля ввода', error); }
  });

  let alive = true;
  let timer = 0;
  const paint = async () => {
    try {
      await api.ready();
      const avatar = api.current();
      if (!alive) return;
      card.hidden = !avatar;
      form.classList.toggle('pud-has-mecard', Boolean(avatar));
      if (!avatar) return;
      const url = api.imageUrl(avatar);
      if (image.getAttribute('src') !== url) { image.style.visibility = ''; image.setAttribute('src', url); }
      name.textContent = live().name1 ?? '';
      card.title = `Ты сейчас: ${name.textContent}. Нажми, чтобы сменить персону`;
    } catch (error) { report('карточка персоны у поля ввода', error); }
  };
  // таверна сообщает о смене персоны раньше, чем меняет имя: рисуем чуть позже
  const later = () => { view.clearTimeout(timer); timer = view.setTimeout(paint, 150); };
  const { eventSource: events, eventTypes: types = {} } = context;
  const listened = EVENTS.map(key => types[key]).filter(Boolean);
  for (const type of listened) events?.on?.(type, later);
  paint();

  // телефон Кулисы вешают сами и могут повесить позже нас: ждём и переносим
  let phone = null;
  let home = null;
  const movePhone = () => {
    const found = doc.getElementById(PHONE_ID);
    if (!found || found.parentElement === form) return;
    phone = found;
    home = found.parentElement;
    found.classList.remove('fa-solid', 'fa-mobile-screen');
    if (!found.querySelector('i')) found.innerHTML = '<i></i><i></i><i></i>';
    form.append(found);
  };
  movePhone();
  const observer = new view.MutationObserver(movePhone);
  observer.observe(row, { childList: true, subtree: true });

  return () => {
    alive = false;
    view.clearTimeout(timer);
    observer.disconnect();
    for (const type of listened) events?.removeListener?.(type, later);
    card.remove();
    form.classList.remove('pud-has-mecard');
    if (phone?.isConnected && home) {
      phone.replaceChildren();
      phone.classList.add('fa-solid', 'fa-mobile-screen');
      home.append(phone);
    }
  };
}
