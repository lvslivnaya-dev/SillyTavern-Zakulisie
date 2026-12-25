/**
 * A small pill at the bottom right of the screen: how many tokens Zakulisie adds to a request and how many the last
 * whole request had. Click → the settings page «Что получает модель» with every block.
 *
 * deps: { mine() → tokens of Zakulisie's blocks now, budget() → its limit, count(text) → Promise<number> (the tavern's
 *         tokenizer), onOpen() }. The pill lives in SillyTavern's DOM; text is set with textContent only.
 */
const ID = 'ku-tokens';

const short = value => {
  const number = Math.round(Number(value) || 0);
  return number >= 10000 ? `${(number / 1000).toFixed(number >= 100000 ? 0 : 1).replace('.0', '')}k` : number.toLocaleString('ru-RU');
};

/** The words of a request, whatever its shape (a string, chat messages, parts of messages). */
export function requestText(request) {
  if (typeof request === 'string') return request;
  if (!Array.isArray(request)) return '';
  return request.map(message => {
    if (typeof message === 'string') return message;
    const content = message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map(part => (typeof part === 'string' ? part : String(part?.text ?? ''))).join('\n');
    return '';
  }).join('\n');
}

export function mountTokenMeter({ mine, budget, count, onOpen }) {
  let whole = 0;
  let lastCounted = 0;

  /** «Закулисье 3 420 · запрос 18,2k» — for the button under the dock. */
  function line() {
    try {
      const added = Math.round(Number(mine?.()) || 0);
      return `Закулисье ${short(added)}${whole ? ` · запрос ${short(whole)}` : ''}`;
    } catch { return ''; }
  }

  function title() {
    const added = Math.round(Number(mine?.()) || 0);
    const limit = Math.round(Number(budget?.()) || 0);
    return [
      `Закулисье добавляет к ответу ≈ ${added.toLocaleString('ru-RU')} токенов${limit ? ` из ${limit.toLocaleString('ru-RU')} отведённых` : ''}.`,
      whole ? `Весь последний запрос целиком (карточка, пресет, история и всё остальное): ≈ ${whole.toLocaleString('ru-RU')} токенов.` : 'Весь запрос появится здесь после первого ответа.',
      'Нажми, чтобы увидеть, из чего это состоит.',
    ].join('\n');
  }

  function draw() {
    try {
      for (const element of document.querySelectorAll('.ku-dk-sent-nums')) element.textContent = line();
      for (const button of document.querySelectorAll('.ku-dk-sent')) button.title = title();
    } catch (error) { console.warn('[Zakulisie] The token numbers were not drawn.', error); }
  }

  return {
    draw, line, title,
    /** A request has just gone out: count it in the background, then show it. */
    async sent(request) {
      try {
        const text = requestText(request);
        if (!text) return;
        const stamp = ++lastCounted;
        const tokens = await count(text);
        if (stamp !== lastCounted || !(tokens > 0)) return;
        whole = tokens;
        draw();
      } catch (error) { console.warn('[Zakulisie] The request was not counted.', error); }
    },
    /** The chat was changed: the last request belonged to the other chat. */
    reset() { lastCounted += 1; whole = 0; draw(); },
    remove() {},
  };
}
