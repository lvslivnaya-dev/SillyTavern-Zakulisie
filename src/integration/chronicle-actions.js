/**
 * The chronicle as the extension runs it: when to write (after a reply, one run at a
 * time, never during a generation), and the Studio's callbacks.
 */
import {
  CHRONICLE_PRESETS, auditChronicle, chronicleConfig, setChronicleMode, chronicleStats, editSummary, normalizeChronicle, looksRefused, markStale, pinSummary, setSummaryOff, rebuildMerged, rebuildScene, refusedSummaries, staleAncestors, removeScene, removeSummary, unfoldSummary,
} from '../core/index.js';
import {
  RefusedError, buildMergeRequest, compressSelected, draftMerge, fingerprintTexts, messagesOfScenes, parseSummaryText, pendingCount, releaseScene, rangeIndices, runChronicle, sceneMessages, sceneStamp, staleSceneOf, summarizeScene, summaryRanges, uncoveredSpan, writeScene,
} from './chronicle-run.js';
import { withBusy } from './busy.js';
import { sceneHasStory, sceneLines, sceneSummary, sceneTranscript, summaryWords } from './scene-close.js';
import { CHRONICLE_MARKER, addScene, editSummaryMeta, mergeSummaries, uniqueId } from '../core/index.js';

/**
 * Messages waiting, and how many more replies until the next scene: a scene takes
 * `sceneEvery` messages, and the newest `keepRecent` are never summarized — so the
 * first scene comes only after sceneEvery + keepRecent messages.
 */
export function waiting(pending, config) {
  return { pending, untilNext: Math.max(0, config.sceneEvery - pending), keepRecent: config.keepRecent, sceneEvery: config.sceneEvery };
}

/** «Следующая сводка — …» for the pages. */
export function nextSceneText(stats) {
  if (!stats?.sceneEvery) return '';
  if (!stats.untilNext) return 'Сводка сцены готова к записи.';
  return `Следующая сводка — когда сцена закончится (сменится место или время) или наберётся ${stats.sceneEvery} сообщ. Последние ${stats.keepRecent} всегда идут модели целиком и не сжимаются.`;
}

const SETTING_KEYS =['enabled', 'preset', 'sceneEvery', 'chapterOf', 'arcOf', 'keepRecent', 'hideSummarized', 'maxPromptCharacters'];

/**
 * deps: { settings(), saveSettings(), chronicle(), save(next), chat(), saveChat(), context() (routed for
 *         the model), persona(), isGenerating(), waitForGeneration(), chatKey() → changes with the chat,
 *         confirm(title, text) → boolean, refresh(), notify(text), log(level, text, error) }
 */
