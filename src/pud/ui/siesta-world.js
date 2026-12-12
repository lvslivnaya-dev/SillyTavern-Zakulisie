/**
 * Вкладка «Мир» в окне Сиесты: вопрос к энциклопедии мира чата, поиск по тексту без модели и помощь в ведении мира (то, что раньше
 * делал Йормуг). Сама вкладка только рисует и собирает вопрос; запросы идут через `world` (index.js):
 *   world.ask({ question, from, to, secrets, history, progress, script, mode, task }) → { answer, used, note, posts }
 *   world.search({ query, secrets }) → { total, results: [{ id?, name, kind, world, brief, hits: [{ title, before, hit, after, secret? }], more }] }
 *   world.openCard(id), world.lastPost() → номер последнего поста (-1: постов нет), world.chatId(), world.tasks → [{ id, label, placeholder, free? }]
 *   world.secrets(), world.setSecrets(on), world.script(), world.setScript(on)
 * signal(type, state, extra) говорит Сиесте в углу окна, чем она занята (search, book, found).
 */
import { plainAnswer } from '../core/siesta-tools.js';

const el = (doc, tag, props = {}, children = []) => {
  const node = Object.assign(doc.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

const HINTS = {
  ask: 'Спроси о мире этого чата: отвечаю только по тому, что записано в энциклопедии. Укажи номера постов, если вопрос о том, что происходит в сцене.',
  find: 'Ищу по тексту энциклопедии без модели: быстро, бесплатно и без выдумок. Впиши слово или несколько (название, народ, предмет), и я покажу записи, где о нём сказано. Чтобы я ещё и объяснила, нажми «Спросить об этом».',
  help: 'Помогаю вести энциклопедию: подскажу, куда записать новое, что дописать, нет ли уже такого и где записи спорят. Только советую: сама ничего не меняю.',
};

export function createWorldPane(doc, host, { world, signal = () => {}, report = () => {}, mode: startMode = 'ask', lockMode = false }) {
  // lockMode: у каждой кнопки под Сиестой своё окно, переключатель режимов в нём не нужен
  let mode = ['ask', 'find', 'help'].includes(startMode) ? startMode : 'ask';
  let task = world.tasks?.[0]?.id ?? 'other';
  let history = [];
  let found = null;
  let busy = false;
  let pending = '';
  let status = '';
  let chat = '';

  const log = el(doc, 'div', { className: 'pud-sw-log', role: 'log' });
  const question = el(doc, 'textarea', { className: 'pud-sw-input', rows: 3, maxLength: 2000 });
  const number = hint => el(doc, 'input', { type: 'number', min: 0, step: 1, className: 'pud-sw-num', placeholder: hint });
  const from = number('с №');
  const to = number('по №');
  const postsNote = el(doc, 'small', { className: 'pud-tech' });
  const posts = el(doc, 'div', { className: 'pud-sw-posts' }, [el(doc, 'span', { textContent: 'Прочитать посты' }), from, to, postsNote]);
  const secrets = el(doc, 'input', { type: 'checkbox' });
  const script = el(doc, 'input', { type: 'checkbox' });
  const secretsRow = el(doc, 'label', { className: 'pud-sw-check', title: 'Разделы под замком, тайны и паспорт мира. Выключено — Сиеста о них не знает' }, [secrets, el(doc, 'span', { textContent: 'Рассказывать тайны' })]);
  const scriptRow = el(doc, 'label', { className: 'pud-sw-check', title: 'Записи для ответа отбирает поиск по словам, а не модель: меньше токенов и быстрее. Выключено — модель сама читает список записей и выбирает' }, [script, el(doc, 'span', { textContent: 'Искать скриптом (без лишнего запроса)' })]);
  const send = el(doc, 'button', { type: 'button', className: 'menu_button pud-sw-send' });
  const askMore = el(doc, 'button', { type: 'button', className: 'menu_button pud-sw-more', textContent: '🔎 Спросить об этом' });
  const tabs = el(doc, 'div', { className: 'pud-sw-tabs' });
  const tasks = el(doc, 'div', { className: 'pud-sw-tasks' });
  host.append(tabs, tasks, log, askMore, posts, question, el(doc, 'div', { className: 'pud-sw-foot' }, [el(doc, 'div', { className: 'pud-sw-checks' }, [secretsRow, scriptRow]), send]));

  const bubble = (kind, text, note = '') => el(doc, 'div', { className: `pud-sw-msg ${kind}` }, [el(doc, 'p', { textContent: text }), note ? el(doc, 'small', { textContent: note }) : null]);
  const current = () => world.tasks?.find(item => item.id === task) ?? world.tasks?.[0] ?? { id: 'other', label: 'Другое', placeholder: '' };
  const label = () => (mode === 'find' ? 'Найти' : mode === 'help' ? 'Помоги' : 'Спросить');

  function resultNode(item) {
    const open = item.id && world.openCard ? el(doc, 'button', { type: 'button', className: 'menu_button pud-sw-open', textContent: '↗', title: 'Открыть карточку в энциклопедии' }) : null;
    open?.addEventListener('click', () => world.openCard(item.id));
    return el(doc, 'div', { className: 'pud-sw-res' }, [
      el(doc, 'div', { className: 'pud-sw-res-head' }, [el(doc, 'b', { textContent: item.name }), el(doc, 'small', { textContent: `${item.kind} · ${item.world}` }), open]),
      item.brief ? el(doc, 'p', { className: 'pud-sw-brief', textContent: item.brief }) : null,
      ...item.hits.map(hit => el(doc, 'p', { className: 'pud-sw-hit' }, [el(doc, 'small', { textContent: `${hit.title}${hit.secret ? ' (тайна)' : ''}: ` }), hit.before, hit.hit ? el(doc, 'mark', { textContent: hit.hit }) : null, hit.after])),
      item.more ? el(doc, 'small', { className: 'pud-tech', textContent: `и ещё разделов: ${item.more}` }) : null,
    ]);
  }

  function drawLog() {
    if (mode === 'find') {
      if (!found) { log.replaceChildren(el(doc, 'p', { className: 'pud-msgr-hint', textContent: HINTS.find })); return; }
      log.replaceChildren(
        bubble('mine', found.query),
        found.results.length
          ? el(doc, 'p', { className: 'pud-tech', textContent: `Нашлось записей: ${found.total}${found.total > found.results.length ? `, показаны лучшие ${found.results.length}` : ''}` })
          : bubble('theirs', 'Ничего не нашла. Попробуй другое слово или его начало: «булав» найдёт и «булавка», и «булавки».'),
        ...found.results.map(resultNode),
      );
      log.scrollTop = 0;
      return;
    }
    log.replaceChildren(...history.flatMap(item => [bubble('mine', item.question, item.read), bubble('theirs', item.answer, item.note)]));
    if (pending) log.append(bubble('mine', pending), bubble('theirs wait', status));
    if (!history.length && !pending) log.append(el(doc, 'p', { className: 'pud-msgr-hint', textContent: HINTS[mode] }));
    log.scrollTop = log.scrollHeight;
  }

  function paint() {
    const modes = [['ask', '🔎 Спросить'], ['find', '📖 Найти'], ['help', '🛠 Помочь']];
    tabs.hidden = lockMode;
    tabs.replaceChildren(...modes.map(([id, text]) => {
      const node = el(doc, 'button', { type: 'button', className: `menu_button pud-sw-tab${id === mode ? ' on' : ''}`, textContent: text });
      node.setAttribute('aria-pressed', String(id === mode));
      node.addEventListener('click', () => { if (id !== mode) { mode = id; paint(); } });
      return node;
    }));
    tasks.hidden = mode !== 'help';
    tasks.replaceChildren(...(world.tasks ?? []).map(item => {
      const node = el(doc, 'button', { type: 'button', className: `menu_button pud-sw-task${item.id === task ? ' on' : ''}`, textContent: item.label });
      node.setAttribute('aria-pressed', String(item.id === task));
      node.addEventListener('click', () => { task = item.id; paint(); question.focus(); });
      return node;
    }));
    scriptRow.hidden = mode !== 'ask';
    posts.hidden = mode === 'find';
    askMore.hidden = !(mode === 'find' && found?.results.length);
    question.placeholder = mode === 'find' ? 'Что найти? Слово или несколько: «булавки», «свадьба север». Enter — искать' : mode === 'help' ? current().placeholder : 'О чём спросить? Enter — отправить, Shift+Enter — новая строка';
    send.textContent = busy ? 'Смотрю…' : label();
    send.disabled = busy;
    const last = world.lastPost?.() ?? -1;
    postsNote.textContent = last < 0 ? 'постов пока нет' : `последний — № ${last}; пусто — не читать`;
    drawLog();
  }

  async function submit() {
    const typed = question.value.trim();
    if (busy) return;
    if (mode === 'find') {
      if (!typed) return;
      busy = true;
      signal('zk-siesta-state', 'search', { ms: 30000 });
      paint();
      try {
        found = { query: typed, ...(await world.search({ query: typed, secrets: secrets.checked })) };
        signal('zk-siesta-state', found.results.length ? 'found' : 'search', { ms: 6000 });
      } catch (error) {
        report('Сиеста: поиск по миру', error);
        found = null;
        log.replaceChildren(bubble('theirs error', error?.message || String(error)));
        signal('zk-siesta-free', 'search');
        busy = false;
        send.disabled = false; send.textContent = label();
        return;
      }
      busy = false;
      paint();
      return;
    }
    const helping = mode === 'help';
    if (!typed && !(helping && current().free)) return;
    const text = helping ? `${current().label}${typed ? `: ${typed}` : ''}` : typed;
    const asked = chat;
    busy = true;
    pending = text;
    status = 'Листаю энциклопедию…';
    signal('zk-siesta-state', 'book', { ms: 0 });
    paint();
    try {
      const progress = line => {
        if (asked !== chat) return;
        status = line;
        const waiting = log.querySelector('.wait p');
        if (waiting) waiting.textContent = line;
      };
      const request = helping ? { mode: 'help', task: current().id } : {};
      const result = await world.ask({ question: typed, from: from.value, to: to.value, secrets: secrets.checked, history, progress, script: script.checked, ...request });
      if (asked !== chat) return;
      const read = result.posts ? `Прочитала посты № ${result.posts.from}–${result.posts.to}${result.posts.skipped ? ' (ранние не поместились)' : ''}` : '';
      const used = result.used ?? [];
      const seen = used.length > 12 ? `${used.slice(0, 12).join(', ')} и ещё ${used.length - 12}` : used.join(', ');
      const note = [used.length ? `Смотрела: ${seen}` : 'Подходящих записей не нашла', result.note].filter(Boolean).join('. ');
      history.push({ question: text, answer: plainAnswer(result.answer), read, note });
      question.value = '';
      signal('zk-siesta-state', 'found', { ms: 6000 });
    } catch (error) {
      report('Сиеста: вопрос к энциклопедии', error);
      if (asked !== chat) return;
      history.push({ question: text, answer: error?.message || String(error), read: '', note: 'ошибка' });
      signal('zk-siesta-state', 'error', { ms: 6000 });
    } finally {
      pending = '';
      busy = false;
      if (asked === chat) paint();
    }
  }

  send.addEventListener('click', submit);
  askMore.addEventListener('click', () => { mode = 'ask'; paint(); submit(); });
  question.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(); }
  });
  secrets.addEventListener('change', () => world.setSecrets?.(secrets.checked));
  script.addEventListener('change', () => world.setScript?.(script.checked));

  /** Вкладку открыли: забыть разговор о другом мире, подтянуть переключатели и номер последнего поста. */
  function show() {
    const id = String(world.chatId?.() ?? '');
    if (id !== chat) { chat = id; history = []; found = null; pending = ''; busy = false; }
    secrets.checked = Boolean(world.secrets?.());
    script.checked = world.script?.() !== false;
    paint();
  }

  /** Кнопки под Сиестой открывают вкладку сразу в нужном режиме: ask (спросить), find (поиск), help (помочь с энциклопедией). */
  function setMode(next) {
    if (lockMode || !['ask', 'find', 'help'].includes(next) || busy) return;
    mode = next;
    paint();
    question.focus();
  }

  return { show, setMode, focus: () => question.focus(), destroy: () => { host.replaceChildren(); } };
}
