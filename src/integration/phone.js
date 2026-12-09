/**
 * «Телефон»: the phone window inside the posts (core/phone.js keeps the correspondence in the chat itself).
 * The window takes the place of a <phone> block of a post, or stands under the post a message was typed under; the user
 * texts right in it, the other side is answered by a model.
 *
 * Lives in SillyTavern's DOM (styled by style.css with theme variables only); all text is set with textContent.
 *
 * deps: getContext, enabled(), people(), contacts() → [{ name, image }], config() → { format, profileId },
 *       setConfig(patch), profiles() → [{ id, name }], time(), request({ thread, wait, auto }) → messages for the model,
 *       generate(messages) → text, changed() (the prompt must be rebuilt), talked() (the other side has answered or failed to),
 *       removed(ids) (messages were taken away),
 *       isGenerating(), log(text, error), warn(text)
 */
import { PHONE_EXTRA, findPerson, hasPhone, parseReplies, parseScene, readPhone, readPhoneExtra, splitPhoneBlocks, threadOfChoice } from '../core/phone.js';

const BUTTON_ID = 'ku-phone-button';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(className, text, title, onClick) {
  const element = node('button', className, text);
  element.type = 'button';
  element.title = title;
  element.setAttribute('aria-label', title);
  element.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); onClick(); });
  return element;
}