export function createChronicleRunner(deps) {
  let running = null;
  let again = false;

  function api(chatKey) {
    return {
      context: deps.context(),
      chat: deps.chat,
      chronicle: deps.chronicle,
      save: deps.save,
      saveChat: deps.saveChat,
      persona: deps.persona(),
      isStale: () => deps.chatKey() !== chatKey,
      cast: () => deps.cast?.() ?? [],
      aliases: name => deps.aliases?.(name) ?? [],
      onScene: payload => deps.onScene?.(payload),
      warn: text => (deps.warn ?? deps.notify)?.(text),
    };
  }

  /** One run at a time; a request during a run schedules one more after it. */
  async function run({ maxScenes = 3, manual = false } = {}) {
    if (running) { again = true; return running; }
    const config = chronicleConfig(deps.settings().chronicle);
    if (!config.enabled && !manual) return { scenes: 0, merges: 0 };
    // In the manual mode she closes the scenes herself: nothing is written behind her back.
    if (!manual && modeOf() === 'manual') return { scenes: 0, merges: 0 };
    running = (async () => {
      try {
        if (deps.isGenerating()) await deps.waitForGeneration();
        // auto: what went out of date is written anew first, so the model gets the story as it is now
        const rebuilt = modeOf() === 'auto' ? await rebuildStale() : 0;
        const result = await runChronicle(api(deps.chatKey()), { ...config, enabled: true }, {
          maxScenes,
          onProgress: text => { if (manual) deps.notify?.(text); },
        });
        if (result.scenes || result.merges || rebuilt) {
          deps.log('info', `Хроника: новых сцен ${result.scenes}, сжатий ${result.merges}, пересобрано ${rebuilt}`);
          deps.refresh();
        }
        return { ...result, rebuilt };
      } catch (error) {
        deps.log('warn', 'Хроника не записалась', error);
        if (manual) throw error;
        return { scenes: 0, merges: 0 };
      } finally {
        running = null;
        if (again) { again = false; queueMicrotask(() => run()); }
      }
    })();
    return running;
  }

  const modeOf = () => normalizeChronicle(deps.chronicle()).mode;

  /**
   * Compare the chronicle with the chat (after an edit, a swipe, a deletion, a chat opened): a scene whose messages changed
   * goes stale — it is not sent, its messages go to the model as they are — and one whose messages are all gone is removed.
   * She is told; in the auto mode the stale ones are written anew right away.
   */
  async function audit() {
    // A reply that is being written (a swipe too): the message holds a half text now, it is checked when the reply has arrived.
    if (deps.busy?.()) return { stale: [], removed: [] };
    const chat = deps.chat() ?? [];
    const before = deps.chronicle();
    if (!normalizeChronicle(before).summaries.length) return { stale: [], removed: [] };
    const { chronicle, stale, removed } = auditChronicle(before, id => sceneMessages(chat, id).map(index => String(chat[index].mes)), fingerprintTexts);
    if (!stale.length && !removed.length) return { stale, removed };
    await deps.save(chronicle);
    for (const id of removed) await deps.onSceneGone?.(id);
    const said = [
      stale.length ? `сцен устарело: ${stale.length} (их сообщения снова идут модели целиком, пока сцену не пересоберут)` : '',
      removed.length ? `сцен убрано: ${removed.length} (их сообщений больше нет в чате)` : '',
    ].filter(Boolean).join('; ');
    deps.log('warn', `Хроника: ${said}`);
    // In the auto mode the scene is written anew at once: a plate for every swipe is only noise (the log keeps it).
    const rewrites = modeOf() === 'auto' && chronicleConfig(deps.settings().chronicle).enabled;
    if (!rewrites || removed.length) (deps.warn ?? deps.notify)?.(`Хроника: ${said}.${modeOf() === 'auto' ? ' Пересобираю.' : ' Пересобрать — в шторке «Хроника».'}`);
    deps.refresh();
    if (modeOf() === 'auto' && chronicleConfig(deps.settings().chronicle).enabled) run();
    return { stale, removed };
  }

  /**
   * The text of a scene was saved by her: she says it is right for the messages as they are now. The scene's fingerprint and count are
   * taken from the chat again, otherwise the next check finds the old ones, calls the scene out of date and she writes it over and over.
   */
  function takeChatAsIs(chronicle, id) {
    const item = chronicle.summaries.find(summary => summary.id === id);
    if (!item || item.childIds) return chronicle;
    const chat = deps.chat() ?? [];
    const indices = sceneMessages(chat, id);
    if (!indices.length) return chronicle;
    const next = structuredClone(chronicle);
    const scene = next.summaries.find(summary => summary.id === id);
    scene.messageCount = indices.length;
    scene.fingerprint = fingerprintTexts(indices.map(index => String(chat[index].mes)));
    return next;
  }

  /** After an edit of a message: the whole chronicle is checked against the chat. */
  async function onEdited() {
    return audit();
  }

  /** Every stale summary written anew, scenes first, then the chapters and arcs above them. Returns how many. */
  async function rebuildStale() {
    let count = 0;
    for (let guard = 0; guard < 200; guard += 1) {
      const summaries = normalizeChronicle(deps.chronicle()).summaries;
      const next = summaries.filter(item => item.stale).sort((left, right) => left.level - right.level || (left.childIds ? 1 : 0) - (right.childIds ? 1 : 0) || left.seq - right.seq)[0];
      if (!next) break;
      try {
        if (!(await rebuildSummary(next.id))) break;
        count += 1;
      } catch (error) {
        deps.log('warn', 'Хроника: устаревшую сводку пересобрать не удалось', error);
        break;
      }
    }
    return count;
  }

  /**
   * Rewrite a stale summary: a scene from its messages as they are now, a chapter or an arc from its parts;
   * then the chapters and arcs above it, written from its old text, are rewritten too.
   */
  async function rebuildSummary(id) {
    const chatKey = deps.chatKey();
    const context = deps.context();
    const item = deps.chronicle().summaries.find(summary => summary.id === id);
    if (!item) throw new Error('Такой сводки нет');
    const plain = raw => {
      const text = parseSummaryText(raw);
      if (text) return text;
      const said = String(typeof raw === 'string' ? raw : raw?.text ?? raw?.message ?? '').trim();
      throw looksRefused(said) ? new RefusedError(said) : new Error('Модель вернула пустую сводку');
    };
    const remerge = async summaryId => {
      const chronicle = deps.chronicle();
      const merged = chronicle.summaries.find(summary => summary.id === summaryId);
      const parts = (merged?.childIds ?? []).map(childId => chronicle.summaries.find(summary => summary.id === childId)).filter(Boolean).sort((left, right) => left.seq - right.seq);
      if (parts.length < 2) return true;
      const raw = await withBusy('хроника: пересборка главы…', () => context.generateRaw({ prompt: buildMergeRequest(parts[0].level, parts.map(part => part.text)), trimNames: false }));
      const text = plain(raw);
      if (deps.chatKey() !== chatKey) return false;
      await deps.save(rebuildMerged(deps.chronicle(), summaryId, text));
      return true;
    };
    if (item.childIds) {
      if (!(await remerge(id))) return false;
    } else {
      const chat = deps.chat();
      const indices = sceneMessages(chat, id);
      if (!indices.length) throw new Error('Сообщения этой сцены не найдены');
      const written = await writeScene(api(chatKey), chat, indices, {});
      if (deps.chatKey() !== chatKey) return false;
      const next = rebuildScene(deps.chronicle(), id, { text: written.text, items: written.items, gaps: written.missing, messageCount: indices.length, fingerprint: fingerprintTexts(indices.map(index => String(chat[index].mes))) });
      Object.assign(next.summaries.find(summary => summary.id === id), sceneStamp(chat, indices));
      await deps.save(next);
      await deps.onScene?.({ sceneId: id, items: written.items, indices, rebuilt: true });
    }
    for (const upper of staleAncestors(deps.chronicle(), id)) {
      if (!(await remerge(upper))) return false;
    }
    deps.refresh();
    return true;
  }

  /**
   * The scene she is closing by hand: { chatKey, from, to, indices, items, text, missing, words }. It lives until she accepts
   * or drops it, or the chat changes; nothing is hidden from the model before «Принять».
   */
  let draft = null;
  const sceneIds = () => new Set(normalizeChronicle(deps.chronicle()).summaries.filter(item => item.level === 0 && !item.childIds).map(item => item.id));
  const liveDraft = () => (draft && draft.chatKey === deps.chatKey() ? draft : null);
  const VOLUME = { short: 0.4, normal: 1, long: 1.6 };
  /** How long a chapter is asked to be: the usual size of the scene, scaled by the chosen volume (not under 40 words). */
  const volumeWords = (chat, indices, volume) => Math.max(40, Math.round(summaryWords(sceneTranscript(chat, indices).length, sceneHasStory(chat, indices)) * (VOLUME[volume] ?? 1)));
  const previousText = () => normalizeChronicle(deps.chronicle()).summaries.filter(item => !item.parentId).sort((left, right) => left.seq - right.seq).at(-1)?.text ?? '';

  /** Step 1: what happened in #from–#to, as a list to check. */
  async function draftLines({ from, to }) {
    const chatKey = deps.chatKey();
    const chat = deps.chat() ?? [];
    const indices = rangeIndices(chat, from, to, sceneIds());
    const items = await sceneLines(deps.context(), chat, indices, { persona: deps.persona(), cast: deps.cast?.() ?? [], previous: previousText() });
    if (deps.chatKey() !== chatKey) throw new Error('Чат сменился, пока модель читала сцену.');
    const characters = sceneTranscript(chat, indices).length;
    draft = { chatKey, from: indices[0], to: indices.at(-1), indices, items, text: '', missing: [], words: summaryWords(characters, sceneHasStory(chat, indices)), volume: 'normal' };
    deps.refresh();
    return draft;
  }

  /** Step 2: the summary from the checked list; `volume`: short / normal / long. */
  async function draftSummary({ items, volume = 'normal' } = {}) {
    const current = liveDraft();
    if (!current) throw new Error('Черновика сцены нет: сначала «Подготовить сводку».');
    if (Array.isArray(items)) current.items = items;
    if (!current.items.some(item => item.on !== false)) throw new Error('В списке не отмечено ни одного пункта.');
    current.volume = VOLUME[volume] ? volume : 'normal';
    const chat = deps.chat() ?? [];
    const words = volumeWords(chat, current.indices, current.volume);
    const written = await sceneSummary(deps.context(), chat, current.indices, current.items, { persona: deps.persona(), previous: previousText(), aliases: name => deps.aliases?.(name) ?? [], words, title: true, brief: current.volume === 'short' });
    if (liveDraft() !== current) throw new Error('Чат сменился, пока модель писала сводку.');
    current.text = written.text;
    if (written.title && !current.keepTitle) current.title = written.title;
    current.missing = written.missing;
    current.words = words;
    deps.refresh();
    return current;
  }

  /**
   * «Сохранить» a new chapter: its messages are hidden from the model, its events are made from the list.
   * `fields`: title, tags, cast / away / knows / unaware (all optional, she may fill them in the book later).
   */
  async function acceptDraft({ text, items, title = '', tags = null, cast = null, away = null, knows = null, unaware = null } = {}) {
    const current = liveDraft();
    if (!current) throw new Error('Черновика главы нет: сначала «Глава».');
    const summary = String(text ?? current.text ?? '').trim();
    if (!summary) throw new Error('Текст главы пустой: напишите его или нажмите «свайп».');
    if (Array.isArray(items)) current.items = items;
    const chat = deps.chat() ?? [];
    // the messages must still be free and the same: a message edited meanwhile is read as it is now
    const indices = rangeIndices(chat, current.from, current.to, sceneIds());
    const id = uniqueId('chapter');
    for (const index of indices) {
      chat[index].extra ??= {};
      chat[index].extra[CHRONICLE_MARKER] = id;
    }
    const present = cast ?? [...new Set(current.items.filter(item => item.on !== false).flatMap(item => item.present ?? []))];
    await deps.saveChat();
    await deps.save(addScene(deps.chronicle(), {
      id, text: summary, items: current.items, gaps: current.missing, messageCount: indices.length,
      title: title || current.title || '', tags, cast: present, away, knows, unaware,
      fingerprint: fingerprintTexts(indices.map(index => String(chat[index].mes))), ...sceneStamp(chat, indices),
    }));
    await deps.onScene?.({ sceneId: id, items: current.items, indices });
    draft = null;
    deps.refresh();
    return id;
  }

  const callbacks = {
    /** Manual mode: what is not recorded yet, and the scene being closed. */
    onChronicleDraftGet: () => ({ span: uncoveredSpan(deps.chat() ?? [], sceneIds(), chronicleConfig(deps.settings().chronicle)), draft: liveDraft() }),
    onChronicleDraftLines: payload => draftLines(payload ?? {}),
    /** One press: the list is read and the summary is written from it; she only edits and accepts. */
    onChronicleDraftAuto: async payload => { await draftLines(payload ?? {}); return draftSummary({}); },
    onChronicleDraftSummary: payload => draftSummary(payload ?? {}),
    /** The window of a chapter, «свайп»: the messages are read and the text is written anew; nothing is saved. */
    onChronicleChapterDraft: async payload => { await draftLines(payload ?? {}); return draftSummary({ volume: payload?.volume }); },
    /** The text of a saved chapter or arc read again from what it is made of, nothing saved until «Сохранить». → { title, text } */
    onChronicleRead: async ({ id, volume = 'normal' }) => {
      const chatKey = deps.chatKey();
      const chronicle = deps.chronicle();
      const item = chronicle.summaries.find(summary => summary.id === id);
      if (!item) throw new Error('Такой записи нет');
      if (item.childIds) return draftMerge(api(chatKey), item.childIds, { title: true, folded: true, volume });
      const chat = deps.chat() ?? [];
      const indices = sceneMessages(chat, id);
      if (!indices.length) throw new Error('Сообщения этой главы не найдены');
      const written = await writeScene(api(chatKey), chat, indices, { title: true, words: volumeWords(chat, indices, volume), brief: volume === 'short' });
      return deps.chatKey() === chatKey ? { title: written.title, text: written.text } : null;
    },
    onChronicleDraftAccept: payload => acceptDraft(payload ?? {}),
    onChronicleDraftDrop: () => { draft = null; deps.refresh(); return true; },
    /**
     * «Начать хронику заново»: every summary goes, every message is free again (not «keep»: it can be recorded anew);
     * with `dropReplyEvents`, the events and milestones the old per-reply reading wrote go too — those she edited by hand stay.
     */
    onChronicleRestart: async ({ dropReplyEvents = false } = {}) => {
      const chronicle = normalizeChronicle(deps.chronicle());
      const ok = await deps.confirm('Начать хронику заново', `Удалятся все сводки (${chronicle.summaries.length}); все сообщения снова пойдут модели целиком, пока вы не закроете сцены заново.${dropReplyEvents ? ' События и вехи, записанные разбором ответов, тоже удалятся (ваши ручные правки останутся).' : ''} Бэкап чата стоит сделать заранее.`);
      if (!ok) return false;
      const chat = deps.chat() ?? [];
      for (const message of chat) if (message?.extra?.[CHRONICLE_MARKER]) delete message.extra[CHRONICLE_MARKER];
      await deps.saveChat();
      draft = null;
      await deps.save({ ...normalizeChronicle({ version: 1, seq: 0, summaries: [] }), mode: chronicle.mode });
      const dropped = dropReplyEvents ? await deps.dropReplyEvents?.() ?? 0 : 0;
      deps.refresh();
      return { summaries: chronicle.summaries.length, events: dropped };
    },
    onChronicleGet: () => {
      const config = chronicleConfig(deps.settings().chronicle);
      return {
        config,
        presets: CHRONICLE_PRESETS,
        chronicle: deps.chronicle(),
        mode: modeOf(),
        cast: (() => { try { return deps.cast?.() ?? []; } catch { return []; } })(),
        ...callbacks.onChronicleDraftGet(),
        refused: refusedSummaries(deps.chronicle()),
        ranges: (() => { try { return summaryRanges(deps.chat() ?? [], deps.chronicle()); } catch { return {}; } })(),
        stats: { ...chronicleStats(deps.chronicle(), deps.chat()?.length ?? 0), ...waiting(pendingCount(deps.chat(), config), config) },
        running: Boolean(running),
      };
    },
    /** Moving a slider switches to "custom", picking a preset fills its numbers. */
    onChronicleSettings: ({ changes = {} }) => {
      const current = deps.settings().chronicle ?? {};
      const next = { ...current };
      for (const key of SETTING_KEYS) if (Object.hasOwn(changes, key)) next[key] = changes[key];
      if (['sceneEvery', 'chapterOf', 'arcOf'].some(key => Object.hasOwn(changes, key)) && !Object.hasOwn(changes, 'preset')) next.preset = 'custom';
      if (CHRONICLE_PRESETS[changes.preset]) Object.assign(next, CHRONICLE_PRESETS[changes.preset]);
      deps.settings().chronicle = next;
      deps.saveSettings();
      deps.refresh();
      if (next.enabled && !current.enabled) run();
      return chronicleConfig(next);
    },
    /** Auto or manual, for this chat. */
    onChronicleMode: async ({ mode }) => {
      await deps.save(setChronicleMode(deps.chronicle(), mode));
      deps.refresh();
      if (mode === 'auto') run();
      return mode;
    },
    /** "Сжать сейчас": everything that is due, with progress. */
    onChronicleRun: () => run({ maxScenes: 200, manual: true }),
    onChronicleOff: async ({ id, off = true }) => { await deps.save(setSummaryOff(deps.chronicle(), id, off)); deps.refresh(); },
    onChroniclePin: async ({ id, pinned = true }) => { await deps.save(pinSummary(deps.chronicle(), id, pinned)); deps.refresh(); },
    onChronicleEdit: async ({ id, text }) => { await deps.save(takeChatAsIs(editSummary(deps.chronicle(), id, text), id)); deps.refresh(); },
    /** The window of an arc: the chosen chapters are read and squeezed into a text; nothing is saved yet. → { ids, text, title } */
    onChronicleArcDraft: ({ ids, volume = 'normal' }) => draftMerge(api(deps.chatKey()), ids ?? [], { title: true, volume }),
    /** «Сохранить» a new arc: the chapters leave the drawer for the book, the model gets the arc. */
    onChronicleArcSave: async ({ ids, text, title = '', tags = null, knows = null, unaware = null }) => {
      const next = mergeSummaries(deps.chronicle(), ids ?? [], { id: uniqueId('arc'), text, title, tags });
      const arc = next.summaries.at(-1);
      await deps.save(editSummaryMeta(next, arc.id, { knows: knows ?? [], unaware: unaware ?? [] }));
      deps.refresh();
      return arc.id;
    },
    /** Title, text, tags, who was there / was not / knows / does not: from the window of a chapter and from the book. */
    onChronicleMeta: async ({ id, ...changes }) => { const edited = editSummaryMeta(deps.chronicle(), id, changes); await deps.save(changes.text !== undefined ? takeChatAsIs(edited, id) : edited); deps.refresh(); return true; },
    onChronicleCompress: async ({ ids }) => {
      const result = await compressSelected(api(deps.chatKey()), ids ?? []);
      deps.refresh();
      return result;
    },
    /** A chapter or arc unfolds into its parts; a scene gives its messages back to the model. */
    onChronicleUnfold: async ({ id }) => {
      const chronicle = deps.chronicle();
      const item = chronicle.summaries.find(summary => summary.id === id);
      if (!item) return false;
      if (item.level > 0 || item.childIds) {
        await deps.save(unfoldSummary(chronicle, id));
      } else {
        const count = sceneMessages(deps.chat(), id).length;
        const ok = await deps.confirm('Развернуть сцену', `Сводка удалится, и ${count} сообщений снова пойдут модели целиком. Летописец их больше не сожмёт. Продолжить?`);
        if (!ok) return false;
        releaseScene(deps.chat(), id);
        await deps.saveChat();
        await deps.save(removeScene(chronicle, id));
      }
      deps.refresh();
      return true;
    },
    /**
     * Delete a summary of any level. A scene (or everything under a chapter or arc) gives its messages back
     * to the model for good: they are marked «keep» and never summarized again.
     */
    onChronicleRemove: async ({ id }) => {
      const chronicle = deps.chronicle();
      const item = chronicle.summaries.find(summary => summary.id === id);
      if (!item) return false;
      const { chronicle: next, sceneIds } = removeSummary(chronicle, id);
      const count = messagesOfScenes(deps.chat(), sceneIds);
      const what = item.level === 0 && !item.childIds ? 'Сводка сцены' : `${item.level === 1 ? 'Глава' : 'Арка'} вместе с ${sceneIds.length} сценами`;
      const ok = await deps.confirm('Удалить сводку', `${what} удалится. ${count ? `${count} сообщений снова пойдут модели целиком и больше не сжимаются. ` : ''}Вернуть сводку можно будет только отменой в истории изменений вручную: она не восстанавливается.`);
      if (!ok) return false;
      for (const sceneId of sceneIds) releaseScene(deps.chat(), sceneId);
      await deps.saveChat();
      await deps.save(next);
      deps.refresh();
      return true;
    },
    /** All summaries whose text is a refusal or an API error, in one go. */
    onChronicleRemoveRefused: async () => {
      let chronicle = deps.chronicle();
      const ids = refusedSummaries(chronicle);
      if (!ids.length) return 0;
      const ok = await deps.confirm('Удалить отказы модели', `Сводок, в которых вместо пересказа ответ фильтра или ошибка: ${ids.length}. Они удалятся, а сообщения этих сцен снова пойдут модели целиком.`);
      if (!ok) return 0;
      let removed = 0;
      for (const id of ids) {
        if (!chronicle.summaries.some(summary => summary.id === id)) continue;
        const result = removeSummary(chronicle, id);
        for (const sceneId of result.sceneIds) releaseScene(deps.chat(), sceneId);
        chronicle = result.chronicle;
        removed += 1;
      }
      await deps.saveChat();
      await deps.save(chronicle);
      deps.refresh();
      return removed;
    },
    /**
     * Rewrite a stale summary: a scene from its messages as they are now, a chapter or an arc from its parts;
     * then the chapters and arcs above it, written from its old text, are rewritten too.
     */
    onChronicleRebuild: ({ id }) => rebuildSummary(id),
  };

  return { run, onEdited, audit, callbacks };
}
