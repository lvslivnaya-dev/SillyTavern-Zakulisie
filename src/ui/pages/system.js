import { button, downloadJson, element, formatTime, nextControlId } from '../helpers.js';
import { icon } from '../icons.js';
import { nextSceneText } from '../../integration/chronicle-actions.js';
import { GATE_ABSENT, GATE_NAMED, GATE_SECTIONS, GATE_WHEN, SCENE_MODE_LABELS } from '../../integration/lore-gate.js';
import { readable } from '../../integration/prompt-overview.js';
import { DRAWER_TILES } from '../../integration/chat-overlay.js';
import { onEmbeddingProgress } from '../../integration/embeddings.js';
import { MOVED_SECTIONS } from '../layout.js';
import { createEncyclopediaModel } from './encyclopedia-model.js';
import { BAR_LABELS, BAR_SIDES, normalizeBarSide } from '../../integration/bar-position.js';

/** Settings page: section menu + rows with switches; narrow panels stack the menu on top. */
export const SETTINGS_STYLE = `
.set-shell{display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start;container-type:inline-size}
.set-nav{flex:1 1 190px;max-width:230px;display:flex;flex-direction:column;gap:2px;position:sticky;top:0}
.set-nav button{display:flex;align-items:center;gap:10px;min-height:38px;padding:0 10px;border:0;border-radius:9px;background:transparent;color:var(--rs-text);font:inherit;font-size:13.5px;text-align:left;cursor:pointer}
.set-nav button .ku-ico{color:var(--rs-muted)}
.set-nav button:hover{background:color-mix(in srgb,var(--rs-accent) 8%,transparent)}
.set-nav button.on{background:color-mix(in srgb,var(--rs-accent) 16%,transparent);color:var(--rs-accent);font-weight:700}
.set-nav button.on .ku-ico{color:var(--rs-accent)}
.set-body{flex:999 1 420px;min-width:0;display:flex;flex-direction:column;gap:14px;max-width:860px}
.set-head h3{margin:0;font-size:20px}.set-head p{margin:4px 0 0;font-size:12px}
.set-group{font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--rs-muted);margin-top:6px}
.set-list{border:1px solid var(--rs-line);border-radius:14px;background:var(--rs-panel);overflow:hidden}
.set-item+.set-item{border-top:1px solid var(--rs-line)}
.set-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:11px 14px;min-height:46px}
.set-select{width:100%;max-width:100%;min-width:0;margin:0;font:inherit;color:var(--rs-text);background:var(--rs-inset);border:1px solid var(--rs-line);border-radius:8px;padding:5px 8px}
.set-row.wide{flex-wrap:wrap}.set-row.wide .set-label{flex:1 1 0;min-width:0}.set-row.wide .set-select{flex:1 1 100%;order:3}
.set-row.gate-rule{display:grid;grid-template-columns:minmax(120px,1fr) minmax(0,1.5fr) minmax(0,1.1fr);align-items:center}
.set-row.gate-rule .set-label{overflow-wrap:anywhere}
.set-row.gate-person{flex-wrap:wrap}.set-row.gate-person .set-label{flex:0 0 170px}.set-row.gate-person .set-pills{flex:1 1 260px}
@container (max-width:640px){.set-row.gate-rule{grid-template-columns:1fr}}
.set-seg{display:flex;flex-wrap:wrap;gap:6px}
.set-pill.gate-off{color:var(--rs-muted);text-decoration:line-through}
.set-label{flex:1 1 150px;min-width:min(150px,100%);font-size:13.5px}
.set-hint{margin:-4px 14px 10px;font-size:12px;line-height:1.45;color:var(--rs-muted)}
.set-help{position:relative;display:inline-grid;place-items:center;width:18px;height:18px;margin-left:8px;border-radius:50%;border:1px solid var(--rs-line);background:transparent;color:var(--rs-muted);font-size:11px;font-weight:700;cursor:help;vertical-align:middle}
.set-help:hover,.set-help:focus-visible{border-color:var(--rs-accent);color:var(--rs-accent);outline:none}
.set-help:hover::after,.set-help:focus-visible::after{content:attr(data-tip);position:absolute;z-index:20;left:-8px;top:calc(100% + 8px);width:min(320px,70vw);padding:9px 11px;border-radius:9px;background:var(--rs-panel);color:var(--rs-text);border:1px solid var(--rs-accent);box-shadow:0 8px 24px var(--k-shadow);font-size:12px;font-weight:400;line-height:1.45;text-align:left;white-space:normal;pointer-events:none}
.set-switch{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:22px;background:var(--rs-track);border:1px solid var(--rs-line);position:relative;margin:0;flex:0 0 auto;cursor:pointer}
.set-switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--rs-muted);transition:left .15s}
.set-switch:checked{background:var(--rs-accent);border-color:var(--rs-accent)}
.set-switch:checked::after{left:18px;background:var(--rs-bg)}
.set-switch:focus-visible{outline:2px solid var(--rs-accent);outline-offset:2px}
.set-slider{display:flex;align-items:center;gap:10px;width:min(220px,45%)}
.set-slider input{flex:1;min-width:0}
.set-value{min-width:30px;text-align:right;font-weight:700;color:var(--rs-accent);font-variant-numeric:tabular-nums}
.set-number{width:110px!important;flex:0 0 auto}
.set-modules{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:12px}
.set-module{border:1px solid var(--rs-line);border-radius:16px;background:var(--rs-panel);padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.set-module.off{opacity:.65}
.set-module-head{display:flex;align-items:center;gap:12px}
.set-module-icon{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:0 0 auto;background:color-mix(in srgb,var(--rs-accent) 16%,transparent);color:var(--rs-accent)}
.set-module.off .set-module-icon{background:var(--rs-inset);color:var(--rs-muted)}
.set-module-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.set-module-title .muted{font-size:12px}
.set-module-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.set-pills{display:flex;gap:6px;flex-wrap:wrap;flex:1}
.set-pill{font-size:11px;font-weight:700;padding:3px 9px;border-radius:20px;border:1px solid var(--rs-line);color:var(--rs-muted)}
.set-back{align-self:flex-start;border:0;background:transparent;color:var(--rs-accent);font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:2px 0}
.set-module{cursor:pointer}
.set-link{border:0;background:transparent;color:var(--rs-accent);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:4px 0}
.set-total{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--rs-accent) 12%,transparent)}
.set-total strong{font-size:20px}
.set-segment{display:flex;gap:4px;padding:4px;border-radius:12px;background:var(--rs-inset);border:1px solid var(--rs-line);flex-wrap:wrap}
.set-segment button{flex:1 1 110px;min-height:46px;border:0;border-radius:9px;background:transparent;color:var(--rs-muted);font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer}
.set-segment button strong{font-size:13px}.set-segment button span{font-size:11px}
.set-segment button.on{background:var(--rs-bg);color:var(--rs-accent);box-shadow:0 1px 4px var(--k-shadow)}
.pm-bar{display:flex;height:12px;border-radius:8px;overflow:hidden;background:var(--rs-inset);border:1px solid var(--rs-line)}
.pm-bar i{display:block;min-width:3px}
.pm-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px}
.pm-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px}
.pm-block{border:1px solid var(--rs-line);border-radius:16px;background:var(--rs-panel);padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.pm-block.off,.pm-block.empty{opacity:.82}
.pm-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pm-index{flex:0 0 auto;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:color-mix(in srgb,var(--rs-accent) 16%,transparent);color:var(--rs-accent)}
.pm-title{margin:0;font-size:17px;line-height:1.3;flex:1 1 220px;min-width:0}
.pm-pill{font-size:12.5px;font-weight:700;padding:3px 11px;border-radius:20px;border:1px solid var(--rs-line);color:var(--rs-muted)}
.pm-pill.on{border-color:var(--rs-accent);color:var(--rs-accent)}
.pm-tokens{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.pm-meta{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 16px;margin:0;font-size:14px;line-height:1.5}
.pm-meta dt{color:var(--rs-muted);font-weight:700}.pm-meta dd{margin:0;min-width:0;overflow-wrap:anywhere}
.pm-links{display:flex;flex-wrap:wrap;gap:4px 18px}
.pm-fold{border-top:1px solid var(--rs-line);padding-top:10px}
.pm-fold>summary{cursor:pointer;font-size:14.5px;font-weight:700;padding:2px 0}
.pm-fold .pm-fold{border-top:0;padding-top:0;margin-top:8px}
.pm-sec{font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--rs-muted);margin:12px 0 6px}
.pm-items{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.pm-item{padding:9px 2px;border-bottom:1px solid var(--rs-line);font-size:14.5px;line-height:1.55;overflow-wrap:anywhere}
.pm-item:last-child{border-bottom:0}
.pm-lead{font-weight:700}
.pm-chips{display:flex;flex-wrap:wrap;gap:4px 14px;margin:3px 0}
.pm-chip{font-size:14px}
.pm-note{display:inline-block;margin-top:3px;font-size:13px;padding:1px 9px;border-radius:20px;border:1px solid var(--rs-line);color:var(--rs-muted)}
.pm-extra{display:flex;flex-direction:column;gap:6px;align-items:flex-start;margin-top:10px}
.pm-rules,.pm-text{margin:6px 0 0;font-size:14.5px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.pm-raw{margin:8px 0 0;padding:12px;border:1px solid var(--rs-line);border-radius:10px;background:var(--rs-inset);font:13.5px/1.55 var(--k-mono,ui-monospace,Consolas,monospace);white-space:pre-wrap;overflow-wrap:anywhere;max-height:420px;overflow:auto}
.pm-foot{font-size:13px}
@container (max-width:560px){.pm-meta{grid-template-columns:1fr}.pm-meta dt{margin-top:6px}}
.set-ladder{display:flex;align-items:stretch;flex-wrap:wrap;gap:4px;border:1px solid var(--rs-line);border-radius:16px;background:var(--rs-inset);padding:14px 10px}
.set-step{flex:1 1 70px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.set-step strong{font-size:28px;line-height:1;font-variant-numeric:tabular-nums}
.set-step .muted{font-size:12px}
.set-bar{width:70%;height:6px;border-radius:6px;background:var(--rs-track);overflow:hidden}
.set-bar i{display:block;height:100%;background:var(--rs-accent)}
.set-arrow{flex:0 0 auto;align-self:center;font-size:11px;font-weight:700;color:var(--rs-muted);padding:0 4px}
.set-arrow::before{content:'→';display:block;text-align:center;font-size:16px}
.set-note{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between;font-size:12px}
@container (max-width:640px){.set-nav{max-width:none;flex-direction:row;overflow-x:auto;position:static;flex-basis:100%}.set-nav button{white-space:nowrap;flex:0 0 auto}.set-slider{width:100%}.set-row{flex-wrap:wrap}}
`;

/**
 * Lorebooks, history, settings (prompt, embeddings, aux API, diagnostics, data transfer).
 * Moved verbatim out of studio.js. `ctx` is the Studio frame: its functions,
 * objects, and the state it owns (ctx.snapshot, ctx.tab, …) through getters.
 */
