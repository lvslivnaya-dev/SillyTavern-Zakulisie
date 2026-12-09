/**
 * The hint of a first chat: «Проверять ответы сами» is off from the start, so nothing is written down by itself,
 * and a newcomer would not know why. A strip above the chat says so once: switch it on, read more, or never again.
 *
 * It lives in SillyTavern's DOM (styled by style.css with theme variables only); all text is set with textContent.
 */
const HINT_ID = 'ku-auto-hint';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/** update(show) puts the strip above the chat or takes it away. The answers: onEnable, onMore, onDismiss. */
export function mountAutoHint({ onEnable, onMore, onDismiss }) {
  const remove = () => document.getElementById(HINT_ID)?.remove();
  const button = (label, press) => {
    const element = node('button', 'ku-hint-button', label);
    element.type = 'button';
    element.addEventListener('click', press);
    return element;
  };
  return {
    update(show) {
      const chat = document.getElementById('chat');
      if (!show || !chat?.parentElement) { remove(); return; }
      if (document.getElementById(HINT_ID)) return;
      const strip = node('div');
      strip.id = HINT_ID;
      strip.setAttribute('role', 'status');
      const words = node('span', 'ku-hint-text');
      words.append(
        node('b', null, '💡 Закулисье пока ничего не записывает само. '),
        '«Проверять ответы сами» выключено. Если включить, после каждого ответа оно запишет, кто рядом, который час и кто что узнал. Это ещё один запрос к модели на каждый ответ.',
      );
      const answers = node('div', 'ku-hint-answers');
      answers.append(
        button('Включить', () => { remove(); onEnable(); }),
        button('Где это настраивается', () => onMore()),
        button('Оставить выключенным', () => { remove(); onDismiss(); }),
      );
      strip.append(words, answers);
      chat.parentElement.insertBefore(strip, chat);
    },
    unmount: remove,
  };
}
