import { button, element } from '../helpers.js';

/**
 * «Энциклопедия миров» in the settings (Модули): is it sent to the model, the limit of tokens, how many last posts are looked at, and what goes now:
 * every record with its reason and weight, what did not fit, the exact text. It was a screen of the encyclopedia window; it lives here now.
 * A name in the list opens that record in the window of the encyclopedia.
 */
export function createEncyclopediaModel(ctx) {
  const enc = () => ctx.options?.encyclopedia ?? null;
  const invoke = (name, payload = {}) => ctx.facade.invoke(name, payload);
  async function attempt(run, done) {
    try { await run(); if (done) ctx.setStatus(done); } catch (error) { ctx.setStatus(error?.message || String(error), true); }
  }
  const open = entry => {
    enc()?.requestFocus?.(entry.id);
    if (ctx.options?.onOpenTab) ctx.options.onOpenTab('encyclopedia'); else ctx.setTab?.('encyclopedia');
  };

  function render() {
    const view = element('div', { className: 'ke-model' });
    const api = enc();
    if (!api) { view.append(element('p', { className: 'muted', text: 'Энциклопедия недоступна: окно не подключено к хранилищу.' })); return view; }
    if (api.status === 'idle') api.load();
    if (api.status !== 'ready') { view.append(element('p', { className: 'muted', text: api.status === 'error' ? `Энциклопедия не открылась: ${api.error}` : 'Загружаю энциклопедию…' })); return view; }
    let plan = null;
    try { plan = api.plan(); } catch (error) { console.warn('[Zakulisie] The plan of the encyclopedia could not be made.', error); }
    if (!plan) { view.append(element('p', { className: 'muted', text: 'Что уйдёт модели, пока посчитать не получилось.' })); return view; }
    const st = api.promptSettings();
    const setting = payload => attempt(async () => { await invoke('onEncyclopediaSettings', payload); ctx.render(); });
    const send = element('input', { type: 'checkbox', checked: st.send, 'aria-label': 'Отправлять энциклопедию' });
    send.addEventListener('change', () => setting({ send: send.checked }));
    const number = (label, key, value, min, max, hint) => {
      const input = element('input', { type: 'number', value: String(value), min: String(min), max: String(max), 'aria-label': label });
      input.addEventListener('change', () => setting({ [key]: Number(input.value) }));
      return element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), input, element('span', { className: 'muted ku-small', text: hint })]);
    };
    view.append(element('div', { className: 'card' }, [
      element('h3', { text: 'Что получит модель' }),
      element('p', { className: 'muted ku-small', text: 'Так записи энциклопедии уйдут с ближайшим ответом. Каждый раздел уходит только по своему правилу («когда упомянут», «когда назван», «место сцены» и так далее); в строке ниже написано, что именно сработало сейчас. «Базовая информация» уходит вместе с любым из разделов записи. Если не влезает в лимит, отбрасывается самое неважное.' }),
      element('p', { className: 'ke-warn', text: 'Убедитесь, что в этом чате включены нужные локации (их миры и сами записи): выключенные не уходят модели, и летописец о них не знает.' }),
      element('label', { className: 'ke-swrow' }, [send, 'Отправлять энциклопедию модели']),
      element('div', { className: 'ke-settings' }, [
        number('«Упомянут»: последних постов', 'recent', st.recent, 1, 40, 'сколько последних постов смотрим'),
        number('«Назван»: последних постов', 'named', st.named, 1, 20, 'для правил «когда назван» и «в пути»'),
      ]),
    ]));

    const percent = Math.min(100, Math.round((plan.tokens / Math.max(1, plan.budget)) * 100));
    const sent = plan.items.filter(item => item.status === 'sent');
    const dropped = plan.items.filter(item => item.status === 'dropped');
    const waiting = plan.items.filter(item => item.status === 'waiting' || item.status === 'skipped');
    const head = element('div', { className: 'ke-row ke-rhead' }, ['Запись', 'Раздел', 'Почему уходит', 'Вес'].map(text => element('span', { className: 'muted ku-small', text })));
    const table = (rows, empty) => (rows.length ? element('div', { className: 'ke-rows' }, [head.cloneNode(true), ...rows.map(item => {
      const row = element('div', { className: 'ke-row' }, [
        element('button', { type: 'button', className: 'ke-link', text: item.entry.name, title: 'Открыть запись' }),
        element('span', { className: 'ke-rsec', text: item.section.kind === 'essence' ? 'Базовая информация' : (item.section.title || 'Без названия') }),
        element('span', { className: 'muted ku-small ke-why', text: item.why }),
        element('span', { className: 'ke-rtok', text: `~${item.tokens} ток.` }),
      ]);
      row.querySelector('.ke-link').addEventListener('click', () => open(item.entry));
      return row;
    })]) : element('p', { className: 'muted ku-small', text: empty }));
    view.append(element('div', { className: 'card' }, [
      element('h3', { text: `Уходит: ${plan.entriesSent} записей, ${plan.sectionsSent} разделов · ${plan.tokens} из ${plan.budget} ток.` }),
      element('div', { className: 'ke-bar', role: 'img', 'aria-label': `Занято ${percent}% лимита` }, [element('i', { style: { width: `${percent}%` }, className: percent >= 100 ? 'full' : '' })]),
      element('p', { className: 'muted ku-small', text: `В чате включено записей: ${plan.activeCount}. Сцене сейчас не нужны: ${plan.idle}.${plan.notNarrated ? ` Не для этого нарратора: ${plan.notNarrated}.` : ''}${plan.worldsOn ? '' : ' Ни один мир не включён в этом чате.'}` }),
      ...(plan.trip ? [element('p', { className: 'ke-tripnow', text: `🧭 Герои в пути: короткий абзац про дорогу уходит вместе с записями (~${plan.trip.tokens} ток.).` })] : []),
      ...(plan.city ? [element('p', { className: 'ke-tripnow', text: `🏙 Город: улицы и время в пути между местами уходят вместе с записями (~${plan.city.tokens} ток.).` })] : []),
      table(sent, 'Сейчас ничего не уходит: в последних постах не названо ни одной записи, место сцены не совпало ни с одной, правил «всегда» нет.'),
    ]));
    if (dropped.length) view.append(element('div', { className: 'card' }, [element('h3', { text: `Не влезло в лимит: ${dropped.length}` }), table(dropped, '')]));
    if (waiting.length) view.append(element('details', { className: 'card' }, [element('summary', { text: `Записи в сцене, у которых эти разделы ждут своего правила: ${waiting.length}` }), table(waiting, '')]));
    view.append(element('details', { className: 'card' }, [element('summary', { text: 'Точный текст, который получит модель' }), element('pre', { className: 'ke-pre', text: plan.block || '(пусто)' })]));
    if (plan.dropped) {
      view.append(element('p', { className: 'ke-warn', text: `Не всё влезло: модели не уйдёт разделов — ${plan.dropped}.` }), button('Поднять лимит', 'btn small', () => setting({ tokens: plan.suggest }), `Лимит станет ${plan.suggest}`));
    }
    return view;
  }

  return { render };
}