export function mountPhone(deps) {
  const busy = new Set();
  const drafts = new Map();
  /** The «who do I write to» window: it stands under the last post until a chat is opened. */
  let picker = null;
  let settingsOpen = '';
  let queued = false;
  let mounted = true;
  let wanted = ''; // the chat whose input gets the focus after the next drawing

  const context = () => deps.getContext();
  const personaName = () => context().name1 || 'Я';
  const read = () => readPhone(context().chat, { people: deps.people(), personaName: personaName() });
  const lastIndex = () => (context().chat ?? []).findLastIndex(message => message && !message.is_system);
  const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const fail = (text, error) => { deps.log?.(text, error); deps.warn?.(`${text}${error?.message ? `: ${error.message}` : ''}`); };

  /** Changes what a post keeps of the phone; the current swipe gets the same, then the chat is saved. */
  async function write(message, change) {
    const next = change(readPhoneExtra(message));
    message.extra ??= {};
    if (next.messages.length || next.open.length) message.extra[PHONE_EXTRA] = next;
    else delete message.extra[PHONE_EXTRA];
    const swipe = message.swipe_info?.[message.swipe_id];
    if (swipe) {
      swipe.extra ??= {};
      if (message.extra[PHONE_EXTRA]) swipe.extra[PHONE_EXTRA] = structuredClone(message.extra[PHONE_EXTRA]);
      else delete swipe.extra[PHONE_EXTRA];
    }
    deps.changed?.();
    schedule();
    try { await context().saveChat?.(); }
    catch (error) { fail('Переписка не сохранилась', error); }
  }

  const threadCard = thread => ({ key: thread.key, title: thread.title, members: [...thread.members] });

  async function open(thread) {
    const index = lastIndex();
    if (index < 0) { deps.warn?.('Сначала открой чат: переписке нужен хотя бы один пост.'); return; }
    picker = null;
    wanted = thread.key;
    const message = context().chat[index];
    await write(message, extra => ({ ...extra, open: [...extra.open.filter(item => item.key !== thread.key), threadCard(thread)] }));
  }

  /**
   * The other side answers, or writes first (`wait`: with the parallel scene of how they came to it). `auto`: nobody asked,
   * they may decide not to. `start`: a chat with no window yet. The answer goes to the post the talk was at when asked.
   */
  async function answer(key, { wait = false, auto = false, start = null } = {}) {
    if (busy.has(key)) return false;
    const ctx = context();
    const thread = read().threads.get(key) ?? start;
    const index = lastIndex();
    if (!thread || index < 0) return false;
    if (!thread.members.length) { deps.warn?.('В этом чате некому отвечать: открой переписку заново и выбери собеседников.'); return; }
    const message = ctx.chat[index];
    const place = { chat: ctx.getCurrentChatId?.(), swipe: message.swipe_id };
    busy.add(key);
    schedule();
    try {
      const raw = await deps.generate(deps.request({ thread, wait, auto }));
      const first = wait ? parseScene(raw) : null;
      if (auto && first?.pass) return false;
      const replies = parseReplies(first ? first.rest : raw, { thread, personaName: personaName(), people: deps.people() });
      if (!replies.length) throw new Error('модель не прислала ни одного сообщения');
      const now = context();
      if (now.getCurrentChatId?.() !== place.chat || !now.chat.includes(message) || message.swipe_id !== place.swipe) {
        deps.warn?.('Ответ пришёл, когда чат или свайп уже сменились, и не записан.');
        return false;
      }
      const time = deps.time?.() ?? '';
      await write(message, extra => ({ ...extra, messages: [...extra.messages, ...replies.map((reply, number) => ({ ...threadCard(thread), id: newId(), from: reply.from, text: reply.text, time, mine: false, ...(!number && first?.scene ? { scene: first.scene } : {}) }))] }));
      return true;
    } catch (error) {
      fail('Ответ в переписке не получен', error);
      return false;
    } finally {
      busy.delete(key);
      schedule();
      deps.talked?.();
    }
  }

  async function send(key, text) {
    const said = String(text ?? '').trim();
    const thread = read().threads.get(key);
    const index = lastIndex();
    if (!said || !thread || index < 0 || busy.has(key)) return;
    drafts.delete(key);
    wanted = key;
    const message = context().chat[index];
    await write(message, extra => ({ ...extra, messages: [...extra.messages, { ...threadCard(thread), id: newId(), from: personaName(), text: said, time: deps.time?.() ?? '', mine: true }] }));
    await answer(key);
  }

  /** Takes a message typed in the window (or an answer to it) away. */
  async function remove(entry) {
    const message = context().chat[entry.at];
    if (!message) return;
    await write(message, extra => {
      const place = extra.messages.findIndex(item => item.id === entry.id);
      const gone = extra.messages[place];
      const messages = extra.messages.filter(item => item.id !== entry.id);
      // the parallel scene stays with what is left of the batch it came with
      const heir = messages[place];
      if (gone?.scene && heir && heir.key === gone.key && !heir.mine && !heir.scene) messages[place] = { ...heir, scene: gone.scene };
      // the window stays where it was, even when its last message is taken away
      const stays = gone && !messages.some(item => item.key === gone.key) && !extra.open.some(item => item.key === gone.key);
      return { messages, open: stays ? [...extra.open, threadCard(gone)] : extra.open };
    });
    deps.removed?.([entry.id]);
  }

  /** A parallel scene goes together with the messages it came with: up to the next scene or a message of the user's. */
  async function removeBatch(first) {
    const message = context().chat[first.at];
    if (!message) return;
    let gone = [];
    await write(message, extra => {
      const start = extra.messages.findIndex(item => item.id === first.id);
      if (start < 0) return extra;
      const key = extra.messages[start].key;
      gone = [first.id];
      for (const item of extra.messages.slice(start + 1)) {
        if (item.key !== key) continue;
        if (item.mine || item.scene) break;
        gone.push(item.id);
      }
      const messages = extra.messages.filter(item => !gone.includes(item.id));
      // an emptied window does not stay behind
      const open = messages.some(item => item.key === key) ? extra.open : extra.open.filter(item => item.key !== key);
      return { messages, open };
    });
    if (gone.length) deps.removed?.(gone);
  }

  /** «Ответить заново»: the latest answers in the chat go, and the other side answers again. */
  async function again(key) {
    const thread = read().threads.get(key);
    if (!thread || busy.has(key)) return;
    const doomed = [];
    for (let at = thread.entries.length - 1; at >= 0; at -= 1) {
      const entry = thread.entries[at];
      if (entry.source !== 'app' || entry.mine) break;
      doomed.push(entry);
    }
    // an answer to nothing of the user's: they wrote first, and do so again, scene and all
    const wait = doomed.length > 0 && (doomed.some(entry => entry.scene) || !thread.entries.at(-doomed.length - 1)?.mine);
    for (const entry of doomed) await remove(entry);
    await answer(key, { wait });
  }

  const close = (index, key) => write(context().chat[index], extra => ({ ...extra, open: extra.open.filter(item => item.key !== key) }));

  // ── drawing ──
  function face(name, people) {
    const person = findPerson(people, name);
    const holder = node('span', 'ku-phone-face', String(name ?? '?').trim().charAt(0).toLocaleUpperCase('ru-RU') || '?');
    if (person?.image) {
      const picture = document.createElement('img');
      picture.alt = '';
      picture.src = person.image;
      picture.addEventListener('error', () => picture.remove());
      holder.append(picture);
    }
    holder.title = String(name ?? '');
    return holder;
  }

  function settingsPanel() {
    const panel = node('div', 'ku-phone-settings');
    const config = deps.config();
    const who = node('label', 'ku-phone-setting');
    const select = node('select', 'text_pole');
    for (const [value, label] of [['', 'Как остальные задачи Закулисья'], ['main', 'Основная модель чата'], ...(deps.profiles?.() ?? []).map(item => [item.id, `Профиль: ${item.name}`])]) {
      const option = node('option', null, label);
      option.value = value;
      select.append(option);
    }
    select.value = config.profileId ?? '';
    select.addEventListener('change', () => deps.setConfig({ profileId: select.value }));
    who.append(node('span', null, 'Кто отвечает в переписке'), select);
    const format = node('label', 'ku-phone-check');
    const box = node('input');
    box.type = 'checkbox';
    box.checked = config.format !== false;
    box.addEventListener('change', () => deps.setConfig({ format: box.checked }));
    format.append(box, node('span', null, 'Переписка из постов тоже в этом окне (модели уходит правило оформления)'));
    const away = node('label', 'ku-phone-setting');
    const every = node('input', 'text_pole');
    every.type = 'number';
    every.min = '0';
    every.max = '99';
    every.value = String(config.every ?? 6);
    every.addEventListener('change', () => deps.setConfig({ every: Math.max(0, Math.min(99, Math.round(Number(every.value)) || 0)) }));
    away.append(node('span', null, 'Герои не со сцены, которым ты уже писала в этом чате, пишут сами, с короткой сценой о том, как до этого дошло: не чаще раза в столько ответов (0 — никогда). Каждый раз это запрос к модели'), every);
    panel.append(who, format, away);
    return panel;
  }

  function header(title, members, people, key, extraButton) {
    const head = node('div', 'ku-phone-head');
    const faces = node('div', 'ku-phone-faces');
    for (const name of members.slice(0, 4)) faces.append(face(name, people));
    const words = node('div', 'ku-phone-title');
    words.append(node('b', null, title));
    if (members.length > 1) words.append(node('small', null, members.join(', ')));
    head.append(faces, words, button('ku-phone-tool', '⚙', 'Настройки телефона', () => { settingsOpen = settingsOpen === key ? '' : key; schedule(); }));
    if (extraButton) head.append(extraButton);
    return head;
  }

  /** Warnings about bad weather, as a notice of the phone. */
  function notices() {
    let list = [];
    try { list = deps.alerts?.() ?? []; } catch (error) { deps.log?.('Предупреждения о погоде не прочитались', error); }
    return list.map(item => node('p', 'ku-phone-alert', `⚠ ${item.when === 'today' ? 'Сегодня' : 'Завтра'}: ${item.title.toLowerCase()}. ${item.advice}`));
  }

  function windowOf(thread, index, latest, people) {
    const box = node('div', 'ku-phone');
    box.dataset.key = thread.key;
    const entries = thread.entries.filter(entry => entry.at <= index);
    const closeButton = entries.some(entry => entry.at === index) ? null : button('ku-phone-tool', '×', 'Убрать это окно из поста', () => close(index, thread.key));
    box.append(header(thread.title, thread.members, people, `${thread.key}@${index}`, closeButton));
    if (settingsOpen === `${thread.key}@${index}`) box.append(settingsPanel());
    if (latest) box.append(...notices());
    const list = node('div', 'ku-phone-list');
    const group = thread.members.length > 1;
    for (const entry of entries) {
      const row = node('div', `ku-phone-row${entry.mine ? ' mine' : ''}`);
      if (!entry.mine && group) row.append(face(entry.from, people));
      const bubble = node('div', 'ku-phone-bubble');
      if (!entry.mine && group) bubble.append(node('b', 'ku-phone-from', entry.from));
      bubble.append(node('span', 'ku-phone-text', entry.text));
      if (entry.time) bubble.append(node('small', 'ku-phone-time', entry.time));
      row.append(bubble);
      if (entry.source === 'app') row.append(button('ku-phone-del', '×', 'Удалить это сообщение', () => remove(entry)));
      list.append(row);
    }
    if (!entries.length) list.append(node('p', 'ku-phone-empty', 'Сообщений пока нет. Напиши первой строкой ниже или попроси написать собеседника.'));
    if (busy.has(thread.key) && latest) list.append(node('p', 'ku-phone-typing', 'печатает…'));
    box.append(list);
    if (!latest) {
      box.append(node('p', 'ku-phone-more', 'Переписка продолжается ниже'));
      return box;
    }
    const tools = node('div', 'ku-phone-actions');
    const wait = button('ku-phone-chip', 'Пусть напишут', 'Собеседник напишет сам, без твоего сообщения', () => answer(thread.key, { wait: true }));
    wait.disabled = busy.has(thread.key);
    tools.append(wait);
    const tail = entries.at(-1);
    if (tail && tail.source === 'app' && !tail.mine) {
      const redo = button('ku-phone-chip', 'Ответить заново', 'Убрать последний ответ и получить другой', () => again(thread.key));
      redo.disabled = busy.has(thread.key);
      tools.append(redo);
    }
    const foot = node('div', 'ku-phone-foot');
    const input = node('textarea', 'ku-phone-input');
    input.rows = 1;
    input.maxLength = 1000;
    input.placeholder = 'Сообщение…';
    input.value = drafts.get(thread.key) ?? '';
    input.addEventListener('input', () => drafts.set(thread.key, input.value));
    input.addEventListener('keydown', event => {
      event.stopPropagation(); // the arrows and Enter of the tavern must not act on the chat from here
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(thread.key, input.value); }
    });
    const go = button('ku-phone-send', '↑', 'Отправить', () => send(thread.key, input.value));
    go.disabled = busy.has(thread.key);
    foot.append(input, go);
    box.append(tools, foot);
    return box;
  }

  function pickerWindow(phone, people) {
    const box = node('div', 'ku-phone ku-phone-picker');
    const closeButton = button('ku-phone-tool', '×', 'Закрыть', () => { picker = null; schedule(); });
    box.append(header('Телефон', [], people, 'picker', closeButton));
    if (settingsOpen === 'picker') box.append(settingsPanel());
    box.append(...notices());
    const body = node('div', 'ku-phone-list');
    if (phone.threads.size) {
      body.append(node('b', 'ku-phone-cap', 'Переписки этого чата'));
      for (const thread of [...phone.threads.values()].sort((left, right) => right.last - left.last)) {
        body.append(button('ku-phone-contact', thread.title, `Открыть переписку «${thread.title}»`, () => open(thread)));
      }
    }
    body.append(node('b', 'ku-phone-cap', 'Новая переписка: один собеседник или несколько'));
    const contacts = deps.contacts();
    for (const contact of contacts) {
      const row = node('label', 'ku-phone-contact');
      const box2 = node('input');
      box2.type = 'checkbox';
      box2.checked = picker.picked.has(contact.name);
      box2.addEventListener('change', () => { if (box2.checked) picker.picked.add(contact.name); else picker.picked.delete(contact.name); schedule(); });
      row.append(box2, face(contact.name, people), node('span', null, contact.name));
      body.append(row);
    }
    if (!contacts.length) body.append(node('p', 'ku-phone-empty', 'Собеседников пока нет: включи карточки персонажей в этом чате.'));
    box.append(body);
    const foot = node('div', 'ku-phone-foot');
    const title = node('input', 'ku-phone-input');
    title.placeholder = 'Название группы (можно не писать)';
    title.maxLength = 80;
    title.value = picker.title;
    title.hidden = picker.picked.size < 2;
    title.addEventListener('input', () => { picker.title = title.value; });
    title.addEventListener('keydown', event => event.stopPropagation());
    const start = button('ku-phone-chip', 'Открыть чат', 'Открыть переписку с отмеченными', () => {
      const thread = threadOfChoice([...picker.picked], picker.picked.size > 1 ? picker.title : '', { people });
      if (thread) open(thread);
    });
    start.disabled = !picker.picked.size;
    foot.append(title, start);
    box.append(foot);
    return box;
  }

  /** The window of a post, with the parallel scenes of its messages above it. */
  function withScenes(box, thread, index) {
    const scenes = thread.entries.filter(entry => entry.at === index && entry.scene);
    if (!scenes.length) return box;
    const together = document.createDocumentFragment();
    for (const entry of scenes) {
      const scene = node('div', 'ku-phone-scene');
      const head = node('div', 'ku-phone-scene-head');
      head.append(node('b', 'ku-phone-scene-cap', `🎬 Тем временем · ${entry.from}`),
        button('ku-phone-del ku-phone-scene-del', '× убрать', 'Удалить эту сцену вместе с сообщениями после неё', () => removeBatch(entry)));
      scene.append(head);
      for (const paragraph of entry.scene.split(/\n+/)) scene.append(node('p', null, paragraph));
      together.append(scene);
    }
    together.append(box);
    return together;
  }

  function messageHtml(message, index, text) {
    return context().messageFormatting(text, message.name, message.is_system, message.is_user, index, {}, false);
  }

  /** Puts the windows into one post, or takes them away when the post has none any more. */
  function drawPost(element, index, shown, phone, people) {
    const holder = element.querySelector('.mes_text');
    const message = context().chat?.[index];
    if (!holder || !message || holder.querySelector('textarea:not(.ku-phone-input)')) return; // being edited
    const text = String(message.extra?.display_text ?? message.mes ?? '');
    const picking = picker && picker.index === index;
    if (!shown?.length && !picking) {
      if (holder.dataset.kuPhone) { delete holder.dataset.kuPhone; holder.innerHTML = messageHtml(message, index, text); }
      return;
    }
    const items = (shown ?? []).map(item => {
      const thread = phone.threads.get(item.key);
      return { ...item, thread, latest: thread.last === index };
    });
    const signature = JSON.stringify([text, settingsOpen, deps.config(), picking ? [[...picker.picked], deps.contacts(), [...phone.threads.keys()]] : 0,
      items.map(item => [item.key, item.latest, busy.has(item.key), item.thread.title, item.thread.members, item.thread.entries.filter(entry => entry.at <= index).map(entry => [entry.id, entry.text, entry.scene ?? '']), item.thread.members.map(name => findPerson(people, name)?.image ?? '')])]);
    const count = items.length + (picking ? 1 : 0);
    if (holder.dataset.kuPhone === signature && holder.querySelectorAll('.ku-phone').length === count) return;
    const focused = document.activeElement?.closest?.('.ku-phone')?.dataset.key ?? '';
    const { marked, blocks } = splitPhoneBlocks(text);
    holder.innerHTML = marked.trim() ? messageHtml(message, index, marked) : '';
    holder.dataset.kuPhone = signature;
    const placed = new Set();
    const walker = document.createTreeWalker(holder, 4 /* text nodes */);
    const spots = [];
    for (let found = walker.nextNode(); found; found = walker.nextNode()) if (/⟦zkphone:\d+⟧/.test(found.textContent)) spots.push(found);
    for (const spot of spots) {
      const number = Number(/⟦zkphone:(\d+)⟧/.exec(spot.textContent)[1]);
      const item = blocks[number] ? items.find(found => found.block === number) : null;
      const target = spot.parentElement !== holder && spot.parentElement?.textContent.trim() === spot.textContent.trim() ? spot.parentElement : spot;
      spot.textContent = spot.textContent.replace(/⟦zkphone:\d+⟧/, '');
      if (!item) { if (!target.textContent.trim()) target.remove(); continue; }
      placed.add(item.key);
      const box = withScenes(windowOf(item.thread, index, item.latest, people), item.thread, index);
      if (target.textContent.trim()) target.after(box); else target.replaceWith(box);
    }
    for (const item of items) if (!placed.has(item.key)) holder.append(withScenes(windowOf(item.thread, index, item.latest, people), item.thread, index));
    if (picking) holder.append(pickerWindow(phone, people));
    const focusKey = wanted || focused;
    if (focusKey) {
      const input = [...holder.querySelectorAll('.ku-phone')].find(box => box.dataset.key === focusKey)?.querySelector('textarea.ku-phone-input');
      if (input) {
        input.focus({ preventScroll: !wanted });
        input.setSelectionRange(input.value.length, input.value.length);
        wanted = '';
      }
    }
    for (const list of holder.querySelectorAll('.ku-phone:not(.ku-phone-picker) .ku-phone-list')) list.scrollTop = list.scrollHeight;
  }

  function draw() {
    const chat = document.getElementById('chat');
    if (!chat) return;
    const on = deps.enabled();
    // this runs on every change of the chat, so a chat without correspondence costs one look
    const used = on && (picker || hasPhone(context().chat));
    const people = used ? deps.people() : [];
    const phone = used ? read() : { threads: new Map(), windows: new Map() };
    if (!on) picker = null;
    const writing = deps.isGenerating?.() ? (context().chat?.length ?? 0) - 1 : -1;
    for (const element of chat.querySelectorAll('.mes[mesid]')) {
      const index = Number(element.getAttribute('mesid'));
      if (!Number.isInteger(index) || index === writing) continue;
      drawPost(element, index, phone.windows.get(index), phone, people);
    }
    const opener = document.getElementById(BUTTON_ID);
    if (opener) opener.hidden = !on;
  }

  function schedule() {
    if (queued || !mounted) return;
    queued = true;
    (globalThis.requestAnimationFrame ?? (fn => setTimeout(fn, 16)))(() => {
      queued = false;
      if (!mounted) return;
      try { draw(); }
      catch (error) { deps.log?.('Телефон не нарисовался', error); }
    });
  }

  /** The button beside the input line: «write to someone». */
  function togglePicker() {
    const index = lastIndex();
    if (index < 0) { deps.warn?.('Сначала открой чат: переписке нужен хотя бы один пост.'); return; }
    picker = picker ? null : { index, picked: new Set(), title: '' };
    draw();
    if (picker) document.querySelector('.ku-phone-picker')?.scrollIntoView?.({ block: 'nearest' });
  }

  const bar = document.getElementById('leftSendForm');
  if (bar) {
    document.getElementById(BUTTON_ID)?.remove();
    const opener = node('div', 'fa-solid fa-mobile-screen interactable');
    opener.id = BUTTON_ID;
    opener.tabIndex = 0;
    opener.title = 'Телефон: переписка с персонажами';
    opener.setAttribute('role', 'button');
    opener.setAttribute('aria-label', opener.title);
    opener.addEventListener('click', togglePicker);
    opener.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); togglePicker(); } });
    bar.append(opener);
  }

  const chat = document.getElementById('chat');
  const observer = chat && globalThis.MutationObserver ? new MutationObserver(schedule) : null;
  observer?.observe(chat, { childList: true, subtree: true });
  schedule();

  return {
    refresh: schedule,
    draw,
    togglePicker,
    open,
    send,
    answer,
    /**
     * Someone writes first by themselves (a hero away from the scene): the scene and their window appear under the last post
     * once the messages are there; nothing appears if they decide not to write.
     */
    async reachOut(name) {
      const thread = threadOfChoice([name], '', { people: deps.people() });
      if (!thread || lastIndex() < 0) return false;
      return answer(thread.key, { wait: true, auto: true, start: { ...thread, entries: [] } });
    },
    reset() { picker = null; settingsOpen = ''; wanted = ''; drafts.clear(); schedule(); },
    unmount() {
      mounted = false;
      observer?.disconnect();
      document.getElementById(BUTTON_ID)?.remove();
    },
  };
}
