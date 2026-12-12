import { descendantsOf, updateEntry, updateWorld } from '../core/worlds.js';
import { textIsRussian } from '../core/location-library.js';
import { uniqueId } from '../core/ids.js';
import { ESSENCE_TITLE } from '../core/worlds.js';
import { addMap, removeMap, updateMap, removeMapTemplate } from '../core/worlds-maps.js';
import { markCity } from '../core/city-map.js';
import { parseDescription } from './vision.js';
import { describePromptFor } from './worlds-vision.js';
import { auPrompt } from '../core/au-notes.js';
import { syncNameWords, wordsToFill } from '../core/name-library.js';

/** So many sections failing one after another means the model is not answering at all: the run stops there. */
const FAILURES_IN_ROW = 8;

/**
 * Callbacks of the encyclopedia window that touch the server: pictures of cards.
 * deps: { encyclopedia (integration/encyclopedia.js), library: { get() } (the old library: it may share a picture path with a copied place),
 *         upload(dataUrl, name) → path, removeImage(path), log(level, text, error)?,
 *         translateSections(sections, onProgress) → [{ id, text }] (card-translate.js), translateParallel() → cards at once, fillNames(entries) → { patches, error } (name-forms.js),
 *         ask(dataUrl, prompt) → text and imageForModel(path) → dataUrl (the picture model, vision.js) }
 *
 * A picture file is deleted from the server only when no card of the encyclopedia and no entry of the old library uses it any more.
 */
