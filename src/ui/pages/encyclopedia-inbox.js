/**
 * «Входящие от ИИ» in the window of the encyclopedia: the changes an AI offers for cards that are already there (the new cards are in
 * already), «now» beside «offered», and the person takes what is right. Nothing is shown when nothing waits.
 */
import { button, element } from '../helpers.js';

export function createInboxPanel({ ctx, exchange, attempt, setStatus }) {
  const s = { open: false, off: new Set() };
  const label = change => (change.kind === 'section' ? `Раздел «${change.title}»` : change.kind === 'section-add' ? `Новый раздел «${change.title}»`
    : change.kind === 'section-rule' ? `Когда уходит: «${change.title}»` : change.title);

  function decide(take) {
    const api = exchange();
    const items = api.pending;
    const ids = new Set(take ? items.flatMap(item => item.changes.map(change => change.id)).filter(id => !s.off.has(id)) : []);
    attempt(async () => {
      const result = await api.decide(ids, items);
      s.open = false;
      s.off.clear();
      ctx.render();
      const bad = result.failed.length ? `. Не вышло: ${result.failed.map(item => `${item.name} (${item.title}): ${item.reason}`).join('; ')}` : '';
      setStatus(take ? `Принято изменений: ${result.applied}${bad}` : 'Изменения отклонены', Boolean(result.failed.length));
    });
  }

  function render() {
    const api = exchange();
    if (!api || (!api.pending.length && !api.problems.length)) return null;
    const items = api.pending;
    const box = element('div', { className: 'card ke-inbox' });
    if (api.problems.length) {
      box.append(element('p', { className: 'muted ku-small keep', text: `От ИИ не взято: ${api.problems.map(item => `${item.path} (${item.reason})`).join('; ')}` }),
        button('Понятно', 'btn small', () => { api.clearProblems(); ctx.render(); }));
    }
    if (!items.length) return box;
    box.append(element('div', { className: 'ku-row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, [
      element('strong', { text: `📥 ИИ предлагает изменить карточки: ${items.length}` }),
      button(s.open ? 'Свернуть' : 'Посмотреть', 'btn small primary', () => { s.open = !s.open; ctx.render(); }),
    ]));
    if (!s.open) return box;
    const column = (head, text) => element('div', { className: 'ke-diffcol' }, [element('div', { className: 'ke-difflab', text: head }), element('div', { className: 'ke-difftext', text: text || '—' })]);
    for (const item of items) {
      box.append(element('details', { className: 'ke-syncitem', open: items.length <= 3 }, [
        element('summary', {}, [element('b', { text: item.name }), element('span', { className: 'muted ku-small', text: ` · ${item.world} · ${item.kind === 'passport' ? 'паспорт' : item.kind === 'card' ? (item.persona ? 'персона' : 'персонаж') : 'запись'} · изменений: ${item.changes.length}` })]),
        ...item.changes.map(change => {
          const tick = element('input', { type: 'checkbox', checked: !s.off.has(change.id), 'aria-label': `${item.name}: ${label(change)}` });
          tick.addEventListener('change', () => { if (tick.checked) s.off.delete(change.id); else s.off.add(change.id); });
          return element('div', { className: 'ke-syncchange' }, [
            element('label', { className: 'ke-narrator' }, [tick, element('b', { text: label(change) })]),
            element('div', { className: 'ke-diffrow' }, [column('Сейчас в Закулисье', change.before), column('Предлагает ИИ', change.after)]),
          ]);
        }),
      ]));
    }
    box.append(element('div', { className: 'ku-row', style: { gap: '8px' } }, [
      button('Принять отмеченное', 'btn primary', () => decide(true)),
      button('Отклонить всё', 'btn', () => decide(false)),
    ]));
    return box;
  }

  return { render };
}
