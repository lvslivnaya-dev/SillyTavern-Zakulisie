import { button, element } from '../helpers.js';
import { importNotes } from '../../integration/worlds-import.js';
import { exportWorldNotes } from '../../integration/worlds-export.js';
import { applySync, compareNotes } from '../../integration/worlds-sync.js';
import { parseSet, serializeSet } from '../../integration/vault-set.js';
import { canWriteFolder, downloadText, writeFilesToFolder } from '../../integration/folder-write.js';
import { TYPE_LABELS } from './encyclopedia.js';

/**
 * «Работа с Obsidian»: the set of templates, the world as notes, the changes from a folder or a file. It lives in the help (the tab «Obsidian и ИИ»),
 * not in the window of the encyclopedia. The world to work with is chosen right here; nothing is overwritten, what the person did not tick is not taken.
 */
export function createObsidianPanel({ ctx, enc, attempt, setStatus }) {
  const o = { worldId: '', plan: null, sync: null, pictures: true };

  /** «Мир целиком»: one file with everything the world has; loading it makes a new world. */
  function renderWholeWorld() {
    const exchange = () => enc().exchange;
    if (!exchange()) return null;
    const pictures = element('input', { type: 'checkbox', checked: o.pictures, 'aria-label': 'С картинками' });
    pictures.addEventListener('change', () => { o.pictures = pictures.checked; });
    const pick = element('input', { type: 'file', hidden: true, accept: '.json,application/json', 'aria-label': 'Файл мира' });
    pick.addEventListener('change', () => {
      const file = pick.files?.[0];
      pick.value = '';
      if (file) attempt(async () => {
        setStatus('Загружаю мир…');
        const done = await exchange().loadWorld(await file.text());
        ctx.render();
        const notes = [done.lost ? `картинок не нашлось: ${done.lost}` : '', done.skipped.length ? `не взято: ${done.skipped.join('; ')}` : ''].filter(Boolean).join('. ');
        setStatus(`Мир «${done.name}» добавлен: записей ${done.entries}, персонажей и персон ${done.cards}, картинок ${done.pictures}${notes ? `. ${notes}` : ''}`, Boolean(done.skipped.length));
      });
    });
    const world = enc().data.worlds.find(item => item.id === o.worldId);
    const save = button('Сохранить мир в файл', 'btn primary', () => attempt(async () => {
      setStatus('Собираю мир…');
      const done = await exchange().saveWorld(o.worldId, { pictures: o.pictures });
      downloadText(document, `${done.name}.zk-world.json`, done.text);
      setStatus(`Мир в файле: записей ${done.entries}, персонажей и персон ${done.cards}, картинок ${done.pictures}${done.missing ? `, не прочиталось картинок: ${done.missing}` : ''}`);
    }), world ? `Мир «${world.name}» со всеми настройками одним файлом` : 'Мир не выбран');
    save.disabled = !world;
    return element('div', { className: 'card' }, [
      element('h3', { text: 'Мир целиком' }),
      element('p', { className: 'muted ku-small keep', style: { margin: '0 0 8px' }, text: 'Для переезда и резервной копии: записи со всеми настройками, связи, дороги, карты, АУ, персонажи и персоны мира одним файлом. Загрузка всегда создаёт новый мир и ничего не перезаписывает.' }),
      element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, [
        save,
        element('label', { className: 'ke-narrator' }, [pictures, element('span', { text: 'с картинками (файл будет большим)' })]),
        button('Загрузить мир из файла', 'btn', () => pick.click(), 'Файл «….zk-world.json»'),
        pick,
      ]),
    ]);
  }

  // ---- Import from Obsidian ------------------------------------------------------------------

  /** A folder of notes picked in the browser (like the old library import): the files are read here, the cards are made by worlds-import.js. */
  function importButton() {
    const input = element('input', { type: 'file', hidden: true, multiple: true, 'aria-label': 'Папка заметок Obsidian' });
    input.setAttribute('webkitdirectory', '');
    input.addEventListener('change', () => {
      const picked = [...(input.files ?? [])];
      input.value = '';
      if (picked.length) attempt(() => planImport(picked));
    });
    const trigger = button('Импорт папки как есть', 'btn', () => input.click(), 'Выбрать папку заметок (например, Тарантрис_v2): записи добавятся в выбранный мир, ничего не перезапишется');
    return element('span', { className: 'ku-filepick' }, [trigger, input]);
  }

  async function planImport(picked) {
    planFiles(await readPicked(picked));
  }

  function planFiles(files) {
    if (!files.length) throw new Error('В этой папке нет заметок Markdown.');
    const result = importNotes(enc().data, files, { worldId: o.worldId });
    o.plan = { files, worldId: o.worldId, added: result.added, links: result.links, duplicates: result.duplicates, skipped: result.skipped };
    ctx.render();
  }

  // ---- The set for Obsidian, the world as notes ---------------------------------------------

  const SET_URL = new URL('../../../assets/Закулисье-набор.md', import.meta.url);
  const loadSet = async () => {
    const response = await fetch(SET_URL);
    if (!response.ok) throw new Error('Файл набора не найден в расширении.');
    return response.text();
  };
  const wrote = (what, result) => setStatus(`${what}: записано файлов ${result.written}${result.skipped.length ? `, уже были и остались как есть: ${result.skipped.length}` : ''}. Папка: ${result.folder || '—'}.`);

  /** The notes of the open world, with the guide and the templates, so the folder explains itself to a person and to an AI. */
  async function worldFiles() {
    const world = enc().data.worlds.find(item => item.id === o.worldId);
    if (!world) throw new Error('Мир не выбран.');
    const set = parseSet(await loadSet()).filter(file => file.path === 'Закулисье/ЧИТАЙ-МЕНЯ.md' || file.path.startsWith('Закулисье/Шаблоны/Энциклопедия/'))
      .map(file => ({ path: file.path.replace(/^Закулисье\//, ''), text: file.text }));
    return { world, files: [...exportWorldNotes(enc().data, o.worldId, { cardNames: Object.fromEntries((ctx.snapshot.locationLibrary?.characters ?? []).map(card => [card.id, card.name])) }), ...set] };
  }

  /** A file with notes (a world written as one file, or a single note) → the files in it. */
  async function filesOfFile(file) {
    if (file.size > 20_000_000) throw new Error('Файл слишком большой.');
    const text = await file.text();
    const parts = parseSet(text);
    return parts.length ? parts : [{ path: file.name, text }];
  }

  async function readPicked(picked) {
    const files = [];
    for (const file of picked) {
      if (!/\.(md|markdown)$/i.test(file.name) || file.size > 1_000_000) continue;
      try { files.push({ path: file.webkitRelativePath || file.name, text: await file.text() }); } catch (error) { console.warn('[Zakulisie] A note could not be read.', error); }
    }
    return files;
  }

  // ---- Changes from the folder: what differs from the world, shown, the person takes what they want ------------

  function planSync(files) {
    if (!files.length) throw new Error('Заметок Markdown не нашлось.');
    const plan = compareNotes(enc().data, files, { worldId: o.worldId });
    o.sync = { files, plan, addedOn: new Set(plan.added.map(item => item.id)), changesOn: new Set(plan.changed.flatMap(card => card.changes.map(change => change.id))), shown: 60 };
    ctx.render();
  }

  const CHANGE_LABELS = Object.freeze({ essence: 'Базовая информация', aliases: 'Другие названия', tags: 'Теги', words: 'Склонения', importance: 'Важность', parent: 'Находится в', kin: 'Разновидность', links: 'Новые связи', members: 'Новые члены рода' });
  const changeLabel = change => (change.kind === 'section-rule' ? `Когда уходит: «${change.title}»` : change.kind === 'section' ? `Раздел «${change.title}»` : change.kind === 'section-add' ? `Новый раздел «${change.title}»` : CHANGE_LABELS[change.kind] ?? change.title);

  function renderSync() {
    const sync = o.sync;
    const { plan } = sync;
    const world = enc().data.worlds.find(item => item.id === plan.worldId);
    const chosen = sync.addedOn.size + sync.changesOn.size;
    const redraw = () => ctx.render();
    const check = (on, label, onToggle) => {
      const box = element('input', { type: 'checkbox', checked: on, 'aria-label': label });
      box.addEventListener('click', event => event.stopPropagation());
      box.addEventListener('change', () => { onToggle(box.checked); redraw(); });
      return box;
    };
    const summary = [`Мир: «${world?.name ?? '?'}». В папке: новых карточек ${plan.added.length}, изменённых ${plan.changed.length}, без изменений ${plan.same}.`];
    if (plan.onlyHere) summary.push(`Есть в энциклопедии и нет в папке: ${plan.onlyHere}. Они остаются как есть, ничего не удаляется.`);
    if (plan.skipped.length) summary.push(`Не карточки, не беру: ${plan.skipped.length} (шаблоны, служебные и заметки без поля «тип»).`);
    const diffBox = (head, text) => element('div', { className: 'ke-diffcol' }, [element('div', { className: 'ke-difflab', text: head }), element('div', { className: 'ke-difftext', text: text || '—' })]);
    const added = plan.added.length ? [element('h4', { text: `Новые карточки (${plan.added.length})`, style: { margin: '10px 0 4px' } }),
      element('div', { className: 'ke-syncnew' }, plan.added.slice(0, 200).map(item => element('label', { className: 'ke-narrator', title: item.path }, [
        check(sync.addedOn.has(item.id), item.name, on => { if (on) sync.addedOn.add(item.id); else sync.addedOn.delete(item.id); }),
        element('span', { text: `${item.name} · ${TYPE_LABELS[item.type] ?? item.type}` }),
      ]))),
      ...(plan.added.length > 200 ? [element('p', { className: 'muted ku-small', text: `Показаны первые 200 из ${plan.added.length}; выбранные добавятся все.` })] : [])] : [];
    const changed = plan.changed.length ? [element('h4', { text: `Изменённые карточки (${plan.changed.length})`, style: { margin: '10px 0 4px' } }),
      element('p', { className: 'muted ku-small', style: { margin: '0 0 6px' }, text: 'У каждого изменения слева то, что сейчас в Закулисье, справа то, что в папке. Галочка стоит там, где будет взято из папки. Снимите её, если правильнее то, что в Закулисье (например, вы правили карточку и тут, и в Obsidian).' }),
      ...plan.changed.slice(0, sync.shown).map(card => {
        const on = card.changes.filter(change => sync.changesOn.has(change.id)).length;
        const all = element('input', { type: 'checkbox', checked: on === card.changes.length, 'aria-label': `Все изменения: ${card.name}` });
        all.indeterminate = on > 0 && on < card.changes.length;
        all.addEventListener('click', event => event.stopPropagation());
        all.addEventListener('change', () => { for (const change of card.changes) { if (all.checked) sync.changesOn.add(change.id); else sync.changesOn.delete(change.id); } redraw(); });
        return element('details', { className: 'ke-syncitem', open: card.changes.length <= 2 }, [
          element('summary', {}, [all, element('b', { text: ` ${card.name}` }), element('span', { className: 'muted ku-small', text: ` · ${TYPE_LABELS[card.type] ?? card.type} · изменений: ${card.changes.length}` })]),
          ...card.changes.map(change => element('div', { className: 'ke-syncchange' }, [
            element('label', { className: 'ke-narrator' }, [check(sync.changesOn.has(change.id), changeLabel(change), v => { if (v) sync.changesOn.add(change.id); else sync.changesOn.delete(change.id); }), element('b', { text: changeLabel(change) })]),
            element('div', { className: 'ke-diffrow' }, [diffBox('Сейчас в Закулисье', change.before), diffBox('В папке', change.after)]),
          ])),
        ]);
      }),
      ...(plan.changed.length > sync.shown ? [button(`Показать ещё (${plan.changed.length - sync.shown})`, 'btn', () => { sync.shown += 60; redraw(); })] : [])] : [];
    const nothing = !plan.added.length && !plan.changed.length;
    return element('div', { className: 'card' }, [
      element('h3', { text: 'Загрузить изменения из папки' }),
      ...summary.map(line => element('p', { className: 'muted ku-small', style: { margin: '0 0 6px' }, text: line })),
      ...(nothing ? [element('p', { text: 'Всё совпадает: в заметках нет ничего нового и ничего изменённого.' })] : [
        element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap', margin: '6px 0' } }, [
          button('Выбрать всё', 'btn small', () => { sync.addedOn = new Set(plan.added.map(item => item.id)); sync.changesOn = new Set(plan.changed.flatMap(card => card.changes.map(change => change.id))); redraw(); }),
          button('Снять всё', 'btn small', () => { sync.addedOn = new Set(); sync.changesOn = new Set(); redraw(); }),
        ]),
        ...added, ...changed,
      ]),
      element('p', { className: 'muted ku-small', style: { margin: '8px 0 6px' }, text: 'Заметка может нести: суть, другие названия, теги, склонения, разделы (по заголовкам) с правилом «когда уходит», ключевыми словами и знающими секрет, место, основной вид, связи и членов рода. Чего в заметке не написано, то не меняется; картинки и дороги из заметки не меняются никогда.' }),
      element('div', { className: 'ku-row', style: { gap: '8px' } }, [
        ...(nothing ? [] : [button(`Применить выбранное (${chosen})`, 'btn primary', () => attempt(async () => {
          let result;
          enc().apply(current => { result = applySync(current, sync.files, plan, { addedIds: sync.addedOn, changeIds: sync.changesOn }); return result.data; });
          o.sync = null;
          ctx.render();
          const bad = result.failed.length ? `. Не вышло: ${result.failed.map(item => `${item.name} (${item.title}): ${item.reason}`).join('; ')}` : '';
          setStatus(`Из папки: добавлено карточек ${result.added}, применено изменений ${result.applied}${bad}`, Boolean(result.failed.length));
        }))]),
        button(nothing ? 'Закрыть' : 'Отмена', 'btn', () => { o.sync = null; redraw(); }),
      ]),
    ]);
  }

  function renderVault() {
    const pickFile = element('input', { type: 'file', hidden: true, accept: '.md,.markdown,text/markdown,text/plain', 'aria-label': 'Файл с заметками' });
    pickFile.addEventListener('change', () => { const file = pickFile.files?.[0]; pickFile.value = ''; if (file) attempt(async () => planSync(await filesOfFile(file))); });
    const pickFolder = element('input', { type: 'file', hidden: true, multiple: true, 'aria-label': 'Папка с заметками' });
    pickFolder.setAttribute('webkitdirectory', '');
    pickFolder.addEventListener('change', () => { const picked = [...(pickFolder.files ?? [])]; pickFolder.value = ''; if (picked.length) attempt(async () => planSync(await readPicked(picked))); });
    const folderOk = canWriteFolder();
    const inFolder = (label, run, title) => { const node = button(label, 'btn', run, folderOk ? title : 'Запись в папку есть только в Chrome и Edge'); if (!folderOk) { node.disabled = true; node.classList.add('ke-off'); } return node; };
    const row = nodes => element('div', { className: 'ku-row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, nodes);
    const head = text => element('h4', { text, style: { margin: '14px 0 4px' } });
    const why = text => element('p', { className: 'muted ku-small keep', style: { margin: '0 0 8px' }, text });
    const worldName = enc().data.worlds.find(item => item.id === o.worldId)?.name ?? 'мир не выбран';
    return element('div', { className: 'card' }, [
      element('h3', { text: 'Работа с Obsidian' }),
      // Long text right under the heading: it folds into the round «?» at the end of the title.
      element('p', { className: 'muted ku-small', style: { margin: '8px 0 0' }, text: 'Набор — шаблоны всех карточек (разделы в них те же, что на карточке), анкеты, готовые промты для ИИ и инструкция «ЧИТАЙ-МЕНЯ». Выгрузка пишет мир заметками в той же форме: их можно править в Obsidian или отдать ИИ, а потом вернуть сюда. Пошаговые карточки с объяснениями лежат ниже, в этой же вкладке. Выгрузка и установка ничего не перезаписывают: что уже лежит в папке, остаётся как есть.' }),
      element('p', { className: 'muted ku-small keep', style: { margin: '0 0 8px' } }, [
        'Obsidian — бесплатная программа для заметок. Здесь можно гонять мир туда и обратно: выгрузить его заметками, править в Obsidian или отдать ИИ, а правки вернуть в Закулисье. Три шага ниже идут по порядку. Obsidian ещё нет? ',
        element('a', { className: 'ke-obsidian-link', href: 'https://obsidian.md/download', target: '_blank', rel: 'noopener noreferrer', text: 'Скачать Obsidian ↗' }),
      ]),
      element('div', { className: 'ke-browsernote', role: 'note' }, [
        element('strong', { text: folderOk ? '⚠ Запись в папку работает только в Chrome и Edge (у вас работает).' : '⚠ В этом браузере запись в папку не работает: она есть только в Chrome и Edge.' }),
        element('span', { text: folderOk
          ? ' В Firefox, Safari и на телефоне кнопки «в папку» не сработают: там берите «одним файлом» (файл скачается, раскладывать его придётся самому). Читать папку и файл можно в любом браузере.'
          : ' Кнопки «в папку» отключены. Пользуйтесь кнопками «одним файлом»: файл скачается, раскладывать его придётся самому. Или откройте таверну в Chrome либо Edge. Читать папку и файл можно и здесь.' }),
      ]),
      head('1. Набор: заготовки для Obsidian'),
      why('Что это: шаблоны карточек, анкеты, готовые промты для ИИ и инструкция «ЧИТАЙ-МЕНЯ». Зачем: по ним в Obsidian пишутся заметки в том виде, который понимает Закулисье. Когда: один раз, при первой настройке (потом можно не трогать).'),
      row([
        inFolder('Установить набор в папку (Chrome, Edge)', () => attempt(async () => wrote('Набор', await writeFilesToFolder(parseSet(await loadSet())))), 'Выберите папку хранилища Obsidian: файлы разложатся по папкам «Закулисье/…»'),
        button('Скачать набор одним файлом (любой браузер)', 'btn', () => attempt(async () => { downloadText(document, 'Закулисье-набор.md', await loadSet()); setStatus('Набор скачан одним файлом.'); }), 'Один файл со всей системой: его можно отправить другу'),
      ]),
      head('2. Мир: из Закулисья в Obsidian'),
      why(`Что это: каждая запись мира (место, существо, народ, правило) станет отдельной заметкой. Выгружается мир, выбранный сверху: «${worldName}». Зачем: править его в Obsidian или отдать папку ИИ, чтобы он видел весь мир и дописывал в том же виде. Ничего не перезаписывается.`),
      row([
        inFolder('Выгрузить мир в папку (Chrome, Edge)', () => attempt(async () => { const { files } = await worldFiles(); wrote('Мир', await writeFilesToFolder(files)); }), 'Каждая запись мира станет заметкой; рядом лягут инструкция и шаблоны'),
        button('Выгрузить мир одним файлом (любой браузер)', 'btn', () => attempt(async () => {
          const { world, files } = await worldFiles();
          downloadText(document, `${world.name}.md`, serializeSet(files, [`# Мир «${world.name}» одним файлом`, '', 'Каждый блок начинается строкой `=== ФАЙЛ: путь ===`. Файл можно вернуть: «Справочник» → «Obsidian и ИИ» → «Загрузить изменения из файла».', '']));
          setStatus('Мир скачан одним файлом.');
        }), 'Все записи мира в одном файле, чтобы отдать ИИ или переслать'),
      ]),
      head('3. Правки: из Obsidian обратно в Закулисье (любой браузер)'),
      why('Что это: вы поправили заметки или ИИ дописал новые, выберите ту же папку (или файл). Зачем: перенести это в энциклопедию. Я покажу, что новое и что изменилось, а вы галочками отметите, что взять. Ничего не удаляется.'),
      row([
        button('Загрузить изменения из папки', 'btn primary', () => pickFolder.click(), 'Выберите папку заметок: покажу, что в ней новое и что отличается от энциклопедии, вы отметите, что взять'),
        button('Загрузить изменения из файла', 'btn', () => pickFile.click(), 'Файл с заметками (мир, выгруженный одним файлом): то же самое, что из папки'),
        importButton(),
        pickFile, pickFolder,
      ]),
    ]);
  }

  function renderPlan(data) {
    const plan = o.plan;
    const world = data.worlds.find(item => item.id === plan.worldId);
    const reasons = new Map();
    for (const item of plan.skipped) reasons.set(item.reason, (reasons.get(item.reason) ?? 0) + 1);
    const lines = [`Мир: «${world?.name ?? '?'}». Будет добавлено записей: ${plan.added}.`];
    if (plan.links) lines.push(`Будет добавлено связей между записями: ${plan.links} (из полей «связанные сущности» и других полей со ссылками [[…]]; граф на вкладке «🕸 Связи»).`);
    if (plan.duplicates) lines.push(`Уже есть в мире (то же название и тип), пропущу: ${plan.duplicates}.`);
    if (reasons.size) lines.push(`Не записи, не беру: ${[...reasons].map(([reason, count]) => `${count} — ${reason}`).join('; ')}.`);
    lines.push('Базовая информация берётся из поля «кратко», остальные разделы из заголовков «##», текст без изменений. Правило «когда уходит» ставится по названию раздела, потом его можно поправить. Ничего не перезаписывается.');
    return element('div', { className: 'card' }, [
      element('h3', { text: 'Импорт из Obsidian' }),
      ...lines.map(line => element('p', { className: 'muted ku-small', style: { margin: '0 0 6px' }, text: line })),
      element('div', { className: 'ku-row', style: { gap: '8px' } }, [
        ...(plan.added || plan.links ? [button(plan.added ? `Добавить ${plan.added}${plan.links ? ` и связей: ${plan.links}` : ''}` : `Добавить связей: ${plan.links}`, 'btn primary', () => attempt(async () => {
          let added = 0;
          let links = 0;
          enc().apply(current => { const result = importNotes(current, plan.files, { worldId: plan.worldId }); added = result.added; links = result.links; return result.data; });
          o.plan = null;
          ctx.render();
          setStatus(`Добавлено записей: ${added}${links ? `, связей: ${links}` : ''}`);
        }))] : []),
        button(plan.added || plan.links ? 'Отмена' : 'Закрыть', 'btn', () => { o.plan = null; ctx.render(); }),
      ]),
    ]);
  }

  /** The whole block: the world to work with, then the three steps (or the plan of an import / the changes from a folder instead of them). */
  function render() {
    const api = enc();
    const view = element('div', { className: 'ke-obsidian' });
    if (!api || api.status !== 'ready') {
      if (api && api.status === 'idle') api.load();
      view.append(element('p', { className: 'muted', text: api && api.status === 'error' ? 'Энциклопедия не открылась.' : 'Загружаю энциклопедию…' }));
      return view;
    }
    const worlds = api.data.worlds;
    if (!worlds.some(world => world.id === o.worldId)) o.worldId = worlds[0]?.id ?? '';
    if (!worlds.length) {
      view.append(element('p', { className: 'muted', text: 'В энциклопедии ещё нет миров: создайте мир, и здесь можно будет выгружать его и загружать правки.' }));
      const whole = renderWholeWorld();
      if (whole) view.append(whole);
      return view;
    }
    const pick = element('select', { 'aria-label': 'Мир для Obsidian' }, worlds.map(world => element('option', { value: world.id, text: `${world.name}${world.kind === 'fandom' ? ' · фандом' : ''}`, selected: world.id === o.worldId })));
    pick.addEventListener('change', () => { o.worldId = pick.value; o.plan = null; o.sync = null; ctx.render(); });
    view.append(element('div', { className: 'ku-row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, [element('strong', { text: 'Мир:' }), pick, element('span', { className: 'muted ku-small', text: 'Выгрузка, загрузка правок и импорт идут для него.' })]));
    if (o.plan) view.append(renderPlan(api.data));
    if (o.sync) view.append(renderSync());
    const whole = renderWholeWorld();
    if (whole) view.append(whole);
    view.append(renderVault());
    return view;
  }

  return { render };
}