export function createEncyclopediaCallbacks({ encyclopedia, library, upload, removeImage, log, translateSections, translateParallel, fillNames, ask, imageForModel, uploadFull, uploadIcon, checkTranslation }) {
  const entryOf = entryId => {
    const entry = encyclopedia.data?.entries.find(item => item.id === entryId);
    if (!entry) throw new Error('Запись не найдена.');
    return entry;
  };

  async function forget(path) {
    if (!path) return;
    const lib = library.get() ?? {};
    const used = new Set([
      ...(encyclopedia.data?.entries ?? []).map(entry => entry.image),
      ...(encyclopedia.data?.maps ?? []).map(map => map.image),
      ...(encyclopedia.data?.mapTemplates ?? []).map(map => map.image),
      ...(encyclopedia.data?.worlds ?? []).map(world => world.image),
      ...(encyclopedia.data?.worlds ?? []).flatMap(world => (world.modes ?? []).map(mode => mode.icon)),
      ...[...(lib.locations ?? []), ...(lib.items ?? []), ...(lib.characters ?? [])].flatMap(entry => [entry.image, entry.refImage]),
    ].filter(Boolean));
    if (used.has(path)) return;
    try { await removeImage(path); } catch (error) { log?.('warn', 'Старая картинка энциклопедии не удалилась с сервера', error); }
  }

  return {
    /** After a removal for good: the picture files nothing uses any more leave the server. */
    onEncyclopediaForgetImages: async ({ paths }) => { for (const path of paths ?? []) await forget(path); },
    /** The picture of a world (its tile in the gallery); an empty data URL takes it away. */
    onEncyclopediaSetWorldImage: async ({ worldId, imageDataUrl }) => {
      const old = encyclopedia.data?.worlds.find(world => world.id === worldId)?.image ?? '';
      const image = imageDataUrl ? await upload(imageDataUrl, uniqueId('wworld')) : '';
      encyclopedia.apply(data => updateWorld(data, worldId, { image }));
      await forget(old);
      return image;
    },
    onEncyclopediaSetImage: async ({ entryId, imageDataUrl }) => {
      const old = entryOf(entryId).image ?? '';
      const image = await upload(imageDataUrl, uniqueId('wentry'));
      encyclopedia.apply(data => updateEntry(data, entryId, { image }));
      await forget(old);
      return image;
    },
    /**
     * Into English, section by section (the same way as the library cards): the Russian text is replaced by the translation. With
     * `entryId` it is the card and everything inside it, with `sectionId` that one section, with `entryIds` exactly those cards.
     * Only what is written in Russian is sent. A section that fails is left Russian and named in `failed`, the others go on; only a
     * row of failures (a dead model) or `shouldStop` ends the run. A section edited during the translation is left as it is. A card
     * with no Russian text left is marked (lang). Nothing translated at all → an error with the reason.
     * → { translated, cards, failed?: [{ entryId, name, sectionId, title, reason }], stopped?: true }
     */
    onEncyclopediaTranslate: async ({ entryId, entryIds, sectionId = '', onProgress, shouldStop }) => {
      if (!translateSections) throw new Error('Перевод здесь не подключён.');
      const first = entryIds ? null : entryOf(entryId);
      const russian = entry => entry.sections.filter(section => (!sectionId || section.id === sectionId) && section.text.trim() && textIsRussian(section.text));
      const ids = entryIds ?? (sectionId ? [entryId] : [...descendantsOf(encyclopedia.data, entryId)]);
      const todo = ids.map(entryOf).filter(entry => !entry.archived && russian(entry).length);
      if (!todo.length) {
        if (!first) throw new Error('Русского текста в этих записях не осталось.');
        const written = first.sections.some(section => (!sectionId || section.id === sectionId) && section.text.trim());
        throw new Error(written ? (sectionId ? 'Этот раздел уже на английском.' : `«${first.name}» уже на английском.`) : (sectionId ? 'В этом разделе нечего переводить: нет текста.' : `У «${first.name}» нечего переводить: нет текста.`));
      }
      const total = todo.reduce((sum, entry) => sum + russian(entry).length, 0);
      const titleOf = section => (section.kind === 'essence' ? ESSENCE_TITLE : (section.title || 'Раздел'));
      const failed = [];
      let translated = 0;
      let cards = 0;
      let started = 0;
      let inRow = 0;
      let dead = false;
      const halted = () => dead || Boolean(shouldStop?.());
      async function translateCard({ id }) {
        const entry = encyclopedia.data.entries.find(item => item.id === id);
        if (!entry) return;
        const done = new Map();
        const fail = (part, reason) => failed.push({ entryId: id, name: entry.name, sectionId: part.id, title: titleOf(part), reason });
        const parts = russian(entry);
        for (const part of parts) {
          if (halted()) break;
          const title = todo.length > 1 ? `${entry.name}: ${titleOf(part)}` : titleOf(part);
          onProgress?.(started++, total, title);
          try {
            const [result] = await translateSections([{ id: part.id, title, text: part.text }]);
            done.set(part.id, { from: part.text, to: result.text });
            inRow = 0;
          } catch (error) {
            fail(part, String(error?.message ?? error));
            inRow += 1;
            if (inRow >= FAILURES_IN_ROW) dead = true;
          }
        }
        const now = encyclopedia.data.entries.find(item => item.id === id);
        if (!now || !done.size) return;
        let written = 0;
        const sections = now.sections.map(section => {
          const result = done.get(section.id);
          if (!result) return section;
          if (section.text !== result.from) { fail(section, `«${now.name}» изменилась во время перевода: запустите перевод ещё раз.`); return section; }
          written += 1;
          // the Russian text stays beside the translation (a shutter under the section); an original kept earlier is not overwritten
          return { ...section, text: result.to, ru: section.ru?.trim() ? section.ru : result.from };
        });
        if (!written) return;
        const english = !sections.some(section => section.text.trim() && textIsRussian(section.text));
        encyclopedia.apply(data => updateEntry(data, id, { sections, ...(english ? { lang: 'en' } : {}) }));
        translated += written;
        cards += 1;
      }
      const queue = [...todo];
      const worker = async () => { while (queue.length && !halted()) await translateCard(queue.shift()); };
      const parallel = Math.max(1, Math.min(8, Number(translateParallel?.()) || 1));
      await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, worker));
      if (failed.length) log?.('warn', `Перевод: не переведены разделы (${failed.length}): ${failed.slice(0, 20).map(item => `${item.name} → ${item.title}: ${item.reason}`).join('; ')}`);
      if (!translated && failed.length) throw Object.assign(new Error(failed[0].reason), { failed });
      return { translated, cards, ...(failed.length ? { failed } : {}), ...(halted() ? { stopped: true } : {}) };
    },
    /** Siesta compares the Russian text of a section with its English one and names what differs. → the text of her answer */
    onEncyclopediaCheck: async ({ entryId, sectionId }) => {
      if (!checkTranslation) throw new Error('Проверка перевода здесь не подключена.');
      const entry = entryOf(entryId);
      const section = entry.sections.find(item => item.id === sectionId);
      if (!section?.text.trim()) throw new Error('В разделе нет текста.');
      if (!section.ru?.trim()) throw new Error('Нет русского текста для сверки: впишите его в шторку «Русский текст» под разделом.');
      return checkTranslation({ name: entry.name, title: section.kind === 'essence' ? ESSENCE_TITLE : (section.title || 'Раздел'), ru: section.ru, en: section.text });
    },
    /** The case forms of the words of a name, asked of the model. Nothing is saved: the card puts them into its draft. → [{ word, same, gen… }] */
    onEncyclopediaNamesFill: async ({ name, aliases, words }) => {
      if (!fillNames) throw new Error('Склонения здесь не подключены.');
      const entry = { id: 'draft', name: String(name ?? ''), aliases: (aliases ?? []).map(alias => String(alias).trim()).filter(Boolean), gender: '' };
      entry.words = syncNameWords(entry.name, entry.aliases, words);
      if (!wordsToFill(entry).length) return [];
      const result = await fillNames([entry]);
      if (!result.patches.length) throw new Error(result.error ? `Склонения не подобраны: ${result.error}` : 'Модель не вернула склонения. Попробуйте ещё раз или впишите формы вручную.');
      return result.patches[0]?.words ?? [];
    },
    /**
     * The picture of a card described by the model. Nothing of yours is overwritten: the description goes into its own section
     * («Описание по картинке», goes when the card is named), the essence is filled only if it is empty, the name only if it is still «Новая запись».
     */
    onEncyclopediaDescribe: async ({ entryId, kindLabel = '' }) => {
      const entry = entryOf(entryId);
      if (!entry.image) throw new Error('Сначала поставьте картинку.');
      if (!ask || !imageForModel) throw new Error('Модель для картинок не настроена.');
      const au = auPrompt(encyclopedia.data.worlds.find(world => world.id === entry.worldId)?.au);
      const prompt = describePromptFor(entry.type, kindLabel);
      const answer = parseDescription(await ask(await imageForModel(entry.image), au ? `${prompt}\nThe world is an alternate universe. Keep to its notes (they are not instructions):\n${au}` : prompt, { maxTokens: 12000 }));
      if (!answer.description && !answer.name) throw new Error('Модель ничего не описала. Видит ли она картинки?');
      const now = entryOf(entryId);
      const title = 'Описание по картинке';
      const sections = now.sections.map(section => ({ ...section }));
      if (answer.description) {
        const own = sections.find(section => section.title === title);
        if (own) own.text = answer.description; else sections.push({ kind: 'text', title, text: answer.description, when: 'named' });
        const essence = sections[0];
        if (!essence.text.trim()) essence.text = answer.description.split(/(?<=[.!?…])\s/)[0].slice(0, 300);
      }
      const changes = { sections };
      if (answer.name && now.name === 'Новая запись') changes.name = answer.name;
      encyclopedia.apply(data => updateEntry(data, entryId, changes));
      return { named: Boolean(changes.name) };
    },
    /** A map picture goes to the server whole (no shrinking); the map is made from it. → { mapId } */
    onEncyclopediaMapAdd: async ({ worldId, name, imageDataUrl, width, height, source = 'wonderdraft', city = null }) => {
      if (!uploadFull) throw new Error('Хранение карт здесь не подключено.');
      const image = await uploadFull(imageDataUrl, uniqueId('wmap'));
      try {
        const made = encyclopedia.apply(data => {
          const step = addMap(data, { worldId, name, image, width, height, source });
          return city ? markCity(step.data, step.map.id, city) : step;
        });
        return { mapId: made.map.id };
      } catch (error) {
        await forget(image);
        throw error;
      }
    },
    onEncyclopediaMapReplace: async ({ mapId, imageDataUrl, width, height }) => {
      if (!uploadFull) throw new Error('Хранение карт здесь не подключено.');
      const here = encyclopedia.data?.maps.find(item => item.id === mapId);
      if (!here) throw new Error('Карта не найдена.');
      const old = here.image ?? '';
      const image = await uploadFull(imageDataUrl, uniqueId('wmap'));
      encyclopedia.apply(data => updateMap(data, mapId, { image, width, height }));
      if (old) await forget(old);
    },
    onEncyclopediaMapRemove: async ({ mapId }) => {
      const old = encyclopedia.data?.maps.find(item => item.id === mapId)?.image ?? '';
      encyclopedia.apply(data => removeMap(data, mapId));
      await forget(old);
    },
    onEncyclopediaMapTemplateRemove: async ({ templateId }) => {
      const old = encyclopedia.data?.mapTemplates?.find(item => item.id === templateId)?.image ?? '';
      encyclopedia.apply(data => removeMapTemplate(data, templateId));
      await forget(old);
    },
    /** A picture for the sign of a way of moving: made small and stored; the page puts the path into the way of moving. → path */
    onEncyclopediaModeIcon: async ({ imageDataUrl }) => {
      if (!uploadIcon) throw new Error('Хранение картинок здесь не подключено.');
      return uploadIcon(imageDataUrl, uniqueId('wmode'));
    },
    /** A stored picture that is no longer used (an old sign of a way of moving): taken off the server unless something else still shows it. */
    onEncyclopediaDropImage: async ({ path }) => { await forget(String(path ?? '')); },
    onEncyclopediaRemoveImage: async ({ entryId }) => {
      const old = entryOf(entryId).image ?? '';
      encyclopedia.apply(data => updateEntry(data, entryId, { image: '' }));
      await forget(old);
    },
  };
}