export function createSystemPages(ctx) {
  const encyclopediaModel = createEncyclopediaModel(ctx);
  const { facade, options, shadow } = ctx;
  const act = (...args) => ctx.act(...args);
  const setStatus = (...args) => ctx.setStatus(...args);

  // «Что получает модель»: which blocks and which of their sections are open.
  const promptSectionsOpen = new Set(['block:scene', 'block:knowledge', 'block:calendar', 'block:direction', 'block:chronicle']);

  function renderJournal() {
    const card = element('div', { className: 'card' }, [element('h3', { text: 'История изменений' })]);
    // The journal is chronological (the widget relies on that); show newest first.
    const entries = [...(ctx.snapshot.journal || ctx.snapshot.history || [])].reverse();
    if (!entries.length) card.append(element('div', { className: 'empty', text: 'Изменений отношений пока нет.' }));
    for (const entry of entries) {
      const row = element('div', { className: 'journal-row', style: { padding: '8px 0', borderBottom: '1px solid var(--rs-line)' } }, [
        element('time', { text: formatTime(entry.timestamp || entry.createdAt) }),
        element('strong', { text: entry.label || entry.type || 'Изменение' }),
        element('span', { text: entry.description || entry.reason || entry.text || `${entry.metric || ''} ${entry.delta > 0 ? '+' : ''}${entry.delta ?? ''}`.trim() }),
      ]);
      card.append(row);
    }
    return card;
  }

  /** Settings: a section menu on the left, one section at a time; every change applies at once. */
  let settingsSection = 'modules';

  const SETTINGS_SECTIONS = [
    ['modules', 'Модули', 'grid'],
    ['behaviour', 'Автоматика', 'bolt'],
    ['relations', 'Отношения', 'heart'],
    ['scene', 'Знания и сцена', 'stage'],
    ['chronicle', 'Хроника и сжатие', 'list'],
    ['loregate', 'Суфлёр', 'book'],
    ['encyclopedia', 'Энциклопедия миров', 'pin'],
    ['prompt', 'Что получает модель', 'chat'],
    ['layout', 'Расположение', 'dock'],
    ['models', 'Модели и API', 'spark'],
    ['data', 'Данные', 'download'],
    ['diagnostics', 'Диагностика', 'pulse'],
  ];

  const tokens = value => `~${Math.round(Number(value) || 0).toLocaleString('ru-RU')}`;
  const change = patch => act('onSettingsChange', { settings: patch }, 'settings-change');

  /** A row: the label with a small "?" right after it (the explanation shows when you point at it, no clicking), and the control on the right. */
  function settingRow(label, control, hint = '') {
    // A drop-down with long options gets a line of its own under the label, instead of squeezing the label into a column.
    const wide = Boolean(control?.matches?.('select,.set-select'));
    if (wide) control.classList.add('set-select');
    const name = element('span', { className: 'set-label' }, [element('span', { text: label })]);
    if (hint) {
      const help = element('span', { className: 'set-help', text: '?', tabIndex: 0, role: 'note', 'aria-label': `${label}: ${hint}` });
      help.dataset.tip = hint;
      name.append(help);
    }
    const row = element('div', { className: `set-row${wide ? ' wide' : ''}` }, [name, control]);
    return element('div', { className: 'set-item' }, [row]);
  }

  function toggle(label, checked, onChange) {
    const input = element('input', { type: 'checkbox', className: 'set-switch', checked: Boolean(checked), 'aria-label': label });
    input.addEventListener('change', () => onChange(input.checked));
    return input;
  }

  function switchRow(label, key, hint, current) {
    return settingRow(label, toggle(label, current[key] !== false, value => change({ [key]: value })), hint);
  }

  /** A slider with its value; the change is sent when the slider is let go. */
  function slider(label, value, min, max, onCommit) {
    const output = element('output', { className: 'set-value', text: String(value) });
    const input = element('input', { type: 'range', min, max, value, 'aria-label': label });
    input.addEventListener('input', () => { output.textContent = input.value; });
    input.addEventListener('change', () => onCommit(Number(input.value)));
    return element('span', { className: 'set-slider' }, [input, output]);
  }

  function numberInput(label, value, min, max, onCommit) {
    const input = element('input', { type: 'number', min, max, value, className: 'set-number', 'aria-label': label });
    input.addEventListener('change', () => onCommit(Number(input.value)));
    return input;
  }

  function list(...rows) {
    return element('div', { className: 'set-list' }, rows);
  }

  function heading(title, subtitle = '') {
    return element('div', { className: 'set-head' }, [element('h3', { text: title }), subtitle ? element('p', { className: 'muted', text: subtitle }) : null]);
  }

  function moduleCard({ iconName, title, subtitle, on, onToggle, pills, section }) {
    const card = element('div', { className: `set-module${on === false ? ' off' : ''}` });
    // the whole card opens its page, not only the little «Настроить»
    card.addEventListener('click', event => { if (!event.target.closest('input, label, button')) { settingsSection = section; ctx.render(); } });
    const head = element('div', { className: 'set-module-head' }, [
      element('span', { className: 'set-module-icon' }, [icon(iconName)]),
      element('div', { className: 'set-module-title' }, [element('strong', { text: title }), element('span', { className: 'muted', text: subtitle })]),
      ...(on === null ? [] : [toggle(title, on, onToggle)]),
    ]);
    const foot = element('div', { className: 'set-module-foot' }, [
      element('div', { className: 'set-pills' }, pills.map(text => element('span', { className: 'set-pill', text }))),
      button('Настроить', 'set-link', () => { settingsSection = section; ctx.render(); }),
    ]);
    card.append(head, foot);
    return card;
  }

  function sectionModules(current) {
    const chronicle = current.chronicle ?? {};
    const snap = ctx.snapshot;
    const total = (snap.promptTokens ?? 0) + (snap.knowledgeTokens ?? 0) + (snap.sceneTokens ?? 0) + (snap.chronicleTokens ?? 0);
    return [
      heading('Модули', 'Выключенный модуль ничего не отправляет модели.'),
      element('div', { className: 'set-modules' }, [
        moduleCard({
          iconName: 'heart', title: 'Отношения', subtitle: 'шкалы, вехи, хедканоны', section: 'relations',
          on: current.injectPrompt !== false, onToggle: value => change({ injectPrompt: value }),
          pills: [`промпт ${tokens(snap.promptTokens)}`],
        }),
        moduleCard({
          iconName: 'eye', title: 'Знания и сцена', subtitle: 'кто что знает, утечки, время, места, одежда, вещи', section: 'scene',
          on: current.trackKnowledge !== false || current.trackWorld !== false,
          onToggle: value => change({ trackKnowledge: value, sendKnowledge: value, trackWorld: value, sendScene: value }),
          pills: [`знания ${tokens(snap.knowledgeTokens)}`, `сцена ${tokens(snap.sceneTokens)}`],
        }),
        moduleCard({
          iconName: 'list', title: 'Хроника', subtitle: 'сводки сцен, глав и арок', section: 'chronicle',
          on: chronicle.enabled === true, onToggle: value => act('onChronicleSettings', { changes: { enabled: value } }),
          pills: [`промпт ${tokens(snap.chronicleTokens)}`, 'свои запросы к модели'],
        }),
        moduleCard({
          iconName: 'book', title: 'Суфлёр', subtitle: 'какие разделы карточек уходят модели', section: 'loregate',
          on: null, onToggle: () => {},
          pills: ['работает всегда'],
        }),
        moduleCard({
          iconName: 'pin', title: 'Энциклопедия миров', subtitle: 'лимит токенов, что получит модель, точный текст', section: 'encyclopedia',
          on: null, onToggle: () => {},
          pills: ['разделы уходят по своим правилам'],
        }),
        moduleCard({
          iconName: 'bolt', title: 'Автоматика', subtitle: 'что Закулисье делает само', section: 'behaviour',
          on: null, onToggle: () => {},
          pills: [current.autoTrack !== false ? 'ответы проверяются' : 'проверка выключена'],
        }),
      ]),
      element('div', { className: 'set-total' }, [
        element('span', { className: 'muted', text: 'Сейчас в промпт' }),
        element('strong', { text: tokens(total) }),
        element('span', { className: 'muted', text: `токенов · анализ за сессию ${tokens(snap.analysisTokens)}` }),
      ]),
    ];
  }

  function sectionBehaviour(current) {
    const threshold = slider('Порог скачка', current.largeChangeThreshold ?? 12, 4, 25, value => change({ largeChangeThreshold: value }));
    return [
      heading('Как работает'),
      list(
        switchRow('Проверять ответы сами', 'autoTrack', 'После каждого ответа бота анализатор сам записывает отношения, знания и сцену.', current),
        switchRow('Летописец отдельным запросом', 'knowledgeSeparateRequest', 'Знания и сцена уйдут вторым запросом. Дороже, но слабые модели реже путаются в большом ответе.', current),
        switchRow('Время ответа под постом', 'showSpeed', 'Под последним ответом: сколько он писался, сколько модель думала и какая; предупредит, если стало вдвое дольше обычного.', current),
        switchRow('«Что изменилось за ход»', 'showTurnChanges', 'Под последним ответом сворачиваемый список записанного летописцем, у каждой строки «Отменить».', current),
        settingRow('💡 Инициатива героев, раз в ответов', numberInput('Инициатива героев', current.initiativeEvery ?? 5, 0, 99, value => change({ initiativeEvery: value })), 'Под ответом появляется плашка «у героя кое-что на уме» с кнопкой «Ввести в сцену»: из напряжений, квестов и занятий за кадром. Запросов не тратит. 0 — выключено.'),
        switchRow('Спрашивать о крупных скачках', 'confirmLargeChanges', 'Если шкала меняется сильнее порога, Закулисье спросит, применять ли.', current),
        settingRow('Порог скачка', threshold, 'Насколько сильно должна измениться шкала за один ответ, чтобы Закулисье спросило, применять ли это. Работает вместе с «Спрашивать о крупных скачках».'),
        settingRow('💤 Молчит, ответов', numberInput('Молчит, ответов', current.directorSilenceAfter ?? 4, 0, 50, value => change({ directorSilenceAfter: value })), 'Если персонаж на сцене столько ответов подряд не упомянут, его чип тускнеет и показывает 💤. Сам никого не пинает. 0 — не считать.'),
        switchRow('Alt+1…9 — пнуть', 'directorHotkeys', 'Alt и цифра: персонаж с этим номером на сцене вступает в следующем ответе. Ещё раз — пинок снят.', current),
      ),
    ];
  }

  /** «Оформление → Расположение»: where the bars stand and which buttons the drawer shows. */
  function sectionLayout(current) {
    return [
      heading('Расположение'),
      list(
        settingRow('Верхняя панель кнопок', barSideSelect(current), 'Где стоит ряд кнопок таверны: сверху, снизу под чатом, слева или справа колонкой. Панель ничего не перекрывает: чат и окна Закулисья отступают от неё. На телефоне панель всегда сверху.'),

        settingRow('Кнопки шторки', drawerTilesControl(current), 'Какие кнопки показывать в шторке. «Сцена» есть всегда. Выключенная кнопка просто пропадает, её данные никуда не деваются.'),
      ),
    ];
  }

  function drawerTilesControl(current) {
    const hidden = new Set(current.drawerHidden ?? []);
    const box = element('div', { className: 'set-tiles' }, DRAWER_TILES.map(tile => {
      const label = element('label', { className: 'set-tile' }, [toggle(tile.label, !hidden.has(tile.id), value => change({ drawerTile: { id: tile.id, show: value } })), element('span', { text: tile.label })]);
      label.style.cssText = 'display:flex;align-items:center;gap:8px';
      return label;
    }));
    box.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:flex-start';
    return box;
  }

  function barSideSelect(current) {
    const select = element('select', { 'aria-label': 'Где стоит верхняя панель кнопок' }, BAR_SIDES.map(side => element('option', { value: side, text: BAR_LABELS[side] })));
    select.value = normalizeBarSide(current.barSide);
    select.addEventListener('change', () => change({ barSide: select.value }));
    return select;
  }


  function sectionRelations(current) {
    return [
      heading('Отношения'),
      list(
        switchRow('Связанные шкалы', 'linkedScales', 'Доверие тянет за собой дружбу и т. п. Выключите, если хотите менять каждую шкалу только по прямым уликам.', current),
        switchRow('Новые линии между персонажами', 'autoCharacterLines', 'Анализатор сам заводит линию, когда двое впервые взаимодействуют.', current),
        switchRow('Спрашивать перед линией к персоне', 'confirmPersonaLines', '', current),
        switchRow('Вехи пар в промпт', 'sendMemories', '', current),
        switchRow('Напряжения в промпт', 'sendTensions', '', current),
        switchRow('Факторы роста в промпт', 'sendFactors', '', current),
        switchRow('Хедканоны в промпт', 'sendHeadcanons', 'Только подходящие к сцене.', current),
        switchRow('Записи библиотеки в промпт', 'sendBonds', 'Воспоминания, напряжения и хедканоны из библиотеки («Отношения → Записи»): только те, чьи герои все на сцене.', current),
        switchRow('Автозаполнение хедканонов', 'autoHeadcanons', 'Анализатор предлагает под ответом новые устойчивые факты о парах и группах, а заметив, что факт изменился, предлагает его переписать. Записывается только то, что примешь. Работает для всех пар; одну пару можно выключить в её карточке хедканонов.', current),
        settingRow('Хедканонов к сцене', slider('Хедканонов к сцене', current.headcanonLimit ?? 8, 1, 30, value => change({ headcanonLimit: value }))),
      ),
    ];
  }

  function sectionScene(current) {
    return [
      heading('Знания и сцена'),
      element('div', { className: 'set-group', text: 'Знания' }),
      list(
        switchRow('Летописец знаний', 'trackKnowledge', 'Кто в сцене, что произошло, кто что узнал, кто с кем познакомился, утечки.', current),
        switchRow('Знания в промпт', 'sendKnowledge', 'Кто чего НЕ знает и кто с кем не знаком.', current),
        settingRow('Событий летописцу', slider('Событий летописцу', current.knowledgeCandidates ?? 15, 1, 40, value => change({ knowledgeCandidates: value })), 'Больше — точнее ловит утечки, но дороже.'),
      ),
      element('div', { className: 'set-group', text: 'Карточки персонажей' }),
      list(
        switchRow('Карточки в промпт', 'sendCards', 'Разделы карточек (окно «Библиотека персонажей») тех, кто в сцене или назван: какие именно, решают правила «Суфлёра».', current),
      ),
      element('div', { className: 'set-group', text: 'Сцена' }),
      list(
        switchRow('Летописец сцены', 'trackWorld', 'Время (24 ч), место, одежда, состояние и вещи. Закреплённое вручную не меняется. Убедитесь, что в чате включены нужные локации: летописец выбирает место из включённых миров энциклопедии.', current),
        switchRow('Сцена в промпт', 'sendScene', 'Только тех, кто на сцене.', current),
        switchRow('Сверка перед ответом', 'sendContinuity', 'Каждый раз: последнее, что модель читает перед ответом, чем кончился прошлый ответ, кто где стоит и что у кого в руках, и приказ сверить это до написания. Может сделать сцену вялой. Обычно хватает кнопки «🤬 Обматюкать» и других кнопок на один раз над полем ввода: она включает эту сверку на одну генерацию.', current),
        switchRow('Погода в промпт', 'sendWeather', 'Одна строка в блоке сцены: какая погода на улице. Задаётся в «Мир → Погода».', current),
        switchRow('Случайные дата и время в новом чате', 'randomStart', 'Новый чат без даты получает случайные число и время истории. Поменять можно руками в календаре и во «Времени».', current),
        switchRow('Календарь в промпт', 'sendCalendar', 'Дата истории, события сегодняшнего дня и то, что скоро. Нужна дата истории в «Мир → Календарь».', current),
        switchRow('Отправлять договорённости с ассистентом', 'sendGm', 'Пункты из окна «Ассистент», которые вы приняли («Да») и не выключили: уходят рассказчику с каждым запросом. Сам разговор не уходит никогда.', current),
        switchRow('Квесты в промпт', 'sendQuests', 'Идущие квесты: цель, текущий шаг, срок. Скрытые идут, только когда на сцене кто-то из знающих.', current),
        settingRow('Вещи в тень через, сообщений', numberInput('Вещи в тень через', current.itemsDormantAfter ?? 40, 0, 500, value => change({ itemsDormantAfter: value })), 'Обычная вещь, о которой столько сообщений ни слова, хранится, но не отправляется модели. Упомянут снова — вернётся. 0 — никогда.'),
      ),
    ];
  }

  /** «Суфлёр»: rules per section of a character's card, the scene mode. */
  function sectionLoreGate(current) {
    const gate = current.loreGate ?? { enabled: false, visualEvery: 6, sections: {} };
    const patch = value => change({ loreGate: value });
    const select = (label, options, value, onPick) => {
      const node = element('select', { className: 'set-select', 'aria-label': label }, Object.entries(options).map(([id, text]) => element('option', { value: id, text, selected: id === value })));
      node.addEventListener('change', () => onPick(node.value));
      return node;
    };
    const mode = ctx.snapshot.world?.clock?.mode ?? 'calm';
    const modes = element('span', { className: 'set-seg', role: 'group', 'aria-label': 'Тип сцены' }, Object.entries(SCENE_MODE_LABELS).map(([id, text]) => {
      const node = button(text, id === mode ? 'btn primary' : 'btn', () => act('onSetClock', { mode: id }, 'scene-mode'), 'Поставить тип сцены вручную');
      node.setAttribute('aria-pressed', String(id === mode));
      return node;
    }));
    const rules = Object.entries(GATE_SECTIONS).map(([id, section]) => element('div', { className: 'set-item' }, [
      element('div', { className: 'set-row gate-rule' }, [
        element('span', { className: 'set-label', text: section.label }),
        select(`${section.label}: когда отправлять`, GATE_WHEN, gate.sections?.[id]?.when, value => patch({ sections: { [id]: { when: value } } })),
        select(`${section.label}: если не на сцене`, GATE_ABSENT, gate.sections?.[id]?.absent, value => patch({ sections: { [id]: { absent: value } } })),
      ]),
    ]));
    return [
      heading('Суфлёр', 'Какие разделы карточки персонажа уходят модели, решают не ключевые слова, а сцена: кто в ней и что происходит. Правила (таблица ниже) работают всегда, отдельно включать ничего не нужно. Для каждого раздела в самой карточке можно поставить своё правило.'),
      list(
        settingRow('Сцена сейчас', modes, 'Летописец сцены ставит тип сам после каждого ответа. Здесь можно поправить вручную: от него зависят правила «только в бою» и «только в близости».'),
        settingRow('«Раз в N ходов»: N', numberInput('Раз в N ходов', gate.visualEvery ?? 6, 1, 50, value => patch({ visualEvery: value })), 'Для правила «при выходе на сцену и раз в N ходов». Ход — один твой пост.'),
        settingRow('Назван в постах, но не на сцене', select('Назван в постах, но не на сцене', GATE_NAMED, gate.named ?? 'core', value => patch({ named: value })),
          'Кто действует рядом, хотя в сцене не числится: назван в твоём свежем посте или в нескольких предложениях последнего ответа (голос за дверью, звонок). Одно упоминание мимоходом не считается.'),
      ),
      element('div', { className: 'set-group', text: 'Разделы: когда отправлять того, кто на сцене · что делать, если его нет на сцене' }),
      list(...rules),
    ];
  }

  function sectionChronicle() {
    const info = facade.invoke('onChronicleGet', {}) ?? null;
    if (!info) return [heading('Хроника и сжатие'), element('p', { className: 'muted', text: 'Хроника недоступна.' })];
    const { config, stats } = info;
    const setChronicle = changes => act('onChronicleSettings', { changes });
    const presets = [['detailed', 'Подробно', 'больше деталей'], ['balanced', 'Сбалансированно', 'по умолчанию'], ['economy', 'Экономно', 'меньше токенов'], ['custom', 'Своё', 'ползунки']];
    const segment = element('div', { className: 'set-segment', role: 'radiogroup', 'aria-label': 'Режим сжатия' }, presets.map(([value, title, sub]) => {
      const node = element('button', { type: 'button', role: 'radio', className: config.preset === value ? 'on' : '', 'aria-checked': String(config.preset === value) }, [element('strong', { text: title }), element('span', { text: sub })]);
      node.addEventListener('click', () => setChronicle({ preset: value }));
      return node;
    }));
    const step = (label, value, fill) => element('div', { className: 'set-step' }, [
      element('span', { className: 'muted', text: label }), element('strong', { text: String(value) }),
      element('span', { className: 'set-bar' }, [element('i', { style: { width: `${Math.max(0, Math.min(100, fill))}%` } })]),
    ]);
    const arrow = text => element('div', { className: 'set-arrow', text });
    const total = Math.max(1, stats.messages);
    const ladder = element('div', { className: 'set-ladder', 'aria-label': 'Этот чат сейчас' }, [
      step('сообщения', stats.messages, 100), arrow(`по ${config.sceneEvery}`),
      step('сцены', stats.scenes, (stats.scenes * config.sceneEvery * 100) / total), arrow(`по ${config.chapterOf}`),
      step('главы', stats.chapters, (stats.chapters * config.sceneEvery * config.chapterOf * 100) / total), arrow(`по ${config.arcOf}`),
      step('арки', stats.arcs, (stats.arcs * config.sceneEvery * config.chapterOf * config.arcOf * 100) / total),
    ]);
    const run = button(info.running ? 'Сжимаю…' : 'Сжать сейчас', 'btn', async () => {
      run.disabled = true;
      try {
        const result = await facade.invoke('onChronicleRun', {});
        setStatus(`Хроника: новых сцен ${result?.scenes ?? 0}, сжатий ${result?.merges ?? 0}`);
      } catch (error) { setStatus(error?.message || 'Хроника не записалась', true); }
      finally { run.disabled = false; ctx.render(); }
    });
    run.disabled = info.running || !stats.pending;
    return [
      heading('Хроника и сжатие', 'Чем выше уровень, тем короче пересказ и меньше токенов.'),
      list(settingRow('Хроника', toggle('Хроника', config.enabled, value => setChronicle({ enabled: value })), 'Пишет сводки в фоне после ответов, своими запросами к модели. Сводки идут модели перед историей чата.')),
      segment,
      ladder,
      element('div', { className: 'set-note' }, [
        element('span', { className: 'muted', text: `Ждут сжатия: ${stats.pending}. ${config.enabled ? nextSceneText(stats) : ''} В промпт уходит ${tokens(ctx.snapshot.chronicleTokens)} токенов.` }),
        run,
      ]),
      list(
        settingRow('Сводка сцены каждые', slider('Сообщений на сцену', config.sceneEvery, 4, 100, value => setChronicle({ sceneEvery: value })), 'Сдвиньте любой ползунок — режим станет «Своё».'),
        settingRow('Глава из сцен', slider('Сцен на главу', config.chapterOf, 2, 12, value => setChronicle({ chapterOf: value }))),
        settingRow('Арка из глав', slider('Глав на арку', config.arcOf, 2, 12, value => setChronicle({ arcOf: value }))),
      ),
      list(
        settingRow('Прятать сжатые сообщения от модели', toggle('Прятать сжатые сообщения', config.hideSummarized, value => setChronicle({ hideSummarized: value })), 'Сжатые сообщения не идут модели — вместо них сводки. Сам чат не меняется.'),
        settingRow('Последние сообщения всегда целиком', numberInput('Сколько последних сообщений не сжимать', config.keepRecent, 2, 200, value => setChronicle({ keepRecent: value })), 'Первая сводка появится, когда сообщений станет больше, чем «каждые» + это число.'),
      ),
    ];
  }

  function renderSettings() {
    const current = ctx.snapshot.settings || {};
    // An embedded page may show only some of the sections (the settings window of the tavern shares them out between its buttons).
    const allowed = options.embedPage?.sections ?? null;
    const sections = allowed ? SETTINGS_SECTIONS.filter(([id]) => allowed.includes(id)) : SETTINGS_SECTIONS;
    if (allowed && sections.length && !sections.some(([id]) => id === settingsSection)) settingsSection = sections[0][0];
    const nav = element('nav', { className: 'set-nav', 'aria-label': 'Разделы настроек' }, sections.map(([id, label, iconName]) => {
      const node = element('button', { type: 'button', className: settingsSection === id ? 'on' : '', 'aria-current': settingsSection === id ? 'page' : null }, [icon(iconName), element('span', { text: label })]);
      node.addEventListener('click', () => { settingsSection = id; ctx.render(); });
      return node;
    }));
    let body;
    switch (settingsSection) {
      case 'behaviour': body = sectionBehaviour(current); break;
      case 'layout': body = sectionLayout(current); break;
      case 'relations': body = sectionRelations(current); break;
      case 'scene': body = sectionScene(current); break;
      case 'chronicle': body = sectionChronicle(); break;
      case 'loregate': body = sectionLoreGate(current); break;
      case 'encyclopedia': body = [heading('Энциклопедия миров', 'Уходит ли она модели, сколько места занимает и что именно уйдёт с ближайшим ответом.'), encyclopediaModel.render()]; break;
      case 'prompt': body = sectionPrompt(); break;
      case 'models': body = [heading('Модели и API'), renderAuxApi(), renderAskApi(), renderDeepApi(), renderWhereApi(), renderTranslateApi(), renderVisionApi(), renderEmbeddings()]; break;
      case 'data': body = [heading('Данные'), renderMove(), renderCleaner(), renderImageStorage(), renderHoraeImport(), renderDataTransfer()]; break;
      case 'diagnostics': body = [heading('Диагностика'), renderDiagnostics()]; break;
      default: body = sectionModules(current);
    }
    // «Модули» of the hub window: the cards ARE the menu. Pressing one opens its page right here, with a way back; no side menu inside.
    const cards = Boolean(allowed) && sections.some(([id]) => id === 'modules');
    if (cards) {
      if (settingsSection !== 'modules') {
        const back = button('← Все модули', 'set-back', () => { settingsSection = 'modules'; ctx.render(); }, 'Вернуться к карточкам модулей');
        return element('div', { className: 'set-shell' }, [element('div', { className: 'set-body' }, [back, ...body])]);
      }
      return element('div', { className: 'set-shell' }, [element('div', { className: 'set-body' }, body)]);
    }
    return element('div', { className: 'set-shell' }, [...(sections.length > 1 ? [nav] : []), element('div', { className: 'set-body' }, body)]);
  }

  // ---- Что получает модель -----------------------------------------------------

  const STATE_TEXT = { on: 'уходит модели', empty: 'пока пусто', off: 'выключено' };

  /** One item of a block in words: a bold lead, the text, a small note, and — for feelings — labelled numbers. */
  function promptItem(item) {
    const row = element('li', { className: 'pm-item' });
    if (item.head) row.append(element('div', { className: 'pm-lead', text: item.head }));
    if (item.chips?.length) {
      row.append(element('div', { className: 'pm-chips' }, item.chips.map(chip => element('span', { className: 'pm-chip', title: chip.hint || '' }, [
        element('b', { text: `${chip.label} ${chip.value}` }),
        chip.hint ? element('span', { className: 'muted', text: ` — ${chip.hint}` }) : null,
      ].filter(Boolean)))));
    }
    if (item.text) row.append(element('div', { className: 'pm-text', text: item.text }));
    if (item.note) row.append(element('span', { className: 'pm-note', text: item.note }));
    return row;
  }

  function promptBlock(block, index, total) {
    const open = key => {
      const details = element('details', { className: 'pm-fold' });
      details.open = promptSectionsOpen.has(key);
      details.addEventListener('toggle', () => { if (details.open) promptSectionsOpen.add(key); else promptSectionsOpen.delete(key); });
      return details;
    };
    const meta = [['Что это', block.what], ['Откуда берётся', block.source], ['Где в запросе', block.where], ['Как выключить', block.off]];
    const metaList = element('dl', { className: 'pm-meta' });
    for (const [label, value] of meta) metaList.append(element('dt', { text: label }), element('dd', { text: value }));
    if (block.why) metaList.append(element('dt', { text: 'Сейчас' }), element('dd', { text: block.why }));
    const links = element('div', { className: 'pm-links' }, [
      ...(block.tab ? [button(`Открыть «${block.tab[1]}»`, 'set-link', () => ctx.setTab(block.tab[0]))] : []),
      button('Открыть настройки', 'set-link', () => { settingsSection = block.section; ctx.render(); }),
    ]);
    const card = element('section', { className: `pm-block ${block.state}` }, [
      element('header', { className: 'pm-head' }, [
        element('span', { className: 'pm-index', text: String(index + 1), title: 'Порядок в запросе' }),
        element('h4', { className: 'pm-title', text: block.title }),
        element('span', { className: `pm-pill ${block.state}`, text: STATE_TEXT[block.state] }),
        element('span', { className: 'pm-tokens', text: block.state === 'on' ? `${tokens(block.tokens)} токенов` : '' }),
      ]),
      metaList,
      links,
    ]);
    if (block.state !== 'on') return card;
    const view = readable(block.id, block.text);
    const body = open(`block:${block.id}`);
    const count = view.sections.reduce((sum, section) => sum + section.items.length, 0);
    body.append(element('summary', { text: `Что именно уйдёт · ${count}` }));
    for (const section of view.sections) {
      const key = `${block.id}:${section.title}`;
      const group = view.sections.length > 1 ? open(key) : null;
      const itemsList = element('ul', { className: 'pm-items' }, section.items.map(promptItem));
      if (group) {
        if (section.items.length <= 6 && !promptSectionsOpen.has(key) && !promptSectionsOpen.has(`closed:${key}`)) { group.open = true; promptSectionsOpen.add(key); }
        group.append(element('summary', { className: 'pm-sec', text: `${section.title} · ${section.items.length}` }), itemsList);
        body.append(group);
      } else {
        body.append(element('div', { className: 'pm-sec', text: `${section.title} · ${section.items.length}` }), itemsList);
      }
    }
    if (block.id === 'relationships') {
      body.append(element('div', { className: 'pm-extra' }, [
        element('p', { className: 'muted', text: headcanonStatusText() }),
        button('Подобрать хедканоны к текущей сцене', 'btn', () => act('onRefreshScene', {}, 'scene-refresh')),
      ]));
    }
    if (view.rules) {
      const rules = open(`rules:${block.id}`);
      rules.append(element('summary', { text: 'Правила для модели: одни и те же каждый раз' }), element('p', { className: 'pm-rules', text: view.rules }));
      body.append(rules);
    }
    const raw = open(`raw:${block.id}`);
    raw.append(element('summary', { text: 'Как видит модель: точный текст' }), element('pre', { className: 'pm-raw', text: block.text }));
    body.append(raw);
    card.append(body);
    return card;
  }

  function sectionPrompt() {
    const blocks = ctx.snapshot.promptBlocks ?? [];
    const sent = blocks.filter(block => block.state === 'on');
    const total = sent.reduce((sum, block) => sum + block.tokens, 0);
    const bar = element('div', { className: 'pm-bar', role: 'img', 'aria-label': 'Доли блоков в общем объёме' }, sent.filter(block => block.tokens > 0).map((block, index) => {
      const part = element('i', { title: `${block.title}: ${tokens(block.tokens)} токенов` });
      part.style.flex = `${block.tokens} 1 0`;
      part.style.background = `color-mix(in srgb, var(--rs-accent) ${22 + index * 13}%, var(--rs-inset))`;
      return part;
    }));
    const legend = element('div', { className: 'pm-legend' }, sent.filter(block => block.tokens > 0).map((block, index) => {
      const dot = element('i', { className: 'pm-dot' });
      dot.style.background = `color-mix(in srgb, var(--rs-accent) ${22 + index * 13}%, var(--rs-inset))`;
      return element('span', {}, [dot, `${block.title.split(':')[0]} ${tokens(block.tokens)}`]);
    }));
    return [
      heading('Что получает модель', 'Всё, что Закулисье добавит к следующему ответу. Блоки идут в том порядке, в каком модель их читает; у каждого написано, что это и откуда. Раскрой «Что именно уйдёт», чтобы увидеть содержимое словами.'),
      list(
        settingRow('Сколько места отдать Закулисью, токенов', numberInput('Общий объём', ctx.snapshot.settings?.promptBudget ?? 16000, 2000, 500000, value => change({ promptBudget: value })), 'Одно число на всё. Сначала занимают место сцена, знания и отношения, потом карточки, энциклопедия, хроника и песни: если не хватает, режется с конца. Это потолок: пустое место ничего не стоит.'),
        switchRow('Предупреждать, если что-то не влезло', 'looksWarning', 'Полоса над чатом с кнопкой «Увеличить».', ctx.snapshot.settings || {}),
      ),
      element('div', { className: 'set-total' }, [element('strong', { text: `${tokens(total)} токенов` }), element('span', { className: 'muted', text: ` из ${(ctx.snapshot.settings?.promptBudget ?? 16000).toLocaleString('ru-RU')} отведённых · в ${sent.length} блоках от Закулисья · считает токенизатор таверны для выбранной модели` })]),
      bar,
      legend,
      ...blocks.map((block, index) => promptBlock(block, index, blocks.length)),
      element('p', { className: 'muted pm-foot', text: 'Не входят сюда: описание персонажа, твой пресет, история чата и сама таверна. Их Закулисье не меняет.' }),
    ];
  }

  function headcanonStatusText() {
    const info = ctx.snapshot.headcanonInfo ?? {};
    if (info.disabled) return 'Отправка хедканонов выключена в настройках.';
    if (!info.enabled) return 'Включённых хедканонов нет.';
    if (info.error) return `Не удалось подобрать: ${info.error}`;
    return `Включено: ${info.enabled}, подобрано к текущей сцене: ${info.picked}. Отбор: ${info.method === 'semantic' ? 'по смыслу' : 'оба участника пары упомянуты в последних сообщениях (персона — всегда)'}. Подбор обновляется перед каждой генерацией.${info.note ? ` ${info.note}` : ''}`;
  }

  /** The last check of the embeddings (it outlives a redraw of the page, so the numbers and the threshold stay in front of the eyes). */
  let embedTestState = null;

  /** Semantic choice of headcanons, records and the chronicle: a model in the browser or an embeddings API. */
  function renderEmbeddings() {
    const config = { ...(ctx.snapshot.settings?.embeddings ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Смысловой поиск: хедканоны, записи, хроника' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Перед каждой генерацией к сцене подбираются хедканоны, близкие ей по смыслу, — даже если имён в тексте нет. Выключено — подбор по упоминаниям участников пары.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const mode = element('select', { 'aria-label': 'Источник эмбеддингов' });
    for (const [value, text] of [['off', 'Выключен — подбор по упоминаниям'], ['local', 'Локальная модель в браузере'], ['api', 'API эмбеддингов']]) {
      mode.append(element('option', { value, text, selected: (config.mode || 'off') === value }));
    }
    const localModel = element('select', { 'aria-label': 'Локальная модель' });
    for (const model of facade.invoke('onLocalEmbeddingModels', {}) ?? []) localModel.append(element('option', { value: model.id, text: model.label, selected: model.id === config.localModel }));
    const localBlock = element('div', {}, [
      field('Модель', localModel, 'Скачивается один раз и дальше берётся из кэша браузера. В памяти занимает примерно столько же, сколько весит. Модели тяжелее 300 МБ — для компьютера; на телефоне лучше e5-small или API. После смены модели хедканоны один раз пересчитываются заново. «Проверить» скачивает модель сразу.'),
    ]);
    const format = element('select', { 'aria-label': 'Формат API' });
    for (const [value, text] of [['openai', 'OpenAI-совместимый (/embeddings)'], ['gemini', 'Gemini (batchEmbedContents)']]) format.append(element('option', { value, text, selected: (config.format || 'openai') === value }));
    const url = element('input', { type: 'text', value: config.url ?? '', placeholder: 'https://api.openai.com/v1', 'aria-label': 'URL API эмбеддингов' });
    const key = element('input', { type: 'password', value: config.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API эмбеддингов' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const model = element('input', { type: 'text', value: config.model ?? '', placeholder: 'text-embedding-3-small', 'aria-label': 'Модель эмбеддингов' });
    const apiBlock = element('div', {}, [
      field('Формат', format, 'Для официального Gemini укажите базовый URL Google Generative Language API: https://generativelanguage.googleapis.com/v1beta'),
      field('URL API', url),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]), 'Хранится в настройках расширений SillyTavern. Запрос идёт из браузера; если провайдер его блокирует (CORS), используется CORS-прокси SillyTavern, когда он включён.'),
      field('Модель', model),
    ]);
    const threshold = element('input', { type: 'number', min: 0, max: 0.95, step: 0.05, value: config.threshold ?? 0, 'aria-label': 'Порог сходства' });
    const commonBlock = element('div', {}, [
      field('Порог сходства (0 — просто брать самые близкие)', threshold, 'Хедканоны с меньшим сходством со сценой не отправляются. Сколько отправлять — «Сколько хедканонов к сцене» выше.'),
    ]);
    const recordsLimit = element('input', { type: 'number', min: 0, max: 40, step: 1, value: config.recordsLimit ?? 6, 'aria-label': 'Сколько записей выбирать по смыслу' });
    const chronicleLimit = element('input', { type: 'number', min: 0, max: 40, step: 1, value: config.chronicleLimit ?? 3, 'aria-label': 'Сколько подробностей из хроники добавлять по смыслу' });
    commonBlock.append(
      field('Записей по смыслу (0 — сколько влезет в бюджет)', recordsLimit, 'Воспоминания, напряжения и записи из библиотеки: сначала сцена решает, кто знает и кто на месте, потом из подошедших остаются столько самых близких к последним постам. Закреплённые идут всегда.'),
      field('Подробностей из хроники по смыслу (0 — без них)', chronicleLimit, 'Вся история идёт модели целиком, сжатой в главы и арки. К ней добавляются сцены и главы, свёрнутые внутрь, самые близкие к тому, что сейчас происходит, — так нужное место истории рассказано подробно.'),
    );
    const collect = () => ({
      mode: mode.value, localModel: localModel.value, format: format.value,
      url: url.value, key: key.value, model: model.value, threshold: Number(threshold.value),
      recordsLimit: Number(recordsLimit.value), chronicleLimit: Number(chronicleLimit.value),
    });
    const sync = () => {
      localBlock.hidden = mode.value !== 'local';
      apiBlock.hidden = mode.value !== 'api';
      commonBlock.hidden = mode.value === 'off';
    };
    mode.addEventListener('change', sync);
    sync();
    // What the check is doing and what it found, right under the button: the download of the model with its percent, then the numbers and the threshold that fits them.
    const result = element('div', { className: 'set-embed-result', role: 'status', 'aria-live': 'polite' });
    const showResult = state => {
      result.replaceChildren();
      result.classList.toggle('danger', Boolean(state?.error));
      if (!state) return;
      if (state.busy) {
        const bar = element('div', { className: 'set-embed-bar', role: 'progressbar', 'aria-label': 'Загрузка модели' }, [element('i')]);
        if (state.percent != null) { bar.querySelector('i').style.width = `${state.percent}%`; bar.classList.add('determinate'); }
        result.append(element('p', { text: `⏳ ${state.text}` }), bar);
        return;
      }
      if (state.error) { result.append(element('p', { text: `⚠ ${state.error}` })); return; }
      if (state.plain) { result.append(element('p', { text: `✅ ${state.text}` })); return; }
      result.append(
        element('p', { text: `✅ ${state.text}` }),
        element('p', { text: `Сходство близкой по смыслу пары: ${state.near.toFixed(2)}, далёкой: ${state.away.toFixed(2)}. У каждой модели своя шкала, поэтому порог ставят между этими числами.` }),
        element('div', { className: 'row' }, [
          element('strong', { text: `Подходящий порог: ${state.suggested.toFixed(2)}` }),
          button(`Поставить ${state.suggested.toFixed(2)}`, 'btn small', () => { threshold.value = String(state.suggested); setStatus(`Порог ${state.suggested.toFixed(2)} в поле, не забудьте «Сохранить»`); }, 'Вписать этот порог в поле выше'),
        ]),
        element('p', { className: 'muted', style: { fontSize: '11px' }, text: 'Выше порога хедканоны, вехи и записи считаются подходящими сцене. Слишком высокий порог оставит сцену без подсказок, слишком низкий пустит в запрос лишнее.' }),
      );
    };
    showResult(embedTestState);
    const test = button('Проверить', 'btn', async () => {
      test.disabled = true;
      const local = mode.value === 'local';
      embedTestState = { busy: true, text: local ? 'Загружаю модель… первый раз это может занять минуту, дальше она берётся из кэша браузера' : 'Проверяю API эмбеддингов…' };
      showResult(embedTestState);
      const stop = local ? onEmbeddingProgress(info => {
        embedTestState = info.stage === 'ready'
          ? { busy: true, text: 'Модель загружена, считаю пример…' }
          : { busy: true, percent: info.percent, text: `Скачиваю модель: ${info.percent}%${info.totalMb ? ` (${info.loadedMb.toFixed(0)} из ${info.totalMb.toFixed(0)} МБ)` : ''}` };
        showResult(embedTestState);
      }) : () => {};
      try {
        const answer = await facade.invoke('onTestEmbeddings', { embeddings: collect() });
        // an old answer was one line of text; a new one carries the numbers
        embedTestState = typeof answer === 'string' ? { text: answer, plain: true } : answer;
        showResult(embedTestState);
        setStatus(embedTestState.text);
      } catch (error) {
        embedTestState = { error: error?.message || 'Эмбеддинги не работают' };
        showResult(embedTestState);
        setStatus(embedTestState.error, true);
      } finally { stop(); test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: { embeddings: collect() } }, 'settings-change');
      setStatus('Смысловой поиск сохранён');
    });
    card.append(field('Источник', mode), localBlock, apiBlock, commonBlock, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]), result);
    return card;
  }

  /** Auxiliary model for the extension's own requests: a SillyTavern profile or a custom URL. */
  function renderAuxApi() {
    const aux = { ...(ctx.snapshot.settings?.aux ?? {}) };
    aux.purposes = { ...(aux.purposes ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Вспомогательный API' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Анализ и генерация расширения могут идти через отдельную, более дешёвую модель, не нагружая основной API.' }),
    ]);
    // Who does what right now (as saved): so it is clear which model translates, analyses and writes.
    const whoList = Object.entries(facade.invoke('onAuxPurposes', {}) ?? {}).map(([key, label]) => element('li', {}, [element('b', { text: `${label}: ` }), String(facade.invoke('onWhoDoes', { purpose: key }) ?? '')]));
    if (whoList.length) card.append(element('div', { className: 'field' }, [element('label', { text: 'Кто что делает сейчас' }), element('ul', { className: 'muted', style: { fontSize: '12px', margin: '0', paddingLeft: '18px' } }, whoList)]));
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const mode = element('select', { 'aria-label': 'Режим вспомогательного API' });
    for (const [value, text] of [['off', 'Выключен — всё через основной API'], ['profile', 'Профиль подключения SillyTavern'], ['custom', 'Свой URL (OpenAI-совместимый)']]) {
      mode.append(element('option', { value, text, selected: (aux.mode || 'off') === value }));
    }

    const profileSelect = element('select', { 'aria-label': 'Профиль подключения' });
    const fillProfiles = () => {
      const profiles = facade.invoke('onAuxProfiles', {}) ?? [];
      profileSelect.replaceChildren(element('option', { value: '', text: profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
        ...profiles.map(profile => element('option', { value: profile.id, text: profile.name, selected: profile.id === aux.profileId })));
    };
    fillProfiles();
    const profileBlock = element('div', {}, [
      field('Профиль', profileSelect, 'Ключ хранится в секретах SillyTavern, запрос идёт через её сервер. Профиль создаётся в Connection Manager (значок вилки в верхней панели таверны).'),
      button('Обновить список профилей', 'btn', fillProfiles),
    ]);

    const url = element('input', { type: 'text', value: aux.url ?? '', placeholder: 'https://api.openai.com/v1', 'aria-label': 'URL API' });
    const key = element('input', { type: 'password', value: aux.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const modelList = element('datalist', { id: nextControlId('rs-aux-models') });
    const model = element('input', { type: 'text', value: aux.model ?? '', 'aria-label': 'Модель' });
    model.setAttribute('list', modelList.id);
    const fetchModels = button('Получить модели', 'btn', async () => {
      fetchModels.disabled = true;
      try {
        const models = await facade.invoke('onFetchAuxModels', { url: url.value, key: key.value });
        modelList.replaceChildren(...models.map(id => element('option', { value: id })));
        setStatus(`Моделей найдено: ${models.length} — выберите в поле «Модель»`);
      } catch (error) { setStatus(error?.message || 'Не удалось получить список моделей', true); }
      finally { fetchModels.disabled = false; }
    });
    const customBlock = element('div', {}, [
      field('URL API', url, 'Базовый адрес OpenAI-совместимой точки, например https://api.openai.com/v1'),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]),
        'Хранится в настройках расширений SillyTavern на этом сервере; в журнал диагностики и экспорт чата не попадает. Запросы идут через сервер SillyTavern, поэтому блокировок CORS нет; в секреты таверны ключ не записывается.'),
      field('Модель', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [model, fetchModels]), 'Заполните URL и ключ, затем получите список моделей.'),
      modelList,
    ]);

    const purposes = element('div', { className: 'stack' });
    for (const [purposeKey, label] of Object.entries(facade.invoke('onAuxPurposes', {}) ?? {})) {
      const input = element('input', { type: 'checkbox', checked: aux.purposes[purposeKey] !== false });
      input.addEventListener('change', () => { aux.purposes[purposeKey] = input.checked; });
      purposes.append(element('label', { className: 'roster-item' }, [input, label]));
    }
    const fallback = element('input', { type: 'checkbox', checked: Boolean(aux.fallbackToMain) });
    const maxTokens = element('input', { type: 'number', min: 256, max: 32000, value: aux.maxTokens ?? 4096, 'aria-label': 'Максимум токенов ответа' });
    const noThinking = element('input', { type: 'checkbox', checked: aux.noThinking !== false });
    customBlock.append(
      element('label', { className: 'roster-item', style: { margin: '10px 0 0' } }, [noThinking, 'Без размышлений (только OpenRouter)']),
      element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: 'Модель отвечает сразу: быстрее и дешевле, и ответ не пропадает из-за того, что все токены ушли на раздумья. Снимите, если качество ответов вас не устраивает.' }),
    );
    const commonBlock = element('div', {}, [
      field('Через вспомогательный API идут:', purposes),
      element('label', { className: 'roster-item', style: { margin: '10px 0' } }, [fallback, 'При ошибке вспомогательного API отправить запрос в основной API']),
      field('Максимум токенов ответа', maxTokens, 'Модели с размышлениями тратят токены и на них — не ставьте слишком мало.'),
    ]);

    const collect = () => ({
      mode: mode.value, profileId: profileSelect.value, url: url.value, key: key.value, model: model.value,
      maxTokens: Number(maxTokens.value), fallbackToMain: fallback.checked, noThinking: noThinking.checked, purposes: { ...aux.purposes },
    });
    const sync = () => {
      profileBlock.hidden = mode.value !== 'profile';
      customBlock.hidden = mode.value !== 'custom';
      commonBlock.hidden = mode.value === 'off';
    };
    mode.addEventListener('change', sync);
    sync();
    const test = button('Проверить', 'btn', async () => {
      test.disabled = true;
      setStatus('Проверяю вспомогательный API…');
      try { setStatus(await facade.invoke('onTestAux', { aux: collect() })); }
      catch (error) { setStatus(error?.message || 'Вспомогательный API не ответил', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: { aux: collect() } }, 'settings-change');
      setStatus('Вспомогательный API сохранён');
    });
    card.append(field('Режим', mode), profileBlock, customBlock, commonBlock, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** The model for translation: one for every translation there is. The same fields as the auxiliary API: a profile or a URL, a key, a model, a check. */
  function renderTranslateApi() {
    const own = { mode: 'off', ...(ctx.snapshot.settings?.translate ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Модель для перевода' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Одна модель на весь перевод на английский: карточки персонажей, гардероб, локации и вещи, записи лорбука. Модель не выбрана: переводит модель основного профиля (модель чата).' }),
      element('p', { className: 'ku-note', style: { fontSize: '12px', margin: '0 0 8px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--rs-accent, var(--SmartThemeQuoteColor))' }, text: '⚠ Обратите внимание: вспомогательная модель переводом не занимается. Если здесь ничего не выбрано, переводит модель основного профиля.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const mode = element('select', { 'aria-label': 'Режим модели для перевода' });
    for (const [value, text] of [['off', 'Не выбрана: переводит модель основного профиля'], ['profile', 'Профиль подключения SillyTavern'], ['custom', 'Свой URL (OpenAI-совместимый)']]) {
      mode.append(element('option', { value, text, selected: own.mode === value }));
    }
    const profileSelect = element('select', { 'aria-label': 'Профиль для перевода' });
    const fillProfiles = () => {
      const profiles = facade.invoke('onAuxProfiles', {}) ?? [];
      profileSelect.replaceChildren(element('option', { value: '', text: profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
        ...profiles.map(profile => element('option', { value: profile.id, text: profile.name, selected: profile.id === own.profileId })));
    };
    fillProfiles();
    const profileBlock = element('div', {}, [
      field('Профиль', profileSelect, 'Профиль создаётся в Connection Manager (значок вилки в верхней панели таверны). Ключ хранится в секретах SillyTavern.'),
      button('Обновить список профилей', 'btn', fillProfiles),
    ]);
    const url = element('input', { type: 'text', value: own.url ?? '', placeholder: 'https://api.openai.com/v1', 'aria-label': 'URL API перевода' });
    const key = element('input', { type: 'password', value: own.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API перевода' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const modelList = element('datalist', { id: nextControlId('rs-tr-models') });
    const model = element('input', { type: 'text', value: own.model ?? '', 'aria-label': 'Модель для перевода' });
    model.setAttribute('list', modelList.id);
    const fetchModels = button('Получить модели', 'btn', async () => {
      fetchModels.disabled = true;
      try {
        const models = await facade.invoke('onFetchAuxModels', { url: url.value, key: key.value });
        modelList.replaceChildren(...models.map(id => element('option', { value: id })));
        setStatus(`Моделей найдено: ${models.length}: выберите в поле «Модель»`);
      } catch (error) { setStatus(error?.message || 'Не удалось получить список моделей', true); }
      finally { fetchModels.disabled = false; }
    });
    const customBlock = element('div', {}, [
      field('URL API', url, 'Базовый адрес OpenAI-совместимой точки, например https://api.openai.com/v1'),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]), 'Хранится в настройках расширений SillyTavern на этом сервере. Запросы идут через сервер SillyTavern.'),
      field('Модель', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [model, fetchModels]), 'Заполните URL и ключ, затем получите список моделей.'),
      modelList,
    ]);
    const maxTokens = element('input', { type: 'number', min: 256, max: 32000, value: own.maxTokens ?? 4096, 'aria-label': 'Максимум токенов ответа перевода' });
    const common = field('Максимум токенов ответа', maxTokens, 'Длинная запись переводится по частям; модели с размышлениями тратят токены и на них.');
    const collect = () => ({ mode: mode.value, profileId: profileSelect.value, url: url.value, key: key.value, model: model.value, maxTokens: Number(maxTokens.value) });
    const sync = () => { profileBlock.hidden = mode.value !== 'profile'; customBlock.hidden = mode.value !== 'custom'; common.hidden = mode.value === 'off'; };
    mode.addEventListener('change', sync);
    sync();
    const test = button('Проверить', 'btn', async () => {
      test.disabled = true;
      setStatus('Проверяю модель для перевода…');
      try { setStatus(await facade.invoke('onTestTranslate', { translate: collect() })); }
      catch (error) { setStatus(error?.message || 'Модель для перевода не ответила', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: { translate: collect() } }, 'settings-change');
      setStatus('Модель для перевода сохранена');
    });
    card.append(field('Режим', mode), profileBlock, customBlock, common, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** «Мир» в окне Сиесты: a model of its own for her answers, and which embeddings it searches with. */
  function renderAskApi() {
    const own = { mode: 'off', ...(ctx.snapshot.settings?.askModel ?? {}) };
    const sense = { sense: 'shared', ...(ctx.snapshot.settings?.askWorld ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Сиеста: своя модель' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Эта модель отвечает за всё, что делает Сиеста сама: разговор с ней, суфлёр, вопросы о мире, проверка перевода. Она не зависит от модели, которая пишет историю: выберите здесь профиль или свой адрес, и Сиеста сможет отвечать, пока рассказчик пишет пост. Если оставить «как у вспомогательного API», а он выключен, она отвечает основной моделью чата. На один вопрос о большом мире уходит 2–3 запроса.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const choose = (label, options, value) => element('select', { 'aria-label': label }, options.map(([id, text]) => element('option', { value: id, text, selected: id === value })));
    const mode = choose('Модель Сиесты', [['off', 'Как у вспомогательного API (галочка «Сиеста (вопросы к энциклопедии)»)'], ['main', 'Модель чата (основная)'], ['profile', 'Профиль подключения SillyTavern'], ['custom', 'Свой URL (OpenAI-совместимый)']], own.mode);
    const profileSelect = element('select', { 'aria-label': 'Профиль Сиесты' });
    const fillProfiles = () => {
      const profiles = facade.invoke('onAuxProfiles', {}) ?? [];
      profileSelect.replaceChildren(element('option', { value: '', text: profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
        ...profiles.map(profile => element('option', { value: profile.id, text: profile.name, selected: profile.id === own.profileId })));
    };
    fillProfiles();
    const profileBlock = element('div', {}, [
      field('Профиль', profileSelect, 'Профиль создаётся в Connection Manager (значок вилки в верхней панели таверны). Ключ хранится в секретах SillyTavern.'),
      button('Обновить список профилей', 'btn', fillProfiles),
    ]);
    const url = element('input', { type: 'text', value: own.url ?? '', placeholder: 'https://api.openai.com/v1', 'aria-label': 'URL API Сиесты' });
    const key = element('input', { type: 'password', value: own.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API Сиесты' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const modelList = element('datalist', { id: nextControlId('rs-ask-models') });
    const model = element('input', { type: 'text', value: own.model ?? '', 'aria-label': 'Название модели Сиесты' });
    model.setAttribute('list', modelList.id);
    const fetchModels = button('Получить модели', 'btn', async () => {
      fetchModels.disabled = true;
      try {
        const models = await facade.invoke('onFetchAuxModels', { url: url.value, key: key.value });
        modelList.replaceChildren(...models.map(id => element('option', { value: id })));
        setStatus(`Моделей найдено: ${models.length}: выберите в поле «Модель»`);
      } catch (error) { setStatus(error?.message || 'Не удалось получить список моделей', true); }
      finally { fetchModels.disabled = false; }
    });
    const noThinking = element('input', { type: 'checkbox', checked: Boolean(own.noThinking) });
    const customBlock = element('div', {}, [
      field('URL API', url, 'Базовый адрес OpenAI-совместимой точки, например https://api.openai.com/v1'),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]), 'Хранится в настройках расширений SillyTavern на этом сервере. Запросы идут через сервер SillyTavern.'),
      field('Модель', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [model, fetchModels]), 'Заполните URL и ключ, затем получите список моделей.'),
      modelList,
      element('label', { className: 'roster-item', style: { margin: '10px 0 0' } }, [noThinking, 'Без размышлений (только OpenRouter): быстрее, но глупее']),
    ]);
    const maxTokens = element('input', { type: 'number', min: 256, max: 32000, value: own.maxTokens ?? 6000, 'aria-label': 'Максимум токенов ответа Сиесты' });
    const common = field('Максимум токенов ответа', maxTokens, 'Модели с размышлениями тратят токены и на них — не ставьте слишком мало.');
    const search = choose('Поиск по смыслу для Сиесты', [['shared', 'Как в «Смысловом поиске» ниже'], ['local', 'Своя локальная модель в браузере'], ['off', 'Выключен — искать только по словам']], sense.sense);
    const senseModel = element('select', { 'aria-label': 'Локальная модель смысла для Сиесты' });
    for (const item of facade.invoke('onLocalEmbeddingModels', {}) ?? []) senseModel.append(element('option', { value: item.id, text: item.label, selected: item.id === sense.senseModel }));
    const senseBlock = field('Локальная модель', senseModel, 'Скачивается один раз. Первый вопрос о большом мире считается долго (минуты), дальше числа берутся из памяти браузера.');
    const shared = ctx.snapshot.settings?.embeddings?.mode ?? 'off';
    const sharedNote = element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: shared === 'off' ? 'Сейчас «Смысловой поиск» выключен: он ищет только по словам. Включите его ниже или выберите здесь свою локальную модель.' : 'Сейчас «Смысловой поиск» включён: он ищет и по словам, и по смыслу.' });
    const collect = () => ({
      askModel: { mode: mode.value, profileId: profileSelect.value, url: url.value, key: key.value, model: model.value, maxTokens: Number(maxTokens.value), noThinking: noThinking.checked },
      askSense: { sense: search.value, senseModel: senseModel.value },
    });
    const sync = () => {
      profileBlock.hidden = mode.value !== 'profile';
      customBlock.hidden = mode.value !== 'custom';
      common.hidden = mode.value !== 'profile' && mode.value !== 'custom';
      senseBlock.hidden = search.value !== 'local';
      sharedNote.hidden = search.value !== 'shared';
    };
    mode.addEventListener('change', sync);
    search.addEventListener('change', sync);
    sync();
    const test = button('Проверить модель', 'btn', async () => {
      test.disabled = true;
      setStatus('Проверяю модель Сиесты…');
      try { setStatus(await facade.invoke('onTestAskModel', collect())); }
      catch (error) { setStatus(error?.message || 'Модель не ответила', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: collect() }, 'settings-change');
      setStatus('Настройки Сиесты сохранены');
    });
    card.append(field('Модель', mode), profileBlock, customBlock, common, field('Поиск по смыслу (эмбеддинги)', search), sharedNote, senseBlock, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** «Кто где» отдельным запросом: a cheap model that only keeps the placement of people. */
  function renderWhereApi() {
    const own = { mode: 'off', ...(ctx.snapshot.settings?.whereModel ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: '«Кто где»: отдельный запрос' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Расстановку («где стоит, что в руках, кто наверху») обычно пишет основной анализ вместе с десятком других задач и иногда путает её. Здесь её можно отдать отдельной дешёвой модели (например, DeepSeek): она получает только прошлую расстановку, список героев и новый текст и больше ничего не делает. Это один дополнительный запрос на ответ. Если он не удался, берётся расстановка основного анализа.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const choose = (label, options, value) => element('select', { 'aria-label': label }, options.map(([id, text]) => element('option', { value: id, text, selected: id === value })));
    const mode = choose('Модель «Кто где»', [['off', 'Выключено: расстановку пишет основной анализ'], ['main', 'Отдельный запрос к модели чата'], ['profile', 'Профиль подключения (Connection Manager)'], ['custom', 'Свой адрес API']], own.mode);
    const profileSelect = element('select', { 'aria-label': 'Профиль «Кто где»' });
    const fillProfiles = () => {
      const profiles = facade.invoke('onAuxProfiles', {}) ?? [];
      profileSelect.replaceChildren(element('option', { value: '', text: profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
        ...profiles.map(profile => element('option', { value: profile.id, text: profile.name, selected: profile.id === own.profileId })));
    };
    fillProfiles();
    const profileBlock = element('div', {}, [field('Профиль', profileSelect, 'Профиль создаётся в Connection Manager (значок вилки в верхней панели таверны).'), button('Обновить список профилей', 'btn', fillProfiles)]);
    const url = element('input', { type: 'text', value: own.url ?? '', placeholder: 'https://openrouter.ai/api/v1', 'aria-label': 'URL API «Кто где»' });
    const key = element('input', { type: 'password', value: own.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API «Кто где»' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const modelList = element('datalist', { id: nextControlId('rs-where-models') });
    const model = element('input', { type: 'text', value: own.model ?? '', 'aria-label': 'Название модели «Кто где»' });
    model.setAttribute('list', modelList.id);
    const fetchModels = button('Получить модели', 'btn', async () => {
      fetchModels.disabled = true;
      try {
        const models = await facade.invoke('onFetchAuxModels', { url: url.value, key: key.value });
        modelList.replaceChildren(...models.map(id => element('option', { value: id })));
        setStatus(`Моделей найдено: ${models.length}: выберите в поле «Модель»`);
      } catch (error) { setStatus(error?.message || 'Не удалось получить список моделей', true); }
      finally { fetchModels.disabled = false; }
    });
    const noThinking = element('input', { type: 'checkbox', checked: own.noThinking !== false });
    const customBlock = element('div', {}, [
      field('URL API', url, 'Базовый адрес OpenAI-совместимой точки.'),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]), 'Хранится в настройках расширений SillyTavern на этом сервере.'),
      field('Модель', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [model, fetchModels]), 'Заполните URL и ключ, затем получите список моделей.'),
      modelList,
      element('label', { className: 'roster-item', style: { margin: '10px 0 0' } }, [noThinking, 'Без размышлений (только OpenRouter): быстрее и дешевле, для расстановки хватает']),
    ]);
    const maxTokens = element('input', { type: 'number', min: 256, max: 32000, value: own.maxTokens ?? 2000, 'aria-label': 'Максимум токенов ответа «Кто где»' });
    const common = field('Максимум токенов ответа', maxTokens, 'Ответ короткий: 1000–2000 хватает. Модели с размышлениями тратят токены и на них.');
    const collect = () => ({ whereModel: { mode: mode.value, profileId: profileSelect.value, url: url.value, key: key.value, model: model.value, maxTokens: Number(maxTokens.value), noThinking: noThinking.checked } });
    const sync = () => {
      profileBlock.hidden = mode.value !== 'profile';
      customBlock.hidden = mode.value !== 'custom';
      common.hidden = mode.value !== 'profile' && mode.value !== 'custom';
    };
    mode.addEventListener('change', sync);
    sync();
    const test = button('Проверить модель', 'btn', async () => {
      test.disabled = true;
      setStatus('Проверяю модель «Кто где»…');
      try { setStatus(await facade.invoke('onTestWhereModel', collect())); }
      catch (error) { setStatus(error?.message || 'Модель не ответила', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: collect() }, 'settings-change');
      setStatus('Настройки «Кто где» сохранены');
    });
    card.append(field('Модель', mode), profileBlock, customBlock, common, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** «Углубить характер»: the model that rewrites the character section of a card. */
  function renderDeepApi() {
    const own = { mode: 'off', ...(ctx.snapshot.settings?.deepModel ?? {}) };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Кнопка «Углубить характер»' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Кнопка стоит в карточке персонажа, в разделе «Характер». Нажимается редко, поэтому сюда можно поставить модель поумнее: на расход в чате она не влияет.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const choose = (label, options, value) => element('select', { 'aria-label': label }, options.map(([id, text]) => element('option', { value: id, text, selected: id === value })));
    const mode = choose('Модель «Углубить характер»', [['off', 'Та же, что пишет разделы карточек'], ['main', 'Модель чата (основная)'], ['profile', 'Профиль подключения (Connection Manager)'], ['custom', 'Свой адрес API']], own.mode);
    const profileSelect = element('select', { 'aria-label': 'Профиль «Углубить характер»' });
    const fillProfiles = () => {
      const profiles = facade.invoke('onAuxProfiles', {}) ?? [];
      profileSelect.replaceChildren(element('option', { value: '', text: profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
        ...profiles.map(profile => element('option', { value: profile.id, text: profile.name, selected: profile.id === own.profileId })));
    };
    fillProfiles();
    const profileBlock = element('div', {}, [field('Профиль', profileSelect, 'Профиль создаётся в Connection Manager (значок вилки в верхней панели таверны).'), button('Обновить список профилей', 'btn', fillProfiles)]);
    const url = element('input', { type: 'text', value: own.url ?? '', placeholder: 'https://openrouter.ai/api/v1', 'aria-label': 'URL API «Углубить характер»' });
    const key = element('input', { type: 'password', value: own.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API «Углубить характер»' });
    const reveal = button('👁', 'icon', () => { key.type = key.type === 'password' ? 'text' : 'password'; }, 'Показать или скрыть ключ');
    const modelList = element('datalist', { id: nextControlId('rs-deep-models') });
    const model = element('input', { type: 'text', value: own.model ?? '', 'aria-label': 'Название модели «Углубить характер»' });
    model.setAttribute('list', modelList.id);
    const fetchModels = button('Получить модели', 'btn', async () => {
      fetchModels.disabled = true;
      try {
        const models = await facade.invoke('onFetchAuxModels', { url: url.value, key: key.value });
        modelList.replaceChildren(...models.map(id => element('option', { value: id })));
        setStatus(`Моделей найдено: ${models.length}: выберите в поле «Модель»`);
      } catch (error) { setStatus(error?.message || 'Не удалось получить список моделей', true); }
      finally { fetchModels.disabled = false; }
    });
    const noThinking = element('input', { type: 'checkbox', checked: Boolean(own.noThinking) });
    const customBlock = element('div', {}, [
      field('URL API', url, 'Базовый адрес OpenAI-совместимой точки.'),
      field('Ключ API', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [key, reveal]), 'Хранится в настройках расширений SillyTavern на этом сервере.'),
      field('Модель', element('div', { className: 'row', style: { flexWrap: 'nowrap' } }, [model, fetchModels]), 'Заполните URL и ключ, затем получите список моделей.'),
      modelList,
      element('label', { className: 'roster-item', style: { margin: '10px 0 0' } }, [noThinking, 'Без размышлений (только OpenRouter): быстрее, но характер выйдет проще']),
    ]);
    const maxTokens = element('input', { type: 'number', min: 256, max: 32000, value: own.maxTokens ?? 6000, 'aria-label': 'Максимум токенов ответа «Углубить характер»' });
    const common = field('Максимум токенов ответа', maxTokens, 'Сам текст короткий, но модели с размышлениями тратят токены и на них: 6000 обычно хватает.');
    const collect = () => ({ deepModel: { mode: mode.value, profileId: profileSelect.value, url: url.value, key: key.value, model: model.value, maxTokens: Number(maxTokens.value), noThinking: noThinking.checked } });
    const sync = () => {
      profileBlock.hidden = mode.value !== 'profile';
      customBlock.hidden = mode.value !== 'custom';
      common.hidden = mode.value !== 'profile' && mode.value !== 'custom';
    };
    mode.addEventListener('change', sync);
    sync();
    const test = button('Проверить модель', 'btn', async () => {
      test.disabled = true;
      setStatus('Проверяю модель «Углубить характер»…');
      try { setStatus(await facade.invoke('onTestDeepModel', collect())); }
      catch (error) { setStatus(error?.message || 'Модель не ответила', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: collect() }, 'settings-change');
      setStatus('Настройки «Углубить характер» сохранены');
    });
    card.append(field('Модель', mode), profileBlock, customBlock, common, element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** Which model describes wardrobe pictures: the chat's own, a profile, or an endpoint of its own. */
  function renderVisionApi() {
    const choices = ctx.snapshot.visionChoices ?? { settings: { mode: 'main' }, profiles: [], mainChatCompletion: false, mainModel: '' };
    const vision = { ...choices.settings };
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Картинки: описание по картинке' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Одна модель для всего: карточки гардероба, локации и вещи библиотеки. Она смотрит на картинку и пишет описание. Не все модели видят картинки — проверьте кнопкой.' }),
    ]);
    const field = (label, control, hint) => element('div', { className: 'field' }, [
      element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
    ]);
    const mode = element('select', { 'aria-label': 'Чем описывать картинки' });
    for (const [value, text] of [['main', 'Как у таверны — модель чата'], ['profile', 'Профиль подключения SillyTavern'], ['custom', 'Свой URL (OpenAI-совместимый)']]) {
      mode.append(element('option', { value, text, selected: vision.mode === value }));
    }
    const mainNote = element('p', { className: 'muted', style: { fontSize: '11px', margin: '4px 0 0' }, text: choices.mainChatCompletion
      ? `Сейчас: ${choices.mainModel || 'модель чата'}. Сменится вместе с моделью таверны.`
      : 'Сейчас в таверне не Chat Completion API — этот режим не сработает. Выберите профиль или свой URL.' });
    const profile = element('select', { 'aria-label': 'Профиль для картинок' }, [
      element('option', { value: '', text: choices.profiles.length ? 'Выберите профиль' : 'Профилей нет' }),
      ...choices.profiles.map(item => element('option', { value: item.id, text: item.name, selected: item.id === vision.profileId })),
    ]);
    const url = element('input', { type: 'text', value: vision.url ?? '', placeholder: 'https://api.openai.com/v1', 'aria-label': 'URL API для картинок' });
    const key = element('input', { type: 'password', value: vision.key ?? '', autocomplete: 'off', 'aria-label': 'Ключ API для картинок' });
    const model = element('input', { type: 'text', value: vision.model ?? '', 'aria-label': 'Модель для картинок', placeholder: 'например gpt-4o-mini' });
    const maxTokens = element('input', { type: 'number', min: 200, max: 4000, value: vision.maxTokens ?? 700, 'aria-label': 'Максимум токенов описания' });
    const profileBlock = field('Профиль', profile, 'Профиль создаётся в Connection Manager. В нём должна быть модель, которая видит картинки.');
    const customBlock = element('div', {}, [field('URL API', url), field('Ключ API', key, 'Хранится в настройках расширений на этом сервере, запрос идёт через сервер таверны.'), field('Модель', model)]);
    const sync = () => {
      mainNote.hidden = mode.value !== 'main';
      profileBlock.hidden = mode.value !== 'profile';
      customBlock.hidden = mode.value !== 'custom';
    };
    mode.addEventListener('change', sync);
    sync();
    const collect = () => ({ mode: mode.value, profileId: profile.value, url: url.value, key: key.value, model: model.value, maxTokens: Number(maxTokens.value) });
    const test = button('Проверить', 'btn', async () => {
      test.disabled = true;
      setStatus('Показываю модели красный квадрат…');
      try { setStatus(await facade.invoke('onTestVision', { vision: collect() })); }
      catch (error) { setStatus(error?.message || 'Модель не ответила', true); }
      finally { test.disabled = false; }
    });
    const save = button('Сохранить', 'btn primary', () => {
      act('onSettingsChange', { settings: { wardrobeVision: collect() } }, 'settings-change');
      setStatus('Модель для картинок сохранена');
    });
    card.append(field('Чем описывать', mode), mainNote, profileBlock, customBlock, field('Максимум токенов описания', maxTokens),
      element('div', { className: 'row', style: { marginTop: '10px' } }, [save, test]));
    return card;
  }

  /** Last answer of onImageStorageStatus: the card draws from it at once, then asks again. */
  let imageStorageInfo = null;

  /** Where pictures live: the tavern's user/images or a folder on the computer (server plugin kulisy-images). */
  function renderImageStorage() {
    const card = element('div', { className: 'card settings' }, [
      element('h3', { text: 'Где хранить картинки' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Картинки гардероба и библиотеки. Новые картинки сохраняются туда, что выбрано здесь; уже сохранённые остаются на месте, пока их не перенести кнопкой ниже.' }),
    ]);
    const body = element('div', {});
    card.append(body);

    const draw = cached => {
      body.replaceChildren();
      if (!cached) { body.append(element('p', { className: 'muted', text: 'Проверяю плагин…' })); return; }
      // The choice itself comes from the snapshot: it is fresher than the last plugin answer.
      const info = { ...cached, storage: ctx.snapshot.settings?.imageStorage ?? cached.storage };
      const plugin = info.plugin ?? { installed: false };
      const field = (label, control, hint) => element('div', { className: 'field' }, [
        element('label', { text: label }), control, ...(hint ? [element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: hint })] : []),
      ]);
      const mode = element('select', { 'aria-label': 'Где хранить картинки' }, [
        element('option', { value: 'server', text: 'На сервере таверны (user/images)', selected: info.storage !== 'folder' }),
        element('option', { value: 'folder', text: 'В папке на компьютере', selected: info.storage === 'folder', disabled: !plugin.installed }),
      ]);
      mode.addEventListener('change', () => {
        if (mode.value === 'folder' && !plugin.ready) {
          mode.value = 'server';
          setStatus(plugin.error || 'Сначала выберите папку.', true);
          return;
        }
        act('onSettingsChange', { settings: { imageStorage: mode.value } }, 'settings-change');
        setStatus(mode.value === 'folder' ? 'Новые картинки пойдут в папку' : 'Новые картинки пойдут на сервер таверны');
      });
      body.append(field('Куда сохранять новые картинки', mode));

      if (!plugin.installed) {
        body.append(element('p', { className: 'muted', style: { fontSize: '11px' }, text: 'Папка на компьютере работает через серверный плагин «kulisy-images». Чтобы его поставить: скопируйте папку server-plugin/kulisy-images из расширения в SillyTavern/plugins/, в config.yaml поставьте enableServerPlugins: true и перезапустите таверну. Подробно — в РУКОВОДСТВЕ, раздел «Картинки в папке на компьютере».' }));
      } else {
        const path = element('input', { type: 'text', value: plugin.folder ?? '', placeholder: 'D:\\Картинки\\Закулисье', 'aria-label': 'Папка для картинок', disabled: !plugin.admin });
        const state = element('p', { className: 'muted', style: { fontSize: '11px', margin: '4px 0 0' }, text: plugin.ready
          ? `Плагин${plugin.version ? ` ${plugin.version}` : ''} работает, папка доступна. Внутри неё лежат подпапки kulisy-wardrobe и kulisy-library.`
          : `Плагин работает, но: ${plugin.error || 'папка не выбрана.'}` });
        const save = button('Сохранить папку', 'btn primary', async () => {
          save.disabled = true;
          try {
            const saved = await facade.invoke('onSetImageFolder', { folder: path.value });
            setStatus(saved ? `Папка сохранена: ${saved}` : 'Папка забыта; картинки снова идут на сервер таверны');
            await refresh();
          } catch (error) { setStatus(error?.message || 'Папка не сохранилась', true); }
          finally { save.disabled = false; }
        });
        const row = element('div', { className: 'row', style: { marginTop: '8px', flexWrap: 'wrap', gap: '8px' } }, [save]);
        if (plugin.canBrowse && plugin.admin) {
          const browse = button('Обзор…', 'btn', async () => {
            browse.disabled = true;
            setStatus('Окно выбора папки открыто на компьютере с таверной…');
            try {
              const chosen = await facade.invoke('onBrowseImageFolder', {});
              if (chosen) { path.value = chosen; setStatus('Папка выбрана — нажмите «Сохранить папку»'); }
              else setStatus('Выбор отменён');
            } catch (error) { setStatus(error?.message || 'Окно выбора папки не открылось', true); }
            finally { browse.disabled = false; }
          });
          row.prepend(browse);
        }
        body.append(field('Папка на компьютере', path, plugin.admin ? 'Полный путь. Если перенесёте папку — укажите новое место, картинки найдутся.' : 'Менять папку может только администратор SillyTavern.'), state);
        if (plugin.admin) body.append(row);
      }

      const counts = info.counts ?? { server: 0, folder: 0 };
      body.append(element('p', { className: 'muted', style: { fontSize: '11px', margin: '12px 0 4px' }, text: `Сейчас картинок: на сервере таверны — ${counts.server}, в папке — ${counts.folder}.` }));
      const target = info.storage === 'folder' ? 'folder' : 'server';
      const elsewhere = target === 'folder' ? counts.server : counts.folder;
      if (elsewhere > 0 && (target === 'server' || plugin.ready)) {
        const move = button(target === 'folder' ? `Перенести в папку (${elsewhere})` : `Перенести на сервер таверны (${elsewhere})`, 'btn', async () => {
          move.disabled = true;
          setStatus('Переношу картинки…');
          try {
            const result = await facade.invoke('onMoveImages', { to: target });
            const notes = [`перенесено: ${result.moved}`];
            if (result.failed) notes.push(`не вышло: ${result.failed} (см. Диагностику)`);
            if (result.leftovers) notes.push(`старых копий не удалилось: ${result.leftovers}`);
            setStatus(`Готово — ${notes.join(', ')}`, Boolean(result.failed));
            await refresh();
          } catch (error) { setStatus(error?.message || 'Картинки не перенеслись', true); }
          finally { move.disabled = false; }
        });
        body.append(element('div', { className: 'row' }, [move]));
      }
    };

    async function refresh() {
      try { imageStorageInfo = await facade.invoke('onImageStorageStatus', {}); }
      catch (error) { imageStorageInfo = { storage: 'server', plugin: { installed: false }, counts: { server: 0, folder: 0 } }; setStatus(error?.message || 'Не удалось проверить плагин', true); }
      draw(imageStorageInfo);
    }

    draw(imageStorageInfo);
    refresh().catch(() => {});
    return card;
  }

  function renderDiagnostics() {
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Диагностика' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Журнал записывает, когда анализ запускался, почему пропускался и что не удалось сохранить. Если что-то работает не так — скопируйте журнал и пришлите разработчику. Ключей API и текста чата в нём нет.' }),
    ]);
    const output = element('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0 0 10px', maxHeight: '220px', overflow: 'auto', fontSize: '11px' } });
    const refresh = () => {
      try { output.textContent = facade.invoke('onGetDiagnostics', {}) || '(журнал пуст)'; }
      catch (error) { output.textContent = `Не удалось прочитать журнал: ${error?.message ?? error}`; }
    };
    refresh();
    const copy = button('Скопировать журнал', 'btn', async () => {
      refresh();
      try {
        await navigator.clipboard.writeText(output.textContent);
        setStatus('Журнал скопирован');
      } catch {
        // Clipboard API is unavailable on plain-HTTP origins (typical for a phone on LAN): select the text instead.
        const range = document.createRange();
        range.selectNodeContents(output);
        const selection = shadow.getSelection?.() ?? document.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        setStatus('Текст журнала выделен — скопируйте его вручную', true);
      }
    });
    card.append(output, element('div', { className: 'row' }, [
      copy,
      button('Обновить', 'btn', refresh),
      button('Очистить', 'btn', () => { act('onClearDiagnostics', {}); refresh(); }),
    ]));
    return card;
  }

  /**
   * Переезд со старых «Кулис» и «Пудреницы» и копия всех данных. У Закулисья те же ключи настроек и чата, поэтому на той же таверне
   * данные подхватываются сами: нужно только выключить старые расширения. Файл копии нужен, чтобы перенести всё на другой компьютер.
   */
  let moveStatus = null;
  let moveLoading = false;
  function renderMove() {
    const card = element('div', { className: 'card settings' }, [
      element('h3', { text: 'Переезд со старых Кулис и Пудреницы' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Закулисье берёт данные Кулис и Пудреницы само: карточки, локации, гардероб, имена, песни, настройки и состояние каждого чата лежат под теми же ключами. На той же таверне достаточно выключить старые расширения и перезагрузить страницу. Чтобы перенести всё на другой компьютер или в другой профиль, скачайте копию здесь и загрузите её там.' }),
    ]);
    if (!moveStatus && !moveLoading) {
      moveLoading = true;
      Promise.resolve(facade.invoke('onMoveStatus', {}))
        .then(result => { moveStatus = result ?? { old: [] }; })
        .catch(() => { moveStatus = { old: [] }; })
        .finally(() => { moveLoading = false; ctx.render(); });
    }
    const status = moveStatus;
    if (status) {
      const running = status.old.filter(item => item.enabled);
      card.append(element('p', { className: 'muted', style: running.length ? { fontSize: '12px', color: 'var(--k-warn)', fontWeight: '600' } : { fontSize: '12px' }, text: running.length
        ? `Рядом ещё включены: ${running.map(item => item.title).join(', ')}. Пока они работают, модель получает всё дважды.`
        : status.old.length ? 'Старые расширения выключены. Можно удалить их из меню расширений, когда убедитесь, что всё на месте.' : 'Старых Кулис и Пудреницы рядом нет.' }));
      if (running.length) card.append(element('div', { className: 'row' }, [button('Выключить старые Кулисы и Пудреницу', 'btn primary', async () => {
        try {
          const result = await facade.invoke('onMoveDisableOld', {});
          moveStatus = null;
          setStatus(result?.disabled?.length ? 'Выключено. Перезагрузите страницу (Ctrl+F5), чтобы старые совсем ушли.' : 'Выключать нечего');
          ctx.render();
        } catch (error) { setStatus(error?.message || 'Не удалось выключить', true); }
      }, 'Выключает старые расширения так же, как переключатель в окне расширений')]));
    }
    const importInput = element('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const result = await facade.invoke('onBackupImport', { text: await file.text() });
        if (result) setStatus('Копия загружена, страница сейчас перезагрузится');
      } catch (error) {
        setStatus(error?.message || 'Не удалось загрузить копию', true);
      } finally { importInput.value = ''; }
    });
    card.append(importInput, element('div', { className: 'row' }, [
      button('Скачать копию всех данных', 'btn', () => {
        try {
          const { data, filename } = facade.invoke('onBackupExport', {});
          downloadJson(data, filename);
          setStatus('Копия скачана. Ключи доступа к моделям в неё не входят.');
        } catch (error) { setStatus(error?.message || 'Не удалось сделать копию', true); }
      }, 'Настройки и библиотеки в один файл, без ключей доступа'),
      button('Загрузить копию из файла', 'btn', () => importInput.click(), 'Заменяет данные Закулисья на этом компьютере содержимым файла'),
    ]));
    return card;
  }

  /**
   * «Чистилка настроек»: разделы settings.json от расширений, которых уже нет. Таверна при каждом сохранении гоняет весь файл,
   * и мёртвые разделы её тормозят. Ничего не отмечено заранее; перед удалением скачивается файл, из которого всё можно вернуть.
   */
  let cleaner = null;
  let cleanerLoading = false;
  const cleanerPicked = new Set();
  function renderCleaner() {
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Чистилка настроек' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Когда расширение удаляют, его настройки остаются в файле настроек таверны навсегда, и таверна гоняет их при каждом сохранении. Здесь видно, что занимает место. Отметьте то, что осталось от удалённых расширений, и уберите. Ничего не отмечено заранее; перед удалением скачивается файл, из которого настройки можно вернуть.' }),
    ]);
    if (!cleaner && !cleanerLoading) {
      cleanerLoading = true;
      Promise.resolve(facade.invoke('onCleanerScan', {}))
        .then(result => { cleaner = result ?? { items: [], total: 0 }; })
        .catch(error => { cleaner = { items: [], total: 0, error: error?.message || String(error) }; })
        .finally(() => { cleanerLoading = false; ctx.render(); });
    }
    if (!cleaner) { card.append(element('p', { className: 'muted', text: 'Смотрю, что лежит в настройках…' })); return card; }
    const sizeText = bytes => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} МБ` : bytes >= 1024 ? `${Math.round(bytes / 1024)} КБ` : `${bytes} Б`);
    const rescan = () => { cleaner = null; cleanerPicked.clear(); ctx.render(); };
    if (cleaner.error) card.append(element('p', { className: 'muted', style: { color: 'var(--k-warn)' }, text: cleaner.error }));
    const items = cleaner.items.filter(item => item.bytes >= 512);
    const shown = items.slice(0, 60);
    card.append(element('p', { className: 'muted', style: { fontSize: '12px' }, text: `Все расширения вместе занимают в настройках ${sizeText(cleaner.total)}. Показано то, что весит от 0,5 КБ${items.length > shown.length ? ` (первые ${shown.length} по размеру)` : ''}.${cleaner.unknown ? ' Список установленных расширений недоступен: пометок «папки нет» не будет.' : ''}` }));
    const rows = shown.map(item => {
      const box = element('input', { type: 'checkbox', checked: cleanerPicked.has(item.key), 'aria-label': `Убрать ${item.key}`, style: { width: '18px', flex: '0 0 18px', margin: '0' } });
      box.addEventListener('change', () => { if (box.checked) cleanerPicked.add(item.key); else cleanerPicked.delete(item.key); ctx.render(); });
      return element('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 8px', border: '1px solid var(--k-line)', borderRadius: '8px', marginBottom: '6px', cursor: 'pointer' } }, [
        box,
        element('span', {}, [
          element('strong', { text: item.key }),
          element('span', { className: 'muted', style: { fontSize: '11px' }, text: ` · ${sizeText(item.bytes)}${cleaner.unknown ? '' : item.hasFolder ? ' · папка расширения есть' : ' · папки расширения нет'}` }),
        ]),
      ]);
    });
    if (rows.length) card.append(element('div', {}, rows));
    const orphans = shown.filter(item => !item.hasFolder).map(item => item.key);
    const picked = shown.filter(item => cleanerPicked.has(item.key));
    const freed = picked.reduce((sum, item) => sum + item.bytes, 0);
    const restoreInput = element('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    restoreInput.addEventListener('change', async () => {
      const file = restoreInput.files?.[0];
      if (!file) return;
      try {
        const result = await facade.invoke('onCleanerRestore', { text: await file.text() });
        setStatus(result.restored.length ? `Возвращено: ${result.restored.join(', ')}${result.skipped.length ? `. Уже были и не тронуты: ${result.skipped.join(', ')}` : ''}. Перезагрузите страницу.` : 'Возвращать нечего: всё из файла уже на месте');
        rescan();
      } catch (error) { setStatus(error?.message || 'Не удалось вернуть настройки', true); }
      finally { restoreInput.value = ''; }
    });
    card.append(restoreInput, element('div', { className: 'row' }, [
      ...(cleaner.unknown ? [] : [button('Отметить те, у которых папки нет', 'btn small', () => { cleanerPicked.clear(); for (const key of orphans) cleanerPicked.add(key); ctx.render(); }, 'Только подсказка: имя раздела и имя папки расширения могут не совпадать, проверьте список глазами')]),
      button('Отметить все', 'btn small', () => { for (const item of shown) cleanerPicked.add(item.key); ctx.render(); }, 'Отметит всё, что показано в списке'),
      button('Снять все', 'btn small', () => { cleanerPicked.clear(); ctx.render(); }),
      Object.assign(button(picked.length ? `Убрать выбранное: ${picked.length} (${sizeText(freed)})` : 'Убрать выбранное', 'btn primary small', async () => {
        try {
          const keys = picked.map(item => item.key);
          const { data, filename } = facade.invoke('onCleanerPrepare', { keys });
          downloadJson(data, filename);
          const result = await facade.invoke('onCleanerRemove', { keys });
          if (result === false) { setStatus('Отменено. Файл-копия уже скачан, он не нужен.'); return; }
          setStatus(`Убрано разделов: ${result.removed.length}, освобождено ${result.size}. Копия скачана.`);
          rescan();
        } catch (error) { setStatus(error?.message || 'Не удалось убрать', true); }
      }, 'Сначала скачивается файл-копия, потом разделы убираются'), { disabled: !picked.length }),
      button('Вернуть из файла', 'btn small', () => restoreInput.click(), 'Вернёт разделы из файла, который скачала чистилка; то, что уже есть, не затрёт'),
      button('Обновить список', 'btn small', rescan),
    ]));
    return card;
  }

  function renderDataTransfer() {
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Перенос данных' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Экспорт сохраняет персонажей, линии, вехи, напряжения и треугольники текущего чата в JSON-файл. Импорт заменяет ими состояние открытого чата.' }),
    ]);
    const importInput = element('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        if (file.size > 5_000_000) throw new Error('Файл импорта больше 5 МБ.');
        const data = JSON.parse(await file.text());
        const imported = await act('onImport', { data, file }, 'import');
        if (imported !== false) setStatus('Импорт завершён');
      } catch (error) {
        setStatus(error?.message || 'Не удалось импортировать данные', true);
      } finally {
        importInput.value = '';
      }
    });
    const exportButton = button('Экспорт в файл', 'btn', async () => {
      try {
        const result = await act('onExport', { snapshot: ctx.snapshot }, 'export');
        if (result !== false) downloadJson(result ?? ctx.snapshot, options.exportFilename);
        setStatus('Экспорт завершён');
      } catch (error) { setStatus(error?.message || 'Не удалось экспортировать данные', true); }
    });
    card.append(importInput, element('div', { className: 'row' }, [
      exportButton,
      button('Импорт из файла', 'btn', () => importInput.click()),
    ]));
    return card;
  }

  /**
   * Moving a chat from Horae: find its records in this chat, show what is there,
   * choose what to bring. Horae's own data stays untouched.
   */
  let horaeScan = null;
  let horaeChatKey = '';
  function renderHoraeImport() {
    const card = element('div', { className: 'card settings', style: { marginTop: '14px' } }, [
      element('h3', { text: 'Перенос из Хорае' }),
      element('p', { className: 'muted', style: { fontSize: '11px', marginTop: '0' }, text: 'Хорае хранит записи прямо в сообщениях чата, поэтому их можно перенести, даже если Хорае уже выключен. Его данные не меняются. После переноса выключите Хорае, иначе модель получит время, место и одежду дважды.' }),
    ]);
    const key = String(ctx.snapshot.chatKey ?? '');
    if (horaeChatKey !== key) { horaeScan = null; horaeChatKey = key; }
    const scan = button(horaeScan ? 'Проверить ещё раз' : 'Найти записи Хорае в этом чате', 'btn', () => {
      try { horaeScan = facade.invoke('onHoraeScan', {}); ctx.render(); }
      catch (error) { setStatus(error?.message || 'Не удалось прочитать записи Хорае', true); }
    });
    card.append(scan);
    if (!horaeScan) return card;
    if (!horaeScan.found) {
      card.append(element('p', { className: 'muted', text: 'В этом чате записей Хорае нет.' }));
      return card;
    }
    const choices = [
      ['chronicle', `Хроника Хорае → сводки Хроники Закулисья: ${[horaeScan.summaries ? `сводок ${horaeScan.summaries}` : '', horaeScan.events ? `событий сюжета ${horaeScan.events}` : ''].filter(Boolean).join(', ') || 'нет'}. События собираются в сцены; последние ${horaeScan.recent ?? 20} сообщений остаются как есть${(horaeScan.messages ?? 0) <= (horaeScan.recent ?? 20) ? ' — в этом чате пока только они, так что сводок не будет, модель видит его целиком' : ''}`, (horaeScan.summaries + (horaeScan.events ?? 0)) > 0 && (horaeScan.summaries > 0 || (horaeScan.messages ?? 0) > (horaeScan.recent ?? 20))],
      ['events', `События сюжета → «События» (кто был в сцене, тот видел): ${horaeScan.events ?? 0}`, (horaeScan.events ?? 0) > 0],
      ['unhide', `Вернуть сообщения, которые Хорае скрыл от модели: ${horaeScan.hidden ?? 0}. Сжатые сводками Закулисье прячет само, если в «Хронике» включено «прятать сжатые»`, (horaeScan.hidden ?? 0) > 0],
      ['scene', `Время и место: ${[horaeScan.clock, horaeScan.day ? `день ${horaeScan.day}` : '', horaeScan.location].filter(Boolean).join(' · ') || '—'}${horaeScan.present.length ? `; на сцене: ${horaeScan.present.join(', ')}` : ''}`, Boolean(horaeScan.clock || horaeScan.location || horaeScan.present.length)],
      ['outfits', `Одежда: ${horaeScan.outfits}`, horaeScan.outfits > 0],
      ['items', `Вещи: ${horaeScan.items}`, horaeScan.items > 0],
      ['places', `Места → библиотека, папка «Из Хорае», и включить в этом чате: ${horaeScan.places}`, horaeScan.places > 0],
      ['createCharacters', horaeScan.unknown.length ? `Создать персонажей, которых нет в Закулисье: ${horaeScan.unknown.join(', ')}` : 'Все персонажи Хорае уже есть в Закулисье', horaeScan.unknown.length > 0],
    ];
    const boxes = {};
    const list = element('div', { className: 'stack', style: { margin: '10px 0' } });
    for (const [id, label, available] of choices) {
      const input = element('input', { type: 'checkbox', checked: available, disabled: !available, 'aria-label': label });
      boxes[id] = input;
      list.append(element('label', { className: 'roster-item' }, [input, label]));
    }
    if (horaeScan.unknown.length) list.append(element('p', { className: 'muted', style: { fontSize: '11px', margin: '0' }, text: 'Без новых персонажей их одежда и вещи у них не перенесутся (вещи лягут «ни у кого», с пометкой, у кого были).' }));
    const go = button('Перенести', 'btn primary', async () => {
      go.disabled = true;
      setStatus('Переношу из Хорае…');
      try {
        const options = Object.fromEntries(Object.entries(boxes).map(([id, input]) => [id, input.checked && !input.disabled]));
        const result = await act('onHoraeImport', options, 'horae-import');
        const parts = [`изменений: ${result?.operations ?? 0}`, `сводок в хронику: ${result?.scenes ?? 0}`];
        if (result?.places) parts.push(`мест в библиотеку: ${result.places}`);
        if (result?.created?.length) parts.push(`новых персонажей: ${result.created.length}`);
        if (result?.skippedScenes) parts.push(`сводок пропущено (уже в хронике): ${result.skippedScenes}`);
        if (result?.unhidden) parts.push(`возвращено сообщений: ${result.unhidden}`);
        const chronicleOff = result?.scenes && !ctx.snapshot.settings?.chronicle?.enabled;
        setStatus(`Перенесено — ${parts.join(', ')}.${chronicleOff ? ' Хроника выключена: включите её в «Модули», чтобы модель получала сводки.' : ''} Не забудьте выключить Хорае.`);
        horaeScan = null;
      } catch (error) {
        setStatus(error?.message || 'Перенос не удался', true);
      } finally { go.disabled = false; ctx.render(); }
    });
    card.append(list, go);
    return card;
  }

  /** Jump to a settings section (from «Сейчас», the chronicle page). */
  /** Open a section of the settings; `focus`: the aria-label of a field to show (scrolled to, selected, lit up). */
  function openSettingsSection(id, { focus = '' } = {}) {
    // The settings live in the settings window of the tavern now: the Studio sends the link there.
    if (!options.embedPage && MOVED_SECTIONS[id]) { try { if (options.onMoved?.(MOVED_SECTIONS[id], { section: id, focus }) === true) return; } catch (error) { console.error('[Kulisy] Could not open the setting.', error); } }
    settingsSection = id;
    ctx.setTab('settings');
    if (!focus) return;
    setTimeout(() => {
      try {
        const input = [...ctx.shadow.querySelectorAll('input, select, textarea')].find(node => node.getAttribute('aria-label') === focus);
        if (!input) return;
        input.scrollIntoView?.({ block: 'center' });
        input.focus({ preventScroll: true });
        input.select?.();
        const row = input.closest('.set-item') ?? input;
        row.classList.add('ku-flash');
        setTimeout(() => row.classList.remove('ku-flash'), 2400);
      } catch (error) { console.warn('[Kulisy] Could not show the setting.', error); }
    }, 0);
  }

  return { openSettingsSection, renderJournal, renderSettings, headcanonStatusText, renderEmbeddings, renderAuxApi, renderDiagnostics, renderDataTransfer, renderHoraeImport };
}
