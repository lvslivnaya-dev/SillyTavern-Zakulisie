/**
 * «Паспорт мира»: one window for what the world is (the passport and, below it, the AU of encyclopedia-au.js) and for where its making has
 * stopped: the plan by stages, the queue of what is to be made, the recent changes. Nothing of it goes to the narrator of a chat.
 *
 * deps: { ctx, enc(), attempt, setStatus, au (the pane of the AU) }
 */
import { button, element } from '../helpers.js';
import { DEPTHS, NOTE_PARTS, PART_LABELS, PASSPORT_LIMITS, STAGES, STATUSES, nextStep, openQueue, stageStatus, statusOf } from '../../core/world-passport.js';
import { updateWorld } from '../../core/worlds.js';

export function createWorldPassportPane({ ctx, enc, attempt, setStatus, au }) {
  const open = new Set();

  function render(world) {
    const passport = world.passport ?? {};
    const data = enc().data;
    const entries = data.entries.filter(entry => entry.worldId === world.id && !entry.archived);
    const people = (ctx.snapshot.locationLibrary?.characters ?? []).filter(card => card.worldId === world.id);
    /** The passport is taken fresh from the data: a text typed a moment ago must not be overwritten by an older copy. */
    const change = (edit, { redraw = true, done = '' } = {}) => attempt(async () => {
      enc().apply(current => updateWorld(current, world.id, { passport: edit(current.worlds.find(item => item.id === world.id).passport ?? {}) }), { silent: !redraw });
      if (redraw) ctx.render();
      if (done) setStatus(done);
    });
    const labelled = (label, control) => element('label', { className: 'ke-field' }, [element('span', { className: 'ke-lbl', text: label }), control]);
    const select = (label, options, value, onPick) => {
      const node = element('select', { 'aria-label': label }, Object.entries(options).map(([id, text]) => element('option', { value: id, text, selected: id === value })));
      node.addEventListener('change', () => onPick(node.value));
      return node;
    };

    const about = element('textarea', { rows: 8, value: passport.about ?? '', maxLength: 6000, 'aria-label': 'О мире', placeholder: 'Тон, эпоха, главные правила, расы и народы, ключевые события' });
    about.addEventListener('change', () => change(old => ({ ...old, about: about.value }), { redraw: false, done: 'Паспорт сохранён' }));
    const memo = (id, label, placeholder) => {
      const node = element('textarea', { rows: 5, value: passport[id] ?? '', maxLength: PASSPORT_LIMITS.memo, 'aria-label': label, placeholder });
      node.addEventListener('change', () => change(old => ({ ...old, [id]: node.value }), { redraw: false, done: 'Паспорт сохранён' }));
      return labelled(label, node);
    };
    const kind = select('Вид мира', { fandom: 'Фандом', original: 'Оригинальный' }, world.kind, value => attempt(async () => { enc().apply(current => updateWorld(current, world.id, { kind: value })); ctx.render(); }));
    const depth = select('Глубина', { '': 'не выбрана', ...Object.fromEntries(Object.entries(DEPTHS).map(([id, text]) => [id, text[0].toUpperCase() + text.slice(1)])) }, passport.depth ?? '', value => change(old => ({ ...old, depth: value })));

    const calendars = ctx.snapshot.calendarSystems ?? [];
    const gone = world.calendarId && world.calendarId !== 'earth' && !calendars.some(item => item.id === world.calendarId);
    const calendar = select('Календарь мира', { '': 'не задан (как в чате)', earth: 'земной', ...Object.fromEntries(calendars.map(item => [item.id, item.name])), ...(gone ? { [world.calendarId]: 'календарь удалён' } : {}) }, world.calendarId ?? '',
      value => attempt(async () => { enc().apply(current => updateWorld(current, world.id, { calendarId: value })); await ctx.act?.('onWorldCalendarChanged', {}, 'world-calendar'); ctx.render(); setStatus('Календарь мира сохранён'); }));
    calendar.title = 'Сам включается в чате этого мира, пока там нет своей даты и событий. По нему же в карточках персонажей пишется дата рождения. Свои календари создаются в «Мир → Календарь» и сохраняются в библиотеку';

    const countOf = part => (part === 'characters' ? people.filter(card => !card.persona).length : entries.filter(entry => entry.type === part).length);
    const step = nextStep(passport);
    const plan = STAGES.map((stage, number) => {
      const node = element('details', { className: 'ke-syncitem', open: open.has(stage.id) }, [
        element('summary', {}, [element('b', { text: `${number}. ${stage.title}` }), element('span', { className: 'muted ku-small', text: ` · ${STATUSES[stageStatus(passport, stage)]}${step?.stage.id === stage.id ? ' · вы здесь' : ''}` })]),
        ...stage.parts.map(part => element('div', { className: 'ku-row', style: { gap: '8px', alignItems: 'center', margin: '6px 0' } }, [
          element('span', { style: { minWidth: '170px' }, text: NOTE_PARTS.includes(part) ? PART_LABELS[part] : `${PART_LABELS[part]} · ${countOf(part)}` }),
          select(`Статус: ${PART_LABELS[part]}`, STATUSES, statusOf(passport, part), value => change(old => ({ ...old, plan: { ...(old.plan ?? {}), [part]: value } }))),
        ])),
      ]);
      node.addEventListener('toggle', () => { if (node.open) open.add(stage.id); else open.delete(stage.id); });
      return node;
    });

    const queue = openQueue(passport, [...entries.map(entry => entry.name), ...people.map(card => card.name)]);
    const rows = queue.map(item => element('div', { className: 'ku-row', style: { gap: '8px', alignItems: 'flex-start', margin: '4px 0' } }, [
      element('div', { style: { flex: '1' } }, [element('b', { text: item.name }), element('span', { className: 'muted ku-small keep', text: [item.kind && ` · ${item.kind}`, item.where && ` · упоминание: ${item.where}`, item.why && ` · зачем: ${item.why}`].filter(Boolean).join('') })]),
      button('✕', 'btn small', () => change(old => ({ ...old, queue: (old.queue ?? []).filter(other => other.name !== item.name) })), 'Убрать из очереди'),
    ]));

    const head = text => element('h4', { text, style: { margin: '16px 0 6px' } });
    return element('section', { className: 'ke-au ke-passport', 'aria-label': 'Паспорт мира' }, [
      element('h3', { text: 'Паспорт мира' }),
      element('p', { className: 'muted ku-small', text: 'Что это за мир и где остановилась работа над ним. Читают вы и ИИ, который пишет мир; в чат рассказчику паспорт не уходит.' }),
      element('div', { className: 'ku-row', style: { gap: '12px', flexWrap: 'wrap' } }, [labelled('Вид мира', kind), labelled('Глубина', depth), labelled('Календарь', calendar)]),
      labelled('О мире', about),
      memo('lacks', 'Чего здесь нет', 'Вещи и понятия, которых тут не бывает, и что вместо них: наручных часов нет, время узнают по колоколам'),
      memo('laws', 'Следствия', 'Твёрдые правила мира: магия берёт тепло, поэтому зимой колдуют редко'),
      element('p', { className: 'muted ku-small', text: 'Эти два поля читает проверка ляпов: если ответ рассказчика им противоречит, под ним появится «Возможный ляп». Проверка должна быть включена («Проверять ответы сами») или запущена вручную.' }),
      head('План'),
      element('p', { className: 'muted ku-small', text: step ? `Следующий шаг: «${step.stage.title}» → «${PART_LABELS[step.part]}».` : 'Все этапы закрыты.' }),
      ...plan,
      head(`Очередь «создать» (${queue.length})`),
      ...(rows.length ? rows : [element('p', { className: 'muted ku-small', text: 'Пусто. Сюда попадает то, что уже упомянуто, но ещё не создано; созданное уходит само.' })]),
      ...(passport.recent?.length ? [head('Недавно'), element('ul', { className: 'ku-small' }, passport.recent.map(item => element('li', { text: item })))] : []),
      au.render(world),
    ]);
  }

  return { render };
}
