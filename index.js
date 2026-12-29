import { configureTags } from './src/shared/tag-hub.js';
import { updateLibraryItem, updateLocation } from './src/core/location-library.js';
import { updateCard, updateLook } from './src/core/wardrobe.js';
import { initPudrenitsa } from './src/pud/start.js';
import { addToAlbum, mergeChatAlbum, normalizeAlbumBook, removeFromAlbum, updateAlbumItem } from './src/core/album.js';
import { applyLengthFactor, LENGTH_MODES, oneShotPrompt, buildContinuityBlock, buildThoughtsBlock, buildWhereabouts, cooledDown, initiativeIdeas, offstageNow, positionsNow, pruneThoughts, replySpeed, thoughtPages, wishPrompt } from './src/core/turn-extras.js';
import { formerHasHistory, releaseFormerPersonas, replyAfter, trimHandMarks, withHandMarks, withPlayerPosts } from './src/integration/scene-presence.js';
import { watchSpaces } from './src/integration/chat-spaces.js';
import { STORY_LIMITS, applyLength, charsLabel, storyChars, trimStory } from './src/core/story.js';
import { cleanContinueEnd, continueInstruction, joinContinuation, seamTail } from './src/core/continue-seam.js';
import { fixedByEntity, missingFixed,
  applyOperation,
  applyOperations,
  createDefaultState,
  createEntity,
  createOperation,
  distinctKey,
  duplicateCandidates,
  importState,
  matchEntity,
  mergeClashes,
  resolveEntityId,
  relationshipId,
  replayBase,
  rollbackMessage,
  addHeadcanons,
  closestFact,
  wordOverlap,
  dropAutoHeadcanons,
  headcanonKey,
  headcanonPairIds,
  isAutoHeadcanons,
  listHeadcanonPairs,
  remapAutoHeadcanons,
  selectHeadcanons,
  updateHeadcanons,
  withoutKnowersTail,
  selectRuntimePrompt,
  buildKnowledgePrompt,
  anchorFor,
  parseTypedDate,
  calendarShortDate,
  clockOf,
  EVENT_KINDS,
  comingEvents,
  lastingCards,
  composeOutfit,
  itemsToCards,
  QUEST_LIMITS,
  randomStart,
  eventsWithQuests,
  monthView,
  READY_SYSTEMS,
  makeClock,
  normalizeSystem,
  normalizeSystems,
  systemClimate,
  shortDate,
  buildCalendarPrompt,
  buildBirthdaysPrompt,
  dateOfDay,
  fromTemplate,
  normalizeCalendar,
  holidayEvents, normalizeEvent,
  normalizeTemplates,
  BUILTIN_CLIMATES,
  BUILTIN_SCENARIOS,
  addScenario,
  findClimate,
  normalizeClimate,
  normalizeClimates,
  normalizePlan,
  removeScenario,
  scenarioFrom,
  weatherBadge,
  weatherFor,
  weekForecast,
  describeGroups,
  diceCue,
  normalizeDice,
  recordDice,
  rollDice,
  updateDice,
  togglePick,
  viewGroups,
  addName,
  addNameFolder,
  changeNames,
  removeNameFolder,
  updateNameFolder,
  buildNamesPrompt,
  addSong, addSongFolder, importSongs, muteSong, normalizeSongState, normalizeSongs, pinSong, planSongs, recentText, removeSongFolder, removeSongs, unmuteSong, unpinSong, updateSong, updateSongFolder,
  INTIMACY_STAGES, aheadGroups, groupsAt, stageOf, heatLevel, buildQuestsPrompt, cleanShifts, closingLine, closingShifts, currentStep, groupQuests, progressOf, questCue, questId, questsOf, dueText, startText, daysLeft, QUEST_STATUSES,
  currentLocation,
  normalizeNames, normalizeAlias,
  cardNameEntry, updateLibraryCharacter, privateText, stripLatinAliases, normalizePersonaCards, addBond, updateBond, removeBond, selectBonds, buildBondsPrompt, buildPersonaPrompt, findPersonaCard, migratePersonaCards, addFolder, addLibraryCharacter,
  personalPieces,
  setupProgress,
  setupReminderDue,
  setupSteps,
  recognitionForms,
  removeName,
  updateName,
  wordsToFill,
  toTemplate,
  presentIds,
  howKnows,
  isDead,
  activeConditions,
  dossier,
  pairKey,
  uniqueId,
  buildChroniclePrompt,
  chronicleConfig,
  normalizeChronicle,
  activeSummaries,
  sceneItems,
  eventsOn,
  worldCalendarStep,
} from './src/core/index.js';
import { setSummaryOff, addMediaItem, normalizeMedia, removeMediaItem, updateMediaItem, sceneMoods, suggestMedia } from './src/core/index.js';
import { createMediaDock } from './src/ui/media-dock.js';
import { renderMediaPane } from './src/ui/media-pane.js';
import { lookupMediaTitle } from './src/integration/media-title.js';
import {
  activeCues, armCue, buildDirectionPrompt, cueBadge, cueLabel, normalizeDirection, normalizeFavorites,
  globalPinLeft, markNoteUsed, noteCooldownLeft, normalizeNoteLibrary, pinLeft, pinNote, presenceAfterReply, removeCue, removeNote, replyCountOf, saveNote, silenceCounts, startGeneration, unpinNote,
  editNote, editPin, planEvent,
} from './src/core/direction.js';
import { absOf, describePlan, makePlan, normalizePlans, removePlan } from './src/core/event-plan.js';
import { WEATHER_TEMPLATES, clearWeatherDays, paintDays, paintWeather, templateDays } from './src/core/weather.js';
import { RANDOM_DAYS_MAX, randomDays, weatherAlerts, weatherChanges } from './src/core/weather-random.js';
import { analyzeHistoryBatch, analyzeKnowledge, analyzeMessage, discoverHistoryCharacters } from './src/integration/analyzer.js';
import { selectKnowledgeCandidates } from './src/integration/knowledge-analysis.js';
import { detectConflicts } from './src/integration/conflicts.js';
import { applyBackup, backupFilename, buildBackup, parseBackup, summarizeBackup } from './src/integration/backup.js';
import { extensionApi } from './src/pud/integration/extensions-api.js';
import { folderName } from './src/pud/core/extensions.js';
import { createConsoleLog, formatConsoleReport, looksLikeProblem } from './src/core/console-log.js';
import { startConsoleWatch } from './src/integration/console-watch.js';
import { buildCleanerBackup, cleanerFilename, formatBytes, parseCleanerBackup, removeSettings, restoreSettings, scanSettings } from './src/core/settings-cleaner.js';
import { clearRelationshipPrompt, updateGmPrompt, updateCalendarPrompt, updateCardsPrompt, updateEncyclopediaPrompt, updateDirectionPrompt, updatePastPrompt, updateChroniclePrompt, updateKnowledgePrompt, updateNamesPrompt, updateBirthdaysPrompt, updatePersonaPrompt, updateBondsPrompt, updateQuestsPrompt, updateRelationshipPrompt, updateScenePrompt, updateContinuityPrompt, updateSongsPrompt, updatePhonePrompt } from './src/integration/prompt.js';
import { mountPhone } from './src/integration/phone.js';
import { askSources, askWorld, namedCards, packRecords, postsRange, rankCards, searchWorld } from './src/core/ask-world.js';
import { askHelper, HELP_TASKS } from './src/core/ask-helper.js';
import { plainAnswer, prompterMessages, PROMPTER_KINDS, translationCheckMessages } from './src/pud/core/siesta-tools.js';
import { embeddingSimilarity } from './src/integration/ask-search.js';
import { GROUP_LABELS as ENTRY_GROUP_LABELS, TYPE_LABELS as ENTRY_TYPE_LABELS } from './src/ui/pages/encyclopedia.js';
import { TYPE_GUIDE } from './src/ui/pages/encyclopedia-guide.js';
import { ENTRY_GROUPS } from './src/core/worlds.js';
import { templateSections as entryTemplateSections } from './src/core/worlds-templates.js';
import { alreadyRead, awaitsNewSwipe, forgetOldAttempts, readOfAnotherText, stateBeforeRedone } from './src/core/swipes.js';
import { buildPhonePrompt, buildReplyRequest, hasPhone, personaTexted, findPerson as findPhonePerson, keyOf as phoneKey, readPhone, PHONE_READ, replyWithPhone, pendingPhone, dropPhoneReadings, PHONE_PASSES, witnessedPosts } from './src/core/phone.js';
import { findPlaceFacts } from './src/integration/place-facts.js';
import { fillNameForms } from './src/integration/name-forms.js';
import { generateClimate, generateWeatherDays } from './src/integration/weather-generation.js';
import { generateCalendarTemplate, generateHolidays } from './src/integration/calendar-generation.js';
import { buildScenePrompt, looksFit, sceneShortage, LOOKS_RANGE } from './src/integration/world-prompt.js';
import { createTokenCounter } from './src/integration/token-counter.js';
import { createTemplatesWindow } from './src/integration/templates-window.js';
import { createIntimWindow } from './src/integration/intim-window.js';
import { createBudget, normalizeBudget } from './src/core/budget.js';
import { placesForChronicle, rulesForChronicle } from './src/core/worlds-facts.js';
import { liveData } from './src/core/worlds.js';
import { updateEntry } from './src/core/worlds.js';
import { secretSectionsOf } from './src/core/worlds-chat.js';
import { lostBetween, mountShortageBanner } from './src/integration/shortage.js';
import { mountTokenMeter } from './src/integration/token-meter.js';
import { mountAutoHint } from './src/integration/auto-hint.js';
import { mountOneShots } from './src/integration/kick-button.js';
import { createReminders, createWorldCallbacks } from './src/integration/world-actions.js';
import { linkedCards } from './src/integration/location-links.js';
import { linkedItems } from './src/integration/item-links.js';
import { cardLinks, cardNameForms, cardsByEntity, closetsByEntity } from './src/integration/card-links.js';
import { cardDigest, digestFor, introOf, mindsFor, planCards } from './src/integration/card-prompt.js';
import { translateSections } from './src/integration/card-translate.js';
import { generateCardSections } from './src/integration/card-generate.js';
import { deepenCharacter, neighboursOf } from './src/integration/card-deepen.js';
import { mentionedRecords } from './src/core/mentions.js';
import { auParsePrompt, parseAuAnswer } from './src/core/au-notes.js';
import { dormantItemIds } from './src/integration/item-tidy.js';
import { createWardrobeCallbacks, createWardrobeStore } from './src/integration/wardrobe-actions.js';
import { needsSplit } from './src/core/skills-split.js';
import { makeSection } from './src/core/index.js';
import { withMissingSections } from './src/core/character-cards.js';
import { answerLinks } from './src/core/location-library.js';
import { splitSkills } from './src/integration/skills-split.js';
import { createHoraeCallbacks } from './src/integration/horae-import.js';
import {
  LIBRARY_IMAGE_FOLDER, browseImageFolder, clearWardrobePictures, copyImageTo, deleteWardrobeImage, folderStorageStatus, isTreeImage, listInbox, moveTreeImage, prepareInbox, removeOldShelfFolders,
  setImageFolder, storedImageForModel, fileToDataUrl, shrinkDataUrl, VISION_MAX_SIDE, treeDirOf, uploadToTree, uploadWardrobeImage, uploadFullImage, imageUrl,
} from './src/integration/wardrobe-images.js';
import { inboxDirectories, newTreeFiles, placeFromPath, treeDirFor } from './src/integration/wardrobe-inbox.js';
import { libraryDirectories, newLibraryFiles } from './src/integration/library-inbox.js';
import { countImages, moveImages, tidyOldShelves } from './src/integration/image-move.js';
import { TEST_IMAGE, TEST_PROMPT, askAboutImage, dropUnseenRemarks, listVisionChoices, visionSettings } from './src/integration/vision.js';
import { WHERE_MARKER, hideSummarized, summarizedMarks } from './src/integration/chronicle-run.js';
import { sceneEventOperations, sceneTransaction } from './src/integration/scene-events.js';
import { createChronicleRunner, nextSceneText } from './src/integration/chronicle-actions.js';
import { getSettings, GM_METADATA_KEY, KULISY_BUILD, SCENE_PROMPT_KEY } from './src/integration/settings.js';
import { SIESTA, DEFAULT_GM_NAME, DEFAULT_GM_PROMPT, GM_LIMITS, acceptProposal, addMessage, dropLastReply, buildGmPrompt, buildGmRequest, clearTalk, continueTalk, editConclusion, normalizeGm, normalizeGmSettings, parseAddresses, rejectProposal, removeConclusion, resolveAssistant, setProposal, splitReply, storyStateText, toggleConclusion } from './src/core/gm-assistant.js';
import { createHistoryBatches, rebuildWithoutAutomaticHistory, historyFingerprint, sampleHistory } from './src/integration/history.js';
import { applyAnalysisResult, describeProposedChanges, tempoDelta } from './src/integration/analysis-operations.js';
import { aliasOperations } from './src/integration/name-sources.js';
import { canonKeys, namesMatch } from './src/integration/name-match.js';
import { generateGrowthFactors, generatePairGoal, directionPresets, generateTriangleFactors, generateTriangleGoal, generateHeadcanons } from './src/integration/growth.js';
import { pairTropeFactors, pairTropePace, pairTropes, triangleTropeFactors, triangleTropes, tropeLabel } from './src/integration/tropes.js';
import { getAnalysisTokenUsage } from './src/integration/analyzer.js';
import { onChangeBusy, getBusy, resetBusy, withBusy } from './src/integration/busy.js';
import { clearLog, formatLog, logEvent, timed, watchLongTasks } from './src/integration/diagnostics.js';
import { askWhere } from './src/integration/where-model.js';
import { AUX_PURPOSES, auxEnabledFor, auxGenerate, fetchAuxModels, listAuxProfiles, ownModelFor, routedContext } from './src/integration/llm.js';
import { collectRecords, triangleEdges } from './src/core/records.js';
import { mountExtensionShell, mountWindowButtons } from './src/integration/shell.js';
import { applyBarSide, normalizeBarSide } from './src/integration/bar-position.js';
import { WINDOWS, normalizeLayout, windowOf } from './src/ui/layout.js';
import { mountMessageButtons } from './src/integration/message-buttons.js';
import { mountQuoteChip } from './src/integration/quote-chip.js';
import { mountChatOverlay, extraPanes, extraPaneHooks, mediaSection, journeySection, threadsSection, DRAWER_TILES } from './src/integration/chat-overlay.js';
import { firstEvents, foldLedger, ledgerConfig, ledgerCue, ledgerNote, ledgerPrompt, ledgerRequest, normalizeHand, rumorAllowed, rumorTurn, itemId } from './src/core/ledger.js';
import { registerLedgerPanes } from './src/integration/overlay-ledger.js';
import { registerChroniclePane } from './src/integration/overlay-chronicle.js';
import { createBetween } from './src/integration/overlay-between.js';
import { WANT_RULE, setWant, wantLines } from './src/core/wants.js';
import { startCheck } from './src/core/start-check.js';
import { rhythmDue, sameSceneRun } from './src/core/rhythm.js';
import { pauseLong, recapOf } from './src/core/recap.js';
import { checkDrift } from './src/integration/drift-check.js';
import { BOND_KINDS, STANDING_RULE, addStatus, renameWithMemory, standingLines, updateStatus } from './src/core/standing.js';
import { TASTE_AWARE, TASTE_KINDS, addTaste, applyTasteSet, changeTasteSet, listTastes, putTasteSet, renameTasteSet, tasteIds, tasteKey, tasteLines, tasteTemplate, updateTastes } from './src/core/tastes.js';
import { betweenLines, groupKey, newHook, newPast, updateCard as updateBetween, moveTop, updateWorldNotes, worldLines, mergeChanges, postsText, reviewDue, reviewEvery } from './src/core/between.js';
import { applyReview, reviewChapter } from './src/integration/between-ai.js';
import { applyStale, askStale, staleCandidates } from './src/integration/stale-check.js';
import { applyArcSplit, askArcSplit } from './src/integration/arc-split.js';
import { attachPictureRoot, configurePictureFit, refreshPictures } from './src/shared/picture-fit.js';
import { registerWardrobeRooms } from './src/integration/overlay-wardrobe.js';
import { registerJourneyPane } from './src/integration/overlay-journey.js';
import { registerPlacesPane } from './src/integration/overlay-places.js';
import { materializePlace, materializeSceneLocation } from './src/integration/world-analysis.js';
import { scanAcquaintances } from './src/integration/acquaintance-scan.js';
import { guessGenders } from './src/integration/genders.js';
import { cleanHeight, heightOf, heightText } from './src/core/heights.js';
import { intimBlock, intimSections, intimText, isMinor, cleanOrientation, orientationLine, orientationOf } from './src/core/intim.js';
import { applyCycle, cycleAhead, cycleDay, cyclePrompt, describeCycle, normalizeCycle, phaseOf, withoutHidden, PHASES as CYCLE_PHASE_NAMES } from './src/core/cycle.js';
import { cycleSignList } from './src/core/cycle.js';
import { conditionUntil, cyclePhaseUntil } from './src/core/state-view.js';
import { freshMakeovers } from './src/core/makeover.js';
import { readLayout, readTown, readWish } from './src/integration/plan-generation.js';
import { checkRooms, proposeRooms, writeRooms } from './src/integration/plan-writing.js';
import { KEY_TARGETS_MAX, collectChatTexts, openKeyWordsDialog, proposeKeyWords, rankWords } from './src/integration/key-words.js';
import { closeModelTurn } from './src/integration/model-turn.js';
import { knowersHere, mentionScorer, mentionedEntities, recentSceneText, semanticScorer } from './src/integration/headcanon-retrieval.js';
import { canonSheets } from './src/integration/canon-sheets.js';

/** After the headcanon lines: only those named in the brackets know a fact; whoever was not part of it must not talk as if they were. */
const HEADCANON_RULE = 'headcanon rule: a headcanon is known only to the people named in its brackets. Whoever else is in the scene was not part of it: they do not know where it came from and do not refer to it as if they had been there.';
import { normalizeGate } from './src/integration/lore-gate.js';
import { autoSecrets, bornAt, duplicateBuckets } from './src/core/secret-tools.js';
import { describeBlocks } from './src/integration/prompt-overview.js';
import { classifyAutoSecrets, composeSecret, foldEvents } from './src/integration/secret-compose.js';
import { openSecretDialog } from './src/integration/secret-dialog.js';
import { mountSelectionChip } from './src/integration/selection-chip.js';
import { openRecordDialog } from './src/integration/record-dialog.js';
import { composeFact, findSimilarFact, FACT_PLACES } from './src/integration/fact-compose.js';
import { companionsOnStage } from './src/core/companions-stage.js';
import { applySeeds, seedFromCards } from './src/core/relation-kinds.js';
import { scanRelationSeeds } from './src/integration/relation-seed-scan.js';
import { memoryMigration } from './src/core/milestones.js';
import { DEFAULT_LOCAL_MODEL, LOCAL_MODELS, cosine, embedTexts } from './src/integration/embeddings.js';
import { textSimilarities } from './src/integration/record-retrieval.js';
import { createChatStorage } from './src/integration/storage.js';
import { createLibraryCallbacks, createLocationLibraryStore, syncChat, syncChatCards } from './src/integration/location-library-actions.js';
import { createWorldsStore } from './src/integration/worlds-store.js';
import { createHelpStore } from './src/integration/help-store.js';
import { createEncyclopedia } from './src/integration/encyclopedia.js';
import { normalizeEncyclopediaSettings } from './src/core/worlds-prompt.js';
import { createEncyclopediaCallbacks } from './src/integration/encyclopedia-actions.js';
import { buildCity, redrawCity } from './src/integration/city-build.js';
import { createExchange } from './src/integration/exchange.js';
import { pinButtons } from './src/ui/encyclopedia-pins.js';
import { autoLinkWorldCards } from './src/integration/card-links.js';
import { adoptPersonas, chatList, createCardWipe, runArchive } from './src/integration/card-wipe.js';
import { changeArchive, normalizeArchive, setKept } from './src/core/archive-clock.js';
import { activePersona, cardFitsWorld, cardsOfWorld, personaAvatarsInChat, pickPortraits, wornPersonaIsForeign } from './src/core/world-cards.js';
import { worldNarrator } from './src/core/worlds-chat.js';
import { wardrobeFocus } from './src/ui/wardrobe-focus.js';
import { personaApi } from './src/pud/integration/personas-api.js';
import { createRelationshipStudio } from './src/ui/studio.js';
import { relationLines, scaleList, scaleSeries, recentShifts, relationOverview } from './src/pud/core/relgraph.js';
import { icon as studioIcon, ICON_NAMES as STUDIO_ICON_NAMES } from './src/ui/icons.js';

const MESSAGE_EXTRA_KEY = 'kulisyV1';
// Chats analysed by Relationship Engine keep its markers; the migrated state's
// operations point at them, so reconciliation must read them (never write them).
const LEGACY_MESSAGE_EXTRA_KEY = 'relationshipEngineV1';
function messageMarker(message) {
  return message?.extra?.[MESSAGE_EXTRA_KEY] ?? message?.extra?.[LEGACY_MESSAGE_EXTRA_KEY];
}
/** How long the phone has to be quiet before the chronicler reads it. */
const PHONE_QUIET_MS = 15000;
/** The note of a story on its reply: { min, max, chars, continues, full?, hidden? }. */
const STORY_EXTRA = 'zk_story';
/** On a reply: someone away wrote by phone after it; the idea of a hero offered under it. */
const REACH_EXTRA = 'zk_reach';
const IDEA_EXTRA = 'zk_idea';
/** Plain on/off preferences edited as checkboxes in the Studio settings. */
const TOGGLE_SETTINGS = ['sendBonds', 'linkedScales', 'autoCharacterLines', 'confirmPersonaLines', 'sendMemories', 'sendTensions', 'sendFactors', 'sendHeadcanons', 'autoHeadcanons', 'trackKnowledge', 'trackWorld', 'sendScene', 'sendContinuity', 'sendCalendar', 'sendQuests', 'sendCards', 'cardsReplaceLore', 'injectPrompt', 'confirmLargeChanges', 'knowledgeSeparateRequest', 'sendKnowledge', 'setupReminder', 'sendGm', 'randomStart', 'showSpeed', 'showTurnChanges'];
let controller = null;

function normalizeEmbeddings(config) {
  return {
    mode: ['off', 'local', 'api'].includes(config?.mode) ? config.mode : 'off',
    localModel: LOCAL_MODELS[config?.localModel] ? config.localModel : DEFAULT_LOCAL_MODEL,
    // q4 is gone: its files were bigger than q8, so old "q4" settings become q8.
    dtype: 'q8',
    format: config?.format === 'gemini' ? 'gemini' : 'openai',
    url: String(config?.url ?? '').trim().slice(0, 500),
    key: String(config?.key ?? '').trim().slice(0, 500),
    model: String(config?.model ?? '').trim().slice(0, 200),
    threshold: Math.max(0, Math.min(0.95, Number(config?.threshold) || 0)),
    recordsLimit: config?.recordsLimit == null ? 6 : Math.max(0, Math.min(40, Math.round(Number(config.recordsLimit)) || 0)),
    chronicleLimit: config?.chronicleLimit == null ? 3 : Math.max(0, Math.min(40, Math.round(Number(config.chronicleLimit)) || 0)),
  };
}

/** The model for translation: the same fields as the auxiliary API's (a profile or a URL, a key, a model). */
function normalizeTranslate(raw) {
  const mode = ['off', 'profile', 'custom'].includes(raw?.mode) ? raw.mode : 'off';
  return {
    mode,
    profileId: String(raw?.profileId ?? '').slice(0, 200),
    url: String(raw?.url ?? '').trim().slice(0, 500),
    key: String(raw?.key ?? '').trim().slice(0, 500),
    model: String(raw?.model ?? '').trim().slice(0, 200),
    maxTokens: Math.max(256, Math.min(32000, Math.round(Number(raw?.maxTokens)) || 4096)),
  };
}

function normalizeAskModel(raw) {
  const mode = ['off', 'main', 'profile', 'custom'].includes(raw?.mode) ? raw.mode : 'off';
  return { ...normalizeTranslate({ ...raw, maxTokens: raw?.maxTokens || 6000 }), mode, noThinking: Boolean(raw?.noThinking) };
}

function normalizeWhereModel(raw) {
  const mode = ['off', 'main', 'profile', 'custom'].includes(raw?.mode) ? raw.mode : 'off';
  return { ...normalizeTranslate({ ...raw, maxTokens: raw?.maxTokens || 2000 }), mode, noThinking: raw?.noThinking !== false };
}

function normalizeAskSense(raw) {
  return {
    sense: ['shared', 'local', 'off'].includes(raw?.sense) ? raw.sense : 'shared',
    senseModel: LOCAL_MODELS[raw?.senseModel] ? raw.senseModel : DEFAULT_LOCAL_MODEL,
  };
}

function normalizeAux(aux) {
  const mode = ['off', 'profile', 'custom'].includes(aux?.mode) ? aux.mode : 'off';
  return {
    mode,
    profileId: String(aux?.profileId ?? '').slice(0, 200),
    url: String(aux?.url ?? '').trim().slice(0, 500),
    key: String(aux?.key ?? '').trim().slice(0, 500),
    model: String(aux?.model ?? '').trim().slice(0, 200),
    maxTokens: Math.max(256, Math.min(32000, Math.round(Number(aux?.maxTokens)) || 4096)),
    fallbackToMain: Boolean(aux?.fallbackToMain),
    noThinking: aux?.noThinking !== false,
    purposes: Object.fromEntries(Object.keys(AUX_PURPOSES).map(key => [key, aux?.purposes?.[key] !== false])),
  };
}

/** SillyTavern popups render their text as HTML. */
const SLIP_LABELS = Object.freeze({ outfit: 'одежда', item: 'предмет', time: 'время', place: 'место', looks: 'внешность', world: 'правила мира', persona: 'написано за персону' });

/** A long list of ticks in a tavern popup scrolls inside, so the buttons stay on the screen. */
function scrollableInputs(popup) {
  try {
    if (popup?.inputControls) Object.assign(popup.inputControls.style, { maxHeight: '55vh', overflowY: 'auto', textAlign: 'left' });
  } catch (error) { console.warn('[Kulisy] Could not make the popup list scroll.', error); }
  return popup;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

async function initKulisy() {
  if (controller) return controller;
  const context = SillyTavern.getContext();
  const settings = getSettings(context);
  // State of the folder «Гардероб» (see refreshInbox); declared early: the snapshot reads it.
  let inboxInfo = { available: false, count: 0, places: [], things: 0, reason: '' };
  /**
   * Pictures for the round marks of the heroes (instead of two letters): the portrait of the hero's card in the library (by name or alias).
   * Only heroes who are in the library get one; the others keep their letters.
   */
  function portraitsOf(currentState) {
    const library = locationLibrary.get();
    const linked = new Map(cardsByEntity(currentState, library));
    const persona = currentState === state ? personaCardNow() : null;
    if (persona && currentState.ui?.personaId) linked.set(currentState.ui.personaId, persona);
    const picked = pickPortraits(Object.values(currentState.entities ?? {}), library, linked, chatBoundWorld());
    return Object.fromEntries(Object.entries(picked).map(([entityId, image]) => [entityId, imageUrl(image)]));
  }
  /** Who does the work of a purpose now: the auxiliary model (profile or own URL) or the chat's own one. */
  function whoDoesPurpose(purpose) {
    try {
      if (!auxEnabledFor(settings, purpose)) return 'основная модель чата (та, что выбрана для чата в таверне)';
      const aux = settings.aux ?? {};
      const own = ownModelFor(settings, purpose);
      if (own) {
        const label = purpose === 'ask' ? 'своя модель Сиесты' : 'модель для перевода';
        if (own.mode === 'profile') return `${label}, профиль «${listAuxProfiles(SillyTavern.getContext()).find(profile => profile.id === own.profileId)?.name || 'не выбран'}»`;
        return `${label} «${own.model || 'не указана'}»`;
      }
      if (aux.mode === 'profile') {
        const name = listAuxProfiles(SillyTavern.getContext()).find(profile => profile.id === aux.profileId)?.name;
        return `вспомогательная модель, профиль «${name || 'не выбран'}»`;
      }
      return `вспомогательная модель «${aux.model || 'не указана'}»`;
    } catch { return 'основная модель чата'; }
  }
  let inboxPrepared = false;
  // The same for the folder «Библиотека» (library-inbox.js): its folders follow the library's, so they are laid out again on every check.
  let libraryInboxInfo = { available: false, count: 0, reason: '' };
  let inboxChecking = null;
  // Places kept across chats (folders like a gallery); see location-library-actions.js.
  // A change to the library or the wardrobe redraws the Studio once (after the current step),
  // so a saved card or place shows as saved, not as it was.
  let redrawSoon = false;
  const storeChanged = () => {
    if (redrawSoon) return;
    redrawSoon = true;
    queueMicrotask(() => { redrawSoon = false; try { notify(); } catch (error) { console.error('[Kulisy] Redraw after a store change failed.', error); } });
  };
  // A card edited in the library changes what the narrator is sent: the prompt is rebuilt too.
  let promptSoon = false;
  // the persona window redraws its list when the library changes (a new portrait of a card, a renamed card)
  const libraryListeners = new Set();
  const sceneListeners = new Set();
  // The little player of «Медиа → Плеер» hangs on the page itself, so the music goes on while windows come and go.
  const mediaDock = createMediaDock(document);
  // The people of the worlds live in the encyclopedia's own file (worlds-store.js), not in the settings: one place on disk for what the
  // encyclopedia shows. The file is read here, before anything asks for the library, so the library stays something that can be read at once.
  const worldsStore = createWorldsStore({ context: () => SillyTavern.getContext() });
  let libraryInFile = false;
  try {
    const first = await worldsStore.load();
    if (first.status === 'ok' || first.status === 'empty') {
      libraryInFile = true;
      // the first start after the move: what the settings kept goes into the file, and only when the file has taken it the settings let it go
      const old = settings.locationLibrary;
      const hasOld = old && ['folders', 'locations', 'items', 'characters', 'bonds'].some(key => Array.isArray(old[key]) && old[key].length);
      if (!first.library && hasOld) {
        const moved = await worldsStore.setLibrary(old, { now: true });
        if (moved) { delete settings.locationLibrary; context.saveSettingsDebounced(); }
        else libraryInFile = false;
      } else if (first.library && old) { delete settings.locationLibrary; context.saveSettingsDebounced(); }
      // Once: the old shelves of places and things are in the worlds now (the last two rooms came in the inbox), so the copies are let go.
      // Folders and the people stay. The guard is the presence of those two rooms, so nothing goes before they are accepted.
      const lib = first.library;
      const names = new Set((first.data?.entries ?? []).map(entry => entry.name));
      if (lib && ((lib.locations?.length ?? 0) || (lib.items?.length ?? 0)) && names.has('Бар (Пентхаус Бонтен)') && names.has('Коридор второго этажа (Пентхаус Бонтен)')) {
        await worldsStore.setLibrary({ ...lib, locations: [], items: [] }, { now: true });
      }
    }
  } catch (error) { console.warn('[Kulisy] The people of the worlds could not be read from the encyclopedia file; the old copy in the settings is used.', error); }
  const locationLibrary = createLocationLibraryStore({
    settings: () => settings,
    save: () => context.saveSettingsDebounced(),
    backing: libraryInFile ? { read: () => worldsStore.library, write: library => { worldsStore.setLibrary(library); } } : null,
    onChange: () => {
      storeChanged();
      for (const listener of libraryListeners) { try { listener(); } catch (error) { console.error('[Kulisy] A library listener failed.', error); } }
      if (promptSoon) return;
      promptSoon = true;
      queueMicrotask(() => {
        promptSoon = false;
        try { refreshPrompt(); } catch (error) { console.error('[Kulisy] Prompt refresh after a library change failed.', error); }
      });
    },
  });
  const wardrobeStore = createWardrobeStore({ settings: () => settings, save: () => context.saveSettingsDebounced(), onChange: storeChanged });
  // Corrections after a slip, sent with the next reply only.
  const reminders = createReminders();
  const storage = createChatStorage(() => SillyTavern.getContext(), createDefaultState, importState);
  const listeners = [];
  const subscribers = new Set();
  let state = storage.load();
  let studio;
  let unmountShell = () => {};
  let analysisQueue = Promise.resolve();
  let chatEpoch = 0;
  let historyQueued = false;
  const busy = getBusy();
  // How many answers in a row came back without the chronicler's part (see noteChronicler).
  // Declared up here: uiState() reads it, and the Studio asks for uiState() while init runs.
  const chroniclerHealth = { silent: 0, lastError: '', warned: false };
  const unsubscribeBusy = onChangeBusy(next => {
    Object.assign(busy, next);
    notify();
  });
  Object.assign(busy, getBusy());

  function uiState() {
    const persona = state.ui?.personaId && state.entities[state.ui.personaId] ? state.ui.personaId : '';
    const tavernList = tavernPersonas();
    const chatAvatar = personaAvatarForChat();
    const personaEntity = persona ? state.entities[persona] : null;
    const boundPersonaName = personaEntity?.name ?? '';
    const chatPersona = chatAvatar ? (tavernList.find(item => item.avatarId === chatAvatar)?.name ?? '') : '';
    return {
      ...state,
      headcanonPairs: listHeadcanonPairs(state),
      sceneHeadcanons: [...sceneHeadcanons],
      headcanonInfo: { ...headcanonInfo },
      pairs: Object.values(state.relationships).filter(relation => relation.from !== persona),
      personaId: persona,
      // the signs of the women's journal for the persona: shown in her «Состояние» tab (nothing hidden in it)
      cycleSigns: (() => { try { return settings.enabled && cyclePersona(state) ? cycleSignList(state.ui?.cycle, state.world?.clock?.day ?? 0) : []; } catch { return []; } })(),
      tavernPersonas: tavernList,
      chatPersonaName: chatPersona,
      personaBoundName: boundPersonaName,
      personaAvatar: boundPersonaAvatar(),
      personaPrivate: personaPrivateText(),
      personaCards: normalizePersonaCards(settings.personaCards),
      personaCardId: personaCardNow()?.id ?? '',
      personaCardChosen: Boolean(state.ui?.personaCard),
      personaTavernDescription: tavernPersonaDescription(),
      bondsNow: selectBonds(locationLibrary.get().bonds, { presentCardIds: presentCardIdsNow(), personaCardId: personaCardNow()?.id ?? '', knownCardIds: locationLibrary.get().characters.map(card => card.id) }).map(bond => bond.id),
      bondsChat: bondsChatInfo(),
      gm: assistantView(),
      personaMismatch: Boolean(persona && chatPersona && boundPersonaName
        && boundPersonaName.toLocaleLowerCase('ru-RU') !== chatPersona.toLocaleLowerCase('ru-RU')),
      settings: {
        autoTrack: settings.autoAnalyze, barSide: normalizeBarSide(settings.barSide), drawerHidden: drawerHiddenNow(),
        promptBudget: normalizeBudget(settings.promptBudget),
        headcanonLimit: settings.headcanonLimit,
        knowledgeCandidates: settings.knowledgeCandidates,
        itemsDormantAfter: settings.itemsDormantAfter ?? 40,
        directorSilenceAfter: settings.director?.silenceAfter ?? 4,
        directorHotkeys: settings.director?.hotkeys !== false,
        imageStorage: settings.imageStorage === 'folder' ? 'folder' : 'server',
        largeChangeThreshold: settings.largeChangeThreshold,
        chronicle: structuredClone(settings.chronicle ?? {}),
        aux: structuredClone(settings.aux),
        translate: structuredClone(settings.translate),
        askModel: structuredClone(settings.askModel),
        whereModel: structuredClone(settings.whereModel),
        deepModel: structuredClone(settings.deepModel),
        askWorld: structuredClone(settings.askWorld),
        embeddings: structuredClone(settings.embeddings),
        loreGate: normalizeGate(settings.loreGate),
        ...Object.fromEntries(TOGGLE_SETTINGS.map(key => [key, settings[key] !== false])),
      },
      promptPreview: buildInjectionText(state, persona) || 'Пока пусто: нет связей с ненулевыми показателями.',
      promptTokens,
      knowledgePreview: withoutHidden(buildKnowledgeText(state)),
      leaks: openLeaks(),
      slips: openSlips(),
      factorHits: factorHits(),
      entityPortraits: (() => { try { return portraitsOf(state); } catch { return {}; } })(),
      tavernCharacters: (() => { try { return (SillyTavern.getContext().characters ?? []).filter(item => item?.avatar).map(item => ({ avatar: String(item.avatar), name: String(item.name ?? item.avatar) })); } catch { return []; } })(),
      narratorNow: currentNarrator(),
      archive: normalizeArchive(settings.archive),
      tavernAvatars: (() => { try { const known = SillyTavern.getContext().powerUserSettings?.personas; return known && Object.keys(known).length ? Object.keys(known) : null; } catch { return null; } })(),
      calendar: calendarView(state),
      calendarToday: dateOfDay(calendarOf(state), state.world?.clock?.day ?? 0),
      calendarSystems: calendarLibrary(),
      calendarTemplates: normalizeTemplates(settings.calendarTemplates),
      names: normalizeNames(settings.nameLibrary),
      songs: normalizeSongs(settings.songLibrary),
      media: normalizeMedia(settings.mediaLibrary),
      album: normalizeAlbumBook(settings.album),
      albumChatId: String(SillyTavern.getContext().getCurrentChatId?.() ?? ''),
      mediaNow: mediaDock.current()?.id ?? '',
      songsChat: normalizeSongState(state.ui?.songs, { songIds: normalizeSongs(settings.songLibrary).songs.map(song => song.id) }),
      songsReport,
      songsTokens,
      dice: { rollMode: normalizeDice(settings.intimacyDice).rollMode, avoidRepeat: normalizeDice(settings.intimacyDice).avoidRepeat, autoRoll: normalizeDice(settings.intimacyDice).autoRoll, groups: describeGroups(settings.intimacyDice), historyCount: normalizeDice(settings.intimacyDice).history.length },
      weather: currentWeather(state),
      weatherSet: state.world?.weather ?? null,
      weatherPlan: normalizePlan(state.ui?.weatherPlan),
      weatherClimates: [...BUILTIN_CLIMATES, ...normalizeClimates(settings.weatherClimates)],
      weatherScenarios: BUILTIN_SCENARIOS,
      weatherWeek: weekForecast(state, { plan: state.ui?.weatherPlan, climates: settings.weatherClimates, dateOfDay: day => dateOfDay(calendarOf(state), day), ...weatherCalendar(state) }),
      weatherDated: Boolean(dateOfDay(calendarOf(state), state.world?.clock?.day ?? 0)),
      quests: questsOf(state),
      questToday: state.world?.clock?.day ?? 0,
      questSecretsHidden: settings.sendQuests === false,
      namesChatOff: Boolean(state.ui?.namesOff),
      setup: setupSnapshot(),
      cardGenders: cardGenders(),
      namesTokens,
      calendarTokens,
      reveals: openReveals(),
      promptBlocks: describeBlocks({
        parts: { ...promptParts, knowledge: withoutHidden(promptParts.knowledge) },
        tokens: { chronicle: chronicleTokens, scene: sceneTokens, calendar: calendarTokens, knowledge: knowledgeTokens, cards: cardsTokens, encyclopedia: encyclopediaTokens, persona: personaTokens, bonds: bondsTokens, names: namesTokens, quests: questsTokens, gm: gmTokens, phone: phoneTokens, songs: songsTokens, relationships: promptTokens, direction: directionTokens },
        enabled: settings.enabled ? {
          chronicle: chronicleConfig(settings.chronicle).enabled ? true : 'Хроника выключена: сводки не пишутся и не уходят модели.',
          scene: settings.sendScene !== false && settings.trackWorld !== false ? true : 'Выключено: «Сцена в промпт» или слежение за миром.',
          calendar: settings.sendCalendar !== false ? true : 'Выключено: «Календарь в промпт».',
          knowledge: settings.sendKnowledge !== false ? true : 'Выключено: «Знания в промпт».',
          cards: settings.sendCards !== false ? true : 'Выключено: «Карточки в промпт» (Настройки → Знания и сцена).',
          encyclopedia: normalizeEncyclopediaSettings(settings.encyclopedia).send ? true : 'Выключено: «Отправлять энциклопедию» (окно «Энциклопедия миров» → «Что получит модель»).',
          bonds: settings.sendBonds !== false ? true : 'Выключено: «Записи» на странице «Отношения → Записи» (Настройки → Знания и сцена).',
          persona: true,
          names: state.ui?.namesOff ? 'Выключено в этом чате (Мир → Имена).' : normalizeNames(settings.nameLibrary).enabled ? true : 'Выключено: переключатель «Отправлять имена» (Мир → Имена).',
          quests: settings.sendQuests !== false ? true : 'Выключено: «Квесты в промпт» (Настройки → Знания и сцена).',
          gm: settings.sendGm !== false ? true : 'Выключено: «Отправлять договорённости с ассистентом» (Настройки).',
          phone: true,
          songs: normalizeSongs(settings.songLibrary).enabled ? true : 'Выключено: переключатель «Отправлять песни» (Мир → Песни).',
          relationships: settings.injectPrompt ? true : 'Выключено: отправка отношений.',
        } : Object.fromEntries(['chronicle', 'scene', 'calendar', 'knowledge', 'cards', 'encyclopedia', 'persona', 'names', 'quests', 'gm', 'phone', 'songs', 'relationships', 'direction'].map(id => [id, 'Закулисье выключено.'])),
      }),
      tidy: { autoSecrets: autoSecrets(state).length, foldable: duplicateBuckets(state).reduce((sum, bucket) => sum + bucket.events.length, 0) },
      dossiers: Object.fromEntries(Object.keys(state.entities).map(id => [id, dossier(state, id)])),
      knowledgeTokens,
      chronicleTokens,
      sceneTokens,
      scenePreview: buildSceneText(state) || '',
      locationLibrary: locationLibrary.get(),
      linkedLocationIds: [...linkedCards(state).keys()],
      linkedItemIds: [...linkedItems(state).keys()],
      linkedCharacterIds: [...cardLinks(state).keys()],
      fixed: fixedNow(),
      cardByEntity: Object.fromEntries([...cardsByEntity(state, locationLibrary.get())].map(([entityId, card]) => [entityId, { id: card.id, name: card.name }])),
      cardsReport,
      cardsTokens,
      chatKey: String(SillyTavern.getContext().getCurrentChatId?.() ?? ''),
      wardrobe: wardrobeStore.get(),
      inbox: { ...inboxInfo },
      libraryInbox: { ...libraryInboxInfo },
      looksFit: looksStatus(state),
      dormantItemIds: shadeItems(state),
      duplicates: cachedDuplicates(state).map(pair => ({ ...pair, fromName: state.entities[pair.fromId]?.name ?? '', intoName: state.entities[pair.intoId]?.name ?? '' })),
      scaleLabels: Object.fromEntries((state.config?.scales ?? []).map(scale => [scale.id, scale.label])),
      visionChoices: listVisionChoices(SillyTavern.getContext(), settings.wardrobeVision),
      personaLookModel: personaLookValue(),
      analysisTokens: getAnalysisTokenUsage(),
      chroniclerSilent: chroniclerHealth.silent >= 2 ? { count: chroniclerHealth.silent, reason: chroniclerHealth.lastError } : null,
      modelBusy: busy.busy,
      modelBusyLabel: busy.label,
    };
  }

  function buildPromptPreview(persona) {
    if (!settings.enabled || !settings.injectPrompt) return 'Инъекция отключена настройками.';
    const text = buildInjectionText(state, persona);
    return text || 'Пока пусто: нет связей с ненулевыми показателями.';
  }

  const store = {
    getState: uiState,
    subscribe(listener) { subscribers.add(listener); return () => subscribers.delete(listener); },
  };

  // Set once the chat overlay is mounted (end of init); a no-op before that.
  let refreshChatOverlay = () => {};

  // Twin characters are found by comparing every name with every other: on each redraw that was the heaviest thing Kulisy did
  // (the panel lagged on every reply). The answer only changes with the names, the lines, the history or the «different people» marks.
  let duplicatesMemo = { key: '', value: [] };
  function cachedDuplicates(source) {
    const key = JSON.stringify([
      Object.values(source.entities ?? {}).map(entity => [entity.id, entity.name, entity.aliases]),
      source.ui?.distinctPairs ?? [], Object.keys(source.relationships ?? {}).length, (source.operations ?? []).length,
    ]);
    if (duplicatesMemo.key !== key) duplicatesMemo = { key, value: duplicateCandidates(source) };
    return duplicatesMemo.value;
  }

  function notify() {
    // The snapshot is the heaviest thing Kulisy builds: once for all, and not at all while nobody looks (the panel closed).
    let shared;
    for (const subscriber of subscribers) {
      try {
        if (subscriber.wants && !subscriber.wants()) continue;
        subscriber(shared ??= timed('снимок состояния для окон', uiState));
      } catch (error) { console.error('[Kulisy] UI subscriber failed.', error); }
    }
    refreshChatOverlay();
    scheduleLooksRoom();
    emitAssistant();
    for (const listener of sceneListeners) { try { listener(); } catch (error) { console.error('[Kulisy] A scene listener failed.', error); } }
  }

  /** The check of what fits builds blocks anew: once for a burst of changes, not on each of them. */
  let looksTimer = 0;
  function scheduleLooksRoom() {
    if (looksTimer) return;
    looksTimer = setTimeout(() => { looksTimer = 0; warnShortages(); }, 600);
  }

  const spare = 10_000_000;
  const shortageBanner = mountShortageBanner({
    onOpen: note => { try {
      if (note.raise) { Promise.resolve(changeSettings({ settings: { promptBudget: note.raise } })).catch(error => logEvent('warn', 'Объём не увеличился', error)); return; }
      studio?.openSettings(note.section, note.field ? { focus: note.field } : undefined); } catch (error) { console.error('[Kulisy] Could not open the settings of the volume.', error); } },
  });

  /** The hint of a first chat: nothing is written down by itself until «Проверять ответы сами» is on. Answered once. */
  const hintAnswered = () => { settings.autoHintSeen = true; SillyTavern.getContext().saveSettingsDebounced(); };
/** The one-shot buttons above the input field: armed for ONE next generation; released when the reply arrives or the writing is stopped. */
  const armedShots = new Set();
  let heroPick = '';
  let lengthPick = '';
  let kickNote = '';
  let noteTimer = 0;
  /** The interceptor raises it when a main generation starts; the first request that follows takes the changed length limit. */
  let lengthPending = false;
  const shotsActive = () => [...armedShots].some(id => id !== 'push') || Boolean(heroPick) || Boolean(lengthPick);
  const afterShotChange = () => { refreshPrompt(); showAutoHint(); };
  /** «Забыть прошлые попытки»: what old swipes left in the story and in the other swipes' notes goes; the frame and the rest stay. */
  async function forgetAttemptsNow() {
    try {
      if (isGenerationActive()) { globalThis.toastr?.info?.('Сейчас идёт генерация — попробуй, когда ответ придёт.', 'Закулисье'); return; }
      const ctx = SillyTavern.getContext();
      const out = forgetOldAttempts(state, ctx.chat ?? [], { noteKey: MESSAGE_EXTRA_KEY });
      if (!out.attempts && !out.notes) {
        const last = [...(ctx.chat ?? [])].reverse().find(message => !message?.is_user && !message?.is_system);
        const swipes = Array.isArray(last?.swipes) ? last.swipes.length : 0;
        globalThis.toastr?.info?.(swipes > 1
          ? `У последнего ответа свайпов: ${swipes}. Закулисье ни одного не запомнило: в запрос они не попадают, чистить нечего.`
          : 'Следов от прошлых попыток нет.', 'Закулисье');
        return;
      }
      if (out.attempts) await commit(out.state, true);
      if (out.notes) await ctx.saveChat?.();
      globalThis.toastr?.success?.(`Забыто: прошлых попыток ${out.attempts}, заметок в чужих свайпах ${out.notes}. Кадр и остальное на месте.`, 'Закулисье');
    } catch (error) { console.error('[Zakulisie] Old attempts were not cleared.', error); globalThis.toastr?.error?.('Не вышло очистить: ' + error.message, 'Закулисье'); }
  }
  const oneShotButtons = mountOneShots({
    onForget: forgetAttemptsNow,
    onToggle: id => { if (armedShots.has(id)) armedShots.delete(id); else armedShots.add(id); afterShotChange(); },
    onHero: id => { heroPick = id; afterShotChange(); },
    onLength: id => { lengthPick = id; afterShotChange(); },
    // typing: the words are kept at once, the prompt is rebuilt once she stops (not on every letter: that froze the page)
    onNote: text => {
      kickNote = String(text ?? '').slice(0, 500);
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => { try { refreshPrompt(); } catch (error) { console.warn('[Zakulisie] The prompt was not rebuilt after the note.', error); } }, 700);
    },
    heroOptions: () => presentIds(state).filter(id => state.entities?.[id]?.name && id !== state.ui?.personaId).map(id => [id, state.entities[id].name]),
  });
  function releaseKick() { lengthPending = false; if (!shotsActive()) return; for (const id of [...armedShots]) if (id !== 'push') armedShots.delete(id); heroPick = ''; lengthPick = ''; kickNote = ''; afterShotChange(); }

  const autoHint = mountAutoHint({
    onEnable: () => { Promise.resolve(changeSettings({ settings: { autoTrack: true } })).catch(error => logEvent('warn', 'Проверка ответов не включилась', error)); },
    onMore: () => { try { studio?.openSettings('behaviour'); } catch (error) { console.error('[Kulisy] Could not open the settings of the automatics.', error); } },
    onDismiss: hintAnswered,
  });
  function showAutoHint() {
    try {
      // switched on once, by any road: the person knows about it
      if (settings.autoAnalyze && !settings.autoHintSeen) hintAnswered();
      oneShotButtons.update({ show: Boolean(settings.enabled && SillyTavern.getContext().getCurrentChatId?.()), armed: armedShots, hero: heroPick, length: lengthPick, note: kickNote });
      autoHint.update(Boolean(settings.enabled && !settings.autoAnalyze && !settings.autoHintSeen && SillyTavern.getContext().getCurrentChatId?.()));
    } catch (error) {
      console.warn('[Kulisy] The hint about the check of replies failed.', error);
    }
  }

  /** Everything that the volumes of the settings cut or keep from the model right now: the notes of the strip above the chat. */
  function shortageNotes() {
    const notes = [];
    const add = (id, title, text, section, field = '') => notes.push({ id, title, text, section, field });
    const names = ids => [...new Set(ids)].map(id => state.entities[id]?.name ?? id).join(', ');
    const attempt = (label, check) => { try { check(); } catch (error) { logEvent('warn', `Не удалось проверить, всё ли влезает: ${label}`, error); } };
    const compare = (id, title, sent, full, section, field, advice) => {
      const lost = lostBetween(sent, full);
      if (lost) add(id, title, `не влезло строк: ${lost.lines} (около ${lost.characters} знаков). ${advice}`, section, field);
    };
    // everything shares one volume, so there is one note: what did not fit, and one button to give more
    const lostIn = [];
    const lose = (name, sent, full) => { if (lostBetween(sent, full)) lostIn.push(name); };
    attempt('сцена', () => {
      if (settings.sendScene === false || settings.trackWorld === false) return;
      const lost = sceneShortage(state, sceneOptions(state));
      if (lost.looks.length) lostIn.push('одежда');
      if (lost.dropped) lostIn.push('сцена');
    });
    attempt('знания', () => {
      if (settings.sendKnowledge === false || !promptParts.knowledge) return;
      const chat = SillyTavern.getContext().chat;
      const castIds = [...presentIds(state), ...mentionedEntities(state, recentSceneText(chat, 2, 3000))];
      const options = { castIds, genders: cardGenders(), heights: settings.sendHeights === false ? {} : Object.fromEntries(Object.entries(heightsOf(state)).map(([id, height]) => [id, height.cm])) };
      lose('знания', buildKnowledgeLinesText(state, chat), buildKnowledgePrompt(state, { ...options, maxCharacters: spare }));
    });
    attempt('отношения', () => {
      if (!promptParts.relationships) return;
      lose('отношения', promptParts.relationships, relationshipsFull);
    });
    attempt('карточки', () => { if (cardsReport?.trimmed) lostIn.push(`карточки (${(cardsReport.trimmedNames ?? []).join(', ')})`); });
    attempt('энциклопедия', () => {
      if (!normalizeEncyclopediaSettings(settings.encyclopedia).send || encyclopedia.status !== 'ready') return;
      if (encyclopedia.plan()?.dropped) lostIn.push('энциклопедия');
    });
    attempt('хроника', () => {
      const chronicle = chronicleConfig(settings.chronicle);
      if (!chronicle.enabled || !promptParts.chronicle) return;
      lose('хроника', promptParts.chronicle, chronicleFull);
    });
    attempt('песни', () => { if (songsReport?.entries?.some(entry => entry.trimmed)) lostIn.push('песни'); });
    if (lostIn.length) {
      const budget = normalizeBudget(settings.promptBudget);
      const raise = normalizeBudget(Math.ceil(budget * 1.5 / 1000) * 1000);
      notes.push({
        id: `budget:${lostIn.join(',')}`, title: 'Мало места', section: 'prompt', field: 'Общий объём',
        text: `в ${budget.toLocaleString('ru-RU')} токенов не поместилось: ${lostIn.join(', ')}.`,
        ...(raise > budget ? { raise, button: `Увеличить до ${raise.toLocaleString('ru-RU')}` } : {}),
      });
    }
    attempt('квесты', () => {
      if (!promptParts.quests) return;
      const present = new Set(presentIds(state));
      const due = questsOf(state).filter(quest => quest.status === 'active' && (!quest.secret || (quest.knownByIds ?? []).some(id => present.has(id))));
      if (due.length > QUEST_LIMITS.sent) add('quests', 'Квесты', `идут ${due.length}, а модели уходят первые ${QUEST_LIMITS.sent}. Отложи лишние.`, '');
    });
    return notes;
  }

  let shortageSeen = '';
  let shortageSeenAt = 0;
  let shortageConfirmed = '';
  let shortageRecheck = 0;
  /** The strip above the chat, brought up to date. */
  function warnShortages() {
    showAutoHint();
    try {
      const off = !settings.enabled || settings.looksWarning === false || !SillyTavern.getContext().getCurrentChatId?.();
      const notes = off ? [] : shortageNotes();
      const signature = notes.map(note => note.id).sort().join('|');
      // a shortage is shown only when two looks in a row, a moment apart, see the same one: the block that was just rebuilt
      // may be a step behind the state for a second, and the strip then flashed for nothing
      if (!signature) { shortageSeen = ''; shortageSeenAt = 0; shortageConfirmed = ''; shortageBanner.update([]); return; }
      if (signature === shortageConfirmed || (signature === shortageSeen && Date.now() - shortageSeenAt >= 1000)) { shortageConfirmed = signature; shortageBanner.update(notes); return; }
      if (signature !== shortageSeen) { shortageSeen = signature; shortageSeenAt = Date.now(); }
      clearTimeout(shortageRecheck);
      shortageRecheck = setTimeout(warnShortages, 1500);
    } catch (error) {
      console.warn('[Kulisy] The check of the volumes failed.', error);
    }
  }

  async function commit(next, immediate = true) {
    const before = state;
    state = importState(next);
    try {
      await storage.save(state);
    } catch (error) {
      logEvent('error', 'Не удалось сохранить отношения в чат', error);
      throw error;
    }
    refreshPrompt();
    notify();
    autoDice(before, state).catch(error => console.error('[Kulisy] Auto dice failed.', error));
    return state;
  }

  let promptTokens = 0;
  let continuityTokens = 0;
  // The relationships as they would be with no limit, built at the same moment and from the same state as what was sent:
  // the check «did it fit» compares these two (a later build from another state, e.g. while a reply is redone, lied).
  let relationshipsFull = '';
  /** The chronicle built with room to spare at the same moment as the sent one: the strip compares these two, not a sent block of the past with a fresh one. */
  let chronicleFull = '';
  let knowledgeTokens = 0;
  let namesTokens = 0;
  let questsTokens = 0;
  let gmTokens = 0;
  let phoneTokens = 0;
  let phoneCut = 0; // messages of the phone window that did not fit
  let phoneWindow = null; // src/integration/phone.js
  let gmBusy = false; // the assistant is answering
  // Songs of the library that are in the scene (core/song-library.js): the last decision, for the drawer and the page.
  let songsTokens = 0;
  let songsReport = null;
  let cardsTokens = 0;
  let encyclopediaTokens = 0;
  let personaTokens = 0;
  let bondsTokens = 0;
  // Character cards (card-prompt.js): when each character's «entrance» sections last went out, and the last decision for the page.
  const cardTracker = new Map();
  let cardsReport = null;
  let chronicleTokens = 0;
  let sceneTokens = 0;
  let calendarTokens = 0;
  /** What each block may take on this turn (characters; the encyclopedia in tokens), filled by refreshPromptNow. */
  const volumes = {};
  const roomFor = id => volumes[id] ?? normalizeBudget(settings.promptBudget) * 3;

  // The tokenizer of the chosen model, asked in the background (token-counter.js): the synchronous getTokenCount of the
  // tavern froze the page on every post, because refreshPrompt counts a dozen blocks.
  const tokenCounter = createTokenCounter({
    tokenizer: () => SillyTavern.getContext().getTokenCountAsync ?? null,
    model: () => { const ctx = SillyTavern.getContext(); return `${ctx.mainApi ?? ''} ${ctx.getTokenizerModel?.() ?? ''}`; },
    onUpdate: () => refreshPrompt(),
  });
  function countTokens(text) { return tokenCounter.count(text); }

  // The pill at the bottom right: what Zakulisie adds and how big the last whole request was.
  const tokenMeter = mountTokenMeter({
    mine: () => (settings.enabled ? [chronicleTokens, sceneTokens, calendarTokens, knowledgeTokens, cardsTokens, encyclopediaTokens, personaTokens, bondsTokens, namesTokens, questsTokens, gmTokens, phoneTokens, songsTokens, promptTokens, directionTokens].reduce((sum, value) => sum + (Number(value) || 0), 0) : 0),
    budget: () => settings.promptBudget,
    count: async text => { const ask = SillyTavern.getContext().getTokenCountAsync; return ask ? ask(text) : countTokens(text); },
    onOpen: () => { try { studio?.openSettings('prompt'); } catch (error) { console.error('[Zakulisie] Could not open the page of the request.', error); } },
  });

  /** Who can be met in the phone: the cards attached to the chat, the characters of its world, the heroes of the chat, the persona. */
  function phonePeople() {
    const people = new Map();
    const add = (name, names, image = '', persona = false) => {
      const key = phoneKey(name);
      if (!key) return;
      const known = people.get(key);
      if (!known) { people.set(key, { name: String(name).trim(), names: names.filter(Boolean), image, ...(persona ? { persona: true } : {}) }); return; }
      known.names.push(...names.filter(Boolean));
      known.image ||= image;
    };
    try {
      const ctx = SillyTavern.getContext();
      const library = locationLibrary.get();
      const picture = card => (card?.image ? imageUrl(card.image) : card?.avatar ? `User Avatars/${encodeURIComponent(card.avatar)}` : '');
      const own = personaCardNow();
      const personaEntity = state.entities[state.ui?.personaId];
      add(ctx.name1 || personaEntity?.name, [own?.name, ...(own?.aliases ?? []), personaEntity?.name, ...(personaEntity?.aliases ?? [])], picture(own), true);
      const byEntity = cardsByEntity(state, library);
      for (const [entityId, card] of byEntity) {
        const entity = state.entities[entityId];
        if (entityId !== state.ui?.personaId) add(card.name, [...(card.aliases ?? []), entity?.name, ...(entity?.aliases ?? [])], picture(card));
      }
      const worldId = chatBoundWorld();
      for (const card of worldId ? cardsOfWorld(library, worldId, false) : []) add(card.name, card.aliases ?? [], picture(card));
      for (const entity of Object.values(state.entities ?? {})) {
        if (entity.id === state.ui?.personaId || byEntity.has(entity.id)) continue;
        // a hero already met under another of their names is the same contact
        const names = [entity.name, ...(entity.aliases ?? [])].map(phoneKey);
        if (![...people.values()].some(person => [person.name, ...person.names].some(name => names.includes(phoneKey(name))))) add(entity.name, entity.aliases ?? []);
      }
    } catch (error) { logEvent('warn', 'Телефон не собрал список собеседников', error); }
    return [...people.values()];
  }

  /** The request for the other side of a chat of the phone: their cards, what they saw and remember, the chat itself. */
  function phoneRequest({ thread, wait, auto = false }) {
    const ctx = SillyTavern.getContext();
    const library = locationLibrary.get();
    const people = phonePeople();
    const cards = [...cardsByEntity(state, library).values(), ...(chatBoundWorld() ? cardsOfWorld(library, chatBoundWorld(), false) : [])];
    const each = Math.max(800, Math.floor(9000 / Math.max(1, thread.members.length)));
    const sheets = thread.members.map(name => {
      const person = people.find(item => item.name === name);
      const wanted = [name, ...(person?.names ?? [])].map(phoneKey);
      const card = cards.find(item => wanted.includes(phoneKey(item.name)));
      return card ? cardDigest(card, each) : '';
    }).filter(Boolean).join('\n\n');
    const writers = thread.members.map(name => {
      const names = [name, ...(people.find(item => item.name === name)?.names ?? [])].map(phoneKey);
      const entity = Object.values(state.entities).find(item => [item.name, ...(item.aliases ?? [])].map(phoneKey).some(own => names.includes(own)));
      return { name, id: entity?.id ?? '' };
    });
    const ids = writers.map(writer => writer.id).filter(Boolean);
    const posts = witnessedPosts(ctx.chat, state.operations, writers);
    // what these people feel and remember themselves, from the chronicle
    const own = ids.length ? selectRuntimePrompt(state, { actorIds: ids, sceneIds: ids, memoryLimit: 4, tensionLimit: 3, maxCharacters: 3000, includeMemories: true, includeTensions: true }) : '';
    const pages = thoughtPages(ctx.chat, MESSAGE_EXTRA_KEY);
    const diary = writers.map(writer => ({ writer, thought: pages.flatMap(page => page.lines).find(line => line.entityId === writer.id)?.text })).filter(item => item.thought)
      .map(item => `- ${item.writer.name}: ${item.thought}`).join('\n');
    const threads = [...readPhone(ctx.chat, { people, personaName: ctx.name1 || 'Я' }).threads.values()].filter(item => item.entries.length);
    const numbers = {
      known: thread.members.every(name => threads.some(item => item.members.includes(name))),
      holders: [...new Set(threads.flatMap(item => item.members))].filter(name => !thread.members.includes(name)).slice(0, 8),
    };
    const away = offstageNow(ctx.chat, MESSAGE_EXTRA_KEY, presentIds(state))
      .filter(line => state.entities[line.entityId] && thread.members.some(name => [state.entities[line.entityId].name, ...(state.entities[line.entityId].aliases ?? [])].map(phoneKey).includes(phoneKey(name))))
      .map(line => `- ${state.entities[line.entityId].name}: ${line.text}`).join('\n');
    const knowledge = [
      promptParts.knowledge,
      own ? `WHAT ${thread.members.join(', ')} FEEL AND REMEMBER (from the chronicle):\n${own}` : '',
      diary ? `THEIR PRIVATE THOUGHTS OF LATE:\n${diary}` : '',
      away ? `WHAT THE WRITERS ARE BUSY WITH RIGHT NOW:\n${away}` : '',
    ].filter(Boolean).join('\n\n');
    return buildReplyRequest({ thread, personaName: ctx.name1 || 'Я', sheets, persona: promptParts.persona, knowledge, posts, time: state.world?.clock?.time ?? '', wait, numbers, auto });
  }

  function buildInjectionText(targetState, persona, volume = 0) {
    if (!settings.enabled || !settings.injectPrompt) return '';
    // The budget is applied per section inside selectRuntimePrompt; slicing the finished
    // text used to drop every memory, tension and stranger rule at the end.
    const sceneIds = [...presentIds(targetState), ...mentionedEntities(targetState, recentSceneText(SillyTavern.getContext().chat, 2, 3000))];
    const extras = (settings.sendHeadcanons !== false && sceneHeadcanons.length ? `\n${sceneHeadcanons.join('\n')}\n${HEADCANON_RULE}` : '')
      + betweenLines(targetState, new Set([...sceneIds, persona].filter(Boolean)), { maxCharacters: 8000 }).map(line => `\n${line}`).join('')
      + (lines => (lines.length ? `${lines.map(line => `\n${line}`).join('')}\n${WANT_RULE}` : ''))(wantLines(targetState, new Set([...sceneIds, persona].filter(Boolean)), { maxCharacters: 900 }))
      + (lines => (lines.length ? `${lines.map(line => `\n${line}`).join('')}\n${STANDING_RULE}` : ''))(standingLines(targetState, new Set([...sceneIds, persona].filter(Boolean)), { maxCharacters: 1200, today: targetState.world?.clock?.day ?? 0 }))
      + worldLines(targetState, { maxCharacters: 8000 }).map(line => `\n${line}`).join('');
    return selectRuntimePrompt({ ...targetState, ui: { ...targetState.ui, personaId: persona } }, {
      sceneIds,
      memoryLimit: 2,
      tensionLimit: 2,
      includeMemories: settings.sendMemories !== false,
      includeTensions: settings.sendTensions !== false,
      // growth factors live on only for triangle arcs; pairs have the hooks of their «Между ними» card
      includeFactors: settings.sendFactors !== false && Boolean(targetState.ui?.triangles?.length),
      maxCharacters: volume || Math.max(0, roomFor('relationships') - extras.length),
      similarity: semantic.size ? semanticNear : null,
      semanticLimit: semantic.size ? Number(settings.embeddings?.recordsLimit ?? 6) : 0,
    }) + extras;
  }

  /** { entityId: 'male' | 'female' } from the cards the characters (and the persona) are tied to. */
  function cardGenders() {
    const library = locationLibrary.get().characters ?? [];
    const result = {};
    for (const [entityId, cardId] of cardOfEntity()) {
      const gender = library.find(card => card.id === cardId)?.gender;
      if (gender) result[entityId] = gender;
    }
    return result;
  }

  /**
   * { entityId: { cm, manual } }: the «Рост» line of the card of the library, else set by hand in «Рост», else read from the text of that
   * card or of the card of the tavern (or the description of the persona). cm 0 = unknown.
   */
  function heightsOf(targetState) {
    try {
      const ctx = SillyTavern.getContext();
      const library = locationLibrary.get().characters ?? [];
      const linked = cardOfEntity();
      const personaId = targetState.ui?.personaId || '';
      return Object.fromEntries(Object.values(targetState.entities).map(entity => {
        const card = library.find(item => item.id === linked.get(entity.id));
        const tavern = entity.id === personaId ? String(ctx.powerUserSettings?.persona_description ?? '')
          : (() => { const found = (ctx.characters ?? []).find(character => namesMatch(entity.name, character?.name)); return found ? `${found.description ?? found.data?.description ?? ''}` : ''; })();
        // the «Рост» line of the card is first; without it the number typed under the column; without both, the text
        const line = cleanHeight(card?.height);
        return [entity.id, line ? { cm: line, manual: false, line: true } : heightOf(targetState.ui?.heights?.[entity.id], [card ? heightText(card) : '', tavern])];
      }));
    } catch (error) {
      console.error('[Kulisy] Heights failed.', error);
      return {};
    }
  }

  /** The persona of the chat when it is a woman (set in the dossier or on the card): the owner of «Женский календарь». */
  function cyclePersona(targetState) {
    const id = targetState.ui?.personaId;
    const entity = id ? targetState.entities[id] : null;
    if (!entity) return null;
    return (targetState.ui?.genders?.[id] || cardGenders()[id]) === 'female' ? entity : null;
  }

  /** The window of the calendar for the drawer (nothing hidden in it); null when there is no such persona. */
  function cycleView() {
    try {
      const entity = settings.enabled ? cyclePersona(state) : null;
      if (!entity) return null;
      const today = state.world?.clock?.day ?? 0;
      return {
        ...describeCycle(state.ui?.cycle, today), ...cycleDates(today), name: entity.name,
        people: Object.values(state.entities).filter(item => item.id !== entity.id && !isDead(state, item.id)).map(item => item.name).sort((left, right) => left.localeCompare(right, 'ru')),
        here: presentIds(state).filter(id => id !== entity.id && state.entities[id]?.name && !isDead(state, id)).map(id => state.entities[id].name),
      };
    } catch (error) { console.error('[Kulisy] Cycle view failed.', error); return null; }
  }

  /** The cycle laid on the calendar: a month by dates with its phases, and what comes when. {} while the date is unknown. */
  function cycleDates(today) {
    const calendar = calendarOf();
    const todayIso = dateOfDay(calendar, today);
    const cycle = normalizeCycle(state.ui?.cycle);
    if (!todayIso || !cycle.on) return {};
    const clock = clockOf(calendar);
    const dateAt = day => clock.addDays(todayIso, day - today);
    const delayed = describeCycle(cycle, today);
    const stopped = Boolean(delayed.stopped);
    return {
      todayIso,
      monthOf: iso => monthView(calendar, iso || todayIso, { today: todayIso }),
      phaseOn: iso => {
        const between = clock.daysBetween(todayIso, iso);
        if (between == null) return null;
        const day = today + between;
        const number = cycleDay(cycle, day);
        const phase = stopped ? '' : phaseOf(cycle, number);
        return { day, number, phase, label: phase ? CYCLE_PHASE_NAMES[phase].ru : '', date: clock.shortDate(iso), past: day <= today };
      },
      ahead: cycleAhead(cycle, today).map(item => ({ phase: item.phase, label: CYCLE_PHASE_NAMES[item.phase].ru, from: clock.shortDate(dateAt(item.from)), to: item.to > item.from ? clock.shortDate(dateAt(item.to)) : '', now: item.from <= today })),
    };
  }

  function buildCycleText(targetState) {
    try {
      const entity = settings.enabled ? cyclePersona(targetState) : null;
      return entity ? cyclePrompt(targetState.ui?.cycle, targetState.world?.clock?.day ?? 0, entity.name) : '';
    } catch (error) { console.error('[Kulisy] Cycle prompt failed.', error); return ''; }
  }

  /**
   * Who knows what, for the coming reply: on stage, plus anyone the last two
   * messages mention (they are about to come on stage, or are talked about).
   */
  function buildKnowledgeText(targetState, chat = SillyTavern.getContext().chat) {
    // «Женский календарь» goes with this block, but by its own switch
    return [buildKnowledgeLinesText(targetState, chat), buildCycleText(targetState)].filter(Boolean).join('\n\n');
  }

  function buildKnowledgeLinesText(targetState, chat) {
    if (!settings.enabled || settings.sendKnowledge === false) return '';
    const castIds = [...presentIds(targetState), ...mentionedEntities(targetState, recentSceneText(chat, 2, 3000))];
    return buildKnowledgePrompt(targetState, {
      castIds,
      genders: cardGenders(),
      heights: settings.sendHeights === false ? {} : Object.fromEntries(Object.entries(heightsOf(targetState)).map(([id, height]) => [id, height.cm])),
      maxCharacters: roomFor('knowledge'),
    });
  }

  function assertHeadcanonPair(key) {
    const ids = headcanonPairIds(key);
    if (!key || ids.some(id => !state.entities[id])) throw new Error('Персонаж не найден.');
  }

  function isAutoHeadcanonsFor(key) {
    return isAutoHeadcanons(state, key);
  }

  async function commitHeadcanons(headcanons) {
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.headcanons = headcanons;
    await commit(next, true);
    await prepareHeadcanons();
    refreshPrompt();
  }

  /** One request about what changed between people; `chapter` is the text it reads. */
  function askBetween(chapter, cast) {
    return reviewChapter(routedContext(SillyTavern.getContext(), settings, 'generation'), state, chapter, cast);
  }

  /** The latest posts → a review waiting for her ticks. true when something new is proposed. */
  async function runReview(posts = Math.max(12, reviewEvery(settings.betweenEvery))) {
    const text = postsText(SillyTavern.getContext().chat, posts);
    const chatId = SillyTavern.getContext().getCurrentChatId?.();
    const cast = [...new Set([...presentIds(state), ...mentionedEntities(state, text)])].filter(id => state.entities[id]);
    const changes = await askBetween(text, cast);
    if (SillyTavern.getContext().getCurrentChatId?.() !== chatId || !changes.length) return false;
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.betweenReview = { changes: mergeChanges(next.ui.betweenReview?.changes, changes) };
    await commit(next, true);
    notify();
    return true;
  }

  let betweenPage = null;
  // Every so many posts asks by itself. A chat seen for the first time only remembers where it stands.
  let reviewing = false;
  function maybeReview() {
    if (!settings.enabled || reviewing || isGenerationActive()) return;
    const chat = SillyTavern.getContext().chat ?? [];
    const due = reviewDue(state.ui?.betweenAt, chat.length, reviewEvery(settings.betweenEvery), Boolean(chat.at(-1)?.is_user));
    if (!due) return;
    reviewing = true;
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.betweenAt = due.at;
    delete next.ui.betweenSeen;
    commit(next, true)
      .then(() => (due.read ? runReview(Math.max(12, due.read)) : false))
      .catch(error => logEvent('warn', 'Не удалось посмотреть, что изменилось между героями', error))
      .finally(() => { reviewing = false; });
  }

  // Headcanons picked for the current scene; refreshed before every generation
  // (generate interceptor) and when the chat or the headcanons change.
  let sceneHeadcanons = [];
  // The blocks as they were last handed to SillyTavern, for «Что получает модель».
  const promptParts = { chronicle: '', scene: '', continuity: '', calendar: '', knowledge: '', cards: '', encyclopedia: '', persona: '', bonds: '', names: '', birthdays: '', quests: '', gm: '', phone: '', songs: '', relationships: '', direction: '' };
  let directionTokens = 0;
  /** Whoever a stage cue is bringing in counts as on stage for this reply. */
  /** [INTIMATE SIDE]: the grown characters in the scene (not those left out of the dice), their card text and the fetishes of the chat. */
  function intimNow() {
    try {
      const personaId = state.ui?.personaId || '';
      const byEntity = cardsByEntity(state, locationLibrary.get());
      const out = new Set(Object.entries(diceNow?.roles ?? {}).filter(([, role]) => role === 'out').map(([id]) => id));
      const here = [...new Set([...presentIds(state), ...calledIds(), ...(heroPick ? [heroPick] : [])])]
        .filter(id => state.entities?.[id] && id !== personaId && !out.has(id) && !isMinor(byEntity.get(id)));
      const people = here.map(id => ({ name: state.entities[id].name, text: [orientationLine(orientationOf(state, id, byEntity.get(id))), intimText(state, id, byEntity.get(id))].filter(Boolean).join('\n') }));
      const lines = settings.sendTastes === false ? [] : tasteLines(state, new Set([...here, personaId].filter(Boolean)), { maxCharacters: 4000 });
      return intimBlock(people, lines);
    } catch (error) {
      console.error('[Kulisy] Intimate block failed.', error);
      return '';
    }
  }

  function calledIds() {
    return directionState().cues.flatMap(cue => (cue.kind === 'call' || cue.kind === 'enter' ? [cue.entityId] : cue.kind === 'scene' || cue.kind === 'story' ? (cue.castIds ?? []) : []));
  }
  /** The user's fresh post and the reply before it, apart: a name in the post weighs more than one in the reply. A reply being swiped is not counted. */
  function gateTexts(chat, extra = '') {
    const messages = (chat ?? []).filter(message => message && !message.is_system);
    const last = messages.findLastIndex(message => message.is_user);
    // `extra`: her own words for the one-shot kick («введи Махито») name people for this reply too, though they are not a post
    if (last < 0) return { namedText: String(extra ?? ''), replyText: String(messages.at(-1)?.mes ?? '') };
    const before = messages.slice(0, last).findLast(message => !message.is_user);
    return { namedText: [String(messages[last].mes ?? ''), String(extra ?? '')].filter(Boolean).join('\n'), replyText: String(before?.mes ?? '') };
  }
  // Why the preview shows what it shows: how many are on, how many fit the scene, how they were picked.
  let headcanonInfo = { enabled: 0, picked: 0, method: 'mentions', disabled: false };

  // Closeness of the records and the chronicle to the last posts by meaning (embeddings): text → 0..1 cosine. Empty = no meaning, the old order.
  let semantic = new Map();
  const semanticNear = item => semantic.get(String(item?.text ?? '').trim()) ?? null;
  let semanticInfo = { method: 'off', count: 0 };

  /** Embed the texts that compete for the budget (memories, tensions, library records, chronicle) against the last posts. Never blocks a reply for long. */
  async function prepareSemantics(chat = SillyTavern.getContext().chat) {
    const config = settings.embeddings ?? {};
    if (config.mode !== 'local' && config.mode !== 'api') { semantic = new Map(); semanticInfo = { method: 'off', count: 0 }; return; }
    try {
      const texts = [
        // every summary: the active ones are ranked when the story does not fit, the folded ones come back as details by meaning
        ...(chronicleState().summaries ?? []).map(item => item.text),
        ...['memories', 'tensions'].flatMap(kind => collectRecords(state, kind).filter(item => !item.disabled).map(item => item.text)),
        ...(state.knowledge?.events ?? []).filter(event => event.bond && !event.disabled).map(event => event.text),
        ...(locationLibrary.get().bonds ?? []).filter(bond => !bond.off).map(bond => bond.text),
      ];
      semantic = await textSimilarities(config, recentSceneText(chat), texts, EMBEDDING_WAIT_MS);
      semanticInfo = { method: 'semantic', count: semantic.size };
    } catch (error) {
      semantic = new Map();
      semanticInfo = { method: 'off', count: 0, note: error?.message === 'timeout' ? 'Модель эмбеддингов ещё загружается: на эту генерацию записи и хроника выбираются без смысла.' : `Смысловой отбор записей недоступен (${error?.message ?? error}).` };
      logEvent('warn', 'Смысловой отбор записей и хроники не сработал', error);
    }
  }

  /** «В прошлый раз»: shown once after a pause (settings.recapHours), until she closes it. */
  let recapNow = null;
  const touchSeen = () => {
    try { const id = SillyTavern.getContext().getCurrentChatId?.(); if (id) localStorage.setItem(`zakulisie-seen:${id}`, String(Date.now())); } catch { /* storage may be off */ }
  };
  function computeRecap() {
    recapNow = null;
    try {
      const ctx = SillyTavern.getContext();
      const id = ctx.getCurrentChatId?.();
      if (settings.enabled && id && (ctx.chat?.length ?? 0) >= 4) {
        const stored = Number(localStorage.getItem(`zakulisie-seen:${id}`));
        const lastAt = stored > 0 ? stored : Date.parse(ctx.chat.at(-1)?.send_date ?? '');
        if (pauseLong(lastAt, Date.now(), settings.recapHours)) {
          const stamp = storyStamp(state);
          const parts = recapOf({
            state, lastReply: [...ctx.chat].reverse().find(message => !message.is_user && !message.is_system)?.mes ?? '',
            chronicleText: activeSummaries(normalizeChronicle(state.ui?.chronicle)).at(-1)?.text ?? '',
            when: stamp?.when ?? '', place: stamp?.place ?? '',
            present: presentIds(state).filter(who => who !== state.ui?.personaId).map(who => state.entities[who]?.name).filter(Boolean),
          });
          if (parts.length) recapNow = parts;
        }
      }
    } catch (error) { logEvent('warn', 'Пересказ «В прошлый раз» не собрался', error); }
    touchSeen();
  }

  async function prepareHeadcanons(chat = SillyTavern.getContext().chat) {
    await prepareHeadcanonsOnly(chat);
    await prepareSemantics(chat);
  }

  async function prepareHeadcanonsOnly(chat = SillyTavern.getContext().chat) {
    const enabled = listHeadcanonPairs(state).reduce((sum, pair) => sum + pair.enabledCount, 0);
    try {
      if (settings.sendHeadcanons === false || !enabled) {
        sceneHeadcanons = [];
        headcanonInfo = { enabled, picked: 0, method: 'mentions', disabled: settings.sendHeadcanons === false };
        return;
      }
      const sceneText = recentSceneText(chat);
      const { score, method, note } = await headcanonScorer(sceneText);
      // A pinned headcanon goes out whenever everyone of its pair is on stage or named in the last posts.
      const inScene = new Set([...presentIds(state), ...mentionedEntities(state, sceneText)]);
      sceneHeadcanons = selectHeadcanons(state, {
        score,
        limit: Math.max(1, Math.min(30, Number(settings.headcanonLimit) || 8)),
        maxCharacters: 6000,
        pinnedFor: (pair, item) => knowersHere(state, item, pair, inScene).here > 0,
      });
      headcanonInfo = { enabled, picked: sceneHeadcanons.length, method, disabled: false, ...(note ? { note } : {}) };
    } catch (error) {
      logEvent('error', 'Не удалось отобрать хедканоны для сцены', error);
      sceneHeadcanons = [];
      headcanonInfo = { enabled, picked: 0, method: 'mentions', disabled: false, error: error?.message ?? String(error) };
    }
  }

  const EMBEDDING_WAIT_MS = 8000;

  /**
   * Semantic ranking when embeddings are on; mentions otherwise. A slow first
   * model download must not hold the generation: after EMBEDDING_WAIT_MS this
   * generation falls back to mentions while the vectors keep loading.
   */
  async function headcanonScorer(sceneText) {
    const config = settings.embeddings ?? {};
    if (config.mode !== 'local' && config.mode !== 'api') return { score: mentionScorer(state, sceneText, presentIds(state)), method: 'mentions' };
    const items = listHeadcanonPairs(state).flatMap(pair => pair.items.filter(item => item.enabled !== false));
    const work = (async () => {
      const [sceneVector] = await embedTexts(config, [sceneText.slice(-1500) || ' '], 'query');
      const vectors = await embedTexts(config, items.map(item => item.text), 'passage');
      const byId = new Map(items.map((item, index) => [item.id, vectors[index]]));
      return item => (byId.has(item.id) ? cosine(sceneVector, byId.get(item.id)) : null);
    })();
    work.catch(error => logEvent('warn', 'Смысловой поиск хедканонов не сработал', error));
    try {
      const similarity = await Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), EMBEDDING_WAIT_MS))]);
      return { score: semanticScorer(state, sceneText, similarity, Number(config.threshold) || 0, presentIds(state)), method: 'semantic' };
    } catch (error) {
      const note = error?.message === 'timeout'
        ? 'Модель эмбеддингов ещё загружается — на эту генерацию отбор по упоминаниям.'
        : `Смысловой поиск недоступен (${error?.message ?? error}) — отбор по упоминаниям.`;
      return { score: mentionScorer(state, sceneText, presentIds(state)), method: 'mentions', note };
    }
  }

  /**
   * Events the chronicler is shown for one reply. When there are more than fit,
   * embeddings (if on) rank them by meaning against the reply; otherwise secrets
   * first, then the newest. The model still decides who learned what — similar
   * words say nothing about whether a secret was told or kept.
   */
  async function knowledgeCandidates(sourceState, text) {
    const limit = Math.max(1, Math.min(40, Math.round(Number(settings.knowledgeCandidates)) || 15));
    const config = settings.embeddings ?? {};
    const events = (sourceState.knowledge?.events ?? []).filter(event => !event.disabled);
    let similarity = null;
    if ((config.mode === 'local' || config.mode === 'api') && events.length > limit) {
      const work = (async () => {
        const [query] = await embedTexts(config, [String(text).slice(-1500) || ' '], 'query');
        const vectors = await embedTexts(config, events.map(event => event.text), 'passage');
        return new Map(events.map((event, index) => [event.id, cosine(query, vectors[index])]));
      })();
      work.catch(error => logEvent('warn', 'Смысловой отбор событий для летописца не сработал', error));
      try {
        similarity = await Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), EMBEDDING_WAIT_MS))]);
      } catch {
        similarity = null; // fall back to secrets-then-newest for this reply
      }
    }
    return selectKnowledgeCandidates(sourceState, text, { limit, similarity });
  }

  /** Time, place, and what the characters on stage wear, feel and hold, for the coming reply. */
  /** Ordinary things nobody mentioned for a while (item-tidy.js): kept, not sent. */
  function shadeItems(targetState) {
    try { return dormantItemIds(targetState, SillyTavern.getContext().chat, { after: settings.itemsDormantAfter ?? 40 }); }
    catch (error) { logEvent('warn', 'Не удалось отобрать давно забытые вещи', error); return []; }
  }

  function sceneOptions(targetState) {
    return {
      library: locationLibrary.get(),
      wardrobe: wardrobeStore.get(),
      fixed: fixedNow(),
      skipItemIds: shadeItems(targetState),
      reminders: reminders.list(),
      weather: settings.sendWeather === false ? null : weatherForPrompt(targetState),
      knownPlaces: chroniclePlaces(),
      maxCharacters: roomFor('scene'),
      // no separate volumes for the clothes: only the common one cuts
      looksLimits: { card: LOOKS_RANGE.card[1], character: LOOKS_RANGE.character[1] },
    };
  }

  /** The pieces locked to the characters of this chat: entity ID → wardrobe card IDs. */
  function fixedNow() {
    try {
      // cardOfEntity() holds card IDs; the locks are inside the cards
      const byId = new Map((locationLibrary.get().characters ?? []).map(card => [card.id, card]));
      return fixedByEntity(new Map([...cardOfEntity()].map(([entityId, cardId]) => [entityId, byId.get(cardId)])), wardrobeStore.get());
    }
    catch (error) { console.error('[Kulisy] Locked pieces could not be read.', error); return {}; }
  }

  /** The pointers of a new chat: what is forgotten. Locked pieces, tattoos and nails do not count as being dressed. */
  function startCheckNow() {
    const personaId = state.ui?.personaId || '';
    const wardrobe = wardrobeStore.get();
    const always = [...(fixedNow()[personaId] ?? []), ...lastingCards(wardrobe, state.world?.wardrobe?.[personaId]?.cardIds ?? [])];
    const byEntity = cardsByEntity(state, locationLibrary.get());
    const heroes = Object.values(state.entities ?? {}).filter(entity => entity.id !== personaId && !isMinor(byEntity.get(entity.id)));
    const present = new Set(presentIds(state));
    const onStage = heroes.filter(entity => present.has(entity.id));
    const intim = (onStage.length ? onStage : heroes)
      .filter(entity => !intimText(state, entity.id, byEntity.get(entity.id)) && !orientationOf(state, entity.id, byEntity.get(entity.id)) && !state.ui?.tastes?.[entity.id]?.items?.length)
      .map(entity => entity.name);
    return startCheck(state, {
      messages: (SillyTavern.getContext().chat ?? []).filter(message => !message?.is_system).length,
      off: state.ui?.nudgeOff ?? {}, always, alwaysText: composeOutfit(wardrobe, always), intim,
    });
  }

  /** A locked piece is on its owner in every chat: put on when they come, put back if something took it off. */
  let puttingFixed = false;
  async function syncFixedPieces() {
    if (puttingFixed || !settings.enabled || settings.trackWorld === false || isGenerationActive() || !SillyTavern.getContext().getCurrentChatId()) return;
    puttingFixed = true;
    try {
      const wanted = missingFixed(state, fixedNow());
      if (!wanted.length) return;
      const stamp = { transactionId: uniqueId('manual'), reason: 'Несъёмное из шкафа', timestamp: new Date().toISOString() };
      const next = applyOperations(state, wanted.map(item => createOperation('wardrobe.set', item, stamp)));
      puttingFixed = false; // the save redraws the prompt, which looks again and finds nothing missing
      await commit(next, true);
    } catch (error) {
      logEvent('warn', 'Несъёмные вещи из шкафа не наделись', error);
    } finally { puttingFixed = false; }
  }

  function buildSceneText(targetState) {
    if (!settings.enabled || settings.sendScene === false || settings.trackWorld === false) return '';
    return buildScenePrompt(targetState, sceneOptions(targetState));
  }

  /** Whether worn cards' descriptions reach the narrator (for the wardrobe and the dossier). */
  function looksStatus(targetState) {
    try {
      if (!settings.enabled || settings.sendScene === false || settings.trackWorld === false) return { off: true };
      return looksFit(targetState, sceneOptions(targetState));
    } catch (error) {
      logEvent('warn', 'Не удалось проверить, влезают ли описания одежды', error);
      return {};
    }
  }

  /** The chat's stage cues (core/direction.js), tidy. */
  function directionState(source = state) {
    return normalizeDirection(source.ui?.direction, Object.keys(source.entities ?? {}));
  }

  async function saveDirection(next) {
    await commit({ ...state, ui: { ...state.ui, direction: next } }, true);
  }

  function chronicleState() {
    return normalizeChronicle(state.ui?.chronicle);
  }

  async function saveChronicle(next) {
    await commit({ ...state, ui: { ...state.ui, chronicle: next } }, true);
    return chronicleState();
  }

  /**
   * The events of a scene from its list (scene-events.js), in the scene's own transaction: a rebuild rolls back the old ones and
   * writes them anew; events she edited by hand come back as she left them. The list on the scene gets the event ids.
   */
  async function applySceneEvents({ sceneId, items, indices = [] }) {
    if (settings.trackKnowledge === false || !Array.isArray(items)) return null;
    const tx = sceneTransaction(sceneId);
    const mine = state.operations.filter(operation => operation.messageId === tx);
    const ownIds = new Set(mine.filter(operation => operation.type === 'event.add').map(operation => operation.payload?.item?.id));
    const handIds = new Set(state.operations.filter(operation => String(operation.transactionId ?? '').startsWith('manual') && ownIds.has(operation.payload?.eventId)).map(operation => operation.payload.eventId));
    const kept = (state.knowledge?.events ?? []).filter(event => handIds.has(event.id))
      .map(event => ({ ...structuredClone(event), learned: (state.knowledge?.learned ?? []).filter(entry => entry.eventId === event.id) }));
    const base = mine.length ? rollbackMessage(state, tx) : state;
    const chat = SillyTavern.getContext().chat ?? [];
    const when = indices.map(index => chat[index]?.extra?.[WHERE_MARKER]?.when).find(Boolean) ?? '';
    const personaId = base.ui?.personaId ?? '';
    const resolveId = name => resolveEntityId(base, name) || (personaId && base.entities[personaId]?.name === name ? personaId : null);
    const { operations, items: linked, report } = sceneEventOperations({ sceneId, items, when, state: base, resolveId, kept });
    const stamp = { transactionId: tx, messageId: tx, timestamp: new Date().toISOString() };
    let next = base;
    for (const operation of operations) {
      try { next = applyOperation(next, createOperation(operation.type, operation.payload, { ...stamp, reason: operation.reason })); }
      catch (error) { logEvent('warn', `Хроника: событие сцены не записано (${operation.reason})`, error); }
    }
    const chronicle = normalizeChronicle(next.ui?.chronicle);
    const scene = chronicle.summaries.find(item => item.id === sceneId);
    if (scene) scene.items = sceneItems(linked);
    await commit({ ...next, ui: { ...next.ui, chronicle } }, true);
    logEvent('info', `Хроника: события сцены — новых ${report.added}, совпало с прежними ${report.joined}, пересказов ${report.retold}, ручных правок сохранено ${report.kept}`);
    return report;
  }

  /**
   * The events and milestones the per-reply reading wrote (transactions of replies and of the phone), for «Начать хронику заново»:
   * removed by journaled operations, so the history of changes can bring them back. Events she edited by hand stay.
   */
  async function dropReplyEvents() {
    const fromReplies = new Set(state.operations.filter(operation => operation.type === 'event.add' && /^(message|phone):/.test(String(operation.transactionId ?? '')))
      .map(operation => operation.payload?.item?.id).filter(Boolean));
    const touched = new Set(state.operations.filter(operation => String(operation.transactionId ?? '').startsWith('manual')).map(operation => operation.payload?.eventId).filter(Boolean));
    const doomed = (state.knowledge?.events ?? []).filter(event => fromReplies.has(event.id) && !touched.has(event.id));
    if (!doomed.length) return 0;
    const tx = uniqueId('manual');
    const next = applyOperations(state, doomed.map(event => createOperation('event.remove', { eventId: event.id }, { transactionId: tx, reason: `Хроника заново: убрано событие разбора ответа — ${event.text}`, timestamp: new Date().toISOString() })));
    await commit(next, true);
    logEvent('info', `Хроника заново: убрано событий разбора ответов — ${doomed.length}`);
    return doomed.length;
  }

  /** A scene whose messages are gone takes its events with it (her hand-edited ones stay, as plain events). */
  async function dropSceneEvents(sceneId) {
    const tx = sceneTransaction(sceneId);
    if (!state.operations.some(operation => operation.messageId === tx)) return;
    await applySceneEvents({ sceneId, items: [] });
  }

  /** The prompt is put together again; a slow one is written to the log («Медленно: сборка промпта»). */
  function refreshPrompt() {
    const result = timed('сборка промпта', refreshForRequest);
    tokenMeter.draw();
    try { announceAlerts(); } catch (error) { console.warn('[Zakulisie] The weather warning was not shown.', error); }
    return result;
  }

  // ---- What the story remembers (core/ledger.js) ----------------------------

  const nameOfEntity = id => state.entities?.[id]?.name ?? '';
  const ledgerLists = (chat = SillyTavern.getContext().chat ?? [], before) => foldLedger(chat, MESSAGE_EXTRA_KEY, state.ui?.ledger, before);

  function ledgerText(chat) {
    const config = ledgerConfig(settings.ledger);
    const before = notesBefore(chat);
    return ledgerPrompt({
      lists: ledgerLists(chat, before), config,
      present: presentIds(state).filter(id => !isDead(state, id)), nameOf: nameOfEntity, surface: rumorTurn(chat, MESSAGE_EXTRA_KEY, config.rumorEvery, before),
    });
  }

  /** What the chronicler is told when it reads the reply `messageIndex`. */
  function ledgerAsk(messageIndex) {
    const chat = SillyTavern.getContext().chat ?? [];
    const config = ledgerConfig(settings.ledger);
    return ledgerRequest({
      lists: ledgerLists(chat, messageIndex), config,
      allowRumor: rumorAllowed(chat, MESSAGE_EXTRA_KEY, messageIndex, config.rumorEvery), nameOf: nameOfEntity,
    });
  }

  function ledgerView() {
    const chat = SillyTavern.getContext().chat ?? [];
    return {
      enabled: Boolean(settings.enabled), config: ledgerConfig(settings.ledger), lists: ledgerLists(chat),
      nameOf: nameOfEntity, present: presentIds(state),
    };
  }

  /** What is done by hand on the pages «Нити» and «Слухи». */
  async function ledgerAct(op, payload) {
    if (op === 'config') {
      settings.ledger = ledgerConfig({ ...ledgerConfig(settings.ledger), ...payload });
      SillyTavern.getContext().saveSettingsDebounced?.();
      refreshPrompt();
      return;
    }
    const hand = normalizeHand(state.ui?.ledger);
    if (op === 'add') {
      const id = itemId(payload.kind, payload.text);
      delete hand.status[id];
      hand.added.push({ id, kind: payload.kind, who: [...mentionedEntities(state, payload.text)].slice(0, 6), text: payload.text, ...(payload.kind === 'rumors' ? { truth: 'distorted' } : {}) });
    } else if (op === 'status') {
      hand.status[payload.id] = payload.status;
    } else if (op === 'cue') {
      const item = ledgerLists()[payload.kind]?.find(entry => entry.id === payload.id);
      if (!item) throw new Error('Этой записи уже нет.');
      await saveDirection(armCue(directionState(), { id: uniqueId('cue'), kind: 'note', text: ledgerCue(payload.kind, item), label: item.text }, Object.keys(state.entities)));
      globalThis.toastr?.info?.('Уйдёт со следующим ответом', 'Закулисье');
      return;
    }
    await commit({ ...state, ui: { ...state.ui, ledger: normalizeHand(hand) } }, true);
  }

  /** The anniversaries of the first times, for the calendar. */
  function anniversaries(source = state) {
    try {
      if (!ledgerConfig(settings.ledger).firsts) return [];
      const lists = foldLedger(SillyTavern.getContext().chat ?? [], MESSAGE_EXTRA_KEY, source.ui?.ledger);
      return firstEvents(lists.firsts, clockOf(calendarOf(source)), id => source.entities?.[id]?.name ?? '');
    } catch (error) {
      console.error('[Kulisy] Anniversaries failed.', error);
      return [];
    }
  }

  /** «Свайп с пожеланием»: what was asked for the reply being redone; gone once it arrives. */
  let swipeWish = '';

  /** A swipe or a regeneration redoes the last reply: what it recorded must not be told to the model. */
  let redoingLast = false;

  /** Up to which message the notes of the replies hold: not the one that is being redone. */
  function notesBefore(chat) {
    if (!redoingLast) return chat.length;
    let last = chat.length - 1;
    while (last >= 0 && (chat[last].is_user || chat[last].is_system)) last -= 1;
    return last === chat.length - 1 ? last : chat.length;
  }

  function whereabouts() {
    const chat = SillyTavern.getContext().chat ?? [];
    const before = notesBefore(chat);
    const present = presentIds(state).filter(id => !isDead(state, id));
    return {
      positions: positionsNow(chat, MESSAGE_EXTRA_KEY, present, before),
      offstage: offstageNow(chat, MESSAGE_EXTRA_KEY, present, before).filter(line => !isDead(state, line.entityId)),
    };
  }

  /**
   * «Кто где» corrected by hand: the line is changed in the reply that holds it (the newest one for the positions, the newest
   * one that has a line about this person for those off stage); an empty text removes it. The narrator gets the new one at once.
   */
  async function editWhereabouts({ kind, entityId, text }) {
    if (!['positions', 'offstage'].includes(kind) || !state.entities?.[entityId]) return;
    const ctx = SillyTavern.getContext();
    const chat = ctx.chat ?? [];
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    let marker = null;
    for (let index = Math.min(notesBefore(chat) ?? Infinity, chat.length) - 1; index >= 0 && !marker; index -= 1) {
      const message = chat[index];
      if (!message || message.is_user || message.is_system) continue;
      const found = message.extra?.[MESSAGE_EXTRA_KEY];
      if (kind === 'positions' || found?.offstage?.some(line => line.entityId === entityId)) marker = found ?? null;
      if (kind === 'positions') break;
    }
    if (!marker && kind === 'positions' && clean) {
      // No reply has a note yet: the line goes to the newest reply of the narrator.
      for (let index = Math.min(notesBefore(chat), chat.length) - 1; index >= 0 && !marker; index -= 1) {
        const message = chat[index];
        if (!message || message.is_user || message.is_system) continue;
        message.extra = message.extra ?? {};
        message.extra[MESSAGE_EXTRA_KEY] = message.extra[MESSAGE_EXTRA_KEY] ?? {};
        marker = message.extra[MESSAGE_EXTRA_KEY];
      }
    }
    if (!marker) throw new Error('Не нашёл ответ, в котором записана эта строка.');
    const old = Array.isArray(marker[kind]) ? marker[kind] : [];
    const at = old.findIndex(line => line.entityId === entityId);
    const lines = clean ? (at >= 0 ? old.map((line, index) => (index === at ? { ...line, text: clean } : line)) : [...old, { entityId, text: clean }]) : old.filter(line => line.entityId !== entityId);
    if (lines.length) marker[kind] = lines; else delete marker[kind];
    await ctx.saveChat();
    refreshPrompt();
    refreshChatOverlay?.();
  }

  /** A reply being written anew is told the story as it stood before it: nothing of the rejected variant goes along. */
  function refreshForRequest() {
    syncPersonaSecrets();
    syncFixedPieces();
    const live = state;
    if (redoingLast) {
      try { state = stateBeforeRedone(live, SillyTavern.getContext().chat ?? []); }
      catch (error) { console.error('[Kulisy] The state before the reply being redone was not built.', error); }
    }
    try { refreshPromptNow(); }
    finally { state = live; }
    notify();
  }

  function refreshPromptNow() {
    const ctx = SillyTavern.getContext();
    // One volume for everything (core/budget.js). The order below is the order of importance: what always goes comes
    // first, then the scene, knowledge, relationships, cards, the encyclopedia, the chronicle, the songs; only the last are cut.
    const budget = createBudget({ total: settings.promptBudget, count: countTokens, perToken: () => tokenCounter.perToken() });
    const calendarBlock = settings.enabled && settings.sendCalendar !== false
      ? buildCalendarPrompt({ ...state, ui: { ...state.ui, calendar: { ...(state.ui?.calendar ?? {}), events: [...(state.ui?.calendar?.events ?? []), ...birthdayEvents(), ...anniversaries()] } } }, { flashback: Boolean(state.world?.clock?.flashback) }) : '';
    calendarTokens = budget.spend(calendarBlock);
    promptParts.calendar = calendarBlock;
    updateCalendarPrompt(ctx, calendarBlock);
    // Stage directions («пнуть»): only the cues in force for this reply.
    promptParts.direction = '';
    try {
      promptParts.direction = settings.enabled ? [buildDirectionPrompt(state, directionState(), { presentIds: presentIds(state), introOf: id => introOf(cardsByEntity(state, locationLibrary.get()).get(id)) }), wishPrompt(swipeWish), oneShotPrompt([...armedShots], { hero: heroPick && state.entities?.[heroPick]?.name, heroEnters: Boolean(heroPick) && !presentIds(state).includes(heroPick), lengthMode: lengthPick, note: kickNote })].filter(Boolean).join('\n\n') : '';
      updateDirectionPrompt(ctx, promptParts.direction);
    } catch (error) { console.error('[Kulisy] Direction prompt failed.', error); }
    directionTokens = budget.spend(promptParts.direction);
    // Spelling and case forms of the names on stage and of those said in the last posts.
    let namesBlock = '';
    try {
      if (settings.enabled && !state.ui?.namesOff) {
        const { namedText, replyText } = gateTexts(ctx.chat, kickNote);
        // The names are written in the cards (characters and the persona): those on stage, and any other named in the last posts.
        const here = new Set(presentIds(state));
        const byEntity = cardsByEntity(state, locationLibrary.get());
        const persona = personaCardNow();
        const personaOn = Boolean(persona) && normalizePersonaCards(settings.personaCards).enabled;
        const entries = [...(personaOn ? [cardNameEntry(persona)] : []), ...[...byEntity.values()].map(cardNameEntry)];
        const linkedIds = [...(personaOn ? [persona.id] : []), ...[...byEntity].filter(([entityId]) => here.has(entityId)).map(([, card]) => card.id)];
        const cardNames = { version: 1, enabled: normalizeNames(settings.nameLibrary).enabled, folders: [], entries };
        // Everybody else the story may bring in is named briefly, so that no name is taken from a wiki:
        // the cards of the chat, of its world and of the same folders.
        const attached = [...byEntity.values()];
        const folders = new Set(attached.map(card => card.folderId).filter(Boolean));
        const worldId = chatBoundWorld();
        const library = locationLibrary.get();
        const others = [...attached, ...(worldId ? cardsOfWorld(library, worldId, false) : []), ...(library.characters ?? []).filter(card => !card.persona && folders.has(card.folderId))];
        namesBlock = buildNamesPrompt(cardNames, state, { presentIds: [], linkedIds, needed: true, others, text: `${namedText}
${replyText}` });
      }
    } catch (error) { console.error('[Kulisy] Names prompt failed.', error); }
    // Birth dates of the people of the chat: a standing fact, so that nobody is given a date the model made up.
    let birthdaysBlock = '';
    try {
      if (settings.enabled && settings.sendBirthdays !== false) {
        const system = calendarOf(state).system?.id ?? '';
        const library = locationLibrary.get().characters ?? [];
        const here = new Set(presentIds(state));
        const people = [];
        for (const [entityId, cardId] of cardOfEntity()) {
          const card = library.find(item => item.id === cardId);
          if (!card?.birthday || (card.birthCalendar ?? '') !== system) continue;
          people.push({ name: state.entities?.[entityId]?.name ?? card.name, birthday: card.birthday, onStage: here.has(entityId) || entityId === state.ui?.personaId });
        }
        birthdaysBlock = buildBirthdaysPrompt(people, { calendar: calendarOf(state), year: system ? '0001' : '1600' });
      }
    } catch (error) { console.error('[Kulisy] Birthdays prompt failed.', error); }
    promptParts.birthdays = birthdaysBlock;
    updateBirthdaysPrompt(ctx, birthdaysBlock);
    namesTokens = budget.spend(namesBlock);
    promptParts.names = namesBlock;
    updateNamesPrompt(ctx, namesBlock);
    // Open quests: only the ones in play (a secret one only with a knower on stage).
    let questsBlock = '';
    try {
      if (settings.enabled && settings.sendQuests !== false && !state.world?.clock?.flashback) questsBlock = buildQuestsPrompt(state, { presentIds: presentIds(state) });
    } catch (error) { console.error('[Kulisy] Quests prompt failed.', error); }
    questsTokens = budget.spend(questsBlock);
    promptParts.quests = questsBlock;
    updateQuestsPrompt(ctx, questsBlock);
    // What the author agreed with the assistant: the conclusions that are switched on (the talk itself never goes).
    let gmBlock = '';
    try {
      if (settings.enabled && settings.sendGm !== false) gmBlock = buildGmPrompt(readGm());
    } catch (error) { console.error('[Kulisy] Assistant notes prompt failed.', error); }
    gmTokens = budget.spend(gmBlock);
    promptParts.gm = gmBlock;
    updateGmPrompt(ctx, gmBlock);
    // The phone: what was typed in its window, and how the narrator writes correspondence.
    let phoneBlock = '';
    phoneCut = 0;
    try {
      if (settings.enabled && ctx.chat?.length) {
        const chat = ctx.chat;
        const personaName = ctx.name1 || '{{user}}';
        const built = buildPhonePrompt(readPhone(chat, { people: hasPhone(chat) ? phonePeople() : [], personaName }), { personaName, format: settings.phone?.format !== false, latest: chat.findLastIndex(item => item && !item.is_system) });
        phoneBlock = built.block;
        phoneCut = built.cut;
      }
    } catch (error) { console.error('[Kulisy] Phone prompt failed.', error); }
    phoneTokens = budget.spend(phoneBlock);
    promptParts.phone = phoneBlock;
    updatePhonePrompt(ctx, phoneBlock);
    phoneWindow?.refresh();
    // The persona: what shows of her and the records about her that fit who is on stage and the AU that are on.
    let personaBlock = '';
    try {
      const found = personaCardNow();
      if (settings.enabled && found) {
        const personaId = state.ui?.personaId || '';
        const present = presentIds(state).filter(id => id !== personaId).flatMap(id => [state.entities[id]?.name, ...(state.entities[id]?.aliases ?? [])]);
        const byEntity = cardsByEntity(state, locationLibrary.get());
        const presentCardIds = presentIds(state).filter(id => id !== personaId).map(id => byEntity.get(id)?.id).filter(Boolean);
        const cardNames = new Map((locationLibrary.get().characters ?? []).map(card => [card.id, card.name]));
        personaBlock = buildPersonaPrompt(found, { present, presentCardIds, cardNames, race: cardRaces().get(found.id) ?? '', maxCharacters: spare });
      }
    } catch (error) { console.error('[Kulisy] Persona prompt failed.', error); }
    personaTokens = budget.spend(personaBlock);
    promptParts.persona = personaBlock;
    updatePersonaPrompt(ctx, personaBlock);
    // Records between characters of the library: those whose characters are all on stage and whose AU is on.
    let bondsBlock = '';
    try {
      if (settings.enabled && settings.sendBonds !== false) {
        const lib = locationLibrary.get();
        bondsBlock = buildBondsPrompt(lib.bonds, { presentCardIds: presentCardIdsNow(), personaCardId: personaCardNow()?.id ?? '', similarity: semantic.size ? semanticNear : null, semanticLimit: Number(settings.embeddings?.recordsLimit ?? 6), maxCharacters: spare, cardNames: new Map((lib.characters ?? []).map(card => [card.id, card.name])) });
      }
    } catch (error) { console.error('[Kulisy] Bonds prompt failed.', error); }
    bondsTokens = budget.spend(bondsBlock);
    promptParts.bonds = bondsBlock;
    updateBondsPrompt(ctx, bondsBlock);
    // …with where everyone is and what the absent are busy with
    volumes.scene = budget.room();
    const sceneBlock = [buildSceneText(state), settings.enabled && settings.sendScene !== false && settings.trackWorld !== false && !state.world?.clock?.flashback ? buildWhereabouts(whereabouts(), id => state.entities?.[id]?.name ?? '') : '', settings.enabled && settings.trackWorld !== false ? buildThoughtsBlock(ctx.chat, MESSAGE_EXTRA_KEY, presentIds(state).filter(id => id !== state.ui?.personaId && !isDead(state, id)), id => state.entities?.[id]?.name ?? '', notesBefore(ctx.chat ?? [])) : '', settings.enabled && settings.trackWorld !== false && !state.world?.clock?.flashback ? ledgerText(ctx.chat ?? []) : ''].filter(Boolean).join('\n\n');
    sceneTokens = budget.spend(sceneBlock);
    promptParts.scene = sceneBlock;
    updateScenePrompt(ctx, sceneBlock);
    // The last thing before the reply is written: how the last reply ended and where everyone stands (turn-extras.js).
    let continuityBlock = '';
    try {
      if (settings.enabled && (settings.sendContinuity === true || swipeWish === 'kick' || armedShots.has('kick') || armedShots.has('places')) && settings.trackWorld !== false && !state.world?.clock?.flashback && (ctx.chat ?? []).length) {
        const chat = ctx.chat;
        let lastReply = '';
        for (let index = Math.min(notesBefore(chat), chat.length) - 1; index >= 0 && !lastReply; index -= 1) {
          const message = chat[index];
          if (message && !message.is_user && !message.is_system) lastReply = String(message.mes ?? '');
        }
        continuityBlock = buildContinuityBlock({ positions: whereabouts().positions, lastReply }, id => state.entities?.[id]?.name ?? '');
      }
    } catch (error) { console.error('[Kulisy] Continuity prompt failed.', error); }
    continuityTokens = budget.spend(continuityBlock);
    promptParts.continuity = continuityBlock;
    updateContinuityPrompt(ctx, continuityBlock);
    // Knowledge has its own switch, so it is sent even with the relationship block off.
    volumes.knowledge = budget.room();
    const knowledge = buildKnowledgeText(state);
    knowledgeTokens = budget.spend(knowledge);
    promptParts.knowledge = knowledge;
    updateKnowledgePrompt(ctx, knowledge);
    // The relationships.
    if (!settings.enabled || !settings.injectPrompt) {
      promptTokens = 0;
      relationshipsFull = '';
      promptParts.relationships = '';
      updateRelationshipPrompt(ctx, '', false);
      updatePastPrompt(ctx, '');
    } else {
      const persona = state.ui?.personaId && state.entities[state.ui.personaId] ? state.ui.personaId : '';
      volumes.relationships = budget.room();
      const text = buildInjectionText(state, persona);
      try { relationshipsFull = buildInjectionText(state, persona, spare); } catch { relationshipsFull = text; }
      promptTokens = budget.spend(text ? `[RELATIONSHIP ENGINE]\n${text}\n[/RELATIONSHIP ENGINE]` : '');
      promptParts.relationships = text;
      // The shared past of the pairs goes last (depth 0), the rest of the block stays where it was.
      const sheets = canonSheets(text.split('\n'));
      const rest = sheets.block ? sheets.rest.join('\n') : text;
      updateRelationshipPrompt(ctx, rest, Boolean(rest.trim()));
      updatePastPrompt(ctx, sheets.block);
    }
    // Sheets of the library character cards attached to the characters in play (the lorebook prompter's rules decide which sections).
    let cardsBlock = '';
    cardsReport = null;
    try {
      if (settings.enabled && settings.sendCards !== false) {
        const planned = planCards({
          state, library: locationLibrary.get(), config: settings.loreGate,
          presentIds: [...presentIds(state), ...calledIds(), ...(heroPick && state.entities?.[heroPick] ? [heroPick] : [])],
          mode: state.world?.clock?.mode ?? 'calm',
          calmIds: (() => { try { return Object.entries(diceNow.roles ?? {}).filter(([, role]) => role === 'out').map(([id]) => id); } catch { return []; } })(),
          turn: (ctx.chat ?? []).filter(message => message?.is_user && !message.is_system).length,
          tracker: cardTracker,
          extraNames: cardNameForms(state, locationLibrary.get(), normalizeNames(settings.nameLibrary), recognitionForms),
          races: cardRaces(),
          personaCardId: personaCardNow()?.id ?? '',
          maxCharacters: budget.room(),
          ...gateTexts(ctx.chat, kickNote),
        });
        cardsBlock = planned.block;
        cardsReport = planned.report;
      }
    } catch (error) { console.error('[Kulisy] Character cards prompt failed.', error); }
    if (settings.enabled) cardsBlock = [cardsBlock, intimNow()].filter(Boolean).join('\n\n');
    cardsTokens = budget.spend(cardsBlock);
    promptParts.cards = cardsBlock;
    updateCardsPrompt(ctx, cardsBlock);
    // The encyclopedia of worlds: the sections of the cards that fit the scene (core/worlds-prompt.js).
    volumes.encyclopedia = budget.left();
    let encyclopediaBlock = '';
    try {
      if (settings.enabled && normalizeEncyclopediaSettings(settings.encyclopedia).send && encyclopedia.status === 'ready') encyclopediaBlock = encyclopedia.plan()?.block ?? '';
    } catch (error) { console.error('[Kulisy] Encyclopedia prompt failed.', error); }
    encyclopediaTokens = budget.spend(encyclopediaBlock);
    promptParts.encyclopedia = encyclopediaBlock;
    updateEncyclopediaPrompt(ctx, encyclopediaBlock);
    // The chronicle has its own switch and its own place (before the chat history).
    const chronicleSettings = chronicleConfig(settings.chronicle);
    const chronicleBlock = settings.enabled && chronicleSettings.enabled
      ? buildChroniclePrompt(chronicleState(), { maxCharacters: (volumes.chronicle = budget.room()), similarity: semantic.size ? semanticNear : null, detailLimit: Number(settings.embeddings?.chronicleLimit ?? 3) }) : '';
    chronicleFull = chronicleBlock;
    if (chronicleBlock) {
      try { chronicleFull = buildChroniclePrompt(chronicleState(), { maxCharacters: spare, similarity: semantic.size ? semanticNear : null, detailLimit: Number(settings.embeddings?.chronicleLimit ?? 3) }); } catch { chronicleFull = chronicleBlock; }
    }
    chronicleTokens = budget.spend(chronicleBlock);
    promptParts.chronicle = chronicleBlock;
    updateChroniclePrompt(ctx, chronicleBlock);
    // Songs of the library that play, are sung or were quoted in the last posts.
    let songsBlock = '';
    songsReport = null;
    try {
      if (settings.enabled) {
        const library = normalizeSongs(settings.songLibrary);
        const planned = planSongs({
          library, text: recentText(ctx.chat, library.lookback), songState: state.ui?.songs,
          nameOf: id => state.entities[id]?.name ?? '', maxCharacters: budget.room(),
        });
        songsBlock = planned.block;
        songsReport = planned.report;
      }
    } catch (error) { console.error('[Kulisy] Songs prompt failed.', error); }
    songsTokens = budget.spend(songsBlock);
    promptParts.songs = songsBlock;
    updateSongsPrompt(ctx, songsBlock);
  }

  async function ensurePair(sourceId, targetId) {
    const id = relationshipId(sourceId, targetId);
    let next = state;
    if (!next.relationships[id]) {
      next = applyOperation(next, createOperation('relationship.upsert', { from: sourceId, to: targetId }, { id: uniqueId('relationship') }));
    }
    next = structuredClone(next);
    next.ui ??= {};
    next.ui.activeRelationshipId = id;
    await commit(next, true);
    studio?.selectPair(id);
    return id;
  }

  async function addCharacter({ name, aliases = [], gender = '' }) {
    const candidate = createEntity(name, { aliases });
    const existing = state.entities[candidate.id];
    const entity = createEntity(name, {
      id: candidate.id,
      aliases: [...(existing?.aliases ?? []), ...aliases],
      avatar: existing?.avatar,
      sourceId: existing?.sourceId,
    });
    await commit(applyOperation(state, createOperation('entity.upsert', entity, { id: uniqueId('entity-update') })), true);
    if (gender === 'male' || gender === 'female') await callbacks.onSetGender({ entityId: entity.id, gender });
  }

  /** Replace a character's aliases, keeping its ID, name, avatar and source. */
  async function setAliases({ characterId: id, aliases }) {
    const existing = state.entities[id];
    if (!existing) throw new Error('Персонаж не найден.');
    const entity = createEntity(existing.name, {
      id, aliases: (aliases ?? []).map(String).map(alias => alias.trim()).filter(alias => alias && alias.length <= 100).slice(0, 30),
      avatar: existing.avatar, sourceId: existing.sourceId,
    });
    await commit(applyOperation(state, createOperation('entity.upsert', entity, {
      id: uniqueId('entity-update'), reason: 'Псевдонимы персонажа', timestamp: new Date().toISOString(),
    })), true);
    await prepareHeadcanons();
    refreshPrompt();
  }

  function findTriangle(id) {
    const triangle = (state.ui?.triangles ?? []).find(item => item.id === id);
    if (!triangle) throw new Error('Треугольник не найден.');
    return triangle;
  }

  /** The triangle's tracked directed lines: both directions of its three edges, minus the persona's own. */
  function triangleLines(triangle) {
    const personaId = state.ui?.personaId || '';
    const name = id => state.entities[id]?.name ?? id;
    return triangleEdges(triangle.centerId, triangle.firstId, triangle.secondId)
      .flatMap(([a, b]) => [[a, b], [b, a]])
      .filter(([from]) => from !== personaId)
      .map(([from, to]) => ({ from, to, relationshipId: relationshipId(from, to), label: `${name(from)} → ${name(to)}` }));
  }

  function withLineIds(factors) {
    return factors.map(factor => ({ ...factor, relationshipId: relationshipId(factor.from, factor.to) }));
  }

  async function selectPair({ sourceId, targetId }) {
    if (!state.entities[sourceId] || !state.entities[targetId] || sourceId === targetId) return;
    await ensurePair(sourceId, targetId);
  }

  async function changeMetric({ sourceId, targetId, metric, value }) {
    const id = await ensurePair(sourceId, targetId);
    if (!state.config.scales.some(scale => scale.id === metric)) {
      throw new Error(`Неизвестная шкала: ${metric}`);
    }
    const next = applyOperation(state, createOperation('scale.set', {
      relationshipId: id, scaleId: metric, value: Number(value),
    }, { transactionId: uniqueId('manual'), reason: 'Ручное изменение', timestamp: new Date().toISOString() }));
    await commit(next, true);
    return next;
  }

  async function addCollection(kind, payload) {
    // A memory is a milestone among the events now (core/milestones.js): the people it is about saw it.
    if (kind === 'memory') {
      const ids = [...new Set(Array.isArray(payload.participantIds) ? payload.participantIds : [payload.sourceId, payload.targetId])].filter(id => state.entities[id]);
      if (!ids.length) throw new Error('Не выбраны герои вехи.');
      const witnessIds = [...new Set([...(payload.knownBy ?? []), ...ids])].filter(id => state.entities[id]);
      await commit(applyOperation(state, createOperation('event.add', {
        item: { id: uniqueId('event'), text: payload.text, witnessIds, bond: { ids, intensity: payload.intensity ?? 3 }, createdAt: new Date().toISOString() },
      }, { transactionId: uniqueId('manual'), reason: 'Веха пары вручную', timestamp: new Date().toISOString() })), true);
      return;
    }
    if (Array.isArray(payload.participantIds)) {
      const knownBy = (payload.knownBy ?? payload.participantIds).filter(id => state.entities[id]);
      for (const id of payload.participantIds) if (!knownBy.includes(id)) knownBy.push(id);
      await commit(applyOperation(state, createOperation(kind === 'memory' ? 'memory.add' : 'tension.add', {
        shared: true, item: { id: uniqueId(kind), text: payload.text, participantIds: payload.participantIds, knownBy: [...new Set(knownBy)].sort(), intensity: payload.intensity, createdAt: new Date().toISOString() },
      }, { transactionId: uniqueId('manual'), reason: 'Ручная запись', timestamp: new Date().toISOString() })), true);
      return;
    }
    const id = await ensurePair(payload.sourceId, payload.targetId);
    const type = kind === 'memory' ? 'memory.add' : 'tension.add';
    await commit(applyOperation(state, createOperation(type, {
      relationshipId: id,
      item: { id: uniqueId(kind), text: payload.text, intensity: payload.intensity, createdAt: new Date().toISOString() },
    }, { transactionId: uniqueId('manual'), reason: 'Ручное изменение', timestamp: new Date().toISOString() })), true);
  }

  async function importFromStudio({ data }) {
    const imported = importState(data?.state ?? data);
    const ctx = SillyTavern.getContext();
    const accepted = await ctx.Popup.show.confirm(
      'Импорт отношений',
      `<p>В файле персонажей: ${Object.keys(imported.entities ?? {}).length}, линий: ${Object.keys(imported.relationships ?? {}).length}.</p><p>Текущие отношения этого чата будут заменены. Продолжить?</p>`,
    );
    if (accepted !== ctx.POPUP_RESULT.AFFIRMATIVE) return false;
    await commit(imported, true);
    return true;
  }

  /** Who answers Siesta now, in words, and whether it is a model of her own (independent of the story's model). */
  function assistantModelNote(gmSettings, profiles) {
    if (gmSettings.profileId === 'main') return { own: false, text: 'основная модель чата' };
    if (gmSettings.profileId) return { own: true, text: `профиль «${profiles.find(item => item.id === gmSettings.profileId)?.name || 'не найден'}»` };
    const text = whoDoesPurpose('ask');
    return { own: !text.startsWith('основная'), text };
  }
  /** What the messenger and the settings of the assistants show: the talk, who answers, the choices. */
  function assistantView() {
    const gmSettings = normalizeGmSettings(settings.gm);
    const who = resolveAssistant(gmSettings);
    // the list of connection profiles changes rarely: not asked for at every update of the UI
    if (!assistantProfiles.at || Date.now() - assistantProfiles.at > 15000) {
      try { assistantProfiles.list = listAuxProfiles(SillyTavern.getContext()); } catch { assistantProfiles.list = []; }
      assistantProfiles.at = Date.now();
    }
    const profiles = assistantProfiles.list;
    return {
      ...readGm(), busy: gmBusy, name: who.name, assistant: who, settings: gmSettings, profiles, defaultPrompt: DEFAULT_GM_PROMPT, model: assistantModelNote(gmSettings, profiles),
    };
  }
  const assistantListeners = new Set();
  const assistantProfiles = { list: [], at: 0 };
  let assistantTimer = 0;
  /** notify() runs very often: the messenger and its settings are told once per pause, with the state as it is then. */
  function emitAssistant() {
    if (!assistantListeners.size || assistantTimer) return;
    assistantTimer = setTimeout(() => {
      assistantTimer = 0;
      const view = assistantView();
      for (const listener of assistantListeners) {
        try { listener(view); } catch (error) { console.error('[Kulisy] Assistant listener failed.', error); }
      }
    }, 80);
  }
  /** The model answers for the assistant: through its own profile (so it can talk while the story is being written), or like the rest of Zakulisie. */
  function generateForAssistant(ctx, gmSettings, request, { quiet = false, maxTokens = 1200 } = {}) {
    // NO responseLength for generateRaw: the tavern keeps it in ONE global slot (the max tokens of the chat) and two overlapping calls
    // (the assistant and a post being written) can leave the chat's limit stuck at 120 tokens: empty replies.
    // The brevity is asked for in the prompt; only a connection profile (its own request) gets a token limit.
    if (gmSettings.profileId === 'main') return ctx.generateRaw({ prompt: request, trimNames: false });
    if (gmSettings.profileId) {
      // a thinking model (Gemini and the like) spends the limit on its thoughts first: 1200 left nothing for the answer, and the reply came out as «…».
      // The limit is the same as for her own model (askModel), never below 4000.
      const room = Math.max(4000, Number(settings.askModel?.maxTokens) || 0, maxTokens);
      const go = () => auxGenerate(ctx, { mode: 'profile', profileId: gmSettings.profileId, maxTokens: room }, request);
      return quiet ? go() : withBusy('ассистент отвечает…', go);
    }
    // her own model first (Закулисье → Система → «Сиеста: своя модель»); without one — like the other requests of Zakulisie
    const run = () => routedContext(ctx, settings, 'ask').generateRaw({ prompt: request, trimNames: false });
    return quiet ? run() : withBusy('ассистент отвечает…', run);
  }
  // What the console (F12) would show, for the assistant: errors, failed requests, stops of a generation. Secrets are cut out before they get here.
  const consoleLog = createConsoleLog();
  const stopConsoleWatch = startConsoleWatch(consoleLog);
  // Pictures moved in their cards: one rule per file, for the page here and for every window of its own (ui/studio.js).
  configurePictureFit({
    read: () => settings.pictureFit ?? {},
    write: next => { settings.pictureFit = next; SillyTavern.getContext().saveSettingsDebounced?.(); },
    // a persona framed in its card of the encyclopedia is framed the same way in the chat
    faces: () => (locationLibrary.get().characters ?? []).filter(card => card.persona && card.avatar)
      .map(card => ({ avatar: card.avatar, image: card.image ? imageUrl(card.image) : '' })),
  });
  const stopPictureFit = attachPictureRoot(document);
  /** The records of the chat's world that fit what is being talked about: Siesta (the prompter) knows the world she helps with. '' without a world. */
  async function worldNotesFor(question, postsText) {
    try {
      const ctx = SillyTavern.getContext();
      if (!ctx.getCurrentChatId?.()) return '';
      await encyclopedia.load();
      if (encyclopedia.status !== 'ready') return '';
      const sources = askSources(encyclopedia.data, encyclopedia.selection(), { library: locationLibrary.get(), onlyWorld: encyclopedia.chatWorld(), narratorIds: currentNarratorIds(), secrets: Boolean(settings.askWorld?.secrets), typeLabel: type => ENTRY_TYPE_LABELS[type] });
      if (!sources.worlds.length || !sources.cards.length) return '';
      // the cards of those named in the question first, then the likeliest by the words, then those named in the latest posts (the talk is about them even when the question does not say so)
      const opened = [...new Set([...namedCards(sources.cards, question), ...rankCards(sources.cards, question, postsText), ...namedCards(sources.cards, postsText)])].slice(0, 12);
      // every opened card gets its own share of the room: one whole card of a hero is about 9000 symbols, and a card that did not fit was dropped (one brother told, the other guessed)
      const packed = packRecords(sources.cards, opened, [], GM_LIMITS.worldNotes, Math.max(2000, Math.floor(GM_LIMITS.worldNotes / Math.max(1, opened.length)) - 300)); // minus the heading of each
      return packed.text ? `Миры в чате: ${sources.worlds.map(name => `«${name}»`).join(', ')}.\n\n${packed.text}` : '';
    } catch (error) {
      logEvent('warn', 'Сиеста: записи мира для разговора не собрались', error);
      return '';
    }
  }
  /** What the narrator knows now, for her: the blocks that go to the story model, in the order of their weight. */
  function storyStateFor() {
    try {
      if (!settings.enabled) return '';
      const ctx = SillyTavern.getContext();
      return storyStateText([
        ['Сцена: где и кто', promptParts.scene], ['Кто что знает', promptParts.knowledge], ['Хроника прошлого', promptParts.chronicle],
        ['Отношения', promptParts.relationships], ['Между героями (записи)', promptParts.bonds], ['Карточки героев сцены', promptParts.cards],
        ['Персона автора', promptParts.persona], ['Карточка из таверны', cardContext(ctx, 6000)], ['Задания', promptParts.quests], ['Календарь', promptParts.calendar],
      ]);
    } catch (error) {
      logEvent('warn', 'Сиеста: состояние истории не собралось', error);
      return '';
    }
  }
  /** The assistant answers the last message of the author (a new one or a retry). */
  async function answerGm() {
    gmBusy = true;
    notify();
    try {
      const ctx = SillyTavern.getContext();
      const chat = (ctx.chat ?? []).filter(item => item && !item.is_system && String(item.mes ?? '').trim())
        .slice(-GM_LIMITS.contextMessages).map(item => ({ name: item.name, text: item.mes, isUser: Boolean(item.is_user) }));
      const gmSettings = normalizeGmSettings(settings.gm);
      const talk = readGm();
      const lastAsk = [...talk.messages].reverse().find(item => item.role === 'user')?.text ?? '';
      const consoleReport = gmSettings.seeConsole && looksLikeProblem(lastAsk) ? formatConsoleReport(consoleLog.list()) : '';
      const worldNotes = await worldNotesFor(lastAsk, chat.map(post => post.text).join('\n').slice(-3000));
      const request = buildGmRequest({ prompt: gmSettings.prompt, assistant: resolveAssistant(gmSettings), userGender: gmSettings.userGender, authorCard: gmSettings.authorCard, gm: talk, chat, consoleReport, worldNotes, storyState: storyStateFor() });
      const raw = await generateForAssistant(ctx, gmSettings, request);
      const reply = splitReply(raw);
      let gm = addMessage(readGm(), 'assistant', reply.text || (reply.proposal ? 'Вот что получилось.' : '…'));
      if (reply.proposal) gm = setProposal(gm, reply.proposal);
      await writeGm(gm);
    } finally {
      gmBusy = false;
      notify();
    }
  }
  /**
   * The prompter: Siesta explains what the last posts talk about and suggests how to answer. Goes to HER model only: nothing is written
   * to the game chat, nothing to the narrator's injections, nothing is saved. { kind | text, history } → { text }.
   */
  async function prompterReply({ kind = '', text = '', history = [] } = {}) {
    const ctx = SillyTavern.getContext();
    const chat = (ctx.chat ?? []).filter(item => item && !item.is_system && String(item.mes ?? '').trim())
      .slice(-GM_LIMITS.contextMessages).map(item => ({ name: item.name, text: item.mes, isUser: Boolean(item.is_user) }));
    const gmSettings = normalizeGmSettings(settings.gm);
    const request = String(text).trim() || PROMPTER_KINDS[kind]?.ask || PROMPTER_KINDS.explain.ask;
    const worldNotes = await worldNotesFor(request, chat.map(post => post.text).join('\n').slice(-3000));
    const messages = prompterMessages({ character: resolveAssistant(gmSettings).character, userName: ctx.name1 ?? '', chat, worldNotes, storyState: storyStateFor(), history, request });
    const raw = await withBusy('Сиеста подсказывает…', () => generateForAssistant(ctx, gmSettings, messages, { quiet: true, maxTokens: 1500 }));
    return { text: plainAnswer(String(raw ?? '').trim()) || '…' };
  }
  /** The talk with the assistant lives in the metadata of this chat, away from the game chat. */
  function readGm() {
    return normalizeGm(SillyTavern.getContext().chatMetadata?.[GM_METADATA_KEY]);
  }
  async function writeGm(next) {
    const ctx = SillyTavern.getContext();
    if (!ctx.chatMetadata) return;
    ctx.chatMetadata[GM_METADATA_KEY] = normalizeGm(next);
    try { await ctx.saveMetadata?.(); } catch (error) { console.error('[Kulisy] Could not save the assistant talk.', error); }
    refreshPrompt();
    notify();
  }

  function exportForStudio() {
    return { kind: 'sillytavern-kulisy', exportedAt: new Date().toISOString(), state };
  }

  /** The buttons of the drawer the user switched off (only the known ones). */
  function drawerHiddenNow() {
    return (Array.isArray(settings.drawerHidden) ? settings.drawerHidden : []).filter(id => DRAWER_TILES.some(tile => tile.id === id));
  }

  async function changeSettings({ settings: patch }) {
    if (Object.hasOwn(patch, 'autoTrack')) settings.autoAnalyze = Boolean(patch.autoTrack);
    if (Object.hasOwn(patch, 'drawerTile')) {
      const { id, show } = patch.drawerTile ?? {};
      if (DRAWER_TILES.some(tile => tile.id === id)) {
        const hidden = new Set(drawerHiddenNow());
        if (show) hidden.delete(id); else hidden.add(id);
        settings.drawerHidden = [...hidden];
        refreshChatOverlay();
      }
    }
    if (Object.hasOwn(patch, 'barSide')) { settings.barSide = applyBarSide(patch.barSide); refreshChatOverlay(); }
    for (const key of TOGGLE_SETTINGS) if (Object.hasOwn(patch, key)) settings[key] = Boolean(patch[key]);
    if (Object.hasOwn(patch, 'promptBudget')) settings.promptBudget = normalizeBudget(patch.promptBudget);
    if (Object.hasOwn(patch, 'knowledgeCandidates')) {
      const limit = Math.round(Number(patch.knowledgeCandidates));
      if (Number.isFinite(limit)) settings.knowledgeCandidates = Math.max(1, Math.min(40, limit));
    }
    if (Object.hasOwn(patch, 'headcanonLimit')) {
      const limit = Math.round(Number(patch.headcanonLimit));
      if (Number.isFinite(limit)) settings.headcanonLimit = Math.max(1, Math.min(30, limit));
    }
    for (const [key, min, max] of [['largeChangeThreshold', 4, 25], ['itemsDormantAfter', 0, 500]]) {
      if (!Object.hasOwn(patch, key)) continue;
      const value = Math.round(Number(patch[key]));
      if (Number.isFinite(value)) settings[key] = Math.max(min, Math.min(max, value));
    }
    settings.director ??= {};
    if (Object.hasOwn(patch, 'directorHotkeys')) settings.director.hotkeys = Boolean(patch.directorHotkeys);
    if (Object.hasOwn(patch, 'directorSilenceAfter')) {
      const value = Math.round(Number(patch.directorSilenceAfter));
      if (Number.isFinite(value)) settings.director.silenceAfter = Math.max(0, Math.min(50, value));
    }
    if (Object.hasOwn(patch, 'imageStorage')) settings.imageStorage = patch.imageStorage === 'folder' ? 'folder' : 'server';
    if (patch.loreGate && typeof patch.loreGate === 'object') {
      settings.loreGate = normalizeGate({
        ...settings.loreGate, ...patch.loreGate,
        sections: { ...settings.loreGate?.sections, ...Object.fromEntries(Object.entries(patch.loreGate.sections ?? {}).map(([id, rule]) => [id, { ...settings.loreGate?.sections?.[id], ...rule }])) },
      });
    }
    if (patch.aux && typeof patch.aux === 'object') settings.aux = normalizeAux({ ...settings.aux, ...patch.aux });
    if (patch.translate && typeof patch.translate === 'object') settings.translate = normalizeTranslate({ ...settings.translate, ...patch.translate });
    if (patch.askModel && typeof patch.askModel === 'object') settings.askModel = normalizeAskModel({ ...settings.askModel, ...patch.askModel });
    if (patch.deepModel && typeof patch.deepModel === 'object') settings.deepModel = normalizeAskModel({ ...settings.deepModel, ...patch.deepModel });
    if (patch.whereModel && typeof patch.whereModel === 'object') settings.whereModel = normalizeWhereModel({ ...settings.whereModel, ...patch.whereModel });
    if (patch.askSense && typeof patch.askSense === 'object') settings.askWorld = { ...settings.askWorld, ...normalizeAskSense({ ...settings.askWorld, ...patch.askSense }) };
    if (patch.wardrobeVision && typeof patch.wardrobeVision === 'object') settings.wardrobeVision = visionSettings({ ...settings.wardrobeVision, ...patch.wardrobeVision });
    if (patch.embeddings && typeof patch.embeddings === 'object') {
      settings.embeddings = normalizeEmbeddings({ ...settings.embeddings, ...patch.embeddings });
      prepareHeadcanons().then(refreshPrompt);
    }
    context.saveSettingsDebounced();
    refreshPrompt();
    notify();
  }

  /** What the model that analyses or generates should know about these characters: their cards. */
  async function loreAbout(ids) {
    return cardLore(state, ids);
  }

  /** «Who they are» for the chronicler's diary of thoughts: the character, voice and basics of the cards of those on stage. */
  function chroniclerMinds(source) {
    try {
      const here = presentIds(source).filter(id => id !== source.ui?.personaId && !isDead(source, id));
      return mindsFor(source, locationLibrary.get(), here.slice(0, 10), 16000);
    } catch (error) { logEvent('warn', 'Характеры героев не переданы летописцу', error); return ''; }
  }

  /** Library cards of these characters as lore for a model that analyses or generates (never the NSFW section; no more than `total` characters). */
  function cardLore(source, ids, total = 9000) {
    try { return digestFor(source, locationLibrary.get(), ids, total); }
    catch (error) { logEvent('warn', 'Карточки не добавлены к знаниям о персонажах', error); return ''; }
  }

  /** The sheets of whoever and whatever the material of a card names (core/mentions.js); a failure only leaves them out. */
  function mentionsFor(text, card) {
    try {
      const ready = encyclopedia.status === 'ready' && encyclopedia.data;
      const chat = ready ? encyclopedia.chatWorld?.() ?? '' : '';
      return mentionedRecords({ text, self: card ?? {}, library: locationLibrary.get(), data: ready ? encyclopedia.data : null, worldIds: chat ? [chat] : [] });
    } catch (error) {
      logEvent('warn', 'Упомянутые карточки не прочитаны', error);
      return { block: '', names: [] };
    }
  }

  /** The chat's calendar, tidy (characters removed since are dropped from «who»). */
  function calendarOf(source = state) {
    return normalizeCalendar(source.ui?.calendar, new Set(Object.keys(source.entities ?? {})));
  }

  /**
   * Where and when the story stands in this state: { place, day, time, when } for the reply's mark (WHERE_MARKER).
   * The chronicle cuts scenes where it changes and writes it on its summaries; events take their «when» from it too.
   * A flashback is not «now»: it gives no mark.
   */
  function storyStamp(source = state) {
    if (source.world?.clock?.flashback) return null;
    const place = String(source.knowledge?.scene?.location ?? '').trim();
    const day = Number(source.world?.clock?.day) || 0;
    const time = String(source.world?.clock?.time ?? '').trim();
    let date = '';
    try { date = day ? calendarShortDate(calendarOf(source), dateOfDay(calendarOf(source), day)) || `день ${day}` : ''; } catch { date = day ? `день ${day}` : ''; }
    const when = [date, time].filter(Boolean).join(', ');
    return place || when ? { ...(place ? { place } : {}), ...(day ? { day } : {}), ...(time ? { time } : {}), ...(when ? { when } : {}) } : null;
  }

  function markWhere(message, source) {
    const stamp = storyStamp(source);
    message.extra ??= {};
    if (stamp) message.extra[WHERE_MARKER] = stamp; else delete message.extra[WHERE_MARKER];
  }

  /**
   * The birthdays of the characters whose cards are switched on in THIS chat (and of the persona's card): yearly «День рождения» events,
   * made from the card's `birthday` ('MM-DD'). They are never stored in the calendar (the card is the one place that holds them), so they come
   * only to the chats that have the card. A calendar of its own has other months: only the birthdays told in it come there.
   */
  function birthdayEvents(source = state) {
    try {
      // the birthdays of the calendar the chat lives by: the earthly ones, or those told in this calendar of its own
      const system = calendarOf(source).system?.id ?? '';
      const library = locationLibrary.get().characters ?? [];
      const events = [];
      for (const [entityId, cardId] of cardOfEntity()) {
        const card = library.find(item => item.id === cardId);
        if (!card?.birthday || (card.birthCalendar ?? '') !== system) continue;
        events.push({ id: `bday:${cardId}`, title: `День рождения: ${source.entities?.[entityId]?.name ?? card.name}`, date: `${system ? '0001' : '1600'}-${card.birthday}`, repeat: 'yearly', kind: 'birthday', intensity: 2, ahead: 2, who: [entityId], fromCard: true, cardId });
      }
      return events;
    } catch (error) {
      console.error('[Kulisy] Birthdays of the cards failed.', error);
      return [];
    }
  }

  /** The calendar as the story reads it: the stored events and the birthdays of the cards. Writers use calendarOf (the stored one). */
  function calendarView(source = state) {
    const stored = calendarOf(source);
    return { ...stored, events: [...stored.events, ...birthdayEvents(source), ...anniversaries(source)] };
  }

  /** With a calendar of its own the climate comes from its seasons (and its months), not from the earthly climates. */
  function weatherCalendar(source = state) {
    const calendar = calendarOf(source);
    const cal = clockOf(calendar);
    return cal.custom ? { climate: systemClimate(calendar.system) ?? false, monthOf: iso => cal.monthOf(iso) } : {};
  }

  /** The weather in force now (set today, a scenario, or the forecast); null when nothing is known. */
  function currentWeather(source = state) {
    try {
      const day = source.world?.clock?.day ?? 0;
      return weatherFor(source, { plan: source.ui?.weatherPlan, climates: settings.weatherClimates, date: dateOfDay(calendarOf(source), day), day, ...weatherCalendar(source) });
    } catch (error) {
      console.error('[Kulisy] Weather failed.', error);
      return null;
    }
  }

  /** The whole of one story day, stretch by stretch: [{ at, kind, temp, text }]. */
  function dayStretches(day, source = state) {
    const today = source.world?.clock?.day ?? 0;
    const seen = day === today ? source : { ...source, world: { ...source.world, weather: null } };
    const found = weatherFor(seen, { plan: source.ui?.weatherPlan, climates: settings.weatherClimates, date: dateOfDay(calendarOf(source), day), day, part: '', time: '00:00', ...weatherCalendar(source) });
    return found ? [{ at: '00:00', kind: found.kind, temp: found.temp, text: found.text ?? '' }, ...(found.later ?? [])] : [];
  }

  /** Today (the part already gone left out) and tomorrow, with the stretch the clock is in marked. */
  function weatherDaysAhead(source = state) {
    const today = source.world?.clock?.day ?? 0;
    if (!today) return { today: [], tomorrow: [], current: 0 };
    const list = dayStretches(today, source);
    const time = source.world?.clock?.time ?? '';
    const current = Math.max(0, list.findLastIndex(item => time && item.at <= time.padStart(5, '0')));
    return { today: list, tomorrow: dayStretches(today + 1, source), current };
  }

  /** Warnings about really bad weather today and tomorrow (nothing when switched off, or in a flashback). */
  function alertsNow(source = state) {
    if (settings.weatherAlerts === false || source.world?.clock?.flashback) return [];
    try {
      const ahead = weatherDaysAhead(source);
      return weatherAlerts([{ when: 'today', stretches: ahead.today.slice(ahead.current) }, { when: 'tomorrow', stretches: ahead.tomorrow }]);
    } catch (error) {
      console.error('[Kulisy] Weather warnings failed.', error);
      return [];
    }
  }

  /** The weather as the model gets it: with the warnings. */
  function weatherForPrompt(source) {
    const found = currentWeather(source);
    return found ? { ...found, alerts: alertsNow(source) } : null;
  }

  /** A warning pops up for the person once: «📱» as on a phone. */
  const toldAlerts = new Set();
  function announceAlerts() {
    if (!settings.enabled || settings.sendWeather === false) return;
    const ctx = SillyTavern.getContext();
    if (!ctx.chat?.length) return;
    for (const item of alertsNow()) {
      const key = `${ctx.chatId ?? ''}|${(state.world?.clock?.day ?? 0) + (item.when === 'tomorrow' ? 1 : 0)}|${item.id}`;
      if (toldAlerts.has(key)) continue;
      toldAlerts.add(key);
      globalThis.toastr?.warning?.(`${item.when === 'today' ? 'Сегодня' : 'Завтра'}: ${item.title.toLowerCase()}. ${item.advice}`, '📱 Предупреждение о погоде', { timeOut: 15000 });
    }
  }

  /** Today by its parts, when the weather comes from a scenario or the forecast (one set by hand is the same all day). */
  function weatherParts() {
    try {
      const day = state.world?.clock?.day ?? 0;
      const date = dateOfDay(calendarOf(state), day);
      return [['morning', 'утро', '09:00'], ['day', 'день', '14:00'], ['evening', 'вечер', '19:00'], ['night', 'ночь', '23:30']].map(([part, label, time]) => {
        const found = weatherFor(state, { plan: state.ui?.weatherPlan, climates: settings.weatherClimates, date, day, part, time, ...weatherCalendar(state) });
        return found && (found.source === 'forecast' || found.source === 'scenario') ? { part, label, kind: found.kind, temp: found.temp } : null;
      }).filter(Boolean);
    } catch (error) {
      console.error('[Kulisy] The parts of the day failed.', error);
      return [];
    }
  }

  /** For the board of the drawer: today stretch by stretch, what changes, the warnings. */
  function drawerWeatherDay() {
    try {
      const ahead = weatherDaysAhead();
      const parts = ahead.today.length > 1
        ? ahead.today.map((item, index) => ({ label: item.at, kind: item.kind, temp: item.temp, on: index === ahead.current }))
        : weatherParts();
      return { parts, changes: weatherChanges(ahead.today.slice(ahead.current), ahead.tomorrow), alerts: alertsNow() };
    } catch (error) {
      console.error('[Kulisy] The weather of the day failed.', error);
      return { parts: [], changes: [], alerts: [] };
    }
  }

  /** The name of the climate the forecast is made by; '' when there is none. */
  function weatherPlace() {
    const id = normalizePlan(state.ui?.weatherPlan).climateId;
    return id ? findClimate(id, settings.weatherClimates)?.name ?? '' : '';
  }

  async function commitCalendar(change, base = state) {
    const next = structuredClone(base);
    next.ui ??= {};
    next.ui.calendar = calendarOf(next);
    change(next.ui.calendar);
    await commit(next, true);
    refreshPrompt();
  }

  /** The calendars to choose from: the ready ones and the user's own (the chat's copy is told by `calendar.system`). */
  function calendarLibrary() {
    return [...READY_SYSTEMS.map(system => ({ ...system, ready: true })), ...normalizeSystems(settings.calendarSystems)];
  }

  /** Another calendar in the chat: other dates, so the date of the story and the events start over. */
  function putCalendarSystem(calendar, system) {
    if (system) calendar.system = system; else delete calendar.system;
    calendar.anchor = '';
    calendar.events = system ? holidayEvents(system) : [];
  }

  const toldCalendar = new Set(); // chats already told that the calendar of their world was not put by itself
  /** The calendar tied to the world in its passport comes into the chat of that world, as long as nothing of the chat is lost by it. */
  async function useWorldCalendar(worldId) {
    const chatId = SillyTavern.getContext().chatId;
    const wantedId = encyclopedia?.data?.worlds.find(world => world.id === worldId)?.calendarId;
    if (!chatId || !wantedId || settings.trackWorld === false) return;
    const wanted = wantedId === 'earth' ? null : calendarLibrary().find(item => item.id === wantedId);
    if (wanted === undefined) return; // the calendar was removed from the library
    const system = wanted ? normalizeSystem(wanted) : null;
    const step = worldCalendarStep(calendarOf(), system, { byHand: Boolean(state.ui?.calendarByHand) });
    if (step === 'same') return;
    const name = system ? `«${system.name}»` : 'земной';
    if (step === 'busy') {
      if (!toldCalendar.has(chatId)) globalThis.toastr?.info?.(`У мира этого чата календарь ${name}, а в чате уже своя дата или события. Сменить: «Мир → Календарь» → «Применить».`, 'Закулисье');
      toldCalendar.add(chatId);
      return;
    }
    await commitCalendar(calendar => putCalendarSystem(calendar, system));
    globalThis.toastr?.info?.(`Включён календарь мира: ${name}`, 'Закулисье');
    refreshPrompt();
    notify();
  }

  const calendarCallbacks = {
    /**
     * Put a calendar into this chat (`system`: a whole calendar; null: back to the earthly one). Its dates differ from the old
     * ones, so the date of the story and the events are cleared: the page asks first.
     */
    onCalendarSetSystem: ({ system }) => {
      const clean = system ? normalizeSystem(system) : null;
      if (system && !clean) throw new Error('Календарь неполный: нужны название, не меньше двух дней недели и хотя бы один месяц.');
      // chosen by hand: the calendar of the world does not take its place later
      return commitCalendar(calendar => putCalendarSystem(calendar, clean), { ...state, ui: { ...(state.ui ?? {}), calendarByHand: true } });
    },
    /** Keep a calendar in the library (a new one or an edited one with the same id). → its id. */
    onCalendarSaveSystem: ({ system }) => {
      const clean = normalizeSystem(system);
      if (!clean) throw new Error('Календарь неполный: нужны название, не меньше двух дней недели и хотя бы один месяц.');
      if (READY_SYSTEMS.some(item => item.id === clean.id)) throw new Error('Готовый календарь не перезаписать: сохраните копию под другим названием.');
      settings.calendarSystems = [...normalizeSystems(settings.calendarSystems).filter(item => item.id !== clean.id), clean];
      context.saveSettingsDebounced();
      notify();
      return clean.id;
    },
    /** The calendar was tied to a world in its passport: the open chat of that world takes it at once. */
    onWorldCalendarChanged: () => enterWorldSafely(),
    onCalendarRemoveSystem: ({ id }) => {
      settings.calendarSystems = normalizeSystems(settings.calendarSystems).filter(item => item.id !== id);
      context.saveSettingsDebounced();
      notify();
    },
    /** «Сегодня в истории — 8 апреля»: the date of the current story day; the rest follows. */
    onCalendarSetToday: async ({ date, time, keepDay = false }) => {
      // The time goes first: a wrong one stops before anything is written.
      if (time) await worldCallbacks.onSetClock({ time });
      let iso = '';
      let moveTo = 0;
      // An unknown story day becomes day 1: the date has to belong to some day.
      const day = state.world?.clock?.day || 0;
      const base = day ? state : applyOperation(state, createOperation('clock.set', { day: 1 }, {
        transactionId: uniqueId('manual'), reason: 'День 1: дата истории задана в календаре', timestamp: new Date().toISOString(),
      }));
      return commitCalendar(calendar => {
        iso = parseTypedDate(date, clockOf(calendar));
        // A later date moves the story forward: the day number grows by the difference (the cycle, the weather and the pregnancy count by days).
        const current = day ? dateOfDay(calendar, day) : '';
        const gap = current ? clockOf(calendar).daysBetween(current, iso) : null;
        // keepDay: the date is only named («сегодня такое-то число»), no time passes: the day number stays, the calendar is moved under it
        if (!keepDay && gap > 0 && Number.isInteger(gap)) { moveTo = day + gap; return; }
        const anchor = anchorFor(iso, day || 1, clockOf(calendar));
        if (!anchor) throw new Error('Не понял дату. Можно так: 15.3.4136 или выбрать в календарике 📅');
        calendar.anchor = anchor;
      }, base).then(async () => {
        if (moveTo) await worldCallbacks.onSetClock({ day: moveTo });
        // «Сейчас» shows the same date with its weekday.
        const label = clockOf(calendarOf()).humanDate(iso);
        if (label) await worldCallbacks.onSetClock({ label });
      });
    },
    onCalendarSaveEvent: ({ event }) => commitCalendar(calendar => {
      const clean = normalizeEvent(event, new Set(Object.keys(state.entities)), clockOf(calendar));
      if (!clean) throw new Error('У события нужны название и дата.');
      const index = calendar.events.findIndex(item => item.id === clean.id);
      if (index >= 0) calendar.events[index] = clean; else calendar.events.push(clean);
    }),
    onCalendarRemoveEvent: ({ id }) => commitCalendar(calendar => { calendar.events = calendar.events.filter(item => item.id !== id); }),
    onCalendarClear: () => commitCalendar(calendar => { calendar.events = []; }),
    /** A year from one line; nothing is saved, the page shows the drafts. */
    onCalendarGenerate: async ({ description }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const ctx = SillyTavern.getContext();
      const personaId = state.ui?.personaId;
      const lore = personaId ? (await loreAbout([personaId]).catch(() => '')).slice(0, 4000) : '';
      return generateCalendarTemplate(routedContext(ctx, settings, 'generation'), {
        description, personaName: personaId ? state.entities[personaId]?.name ?? '' : '', lore,
      });
    },
    /** Only holidays (international, of a place, of a fandom's universe); nothing is saved, the page shows the drafts. */
    onCalendarGenerateHolidays: async ({ international, place, fandom }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return generateHolidays(routedContext(SillyTavern.getContext(), settings, 'generation'), { international: Boolean(international), place, fandom });
    },
    /** Put a template (saved or just generated) into this chat's calendar, in a year. indexes: only those events. */
    onCalendarApplyTemplate: ({ template, templateId, year, indexes }) => {
      if (clockOf(calendarOf()).custom) throw new Error('Шаблоны сделаны для земного календаря: у календаря этого чата свои месяцы.');
      const source = template ?? normalizeTemplates(settings.calendarTemplates).find(item => item.id === templateId);
      if (!source) throw new Error('Шаблон не найден.');
      const y = Math.round(Number(year));
      if (!(y >= 1 && y <= 9999)) throw new Error('Укажите год.');
      const picked = Array.isArray(indexes) ? { ...source, events: source.events.filter((_, index) => indexes.includes(index)) } : source;
      const events = fromTemplate(picked, y, { whoForPersona: state.ui?.personaId || '' });
      if (!events.length) throw new Error('В шаблоне нет событий с датой.');
      return commitCalendar(calendar => { calendar.events.push(...events); }).then(() => events.length);
    },
    /** Save as a template: the chat's events, or the given (generated) ones. */
    onCalendarSaveTemplate: ({ name, startMonth, events, description, year }) => {
      const template = events
        ? { ...toTemplate(name, [], startMonth, description, '', year), events: events.map(event => ({ ...event })) }
        : toTemplate(name, calendarOf().events, startMonth, description, state.ui?.personaId || '', year);
      if (!template.events.length) throw new Error('Нечего сохранять: событий нет.');
      settings.calendarTemplates = [...normalizeTemplates(settings.calendarTemplates), template];
      context.saveSettingsDebounced();
      notify();
      return template.id;
    },
    onCalendarRemoveTemplate: ({ id }) => {
      settings.calendarTemplates = normalizeTemplates(settings.calendarTemplates).filter(item => item.id !== id);
      context.saveSettingsDebounced();
      notify();
    },
  };

  /** Painted weather beats the weather set for today (by hand or by the chronicler): it is dropped so the painted days speak. */
  async function dropTodaysWeather(first, count) {
    const today = state.world?.clock?.day ?? 0;
    if (today >= first && today < first + count && state.world?.weather) await worldCallbacks.onSetWeather({ clear: true });
  }

  /** Weather (Мир → Погода): the plan of the chat is in the chat, the climates in the settings. */
  async function commitWeatherPlan(change) {
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.weatherPlan = normalizePlan(change(normalizePlan(next.ui.weatherPlan)));
    await commit(next, true);
    refreshPrompt();
  }

  /** A quest step goes to the narrator with the next reply (the cue «квест»). */
  const questCallbacks = {
    onQuestPush: async ({ questId: id }) => {
      try {
        const quest = questsOf(state).find(item => item.id === id);
        if (!quest) throw new Error('Квест не найден.');
        if (quest.status !== 'active') throw new Error('Квест не идёт: сначала верните его в игру.');
        await saveDirection(armCue(directionState(), { ...questCue(quest), id: uniqueId('cue') }, Object.keys(state.entities)));
        refreshChatOverlay();
        globalThis.toastr?.success?.('Шаг уйдёт со следующим ответом', 'Закулисье');
        return true;
      } catch (error) {
        globalThis.toastr?.error?.(error.message, 'Закулисье');
        return false;
      }
    },
  };

  /** The intimacy dice settings (Мир → Кубик). */
  const diceCallbacks = {
    onDiceSettings: ({ patch }) => {
      settings.intimacyDice = updateDice(settings.intimacyDice, patch);
      context.saveSettingsDebounced();
      notify();
    },
  };

  /** The characters the narrator plays and who are on stage: the persona is never among them, nor the dead. */
  function diceNpcs() {
    const personaId = state.ui?.personaId ?? '';
    return presentIds(state).filter(id => id !== personaId).map(id => ({ id, name: state.entities[id].name }));
  }

  // The roll of the intimacy dice for this chat: what burns in the drawer, what is locked, whether it went out as a direction.
  let diceNow = { picks: [], locked: [], released: [], sent: false, recorded: false, roles: {} };
  const resetDice = () => { diceNow = { picks: [], locked: [], released: [], sent: false, recorded: false, roles: {} }; };
  /** Who only watches and who stays out of the scene (the roles she set on the dice card); only those on stage. */
  const diceRoleNames = () => {
    const here = diceNpcs();
    const named = role => here.filter(npc => diceNow.roles[npc.id] === role).map(npc => npc.name);
    return { watchers: named('watch'), absent: named('out') };
  };
  /** Tastes of those who take part (not watching, not out): what steers the roll toward what they like and away from their «no». */
  const diceTastes = () => {
    const out = new Set(Object.entries(diceNow.roles).filter(([, role]) => role === 'watch' || role === 'out').map(([id]) => id));
    const here = new Set([...presentIds(state), state.ui?.personaId].filter(id => id && state.entities[id] && !out.has(id)));
    const result = { like: [], dislike: [], limit: [] };
    for (const subject of listTastes(state)) {
      if (!subject.ids.every(id => here.has(id))) continue;
      for (const item of subject.items) {
        if (item.enabled === false) continue;
        if (item.kind === 'like' && item.aware !== 'unknown') result.like.push(item.text);
        else if (item.kind === 'dislike') result.dislike.push(item.text);
        else if (item.kind === 'limit') result.limit.push(item.text);
      }
    }
    return result;
  };
  /** A pick from a later stage than the scene is at waits («ahead») unless the user let it through. */
  const isAhead = pick => {
    const stage = state.world?.intimacy?.stage;
    return Boolean(stage) && aheadGroups(stage).includes(pick.group) && !diceNow.released.includes(`${pick.group}:${pick.id}`);
  };
  // What really went to the model with the last generation, read back from the prompt blocks at that moment:
  // shown on the strip, so that «did it work» can be checked by eye instead of guessed.
  let lastSent = null;
  function recordSent(type) {
    try {
      const prompts = SillyTavern.getContext().extensionPrompts ?? {};
      const scene = String(prompts[SCENE_PROMPT_KEY]?.value ?? '');
      const stageId = /intimacy stage: \d\/\d (\w+)/.exec(scene)?.[1];
      const nameOf = id => state.entities?.[id]?.name ?? id;
      lastSent = {
        at: Date.now(),
        type: String(type ?? ''),
        stage: stageId ? { label: stageOf(stageId)?.label ?? stageId, note: state.world?.intimacy?.note ?? '' } : null,
        cues: directionState().cues.filter(cue => cue.used).map(cue => `${cueBadge(cue)} ${cueLabel(cue, nameOf)}`),
        // The library entries of this request: which sections of the character cards went (and why the others did not), what of the place and the things.
        cards: (cardsReport?.people ?? []).filter(person => person.present || person.named).map(person => ({
          name: person.name,
          sent: person.parts.filter(part => part.action === 'force').map(part => part.title),
          held: person.parts.filter(part => part.action !== 'force').map(part => ({ title: part.title, why: part.why || '' })),
        })),
        // Those on stage who have no card in this request: no card at all, a card in the library that is not attached to them, or the cards are off.
        cardsOff: settings.sendCards === false,
        cardsLimit: cardsReport?.trimmed ? { limit: cardsReport.limit, used: cardsReport.used, names: cardsReport.trimmedNames ?? [], parts: (cardsReport.people ?? []).flatMap(person => person.parts.filter(part => part.action === 'trim').map(part => ({ name: person.name, title: part.title, size: part.characters }))) } : null,
        noCard: (() => {
          const reported = new Set((cardsReport?.people ?? []).map(person => person.id));
          const personaId = state.ui?.personaId || '';
          const library = locationLibrary.get();
          return presentIds(state).filter(id => id !== personaId && state.entities[id] && !reported.has(id)).map(id => {
            const names = [state.entities[id].name, ...(state.entities[id].aliases ?? [])].map(normalizeAlias);
            const inLibrary = (library.characters ?? []).some(card => [card.name, ...(card.aliases ?? [])].some(name => names.includes(normalizeAlias(name))));
            return { name: state.entities[id].name, inLibrary };
          });
        })(),
        place: (() => {
          const name = state.knowledge?.scene?.location ?? '';
          const parts = [['place-features', 'особенности'], ['place-now', 'что сейчас'], ['place-about', 'описание']].filter(([key]) => new RegExp(`^${key}:`, 'm').test(scene)).map(([, label]) => label);
          return name || parts.length ? { name, parts } : null;
        })(),
        things: [...scene.matchAll(/^about\[(.+?)\]:/gm)].map(match => match[1]),
      };
      refreshChatOverlay();
    } catch (error) { console.error('[Kulisy] Could not record what was sent.', error); }
  }
  /** The ladder of the intimate scene for the drawer (core/intimacy-stage.js). */
  const stageView = () => {
    const found = state.world?.intimacy;
    const stage = stageOf(found?.stage);
    return { id: stage?.id ?? '', label: stage?.label ?? '', hint: stage?.hint ?? '', ru: stage?.ru ?? '', lock: Boolean(found?.lock), why: found?.why ?? '', note: found?.note ?? '', stages: INTIMACY_STAGES.map(({ id, label, icon, hint }) => ({ id, label, icon, hint })) };
  };
  // The stage the dice show: the running one; with none, the act itself in an intimate scene, the spark otherwise (the dice is always at hand).
  const diceStage = () => state.world?.intimacy?.stage || (state.world?.clock?.mode === 'intim' ? 'act' : 'spark');
  const diceView = () => (true
    ? { shown: groupsAt(diceStage()), rollMode: normalizeDice(settings.intimacyDice).rollMode, stage: stageView(), groups: viewGroups(settings.intimacyDice, diceNpcs()), picks: diceNow.picks.map(pick => ({ group: pick.group, id: pick.id, text: pick.text, ahead: isAhead(pick), ...(pick.who ? { who: pick.who } : {}) })), locked: diceNow.locked, sent: diceNow.sent, autoEach: normalizeDice(settings.intimacyDice).autoEach, people: diceNpcs().map(npc => ({ id: npc.id, name: npc.name, role: diceNow.picks.some(pick => pick.id === `npc:${npc.id}`) ? 'lead' : (diceNow.roles[npc.id] ?? '') })) }
    : null);

  /** The roll goes out as a stage direction for the next reply (a new one replaces the old). */
  async function diceSend({ quiet = false } = {}) {
    try {
      if (!settings.enabled) throw new Error('Закулисье выключено.');
      // Safety net: the persona never leads, whatever came in.
      const personaId = state.ui?.personaId ?? '';
      const safe = diceNow.picks.filter(pick => pick.id !== `npc:${personaId}`);
      const roled = diceRoleNames();
      if (!safe.length && !roled.watchers.length && !roled.absent.length) throw new Error('Нечего отправлять: сначала бросьте кубик.');
      const stageId = state.world?.intimacy?.stage ?? '';
      await saveDirection(armCue(directionState(), { kind: 'dice', ...diceCue(safe.map(pick => ({ ...pick, ahead: isAhead(pick) })), { stage: stageId, ...diceRoleNames() }), id: uniqueId('cue') }, Object.keys(state.entities)));
      settings.intimacyDice = recordDice(settings.intimacyDice, safe, { replaceLast: diceNow.recorded });
      context.saveSettingsDebounced();
      diceNow.sent = true;
      diceNow.recorded = true;
      if (!quiet) refreshChatOverlay();
      return true;
    } catch (error) {
      globalThis.toastr?.error?.(error.message, 'Закулисье');
      return false;
    }
  }
  /** After a change by hand: when the roll is already out, it goes out again as it is now. */
  async function diceChanged() {
    // What burns goes out at once: no separate «send» step to forget.
    if (!settings.enabled) { refreshChatOverlay(); return; }
    // Who only watches goes out even with nothing rolled: the roles are not lost when the last pick is switched off.
    const roled = diceRoleNames();
    if (diceNow.picks.length || roled.watchers.length || roled.absent.length) await diceSend(); else await diceClear();
  }
  async function diceRoll(only) {
    // what was picked for one character only stays through a roll of the common ones
    const keep = diceNow.picks.filter(pick => pick.who || diceNow.locked.includes(pick.group) || (only && pick.group !== only));
    diceNow.picks = rollDice(settings.intimacyDice, { npcs: diceNpcs(), keep, only, stage: diceStage(), tastes: diceTastes() });
    await diceChanged();
  }
  /** After the stage moved: a roll that is already out goes out again, so what waited ahead comes alive. */
  async function diceResend() {
    // Every stage has its own buttons: what was picked at the stage before does not go on into this one.
    const here = groupsAt(diceStage());
    const left = diceNow.picks.filter(pick => here.includes(pick.group));
    if (left.length !== diceNow.picks.length) {
      diceNow.picks = left;
      diceNow.locked = diceNow.locked.filter(group => here.includes(group));
      if (!left.length && diceNow.sent) {
        const cue = directionState().cues.find(item => item.kind === 'dice');
        if (cue) await saveDirection(removeCue(directionState(), cue.id)).catch(error => console.error('[Kulisy] Dice cue not removed.', error));
        diceNow.sent = false;
      }
    }
    if (diceNow.sent && diceNow.picks.length) await diceSend({ quiet: true });
    else refreshChatOverlay();
  }
  /** «Сейчас» on a pick that waits ahead: it goes to the narrator without waiting for its stage. */
  async function diceRelease(group, option) {
    const key = `${group}:${option}`;
    if (!diceNow.released.includes(key)) diceNow.released = [...diceNow.released, key];
    await diceChanged();
  }
  async function diceToggle(group, option, who = '') {
    diceNow.picks = togglePick(settings.intimacyDice, diceNow.picks, group, option, diceNpcs(), who);
    await diceChanged();
  }
  /** A person on the card: «участвует» → «ведёт» → «смотрит» → «не участвует» → back. Those who lead are the picks of «Кто ведёт»; the other roles are kept apart. */
  async function diceRole(id) {
    try {
      if (!diceNpcs().some(npc => npc.id === id)) return;
      const leading = diceNow.picks.some(pick => pick.id === `npc:${id}`);
      const role = leading ? 'lead' : (diceNow.roles[id] ?? '');
      const next = { '': 'lead', lead: 'watch', watch: 'out', out: '' }[role];
      const roles = { ...diceNow.roles };
      delete roles[id];
      if (next === 'watch' || next === 'out') roles[id] = next;
      diceNow.roles = roles;
      if (leading !== (next === 'lead')) diceNow.picks = togglePick(settings.intimacyDice, diceNow.picks, 'initiative', `npc:${id}`, diceNpcs());
      // A scene that is intimate (or has a stage) takes the roles at once; before it, they wait and go out with the first roll.
      if (diceNow.picks.length || state.world?.clock?.mode === 'intim' || state.world?.intimacy?.stage) await diceChanged(); else refreshChatOverlay();
    } catch (error) { console.error('[Kulisy] The role on the dice card was not changed.', error); }
  }
  /** «Авто»: after every reply of an intimate scene the dice roll again (the place stays, what is locked stays). */
  function diceAuto(on) {
    settings.intimacyDice = updateDice(settings.intimacyDice, { autoEach: on === undefined ? !normalizeDice(settings.intimacyDice).autoEach : Boolean(on) });
    context.saveSettingsDebounced();
    refreshChatOverlay();
    notify();
  }
  async function diceEachReply() {
    try {
      if (!settings.enabled || !normalizeDice(settings.intimacyDice).autoEach || state.world?.clock?.mode !== 'intim') return;
      const keep = diceNow.picks.filter(pick => diceNow.locked.includes(pick.group) || pick.group === 'setting');
      const picks = rollDice(settings.intimacyDice, { npcs: diceNpcs(), keep, stage: state.world?.intimacy?.stage ?? '', tastes: diceTastes() });
      diceNow.picks = picks;
      await diceChanged();
    } catch (error) { console.error('[Kulisy] The dice did not roll after the reply.', error); }
  }
  async function diceLock(group) {
    diceNow.locked = diceNow.locked.includes(group) ? diceNow.locked.filter(id => id !== group) : [...diceNow.locked, group];
    refreshChatOverlay();
  }
  /** Her own option typed in the drawer: it joins the group and burns at once. */
  async function diceAdd(group, text) {
    const before = new Set(normalizeDice(settings.intimacyDice).groups[group]?.custom.map(item => item.id) ?? []);
    settings.intimacyDice = updateDice(settings.intimacyDice, { group, addCustom: text });
    context.saveSettingsDebounced();
    const added = normalizeDice(settings.intimacyDice).groups[group].custom.find(item => !before.has(item.id));
    if (added) diceNow.picks = togglePick(settings.intimacyDice, diceNow.picks, group, added.id, diceNpcs());
    await diceChanged();
    notify();
  }
  async function diceClear() {
    const cue = directionState().cues.find(item => item.kind === 'dice');
    resetDice();
    if (cue) await saveDirection(removeCue(directionState(), cue.id)).catch(error => console.error('[Kulisy] Dice cue not removed.', error));
    refreshChatOverlay();
  }
  /**
   * The scene became intimate: the dice roll by themselves and go out as a direction (the chronicler moves the
   * type after a reply, so the next reply already follows it). Switch it off in Мир → Кубик.
   */
  async function autoDice(before, after) {
    const was = before?.world?.clock?.mode;
    const now = after?.world?.clock?.mode;
    // The scene type went back to «Быт»: the roll is dropped, but the ladder stays: only «Сцена закончена» takes it away.
    if (was === 'intim' && now !== 'intim') { resetDice(); return; }
    if (now !== 'intim' || was === 'intim' || !settings.enabled || !normalizeDice(settings.intimacyDice).autoRoll) return;
    const roles = diceNow.roles; // who was set to watch beforehand stays so when the scene turns intimate
    resetDice();
    diceNow.roles = roles;
    diceNow.picks = rollDice(settings.intimacyDice, { npcs: diceNpcs(), stage: state.world?.intimacy?.stage ?? '', tastes: diceTastes() });
    if (!diceNow.picks.length && !Object.keys(roles).length) return;
    if (await diceSend({ quiet: true })) globalThis.toastr?.info?.(`🎲 ${diceCue(diceNow.picks).text}`, 'Кубик близости');
    refreshChatOverlay();
  }

  const weatherCallbacks = {
    onSetWeather: payload => worldCallbacks.onSetWeather(payload),
    onWeatherPlan: ({ climateId, month }) => commitWeatherPlan(plan => ({
      ...plan,
      ...(climateId !== undefined ? { climateId: String(climateId) } : {}),
      ...(month !== undefined ? { month: Number(month) || 0 } : {}),
    })),
    /** A ready scenario (templateId) or a custom one, from `startDay` (the current day when empty). */
    onWeatherScenario: ({ templateId, scenario, startDay, days }) => commitWeatherPlan(plan => {
      const start = Math.round(Number(startDay)) || state.world?.clock?.day || 1;
      const template = scenario ?? BUILTIN_SCENARIOS.find(item => item.id === templateId);
      if (!template) throw new Error('Сценарий не найден.');
      const made = scenarioFrom(template, start, Math.round(Number(days)) || template.days);
      if (!made) throw new Error('Для сценария нужны день начала и число дней.');
      return addScenario(plan, made);
    }),
    onWeatherScenarioRemove: ({ id }) => commitWeatherPlan(plan => removeScenario(plan, id)),
    /**
     * The weather by hand for story days [startDay, startDay + days): one day or a stretch (the calendar window and the drawer).
     * If today is inside, today's weather is set too (it beats the plan until the story moves on).
     */
    onWeatherPaint: async ({ startDay, days = 1, kind, temp = '', text = '', parts = null }) => {
      const first = Math.round(Number(startDay));
      const count = Math.round(Number(days)) || 1;
      const number = temp === '' || temp == null ? null : Number(temp);
      await commitWeatherPlan(plan => paintWeather(plan, { startDay: first, days: count, kind, temp: Number.isFinite(number) ? number : null, text, parts }));
      await dropTodaysWeather(first, count);
    },
    /** A row of different days from `startDay` ([{ parts }] each): the generator's result or a ready template. */
    onWeatherDays: async ({ startDay, days }) => {
      const first = Math.round(Number(startDay));
      await commitWeatherPlan(plan => paintDays(plan, first, days));
      await dropTodaysWeather(first, (days ?? []).length);
    },
    /** Weather by chance for the days [startDay, startDay + days): by the climate of the chat, four stretches a day. */
    onWeatherRandom: async ({ startDay, days = 1 }) => {
      const first = Math.round(Number(startDay));
      const count = Math.max(1, Math.min(RANDOM_DAYS_MAX, Math.round(Number(days)) || 1));
      if (!first) throw new Error('Сначала задайте день истории (страница «Время сцены»).');
      const calendar = calendarOf();
      const own = weatherCalendar();
      const plan = normalizePlan(state.ui?.weatherPlan);
      // no climate chosen: not the European one on the quiet (June of Tokyo came out at 11°); the user is asked to choose
      if (own.climate === undefined && !findClimate(plan.climateId, settings.weatherClimates)) throw new Error('Сначала выберите климат погоды: от него зависят температуры (например, «Токио»).');
      const model = own.climate === false ? null : own.climate ?? findClimate(plan.climateId, settings.weatherClimates);
      const months = Array.from({ length: count }, (_, index) => {
        const date = dateOfDay(calendar, first + index);
        const month = (own.monthOf ? own.monthOf(date) : Number(String(date).slice(5, 7))) || plan.month || 4;
        return model?.months?.[month - 1] ?? null;
      });
      const made = randomDays({ months });
      await commitWeatherPlan(current => paintDays(current, first, made));
      await dropTodaysWeather(first, count);
    },
    onWeatherTemplate: async ({ templateId, startDay }) => {
      const template = WEATHER_TEMPLATES.find(item => item.id === templateId);
      if (!template) throw new Error('Такой заготовки погоды нет.');
      const first = Math.round(Number(startDay));
      await commitWeatherPlan(plan => paintDays(plan, first, templateDays(template)));
      await dropTodaysWeather(first, template.days.length);
    },
    /** Weather for the days [startDay, startDay + count) from a city or a wish; nothing is saved, the page shows it. */
    onWeatherGenerateDays: async ({ description, startDay, count }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const first = Math.round(Number(startDay));
      const total = Math.round(Number(count));
      if (!first || !(total >= 1)) throw new Error('Выберите, на какие дни нужна погода.');
      if (total > 31) throw new Error('За один раз можно сочинить погоду не больше чем на 31 день.');
      const calendar = calendarOf();
      const clock = clockOf(calendar);
      const dates = Array.from({ length: total }, (_, index) => {
        const date = dateOfDay(calendar, first + index);
        return { date, label: date ? `${clock.humanDate(date)} (day ${first + index})` : `day ${first + index}` };
      });
      const climate = state.ui?.weatherPlan?.climateId ? findClimate(state.ui.weatherPlan.climateId, settings.weatherClimates) : null;
      const days = await generateWeatherDays(routedContext(SillyTavern.getContext(), settings, 'generation'), { description, dates, climateName: climate?.name ?? '' });
      return { days };
    },
    /** Take the hand-set and planned weather off those days: they go back to the forecast (today's set weather too). */
    onWeatherClear: async ({ startDay, days = 1 }) => {
      const first = Math.round(Number(startDay));
      const count = Math.round(Number(days)) || 1;
      await commitWeatherPlan(plan => clearWeatherDays(plan, { startDay: first, days: count }));
      const today = state.world?.clock?.day ?? 0;
      if (today >= first && today < first + count && state.world?.weather) await worldCallbacks.onSetWeather({ clear: true });
    },
    /** A climate from one line; nothing is saved, the page shows it. */
    onWeatherGenerate: async ({ description }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return generateClimate(routedContext(SillyTavern.getContext(), settings, 'generation'), { description, id: uniqueId('climate') });
    },
    onWeatherSaveClimate: ({ climate, use }) => {
      const clean = normalizeClimate(climate);
      if (!clean) throw new Error('Климат повреждён: нужны двенадцать месяцев.');
      settings.weatherClimates = [...normalizeClimates(settings.weatherClimates).filter(item => item.id !== clean.id), clean];
      context.saveSettingsDebounced();
      if (use) return commitWeatherPlan(plan => ({ ...plan, climateId: clean.id })).then(() => clean.id);
      notify();
      return clean.id;
    },
    onWeatherRemoveClimate: ({ id }) => {
      settings.weatherClimates = normalizeClimates(settings.weatherClimates).filter(item => item.id !== id);
      context.saveSettingsDebounced();
      refreshPrompt();
      notify();
    },
  };

  /** The name library (Мир → Имена): shared by all chats, kept in the settings. */
  const namesCallbacks = {
    onNamesAdd: ({ name, aliases, gender, folderId }) => saveNames(library => addName(library, { name, aliases, gender, folderId }).library),
    onNamesFolderAdd: ({ name }) => saveNames(library => addNameFolder(library, name).library),
    onNamesFolderUpdate: ({ id, name, off }) => saveNames(library => updateNameFolder(library, id, { ...(name !== undefined ? { name } : {}), ...(off !== undefined ? { off } : {}) })),
    onNamesFolderRemove: ({ id }) => saveNames(library => removeNameFolder(library, id)),
    /** Several names at once: { ids, off } switches them, { ids, folderId } moves them. */
    onNamesBulk: ({ ids, off, folderId }) => saveNames(library => changeNames(library, ids, { ...(off !== undefined ? { off } : {}), ...(folderId !== undefined ? { folderId } : {}) })),
    onNamesUpdate: ({ id, patch }) => saveNames(library => updateName(library, id, patch)),
    onNamesRemove: ({ id, ids }) => saveNames(library => [...new Set([...(ids ?? []), ...(id ? [id] : [])])].reduce((next, one) => removeName(next, one), library)),
    onNamesEnabled: ({ enabled }) => saveNames(library => ({ ...library, enabled: Boolean(enabled) })),
    /** The people of this chat (names and other spellings) that are not in the library yet. → how many were added. */
    onNamesImport: () => {
      let added = 0;
      saveNames(library => {
        let next = library;
        for (const entity of Object.values(state.entities ?? {})) {
          if (!entity?.name) continue;
          const result = addName(next, { name: entity.name, aliases: entity.aliases ?? [] });
          if (result.added) added += 1;
          next = result.library;
        }
        return next;
      });
      return added;
    },
    /** Ask the model for the case forms of every name that has none yet (or of the one given). → { filled, failed, asked }. */
    onNamesFill: async ({ id } = {}) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const library = normalizeNames(settings.nameLibrary);
      const entries = library.entries.filter(entry => (id ? entry.id === id : !entry.off) && wordsToFill(entry).length);
      if (!entries.length) return { filled: 0, failed: 0, asked: 0 };
      const result = await fillNameForms(routedContext(SillyTavern.getContext(), settings, 'generation'), entries);
      let filled = 0;
      saveNames(current => {
        let next = current;
        for (const patch of result.patches) {
          // The person may have typed forms while the model was thinking: only empty words are filled.
          const entry = next.entries.find(item => item.id === patch.id);
          if (!entry) continue;
          const empty = new Set(wordsToFill(entry).map(word => word.word));
          const words = patch.words.filter(word => empty.has(word.word));
          if (!words.length) continue;
          next = updateName(next, patch.id, { words });
          filled += 1;
        }
        return next;
      });
      return { filled, failed: result.failed, asked: result.asked };
    },
    /** «Выключить в этом чате»: the library stays, this chat just does not send it. */
    onNamesChatOff: ({ off }) => {
      const next = structuredClone(state);
      next.ui ??= {};
      if (off) next.ui.namesOff = true; else delete next.ui.namesOff;
      return commit(next, true).then(() => { refreshPrompt(); });
    },
  };

  /** The song library (Мир → Песни): shared by all chats, kept in the settings; the chat only pins and mutes songs (onSongChat). */
  /** The setup guide of this chat (core/setup-guide.js): the steps with their state, and whether the reminder is switched off here. */
  function setupSnapshot() {
    const personaId = state.ui?.personaId || '';
    const facts = {
      enabled: settings.enabled,
      personaId,
      characters: Object.values(state.entities ?? {}).filter(entity => entity.id !== personaId).length,
      libraryCards: (locationLibrary.get().characters ?? []).length,
      cardsOn: cardsByEntity(state, locationLibrary.get()).size,
      hasPlace: Boolean(currentLocation(state)),
      hasWeather: Boolean(state.world?.weather) || Object.keys(state.ui?.weatherPlan ?? {}).length > 0,
      hasOutfits: Object.values(state.world?.wardrobe ?? {}).some(entry => entry?.outfit),
      hasCalendar: Boolean(state.ui?.calendar && Object.keys(state.ui.calendar).length),
      auxMode: settings.aux?.mode ?? 'off',
    };
    const steps = setupSteps(facts);
    return { steps, progress: setupProgress(steps), off: Boolean(state.ui?.setupOff), remind: settings.setupReminder !== false, enabled: Boolean(settings.enabled) };
  }

  /** «Не напоминать в этом чате» (and back): kept with the chat, never part of the story. */
  const setupCallbacks = {
    onSetupOff: ({ off }) => {
      const next = structuredClone(state);
      next.ui ??= {};
      if (off) next.ui.setupOff = true; else delete next.ui.setupOff;
      return commit(next, true);
    },
  };

  /** The media library («Медиа → Плеер»): links to music and videos, kept in the settings; the player is media-dock.js. */
  function saveMedia(change) {
    settings.mediaLibrary = change(normalizeMedia(settings.mediaLibrary));
    context.saveSettingsDebounced();
    notify();
  }
  const mediaCallbacks = {
    /** The name of a pasted link as its service tells it ('' when it does not). */
    onMediaLookup: ({ url }) => lookupMediaTitle(url),
    onMediaAdd: ({ url, title, note, mood, pinned }) => {
      let made = null;
      saveMedia(library => { made = addMediaItem(library, { url, title, note, mood, pinned }); return made.library; });
      return { ...made.item, existed: made.existed };
    },
    onMediaUpdate: ({ id, patch }) => {
      saveMedia(library => updateMediaItem(library, id, patch ?? {}));
      if (mediaDock.current()?.id === id) { const fresh = normalizeMedia(settings.mediaLibrary).items.find(item => item.id === id); if (fresh && fresh.url !== mediaDock.current().url) mediaDock.play(fresh); }
    },
    onMediaRemove: ({ id }) => {
      if (mediaDock.current()?.id === id) mediaDock.stop();
      const cover = normalizeMedia(settings.mediaLibrary).items.find(item => item.id === id)?.image;
      saveMedia(library => removeMediaItem(library, id));
      if (cover) deleteWardrobeImage(SillyTavern.getContext(), cover).catch(() => {});
    },
    /** A cover of your own for the gallery view of the player. */
    onMediaSetImage: async ({ id, imageDataUrl }) => {
      const old = normalizeMedia(settings.mediaLibrary).items.find(item => item.id === id)?.image;
      const image = await uploadWardrobeImage(SillyTavern.getContext(), imageDataUrl, uniqueId('cover'), 'kulisy-media');
      saveMedia(library => updateMediaItem(library, id, { image }));
      if (old) deleteWardrobeImage(SillyTavern.getContext(), old).catch(() => {});
      return image;
    },
    onMediaClearImage: async ({ id }) => {
      const old = normalizeMedia(settings.mediaLibrary).items.find(item => item.id === id)?.image;
      saveMedia(library => updateMediaItem(library, id, { image: '' }));
      if (old) deleteWardrobeImage(SillyTavern.getContext(), old).catch(() => {});
    },
    onMediaPlay: ({ id }) => {
      const item = normalizeMedia(settings.mediaLibrary).items.find(entry => entry.id === id);
      if (!item) throw new Error('Такой ссылки уже нет.');
      const started = mediaDock.play(item);
      notify();
      return started;
    },
    onMediaStop: () => { mediaDock.stop(); notify(); },
  };

  // The tab «Плеер» of the scene drawer: the list to pick from (the page «Медиа → Плеер» adds and edits).
  let mediaQuery = '';
  mediaSection.now = () => mediaDock.current()?.id ?? '';
  // What suits the scene now (core/media-suggest.js): the weather and the time against the words of the links.
  let mediaDismissed = new Set();
  let mediaMoodKey = '';
  function mediaSuggestion(view) {
    try {
      const scene = sceneMoods({ weather: view?.weather?.kind ?? '', time: view?.time ?? '' });
      // a new mood of the scene: what was waved away before may be right now
      const key = scene.map(item => item.id).sort().join(',');
      if (key !== mediaMoodKey) { mediaMoodKey = key; mediaDismissed = new Set(); }
      const best = suggestMedia(normalizeMedia(settings.mediaLibrary), scene, { dismissed: [...mediaDismissed], playing: mediaDock.current()?.id ?? '' });
      return best ? { id: best.item.id, title: best.item.title, reason: best.mood.label } : null;
    } catch (error) { console.warn('[Kulisy] Media suggestion failed.', error); return null; }
  }
  mediaSection.suggest = mediaSuggestion;
  mediaSection.render = (container, view) => renderMediaPane(container, {
    suggestion: mediaSuggestion(view),
    onDismiss: id => { mediaDismissed.add(id); notify(); },
      library: normalizeMedia(settings.mediaLibrary),
      nowId: mediaDock.current()?.id ?? '',
      nowTitle: mediaDock.current()?.title ?? '',
      query: mediaQuery,
      onQuery: value => { mediaQuery = value; notify(); },
      onPlay: id => { try { mediaCallbacks.onMediaPlay({ id }); } catch (error) { globalThis.toastr?.error?.(error.message, 'Закулисье'); } },
      onStop: () => mediaCallbacks.onMediaStop(),
      onPin: id => { const item = normalizeMedia(settings.mediaLibrary).items.find(entry => entry.id === id); if (item) mediaCallbacks.onMediaUpdate({ id, patch: { pinned: !item.pinned } }); },
      onOpenPage: () => studio.show('player'),
    });

  const songsCallbacks = {
    onSongAdd: ({ title, artist, folderId, ...more }) => {
      let made = null;
      saveSongs(library => { made = addSong(library, { title, artist, folderId, aliases: more.aliases, keys: more.keys, mood: more.mood, sound: more.sound, lyrics: more.lyrics }); return made.library; });
      return made.song;
    },
    onSongUpdate: ({ id, patch }) => saveSongs(library => updateSong(library, id, patch)),
    onSongRemove: ({ ids }) => saveSongs(library => removeSongs(library, ids ?? [])),
    onSongFolderAdd: ({ name }) => {
      let made = null;
      saveSongs(library => { made = addSongFolder(library, name); return made.library; });
      return made.folder;
    },
    onSongFolderUpdate: ({ id, name, off }) => saveSongs(library => updateSongFolder(library, id, { ...(name !== undefined ? { name } : {}), ...(off !== undefined ? { off } : {}) })),
    onSongFolderRemove: ({ id }) => saveSongs(library => removeSongFolder(library, id)),
    /** { enabled, minWords, lookback, maxCharacters }: only what is given; the library clamps the numbers. */
    onSongsSettings: ({ enabled, minWords, lookback, maxCharacters }) => saveSongs(library => normalizeSongs({
      ...library,
      ...(enabled !== undefined ? { enabled: Boolean(enabled) } : {}),
      ...(minWords !== undefined ? { minWords } : {}),
      ...(lookback !== undefined ? { lookback } : {}),
      ...(maxCharacters !== undefined ? { maxCharacters } : {}),
    })),
    onSongsImport: ({ data }) => {
      let result = null;
      saveSongs(library => { result = importSongs(library, data); return result.library; });
      return { added: result.added, skipped: result.skipped };
    },
    /** What this chat does with a song: { op: 'pin' | 'unpin' | 'mute' | 'unmute', songId, mode, singerId }. */
    onSongChat: async ({ op, songId, mode, singerId }) => {
      if (op === 'favorite') {
        // a star on a song: it is kept at hand in the drawer (the library is shared by all chats)
        const found = normalizeSongs(settings.songLibrary).songs.find(song => song.id === songId);
        if (!found) return false;
        saveSongs(library => updateSong(library, songId, { favorite: !found.favorite }));
        return true;
      }
      const ids = normalizeSongs(settings.songLibrary).songs.map(song => song.id);
      let current = normalizeSongState(state.ui?.songs, { songIds: ids });
      if (op === 'pin') current = pinSong(current, songId, { mode, singerId });
      else if (op === 'unpin') current = unpinSong(current, songId);
      else if (op === 'mute') current = muteSong(current, songId);
      else if (op === 'unmute') current = unmuteSong(current, songId);
      else return false;
      const next = structuredClone(state);
      next.ui ??= {};
      if (current.playing.length || current.muted.length) next.ui.songs = current; else delete next.ui.songs;
      await commit(next, true);
      return true;
    },
  };

  function saveSongs(change) {
    settings.songLibrary = change(normalizeSongs(settings.songLibrary));
    context.saveSettingsDebounced();
    refreshPrompt();
    notify();
  }

  function saveNames(change) {
    settings.nameLibrary = change(normalizeNames(settings.nameLibrary));
    context.saveSettingsDebounced();
    refreshPrompt();
    notify();
  }

  /**
   * The wardrobe as the chronicler sees it: the cards and looks, and `closets` — entityId → { cardIds, lookIds } of the characters
   * whose library card has things tied to it (what they own: the AI changes their clothes from there).
   */
  function wardrobeFor(forState) {
    const base = wardrobeStore.get();
    const closets = closetsByEntity(forState, locationLibrary.get(), base, personalPieces);
    return Object.keys(closets).length ? { ...base, closets } : base;
  }

  /** How the model read the pair for the last factors of a line: shown in its «Факторы роста». */
  async function rememberAnalysis(lineId, analysis) {
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.analyses = { ...(next.ui.analyses ?? {}), [lineId]: { ...analysis, at: new Date().toISOString() } };
    await commit(next, true);
  }

  /** { name, gender } of a character for trope texts; gender is what was set in the dossier. */
  function personOf(id) {
    const entity = id ? state.entities[id] : null;
    return entity ? { name: entity.name, gender: state.ui?.genders?.[id] ?? '' } : {};
  }

  /** Character card(s) of the current chat (or every group member) plus the user persona. */
  function cardContext(ctx, maxCharacters = 9000) {
    const substitute = value => {
      const text = String(value ?? '').trim();
      if (!text) return '';
      try { return typeof ctx.substituteParams === 'function' ? ctx.substituteParams(text) : text; }
      catch { return text; }
    };
    let cards = [];
    if (ctx.groupId) {
      const group = (ctx.groups ?? []).find(item => String(item.id) === String(ctx.groupId));
      cards = (group?.members ?? []).map(avatar => (ctx.characters ?? []).find(character => character?.avatar === avatar)).filter(Boolean);
    } else if (ctx.characterId !== undefined && ctx.characterId !== null) {
      const card = ctx.characters?.[ctx.characterId];
      if (card) cards = [card];
    }
    const parts = [];
    const perCard = cards.length ? Math.floor((maxCharacters - 1200) / cards.length) : 0;
    for (const card of cards) {
      const fields = [card.description ?? card.data?.description, card.personality ?? card.data?.personality, card.scenario ?? card.data?.scenario, card.first_mes ?? card.data?.first_mes]
        .map(substitute).filter(Boolean).join('\n');
      if (!fields) continue;
      parts.push(`### Карточка «${card.name}»\n${fields.length > perCard ? `${fields.slice(0, perCard)}…` : fields}`);
    }
    const personaName = String(ctx.name1 ?? '').trim();
    const personaDescription = substitute(ctx.powerUserSettings?.persona_description).slice(0, 1000);
    if (personaName) parts.push(`### Персона пользователя «${personaName}»\n${personaDescription || '(без описания)'}`);
    return parts.join('\n\n');
  }

  async function analyzeWholeHistory({ onProgress = () => {} } = {}) {    const ctx = SillyTavern.getContext();
    const expectedChatId = ctx.getCurrentChatId();
    const expectedEpoch = chatEpoch;
    const messages = structuredClone(ctx.chat ?? []);
    const originalState = state;
    const originalFingerprint = historyFingerprint(messages);
    function assertCurrent() {
      const current = SillyTavern.getContext();
      if (expectedEpoch !== chatEpoch || current.getCurrentChatId() !== expectedChatId
        || state !== originalState || historyFingerprint(current.chat ?? []) !== originalFingerprint) {
        throw new Error('Чат или настройки отношений изменились во время анализа. Результат не сохранён; повторите запуск.');
      }
    }
    if (!messages.some(message => message?.mes?.trim())) throw new Error('В этом чате пока нет сообщений для анализа.');
    const batches = createHistoryBatches(messages, settings.analysisMaxCharacters);
    const maxBatches = 40;
    if (batches.length > maxBatches) throw new Error(`Чат слишком большой для безопасного анализа за один запуск: ${batches.length} пакетов. Максимум — ${maxBatches}.`);
    if (!batches.length) throw new Error('В чате нет сюжетных сообщений.');
    onProgress('Ищу персонажей в истории…');
    const knownEntities = Object.values(state.entities).map(entity => ({ id: entity.id, name: entity.name, aliases: entity.aliases ?? [] }));
    const { characters: discovered, knownAliases } = await discoverHistoryCharacters(routedContext(ctx, settings, 'discovery'), sampleHistory(messages, settings.analysisMaxCharacters * 2), settings, knownEntities, cardContext(ctx));
    assertCurrent();
    // Registry-aware dedup: never re-add persons the model or transliteration already knows.
    const registryKeys = new Set();
    for (const entity of Object.values(state.entities)) {
      for (const value of [entity.name, ...(entity.aliases ?? [])]) {
        for (const key of canonKeys(value)) registryKeys.add(key);
      }
    }
    const freshCharacters = discovered.filter(character => {
      const candidateKeys = [...canonKeys(character.name), ...character.aliases.flatMap(alias => [...canonKeys(alias)])];
      return !candidateKeys.some(key => registryKeys.has(key));
    });
    const aliasUpdates = [];
    for (const update of knownAliases) {
      const entity = state.entities[update.id];
      if (!entity) continue;
      const fresh = update.aliases.filter(alias => !namesMatch(alias, entity.name) && !(entity.aliases ?? []).some(existing => namesMatch(alias, existing)));
      if (!fresh.length) continue;
      const existingEntry = aliasUpdates.find(item => item.id === update.id);
      if (existingEntry) existingEntry.aliases = [...new Set([...existingEntry.aliases, ...fresh])];
      else aliasUpdates.push({ id: update.id, name: entity.name, aliases: [...fresh] });
    }
    const newNames = freshCharacters.length
      ? freshCharacters.map(character => `• ${character.name}${character.aliases.length ? ` (${character.aliases.join(', ')})` : ''}`).join('\n')
      : '';
    const aliasLines = aliasUpdates.length
      ? aliasUpdates.map(update => `• ${update.name} — уже в реестре; добавятся псевдонимы из чата: ${update.aliases.join(', ')}`).join('\n')
      : '';
    const names = newNames || aliasLines || 'Новых персонажей не найдено; будут использованы уже добавленные.';
    const accepted = await ctx.Popup.show.confirm(
      'Анализ истории чата',
      `${newNames ? `Новые персонажи в истории:\n${escapePopupText(newNames)}\n\n` : ''}${aliasLines ? `Уже известные (добавятся псевдонимы из чата):\n${escapePopupText(aliasLines)}\n\n` : ''}${!newNames && !aliasLines ? `${names}\n\n` : ''}Narrator добавлен не будет. Для истории потребуется ${batches.length} пакетных запросов к текущей модели. Прежние автоматические оценки будут заменены. Продолжить?`,
    );
    if (accepted !== ctx.POPUP_RESULT.AFFIRMATIVE) throw new Error('Анализ истории отменён пользователем.');
    assertCurrent();

    let next = rebuildWithoutAutomaticHistory(state);
    for (const update of aliasUpdates) {
      const entity = next.entities[update.id];
      if (!entity) continue;
      const merged = createEntity(entity.name, {
        id: entity.id, aliases: [...new Set([...(entity.aliases ?? []), ...update.aliases])],
        avatar: entity.avatar, sourceId: entity.sourceId,
      });
      next = applyOperation(next, createOperation('entity.upsert', merged, {
        id: uniqueId('history-alias'), reason: 'Псевдонимы из истории чата', timestamp: new Date().toISOString(),
      }));
    }
    for (const character of freshCharacters) {
      const entity = createEntity(character.name, { aliases: character.aliases });
      if (next.entities[entity.id]) continue;
      next = applyOperation(next, createOperation('entity.upsert', entity, {
        id: uniqueId('history-character'), reason: 'Персонаж найден в истории чата', timestamp: new Date().toISOString(),
      }));
    }
    if (Object.keys(next.entities).length < 2) throw new Error('Нужно как минимум два подтверждённых персонажа. Добавьте их вручную и повторите анализ.');
    const personaMatch = matchPersonaEntity(next);
    if (personaMatch && !next.ui?.personaId) {
      next.ui ??= {};
      next.ui.personaId = personaMatch.id;
    }
    const loreContext = cardLore(next, presentIds(next), 5000);
    assertCurrent();

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
      assertCurrent();
      onProgress(`Анализирую историю: пакет ${batchIndex + 1} из ${batches.length}…`);
      const result = await analyzeHistoryBatch(routedContext(ctx, settings, 'analysis'), next, batches[batchIndex], settings, loreContext);
      assertCurrent();
      // History analysis is started by the user explicitly, so persona lines are not asked one by one;
      // only the "no automatic character lines" setting applies.
      next = applyAnalysisResult(next, result, { transactionId: 'history-import' }, [], {
        linkedScales: settings.linkedScales !== false,
        allowNewPair: (subjectId, objectId) => settings.autoCharacterLines !== false || objectId === (next.ui?.personaId || ''),
      }).state;
    }
    assertCurrent();
    next.ui ??= {};
    if (!next.relationships[next.ui.activeRelationshipId]) next.ui.activeRelationshipId = Object.keys(next.relationships)[0] || '';
    next.ui.historyImport = { fingerprint: originalFingerprint, messageCount: messages.length, createdAt: new Date().toISOString() };
    onProgress('Сохраняю найденные отношения…');
    for (const message of SillyTavern.getContext().chat ?? []) {
      if (message.is_user || message.is_system) continue;
      message.extra ??= {};
      message.extra[MESSAGE_EXTRA_KEY] = { fingerprint: fingerprint(message.mes), operationIds: [], historyImported: true };
    }
    await commit(next, true);
    // The rebuild above drops what the chronicler had written (scene, time, place, who knows what) and the replies are marked as taken in:
    // read the last reply again so the scene is not left empty.
    const chatNow = SillyTavern.getContext().chat ?? [];
    let lastReply = -1;
    for (let index = chatNow.length - 1; index >= 0 && lastReply < 0; index -= 1) if (!chatNow[index]?.is_user && !chatNow[index]?.is_system && chatNow[index]?.mes?.trim()) lastReply = index;
    if (lastReply >= 0 && (settings.trackKnowledge !== false || settings.trackWorld !== false)) {
      onProgress('Записываю сцену, время и место по последнему ответу…');
      try { await processMessage(lastReply, true, SillyTavern.getContext().getCurrentChatId(), chatEpoch); }
      catch (error) { logEvent('warn', 'Сцена по последнему ответу после анализа истории не записана', error); }
    }
    onProgress(`Готово: обработано ${batches.length} пакетов истории.`);
  }

  function escapePopupText(value) {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function enqueueHistory(payload) {
    if (historyQueued) return Promise.reject(new Error('Анализ истории уже запущен. Дождитесь завершения.'));
    historyQueued = true;
    const expectedEpoch = chatEpoch;
    const job = analysisQueue.then(() => {
      if (expectedEpoch !== chatEpoch) throw new Error('Чат изменился до начала анализа. Повторите запуск.');
      return analyzeWholeHistory(payload);
    }).finally(() => { historyQueued = false; });
    analysisQueue = job.catch(() => {});
    return job;
  }

  function tavernPersonas() {
    const context = SillyTavern.getContext();
    const personas = context.powerUserSettings?.personas ?? {};
    const chatPersonaAvatar = context.chatMetadata?.persona ?? '';
    return Object.entries(personas)
      .map(([avatarId, name]) => ({ avatarId, name: String(name || '').trim() || avatarId }))
      .filter(persona => persona.name)
      .sort((left, right) => left.name.localeCompare(right.name, 'ru-RU'))
      .map(persona => ({ ...persona, lockedToChat: persona.avatarId === chatPersonaAvatar }));
  }

  /** SillyTavern avatar id of the persona bound in Kulisy (its entity's source, or the same name). */
  function boundPersonaAvatar() {
    const entity = state.ui?.personaId ? state.entities[state.ui.personaId] : null;
    if (!entity) return '';
    const personas = SillyTavern.getContext().powerUserSettings?.personas ?? {};
    if (entity.sourceId && personas[entity.sourceId]) return entity.sourceId;
    const name = entity.name.toLocaleLowerCase('ru-RU');
    return Object.entries(personas).find(([, value]) => String(value ?? '').trim().toLocaleLowerCase('ru-RU') === name)?.[0] ?? '';
  }

  /** The card of the persona of this chat: by her SillyTavern persona, else by her name. */
  function personaCardNow() {
    const entity = state.ui?.personaId ? state.entities[state.ui.personaId] : null;
    // the persona switched on in the world of this chat comes first; the cards of other worlds do not come by themselves
    const worldId = chatBoundWorld();
    const library = locationLibrary.get();
    const active = activePersona(library, worldId);
    const worn = personaApi.current();
    // unless the tavern wears somebody else (the user kept the earlier persona of an old chat): then the card of the worn one
    if (active && (!worn || active.avatar === worn)) return active;
    const wornCard = worn ? (library.characters ?? []).find(card => card.persona && card.avatar === worn && cardFitsWorld(card, worldId)) ?? (library.characters ?? []).find(card => card.persona && card.avatar === worn) : null;
    if (wornCard) return wornCard;
    return findPersonaCard((library.characters ?? []).filter(card => cardFitsWorld(card, worldId)), { id: state.ui?.personaCard, avatar: boundPersonaAvatar(), names: entity ? [entity.name, ...(entity.aliases ?? [])] : [] });
  }

  /** The personas of the world of the open chat, for the window shown when a chat opens (null: a chat of no world). */
  async function worldPersonas() {
    await encyclopedia.load();
    const worldId = chatBoundWorld();
    if (!worldId) return null;
    return {
      worldName: encyclopedia.data.worlds.find(world => world.id === worldId)?.name ?? '',
      personas: cardsOfWorld(locationLibrary.get(), worldId, true).map(card => ({
        name: card.name, on: Boolean(card.active),
        image: card.image ? imageUrl(card.image) : card.avatar ? `User Avatars/${encodeURIComponent(card.avatar)}` : '',
      })),
    };
  }

  /** The personas of the tavern that have no card yet get one, in the Archive. */
  function adoptTavernPersonas() {
    try {
      if (!settings.enabled) return;
      const next = adoptPersonas(locationLibrary.get(), SillyTavern.getContext().powerUserSettings?.personas);
      if (next) { locationLibrary.set(next); notify(); }
    } catch (error) { logEvent('warn', 'Персоны таверны не получили карточки', error); }
  }

  const archiveDeps = {
    library: locationLibrary,
    get encyclopedia() { return encyclopedia; },
    settings: () => settings,
    save: () => context.saveSettingsDebounced(),
    show: async (title, text) => { await SillyTavern.getContext().Popup.show.text(title, escapeHtml(text).replace(/\n/g, '<br>')); },
    get wipe() { return cardWipe; },
    removeCards: ids => libraryCallbacks.onWorldCardsRemove({ cardIds: ids, auto: true }),
    currentPersona: () => personaApi.current(),
    forgetImages: paths => encyclopediaCallbacks.onEncyclopediaForgetImages({ paths }),
  };
  let archiveBusy = false;
  async function lookAtArchive() {
    if (archiveBusy || !settings.enabled) return;
    archiveBusy = true;
    try {
      await personaApi.ready();
      const done = await runArchive(archiveDeps);
      if (done.removed) notify();
    } catch (error) { logEvent('warn', 'Чистка Архива не прошла', error); }
    finally { archiveBusy = false; }
  }

  /** The world tied to the narrator of the open chat ('' = none, or the encyclopedia is not read yet). */
  /** A chat that has only just begun and knows no date yet gets one drawn at random, once. */
  async function startNewStory() {
    try {
      const ctx = SillyTavern.getContext();
      const chatId = ctx.getCurrentChatId();
      if (!settings.enabled || !settings.randomStart || settings.trackWorld === false || !chatId) return;
      if (!ctx.chat?.length || ctx.chat.length > 1 || state.ui?.randomStartDone) return;
      const clock = state.world?.clock ?? {};
      if (clock.day || clock.time || calendarOf().anchor) return;
      const start = randomStart(calendarOf(), { year: storyYear() });
      await commit({ ...state, ui: { ...(state.ui ?? {}), randomStartDone: true } }, true);
      if (SillyTavern.getContext().getCurrentChatId() !== chatId) return;
      await calendarCallbacks.onCalendarSetToday(start);
      refreshPrompt();
      notify();
    } catch (error) {
      logEvent('warn', 'Новый чат не получил случайную дату', error);
    }
  }

  /** The year to open the date picker on: of today in the story, else «Сейчас N год» of the world's passport, else the default. */
  function storyYear() {
    const calendar = calendarOf();
    const clock = clockOf(calendar);
    const today = dateOfDay(calendar, state.world?.clock?.day ?? 0);
    if (today) return clock.yearOf(today);
    try {
      const id = chatBoundWorld();
      const world = encyclopedia?.data?.worlds.find(item => (id ? item.id === id : item.name === calendar.system?.name));
      const year = Number(/[Сс]ейчас (\d{1,4}) год/u.exec(JSON.stringify(world?.passport ?? ''))?.[1]);
      if (year) return year;
    } catch (error) { logEvent('warn', 'Год мира не прочитался', error); }
    return clock.custom ? 1 : new Date().getFullYear();
  }

  /** What the drawer needs to pick or draw a date; it works before any date is set. */
  function datePickView() {
    try {
      const calendar = calendarOf();
      const clock = clockOf(calendar);
      const todayIso = dateOfDay(calendar, state.world?.clock?.day ?? 0) || '';
      return {
        todayIso, year: storyYear(), months: clock.monthNames,
        monthOf: iso => monthView(calendar, iso, { today: todayIso }),
        random: year => randomStart(calendar, { year }),
      };
    } catch (error) {
      logEvent('warn', 'Выбор даты не собрался', error);
      return null;
    }
  }

  function chatBoundWorld() {
    try {
      const narrator = currentNarrator().avatar;
      return (narrator && encyclopedia?.data?.worlds.find(world => worldNarrator(world) === narrator)?.id) || '';
    } catch { return ''; }
  }

  let asking = '';
  const decided = new Map(); // chat|card → 'new' (the persona of the world) or 'old' (the user kept the earlier one)
  /**
   * Entering the chat of a world: its characters who are already in the chat get their cards, and SillyTavern is switched to the persona
   * switched on in the world (a persona of the tavern is made for the card when it has none). A chat written under another persona is
   * asked about first.
   */
  async function enterWorld() {
    if (!settings.enabled) return;
    const worldId = chatBoundWorld();
    if (!worldId) return;
    const linked = autoLinkWorldCards(state, locationLibrary.get(), worldId);
    if (linked.state !== state) {
      await commit(linked.state, true);
      const names = linked.linked.map(item => locationLibrary.get().characters.find(found => found.id === item.cardId)?.name).filter(Boolean);
      if (names.length) globalThis.toastr?.info?.(`Персонажи мира включены в чате: ${names.join(', ')}`, 'Закулисье');
      for (const skip of linked.skipped) globalThis.toastr?.warning?.(`Карточка «${skip.name}» не включилась: ${skip.why}`, 'Закулисье');
      refreshPrompt();
      notify();
    }
    await useWorldCalendar(worldId);
    await wearWorldPersona();
  }

  /** SillyTavern is switched to the persona switched on in the world of the open chat. Touches no data of the chat. */
  async function wearWorldPersona() {
    if (!settings.enabled) return;
    const worldId = chatBoundWorld();
    if (!worldId) return;
    const card = activePersona(locationLibrary.get(), worldId);
    const ctx = SillyTavern.getContext();
    if (!card || ctx.groupId || !ctx.chatId) return;
    await personaApi.ready();
    const known = ctx.powerUserSettings?.personas ?? {};
    let avatar = card.avatar && known[card.avatar] ? card.avatar : '';
    if (!avatar) {
      avatar = await personaApi.create({ name: card.name, image: card.image ? imageUrl(card.image) : '' });
      locationLibrary.set(updateLibraryCharacter(locationLibrary.get(), card.id, { avatar }));
    }
    if (personaApi.current() === avatar) return;
    const key = `${ctx.chatId}|${card.id}`;
    if (asking === key || decided.get(key) === 'old') return;
    // The tavern is still putting the chat in place when the chat changes: look at the chat once more a moment later, so a question is never about the chat that was just left.
    await new Promise(resolve => setTimeout(resolve, 400));
    const now = SillyTavern.getContext();
    if (now.chatId !== ctx.chatId || now.groupId || personaApi.current() === avatar) return;
    const earlier = personaAvatarsInChat(now.chat).filter(item => item !== avatar && known[item]);
    // A chat that is only begun (a post or two of her own) is not worth a question: the persona of the world simply takes it.
    const written = (now.chat ?? []).filter(message => message?.is_user && !message.is_system).length;
    if (earlier.length && written >= 3 && decided.get(key) !== 'new') {
      asking = key;
      const old = earlier.at(-1);
      const take = await ctx.Popup.show.confirm('Другая персона', `Этот чат вёлся за «${escapeHtml(String(known[old]))}», а в мире включена «${escapeHtml(card.name)}». Продолжить за «${escapeHtml(card.name)}»? «Нет» вернёт прежнюю.`);
      asking = '';
      if (SillyTavern.getContext().chatId !== ctx.chatId) return;
      decided.set(key, take === ctx.POPUP_RESULT.AFFIRMATIVE ? 'new' : 'old');
      if (take !== ctx.POPUP_RESULT.AFFIRMATIVE) { await personaApi.wear(old); return; }
    }
    await personaApi.wear(avatar);
    notify();
  }
  let entering = Promise.resolve(); // one at a time: two at once would make two personas for one card
  const queued = task => (entering = entering.then(task).catch(error => logEvent('warn', 'Персона и карточки мира не включились', error)));
  const enterWorldSafely = () => queued(enterWorld);
  const wearWorldPersonaSafely = () => queued(wearWorldPersona);

  /**
   * The secret records of the persona's card become secrets of the scene (events «own», with the record's id), kept in step with the card:
   * a new record is added, a changed one updated, one switched off, made ordinary or deleted is taken away. Known to her and to whom the record names.
   */
  let personaSecretsKey = '';
  async function syncPersonaSecrets() {
    try {
      const card = personaCardNow();
      const personaId = state.ui?.personaId;
      if (!card || !personaId || !state.entities[personaId]) return;
      const wanted = (card.records ?? []).filter(record => record.secret && !record.off && String(record.text ?? '').trim());
      const entityOfCard = new Map([...cardOfEntity()].map(([entityId, cardId]) => [cardId, entityId]));
      // known to her, to those the record names as knowing and to those it is about (the same people the persona's prompt names: «known only to about + knows»)
      const knowersOf = record => [...new Set([personaId, ...(record.knows ?? []).map(name => resolveEntityId(state, name)), ...(record.knowsIds ?? []).map(id => entityOfCard.get(id)), ...(record.about ?? []).map(name => resolveEntityId(state, name)), ...(record.aboutIds ?? []).map(id => entityOfCard.get(id))].filter(id => id && state.entities[id]))];
      const key = JSON.stringify([personaId, wanted.map(record => [record.id, record.text, record.condition, knowersOf(record)]), (state.knowledge?.events ?? []).filter(event => event.personaRecord).map(event => event.id)]);
      if (key === personaSecretsKey) return;
      const events = state.knowledge?.events ?? [];
      const stamp = { transactionId: uniqueId('manual'), reason: 'Секреты карточки персоны', timestamp: new Date().toISOString() };
      const operations = [];
      for (const record of wanted) {
        const text = String(record.text).replace(/\s+/g, ' ').trim();
        const label = text.length > 100 ? `${text.slice(0, 97)}…` : text;
        const existing = events.find(event => event.personaRecord === record.id);
        if (!existing) {
          operations.push(createOperation('event.add', { item: { id: uniqueId('event'), text: label, witnessIds: knowersOf(record), secret: true, own: true, detail: record.text, ...(record.condition ? { condition: record.condition } : {}), personaRecord: record.id, createdAt: new Date().toISOString() } }, stamp));
        } else if (existing.detail !== String(record.text).trim() || (existing.condition ?? '') !== (record.condition ?? '') || existing.text !== label) {
          operations.push(createOperation('event.update', { eventId: existing.id, changes: { text: label, detail: record.text, condition: record.condition ?? '' } }, stamp));
        }
      }
      for (const event of events) {
        if (event.personaRecord && !wanted.some(record => record.id === event.personaRecord)) operations.push(createOperation('event.remove', { eventId: event.id }, stamp));
      }
      personaSecretsKey = key;
      if (!operations.length) return;
      await commit(applyOperations(state, operations), true);
      personaSecretsKey = '';
    } catch (error) {
      logEvent('warn', 'Секреты карточки персоны не перенеслись в сцену', error);
    }
  }

  /** Which library card each character of this chat has: the attached ones, and the persona's own. */
  function cardOfEntity() {
    const map = new Map([...cardsByEntity(state, locationLibrary.get())].map(([entityId, card]) => [entityId, card.id]));
    const persona = personaCardNow();
    if (persona && state.ui?.personaId) map.set(state.ui.personaId, persona.id);
    return map;
  }

  /** The cards of everyone on stage; the persona is always there. */
  function presentCardIdsNow() {
    const map = cardOfEntity();
    const ids = presentIds(state).map(id => map.get(id)).filter(Boolean);
    const persona = personaCardNow();
    if (persona) ids.push(persona.id);
    return [...new Set(ids)];
  }

  /**
   * The records of this chat → the library (see onBondsMigrate). Only on the button: nothing moves by itself.
   */
  async function moveChatToBonds({ types }) {
    const map = cardOfEntity();
    let lib = locationLibrary.get();
    let next = structuredClone(state);
    next.ui ??= {};
    const markOf = (cardIds, text) => `${[...cardIds].sort().join('|')}#${String(text ?? '').trim().toLocaleLowerCase('ru-RU')}`;
    const have = new Set((lib.bonds ?? []).map(bond => markOf(bond.cardIds, bond.text)));
    const put = (kind, cardIds, item, off) => {
      const mark = markOf(cardIds, item.text);
      if (!have.has(mark)) {
        lib = addBond(lib, { type: kind, text: item.text, cardIds, off, intensity: item.intensity, pinned: item.pinned === true }).library;
        have.add(mark);
      }
    };
    let moved = 0;
    let skipped = 0;
    // a chat's memories are milestones among its events now (core/milestones.js): only tensions and headcanons move
    for (const [kind, collection] of [['tension', 'tensions']]) {
      if (!types.includes(kind)) continue;
      for (const item of collectRecords(state, collection)) {
        const cardIds = item.participantIds.map(id => map.get(id));
        if (!cardIds.length || cardIds.some(id => !id)) { skipped += 1; continue; }
        try {
          put(kind, cardIds, item, item.disabled === true);
          next = applyOperation(next, createOperation(`${kind}.remove`, { shared: !item.relationshipId, relationshipId: item.relationshipId ?? undefined, itemId: item.id }, { transactionId: uniqueId('manual'), reason: 'Перенос записи в библиотеку', timestamp: new Date().toISOString() }));
          moved += 1;
        } catch { skipped += 1; }
      }
    }
    if (types.includes('headcanon')) {
      next.ui ??= {};
      for (const [key, entry] of Object.entries(state.ui?.headcanons ?? {})) {
        const items = entry.items ?? [];
        if (!items.length) continue;
        const cardIds = headcanonPairIds(key).map(id => map.get(id));
        if (cardIds.some(id => !id)) { skipped += items.length; continue; }
        const kept = [];
        for (const item of items) {
          try { put('headcanon', cardIds, item, item.enabled === false); moved += 1; } catch { kept.push(item); skipped += 1; }
        }
        const target = next.ui.headcanons[key];
        target.items = kept;
        if (!kept.length && typeof target.auto !== 'boolean') delete next.ui.headcanons[key];
      }
    }
    if (!moved) return { moved, skipped };
    locationLibrary.set(lib);
    await commit(next, true);
    return { moved, skipped };
  }

  /** What this chat holds that can move to the library, by type: { headcanon, tension }, each { ready, skipped }. */
  function bondsChatInfo() {
    const map = cardOfEntity();
    const info = { headcanon: { ready: 0, skipped: 0 }, tension: { ready: 0, skipped: 0 } };
    for (const [key, entry] of Object.entries(state.ui?.headcanons ?? {})) {
      const count = (entry.items ?? []).length;
      if (!count) continue;
      if (headcanonPairIds(key).every(id => map.has(id))) info.headcanon.ready += count; else info.headcanon.skipped += count;
    }
    for (const [type, kind] of [['tension', 'tensions']]) {
      for (const item of collectRecords(state, kind)) {
        if (item.participantIds.length && item.participantIds.every(id => map.has(id))) info[type].ready += 1; else info[type].skipped += 1;
      }
    }
    return info;
  }

  /** What the persona of this chat has in her description in SillyTavern (it goes to the model on its own, next to the card). */
  function tavernPersonaDescription() {
    try {
      const ps = SillyTavern.getContext().powerUserSettings;
      const avatar = personaAvatarForChat();
      return String(ps?.persona_descriptions?.[avatar]?.description || ps?.persona_description || '').trim();
    } catch { return ''; }
  }

  /** Cards of personas that an earlier version kept in the settings move into the library (folder «Персоны»), once. */
  function movePersonaCardsToLibrary() {
    try {
      const stored = normalizePersonaCards(settings.personaCards);
      if (!stored.cards.length) return;
      let lib = locationLibrary.get();
      for (const fields of migratePersonaCards(stored.cards)) {
        try { lib = addLibraryCharacter(lib, { ...fields, persona: true }).library; }
        catch (error) { logEvent('warn', `Карточка персоны «${fields.name}» не перенесена в библиотеку`, error); }
      }
      locationLibrary.set(lib);
      settings.personaCards = { ...stored, cards: [] };
      context.saveSettingsDebounced();
    } catch (error) { logEvent('warn', 'Карточки персон не перенесены в библиотеку', error); }
  }

  /** The cards of «Бонтен» came from notes whose «Публичная информация», «Навыки» and «Биография» were blank, so they never got them: once. */
  /** Once: the ties chosen before they became mutual get their answering plate. */
  function answerOldBonds() {
    try {
      if (settings.bondsAnswered) return;
      const library = locationLibrary.get();
      if (!library?.characters?.length) return;
      const next = library.characters.reduce((done, card) => answerLinks(done, card.id), library);
      if (next !== library) locationLibrary.set(next);
      settings.bondsAnswered = true;
      context.saveSettingsDebounced();
    } catch (error) { logEvent('warn', 'Ответные плашки отношений не добавлены', error); }
  }

  function addBontenSections() {
    try {
      if (settings.bontenSections) return;
      const library = locationLibrary.get();
      const folders = new Map((library?.folders ?? []).map(folder => [folder.id, folder]));
      const inBonten = id => { for (let folder = folders.get(id), depth = 0; folder && depth < 20; folder = folders.get(folder.parentId), depth++) if (/бонтен/i.test(folder.name)) return true; return false; };
      const mine = (library?.characters ?? []).filter(card => !card.persona && inBonten(card.folderId));
      if (!mine.length) return;
      let count = 0;
      const characters = library.characters.map(card => {
        if (!mine.includes(card)) return card;
        const sections = withMissingSections(card.sections);
        if (sections.length === card.sections.length) return card;
        count++;
        return { ...card, sections };
      });
      if (count) locationLibrary.set({ ...library, characters });
      settings.bontenSections = true;
      context.saveSettingsDebounced();
      if (count) logEvent('info', `Карточкам Бонтена добавлены пустые разделы: ${count}`);
    } catch (error) { logEvent('warn', 'Разделы карточек Бонтена не добавлены', error); }
  }

  /** Descriptions written before «не видно» was forbidden lose those remarks: once. */
  function cleanUnseenDescriptions() {
    try {
      if (settings.unseenCleaned) return;
      const wardrobe = wardrobeStore.get();
      let count = 0;
      const cards = wardrobe.cards.map(card => {
        const description = dropUnseenRemarks(card.description);
        if (description === String(card.description ?? '').trim()) return card;
        count++;
        return { ...card, description };
      });
      if (count) wardrobeStore.set({ ...wardrobe, cards });
      settings.unseenCleaned = true;
      context.saveSettingsDebounced();
      if (count) logEvent('info', `Из описаний гардероба убрано «не видно»: ${count}`);
    } catch (error) { logEvent('warn', 'Описания гардероба не почищены', error); }
  }

  /** The things of the old library «Вещи» become wardrobe cards (section «Предметы»): once, a new thing of the library later too; the old records stay. */
  function moveItemsToWardrobe() {
    try {
      const library = locationLibrary.get();
      if (!(library?.items ?? []).length) return;
      const moved = itemsToCards(wardrobeStore.get(), library, settings.itemsInWardrobe ?? []);
      if (!moved.moved.length) {
        // taken earlier, the old records still lie in the library: they go now
        const taken = new Set((settings.itemsInWardrobe ?? []).map(String));
        if ((library.items ?? []).some(item => taken.has(String(item.id)))) locationLibrary.set({ ...library, items: library.items.filter(item => !taken.has(String(item.id))) });
        return;
      }
      wardrobeStore.set(moved.wardrobe);
      settings.itemsInWardrobe = [...(settings.itemsInWardrobe ?? []), ...moved.moved];
      // the old records go: the things live as cards of «Предметы» now (their pictures are carried there by the folder tidy below)
      const gone = new Set(settings.itemsInWardrobe.map(String));
      locationLibrary.set({ ...library, items: (library.items ?? []).filter(item => !gone.has(String(item.id))) });
      context.saveSettingsDebounced();
      // the pictures lie in the old «Вещи» folder: after the check that may be running, tidy them into the sections
      Promise.resolve(inboxChecking).catch(() => {}).finally(() => { try { refreshInbox(); } catch { /* the next focus will do it */ } });
      logEvent('info', `Вещи из библиотеки стали карточками гардероба: ${moved.moved.length}`);
    } catch (error) { logEvent('warn', 'Вещи библиотеки не перенесены в гардероб', error); }
  }

  /** Once: the English nicknames and the signs in the nicknames of the cards go (the button «Почистить клички» does the same on demand). */
  function tidyAliasesOnce() {
    try {
      if (settings.aliasesTidied) return;
      const done = stripLatinAliases(locationLibrary.get());
      if (done.aliases) locationLibrary.set(done.library);
      settings.aliasesTidied = true;
      context.saveSettingsDebounced();
    } catch (error) { logEvent('warn', 'Клички карточек не почищены', error); }
  }

  /** The persona's hidden character: only for the factor analysis, never for the narrator or the analyzer. */
  function personaPrivateText() {
    const own = privateText(personaCardNow());
    if (own) return own;
    const avatar = boundPersonaAvatar();
    return avatar ? String(settings.personaPrivate?.[avatar] ?? '') : '';
  }

  /** Once: the hidden characters an earlier version kept in the settings move into the «Скрытый характер» section of the persona cards. */
  function movePersonaPrivateToCards() {
    try {
      const stored = settings.personaPrivate ?? {};
      if (!Object.keys(stored).length) return;
      let lib = locationLibrary.get();
      let changed = false;
      for (const card of lib.characters.filter(item => item.persona && item.avatar && stored[item.avatar])) {
        if (!privateText(card)) {
          const sections = card.sections.map(section => ({ ...section }));
          const hidden = sections.find(section => section.kind === 'private');
          if (hidden) hidden.text = String(stored[card.avatar]).trim(); else sections.push({ kind: 'private', title: 'Скрытый характер', text: String(stored[card.avatar]).trim() });
          lib = updateLibraryCharacter(lib, card.id, { sections });
        }
        delete stored[card.avatar];
        changed = true;
      }
      if (changed) { locationLibrary.set(lib); settings.personaPrivate = { ...stored }; context.saveSettingsDebounced(); }
    } catch (error) { logEvent('warn', 'Скрытый характер персоны не перенесён в карточку', error); }
  }

  /** The hidden character as the generator gets it, when the persona is one of these characters. */
  function privateFor(ids) {
    const personaId = state.ui?.personaId;
    const text = personaPrivateText().trim();
    return personaId && text && ids.includes(personaId) ? { name: state.entities[personaId]?.name ?? '', text } : null;
  }

  function personaAvatarForChat() {
    const context = SillyTavern.getContext();
    const chatAvatar = context.chatMetadata?.persona ?? '';
    if (chatAvatar && context.powerUserSettings?.personas?.[chatAvatar]) return chatAvatar;
    return context.powerUserSettings?.default_persona ?? '';
  }

  function matchPersonaEntity(targetState) {
    const context = SillyTavern.getContext();
    const avatar = personaAvatarForChat();
    const personaName = String((avatar && context.powerUserSettings?.personas?.[avatar]) || context.name1 || '').trim();
    if (!personaName) return null;
    const normalized = personaName.toLocaleLowerCase('ru-RU');
    return Object.values(targetState.entities).find(entity =>
      entity.name.toLocaleLowerCase('ru-RU') === normalized
      || (entity.aliases ?? []).some(alias => alias.toLocaleLowerCase('ru-RU') === normalized)) ?? null;
  }

  async function autoBindPersona(targetState, immediate = true) {
    const current = targetState.ui?.personaId;
    if (current && targetState.entities[current]) return targetState;
    const match = matchPersonaEntity(targetState);
    if (!match) return targetState;
    const next = structuredClone(targetState);
    next.ui ??= {};
    next.ui.personaId = match.id;
    await commit(next, immediate);
    return next;
  }

  let personaSyncing = false;
  /**
   * The persona you wear in SillyTavern IS the persona of this chat: no choosing, no «Привязать». Runs when a chat opens and when the persona
   * is switched. Her card follows by itself (found by her avatar); a card picked by hand before is let go.
   */
  async function syncPersonaFromTavern() {
    // not before the new chat is loaded: CHAT_CHANGED calls this again
    if (personaSyncing || !settings.enabled || !storage.current()) return;
    personaSyncing = true;
    const epoch = chatEpoch;
    try {
      await personaApi.ready();
      const avatar = personaApi.current();
      const known = SillyTavern.getContext().powerUserSettings?.personas ?? {};
      if (!avatar || !String(known[avatar] ?? '').trim()) return;
      // Persons of SillyTavern worn before (their entity was made from a persona avatar) are marked once, whatever happened in older chats.
      const marks = new Set(state.ui?.formerPersonas ?? []);
      for (const entity of Object.values(state.entities ?? {})) {
        if (entity.id !== state.ui?.personaId && entity.sourceId && entity.sourceId !== avatar && String(known[entity.sourceId] ?? '').trim()) marks.add(entity.id);
      }
      if (marks.size !== (state.ui?.formerPersonas ?? []).length) {
        const marked = structuredClone(state);
        marked.ui ??= {};
        marked.ui.formerPersonas = [...marks];
        await commit(marked, true);
      }
      if (epoch !== chatEpoch) return;
      if (boundPersonaAvatar() === avatar && !state.ui?.personaCard) {
        // a chat where the persona worn before was left standing on stage
        const cleared = takeFormerOffStage(state);
        if (cleared !== state) await commit(cleared, true);
        return;
      }
      // A world says who the persona of its chat is: a persona switched off there never becomes one, even for a moment.
      try { await encyclopedia.load(); } catch (error) { logEvent('warn', 'Энциклопедия не прочитана: персона мира не проверена', error); }
      if (epoch !== chatEpoch) return;
      const ctx = SillyTavern.getContext();
      const worldId = ctx.groupId ? '' : chatBoundWorld();
      const active = worldId ? activePersona(locationLibrary.get(), worldId) : null;
      if (wornPersonaIsForeign(active, avatar, String(known[avatar]).trim(), ctx.chat)) return; // wearWorldPersona puts the right one on
      await setTavernPersona({ avatarId: avatar });
    } catch (error) {
      logEvent('warn', 'Персона чата не подхватилась из таверны', error);
    } finally {
      personaSyncing = false;
    }
  }

  async function setTavernPersona({ avatarId }) {
    const context = SillyTavern.getContext();
    const personas = context.powerUserSettings?.personas ?? {};
    if (avatarId && !personas[avatarId]) throw new Error('Персона не найдена в списке персон SillyTavern.');
    let next = state;
    const former = state.ui?.personaId || '';
    let personaName = '';
    if (avatarId) {
      personaName = String(personas[avatarId] || '').trim();
      if (!personaName) throw new Error('У этой персоны не задано имя.');
      const normalized = personaName.toLocaleLowerCase('ru-RU');
      const existing = Object.values(next.entities).find(entity =>
        entity.name.toLocaleLowerCase('ru-RU') === normalized
        || (entity.aliases ?? []).some(alias => alias.toLocaleLowerCase('ru-RU') === normalized));
      if (!existing) {
        const entity = createEntity(personaName, { sourceId: avatarId });
        next = applyOperation(next, createOperation('entity.upsert', entity, {
          id: uniqueId('persona-entity'), reason: 'Персона SillyTavern', timestamp: new Date().toISOString(),
        }));
        next.ui ??= {};
        next.ui.personaId = entity.id;
      } else {
        next = structuredClone(next);
        next.ui ??= {};
        next.ui.personaId = existing.id;
      }
      if (next.ui) delete next.ui.personaCard;
    } else {
      next = structuredClone(next);
      next.ui ??= {};
      next.ui.personaId = '';
    }
    next = takeFormerOffStage(retireFormerPersona(next, former));
    await commit(next, true);
  }

  /**
   * The personas worn before: one that never took part leaves the chat, one with a history leaves the scene (see
   * releaseFormerPersonas). → the same state when nothing changes.
   */
  function takeFormerOffStage(given) {
    let source = given;
    const chat = SillyTavern.getContext().chat;
    const empty = (source.ui?.formerPersonas ?? []).filter(id => id !== source.ui?.personaId && source.entities?.[id] && !formerHasHistory(source, id, chat));
    for (const id of empty) source = removeEmptyPersona(source, id);
    if (empty.length) {
      source = structuredClone(source);
      for (const key of ['formerPersonas', 'formerOff']) {
        const left = (source.ui?.[key] ?? []).filter(id => !empty.includes(id));
        if (left.length) source.ui[key] = left; else delete source.ui?.[key];
      }
    }
    const present = presentIds(source);
    const released = releaseFormerPersonas(source.ui, present, (chat?.length ?? 0) - 1);
    if (!released) return source;
    const next = released.presentIds.length === present.length ? structuredClone(source)
      : applyOperation(source, createOperation('scene.set', { presentIds: released.presentIds }, { transactionId: uniqueId('persona-off'), reason: 'Прежняя персона ушла из сцены', timestamp: new Date().toISOString() }));
    return { ...next, ui: released.ui };
  }

  /**
   * The persona was switched: the one worn before stays in the chat as an ordinary character, which looked like a phantom hero (and kept her card).
   * With no lines, no scenes and no events she is removed (a clean sheet); with a history she stays, marked «прежняя персона» so she can be removed by hand.
   */
  function retireFormerPersona(source, formerId) {
    const nowId = source.ui?.personaId || '';
    const marks = new Set((source.ui?.formerPersonas ?? []).filter(id => id !== nowId && source.entities?.[id]));
    if (!formerId || formerId === nowId || !source.entities?.[formerId]) {
      let result = source;
      if (marks.size !== (source.ui?.formerPersonas ?? []).length) { result = structuredClone(source); result.ui ??= {}; if (marks.size) result.ui.formerPersonas = [...marks]; else delete result.ui.formerPersonas; }
      return result;
    }
    if (!formerHasHistory(source, formerId, SillyTavern.getContext().chat)) {
      const clean = structuredClone(removeEmptyPersona(source, formerId));
      clean.ui ??= {};
      if (marks.size) clean.ui.formerPersonas = [...marks]; else delete clean.ui.formerPersonas;
      return clean;
    }
    const marked = structuredClone(source);
    marked.ui ??= {};
    marked.ui.formerPersonas = [...marks, formerId];
    return marked;
  }

  /** A persona that never took part leaves the chat whole: herself and the secrets of her card. */
  function removeEmptyPersona(source, id) {
    const stamp = { transactionId: uniqueId('persona-swap'), reason: 'Прежняя персона без истории', timestamp: new Date().toISOString() };
    const secrets = (source.knowledge?.events ?? []).filter(event => event.personaRecord && (event.witnessIds ?? []).includes(id));
    return applyOperations(source, [
      ...secrets.map(event => createOperation('event.remove', { eventId: event.id }, stamp)),
      createOperation('entity.remove', { entityId: id }, stamp),
    ]);
  }

  /** A hand edit of knowledge: journaled without a message, so swipes and re-checks leave it alone. */
  async function manualKnowledge(type, payload, reason) {
    await commit(applyOperation(state, createOperation(type, payload, {
      transactionId: uniqueId('manual'), reason, timestamp: new Date().toISOString(),
    })), true);
  }

  /**
   * The cast set by hand. The mark outweighs the reading of every post that is already in the chat, so a
   * chronicler that answers late does not undo it. `touched`: [id, present] pressed even if nothing changed.
   */
  async function setSceneByHand(payload, reason, touched = null) {
    const before = presentIds(state);
    const next = applyOperation(state, createOperation('scene.set', payload, {
      transactionId: uniqueId('manual'), reason, timestamp: new Date().toISOString(),
    }));
    const at = (SillyTavern.getContext().chat?.length ?? 0) - 1;
    const ui = withHandMarks(next.ui, before, presentIds(next), at);
    if (touched) ui.sceneHand = { ...ui.sceneHand, [touched[0]]: { present: touched[1], at } };
    await commit({ ...next, ui }, true);
  }

  function requireCharacter(id) {
    if (!state.entities[id]) throw new Error('Персонаж не найден.');
  }

  function requireEvent(id) {
    const event = (state.knowledge?.events ?? []).find(item => item.id === id);
    if (!event) throw new Error('Событие не найдено.');
    return event;
  }

  /**
   * Leaks the chronicler flagged on replies, still open: the character still cannot
   * know the event (nobody told them since, it was not switched off). Newest first.
   */
  function openLeaks(chat = SillyTavern.getContext().chat ?? []) {
    const leaks = [];
    const lastIndex = chat.length - 1;
    chat.forEach((message, messageIndex) => {
      for (const leak of message?.extra?.[MESSAGE_EXTRA_KEY]?.leaks ?? []) {
        const event = (state.knowledge?.events ?? []).find(item => item.id === leak.eventId);
        if (!event || event.disabled || !state.entities[leak.entityId] || howKnows(state, leak.entityId, event)) continue;
        leaks.push({
          messageIndex, entityId: leak.entityId, eventId: leak.eventId, quote: leak.quote ?? '',
          name: state.entities[leak.entityId].name, eventText: event.text, canSwipe: messageIndex === lastIndex,
        });
      }
    });
    return leaks.reverse();
  }

  /** How often each factor moved its line: { relationshipId: { factor text: count } }, from the journal. */
  function factorHits() {
    const hits = {};
    for (const operation of state.operations ?? []) {
      const { relationshipId: id, factor } = operation.type === 'scale.delta' ? operation.payload ?? {} : {};
      if (!id || !factor) continue;
      hits[id] ??= {};
      hits[id][factor] = (hits[id][factor] ?? 0) + 1;
    }
    return hits;
  }

  /** Deaths the chronicler proposed and nobody answered yet; newest first. */
  function openDeaths(chat = SillyTavern.getContext().chat ?? []) {
    const deaths = [];
    chat.forEach((message, messageIndex) => {
      for (const death of message?.extra?.[MESSAGE_EXTRA_KEY]?.deaths ?? []) {
        if (!state.entities[death.entityId] || isDead(state, death.entityId)) continue;
        deaths.push({ messageIndex, entityId: death.entityId, name: state.entities[death.entityId].name, note: death.note ?? '', quote: death.quote ?? '' });
      }
    });
    return deaths.reverse();
  }

  /**
   * The analyzer's new headcanons as proposals: an exact twin of a kept fact is dropped, a fact very close by meaning
   * (embeddings, or shared words when they are off) too; a close one is proposed with «похоже на…», she decides.
   */
  async function headcanonHints(targetState, proposals) {
    if (!proposals.length) return [];
    const config = settings.embeddings ?? {};
    let similarity = null;
    let [twin, close] = [0.85, 0.6];
    if (config.mode === 'local' || config.mode === 'api') {
      const texts = [...new Set(proposals.flatMap(({ key, text }) => [text, ...(targetState.ui?.headcanons?.[key]?.items ?? []).map(item => item.text)]))];
      try {
        const vectors = await Promise.race([embedTexts(config, texts, 'passage'), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), EMBEDDING_WAIT_MS))]);
        const byText = new Map(texts.map((text, index) => [text, vectors[index]]));
        similarity = (left, right) => (byText.has(left) && byText.has(right) ? cosine(byText.get(left), byText.get(right)) : null);
        [twin, close] = [0.95, 0.9];
      } catch (error) {
        logEvent('warn', 'Проверка хедканонов на повторы по смыслу не сработала, сравниваю по словам', error);
      }
    }
    const hints = [];
    for (const { key, text, knownBy } of proposals) {
      const kept = [...(targetState.ui?.headcanons?.[key]?.items ?? []), ...hints.filter(hint => hint.key === key)];
      const near = closestFact(text, kept, similarity);
      if (near && (near.value >= twin || near.item.text.trim().toLocaleLowerCase('ru-RU') === text.trim().toLocaleLowerCase('ru-RU'))) {
        logEvent('info', `Хедканон не предложен — повтор: «${text}» ≈ «${near.item.text}»`);
        continue;
      }
      hints.push({ id: uniqueId('hint'), kind: 'headcanon', key, text, ...(knownBy?.length ? { knownBy } : {}), ...(near && near.value >= close ? { like: near.item.text } : {}) });
    }
    return hints;
  }

  /** The analyzer's new tastes as proposals: a twin of one already listed (same kind, close words) is dropped. */
  function tasteHints(targetState, proposals) {
    const hints = [];
    for (const { key, text, kind, aware } of proposals ?? []) {
      const kept = [...(targetState.ui?.tastes?.[key]?.items ?? []), ...hints.filter(hint => hint.key === key)];
      if (kept.some(item => item.kind === kind && wordOverlap(item.text, text) >= 0.6)) continue;
      hints.push({ id: uniqueId('hint'), kind: 'taste', key, text, tasteKind: kind, aware });
    }
    return hints;
  }

  /** A new name and a new status between two heroes, as proposals; what is already written is dropped. */
  function standingHints(targetState, applied) {
    const hints = [];
    for (const { id, name, why } of applied?.renames ?? []) {
      const entity = targetState.entities?.[id];
      if (!entity || entity.name.trim().toLocaleLowerCase('ru-RU') === name.trim().toLocaleLowerCase('ru-RU')) continue;
      hints.push({ id: uniqueId('hint'), kind: 'rename', entityId: id, name, ...(why ? { why } : {}) });
    }
    for (const { a, b, kind } of applied?.statuses ?? []) {
      if (!targetState.entities?.[a] || !targetState.entities?.[b] || !BOND_KINDS[kind]) continue;
      try { addStatus(targetState, { a, b, kind }); } catch { continue; }
      hints.push({ id: uniqueId('hint'), kind: 'status', a, b, statusKind: kind });
    }
    return hints;
  }

  /** New goals of the heroes and goals that are done, as proposals. The persona's own goals are the player's: never proposed. */
  function wantHints(targetState, applied) {
    const hints = [];
    const persona = targetState.ui?.personaId;
    for (const { id, text } of applied?.wants ?? []) {
      if (id === persona || !targetState.entities?.[id]) continue;
      const old = targetState.ui?.wants?.[id]?.text ?? '';
      if (old.trim().toLocaleLowerCase('ru-RU') === text.trim().toLocaleLowerCase('ru-RU')) continue;
      hints.push({ id: uniqueId('hint'), kind: 'want', entityId: id, text, ...(old ? { old } : {}) });
    }
    for (const { id, why } of applied?.wantDone ?? []) {
      const old = targetState.ui?.wants?.[id]?.text;
      if (id === persona || !old) continue;
      hints.push({ id: uniqueId('hint'), kind: 'want-done', entityId: id, old, ...(why ? { why } : {}) });
    }
    return hints;
  }

  /** Long-session proposals for the plaque of this reply: the story stood still (rhythm) and a hero drifted from their card. */
  async function longSessionHints(next, messageIndex, ctx) {
    const hints = [];
    const chat = (ctx.chat ?? []).slice(0, messageIndex + 1);
    try {
      const stamp = storyStamp(next);
      const run = sameSceneRun(chat, stamp, WHERE_MARKER);
      if (rhythmDue(run, settings.rhythmEvery)) hints.push({ id: uniqueId('hint'), kind: 'rhythm', count: run, place: stamp?.place ?? '' });
    } catch (error) { logEvent('warn', 'Ритм сцены не посчитан', error); }
    try {
      const every = Math.floor(Number(settings.driftEvery) || 0);
      const replies = chat.filter(message => message && !message.is_user && !message.is_system).length;
      if (every > 0 && replies > 0 && replies % every === 0) {
        const heroes = presentIds(next).filter(id => id !== next.ui?.personaId);
        const library = locationLibrary.get();
        const cards = [...cardsByEntity(next, library).values(), ...(chatBoundWorld() ? cardsOfWorld(library, chatBoundWorld(), false) : [])];
        const found = heroes.length ? await checkDrift(routedContext(ctx, settings, 'discovery'), next, cards, chat, heroes) : [];
        for (const item of found) hints.push({ id: uniqueId('hint'), kind: 'drift', entityId: item.id, note: item.note, fix: item.fix });
      }
    } catch (error) { logEvent('warn', 'Сверка с карточкой не сработала', error); }
    return hints;
  }

  /** The proposals about headcanons and tensions (marker.records), worded for the plaque; only those that still fit. */
  function recordPlaques(marker, messageIndex) {
    const names = key => headcanonPairIds(key).map(id => state.entities[id]?.name ?? id).join(' и ');
    const hints = [];
    const headTitle = key => (headcanonPairIds(key).length < 2 ? 'Открылось' : 'Заведено');
    for (const hint of marker?.records ?? []) {
      if (hint.kind === 'headcanon') {
        if (headcanonPairIds(hint.key).some(id => !state.entities[id])) continue;
        if ((state.ui?.headcanons?.[hint.key]?.items ?? []).some(item => item.text.trim().toLocaleLowerCase('ru-RU') === hint.text.trim().toLocaleLowerCase('ru-RU'))) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-lightbulb', title: `${headTitle(hint.key)}: ${names(hint.key)}.`, detail: `«${withoutKnowersTail(hint.text)}» Знают: ${[...new Set([...headcanonPairIds(hint.key), ...(hint.knownBy ?? [])])].filter(id => state.entities[id]).map(id => state.entities[id].name).join(', ')}.${hint.like ? ` Похоже на уже записанное: «${hint.like}».` : ''}`, confirm: 'Добавить', confirmTitle: 'Записать в «Между ними» (свайп этого ответа уберёт)' });
      } else if (hint.kind === 'want') {
        if (!state.entities[hint.entityId] || state.ui?.wants?.[hint.entityId]?.text === hint.text) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-bullseye', title: `Чего хочет ${state.entities[hint.entityId].name}?`, detail: `«${hint.text}»${hint.old ? ` Сейчас записано: «${hint.old}».` : ''}`, confirm: hint.old ? 'Заменить' : 'Записать', confirmTitle: 'Записать цель героя («Цели» в «Каноне»); модель получит её, пока он на сцене' });
      } else if (hint.kind === 'rename') {
        if (!state.entities[hint.entityId] || state.entities[hint.entityId].name === hint.name) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-signature', title: `Новое имя: ${state.entities[hint.entityId].name}?`, detail: `Теперь «${hint.name}»${hint.why ? ` (${hint.why})` : ''}.`, confirm: 'Сменить имя', confirmTitle: 'Старое имя запомнится, модель будет звать по-новому' });
      } else if (hint.kind === 'status') {
        if (!state.entities[hint.a] || !state.entities[hint.b] || !BOND_KINDS[hint.statusKind]) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-ring', title: 'Новый статус?', detail: `${state.entities[hint.a].name} ${BOND_KINDS[hint.statusKind].ru} ${state.entities[hint.b].name}.`, confirm: 'Записать', confirmTitle: 'Во вкладку «Статусы» в «Каноне»' });
      } else if (hint.kind === 'want-done') {
        if (!state.entities[hint.entityId] || !state.ui?.wants?.[hint.entityId]) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-flag-checkered', title: `Цель ${state.entities[hint.entityId].name} достигнута?`, detail: `«${hint.old}»${hint.why ? ` ${hint.why}` : ''}`, confirm: 'Убрать цель', confirmTitle: 'Убрать цель героя; новую можно записать в «Каноне»' });
      } else if (hint.kind === 'drift') {
        if (!state.entities[hint.entityId]) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-user-secret', title: `${state.entities[hint.entityId].name} уходит от карточки?`, detail: hint.note, confirm: 'Напомнить рассказчику', confirmTitle: 'В следующем ответе рассказчику уйдёт напоминание, каким герой должен быть' });
      } else if (hint.kind === 'rhythm') {
        hints.push({ messageIndex, id: hint.id, icon: 'fa-hourglass-half', title: `Ритм: ${hint.count} ответов подряд${hint.place ? ` в «${hint.place}»` : ''} без перемен.`, detail: 'Можно сдвинуть историю: пусть в следующем ответе что-нибудь случится.', confirm: 'Что-нибудь случится', confirmTitle: 'Событие на усмотрение рассказчика, как в «Новом кадре»' });
      } else if (hint.kind === 'taste') {
        if (tasteIds(hint.key).some(id => !state.entities[id])) continue;
        if ((state.ui?.tastes?.[hint.key]?.items ?? []).some(item => item.kind === hint.tasteKind && item.text.trim().toLocaleLowerCase('ru-RU') === hint.text.trim().toLocaleLowerCase('ru-RU'))) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-heart', title: `Вкус: ${names(hint.key)}.`, detail: `${TASTE_KINDS[hint.tasteKind] ?? ''}: «${hint.text}» (${TASTE_AWARE[hint.aware] ?? ''}).`, confirm: 'Добавить', confirmTitle: 'Записать во вкладку «Вкусы» в «Каноне»' });
      } else if (hint.kind === 'headcanon-update') {
        const item = (state.ui?.headcanons?.[hint.key]?.items ?? []).find(entry => entry.id === hint.itemId);
        if (!item || item.enabled === false || item.text !== hint.oldText) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-pen', title: `Что-то изменилось? ${names(hint.key)}.`, detail: `Было: «${hint.oldText}». ${hint.text ? `Стало: «${hint.text}».` : 'Больше не так.'}${hint.why ? ` ${hint.why}` : ''}`, confirm: hint.text ? 'Заменить' : 'Выключить', confirmTitle: hint.text ? 'Переписать хедканон на новый текст' : 'Выключить хедканон: он останется в списке, можно включить обратно' });
      } else if (hint.kind === 'fact-known') {
        const item = (state.ui?.headcanons?.[hint.key]?.items ?? []).find(entry => entry.id === hint.itemId);
        if (!item || !state.entities[hint.who] || (item.knowers ?? []).includes(hint.who)) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-eye', title: `Похоже, ${state.entities[hint.who].name} узнал(а).`, detail: `«${item.text}»`, confirm: 'Да, знает', confirmTitle: 'Добавить в тех, кто знает. «Нет» — если это оговорка модели: тогда свайпните' });
      } else if (hint.kind === 'tension-close') {
        const owner = hint.owner?.shared ? state.records : state.relationships?.[hint.owner?.relationshipId];
        const item = (owner?.tensions ?? []).find(entry => entry.id === hint.owner?.itemId);
        if (!item || item.disabled) continue;
        hints.push({ messageIndex, id: hint.id, icon: 'fa-handshake', title: 'Напряжение разрешилось?', detail: `«${item.text}»${hint.note ? `. ${hint.note}` : ''}`, confirm: 'Закрыть', confirmTitle: 'Выключить напряжение: оно останется в «Записях» выключенным, можно включить обратно; свайп этого ответа вернёт его' });
      }
    }
    return hints;
  }

  /** Quest proposals of the chronicler nobody answered yet, worded for the plaque; newest first. */
  function openQuestHints(chat = SillyTavern.getContext().chat ?? []) {
    const hints = [];
    chat.forEach((message, messageIndex) => {
      hints.push(...recordPlaques(message?.extra?.[MESSAGE_EXTRA_KEY], messageIndex));
      for (const hint of message?.extra?.[MESSAGE_EXTRA_KEY]?.quests ?? []) {
        const quest = questsOf(state).find(item => item.id === hint.questId);
        if (hint.kind === 'new') {
          if (questsOf(state).some(item => item.name.toLocaleLowerCase('ru-RU') === hint.name.toLocaleLowerCase('ru-RU'))) continue;
          hints.push({ messageIndex, id: hint.id, title: `Похоже, началось задание «${hint.name}».`, detail: [hint.text, hint.steps?.length ? `Шагов: ${hint.steps.length}` : ''].filter(Boolean).join(' '), confirm: 'Добавить квест', confirmTitle: 'Добавить квест в список (квесты этого ответа откатываются свайпом)' });
        } else if (hint.kind === 'step') {
          if (!quest || quest.status !== 'active' || quest.steps.find(step => step.id === hint.stepId)?.done !== false) continue;
          hints.push({ messageIndex, id: hint.id, title: `Шаг квеста «${quest.name}» сделан?`, detail: `«${hint.stepText}»`, confirm: 'Отметить шаг', confirmTitle: 'Отметить шаг выполненным' });
        } else if (hint.kind === 'makeover') {
          // A noticeable change of look: asked, never written by itself; gone once the same words are listed.
          const owner = state.entities[hint.entityId];
          if (!owner || (state.world?.wardrobe?.[hint.entityId]?.makeovers ?? []).some(item => item.text.toLocaleLowerCase('ru-RU') === String(hint.text).toLocaleLowerCase('ru-RU'))) continue;
          const knowers = (hint.knownBy ?? []).filter(id => id !== hint.entityId && state.entities[id]).map(id => state.entities[id].name);
          hints.push({ messageIndex, id: hint.id, icon: 'fa-wand-magic-sparkles', title: `${owner.name} теперь выглядит иначе?`, detail: [hint.text, hint.was ? `Обычно: ${hint.was}.` : '', knowers.length ? `Знают: ${knowers.join(', ')}.` : 'Пока никто не знает.', 'Те, кто не знает, отреагируют как на новость; знающие — как знающие.'].filter(Boolean).join(' '), confirm: 'Запомнить перемену', confirmTitle: 'Записать во вкладку «Состояние»: модель заставит незнающих заметить, знающих — отреагировать по-своему' });
        } else if (hint.kind === 'stage') {
          // The intimate stage is proposed on the same plaque; it counts only while it still fits the scene.
          const current = state.world?.intimacy;
          const to = stageOf(hint.to);
          if (!to || current?.lock || (current?.stage ?? null) !== (hint.from ?? null)) continue;
          hints.push({ messageIndex, id: hint.id, icon: 'fa-heart', title: `Сцена дошла до стадии «${to.label}»?`, detail: [hint.why, 'Рассказчик будет писать только эту стадию.'].filter(Boolean).join(' '), confirm: `Перейти: ${to.label}`, confirmTitle: 'Поставить эту стадию: рассказчик пишет только её, один шаг за ответ' });
        } else if (hint.kind === 'end') {
          if (!quest || quest.status !== 'active') continue;
          const label = hint.status === 'done' ? 'выполнен' : 'провален';
          const shifts = closingShifts(quest, hint.status).length;
          hints.push({ messageIndex, id: hint.id, title: `Квест «${quest.name}» ${label}?`, detail: [hint.note, shifts ? `Отношения сдвинутся: ${shifts}` : ''].filter(Boolean).join(' '), confirm: `Закрыть: ${label}`, confirmTitle: shifts ? 'Закрыть квест; обещанные сдвиги отношений применятся' : 'Закрыть квест' });
        }
      }
    });
    return hints.reverse();
  }

  /** «Добавить» / «Заменить» / «Закрыть» on a proposal about the records: written now, tied to that reply where it can be. */
  async function acceptRecordHint(marker, messageIndex, hint) {
    if (hint.kind === 'headcanon') {
      // automatic and tied to the reply: a swipe or a re-check of it takes the fact away, like before
      const members = headcanonPairIds(hint.key);
      hint = { ...hint, text: withoutKnowersTail(hint.text) };
      const fact = members.length < 2 ? { text: hint.text, shelf: 'open', knowers: [...new Set([...members, ...(hint.knownBy ?? [])])] } : { text: hint.text, knownBy: hint.knownBy };
      const added = addHeadcanons(state, hint.key, [fact], { source: 'auto', messageId: messageIndex });
      marker.headcanonIds = [...(marker.headcanonIds ?? []), ...added.ids];
      await forgetQuestHint(messageIndex, hint.id);
      await commitHeadcanons(added.headcanons);
    } else if (hint.kind === 'rename') {
      await forgetQuestHint(messageIndex, hint.id);
      await callbacks.onStanding({ action: 'rename', entityId: hint.entityId, name: hint.name, why: hint.why });
    } else if (hint.kind === 'status') {
      await forgetQuestHint(messageIndex, hint.id);
      await callbacks.onStanding({ action: 'add', a: hint.a, b: hint.b, kind: hint.statusKind });
    } else if (hint.kind === 'want' || hint.kind === 'want-done') {
      await forgetQuestHint(messageIndex, hint.id);
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.wants = setWant(state, hint.entityId, hint.kind === 'want' ? hint.text : '');
      await commit(next, true);
      refreshPrompt();
    } else if (hint.kind === 'drift') {
      await forgetQuestHint(messageIndex, hint.id);
      reminders.add(`character reminder for ${state.entities[hint.entityId]?.name ?? ''}: ${hint.fix}`);
      refreshPrompt();
    } else if (hint.kind === 'rhythm') {
      await forgetQuestHint(messageIndex, hint.id);
      await saveDirection(armCue(directionState(), { kind: 'event', id: uniqueId('cue') }, Object.keys(state.entities)));
    } else if (hint.kind === 'taste') {
      const added = addTaste(state, hint.key, { text: hint.text, kind: hint.tasteKind, aware: hint.aware });
      await forgetQuestHint(messageIndex, hint.id);
      if (added.added) {
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.tastes = added.tastes;
        await commit(next, true);
        refreshPrompt();
      }
    } else if (hint.kind === 'headcanon-update') {
      const headcanons = updateHeadcanons(state, hint.key, entry => {
        const item = entry.items.find(candidate => candidate.id === hint.itemId);
        if (!item) throw new Error('Этого хедканона уже нет.');
        if (hint.text) item.text = hint.text; else item.enabled = false;
      });
      await forgetQuestHint(messageIndex, hint.id);
      await commitHeadcanons(headcanons);
    } else if (hint.kind === 'fact-known') {
      const headcanons = updateHeadcanons(state, hint.key, entry => {
        const item = entry.items.find(candidate => candidate.id === hint.itemId);
        if (item) item.knowers = [...new Set([...(item.knowers ?? []), hint.who])];
      });
      await forgetQuestHint(messageIndex, hint.id);
      await commitHeadcanons(headcanons);
    } else if (hint.kind === 'tension-close') {
      const operation = createOperation('record.toggle', { ...(hint.owner.shared ? { shared: true } : { relationshipId: hint.owner.relationshipId }), kind: 'tension', itemId: hint.owner.itemId, disabled: true },
        { transactionId: marker.transactionId ?? uniqueId('tension'), messageId: String(messageIndex), messageIndex, id: uniqueId('analysis'), reason: `Напряжение разрешилось${hint.note ? `: ${hint.note}` : ''}`, timestamp: new Date().toISOString() });
      marker.operationIds = [...(marker.operationIds ?? []), operation.id];
      await forgetQuestHint(messageIndex, hint.id);
      await commit(applyOperations(state, [operation]), true);
      refreshPrompt();
    }
    notify();
  }

  async function forgetQuestHint(messageIndex, hintId) {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    if (!marker?.quests && !marker?.records) return;
    for (const key of ['quests', 'records']) {
      if (!marker[key]) continue;
      marker[key] = marker[key].filter(hint => hint.id !== hintId);
      if (!marker[key].length) delete marker[key];
    }
    await ctx.saveChat();
  }

  /** Lorebook secrets the chronicler thinks someone found out; still unanswered. Newest first. */
  function openReveals(chat = SillyTavern.getContext().chat ?? []) {
    const reveals = [];
    chat.forEach((message, messageIndex) => {
      for (const reveal of message?.extra?.[MESSAGE_EXTRA_KEY]?.reveals ?? []) {
        const event = (state.knowledge?.events ?? []).find(item => item.id === reveal.eventId);
        if (!event || !state.entities[reveal.entityId] || howKnows(state, reveal.entityId, event)) continue;
        reveals.push({
          messageIndex, entityId: reveal.entityId, eventId: event.id, name: state.entities[reveal.entityId].name, eventText: event.text,
          how: reveal.source === 'rumor' ? 'слух' : reveal.fromId && state.entities[reveal.fromId] ? `рассказал(а) ${state.entities[reveal.fromId].name}` : '',
        });
      }
    });
    return reveals.reverse();
  }

  /** Guesses at secrets the chronicler offered under replies and nobody answered; newest first. */
  function openSecretHints(chat = SillyTavern.getContext().chat ?? []) {
    const hints = [];
    chat.forEach((message, messageIndex) => {
      for (const hint of message?.extra?.[MESSAGE_EXTRA_KEY]?.secrets ?? []) {
        const event = (state.knowledge?.events ?? []).find(item => item.id === hint.eventId);
        if (!event || event.secret || event.disabled) continue;
        hints.push({ messageIndex, eventId: event.id, text: event.text, names: event.witnessIds.map(id => state.entities[id]?.name).filter(Boolean).join(', ') });
      }
    });
    return hints.reverse();
  }

  async function forgetSecretHint(messageIndex, eventId) {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    if (!marker?.secrets) return;
    marker.secrets = marker.secrets.filter(hint => hint.eventId !== eventId);
    if (!marker.secrets.length) delete marker.secrets;
    await ctx.saveChat();
  }

  /** The posts a secret may be built from: the message itself, then the one before and the one after it. */
  function secretNeighbours(chat, index) {
    if (!Number.isInteger(index)) return [];
    const usable = at => {
      const message = chat[at];
      return message && !message.is_system && String(message.mes ?? '').trim() ? { at, text: String(message.mes) } : null;
    };
    const nameOfMessage = message => (message?.is_user ? 'твой пост' : 'ответ');
    return [index, index - 1, index + 1].map(usable).filter(Boolean)
      .map((item, order) => ({ key: `m${order + 1}`, label: `#${item.at} · ${item.at === index ? 'этот ' : ''}${nameOfMessage(chat[item.at])}`, text: item.text }));
  }

  /** «Создать секрет»: from a selected passage, from an event (its proposal or its card), or from nothing. Saved only after «Сохранить». */
  async function createSecretFlow({ text = '', messageIndex = null, eventId = null } = {}) {
    if (!settings.enabled) throw new Error('Закулисье выключено.');
    const ctx = SillyTavern.getContext();
    const event = eventId ? requireEvent(eventId) : null;
    const chat = ctx.chat ?? [];
    const anchor = Number.isInteger(messageIndex) ? messageIndex : event ? (bornAt(state).get(event.id) ?? null) : null;
    const quiet = routedContext(ctx, settings, 'discovery');
    const result = await openSecretDialog(ctx, {
      title: event ? 'Секрет из события' : 'Новый секрет',
      text: text || event?.text || '',
      neighbours: secretNeighbours(chat, anchor),
      roster: Object.values(state.entities).filter(entity => !isDead(state, entity.id)).map(entity => ({ id: entity.id, name: entity.name })),
      presentIds: presentIds(state),
      knowIds: event?.witnessIds ?? [],
      compose: input => composeSecret(quiet, state, { ...input, presentIds: presentIds(state) }),
    });
    if (!result) return null;
    if (event) {
      requireEvent(event.id);
      await manualKnowledge('event.update', { eventId: event.id, changes: { text: result.label, witnessIds: result.knowIds, own: true, detail: result.detail } }, `Секрет: ${result.label}`);
      if (Number.isInteger(messageIndex)) await forgetSecretHint(messageIndex, event.id);
    } else {
      await manualKnowledge('event.add', {
        item: {
          id: uniqueId('event'), text: result.label, witnessIds: result.knowIds, own: true, detail: result.detail,
          ...(state.knowledge?.scene?.location ? { location: state.knowledge.scene.location } : {}), createdAt: new Date().toISOString(),
        },
      }, `Секрет: ${result.label}`);
    }
    refreshPrompt();
    notify();
    globalThis.toastr?.success?.(`Секрет сохранён: ${result.label}`, 'Закулисье');
    return { saved: true };
  }

  /** Old automatic «secrets»: the model sorts real from not, the person ticks what to un-mark. */
  async function stripAutoSecrets() {
    if (!settings.enabled) throw new Error('Закулисье выключено.');
    const ctx = SillyTavern.getContext();
    const events = autoSecrets(state);
    if (!events.length) { globalThis.toastr?.info?.('Автоматических секретов нет.', 'Закулисье'); return { changed: 0 }; }
    globalThis.toastr?.info?.('Проверяю, какие секреты настоящие…', 'Закулисье', { timeOut: 2500 });
    let verdicts = new Map();
    let failure = '';
    try { verdicts = await classifyAutoSecrets(routedContext(ctx, settings, 'discovery'), state, events); }
    catch (error) { failure = String(error?.message ?? error); }
    const rows = events.map((event, index) => ({ event, verdict: verdicts.get(event.id), id: `kulisy-strip-${index}` }));
    const inputs = rows.map(row => ({
      id: row.id,
      label: `${row.event.text}${row.verdict ? ` — ${row.verdict.secret ? 'похоже, настоящий' : 'обычная сцена'}${row.verdict.why ? `: ${row.verdict.why}` : ''}` : ''}`,
      defaultState: Boolean(row.verdict) && !row.verdict.secret,
    }));
    const popup = new ctx.Popup(
      `<h3>Секреты, которые летописец отметил сам</h3><p>Отмеченные перестают быть секретами: событие и его свидетели остаются, уходит только пометка. Секреты из лорбука и созданные тобой не показаны.${failure ? ` Модель не ответила (${escapeHtml(failure)}): отметь сама.` : ''}</p>`,
      ctx.POPUP_TYPE.CONFIRM, null,
      { okButton: 'Снять секретность с отмеченных', cancelButton: 'Отмена', customInputs: inputs, wide: true, allowVerticalScrolling: true, leftAlign: true },
    );
    const answer = await popup.show();
    if (answer !== ctx.POPUP_RESULT.AFFIRMATIVE) return { changed: 0 };
    let next = state;
    let changed = 0;
    for (const row of rows) {
      if (!popup.inputResults?.get(row.id) || !(next.knowledge?.events ?? []).some(item => item.id === row.event.id)) continue;
      next = applyOperation(next, createOperation('event.update', { eventId: row.event.id, changes: { secret: false } }, {
        transactionId: uniqueId('manual'), reason: `Секретность снята: ${row.event.text}`, timestamp: new Date().toISOString(),
      }));
      changed += 1;
    }
    if (changed) { await commit(next, true); refreshPrompt(); notify(); }
    globalThis.toastr?.success?.(changed ? `Секретность снята: ${changed}` : 'Ничего не отмечено, всё осталось как было.', 'Закулисье');
    return { changed };
  }

  /** Chains of near-identical events: the model proposes one text per chain, the person ticks which to fold. */
  async function foldDuplicateEvents() {
    if (!settings.enabled) throw new Error('Закулисье выключено.');
    const ctx = SillyTavern.getContext();
    const buckets = duplicateBuckets(state);
    if (!buckets.length) { globalThis.toastr?.info?.('Событий с одинаковыми свидетелями почти нет: склеивать нечего.', 'Закулисье'); return { folded: 0 }; }
    globalThis.toastr?.info?.('Ищу дубли среди событий…', 'Закулисье', { timeOut: 2500 });
    const { proposals, errors, checkedIds } = await foldEvents(routedContext(ctx, settings, 'discovery'), state, buckets);
    // Whatever the model looked at is not offered again: otherwise the button never runs out.
    const markChecked = async () => {
      if (!checkedIds.length) return;
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.tidyEvents = [...new Set([...(next.ui.tidyEvents ?? []), ...checkedIds])];
      await commit(next, true);
    };
    if (!proposals.length) {
      if (errors.length) globalThis.toastr?.warning?.(`Модель не ответила: ${errors[0]}`, 'Закулисье');
      else { await markChecked(); globalThis.toastr?.info?.('Склеивать нечего: все события проверены, они про разное.', 'Закулисье'); }
      return { folded: 0 };
    }
    const list = proposals.map((item, index) => `<li style="margin:8px 0"><b>Группа ${index + 1}.</b> Было:<ul style="margin:2px 0;padding-left:18px">${item.was.map(entry => `<li>${escapeHtml(entry.text)}</li>`).join('')}</ul>Станет: <i>${escapeHtml(item.text)}</i></li>`).join('');
    const inputs = proposals.map((item, index) => ({ id: `kulisy-fold-${index}`, label: `Склеить группу ${index + 1} (${item.was.length} → 1)`, defaultState: true }));
    const popup = new ctx.Popup(
      `<h3>Склейка событий</h3><p>Модель прошла все круги сама: каждая группа ниже уже склеена до конца. У событий в группе одни и те же свидетели. Первое событие группы получит общий текст, остальные уйдут. Что не вошло в группы, больше не предлагается.</p><ol style="text-align:left;padding-left:20px">${list}</ol>`,
      ctx.POPUP_TYPE.CONFIRM, null,
      { okButton: 'Склеить отмеченные', cancelButton: 'Отмена', customInputs: inputs, wide: true, allowVerticalScrolling: true, leftAlign: true },
    );
    const answer = await popup.show();
    if (answer !== ctx.POPUP_RESULT.AFFIRMATIVE) return { folded: 0 };
    let next = state;
    let folded = 0;
    const stamp = reason => ({ transactionId: uniqueId('manual'), reason, timestamp: new Date().toISOString() });
    proposals.forEach((item, index) => {
      if (!popup.inputResults?.get(inputs[index].id)) return;
      const present = new Set((next.knowledge?.events ?? []).map(event => event.id));
      if (!present.has(item.keepId) || item.removeIds.some(id => !present.has(id))) return;
      next = applyOperation(next, createOperation('event.update', { eventId: item.keepId, changes: { text: item.text } }, stamp(`События склеены: ${item.text}`)));
      for (const id of item.removeIds) next = applyOperation(next, createOperation('event.remove', { eventId: id }, stamp(`Склеено с другим событием: ${item.was.find(entry => entry.id === id)?.text ?? ''}`)));
      folded += item.removeIds.length;
    });
    if (folded) { await commit(next, true); refreshPrompt(); notify(); }
    await markChecked();
    globalThis.toastr?.success?.(folded ? `Склеено событий: ${folded}. Остальные проверены: повторно они не предлагаются.${errors.length ? ` Часть групп модель не обработала: ${errors.length}.` : ''}` : 'Ничего не отмечено, всё осталось как было.', 'Закулисье');
    return { folded };
  }

  async function forgetReveal(messageIndex, entityId, eventId) {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    if (!marker?.reveals) return;
    marker.reveals = marker.reveals.filter(reveal => !(reveal.entityId === entityId && reveal.eventId === eventId));
    if (!marker.reveals.length) delete marker.reveals;
    await ctx.saveChat();
  }

  async function forgetDeath(messageIndex, entityId) {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    if (!marker?.deaths) return;
    marker.deaths = marker.deaths.filter(death => death.entityId !== entityId);
    if (!marker.deaths.length) delete marker.deaths;
    await ctx.saveChat();
  }

  /**
   * «Сцена» plaques of the last replies: who came and went by the chronicler's word. A line stays only
   * while there is something to undo (a hero already returned is not offered again).
   */
  function openSceneMoves(chat = SillyTavern.getContext().chat ?? []) {
    const plaques = [];
    const here = new Set(presentIds(state));
    const named = id => state.entities[id]?.name;
    for (let messageIndex = chat.length - 1; messageIndex >= Math.max(0, chat.length - 2); messageIndex -= 1) {
      const moves = chat[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY]?.sceneMoves;
      if (!moves) continue;
      const rows = [
        ...(moves.came ?? []).filter(id => named(id) && here.has(id)).map(id => ({ kind: 'came', entityId: id, name: named(id), quote: '' })),
        ...(moves.left ?? []).filter(item => named(item.entityId) && !here.has(item.entityId)).map(item => ({ kind: 'left', entityId: item.entityId, name: named(item.entityId), quote: item.quote ?? '' })),
        ...(moves.doubts ?? []).filter(id => named(id) && here.has(id)).map(id => ({ kind: 'doubt', entityId: id, name: named(id), quote: '' })),
      ];
      if (rows.length) plaques.push({ messageIndex, rows });
    }
    return plaques;
  }

  /** One line of the plaque answered (entityId) or the whole plaque closed (no entityId). */
  async function forgetSceneMove(messageIndex, entityId = '') {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    const moves = marker?.sceneMoves;
    if (!moves) return;
    const rest = {
      came: (moves.came ?? []).filter(id => id !== entityId),
      left: (moves.left ?? []).filter(item => item.entityId !== entityId),
      doubts: (moves.doubts ?? []).filter(id => id !== entityId),
    };
    if (entityId && (rest.came.length || rest.left.length || rest.doubts.length)) marker.sceneMoves = rest;
    else delete marker.sceneMoves;
    await ctx.saveChat();
  }

  /** One journal line in words: whose scale moved, or the reason as written. */
  function changeLabel(operation) {
    if (operation.type === 'scale.delta') {
      const relation = state.relationships[operation.payload.relationshipId];
      const scale = state.config.scales.find(item => item.id === operation.payload.scaleId)?.label ?? operation.payload.scaleId;
      const value = operation.payload.value;
      if (relation) return `${state.entities[relation.from]?.name ?? '?'} → ${state.entities[relation.to]?.name ?? '?'}: ${scale} ${value > 0 ? '+' : ''}${value}. ${operation.reason ?? ''}`;
    }
    return operation.reason || operation.type;
  }

  function ideasNow(chat = SillyTavern.getContext().chat ?? []) {
    return initiativeIdeas(state, {
      present: presentIds(state), offstage: offstageNow(chat, MESSAGE_EXTRA_KEY, presentIds(state)),
      personaId: state.ui?.personaId || '', seen: state.ui?.ideasSeen ?? [], dead: id => isDead(state, id),
    });
  }

  /** Once in a while a plaque under the reply: «this hero has something on their mind». Costs no request. */
  function offerIdea(messageIndex) {
    const chat = SillyTavern.getContext().chat ?? [];
    const message = chat[messageIndex];
    if (!message || messageIndex !== chat.length - 1 || chat.length < 4) return;
    if (!cooledDown(chat, messageIndex, IDEA_EXTRA, Number(settings.initiativeEvery ?? 5))) return;
    const ideas = ideasNow(chat);
    if (!ideas.length) return;
    message.extra ??= {};
    message.extra[IDEA_EXTRA] = ideas[Math.floor(Math.random() * Math.min(4, ideas.length))];
  }

  async function onIdeaAction(action, messageIndex) {
    const ctx = SillyTavern.getContext();
    const message = ctx.chat?.[messageIndex];
    const idea = message?.extra?.[IDEA_EXTRA];
    if (!idea || !state.entities[idea.entityId]) return;
    const seen = [...(state.ui?.ideasSeen ?? []), idea.key].slice(-60);
    await commit({ ...state, ui: { ...state.ui, ideasSeen: seen } }, true);
    if (action === 'take') {
      // the one who is away is called in as well
      if (idea.away) await saveDirection(armCue(directionState(), { id: uniqueId('cue'), kind: 'call', entityId: idea.entityId }, Object.keys(state.entities)));
      await saveDirection(armCue(directionState(), { id: uniqueId('cue'), kind: 'custom', entityId: idea.entityId, text: idea.cue }, Object.keys(state.entities)));
      globalThis.toastr?.info?.('Войдёт в следующий ответ', 'Закулисье');
    }
    const other = action === 'other' ? ideasNow(ctx.chat)[0] : null;
    // an empty note stays: the cooldown counts from this reply
    message.extra[IDEA_EXTRA] = other ?? { done: true };
    await ctx.saveChat?.();
    notify();
  }

  /**
   * Someone away from the scene texts the persona by themselves: not more often than once in `phone.every` replies, and
   * only one the persona has already written to by phone in this chat.
   */
  function reachOut(messageIndex) {
    const chat = SillyTavern.getContext().chat ?? [];
    const message = chat[messageIndex];
    if (!settings.enabled || !phoneWindow || !message || messageIndex !== chat.length - 1 || chat.length < 4) return;
    if (!cooledDown(chat, messageIndex, REACH_EXTRA, Number(settings.phone?.every ?? 6))) return;
    const present = new Set(presentIds(state));
    const people = phonePeople();
    const phone = readPhone(chat, { people, personaName: SillyTavern.getContext().name1 || 'Я' });
    const contacts = people.filter(person => !person.persona && personaTexted(phone, [person.name, ...(person.names ?? [])]));
    if (!contacts.length) return;
    // only those the chronicler gave something to do just now: they have a reason to write
    const away = offstageNow(chat, MESSAGE_EXTRA_KEY, [...present], undefined, 1)
      .filter(line => state.entities[line.entityId] && line.entityId !== state.ui?.personaId && !isDead(state, line.entityId))
      .map(line => findPhonePerson(contacts, state.entities[line.entityId].name)).filter(Boolean);
    if (!away.length) return;
    const chosen = away[Math.floor(Math.random() * away.length)];
    message.extra ??= {};
    message.extra[REACH_EXTRA] = chosen.name;
    // after the reading of this reply is saved; a failure is told by the phone itself
    setTimeout(() => { phoneWindow?.reachOut?.(chosen.name)?.catch(error => logEvent('warn', 'Телефон: сообщение из-за кадра не пришло', error)); }, 500);
  }

  /** «Свайп с пожеланием». */
  async function swipeWithWish({ messageIndex, wish }) {
    if (isGenerationActive()) return;
    swipeWish = wish;
    refreshPrompt();
    try { await knowledgeCallbacks.onLeakSwipe({ messageIndex }); }
    catch (error) { swipeWish = ''; refreshPrompt(); throw error; }
  }

  /** «Дневник» of the drawer: for each one, their thoughts post by post, newest first; those of the last reply come first. */
  function diaryView() {
    const pages = thoughtPages(SillyTavern.getContext().chat ?? [], MESSAGE_EXTRA_KEY);
    const people = new Map();
    for (const page of pages) {
      for (const line of page.lines) {
        const name = state.entities[line.entityId]?.name;
        if (!name || line.entityId === state.ui?.personaId) continue;
        if (!people.has(line.entityId)) people.set(line.entityId, { entityId: line.entityId, name, pages: [] });
        people.get(line.entityId).pages.push({ index: page.index, text: line.text, latest: page === pages[0] });
      }
    }
    return [...people.values()];
  }

  /** Under the last reply: how long it took and what was written down from it. */
  function turnView(chat = SillyTavern.getContext().chat ?? []) {
    const messageIndex = chat.length - 1;
    const message = chat[messageIndex];
    if (!message || message.is_user || message.is_system) return null;
    const speed = settings.showSpeed !== false ? replySpeed(chat, messageIndex) : null;
    const changes = settings.showTurnChanges !== false
      ? state.operations.filter(operation => operation.messageId === String(messageIndex)).map(operation => ({ id: operation.id, text: changeLabel(operation) })) : [];
    const found = message.extra?.[IDEA_EXTRA];
    const idea = found?.about && state.entities[found.entityId] ? { ...found, name: state.entities[found.entityId].name } : null;
    // a swipe is offered under the last reply, the opening post of the chat too
    const canSwipe = typeof SillyTavern.getContext().swipe?.right === 'function';
    return speed || changes.length || idea || canSwipe ? { messageIndex, speed, changes, idea, canSwipe } : null;
  }

  /** «Отменить» of one line: that operation leaves the journal, everything else is replayed without it. */
  async function undoChange({ messageIndex, operationId }) {
    const operation = state.operations.find(item => item.id === operationId);
    if (!operation) throw new Error('Этого изменения уже нет.');
    let next;
    try {
      next = applyOperations(replayBase(state, { ui: structuredClone(state.ui ?? { activeRelationshipId: '' }) }), state.operations.filter(item => item.id !== operationId));
    } catch (error) {
      logEvent('warn', 'Изменение не отменилось', error);
      throw new Error('Это изменение не отменить отдельно: на нём держатся следующие. Отмените сначала их.');
    }
    const ctx = SillyTavern.getContext();
    const marker = messageMarker(ctx.chat?.[messageIndex]);
    if (marker?.operationIds) marker.operationIds = marker.operationIds.filter(id => id !== operationId);
    await commit(next, true);
    await ctx.saveChat?.();
    refreshPrompt();
    notify();
  }

  /** The open chat as the album marks it: { chatId (its file), chat (the character or the group) }. */
  function albumChat() {
    const ctx = SillyTavern.getContext();
    const chatId = String(ctx.getCurrentChatId?.() ?? ctx.chatId ?? '');
    const group = ctx.groupId ? (ctx.groups ?? []).find(item => String(item.id) === String(ctx.groupId)) : null;
    const chat = group?.name ?? ctx.characters?.[ctx.characterId]?.name ?? ctx.name2 ?? '';
    return { chatId, chat: String(chat || chatId) };
  }
  function saveAlbum(change) {
    settings.album = change(normalizeAlbumBook(settings.album));
    context.saveSettingsDebounced();
    notify();
  }
  const albumDay = () => new Date().toISOString().slice(0, 10);

  /** The heart in the «…» menu: the selected words go into the album (one for all chats, the «Альбом» window of the top bar). */
  async function keepMoment(messageIndex, selection) {
    const message = SillyTavern.getContext().chat?.[messageIndex];
    if (!message) return;
    const clock = state.world?.clock ?? {};
    saveAlbum(book => addToAlbum(book, {
      id: uniqueId('moment'), text: selection, speaker: message.name ?? '', ...albumChat(), added: albumDay(),
      when: [clock.day ? `день ${clock.day}` : '', state.knowledge?.scene?.location ?? ''].filter(Boolean).join(', '),
      cast: presentIds(state).map(id => state.entities[id]?.name).filter(Boolean),
    }));
    globalThis.toastr?.success?.('Момент в альбоме (кнопка «Альбом» на верхней панели)', 'Закулисье');
  }

  /** Moments this chat kept in its own album before (state.ui.album) move into the shared one, once. */
  async function moveChatAlbum() {
    try {
      const old = state.ui?.album;
      if (!Array.isArray(old) || !old.length) return;
      const { book, moved } = mergeChatAlbum(settings.album, old, albumChat());
      settings.album = book;
      context.saveSettingsDebounced();
      const next = structuredClone(state);
      delete next.ui.album;
      await commit(next, true);
      if (moved) globalThis.toastr?.info?.(`Моменты этого чата (${moved}) переехали в общий альбом: кнопка «Альбом» на верхней панели`, 'Закулисье');
    } catch (error) { console.error('[Kulisy] The chat album did not move.', error); }
  }

  /** The «Альбом» window: pictures, captions, removing, «Вспомнить» in the chat the moment came from. */
  const albumCallbacks = {
    onAlbumPhoto: async ({ imageDataUrl, caption = '' }) => {
      const image = await uploadWardrobeImage(SillyTavern.getContext(), imageDataUrl, uniqueId('album'), 'kulisy-album');
      saveAlbum(book => addToAlbum(book, { id: uniqueId('moment'), image, caption, added: albumDay(), ...(SillyTavern.getContext().getCurrentChatId?.() ? albumChat() : {}) }));
    },
    onAlbumNote: ({ text, caption = '' }) => {
      saveAlbum(book => addToAlbum(book, { id: uniqueId('moment'), text, caption, added: albumDay(), ...(SillyTavern.getContext().getCurrentChatId?.() ? albumChat() : {}) }));
    },
    onAlbumEdit: ({ id, patch }) => saveAlbum(book => updateAlbumItem(book, id, patch ?? {})),
    onAlbumRemove: ({ id }) => {
      const image = normalizeAlbumBook(settings.album).find(item => item.id === id)?.image;
      saveAlbum(book => removeFromAlbum(book, id));
      if (image) deleteWardrobeImage(SillyTavern.getContext(), image).catch(() => {});
    },
    onAlbumRecall: async ({ id }) => {
      const moment = normalizeAlbumBook(settings.album).find(item => item.id === id);
      if (!moment?.text) throw new Error('Вспомнить можно только момент со словами.');
      if (!settings.enabled) throw new Error('Закулисье выключено.');
      if (moment.chatId && moment.chatId !== albumChat().chatId) throw new Error(`Этот момент из другого чата (${moment.chat || moment.chatId}).`);
      await saveDirection(armCue(directionState(), { id: uniqueId('cue'), kind: 'recall', text: moment.text }, Object.keys(state.entities)));
      globalThis.toastr?.info?.('Вспомнят в следующем ответе', 'Закулисье');
      notify();
    },
  };

  /** Continuity slips the scene chronicler flagged, newest first (dismissed ones are gone from the marker). */
  function openSlips(chat = SillyTavern.getContext().chat ?? []) {
    const slips = [];
    const lastIndex = chat.length - 1;
    chat.forEach((message, messageIndex) => {
      (message?.extra?.[MESSAGE_EXTRA_KEY]?.slips ?? []).forEach((slip, slipIndex) => {
        slips.push({ ...slip, messageIndex, slipIndex, label: SLIP_LABELS[slip.kind] ?? slip.kind, name: slip.entityId ? state.entities[slip.entityId]?.name ?? '' : '', canSwipe: messageIndex === lastIndex });
      });
    });
    return slips.reverse();
  }

  async function forgetLeak(messageIndex, entityId, eventId) {
    const ctx = SillyTavern.getContext();
    const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
    if (!marker?.leaks) return;
    marker.leaks = marker.leaks.filter(leak => !(leak.entityId === entityId && leak.eventId === eventId));
    if (!marker.leaks.length) delete marker.leaks;
    await ctx.saveChat();
  }

  const knowledgeCallbacks = {
    /** Who already knows whom by the lore. Proposals are confirmed; hand-set pairs are never touched. */
    onScanAcquaintances: async () => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const ctx = SillyTavern.getContext();
      const loreContext = await loreAbout(Object.keys(state.entities));
      const proposals = await scanAcquaintances(routedContext(ctx, settings, 'discovery'), state, { loreContext, cardText: cardContext(ctx) });
      const fresh = proposals.filter(item => state.entities[item.firstId] && state.entities[item.secondId]
        && !state.knowledge?.acquaintances?.[pairKey(item.firstId, item.secondId)]);
      if (!fresh.length) {
        globalThis.toastr?.info?.('Новых знакомств по карточкам не найдено.', 'Закулисье');
        return { applied: 0 };
      }
      const rows = fresh.map(item => `<li style="margin:4px 0"><b>${escapeHtml(state.entities[item.firstId].name)} и ${escapeHtml(state.entities[item.secondId].name)}</b> — ${item.status === 'known' ? 'знакомы' : 'встречались, имён не знают'}${item.evidence ? `<br><small>«${escapeHtml(item.evidence)}»</small>` : ''}</li>`).join('');
      const accepted = await ctx.Popup.show.confirm('Знакомства по карточкам',
        `<p>Найдено: ${fresh.length}. Записать? Любое можно потом поправить в досье персонажа.</p><ul style="text-align:left">${rows}</ul>`);
      if (accepted !== ctx.POPUP_RESULT.AFFIRMATIVE) return { applied: 0 };
      let next = state;
      for (const item of fresh) {
        next = applyOperation(next, createOperation('acquaintance.set', { firstId: item.firstId, secondId: item.secondId, status: item.status }, {
          transactionId: uniqueId('manual'), reason: `Знакомство по карточкам${item.evidence ? `: «${item.evidence}»` : ''}`, timestamp: new Date().toISOString(),
        }));
      }
      await commit(next, true);
      return { applied: fresh.length };
    },
    onCreateSecret: payload => createSecretFlow(payload ?? {}),
    /**
     * The button «Взять из карточек»: the model reads the «Отношения» sections and signed links of the heroes' cards and proposes
     * starting feelings; each line is ticked off before it is written. Without the model, the words of the signed links alone.
     */
    onSeedFromCards: async () => {
      const cards = locationLibrary.get().characters ?? [];
      const ctx = SillyTavern.getContext();
      let proposals;
      try {
        if (isGenerationActive()) await waitForGenerationEnd();
        proposals = await scanRelationSeeds(routedContext(ctx, settings, 'discovery'), state, cards);
      } catch (error) {
        logEvent('warn', 'Модель не прочитала отношения в карточках, беру только подписи «Связанных карточек»', error);
        globalThis.toastr?.warning?.(`${error?.message ?? error}. Беру только подписи «Связанных карточек».`, 'Закулисье');
        proposals = null;
      }
      // Lines that would change nothing (already as strong, set by hand) are not offered.
      const useful = proposals ? proposals.filter(line => applySeeds(state, [line]).applied.length) : null;
      if (useful && useful.length) {
        const nameOf = id => state.entities[id]?.name ?? id;
        const labels = new Map((state.config?.scales ?? []).map(scale => [scale.id, scale.label.toLowerCase()]));
        const inputs = useful.map((line, index) => ({
          id: `kulisy-seed-line-${index}`,
          label: `${nameOf(line.from)} → ${nameOf(line.to)}${line.note ? ` (${line.note})` : ''}: ${Object.entries(line.scales).map(([id, value]) => `${labels.get(id) ?? id} ${value}`).join(', ')}`,
          defaultState: true,
        }));
        const popup = new ctx.Popup(
          '<h3>Отношения из карточек</h3><p>Отметьте линии, которые записать. Шкалы, выставленные вручную, не тронутся; любую потом можно поправить.</p>',
          ctx.POPUP_TYPE.CONFIRM, null, { okButton: 'Записать отмеченные', cancelButton: 'Отмена', customInputs: inputs, wide: true, allowVerticalScrolling: true, leftAlign: true },
        );
        const answer = await scrollableInputs(popup).show();
        if (answer !== ctx.POPUP_RESULT.AFFIRMATIVE) return { applied: 0 };
        const chosen = useful.filter((line, index) => popup.inputResults?.get(inputs[index].id));
        const result = applySeeds(state, chosen, { reason: 'Из отношений в карточках' });
        if (!result.applied.length) return { applied: 0 };
        await commit(result.state, true);
        globalThis.toastr?.success?.(`Из карточек взяты отношения: ${result.applied.length} линий.`, 'Закулисье');
        return { applied: result.applied.length };
      }
      const result = seedFromCards(state, cards);
      if (!result.applied.length) {
        globalThis.toastr?.info?.('Добавить нечего: пары уже не ниже того, что в карточках, или в карточках нет отношений к героям этого чата.', 'Закулисье');
        return { applied: 0 };
      }
      await commit(result.state, true);
      globalThis.toastr?.success?.(`Из карточек взяты отношения: ${result.applied.length} линий.`, 'Закулисье');
      return { applied: result.applied.length };
    },
    onStripAutoSecrets: () => stripAutoSecrets(),
    onFoldEvents: () => foldDuplicateEvents(),
    onSetScene: async ({ presentIds: ids, location }) => {
      const payload = { presentIds: ids ?? presentIds(state) };
      if (location != null) payload.location = String(location);
      await setSceneByHand(payload, 'Сцена поправлена вручную');
    },
    onTogglePresent: async ({ characterId: id, present }) => {
      requireCharacter(id);
      const ids = new Set(presentIds(state));
      if (present) ids.add(id); else ids.delete(id);
      await setSceneByHand({ presentIds: [...ids] }, `${state.entities[id].name} ${present ? 'в сцене' : 'уходит со сцены'}`, [id, present]);
    },
    onAddEvent: async ({ text, witnessIds = [], secret = false, location }) => {
      const clean = String(text ?? '').trim();
      if (!clean) throw new Error('Опишите событие.');
      await manualKnowledge('event.add', {
        item: { id: uniqueId('event'), text: clean, witnessIds, ...(secret ? { secret: true } : {}), ...(location ? { location } : {}), createdAt: new Date().toISOString() },
      }, `Событие вручную: ${clean}`);
    },
    onUpdateEvent: async ({ eventId, changes }) => {
      requireEvent(eventId);
      await manualKnowledge('event.update', { eventId, changes }, 'Событие поправлено вручную');
    },
    onRemoveEvent: async ({ eventId }) => {
      const event = requireEvent(eventId);
      await manualKnowledge('event.remove', { eventId }, `Событие удалено: ${event.text}`);
    },
    onToggleKnowledge: async ({ kind, itemId, disabled }) => {
      await manualKnowledge('knowledge.toggle', { kind: kind === 'learned' ? 'learned' : 'event', itemId, disabled: Boolean(disabled) },
        disabled ? 'Выключено вручную' : 'Включено вручную');
    },
    onAddLearned: async ({ eventId, entityId, source = 'told', fromId }) => {
      const event = requireEvent(eventId);
      requireCharacter(entityId);
      if (howKnows(state, entityId, event)) throw new Error(`${state.entities[entityId].name} уже знает об этом.`);
      await manualKnowledge('learned.add', {
        item: { id: uniqueId('learned'), eventId, entityId, source: source === 'rumor' ? 'rumor' : 'told', ...(fromId ? { fromId } : {}) },
      }, `${state.entities[entityId].name} знает: ${event.text}`);
    },
    /** The secrets page: one click says who knows. Lorebook secrets keep knowers as witnesses. */
    onSetSecretKnower: async ({ eventId, entityId, knows }) => {
      const event = requireEvent(eventId);
      requireCharacter(entityId);
      const name = state.entities[entityId].name;
      const how = howKnows(state, entityId, event);
      if (knows && !how) {
        if (event.lore) await manualKnowledge('event.update', { eventId, changes: { witnessIds: [...event.witnessIds, entityId] } }, `${name} знает секрет: ${event.text}`);
        else await manualKnowledge('learned.add', { item: { id: uniqueId('learned'), eventId, entityId, source: 'told' } }, `${name} знает секрет: ${event.text}`);
      } else if (!knows && how) {
        if (how.source === 'seen') await manualKnowledge('event.update', { eventId, changes: { witnessIds: event.witnessIds.filter(id => id !== entityId) } }, `${name} не знает секрет: ${event.text}`);
        else if (how.learnedId) await manualKnowledge('learned.remove', { learnedId: how.learnedId }, `${name} не знает секрет: ${event.text}`);
      }
      refreshPrompt();
    },
    onRemoveLearned: async ({ learnedId }) => {
      await manualKnowledge('learned.remove', { learnedId }, 'Знание убрано вручную');
    },
    onSetAcquaintance: async ({ firstId, secondId, status }) => {
      requireCharacter(firstId);
      requireCharacter(secondId);
      await manualKnowledge('acquaintance.set', { firstId, secondId, status: status ?? null },
        `Знакомство: ${state.entities[firstId].name} и ${state.entities[secondId].name} — ${status ?? 'по канону'}`);
    },
    /** "He knows": the leak was fine after all — record how, drop the flag. */
    onLeakKnows: async ({ messageIndex, entityId, eventId, source = 'told' }) => {
      const event = requireEvent(eventId);
      requireCharacter(entityId);
      if (!howKnows(state, entityId, event)) {
        await manualKnowledge('learned.add', { item: { id: uniqueId('learned'), eventId, entityId, source: source === 'rumor' ? 'rumor' : 'told' } },
          `${state.entities[entityId].name} знает (отмечено на утечке): ${event.text}`);
      }
      await forgetLeak(messageIndex, entityId, eventId);
      notify();
    },
    /** By hand (dossier): not bound to a message, so no swipe takes it back. dead: false = alive again. */
    onSetDeath: async ({ entityId, dead = true, note = '' }) => {
      requireCharacter(entityId);
      const name = state.entities[entityId].name;
      await manualKnowledge('death.set', { entityId, dead: Boolean(dead), note }, dead ? `${name}: умер(ла)${note ? ` — ${note}` : ''}` : `${name}: снова жив(а)`);
      refreshPrompt();
      notify();
    },
    /** From the plaque: journaled with that message, so deleting or re-checking it takes the death back. */
    onDeathConfirm: async ({ messageIndex, entityId }) => {
      requireCharacter(entityId);
      const ctx = SillyTavern.getContext();
      const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
      const proposal = marker?.deaths?.find(death => death.entityId === entityId);
      if (!marker || !proposal) throw new Error('Отметка уже снята.');
      const operation = createOperation('death.set', { entityId, dead: true, note: proposal.note ?? '' }, {
        transactionId: marker.transactionId ?? uniqueId('death'), messageId: String(messageIndex), messageIndex,
        id: uniqueId('analysis'), reason: `${state.entities[entityId].name}: умер(ла)${proposal.note ? ` — ${proposal.note}` : ''}`, timestamp: new Date().toISOString(),
      });
      marker.operationIds = [...(marker.operationIds ?? []), operation.id];
      await commit(applyOperation(state, operation), true);
      await forgetDeath(messageIndex, entityId);
      refreshPrompt();
      notify();
    },
    /** From the plaque: the secret is learned with that message, so deleting it takes this back. */
    onRevealConfirm: async ({ messageIndex, entityId, eventId }) => {
      const event = requireEvent(eventId);
      requireCharacter(entityId);
      const ctx = SillyTavern.getContext();
      const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
      const proposal = marker?.reveals?.find(reveal => reveal.entityId === entityId && reveal.eventId === eventId);
      if (!marker || !proposal) throw new Error('Отметка уже снята.');
      if (!howKnows(state, entityId, event)) {
        const operation = createOperation('learned.add', {
          item: { id: uniqueId('learned'), eventId, entityId, source: proposal.source === 'rumor' ? 'rumor' : 'told', ...(proposal.fromId ? { fromId: proposal.fromId } : {}) },
        }, {
          transactionId: marker.transactionId ?? uniqueId('reveal'), messageId: String(messageIndex), messageIndex,
          id: uniqueId('analysis'), reason: `${state.entities[entityId].name} узнаёт секрет: ${event.text}`, timestamp: new Date().toISOString(),
        });
        marker.operationIds = [...(marker.operationIds ?? []), operation.id];
        await commit(applyOperation(state, operation), true);
      }
      await forgetReveal(messageIndex, entityId, eventId);
      refreshPrompt();
      notify();
    },
    /** From the «Сцена» plaque: action 'back' returns a hero, 'away' takes one off, 'ok' closes the plaque. */
    onSceneMove: async ({ action, messageIndex, entityId }) => {
      if (action !== 'ok') await knowledgeCallbacks.onTogglePresent({ characterId: entityId, present: action === 'back' });
      await forgetSceneMove(messageIndex, action === 'ok' ? '' : entityId);
      refreshPrompt();
      notify();
    },
    onRevealDismiss: async ({ messageIndex, entityId, eventId }) => {
      await forgetReveal(messageIndex, entityId, eventId);
      notify();
    },
    /** From the plaque: journaled with that message, so deleting or re-checking it takes the quest change back. */
    onQuestHintConfirm: async ({ messageIndex, hintId }) => {
      const ctx = SillyTavern.getContext();
      const marker = ctx.chat?.[messageIndex]?.extra?.[MESSAGE_EXTRA_KEY];
      const record = marker?.records?.find(item => item.id === hintId);
      if (record) { await acceptRecordHint(marker, messageIndex, record); return; }
      const hint = marker?.quests?.find(item => item.id === hintId);
      if (!marker || !hint) throw new Error('Отметка уже снята.');
      const meta = reason => ({ transactionId: marker.transactionId ?? uniqueId('quest'), messageId: String(messageIndex), messageIndex, id: uniqueId('analysis'), reason, timestamp: new Date().toISOString() });
      const quest = questsOf(state).find(item => item.id === hint.questId);
      const operations = [];
      if (hint.kind === 'new') {
        operations.push(createOperation('quest.add', { item: { id: questId(), name: hint.name, text: hint.text, steps: hint.steps ?? [] } }, meta(`Новый квест: ${hint.name}`)));
      } else if (hint.kind === 'makeover') {
        if (!state.entities[hint.entityId]) throw new Error('Этого героя уже нет.');
        operations.push(createOperation('makeover.add', { entityId: hint.entityId, item: { id: uniqueId('makeover'), text: hint.text, was: hint.was ?? '', knownBy: hint.knownBy ?? [] } }, meta(`Перемена облика: ${hint.text}`)));
      } else if (hint.kind === 'stage') {
        operations.push(createOperation('intimacy.set', { stage: hint.to, why: hint.why ?? '' }, meta(`Стадия близости: ${stageOf(hint.to)?.label ?? hint.to}`)));
      } else if (hint.kind === 'step') {
        if (!quest) throw new Error('Квест уже удалён.');
        operations.push(createOperation('quest.step', { questId: quest.id, stepId: hint.stepId, done: true }, meta(`Квест «${quest.name}»: шаг выполнен`)));
      } else if (hint.kind === 'end') {
        if (!quest) throw new Error('Квест уже удалён.');
        const label = hint.status === 'done' ? 'выполнен' : 'провален';
        operations.push(createOperation('quest.update', { questId: quest.id, changes: { status: hint.status, outcome: hint.note ?? '' } }, meta(`Квест «${quest.name}» ${label}`)));
        for (const shift of cleanShifts(closingShifts(quest, hint.status), state)) {
          operations.push(createOperation('scale.delta', { relationshipId: shift.relationshipId, scaleId: shift.scaleId, value: shift.value }, meta(`Квест «${quest.name}» ${label}: сдвиг отношений`)));
        }
      }
      marker.operationIds = [...(marker.operationIds ?? []), ...operations.map(operation => operation.id)];
      await commit(applyOperations(state, operations), true);
      await forgetQuestHint(messageIndex, hintId);
      refreshPrompt();
      notify();
      if (hint.kind === 'stage') await diceResend();
    },
    onQuestHintDismiss: async ({ messageIndex, hintId }) => {
      await forgetQuestHint(messageIndex, hintId);
      notify();
    },
    onDeathDismiss: async ({ messageIndex, entityId }) => {
      await forgetDeath(messageIndex, entityId);
      notify();
    },
    onLeakDismiss: async ({ messageIndex, entityId, eventId }) => {
      await forgetLeak(messageIndex, entityId, eventId);
      notify();
    },
    /** Only the last reply can be swiped in SillyTavern. */
    onLeakSwipe: async ({ messageIndex }) => {
      const ctx = SillyTavern.getContext();
      if (messageIndex !== (ctx.chat?.length ?? 0) - 1) throw new Error('Свайпнуть можно только последний ответ.');
      if (typeof ctx.swipe?.right !== 'function') throw new Error('Эта версия SillyTavern не даёт расширениям свайпать. Свайпните ответ вручную.');
      await ctx.swipe.right(null, { message: ctx.chat[messageIndex] });
    },
  };

  /** The picture model, with a time limit: a request that never comes back must not stall a whole batch. */
  const PICTURE_TIMEOUT_MS = 120_000;
  /** The model that describes personas: '' (as the pictures of the wardrobe), 'main', or 'profile:<id>'. */
  function personaLookValue() {
    const own = settings.personaLook;
    if (own?.mode === 'main') return 'main';
    if (own?.mode === 'profile' && own.profileId) return `profile:${own.profileId}`;
    return '';
  }

  function askPicture(dataUrl, prompt, options = {}) {
    return withBusy('Описываю картинку…', () => new Promise((resolve, reject) => {
      const limit = options.timeoutMs || PICTURE_TIMEOUT_MS;
      const timer = setTimeout(() => reject(new Error(`Модель для картинок не ответила за ${Math.round(limit / 60000)} мин. Проверьте её в «Настройки → Модели и API → Картинки».`)), limit);
      Promise.resolve()
        .then(() => askAboutImage(SillyTavern.getContext(), options.persona && personaLookValue() ? visionSettings({ ...settings.wardrobeVision, ...settings.personaLook }) : settings.wardrobeVision, dataUrl, prompt, { maxTokens: options.maxTokens }))
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    }));
  }

  // what hangs on a removed card outside the library: the tavern persona, its chats, names, clans
  const cardWipe = createCardWipe({
    library: locationLibrary,
    context: () => SillyTavern.getContext(),
    personas: personaApi,
    get encyclopedia() { return encyclopedia; },
    settings: () => settings,
    save: () => context.saveSettingsDebounced(),
    changeNames: change => saveNames(change),
    getState: () => state,
    replaceState: next => commit(next, true),
  });
  const libraryCallbacks = createLibraryCallbacks({
    library: locationLibrary,
    cardTraces: cards => cardWipe.traces(cards),
    forgetTraces: (cards, found, options) => cardWipe.forget(cards, found, options),
    chatList,
    // a card changed its world, or another persona of a world was switched on: the open chat of that world follows
    worldsChanged: async () => { asking = ''; decided.clear(); await enterWorldSafely(); refreshPrompt(); notify(); },
    getState: () => state,
    commitOperations: operations => commit(applyOperations(state, operations), true),
    replaceState: next => commit(next, true),
    confirm: async (title, text) => {
      const ctx = SillyTavern.getContext();
      return (await ctx.Popup.show.confirm(title, escapeHtml(text).replace(/\n/g, '<br>'))) === ctx.POPUP_RESULT.AFFIRMATIVE;
    },
    notify: text => globalThis.toastr?.success?.(text, 'Закулисье'),
    // Pictures of places and things: the same server folder rules and the same picture model as the wardrobe.
    // In the folder, a thing's picture goes to «Гардероб/Унисекс/Предметы»; places and the rest stay in the library folder.
    upload: (dataUrl, name, kind) => (settings.imageStorage === 'folder' && kind === 'items'
      ? uploadToTree(SillyTavern.getContext(), dataUrl, treeDirFor({ gender: 'unisex', category: 'things' }), name)
      : uploadWardrobeImage(SillyTavern.getContext(), dataUrl, name, LIBRARY_IMAGE_FOLDER, settings.imageStorage)),
    removeImage: path => deleteWardrobeImage(SillyTavern.getContext(), path),
    imageForModel: path => storedImageForModel(path),
    inbox: { list: () => listInbox('library') },
    /** A persona card's new picture becomes the persona's avatar in SillyTavern. */
    setPersonaAvatar: async (avatar, dataUrl) => { await personaApi.setImage(avatar, dataUrl); notify(); },
    /** The picture of a persona as SillyTavern keeps it. */
    avatarForModel: async avatar => {
      const response = await fetch(`/User Avatars/${encodeURIComponent(avatar)}`);
      if (!response.ok) throw new Error('Картинка персоны в таверне не найдена.');
      const blob = await response.blob();
      return shrinkDataUrl(await fileToDataUrl(new File([blob], 'persona', { type: blob.type || 'image/png' })), VISION_MAX_SIDE);
    },
    prepareImage: dataUrl => shrinkDataUrl(dataUrl, VISION_MAX_SIDE),
    lightImage: dataUrl => shrinkDataUrl(dataUrl, VISION_MAX_SIDE, { jpeg: true }),
    ask: (dataUrl, prompt, options) => askPicture(dataUrl, prompt, options),
    names: { get: () => normalizeNames(settings.nameLibrary), change: change => saveNames(change) },
    translateSections: (sections, onProgress) => translateSections(routedContext(SillyTavern.getContext(), settings, 'translation'), sections, onProgress),
    log: (level, text, error) => logEvent(level, text, error),
  });

  // The encyclopedia of worlds (own file in user/files, see worlds-store.js); pictures of its cards go the same way as the library's.
  // The corrections the user made in the help window (a small file of their own in the user files of the tavern).
  const helpStore = createHelpStore({
    context: () => SillyTavern.getContext(),
    // pictures of the cards: shrunk to a readable size and kept with the other pictures of the encyclopedia
    // a GIF goes as it is: drawing it through a canvas would stop the animation
    upload: async dataUrl => uploadFullImage(SillyTavern.getContext(), /^data:image\/gif/i.test(dataUrl) ? dataUrl : await shrinkDataUrl(dataUrl, 1600), uniqueId('help'), LIBRARY_IMAGE_FOLDER, settings.imageStorage),
    drop: path => deleteWardrobeImage(SillyTavern.getContext(), path),
  });
  /** Card id → the name of its race: a record of the card's own world. Empty until the encyclopedia is read. */
  function cardRaces() {
    const out = new Map();
    try {
      if (encyclopedia.status !== 'ready') return out;
      const races = new Map(liveData(encyclopedia.data).entries.map(entry => [entry.id, entry]));
      for (const card of locationLibrary.get().characters ?? []) {
        const race = card.raceId ? races.get(card.raceId) : null;
        if (race && race.worldId === card.worldId) out.set(card.id, race.name);
      }
    } catch (error) { logEvent('warn', 'Расы героев не прочитаны', error); }
    return out;
  }
  /** Who narrates the open chat: the character, or the members of the group. */
  function currentNarratorIds() {
    const ctx = SillyTavern.getContext();
    const group = ctx.groupId ? (ctx.groups ?? []).find(item => String(item.id) === String(ctx.groupId)) : null;
    return group ? [...(group.members ?? [])] : [ctx.characters?.[ctx.characterId]?.avatar].filter(Boolean);
  }

  /** The places of the encyclopedia the chronicler may put the scene in. */
  function chroniclePlaces() {
    try {
      if (encyclopedia.status !== 'ready') return [];
      return placesForChronicle(liveData(encyclopedia.data), encyclopedia.selection(), currentNarratorIds());
    } catch (error) { logEvent('warn', 'Места энциклопедии не переданы летописцу', error); return []; }
  }
  /** What cannot be in the worlds of this chat: the chronicler holds the reply against it (a slip «правила мира»). */
  function chronicleRules() {
    try {
      if (encyclopedia.status !== 'ready') return '';
      return rulesForChronicle(liveData(encyclopedia.data), encyclopedia.selection(), currentNarratorIds());
    } catch (error) { logEvent('warn', 'Правила мира не переданы летописцу', error); return ''; }
  }
  /** A mark of «Локации»: remembered in the chat; «Мы здесь» also moves the scene of the chat to that place. */
  async function markPlaceFromDrawer(entryId, mode, on) {
    await encyclopedia.markPlace(entryId, mode, on);
    const record = on && mode === 'here' ? chroniclePlaces().find(item => item.id === entryId) : null;
    if (record) {
      let next = state;
      const operations = [];
      const metadata = { transactionId: uniqueId('place'), reason: `Мы здесь: ${record.name}`, timestamp: new Date().toISOString() };
      const api = {
        state: () => next, library: locationLibrary.get(), places: chroniclePlaces(),
        add: (type, payload) => { const operation = createOperation(type, payload, metadata); operations.push(operation); next = applyOperations(next, [operation]); },
      };
      materializeSceneLocation(api, materializePlace({ place: { new: { name: record.name, traits: [] } } }, api));
      if (operations.length) await commit(next, true);
    }
    refreshPrompt();
    notify();
  }
  const encyclopedia = createEncyclopedia({
    store: worldsStore,
    context: () => SillyTavern.getContext(),
    onChange: () => { storeChanged(); refreshPromptSoon(); },
    onPinsChange: () => syncPins(),
    library: locationLibrary,
    settings: () => settings,
    saveSettings: () => context.saveSettingsDebounced(),
    // its limit is what is left of the common volume on this turn
    promptSettings: () => ({ ...settings.encyclopedia, tokens: Math.max(200, volumes.encyclopedia ?? normalizeBudget(settings.promptBudget)) }),
    // many small pieces: the symbols per token learnt for this model, without a request for each
    count: text => tokenCounter.estimate(text),
    // new facts about places from the last posts: one request to the auxiliary model, only on a press of the button
    findFacts: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return findPlaceFacts(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    // the last post of the chat (a user's or a reply): the trip is guessed from it
    lastReply: () => {
      const chat = SillyTavern.getContext().chat ?? [];
      for (let index = chat.length - 1; index >= 0; index -= 1) if (chat[index] && !chat[index].is_system) return { index, text: String(chat[index].mes ?? '') };
      return null;
    },
    // the story's clock, the season and the weather now: a trip starts from them and is measured by them
    travelContext: () => {
      const clock = state.world?.clock ?? {};
      const calendar = calendarOf(state);
      const cal = clockOf(calendar);
      const date = dateOfDay(calendar, clock.day);
      const season = cal.custom && date ? cal.seasonOf(cal.monthOf(date))?.name ?? '' : '';
      return {
        day: clock.day || 0, time: clock.time ?? '', part: clock.part ?? '', season, weather: currentWeather(state)?.kind ?? '',
        seasons: (cal.seasons ?? []).map(item => item.name),
      };
    },
    // the last posts, the place of the scene and who narrates: what the planner looks at
    sceneContext: () => {
      const ctx = SillyTavern.getContext();
      const messages = (ctx.chat ?? []).filter(message => message && !message.is_system).slice(-40).map(message => String(message.mes ?? ''));
      const group = ctx.groupId ? (ctx.groups ?? []).find(item => String(item.id) === String(ctx.groupId)) : null;
      const narratorIds = group ? [...(group.members ?? [])] : [ctx.characters?.[ctx.characterId]?.avatar].filter(Boolean);
      // everyone on stage, the persona too: a secret goes to the ones who know it when one of them is here
      const present = presentIds(state).flatMap(id => [state.entities?.[id]?.name, ...(state.entities?.[id]?.aliases ?? [])]).filter(Boolean);
      const card = (state.world?.locations ?? []).find(item => item.id === state.knowledge?.scene?.locationId);
      const place = [...new Set([card?.name, state.knowledge?.scene?.location].filter(Boolean))].join('; ');
      return { messages, place, narratorIds, present, persona: personaNames() };
    },
    narrators: () => (SillyTavern.getContext().characters ?? []).filter(item => item?.avatar).map(item => ({ id: item.avatar, name: item.name })),
  });
  // A change of the encyclopedia re-plans the block once, after the current step.
  let promptLater = false;
  function refreshPromptSoon() {
    if (promptLater) return;
    promptLater = true;
    queueMicrotask(() => { promptLater = false; try { refreshPrompt(); } catch (error) { console.error('[Kulisy] Prompt refresh after an encyclopedia change failed.', error); } });
  }
  const encyclopediaCallbacks = createEncyclopediaCallbacks({
    encyclopedia,
    library: locationLibrary,
    upload: (dataUrl, name) => uploadWardrobeImage(SillyTavern.getContext(), dataUrl, name, LIBRARY_IMAGE_FOLDER, settings.imageStorage),
    uploadFull: (dataUrl, name) => uploadFullImage(SillyTavern.getContext(), dataUrl, name, LIBRARY_IMAGE_FOLDER, settings.imageStorage),
    uploadIcon: async (dataUrl, name) => uploadFullImage(SillyTavern.getContext(), await shrinkDataUrl(dataUrl, 96, { force: true }), name, LIBRARY_IMAGE_FOLDER, settings.imageStorage),
    removeImage: path => deleteWardrobeImage(SillyTavern.getContext(), path),
    log: (level, text, error) => logEvent(level, text, error),
    translateSections: (sections, onProgress) => translateSections(routedContext(SillyTavern.getContext(), settings, 'translation'), sections, onProgress),
    // several cards at once only with a translation model of its own: the chat's model takes one request at a time
    translateParallel: () => (ownModelFor(settings, 'translation') ? 4 : 1),
    ask: (dataUrl, prompt, options) => askPicture(dataUrl, prompt, options),
    imageForModel: path => storedImageForModel(path),
    fillNames: async entries => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return fillNameForms(routedContext(SillyTavern.getContext(), settings, 'generation'), entries);
    },
    /** Siesta checks the translation of a section: the Russian original against the English text (the model sees both only now, on request). */
    checkTranslation: async ({ name, title, ru, en }) => {
      const request = translationCheckMessages({ name, title, ru, en, character: SIESTA.character });
      const raw = await withBusy('Сиеста проверяет перевод…', () => routedContext(SillyTavern.getContext(), settings, 'ask').generateRaw({ prompt: request, trimNames: false }));
      const answer = plainAnswer(raw).trim();
      if (!answer) throw new Error('Модель прислала пустой ответ.');
      return answer;
    },
  });
  // The file of a whole world, and the inbox an AI writes into (tools/zk.mjs): the windows reach both through the encyclopedia.
  encyclopedia.exchange = createExchange({
    encyclopedia,
    library: locationLibrary,
    context: () => SillyTavern.getContext(),
    upload: (dataUrl, name) => uploadFullImage(SillyTavern.getContext(), dataUrl, name, LIBRARY_IMAGE_FOLDER, settings.imageStorage),
    imageUrl,
    onNews: text => { globalThis.toastr?.info(text, 'Закулисье: входящие от ИИ', { timeOut: 12000 }); notify(); },
    // a calendar of a world sent by the AI goes into the library of calendars; the open chat of that world takes it
    calendars: {
      get: () => normalizeSystems(settings.calendarSystems),
      set: list => { settings.calendarSystems = normalizeSystems(list); context.saveSettingsDebounced(); enterWorldSafely(); notify(); },
    },
  });
  // looked into at the start and each time the person comes back to the tavern (from the window where the AI works)
  let inboxSeen = 0;
  const lookIntoInbox = () => {
    if (!settings.enabled || document.visibilityState === 'hidden' || Date.now() - inboxSeen < 4000) return;
    inboxSeen = Date.now();
    encyclopedia.exchange.check().catch(error => logEvent('warn', 'Входящие энциклопедии не разобраны', error));
  };
  window.addEventListener('focus', lookIntoInbox);
  document.addEventListener('visibilitychange', lookIntoInbox);
  setTimeout(lookIntoInbox, 3000);

  // Whatever waits to be saved goes to the file when the page is left.
  const flushEncyclopedia = () => { encyclopedia.flush().catch(() => {}); };
  window.addEventListener('pagehide', flushEncyclopedia);
  encyclopedia.load(); // read the file now, so the first reply already has the encyclopedia
  journeySection.suggest = () => (settings.enabled ? encyclopedia.journeyHint() : null);

  const worldCallbacks = createWorldCallbacks({
    getState: () => state,
    commitOperations: operations => commit(applyOperations(state, operations), true),
    replaceState: next => commit(next, true),
    chat: () => SillyTavern.getContext().chat,
    saveChat: () => SillyTavern.getContext().saveChat(),
    lastingCards: cardIds => lastingCards(wardrobeStore.get(), cardIds),
    markerKey: MESSAGE_EXTRA_KEY,
    input: (title, text, value) => SillyTavern.getContext().Popup.show.input(escapeHtml(title), escapeHtml(text), value),
    swipe: messageIndex => knowledgeCallbacks.onLeakSwipe({ messageIndex }),
    editMessage: messageIndex => {
      const edit = document.querySelector(`#chat .mes[mesid="${Number(messageIndex)}"] .mes_edit`);
      if (!edit) throw new Error('Сообщение не найдено на экране: прокрутите к нему и нажмите «Изменить».');
      edit.click();
    },
    reminders,
    openStudio: (tab, options) => studio.show(tab, options),
    refresh: () => { refreshPrompt(); notify(); },
  });

  // The folder «Гардероб» (wardrobe-inbox.js): how many pictures wait there. Checked at start,
  // when the tab comes back into focus (after dropping files in Explorer) and after an import.
  function refreshInbox() {
    if (inboxChecking) return inboxChecking;
    inboxChecking = (async () => {
      let next = { available: false, count: 0, places: [], things: 0, reason: '' };
      let library = { available: false, count: 0, reason: '' };
      try {
        const plugin = await folderStorageStatus();
        if (!plugin.installed) { next.reason = 'no-plugin'; library.reason = 'no-plugin'; }
        else if (!plugin.ready) { next.reason = 'no-folder'; library.reason = 'no-folder'; }
        else {
          if (!inboxPrepared) { await prepareInbox(SillyTavern.getContext(), inboxDirectories()); inboxPrepared = true; }
          try {
            const tidied = await tidyOldShelves({
              getWardrobe: () => wardrobeStore.get(),
              setWardrobe: value => wardrobeStore.set(value),
              list: () => listInbox(),
              move: (path, dir) => moveTreeImage(SillyTavern.getContext(), path, dir),
              log: (level, text, error) => logEvent(level, text, error),
            });
            if (tidied.moved || tidied.failed) logEvent('info', `Старые папки гардероба: переложено ${tidied.moved}, не вышло ${tidied.failed}`);
            await removeOldShelfFolders(SillyTavern.getContext());
          } catch (error) {
            logEvent('warn', 'Старые папки гардероба не разобраны', error);
          }
          const listed = await listInbox();
          const clothes = newTreeFiles(listed, wardrobeStore.get().cards);
          const things = [];
          // where the new pictures lie: the wardrobe page tells the sections and badges them
          const places = clothes.map(file => { const { shelf, gender, category } = placeFromPath(file.path); return { shelf, gender, category }; });
          next = { available: true, count: clothes.length + things.length, places, things: things.length, reason: '' };
          // The library tree needs the plugin 0.4.0: an older one would lay the library's folders out inside «Гардероб».
          const [major, minor] = String(plugin.version ?? '').split('.').map(Number);
          if (!(major > 0 || minor >= 4)) library.reason = 'old-plugin';
          else {
            try {
              await prepareInbox(SillyTavern.getContext(), libraryDirectories(locationLibrary.get()), 'library');
              library = { available: true, count: newLibraryFiles(await listInbox('library'), locationLibrary.get()).length, reason: '' };
            } catch (error) {
              library.reason = 'error';
              logEvent('warn', 'Папку «Библиотека» не удалось проверить', error);
            }
          }
        }
      } catch (error) {
        // A plugin older than 0.3.0 has no tree: the rest of the folder storage still works.
        next = { available: false, count: 0, reason: 'error' };
        library = { available: false, count: 0, reason: 'error' };
        logEvent('warn', 'Папку «Гардероб» не удалось проверить', error);
      }
      const same = (a, b) => a.available === b.available && a.count === b.count && a.reason === b.reason && JSON.stringify(a.places ?? []) === JSON.stringify(b.places ?? []) && (a.things ?? 0) === (b.things ?? 0);
      const changed = !same(next, inboxInfo) || !same(library, libraryInboxInfo);
      inboxInfo = next;
      libraryInboxInfo = library;
      if (changed) notify();
      return inboxInfo;
    })().finally(() => { inboxChecking = null; });
    return inboxChecking;
  }
  globalThis.addEventListener?.('focus', () => { refreshInbox().catch(() => {}); });
  refreshInbox().catch(() => {});

  const wardrobeCallbacks = createWardrobeCallbacks({
    store: wardrobeStore,
    getState: () => state,
    fixedOf: entityId => fixedNow()[entityId] ?? [],
    commitOperations: operations => commit(applyOperations(state, operations), true),
    confirm: async (title, text) => {
      const ctx = SillyTavern.getContext();
      return (await ctx.Popup.show.confirm(title, escapeHtml(text))) === ctx.POPUP_RESULT.AFFIRMATIVE;
    },
    // In the folder, a wardrobe picture goes into its section folder of «Гардероб», named after the card.
    upload: (dataUrl, name, card) => (settings.imageStorage === 'folder'
      ? uploadToTree(SillyTavern.getContext(), dataUrl, treeDirFor(card), card?.name || 'картинка')
      : uploadWardrobeImage(SillyTavern.getContext(), dataUrl, name)),
    relocate: (path, dir) => moveTreeImage(SillyTavern.getContext(), path, dir),
    isTreeImage,
    treeDirOf,
    inbox: { list: () => listInbox() },
    isWardrobeFile: path => /(^|\/)(kulisy-images\/wardrobe|kulisy-wardrobe)\//.test(path),
    // the closets of the library cards hold ids of wardrobe pieces and looks: they are emptied with the wardrobe
    clearClosets: () => {
      const library = locationLibrary.get();
      if (!(library.characters ?? []).some(card => card.closet)) return;
      locationLibrary.set({ ...library, characters: library.characters.map(({ closet, ...card }) => card) });
    },
    clearPictures: async () => {
      const result = await clearWardrobePictures(SillyTavern.getContext());
      logEvent('info', `Гардероб очищен: картинок удалено ${result.deleted}, не вышло ${result.failed}`);
      await refreshInbox();
      return result;
    },
    // The old folder «Гардероб/Вещи» is gone: nothing waits there any more.
    things: {
      pending: () => [],
      import: (files, options) => libraryCallbacks.onLibraryImportThings({ files, ...options }),
    },
    removeImage: path => deleteWardrobeImage(SillyTavern.getContext(), path),
    imageForModel: path => storedImageForModel(path),
    ask: (dataUrl, prompt) => askPicture(dataUrl, prompt),
    translateSections: (sections, onProgress) => translateSections(routedContext(SillyTavern.getContext(), settings, 'translation'), sections, onProgress),
    log: (level, text, error) => logEvent(level, text, error),
  });

  const horaeCallbacks = createHoraeCallbacks({
    getState: () => state,
    commitOperations: operations => commit(applyOperations(state, operations), true),
    chat: () => SillyTavern.getContext().chat,
    saveChat: () => SillyTavern.getContext().saveChat(),
    chronicle: chronicleState,
    saveChronicle,
    chronicleConfig: () => chronicleConfig(settings.chronicle),
    library: locationLibrary,
    createEntity: name => createEntity(name),
    // Same as SillyTavern's /unhide does to the row: the message is shown and sent again.
    markShown: index => document.querySelector(`#chat .mes[mesid="${Number(index)}"]`)?.setAttribute('is_system', 'false'),
    log: (level, text, error) => logEvent(level, text, error),
  });

  const chronicleRunner = createChronicleRunner({
    settings: () => settings,
    saveSettings: () => context.saveSettingsDebounced(),
    chronicle: chronicleState,
    save: saveChronicle,
    chat: () => SillyTavern.getContext().chat,
    busy: () => isGenerationActive(),
    saveChat: () => SillyTavern.getContext().saveChat(),
    context: () => routedContext(SillyTavern.getContext(), settings, 'analysis'),
    persona: () => state.entities[state.ui?.personaId]?.name ?? '',
    // the names the chronicle uses for the list of a scene, and the other names of each (to check the summary names them)
    cast: () => Object.values(state.entities ?? {}).map(entity => entity.name).filter(Boolean),
    onScene: payload => applySceneEvents(payload),
    onSceneGone: sceneId => dropSceneEvents(sceneId),
    dropReplyEvents: () => dropReplyEvents(),
    aliases: name => { const id = resolveEntityId(state, name); return id ? [state.entities[id]?.name, ...(state.entities[id]?.aliases ?? [])].filter(Boolean) : []; },
    isGenerating: () => isGenerationActive(),
    waitForGeneration: () => waitForGenerationEnd(),
    chatKey: () => `${SillyTavern.getContext().getCurrentChatId()}:${chatEpoch}`,
    confirm: async (title, text) => {
      const ctx = SillyTavern.getContext();
      return (await ctx.Popup.show.confirm(title, escapeHtml(text))) === ctx.POPUP_RESULT.AFFIRMATIVE;
    },
    refresh: () => refreshPrompt(),
    notify: text => globalThis.toastr?.info?.(text, 'Закулисье'),
    warn: text => globalThis.toastr?.warning?.(text, 'Закулисье', { timeOut: 12000 }),
    log: (level, text, error) => logEvent(level, text, error),
  });

  /**
   * Empty genders from the characters' own words (the cards, the card of the tavern, the persona
   * description), by pronouns, no model request. A gender chosen in the dossier stays.
   */
  let genderRun = null;
  function fillGenders() {
    if (genderRun) return genderRun;
    const epoch = chatEpoch;
    genderRun = (async () => {
      try {
        const ctx = SillyTavern.getContext();
        const extra = {};
        const cards = ctx.groupId
          ? ((ctx.groups ?? []).find(item => String(item.id) === String(ctx.groupId))?.members ?? []).map(avatar => (ctx.characters ?? []).find(character => character?.avatar === avatar)).filter(Boolean)
          : (ctx.characters?.[ctx.characterId] ? [ctx.characters[ctx.characterId]] : []);
        for (const card of cards) {
          const entity = Object.values(state.entities).find(item => namesMatch(item.name, card.name));
          if (entity) extra[entity.id] = `${card.description ?? card.data?.description ?? ''}\n${card.personality ?? card.data?.personality ?? ''}`;
        }
        const personaId = state.ui?.personaId;
        if (personaId) extra[personaId] = String(ctx.powerUserSettings?.persona_description ?? '');
        for (const entityId of cardsByEntity(state, locationLibrary.get()).keys()) extra[entityId] = `${extra[entityId] ?? ''}\n${digestFor(state, locationLibrary.get(), [entityId], 6000)}`;
        const guesses = guessGenders(state, [], extra);
        if (epoch !== chatEpoch || !Object.keys(guesses).length) return;
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.genders = { ...(next.ui.genders ?? {}), ...guesses };
        await commit(next, true);
        logEvent('info', `Пол по описаниям: ${Object.entries(guesses).map(([id, gender]) => `${state.entities[id]?.name ?? id} — ${gender === 'female' ? 'ж' : 'м'}`).join(', ')}`);
      } catch (error) {
        logEvent('warn', 'Пол по описаниям не определился', error);
      } finally { genderRun = null; }
    })();
    return genderRun;
  }

  /** The user said these two are different people: never offered as twins again. */
  async function markDistinct(firstId, secondId) {
    const next = structuredClone(state);
    next.ui ??= {};
    next.ui.distinctPairs = [...new Set([...(next.ui.distinctPairs ?? []), distinctKey(firstId, secondId)])];
    await commit(next, true);
    notify();
  }

  /** Which spelling is the main one: the old name becomes another name. */
  async function setMainName(entityId, name) {
    const entity = state.entities[entityId];
    const value = String(name ?? '').trim();
    if (!entity || !value || value === entity.name) return false;
    const aliases = [entity.name, ...(entity.aliases ?? [])].filter(alias => alias.trim().toLowerCase() !== value.toLowerCase());
    const metadata = { transactionId: `manual:name:${Date.now().toString(36)}`, reason: `Главное имя: ${entity.name} → ${value}`, timestamp: new Date().toISOString() };
    await commit(applyOperations(state, [createOperation('entity.upsert', { ...entity, name: value, aliases }, metadata)]), true);
    refreshPrompt();
    notify();
    return true;
  }

  /** One character recorded twice: `fromId` goes into `intoId` (a manual change, its own transaction). */
  async function mergeCharacters(pairs, { ask = true } = {}) {
    const valid = (pairs ?? []).filter(pair => pair && state.entities[pair.fromId] && state.entities[pair.intoId] && pair.fromId !== pair.intoId);
    if (!valid.length) throw new Error('Нечего объединять.');
    const ctx = SillyTavern.getContext();
    const list = valid.map(pair => `<li>${escapeHtml(state.entities[pair.fromId].name)} → ${escapeHtml(state.entities[pair.intoId].name)}</li>`).join('');
    const clashes = mergeClashes(state, valid);
    const clashText = clashes.length
      ? `<p>Линии были у обоих — шкалы останутся как у второго (сумм не будет, ничего не съедет):</p><ul style="text-align:left;margin:0;padding-left:18px">${clashes.map(clash => `<li>${escapeHtml(clash.line)}: ${escapeHtml(clash.kept)}${clash.dropped ? ` <span style="opacity:.7">(у двойника было: ${escapeHtml(clash.dropped)})</span>` : ''}</li>`).join('')}</ul>`
      : '';
    if (ask) {
      const ok = await ctx.Popup.show.confirm('Объединить персонажей',
        `<ul style="text-align:left;margin:0;padding-left:18px">${list}</ul><p>Первое имя станет другим именем второго. Линии, воспоминания, знания, одежда и вещи перейдут к нему. Шкалы перенесённых линий не меняются.</p>${clashText}<p>Отменить можно в «Истории».</p>`);
      if (ok !== ctx.POPUP_RESULT.AFFIRMATIVE) return false;
    }
    const metadata = { transactionId: `manual:merge:${Date.now().toString(36)}`, reason: `Объединены: ${valid.map(pair => `${state.entities[pair.fromId].name} → ${state.entities[pair.intoId].name}`).join(', ')}`, timestamp: new Date().toISOString() };
    await commit(applyOperations(state, valid.map(pair => createOperation('entity.merge', pair, metadata))), true);
    refreshPrompt();
    notify();
    return true;
  }

  const callbacks = {
    onMergeCharacters: ({ pairs }) => mergeCharacters(pairs),
    onDistinctCharacters: ({ firstId, secondId }) => markDistinct(firstId, secondId),
    onSetMainName: ({ entityId, name }) => setMainName(entityId, name),
    ...knowledgeCallbacks,
    ...calendarCallbacks,
    ...namesCallbacks,
    ...songsCallbacks,
    ...mediaCallbacks,
    ...albumCallbacks,
    ...setupCallbacks,
    ...weatherCallbacks,
    /**
     * «Подобрать слова»: the helper model offers key words for these sections, they are counted over the chats, the person ticks
     * the ones to keep. → { [targetId]: keys } or null (cancelled). Nothing is saved here.
     */
    /** The model reads the cards of the rooms: floors, order, neighbours. Nothing is saved here. */
    onPlanRead: async ({ house, rooms }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return readLayout(routedContext(SillyTavern.getContext(), settings, 'generation'), { house, rooms });
    },
    onTownRead: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return readTown(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    onTownWish: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return readWish(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    /** A town map built: the model names it and invents places, the picture is drawn here or taken from OpenStreetMap. Nothing is saved here. */
    onCityBuild: async spec => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return buildCity(routedContext(SillyTavern.getContext(), settings, 'generation'), spec);
    },
    onCityRedraw: async ({ build, places }) => redrawCity(build, places),
    onPlanIdea: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return proposeRooms(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    onPlanWrite: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return writeRooms(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    onPlanCheck: async payload => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return checkRooms(routedContext(SillyTavern.getContext(), settings, 'generation'), payload);
    },
    onSuggestKeys: async ({ targets, kind = 'world' }) => {
      const list = (targets ?? []).filter(item => String(item.text ?? '').trim()).slice(0, KEY_TARGETS_MAX);
      if (!list.length) throw new Error('У выбранных разделов нет текста: словам не из чего взяться.');
      if (isGenerationActive()) await waitForGenerationEnd();
      const ctx = SillyTavern.getContext();
      const offered = await proposeKeyWords(routedContext(ctx, settings, 'generation'), list);
      const { texts, chats } = await collectChatTexts({ context: ctx });
      return openKeyWordsDialog(ctx, { rows: rankWords(list, offered, texts, kind), total: texts.length, chats });
    },
    onSplitSkills: async ({ name, text }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      return splitSkills(routedContext(SillyTavern.getContext(), settings, 'generation'), { name, text });
    },
    onSplitSkillsAll: async () => {
      const waiting = (locationLibrary.get()?.characters ?? []).filter(card => !card.persona && needsSplit(card.sections));
      let count = 0;
      const failed = [];
      for (const [index, card] of waiting.entries()) {
        try {
          if (isGenerationActive()) await waitForGenerationEnd();
          globalThis.toastr?.info?.(`${index + 1} из ${waiting.length}: ${card.name}`, 'Раскладываю навыки', { timeOut: 2500 });
          const main = needsSplit(card.sections);
          const parts = await splitSkills(routedContext(SillyTavern.getContext(), settings, 'generation'), { name: card.name, text: main.text });
          // the card as it stands now: it may have been edited while the model answered
          const live = locationLibrary.get().characters.find(item => item.id === card.id);
          if (!live || needsSplit(live.sections)?.text !== main.text) continue;
          const sections = live.sections.filter(item => item.kind !== 'daily').map(item => (item.id === main.id ? { ...item, text: parts.combat } : item));
          sections.splice(sections.findIndex(item => item.id === main.id) + 1, 0, makeSection({ kind: 'daily', text: parts.daily }));
          await libraryCallbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { sections } });
          count++;
        } catch (error) {
          logEvent('warn', `Навыки не разложены: ${card.name}`, error);
          failed.push(card.name);
          if (failed.length >= 3 && !count) break; // the model does not answer at all
        }
      }
      return { count, failed };
    },
    ...diceCallbacks,
    ...questCallbacks,
    ...libraryCallbacks,
    ...encyclopediaCallbacks,
    // the Archive: the term of its own cleaning, the reminder's hour, «не удалять», hiding it
    onArchiveSettings: patch => {
      settings.archive = changeArchive(settings.archive, patch);
      context.saveSettingsDebounced();
      notify();
      lookAtArchive();
    },
    onArchiveKeep: ({ ids, keep }) => {
      settings.archive = setKept(settings.archive, ids, keep);
      context.saveSettingsDebounced();
      notify();
    },
    onEncyclopediaSettings: payload => {
      settings.encyclopedia = normalizeEncyclopediaSettings({ ...settings.encyclopedia, ...payload });
      context.saveSettingsDebounced();
      refreshPrompt();
      notify();
    },
    ...chronicleRunner.callbacks,
    ...worldCallbacks,
    ...wardrobeCallbacks,
    onWardrobeImportInbox: async payload => {
      try { return await wardrobeCallbacks.onWardrobeImportInbox(payload); }
      finally { refreshInbox().catch(() => {}); }
    },
    onLibraryImportInbox: async payload => {
      try { return await libraryCallbacks.onLibraryImportInbox(payload); }
      finally { refreshInbox().catch(() => {}); }
    },
    ...horaeCallbacks,
    onSetTavernPersona: setTavernPersona,
    onAddTriangle: async ({ centerId, firstId, secondId, name }) => {
      const edges = triangleEdges(centerId, firstId, secondId);
      if ([centerId, firstId, secondId].some(id => !state.entities[id])) throw new Error('Персонаж не найден.');
      let next = state;
      for (const [from, to] of edges) for (const [a, b] of [[from, to], [to, from]]) {
        const id = relationshipId(a, b);
        if (!next.relationships[id]) next = applyOperation(next, createOperation('relationship.upsert', { from: a, to: b }, { id: uniqueId('relationship') }));
      }
      next = structuredClone(next);
      next.ui ??= {};
      next.ui.triangles ??= [];
      next.ui.triangles.push({ id: uniqueId('triangle'), name: name || 'Треугольник', centerId, firstId, secondId });
      await commit(next, true);
    },
    /** «Выбор сделан»: chosenId — the side the center chose; null reopens the triangle. */
    onResolveTriangle: async ({ id, chosenId }) => {
      const next = structuredClone(state);
      const triangle = (next.ui?.triangles ?? []).find(item => item.id === id);
      if (!triangle) throw new Error('Треугольник не найден.');
      if (chosenId) {
        if (![triangle.firstId, triangle.secondId].includes(chosenId)) throw new Error('Выбрать можно только одну из сторон.');
        triangle.resolved = { chosenId, at: new Date().toISOString() };
      } else delete triangle.resolved;
      await commit(next, true);
      refreshPrompt();
    },
    /** Rival's jealousy when the center grows closer to the other side in front of them. */
    onSetTriangleEcho: async ({ id, enabled }) => {
      const next = structuredClone(state);
      const triangle = (next.ui?.triangles ?? []).find(item => item.id === id);
      if (!triangle) throw new Error('Треугольник не найден.');
      if (enabled) delete triangle.noEcho; else triangle.noEcho = true;
      await commit(next, true);
    },
    onRemoveTriangle: async ({ id }) => {
      const next = structuredClone(state);
      next.ui.triangles = (next.ui.triangles ?? []).filter(item => item.id !== id);
      await commit(next, true);
    },
    onSetTriangleGoal: async ({ id, goal }) => {
      const next = structuredClone(state);
      const triangle = (next.ui?.triangles ?? []).find(item => item.id === id);
      if (!triangle) throw new Error('Треугольник не найден.');
      const text = String(goal ?? '').trim().slice(0, 500);
      if (text) triangle.goal = text; else delete triangle.goal;
      await commit(next, true);
    },
    onGenerateTriangleGoal: async ({ id, wish }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const triangle = findTriangle(id);
      const loreContext = await loreAbout([triangle.centerId, triangle.firstId, triangle.secondId]);
      return generateTriangleGoal(routedContext(SillyTavern.getContext(), settings, 'generation'), state, triangle, { loreContext, wish });
    },
    onTriangleLines: ({ id }) => triangleLines(findTriangle(id)),
    onGenerateTriangleFactors: async ({ id, goal }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const triangle = findTriangle(id);
      const lines = triangleLines(triangle);
      const loreContext = await loreAbout([triangle.centerId, triangle.firstId, triangle.secondId]);
      const factors = await generateTriangleFactors(routedContext(SillyTavern.getContext(), settings, 'generation'), state, triangle, lines, { goal: goal ?? triangle.goal, loreContext, cardText: cardContext(SillyTavern.getContext()), personaPrivate: privateFor([triangle.centerId, triangle.firstId, triangle.secondId]) });
      return withLineIds(factors);
    },
    onTriangleTropes: () => triangleTropes(),
    onTriangleTropeFactors: ({ id, tropeId }) => {
      const triangle = findTriangle(id);
      const result = triangleTropeFactors(tropeId, triangle, state.config.scales.map(scale => scale.id), state.ui?.personaId || '', personOf);
      return { goal: result.goal, factors: withLineIds(result.factors).map(factor => ({ ...factor, origin: `triangle-trope:${tropeId}` })) };
    },
    /** Saves the combined editor: every tracked line of the triangle gets exactly the listed factors
     * (and, when given, the listed pace). */
    onSetTriangleFactors: async ({ id, factors, paceByLine }) => {
      const triangle = findTriangle(id);
      let next = state;
      for (const line of triangleLines(triangle)) {
        if (!next.relationships[line.relationshipId]) {
          next = applyOperation(next, createOperation('relationship.upsert', { from: line.from, to: line.to }, { id: uniqueId('relationship') }));
        }
      }
      const meta = { transactionId: uniqueId('manual'), reason: `Факторы треугольника «${triangle.name}»`, timestamp: new Date().toISOString() };
      next = applyOperations(next, triangleLines(triangle).map(line => createOperation('factors.set', {
        relationshipId: line.relationshipId,
        factors: (factors ?? []).filter(factor => factor.relationshipId === line.relationshipId && String(factor.text ?? '').trim())
          .map(({ scaleId, direction, text, origin }) => ({ scaleId, direction, text, ...(origin ? { origin } : {}) })),
        ...(paceByLine && Object.hasOwn(paceByLine, line.relationshipId) ? { pace: paceByLine[line.relationshipId] } : {}),
      }, meta)));
      await commit(next, true);
    },
    onPairTropes: () => pairTropes(),
    /** origin marks a line's own trope; the triangle editor re-labels it as a triangle trope. */
    /** sourceId/targetId or relationshipId: the line whose names and genders go into the texts. */
    onPairTropeFactors: ({ tropeId, sourceId, targetId, relationshipId: lineId }) => {
      const scaleIds = state.config.scales.map(scale => scale.id);
      const line = lineId ? state.relationships[lineId] : null;
      const people = { subj: personOf(line?.from ?? sourceId), obj: personOf(line?.to ?? targetId) };
      return {
        factors: pairTropeFactors(tropeId, scaleIds, people).map(factor => ({ ...factor, origin: `pair-trope:${tropeId}` })),
        pace: pairTropePace(tropeId, scaleIds),
      };
    },
    onTropeLabel: ({ origin }) => tropeLabel(origin),
    /**
     * The description of the persona in SillyTavern goes to the model by itself, so it would repeat the card. `move`: first copy it into the
     * «Публичная информация» of her card. Then it is cleared in SillyTavern (the persona stays there as a name and a picture, which the chat needs).
     */
    onPersonaTavernDescription: async ({ move = false } = {}) => {
      const text = tavernPersonaDescription();
      if (!text) return 0;
      if (move) {
        const card = personaCardNow();
        if (!card) throw new Error('Сначала создайте карточку персоны.');
        const sections = card.sections.map(section => ({ ...section }));
        const info = sections.find(section => section.kind === 'other' && /^публичная информация$/i.test(section.title));
        if (info) { if (!info.text.includes(text)) info.text = [info.text, text].filter(Boolean).join('\n\n'); } else sections.push({ kind: 'other', title: 'Публичная информация', text });
        locationLibrary.set(updateLibraryCharacter(locationLibrary.get(), card.id, { sections }));
      }
      const ctx = SillyTavern.getContext();
      const ps = ctx.powerUserSettings;
      const avatar = personaAvatarForChat();
      if (ps?.persona_descriptions?.[avatar]) ps.persona_descriptions[avatar].description = '';
      // The one on the page now: through its own field, so that the counter and the list of personas follow.
      if (ps && String(ps.persona_description ?? '').trim() === text) {
        ps.persona_description = '';
        const field = document.getElementById('persona_description');
        if (field) { field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      context.saveSettingsDebounced();
      notify();
      return text.length;
    },
    /**
     * The personas of SillyTavern become cards of the library: the name, the picture and what is written in the description (into
     * «Публичная информация»). A persona that already has a card (by name or picture) is left alone. The description in SillyTavern stays as it was.
     */
    /** Which model describes the persona by her picture: '' = the one of the wardrobe pictures. */
    onPersonaLookModel: async ({ value = '' } = {}) => {
      const text = String(value);
      settings.personaLook = text === 'main' ? { mode: 'main' } : text.startsWith('profile:') && text.length > 8 ? { mode: 'profile', profileId: text.slice(8) } : {};
      context.saveSettingsDebounced();
      notify();
    },
    /** A record between characters (a new one, or `fields` changed in the one with `id`). */
    onBondSave: async ({ id = '', fields = {} } = {}) => {
      const lib = locationLibrary.get();
      locationLibrary.set(id ? updateBond(lib, id, fields) : addBond(lib, fields).library);
      refreshPrompt();
      notify();
    },
    onBondRemove: async ({ id }) => {
      locationLibrary.set(removeBond(locationLibrary.get(), id));
      refreshPrompt();
      notify();
    },
    /**
     * What this chat holds of its own — headcanons, memories, tensions (`type` = one of them, or all) → records of the library, tied to the
     * cards of the characters they are about. What moved is taken out of the chat, so it does not go to the model twice.
     * Whoever has no card yet stays in the chat.
     */
    onBondsMigrate: async ({ type = '' } = {}) => moveChatToBonds({ types: type ? [type] : ['headcanon', 'tension'] }),
    onPersonaTavernImport: async () => {
      const ps = SillyTavern.getContext().powerUserSettings;
      let lib = locationLibrary.get();
      const have = lib.characters.filter(card => card.persona);
      let added = 0;
      let skipped = 0;
      for (const [avatar, rawName] of Object.entries(ps?.personas ?? {})) {
        const name = String(rawName ?? '').trim();
        if (!name) continue;
        if (have.some(card => card.avatar === avatar || card.name.toLocaleLowerCase('ru-RU') === name.toLocaleLowerCase('ru-RU'))) { skipped += 1; continue; }
        const text = String(ps.persona_descriptions?.[avatar]?.description ?? (avatar === personaAvatarForChat() ? ps.persona_description : '') ?? '').trim();
        try {
          const made = addLibraryCharacter(lib, { name, persona: true, avatar });
          lib = made.library;
          if (text) {
            const sections = made.character.sections.map(section => ({ ...section }));
            const info = sections.find(section => section.kind === 'other' && /^публичная информация$/i.test(section.title));
            if (info) info.text = text; else sections.push({ kind: 'other', title: 'Публичная информация', text });
            lib = updateLibraryCharacter(lib, made.character.id, { sections });
          }
          added += 1;
        } catch (error) { logEvent('warn', `Персона «${name}» не перенесена в карточки`, error); skipped += 1; }
      }
      locationLibrary.set(lib);
      notify();
      return { added, skipped };
    },
    /** A persona card for this persona, made in the library and chosen for this chat. */
    onPersonaCardCreate: async ({ name, avatar }) => {
      const added = addLibraryCharacter(locationLibrary.get(), { name, persona: true, avatar });
      locationLibrary.set(added.library);
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.personaCard = added.character.id;
      await commit(next, true);
      return added.character;
    },
    /** Which card of the library is the persona of THIS chat ('' = by her SillyTavern persona, or by name). */
    onPersonaCardUse: async ({ cardId }) => {
      // A card with her picture of SillyTavern also binds that persona to the chat: one choice, from the library.
      const card = cardId ? (locationLibrary.get().characters ?? []).find(item => item.id === cardId && item.persona) : null;
      const known = SillyTavern.getContext().powerUserSettings?.personas ?? {};
      if (card?.avatar && known[card.avatar] && boundPersonaAvatar() !== card.avatar) await setTavernPersona({ avatarId: card.avatar });
      const next = structuredClone(state);
      next.ui ??= {};
      if (cardId) next.ui.personaCard = cardId; else delete next.ui.personaCard;
      await commit(next, true);
    },
    /** The author writes to the assistant; it answers outside the game chat. A conclusion it proposes waits for «да». */
    onGmSend: async ({ text }) => {
      const clean = String(text ?? '').trim();
      if (!clean || gmBusy) return;
      await writeGm(addMessage(readGm(), 'user', clean));
      await answerGm();
    },
    /** «Ответить заново»: after a reload that cut the answer off, or when the answer did not suit. */
    onGmRetry: async () => {
      if (gmBusy) return;
      const gm = dropLastReply(readGm());
      if (gm.messages.at(-1)?.role !== 'user') return;
      await writeGm(gm);
      await answerGm();
    },
    /** «Да» / «Нет» / «Ещё не всё» on the proposal of the assistant. */
    onGmProposal: async ({ answer }) => {
      const gm = readGm();
      await writeGm(answer === 'yes' ? acceptProposal(gm) : answer === 'more' ? continueTalk(gm) : rejectProposal(gm));
    },
    onGmConclusion: async ({ id, op, text }) => {
      const gm = readGm();
      await writeGm(op === 'toggle' ? toggleConclusion(gm, id) : op === 'remove' ? removeConclusion(gm, id) : editConclusion(gm, id, text));
    },
    onGmClear: async () => { await writeGm(clearTalk(readGm())); },
    /** A patch of Siesta's settings: { addresses, userGender, authorCard, seeConsole, profileId, prompt }. */
    onGmSettings: (patch = {}) => {
      const now = normalizeGmSettings(settings.gm);
      settings.gm = normalizeGmSettings({
        ...now, ...Object.fromEntries(['addresses', 'profileId', 'prompt', 'userGender', 'authorCard', 'seeConsole'].filter(key => key in patch).map(key => [key, patch[key]])),
      });
      context.saveSettingsDebounced();
      notify();
    },
    /** The case forms of the words of a card's names, asked of the model. Nothing is saved: the editor puts them into its draft. → [{ word, same, gen… }] */
    onCardNamesFill: async ({ name, aliases, words }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const entry = cardNameEntry({ id: 'draft', name, aliases: (aliases ?? []).map(alias => String(alias).trim()).filter(Boolean), words });
      if (!wordsToFill(entry).length) return [];
      const result = await fillNameForms(routedContext(SillyTavern.getContext(), settings, 'generation'), [entry]);
      // a failed request is told with its reason, not as «не получилось»
      if (!result.patches.length) throw new Error(result.error ? `Склонения не подобраны: ${result.error}` : 'Модель не вернула склонения. Попробуйте ещё раз или впишите формы вручную.');
      return result.patches[0]?.words ?? [];
    },
    onSetPersonaPrivate: ({ text }) => {
      const card = personaCardNow();
      if (card) {
        const value = String(text ?? '').trim();
        const sections = card.sections.map(section => ({ ...section }));
        const hidden = sections.find(section => section.kind === 'private');
        if (hidden) hidden.text = value; else sections.push({ kind: 'private', title: 'Скрытый характер', text: value });
        locationLibrary.set(updateLibraryCharacter(locationLibrary.get(), card.id, { sections }));
        notify();
        return;
      }
      const avatar = boundPersonaAvatar();
      if (!avatar) throw new Error('Сначала привяжите персону.');
      settings.personaPrivate = { ...(settings.personaPrivate ?? {}) };
      const value = String(text ?? '').trim().slice(0, 4000);
      if (value) settings.personaPrivate[avatar] = value; else delete settings.personaPrivate[avatar];
      context.saveSettingsDebounced();
      notify();
    },
    /**
     * A trope written for this line by the model from the lorebook: the trope's themes are the
     * skeleton. Nothing is saved here (the dialog saves). relationshipId or sourceId/targetId.
     */
    onTropeFactorsFromLore: async ({ tropeId, sourceId, targetId, relationshipId: lineId }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const line = lineId ? state.relationships[lineId] : null;
      const from = line?.from ?? sourceId;
      const to = line?.to ?? targetId;
      requireCharacter(from);
      requireCharacter(to);
      const scaleIds = state.config.scales.map(scale => scale.id);
      const meta = pairTropes().find(item => item.id === tropeId);
      if (!meta) throw new Error('Троп не найден.');
      const trope = { ...meta, factors: pairTropeFactors(tropeId, scaleIds, { subj: personOf(from), obj: personOf(to) }) };
      const loreContext = await loreAbout([from, to]);
      const { factors, analysis } = await generateGrowthFactors(routedContext(SillyTavern.getContext(), settings, 'generation'), state, from, to, {
        loreContext, cardText: cardContext(SillyTavern.getContext()), personaPrivate: privateFor([from, to]), trope, goal: state.relationships[relationshipId(from, to)]?.goal ?? '',
      });
      if (analysis) await rememberAnalysis(relationshipId(from, to), analysis);
      return { factors: factors.map(factor => ({ ...factor, origin: `pair-trope:${tropeId}` })), pace: pairTropePace(tropeId, scaleIds), analysis };
    },
    /** The same for a triangle trope: all lines at once, from the lore of the three. */
    onTriangleTropeFromLore: async ({ id, tropeId, goal }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const triangle = findTriangle(id);
      const skeleton = triangleTropeFactors(tropeId, triangle, state.config.scales.map(scale => scale.id), state.ui?.personaId || '', personOf);
      const meta = triangleTropes().find(item => item.id === tropeId);
      const loreContext = await loreAbout([triangle.centerId, triangle.firstId, triangle.secondId]);
      const factors = await generateTriangleFactors(routedContext(SillyTavern.getContext(), settings, 'generation'), state, triangle, triangleLines(triangle), {
        goal: goal || triangle.goal || skeleton.goal, loreContext, cardText: cardContext(SillyTavern.getContext()), personaPrivate: privateFor([triangle.centerId, triangle.firstId, triangle.secondId]), trope: { ...meta, factors: skeleton.factors },
      });
      return { goal: skeleton.goal, factors: withLineIds(factors).map(factor => ({ ...factor, origin: `triangle-trope:${tropeId}` })) };
    },
    /** The chat's tempo of relationships (analysis-operations TEMPOS). */
    onSetTempo: async ({ tempo }) => {
      const next = structuredClone(state);
      next.ui ??= {};
      if (['very-slow', 'slow', 'fast'].includes(tempo)) next.ui.tempo = tempo; else delete next.ui.tempo;
      await commit(next, true);
    },
    /** The tempo of ONE line of relationships ('very-slow' | 'slow' | 'normal' | 'fast'); each pair has its own. */
    onSetPairTempo: async ({ relationshipId, tempo }) => {
      if (!state.relationships?.[relationshipId]) throw new Error('Линии нет.');
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.pairTempo = { ...(next.ui.pairTempo ?? {}) };
      if (['very-slow', 'slow', 'normal', 'fast'].includes(tempo)) next.ui.pairTempo[relationshipId] = tempo; else delete next.ui.pairTempo[relationshipId];
      if (!Object.keys(next.ui.pairTempo).length) delete next.ui.pairTempo;
      await commit(next, true);
    },
    /** Grammatical gender for trope texts: 'male' | 'female' | '' (not set). */
    onSetGender: async ({ entityId, gender }) => {
      requireCharacter(entityId);
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.genders = { ...(next.ui.genders ?? {}) };
      if (gender === 'male' || gender === 'female') next.ui.genders[entityId] = gender; else delete next.ui.genders[entityId];
      await commit(next, true);
    },
    onAddCharacter: addCharacter,
    onSetAliases: setAliases,
    onSelectPair: selectPair,
    onSetFactors: async ({ sourceId, targetId, factors, pace, goal }) => {
      const id = relationshipId(sourceId, targetId);
      if (!state.relationships[id]) throw new Error('Линия не найдена.');
      await commit(applyOperation(state, createOperation('factors.set', {
        relationshipId: id, factors, ...(pace !== undefined ? { pace } : {}), ...(goal !== undefined ? { goal } : {}),
      }, { transactionId: uniqueId('manual'), reason: 'Ручное изменение факторов', timestamp: new Date().toISOString() })), true);
    },
    onGeneratePairGoal: async ({ sourceId, targetId, wish }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      if (!state.relationships[relationshipId(sourceId, targetId)]) throw new Error('Сначала создайте линию.');
      const loreContext = await loreAbout([sourceId, targetId]);
      return generatePairGoal(routedContext(SillyTavern.getContext(), settings, 'generation'), state, sourceId, targetId, { loreContext, wish });
    },
    onGenerateFactors: async ({ sourceId, targetId, directionId, customDirection, replace, goal }) => {
      if (isGenerationActive()) await waitForGenerationEnd();
      const id = relationshipId(sourceId, targetId);
      if (!state.relationships[id]) throw new Error('Сначала создайте линию.');
      const loreContext = await loreAbout([sourceId, targetId]);
      const { factors, analysis } = await generateGrowthFactors(routedContext(SillyTavern.getContext(), settings, 'generation'), state, sourceId, targetId, {
        directionId, customDirection, loreContext, cardText: cardContext(SillyTavern.getContext()), personaPrivate: privateFor([sourceId, targetId]), goal: goal ?? state.relationships[id].goal ?? '',
      });
      if (analysis) await rememberAnalysis(id, analysis);
      const merged = replace ? factors : [...(state.relationships[id].factors ?? []), ...factors];
      await commit(applyOperation(state, createOperation('factors.set', {
        relationshipId: id, factors: merged, ...(goal !== undefined ? { goal } : {}),
      }, { transactionId: uniqueId('manual'), reason: `Генерация факторов (${directionId})`, timestamp: new Date().toISOString() })), true);
      return factors;
    },
    onDirectionPresets: () => directionPresets(),
    onRemoveRecord: async ({ kind, shared, relationshipId, itemId }) => {
      const type = kind === 'tension' ? 'tension.remove' : 'memory.remove';
      await commit(applyOperation(state, createOperation(type, {
        shared: Boolean(shared), relationshipId, itemId,
      }, { transactionId: uniqueId('manual'), reason: 'Ручное удаление записи', timestamp: new Date().toISOString() })), true);
    },
    onUpdateRecord: async ({ kind, shared, relationshipId: pairRecordOwner, itemId, changes }) => {
      const meta = { transactionId: uniqueId('manual'), reason: 'Правка записи', timestamp: new Date().toISOString() };
      const key = kind === 'tension' ? 'tensions' : 'memories';
      if (shared) {
        await commit(applyOperation(state, createOperation('record.update', { kind, shared: true, itemId, changes }, meta)), true);
        return;
      }
      const relation = state.relationships[pairRecordOwner];
      const original = relation?.[key]?.find(item => item.id === itemId);
      if (!original) throw new Error('Запись не найдена.');
      const pairParticipants = [relation.from, relation.to].sort();
      const sameParticipants = !changes.participantIds
        || JSON.stringify([...changes.participantIds].sort()) === JSON.stringify(pairParticipants);
      if (sameParticipants && !changes.knownBy) {
        await commit(applyOperation(state, createOperation('record.update', { kind, relationshipId: pairRecordOwner, itemId, changes }, meta)), true);
        return;
      }
      // Old pair-bound records have fixed participants: editing them moves the record into shared ones.
      const participantIds = [...new Set(changes.participantIds ?? pairParticipants)].sort();
      const knownBy = [...new Set([...(changes.knownBy ?? participantIds), ...participantIds])].sort();
      const moved = {
        ...original,
        id: uniqueId(kind),
        text: String(changes.text ?? original.text).trim(),
        intensity: changes.intensity ?? original.intensity,
        participantIds,
        knownBy,
      };
      await commit(applyOperations(state, [
        createOperation(kind === 'tension' ? 'tension.remove' : 'memory.remove', { relationshipId: pairRecordOwner, itemId }, meta),
        createOperation(kind === 'tension' ? 'tension.add' : 'memory.add', { shared: true, item: moved }, meta),
      ]), true);
    },
    onToggleRecord: async ({ kind, shared, relationshipId, itemId, disabled }) => {
      await commit(applyOperation(state, createOperation('record.toggle', {
        kind, shared: Boolean(shared), relationshipId, itemId, disabled: Boolean(disabled),
      }, { transactionId: uniqueId('manual'), reason: disabled ? 'Запись отключена' : 'Запись включена', timestamp: new Date().toISOString() })), true);
    },
    /** A line hidden from the drawer's pair overview (the eye in «Обзор пар», the 🙈 in the drawer): `hidden` true/false sets it, absent toggles. Per chat. */
    onToggleLineHidden: async ({ relationshipId, hidden: want }) => {
      const next = structuredClone(state);
      next.ui ??= {};
      const hidden = [...new Set([...(next.ui.hiddenRelationshipIds ?? [])])];
      const index = hidden.indexOf(relationshipId);
      const hide = want === undefined ? index < 0 : Boolean(want);
      if (hide && index < 0) hidden.push(relationshipId);
      if (!hide && index >= 0) hidden.splice(index, 1);
      next.ui.hiddenRelationshipIds = hidden;
      await commit(next, true);
    },
    onRemovePair: async ({ sourceId, targetId }) => {      if (!state.entities[sourceId] || !state.entities[targetId]) throw new Error('Персонаж не найден.');
      const id = relationshipId(sourceId, targetId);
      if (!state.relationships[id]) return;
      const confirmed = await context.Popup.show.confirm(
        'Удалить линию отношений',
        `Линия «${escapeHtml(state.entities[sourceId].name)} → ${escapeHtml(state.entities[targetId].name)}» и её шкалы, воспоминания и напряжения будут удалены. Продолжить?`,
      );
      if (confirmed !== context.POPUP_RESULT.AFFIRMATIVE) return;
      await commit(applyOperation(state, createOperation('relationship.remove', {
        relationshipId: id, from: sourceId, to: targetId,
      }, { transactionId: uniqueId('manual'), reason: 'Ручное удаление линии', timestamp: new Date().toISOString() })), true);
    },
    onRemovePairsBulk: async ({ relationshipIds }) => {
      const lines = [...new Set(relationshipIds ?? [])].map(id => state.relationships[id]).filter(Boolean);
      if (!lines.length) return false;
      const nameOf = id => escapeHtml(state.entities[id]?.name ?? id);
      const items = lines.map(relation => `<li>${nameOf(relation.from)} → ${nameOf(relation.to)}</li>`).join('');
      const confirmed = await context.Popup.show.confirm(
        `Удалить линии: ${lines.length}`,
        `<ul style="text-align:left;margin:0;padding-left:18px">${items}</ul><p>Шкалы, воспоминания и напряжения этих линий будут удалены. Продолжить?</p>`,
      );
      if (confirmed !== context.POPUP_RESULT.AFFIRMATIVE) return false;
      const meta = { transactionId: uniqueId('manual'), reason: 'Ручное удаление линий', timestamp: new Date().toISOString() };
      await commit(applyOperations(state, lines.map(relation => createOperation('relationship.remove', {
        relationshipId: relation.id, from: relation.from, to: relation.to,
      }, meta))), true);
      return true;
    },
    onRemoveCharacter: async ({ characterId: id }) => {
      const entity = state.entities[id];
      if (!entity) throw new Error('Персонаж не найден.');
      if (state.ui?.personaId === id) throw new Error('Нельзя удалить привязанную персону. Сначала отвяжите её.');
      const relations = Object.values(state.relationships).filter(relation => relation.from === id || relation.to === id);
      const confirmed = await context.Popup.show.confirm(
        'Удалить персонажа',
        `«${entity.name}» будет удалён из реестра вместе с ${relations.length} линиями и упоминаниями из общих записей. Продолжить?`,
      );
      if (confirmed !== context.POPUP_RESULT.AFFIRMATIVE) return;
      await commit(applyOperation(state, createOperation('entity.remove', {
        entityId: id,
      }, { transactionId: uniqueId('manual'), reason: 'Ручное удаление персонажа', timestamp: new Date().toISOString() })), true);
    },
    onRemoveCharactersBulk: async ({ characterIds }) => {
      const ids = [...new Set((characterIds ?? []).filter(id => state.entities[id] && state.ui?.personaId !== id))];
      if (!ids.length) throw new Error('Не выбраны персонажи для удаления.');
      const names = ids.map(id => state.entities[id].name);
      const relationCount = Object.values(state.relationships)
        .filter(relation => ids.includes(relation.from) || ids.includes(relation.to)).length;
      const confirmed = await context.Popup.show.confirm(
        'Удалить выбранных персонажей',
        `Будут удалены: ${names.join(', ')}\n\nВместе с ними исчезнут ${relationCount} линий и упоминания из общих записей. Продолжить?`,
      );
      if (confirmed !== context.POPUP_RESULT.AFFIRMATIVE) return;
      let next = state;
      for (const id of ids) {
        next = applyOperation(next, createOperation('entity.remove', {
          entityId: id,
        }, { transactionId: uniqueId('manual'), reason: 'Массовое удаление персонажей', timestamp: new Date().toISOString() }));
      }
      await commit(next, true);
      globalThis.toastr?.success?.(`Удалено персонажей: ${ids.length}`, 'Закулисье');
    },
    onMetricChange: changeMetric,
    onAddMemory: payload => addCollection('memory', payload),
    onAddTension: payload => addCollection('tension', payload),
    onImport: importFromStudio,
    onExport: exportForStudio,
    onSettingsChange: changeSettings,
    onHeadcanonKey: ({ ids, firstId, secondId }) => headcanonKey(ids ?? [firstId, secondId]),
    onAutoHeadcanons: ({ key }) => isAutoHeadcanonsFor(key),
    onAddHeadcanons: async ({ key, texts }) => {
      assertHeadcanonPair(key);
      const { headcanons, added } = addHeadcanons(state, key, texts ?? [], { source: 'manual' });
      await commitHeadcanons(headcanons);
      return added;
    },
    onUpdateHeadcanon: async ({ key, id, text, enabled, pinned, knownBy, knowers, reach, hidden, status, shelf }) => {
      assertHeadcanonPair(key);
      await commitHeadcanons(updateHeadcanons(state, key, entry => {
        const item = entry.items.find(candidate => candidate.id === id);
        if (!item) throw new Error('Хедканон не найден.');
        if (text != null) {
          const value = String(text).replace(/\s+/g, ' ').trim().slice(0, 20000);
          if (!value) throw new Error('Текст хедканона пуст.');
          item.text = value;
        }
        if (enabled != null) item.enabled = Boolean(enabled);
        if (knowers != null) item.knowers = [...new Set((Array.isArray(knowers) ? knowers : []).map(String).filter(who => state.entities[who]))];
        if (reach != null) { if (reach === 'all' || reach === 'world') item.reach = reach; else delete item.reach; }
        if (hidden != null) { if (hidden) item.hidden = true; else delete item.hidden; }
        if (status != null) { if (status === 'forming' || status === 'broken') item.status = status; else delete item.status; }
        if (shelf === 'open') { item.shelf = 'open'; item.knowers ??= headcanonPairIds(key); delete item.status; }
        if (shelf === 'habit') {
          if (headcanonPairIds(key).length < 2) throw new Error('«Заведено» бывает у двоих и больше.');
          delete item.shelf; delete item.knowers; delete item.hidden;
        }
        if (pinned != null) { if (pinned) item.pinned = true; else delete item.pinned; }
        // Who knows it: the group always does; the others only when the fact says so. Nobody extra: nothing is kept.
        if (knownBy != null) {
          const members = headcanonPairIds(key);
          const extra = [...new Set((Array.isArray(knownBy) ? knownBy : []).map(String).filter(who => state.entities[who] && !members.includes(who)))].slice(0, 20);
          if (extra.length) item.knownBy = [...members, ...extra]; else delete item.knownBy;
        }
      }));
    },
    /** «Цели»: чего герой хочет сейчас; пустой текст убирает. */
    onWant: async ({ id, text }) => {
      if (!state.entities[id]) throw new Error('Персонаж не найден.');
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.wants = setWant(state, id, text);
      await commit(next, true);
      refreshPrompt();
    },
    /** «В прошлый раз» прочитан: до следующей паузы не показывается. */
    onRecapDismiss: async () => { recapNow = null; extraPaneHooks.plaque?.(); },
    /** «Вкусы»: что нравится, не нравится и недопустимо — человеку, паре или компании. action: add | remove | toggle | set. */
    /** Names and statuses of the story: action rename | add | set | toggle | remove. */
    onStanding: async ({ action, entityId, name, why, a, b, bName, kind, id }) => {
      const day = state.world?.clock?.day ?? 0;
      const next = structuredClone(state);
      next.ui ??= {};
      if (action === 'rename') {
        const entity = state.entities[entityId];
        const result = renameWithMemory(state, entityId, name, { day, why });
        next.ui.standing = result.standing;
        const metadata = { transactionId: `manual:name:${Date.now().toString(36)}`, reason: `Смена имени: ${entity.name} → ${result.name}`, timestamp: new Date().toISOString() };
        const done = applyOperations(next, [createOperation('entity.upsert', { ...entity, name: result.name, aliases: result.aliases }, metadata)]);
        await commit(done, true);
      } else {
        if (action === 'add') next.ui.standing = addStatus(state, { a, b, bName, kind, day }).standing;
        else next.ui.standing = updateStatus(state, id, (bond, standing) => {
          if (action === 'remove') standing.bonds = standing.bonds.filter(item => item.id !== id);
          else if (action === 'toggle') bond.enabled = bond.enabled === false;
          else if (action === 'set' && kind) bond.kind = kind;
        });
        await commit(next, true);
      }
      refreshPrompt();
      notify();
    },
    onTemplatesView: () => ({
      groups: describeGroups(settings.intimacyDice),
      sets: (settings.tasteSets ?? []).map(set => ({ id: set.id, name: set.name, items: (set.items ?? []).map(item => ({ text: item.text })) })),
      texts: (settings.intimSets ?? []).map(item => ({ id: item.id, name: item.name, text: item.text })),
      orientations: (settings.orientationSets ?? []).map(item => ({ id: item.id, name: item.name, text: item.text })),
    }),
    onOrientationSetMake: ({ name, text }) => {
      const made = cleanOrientation({ name, text });
      if (!made) throw new Error('Нужно название ориентации.');
      const list = (settings.orientationSets ?? []).filter(item => item.name.toLocaleLowerCase('ru-RU') !== made.name.toLocaleLowerCase('ru-RU'));
      settings.orientationSets = [...list, { id: uniqueId('orient'), ...made }].slice(-100);
      SillyTavern.getContext().saveSettingsDebounced();
    },
    onOrientationSetRemove: ({ id }) => {
      settings.orientationSets = (settings.orientationSets ?? []).filter(item => item.id !== id);
      SillyTavern.getContext().saveSettingsDebounced();
    },
    onIntimOrientation: async ({ id, orientation }) => {
      if (!state.entities?.[id]) throw new Error('Персонаж не найден.');
      const card = cardsByEntity(state, locationLibrary.get()).get(id);
      if (isMinor(card)) throw new Error('Для героев младше 18 эта карточка закрыта.');
      const chosen = cleanOrientation(orientation);
      if (card) {
        await libraryCallbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { orientation: chosen ?? {} } });
      } else {
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.intimNotes = { ...next.ui.intimNotes, [id]: { text: '', off: false, ...next.ui.intimNotes?.[id], orientation: chosen } };
        await commit(next, true);
      }
      refreshPrompt();
      notify();
    },
    onIntimSetMake: ({ name, text }) => {
      const title = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const body = String(text ?? '').trim().slice(0, 8000);
      if (!title || !body) throw new Error('Нужны название и текст шаблона.');
      const list = (settings.intimSets ?? []).filter(item => item.name.toLocaleLowerCase('ru-RU') !== title.toLocaleLowerCase('ru-RU'));
      settings.intimSets = [...list, { id: uniqueId('intimset'), name: title, text: body }].slice(-300);
      SillyTavern.getContext().saveSettingsDebounced();
    },
    onIntimSetRemove: ({ id }) => {
      settings.intimSets = (settings.intimSets ?? []).filter(item => item.id !== id);
      SillyTavern.getContext().saveSettingsDebounced();
    },
    /** The window «Интим»: without ids — the gallery of the chat's heroes; with ids — the card of one, a pair or a company. */
    onIntimView: ({ ids = [] } = {}) => {
      const ctx = SillyTavern.getContext();
      const personaId = state.ui?.personaId || '';
      const byEntity = cardsByEntity(state, locationLibrary.get());
      const present = new Set(presentIds(state));
      const count = id => (state.ui?.tastes?.[id]?.items ?? []).length;
      if (!ids.length) {
        const picture = entity => {
          const card = byEntity.get(entity.id);
          if (card?.image) return imageUrl(card.image);
          const found = (ctx.characters ?? []).find(character => namesMatch(entity.name, character?.name));
          return found?.avatar && found.avatar !== 'none' ? `characters/${encodeURIComponent(found.avatar)}` : '';
        };
        const heroes = Object.values(state.entities ?? {}).filter(entity => entity.id !== personaId)
          .map(entity => ({ id: entity.id, name: entity.name, image: picture(entity), present: present.has(entity.id), minor: isMinor(byEntity.get(entity.id)), hasText: Boolean(intimText(state, entity.id, byEntity.get(entity.id))), count: count(entity.id) }))
          .sort((left, right) => Number(right.present) - Number(left.present) || left.name.localeCompare(right.name, 'ru-RU'));
        // pairs, companies and whatever was written for the persona before: nothing that goes to the model is left without a door
        const groups = listTastes(state).filter(subject => subject.ids.length > 1 || subject.ids[0] === personaId)
          .map(subject => ({ ids: subject.ids, label: subject.label, count: subject.items.length }));
        return { heroes, groups };
      }
      if (ids.some(id => !state.entities?.[id])) throw new Error('Персонаж не найден.');
      if (ids.some(id => isMinor(byEntity.get(id)))) throw new Error('Для героев младше 18 эта карточка закрыта.');
      const key = tasteKey(ids);
      const card = ids.length === 1 ? byEntity.get(ids[0]) : null;
      const note = state.ui?.intimNotes?.[ids[0]];
      return {
        ids, key,
        name: ids.map(id => state.entities[id].name).join(' & '),
        onCard: Boolean(card),
        sections: ids.length > 1 ? [] : card ? intimSections(card).map(section => ({ id: section.id, text: section.text, off: Boolean(section.off) })) : note ? [{ id: '', text: note.text, off: Boolean(note.off) }] : [],
        items: (state.ui?.tastes?.[key]?.items ?? []).map(item => ({ ...item })),
        sets: (settings.tasteSets ?? []).map(set => ({ id: set.id, name: set.name, items: (set.items ?? []).map(item => ({ text: item.text })) })),
        texts: (settings.intimSets ?? []).map(item => ({ id: item.id, name: item.name, text: item.text })),
        orientation: ids.length === 1 ? orientationOf(state, ids[0], card) : null,
        orientations: (settings.orientationSets ?? []).map(item => ({ id: item.id, name: item.name, text: item.text })),
      };
    },
    onIntimText: async ({ id, sectionId, text, off }) => {
      if (!state.entities?.[id]) throw new Error('Персонаж не найден.');
      const card = cardsByEntity(state, locationLibrary.get()).get(id);
      if (isMinor(card)) throw new Error('Для героев младше 18 эта карточка закрыта.');
      if (card) {
        const change = section => ({ ...section, ...(text === undefined ? {} : { text }), ...(off === undefined ? {} : { off }) });
        const found = intimSections(card).some(section => section.id === sectionId);
        const sections = found ? card.sections.map(section => (section.id === sectionId ? change(section) : section))
          : [...card.sections, makeSection({ kind: 'nsfw', title: 'Интим', text: text ?? '' })];
        await libraryCallbacks.onLibraryUpdateCharacter({ cardId: card.id, changes: { sections } });
      } else {
        const next = structuredClone(state);
        next.ui ??= {};
        const note = next.ui.intimNotes?.[id] ?? { text: '', off: false };
        next.ui.intimNotes = { ...next.ui.intimNotes, [id]: { ...note, text: String(text ?? note.text).slice(0, 8000), off: off ?? note.off } };
        await commit(next, true);
      }
      refreshPrompt();
      notify();
    },
    onTasteSetMake: ({ name, items }) => {
      const template = tasteTemplate(name, items);
      if (!template) throw new Error('Нужно имя набора и хотя бы один вкус.');
      settings.tasteSets = putTasteSet(settings.tasteSets, template);
      SillyTavern.getContext().saveSettingsDebounced();
      notify();
    },
    onTaste: async ({ action, ids, key: given, id, text, kind, aware, name, on, drop }) => {
      if (action === 'removeSet') {
        settings.tasteSets = (settings.tasteSets ?? []).filter(set => set.id !== id);
        SillyTavern.getContext().saveSettingsDebounced();
        notify();
        return;
      }
      if (action === 'renameSet') {
        settings.tasteSets = renameTasteSet(settings.tasteSets, id, name);
        SillyTavern.getContext().saveSettingsDebounced();
        notify();
        return;
      }
      const key = given || tasteKey(ids);
      if (tasteIds(key).some(who => !state.entities[who])) throw new Error('Персонаж не найден.');
      let tastes;
      if (action === 'saveSet') {
        const template = tasteTemplate(name, state.ui?.tastes?.[key]?.items);
        if (!template) throw new Error('Нужно имя шаблона и хотя бы один вкус.');
        settings.tasteSets = putTasteSet(settings.tasteSets, template);
        SillyTavern.getContext().saveSettingsDebounced();
        notify();
        return;
      }
      if (action === 'switchSet') {
        // a template by id, or one lone taste by its words; on / off, kind, awareness or drop
        const template = id ? (settings.tasteSets ?? []).find(set => set.id === id) : { items: [{ text }] };
        if (!template) throw new Error('Шаблон не найден.');
        tastes = changeTasteSet(state, key, template, { on, kind, aware, drop });
      } else if (action === 'applySet') {
        const template = (settings.tasteSets ?? []).find(set => set.id === id);
        if (!template) throw new Error('Шаблон не найден.');
        const result = applyTasteSet(state, key, template, { kind, aware });
        if (!result.added) throw new Error('Всё из шаблона уже записано.');
        tastes = result.tastes;
      } else if (action === 'add') {
        const result = addTaste(state, key, { text, kind, aware });
        if (!result.added) throw new Error('Пусто или такое уже записано.');
        tastes = result.tastes;
      } else {
        tastes = updateTastes(state, key, entry => {
          const item = entry.items.find(one => one.id === id);
          if (!item) return;
          if (action === 'remove') entry.items = entry.items.filter(one => one.id !== id);
          else if (action === 'toggle') item.enabled = item.enabled === false;
          else if (action === 'set') { if (kind) item.kind = kind; if (aware) item.aware = aware; }
        });
      }
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.tastes = tastes;
      await commit(next, true);
      refreshPrompt();
    },
    onAddFact: async ({ ids, text, shelf, knowers, reach }) => {
      const key = groupKey(ids);
      assertHeadcanonPair(key);
      const fact = shelf === 'open' || headcanonPairIds(key).length < 2;
      const { headcanons, added } = addHeadcanons(state, key, [fact ? { text, shelf: 'open', knowers, reach } : { text }], { source: 'manual' });
      if (!added) throw new Error('Такое уже записано.');
      await commitHeadcanons(headcanons);
    },
    onBetweenCard: async ({ key, patch = {}, addHook, addPast, pinHook, playHook, removeHook, removePast }) => {
      assertHeadcanonPair(key);
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.between = updateBetween(state, key, card => {
        Object.assign(card, patch);
        if (addHook) card.hooks.push(newHook(addHook, true));
        if (addPast) card.past.push(newPast(addPast));
        const hook = card.hooks.find(item => item.id === (pinHook ?? playHook));
        if (pinHook && hook) { if (hook.pinned) delete hook.pinned; else hook.pinned = true; }
        if (playHook && hook) card.past.push(newPast(hook.text));
        card.hooks = card.hooks.filter(item => item.id !== playHook && item.id !== removeHook);
        card.past = card.past.filter(item => item.id !== removePast);
      });
      // the card's tempo is the tempo of both lines of a pair
      if (patch.tempo) {
        const ids = headcanonPairIds(key);
        next.ui.pairTempo = { ...(next.ui.pairTempo ?? {}) };
        for (const line of Object.values(next.relationships)) {
          if (!ids.includes(line.from) || !ids.includes(line.to)) continue;
          if (patch.tempo === 'normal') delete next.ui.pairTempo[line.id]; else next.ui.pairTempo[line.id] = patch.tempo;
        }
      }
      await commit(next, true);
      refreshPrompt();
    },
    onBetweenHooks: async ({ key }) => {
      assertHeadcanonPair(key);
      const scene = `(Nothing to report. Suggest exactly three «hook-add» for CARD ${key} and nothing else.)\n${recentSceneText(SillyTavern.getContext().chat, 6, 6000)}`;
      const hooks = (await askBetween(scene, headcanonPairIds(key))).filter(change => change.kind === 'hook-add' && change.key === key).slice(0, 3);
      if (!hooks.length) throw new Error('Модель не предложила зацепок.');
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.between = updateBetween(state, key, card => { card.hooks = [...card.hooks.filter(item => item.pinned), ...hooks.map(change => newHook(change.text))]; });
      await commit(next, true);
      refreshPrompt();
    },
    onBetweenTop: async ({ key, move }) => {
      assertHeadcanonPair(key);
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.betweenTop = moveTop(next.ui.betweenTop, key, move);
      await commit(next, true);
    },
    onWorldNote: async payload => {
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.worldNotes = updateWorldNotes(state, payload);
      await commit(next, true);
      refreshPrompt();
    },
    /** A habit or a fact that is really about the place or the rules moves to «Мир». */
    onHeadcanonToWorld: async ({ key, id }) => {
      assertHeadcanonPair(key);
      const item = state.ui?.headcanons?.[key]?.items?.find(candidate => candidate.id === id);
      if (!item) throw new Error('Запись не найдена.');
      const next = structuredClone(state);
      next.ui.worldNotes = updateWorldNotes(state, { text: item.text, kind: 'other' });
      next.ui.headcanons[key].items = next.ui.headcanons[key].items.filter(candidate => candidate.id !== id);
      await commit(next, true);
      await prepareHeadcanons();
      refreshPrompt();
    },
    onRenderBetween: ({ container }) => betweenPage?.renderWindow(container),
    onBetweenEvery: async ({ every }) => {
      if (reviewEvery(every) !== every) throw new Error('Впишите число постов от 0 до 200.');
      settings.betweenEvery = every;
      SillyTavern.getContext().saveSettingsDebounced();
      notify();
    },
    onBetweenReview: async () => {
      if (!await runReview()) globalThis.toastr?.info?.('Между ними ничего не изменилось.', 'Закулисье');
    },
    onBetweenApply: async ({ ids }) => {
      const changes = (state.ui?.betweenReview?.changes ?? []).map(change => ({ ...change, on: ids.includes(change.id) }));
      const written = applyReview(state, changes);
      const next = structuredClone(state);
      Object.assign(next.ui, written);
      delete next.ui.betweenReview;
      await commit(next, true);
      await prepareHeadcanons();
      refreshPrompt();
      notify();
    },
    /** «Что устарело?»: the long-lived notes against the story; the answer waits for her choice. */
    onStaleCheck: async () => {
      const candidates = staleCandidates(state);
      if (!candidates.length) throw new Error('Пока нечего проверять: нет зацепок, «не решено», фактов, привычек и перемен в мире.');
      const context = SillyTavern.getContext();
      const chatId = context.getCurrentChatId?.();
      const story = {
        chronicle: buildChroniclePrompt(chronicleState(), { maxCharacters: 24000 }),
        posts: postsText(context.chat, 12),
      };
      const items = await askStale(context, candidates, story);
      if (context.getCurrentChatId?.() !== chatId) return;
      if (!items.length) {
        globalThis.toastr?.success?.(`Проверил ${candidates.length}: всё ещё актуально.`, 'Закулисье');
        return;
      }
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.staleReview = { items, checked: candidates.length };
      await commit(next, true);
      notify();
    },
    onStaleApply: async ({ choices = {} }) => {
      const items = state.ui?.staleReview?.items ?? [];
      const next = applyStale(state, items, choices);
      delete next.ui.staleReview;
      await commit(next, true);
      await prepareHeadcanons();
      refreshPrompt();
      notify();
    },
    /** «✂ В записи» on an arc: the arc and its chapters are read into short records; nothing is written until she applies. → { records, people } */
    onArcSplitRead: async ({ id }) => {
      const chronicle = chronicleState();
      const arc = chronicle.summaries.find(item => item.id === id);
      if (!arc) throw new Error('Такой записи нет');
      // an arc is read with the chapters it is made of; a chapter is read as it stands
      const chapters = chronicle.summaries.filter(item => (arc.childIds ?? []).includes(item.id)).map(item => ({ title: item.title ?? '', text: item.text }));
      const context = SillyTavern.getContext();
      const chatId = context.getCurrentChatId?.();
      const records = await askArcSplit(context, state, arc, chapters);
      if (context.getCurrentChatId?.() !== chatId) return { records: [], people: [] };
      const people = Object.values(state.entities ?? {}).map(entity => ({ id: entity.id, name: entity.name, persona: entity.id === state.ui?.personaId }));
      return { records, people };
    },
    onArcSplitApply: async ({ records = [], id = '' }) => {
      const result = applyArcSplit(state, records);
      const next = structuredClone(state);
      next.ui ??= {};
      // what was cut into records is not sent twice: the chapter switches itself off (it can be switched on again)
      if (id && result.written && next.ui.chronicle?.summaries?.some(item => item.id === id)) next.ui.chronicle = setSummaryOff(next.ui.chronicle, id, true);
      next.ui.headcanons = result.headcanons;
      next.ui.between = result.between;
      next.ui.worldNotes = result.worldNotes;
      await commit(next, true);
      await prepareHeadcanons();
      refreshPrompt();
      notify();
      return { written: result.written, skipped: result.skipped };
    },
    onStaleDismiss: async () => {
      const next = structuredClone(state);
      delete next.ui?.staleReview;
      await commit(next, true);
      notify();
    },
    onBetweenDismiss: async () => {
      const next = structuredClone(state);
      delete next.ui?.betweenReview;
      await commit(next, true);
      notify();
    },
    /** A fact of this chat → a record tied to the cards: it follows them into every chat, the cards stay as written. */
    onFactForever: async ({ key, id }) => {
      const item = state.ui?.headcanons?.[key]?.items?.find(candidate => candidate.id === id);
      const map = new Map([...cardsByEntity(state, locationLibrary.get())].map(([entityId, card]) => [entityId, card.id]));
      const cardIds = headcanonPairIds(key).map(entityId => map.get(entityId));
      if (!item || cardIds.some(cardId => !cardId)) throw new Error('У этого героя в чате нет карточки.');
      locationLibrary.set(addBond(locationLibrary.get(), { type: 'headcanon', text: item.text, cardIds }).library);
      await commitHeadcanons(updateHeadcanons(state, key, entry => { entry.items = entry.items.filter(candidate => candidate.id !== id); }));
      notify();
    },
    // «Вспомнить в следующем ответе»: a one-off stage cue with the record's text.
    onRecallRecord: async ({ text }) => {
      if (!settings.enabled) throw new Error('Закулисье выключено.');
      await saveDirection(armCue(directionState(), { kind: 'recall', text, id: uniqueId('cue') }, Object.keys(state.entities)));
    },
    onRemoveHeadcanon: async ({ key, id }) => {
      assertHeadcanonPair(key);
      await commitHeadcanons(updateHeadcanons(state, key, entry => { entry.items = entry.items.filter(item => item.id !== id); }));
    },
    onSetHeadcanonAuto: async ({ key, auto }) => {
      assertHeadcanonPair(key);
      await commitHeadcanons(updateHeadcanons(state, key, entry => { entry.auto = Boolean(auto); }));
    },
    onGenerateHeadcanons: async ({ key }) => {
      assertHeadcanonPair(key);
      if (isGenerationActive()) await waitForGenerationEnd();
      const ids = headcanonPairIds(key);
      const loreContext = await loreAbout(ids);
      const existing = (state.ui?.headcanons?.[key]?.items ?? []).map(item => item.text);
      const texts = await generateHeadcanons(routedContext(SillyTavern.getContext(), settings, 'generation'), state, ids, { loreContext, existing });
      const { headcanons, added } = addHeadcanons(state, key, texts, { source: 'lore' });
      await commitHeadcanons(headcanons);
      return added;
    },
    onToggleStrangers: async ({ relationshipId: id, strangers }) => {
      const relation = state.relationships[id];
      if (!relation) throw new Error('Линия не найдена.');
      const key = [relation.from, relation.to].sort().join('|');
      const next = structuredClone(state);
      next.ui ??= {};
      const pairs = new Set(next.ui.strangerPairs ?? []);
      if (strangers) pairs.add(key); else pairs.delete(key);
      next.ui.strangerPairs = [...pairs];
      await commit(next, true);
    },
    onSetHiddenScales: async ({ relationshipId: id, hiddenScales }) => {
      if (!state.relationships[id]) throw new Error('Линия не найдена.');
      await commit(applyOperation(state, createOperation('scales.hide', { relationshipId: id, hiddenScales }, {
        transactionId: uniqueId('manual'), reason: 'Видимость шкал линии', timestamp: new Date().toISOString(),
      })), true);
    },
    onGetDiagnostics: () => formatLog({
      'Закулисье': 'журнал диагностики',
      'Браузер': globalThis.navigator?.userAgent ?? '?',
      'Экран': `${globalThis.innerWidth ?? '?'}×${globalThis.innerHeight ?? '?'}`,
      'Автоанализ': settings.autoAnalyze ? 'вкл' : 'выкл',
      'Инъекция': settings.enabled && settings.injectPrompt ? 'вкл' : 'выкл',
      // Never the key or the URL: only which mode is used.
      'Вспомогательный API': settings.aux?.mode === 'profile' ? 'профиль подключения' : settings.aux?.mode === 'custom' ? 'свой URL' : 'выкл',
      'Эмбеддинги': settings.embeddings?.mode === 'local' ? `локально (${settings.embeddings.localModel})` : settings.embeddings?.mode === 'api' ? `API (${settings.embeddings.format})` : 'выкл',
      'Персонажей / линий': `${Object.keys(state.entities).length} / ${Object.keys(state.relationships).length}`,
    }),
    onClearDiagnostics: () => { clearLog(); notify(); },
    /** Написать разделы карточки по пожеланиям (в черновик карточки; сохраняет сам пользователь). payload: { card, sections, others, origin, wishes, onProgress } */
    /** The loose notes about an AU → the four fields of a folder's AU (a draft for the user to check). */
    onFolderAuParse: async ({ text, folderName = '' }) => {
      const raw = await withBusy('разбираю АУ…', () => routedContext(SillyTavern.getContext(), settings, 'cardgen').generateRaw({ prompt: auParsePrompt(text, folderName), trimNames: false }));
      return parseAuAnswer(raw);
    },
    onCardGenerate: ({ onProgress, onSection, ...request }) => generateCardSections(routedContext(SillyTavern.getContext(), settings, 'cardgen'), request, onProgress, onSection, (text, about) => mentionsFor(text, about ? { ...request.card, links: [(request.card?.links ?? []).find(link => link.id === about) ?? { id: about }] } : request.card)),
    /** «Углубить характер»: → { text, note }, nothing is replaced here. payload: { card, title, text, others, wishes } */
    onCardDeepen: request => deepenCharacter(routedContext(SillyTavern.getContext(), settings, 'deepen'), { ...request, neighbours: neighboursOf(request.card, locationLibrary.get().characters) }),
    /** Переезд со старых Кулис и Пудреницы: что стоит рядом и есть ли данные (у Закулисья те же ключи настроек и чата, так что данные подхватываются сами). */
    onMoveStatus: async () => {
      const root = SillyTavern.getContext().extensionSettings;
      let old = [];
      try {
        await extensionApi.ready();
        const off = new Set(extensionApi.disabled());
        old = extensionApi.names()
          .filter(id => /kulisy|pudrenitsa/i.test(folderName(id)))
          .map(id => ({ id, folder: folderName(id), title: /pudrenitsa/i.test(folderName(id)) ? 'Пудреница' : 'Кулисы', enabled: !off.has(id) }));
      } catch (error) { console.warn('[Закулисье] Список расширений недоступен.', error); }
      return { old, hasKulisy: Boolean(root.kulisy), hasPudrenitsa: Boolean(root.pudrenitsa) };
    },
    onMoveDisableOld: async () => {
      await extensionApi.ready();
      const off = new Set(extensionApi.disabled());
      const targets = extensionApi.names().filter(id => /kulisy|pudrenitsa/i.test(folderName(id)) && !off.has(id));
      for (const id of targets) await extensionApi.setEnabled(id, false);
      return { disabled: targets.map(folderName) };
    },
    onBackupExport: () => {
      const backup = buildBackup(SillyTavern.getContext().extensionSettings);
      // the people of the worlds are not in the settings any more (they are in the encyclopedia's file): the copy takes them from there
      if (libraryInFile && backup.settings.kulisy) backup.settings.kulisy.locationLibrary = structuredClone(locationLibrary.get());
      return { data: backup, filename: backupFilename() };
    },
    /** text — файл копии. Заменяет настройки и библиотеки; свои ключи доступа остаются. Потом страница перезагружается. */
    onBackupImport: async ({ text }) => {
      const backup = parseBackup(text);
      const info = summarizeBackup(backup);
      const lines = [
        info.exportedAt ? `Копия от ${new Date(info.exportedAt).toLocaleString('ru-RU')}.` : '',
        `Внутри: карточек ${info.cards}, локаций ${info.places}, вещей ${info.items}${info.hasPudrenitsa ? ', настройки Пудреницы' : ''}.`,
        'Всё, что сейчас есть в Закулисье на этом компьютере (карточки, локации, гардероб, настройки), будет ЗАМЕНЕНО содержимым файла. Свои ключи доступа к моделям останутся. Чаты не меняются.',
      ].filter(Boolean).map(escapePopupText).join('<br><br>');
      const accepted = await SillyTavern.getContext().Popup.show.confirm('Загрузить копию Закулисья?', lines, { okButton: 'Заменить и перезагрузить', cancelButton: 'Отмена', allowVerticalScrolling: true });
      if (accepted !== SillyTavern.getContext().POPUP_RESULT.AFFIRMATIVE) return false;
      const context = SillyTavern.getContext();
      const replaced = applyBackup(context.extensionSettings, backup);
      // a copy keeps the people of the worlds inside the settings' part: they go back into the encyclopedia's file, not into the settings
      const restored = context.extensionSettings.kulisy?.locationLibrary;
      if (libraryInFile && restored) {
        delete context.extensionSettings.kulisy.locationLibrary;
        locationLibrary.set(restored);
        await worldsStore.flush();
      }
      context.saveSettingsDebounced();
      globalThis.toastr?.success?.('Копия загружена. Страница перезагрузится.', 'Закулисье', { timeOut: 4000 });
      setTimeout(() => globalThis.location?.reload?.(), 2500);
      return { replaced };
    },
    /** «Чистилка»: разделы настроек, которые остались от удалённых расширений. Сначала показ, потом файл-копия, потом удаление. */
    onCleanerScan: async () => {
      const settingsRoot = SillyTavern.getContext().extensionSettings;
      try {
        await extensionApi.ready();
        return { ...scanSettings(settingsRoot, extensionApi.names().map(folderName)), unknown: false };
      } catch (error) {
        console.warn('[Закулисье] Список расширений недоступен: «папки нет» определено не будет.', error);
        return { ...scanSettings(settingsRoot, []), unknown: true };
      }
    },
    onCleanerPrepare: ({ keys }) => ({ data: buildCleanerBackup(SillyTavern.getContext().extensionSettings, keys), filename: cleanerFilename() }),
    onCleanerRemove: async ({ keys }) => {
      const context = SillyTavern.getContext();
      const chosen = buildCleanerBackup(context.extensionSettings, keys);
      const names = Object.keys(chosen.removed);
      const accepted = await context.Popup.show.confirm('Убрать настройки расширений?', `${names.map(escapePopupText).join(', ')}<br><br>Файл-копия этих настроек уже скачана: из неё их можно вернуть. Расширения, которые ещё стоят и работают, начнут с пустых настроек. Продолжить?`, { okButton: 'Убрать', cancelButton: 'Отмена', allowVerticalScrolling: true });
      if (accepted !== context.POPUP_RESULT.AFFIRMATIVE) return false;
      const result = removeSettings(context.extensionSettings, names);
      context.saveSettingsDebounced();
      return { ...result, size: formatBytes(result.bytes) };
    },
    onCleanerRestore: async ({ text }) => {
      const context = SillyTavern.getContext();
      const result = restoreSettings(context.extensionSettings, parseCleanerBackup(text));
      if (result.restored.length) context.saveSettingsDebounced();
      return result;
    },
    onRefreshScene: async () => { await prepareHeadcanons(); refreshPrompt(); },
    onAuxProfiles: () => listAuxProfiles(SillyTavern.getContext()),
    onWhoDoes: ({ purpose }) => whoDoesPurpose(purpose),
    onLocalEmbeddingModels: () => Object.entries(LOCAL_MODELS).map(([id, model]) => ({ id, label: model.label })),
    /** Embeds two short texts with the settings being edited; the first local run downloads the model. */
    onSenseSearch: async ({ query, texts }) => {
      const config = settings.embeddings ?? {};
      if (!config.mode || config.mode === 'off') throw new Error('Поиск по смыслу выключен: включите «Смысловой поиск» в «Настройки → Модели и API».');
      const [asked] = await embedTexts(config, [query], 'query');
      const vectors = await embedTexts(config, texts.map(text => text || ' '), 'passage');
      return vectors.map(vector => cosine(asked, vector));
    },
    onTestEmbeddings: async ({ embeddings }) => {
      const config = normalizeEmbeddings({ ...settings.embeddings, ...embeddings });
      if (config.mode === 'off') throw new Error('Смысловой поиск выключен.');
      const started = Date.now();
      // A close and a far pair: every model has its own scale, so the user sees where the threshold belongs.
      const [scene] = await embedTexts(config, ['Они вместе идут домой под дождём'], 'query');
      const [fact, far] = await embedTexts(config, ['Он всегда провожает её до дома', 'Цены на бензин снова выросли'], 'passage');
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      const near = cosine(scene, fact);
      const away = cosine(scene, far);
      logEvent('info', `Проверка эмбеддингов: ${scene.length} измерений за ${seconds} с, близкое ${near.toFixed(2)}, далёкое ${away.toFixed(2)}`);
      const suggested = Math.min(0.95, Math.max(0, Math.round(((near + away) / 2) / 0.05) * 0.05));
      return { text: `Работает: вектор из ${scene.length} чисел за ${seconds} с.`, dims: scene.length, seconds: Number(seconds), near, away, suggested: Number(suggested.toFixed(2)) };
    },
    onAuxPurposes: () => ({ ...AUX_PURPOSES }),
    /** Where pictures go and what the folder plugin says; never throws (a missing plugin is a normal answer). */
    onWardrobeInboxRefresh: () => refreshInbox(),
    /** The folder of a section (shelf / gender / section) is made when the section is opened, not all 90 up front. Never throws. */
    onWardrobePrepareFolder: async ({ shelf, gender, category } = {}) => {
      try {
        if (!inboxInfo.available) return false;
        await prepareInbox(SillyTavern.getContext(), [treeDirFor({ shelf, gender, category })]);
        return true;
      } catch (error) {
        logEvent('warn', 'Папку раздела не удалось создать', error);
        return false;
      }
    },
    onImageStorageStatus: async () => ({
      storage: settings.imageStorage === 'folder' ? 'folder' : 'server',
      plugin: await folderStorageStatus(),
      counts: countImages(wardrobeStore.get(), locationLibrary.get()),
    }),
    onSetImageFolder: async ({ folder }) => {
      const saved = await setImageFolder(SillyTavern.getContext(), folder);
      logEvent('info', saved ? 'Папка для картинок выбрана' : 'Папка для картинок забыта');
      inboxPrepared = false;
      refreshInbox().catch(() => {});
      if (!saved && settings.imageStorage === 'folder') await changeSettings({ settings: { imageStorage: 'server' } });
      return saved;
    },
    onBrowseImageFolder: () => browseImageFolder(SillyTavern.getContext()),
    /** Moves every picture into the chosen storage: copy, save the new paths, delete the old files. */
    onMoveImages: async ({ to }) => {
      if (to === 'folder') {
        const plugin = await folderStorageStatus();
        if (!plugin.installed) throw new Error('Плагин «kulisy-images» не найден — перенос в папку невозможен.');
        if (!plugin.ready) throw new Error(plugin.error || 'Папка для картинок не выбрана.');
      }
      const result = await withBusy('Переношу картинки…', () => moveImages(to, {
        getWardrobe: () => wardrobeStore.get(),
        setWardrobe: next => wardrobeStore.set(next),
        getLibrary: () => locationLibrary.get(),
        setLibrary: next => locationLibrary.set(next),
        copy: (path, storage, tree) => copyImageTo(SillyTavern.getContext(), path, storage, tree),
        remove: path => deleteWardrobeImage(SillyTavern.getContext(), path),
        log: (level, text, error) => logEvent(level, text, error),
      }));
      logEvent('info', `Перенос картинок (${to}): перенесено ${result.moved}, не вышло ${result.failed}, старых копий осталось ${result.leftovers}`);
      return result;
    },
    /** Does the chosen model see pictures? A red square, one word back. */
    onTestVision: async ({ vision }) => {
      const answer = await withBusy('Проверяю модель для картинок…', () => askAboutImage(SillyTavern.getContext(), vision ?? settings.wardrobeVision, TEST_IMAGE, TEST_PROMPT));
      const text = String(answer).trim().slice(0, 80);
      return /red|красн/i.test(text) ? `Модель видит картинки: «${text}»` : `Модель ответила «${text}» — похоже, картинку она не видит (ждали «red»).`;
    },
    onFetchAuxModels: ({ url, key }) => fetchAuxModels(SillyTavern.getContext(), url, key),
    /** A tiny request with the settings being edited (not yet saved). */
    /** The same tiny request for the translation model being edited. */
    onTestTranslate: async ({ translate }) => {
      const candidate = normalizeTranslate({ ...settings.translate, ...translate });
      if (candidate.mode === 'off') throw new Error('Модель для перевода выключена: перевод идёт, как у остальных функций.');
      const started = Date.now();
      const reply = await auxGenerate(SillyTavern.getContext(), { ...settings.aux, ...candidate }, [{ role: 'user', content: 'Translate into English, reply with the translation only: «привет».' }]);
      logEvent('info', `Проверка модели для перевода: ответ за ${Date.now() - started} мс`);
      return `Ответ получен за ${((Date.now() - started) / 1000).toFixed(1)} с: «${String(reply).trim().slice(0, 60)}»`;
    },
    onTestAskModel: async ({ askModel }) => {
      const candidate = normalizeAskModel({ ...settings.askModel, ...askModel });
      if (candidate.mode !== 'profile' && candidate.mode !== 'custom') throw new Error('Своя модель не выбрана: проверять здесь нечего.');
      const started = Date.now();
      const reply = await auxGenerate(SillyTavern.getContext(), { ...settings.aux, ...candidate }, [{ role: 'user', content: 'Reply with the single word OK.' }]);
      logEvent('info', `Проверка модели Сиесты: ответ за ${Date.now() - started} мс`);
      return `Ответ получен за ${((Date.now() - started) / 1000).toFixed(1)} с: «${String(reply).trim().slice(0, 60)}»`;
    },
    onTestDeepModel: async ({ deepModel }) => {
      const candidate = normalizeAskModel({ ...settings.deepModel, ...deepModel });
      if (candidate.mode !== 'profile' && candidate.mode !== 'custom') throw new Error('Своя модель не выбрана: проверять здесь нечего.');
      const started = Date.now();
      const reply = await auxGenerate(SillyTavern.getContext(), { ...settings.aux, ...candidate }, [{ role: 'user', content: 'Reply with the single word OK.' }]);
      logEvent('info', `Проверка модели «Углубить характер»: ответ за ${Date.now() - started} мс`);
      return `Ответ получен за ${((Date.now() - started) / 1000).toFixed(1)} с: «${String(reply).trim().slice(0, 60)}»`;
    },
    onTestWhereModel: async ({ whereModel }) => {
      const candidate = normalizeWhereModel({ ...settings.whereModel, ...whereModel });
      if (candidate.mode !== 'profile' && candidate.mode !== 'custom') throw new Error('Своя модель не выбрана: проверять здесь нечего.');
      const started = Date.now();
      const reply = await auxGenerate(SillyTavern.getContext(), { ...settings.aux, ...candidate }, [{ role: 'user', content: 'Reply with the single word OK.' }]);
      logEvent('info', `Проверка модели «Кто где»: ответ за ${Date.now() - started} мс`);
      return `Ответ получен за ${((Date.now() - started) / 1000).toFixed(1)} с: «${String(reply).trim().slice(0, 60)}»`;
    },
    onTestAux: async ({ aux }) => {
      const candidate = normalizeAux({ ...settings.aux, ...aux });
      if (candidate.mode === 'off') throw new Error('Вспомогательный API выключен.');
      const started = Date.now();
      const reply = await auxGenerate(SillyTavern.getContext(), candidate, [{ role: 'user', content: 'Reply with the single word OK.' }]);
      logEvent('info', `Проверка вспомогательного API: ответ за ${Date.now() - started} мс`);
      return `Ответ получен за ${((Date.now() - started) / 1000).toFixed(1)} с: «${String(reply).trim().slice(0, 60)}»`;
    },
    onAnalyzeCurrent: () => runManualCheck(lastBotMessageIndex()),
    onAnalyzeHistory: enqueueHistory,
  };

  studio = createRelationshipStudio({
    store, callbacks, open: false, encyclopedia, help: helpStore,
    layout: settings.studio,
    // The place of the window and the last tab are a preference, not chat data: extension settings.
    onLayoutChange(value) {
      settings.studio = normalizeLayout(value);
      context.saveSettingsDebounced();
    },
    // A link from one page to another window (a pin on the map → the card): the other window opens, this one stays.
    onOpenTab: tab => openStudioTab(tab),
    directionPresets,
    // The pages that moved into the settings window of the tavern (settings, history, checks, dice, names): a link to one opens it there.
    onMoved: (page, extra) => (controller?.personaBridge?.openSettingsPage ? controller.personaBridge.openSettingsPage(page, extra) : false),
    // The persona window is the former Pudrenitsa's: Kulisy only embeds the card editor into it.
    onOpenPersonas: avatar => controller?.personaBridge?.openPersona?.(avatar),
    onNativePersonas: () => controller?.personaBridge?.personaWindow?.native?.(),
  });

  function mountShell() {
    unmountShell();
    const conflicts = detectConflicts(SillyTavern.getContext());
    // The settings drawer is easy to miss; a double relationship prompt is not.
    const engine = conflicts.find(item => item.id === 'relationship-engine');
    if (engine) globalThis.toastr?.warning?.(engine.message, engine.title, { timeOut: 12000 });
    unmountShell = mountExtensionShell({
      settings,
      conflicts,
      onOpenStudio: () => studio.open(),
      onSettingsChanged: () => {
        context.saveSettingsDebounced();
        refreshPrompt();
      },
    });
  }

  function listen(type, handler) {
    if (!type) return;
    context.eventSource.on(type, handler);
    listeners.push(() => context.eventSource.removeListener(type, handler));
  }

  function fingerprint(text) {
    let hash = 2166136261;
    for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return (hash >>> 0).toString(36);
  }

  /** SillyTavern marks active generation on body; never run analysis or forced saves in parallel with it. */
  function isGenerationActive() {
    return typeof document !== 'undefined' && document.body?.dataset?.generating === 'true';
  }

  // Watch the attribute instead of polling: phone browsers freeze timers in a
  // background tab, so a polling loop could time out while the screen was off.
  async function waitForGenerationEnd(timeoutMs = 600000) {
    if (!isGenerationActive()) return;
    logEvent('info', 'Жду окончания основной генерации перед анализом');
    await new Promise(resolve => {
      let timer = null;
      const observer = new MutationObserver(() => { if (!isGenerationActive()) done(); });
      function done() { clearTimeout(timer); observer.disconnect(); resolve(); }
      observer.observe(document.body, { attributes: true, attributeFilter: ['data-generating'] });
      timer = setTimeout(done, timeoutMs);
    });
    if (isGenerationActive()) throw new Error('Основная генерация не завершилась вовремя; анализ отменён.');
  }

  function isPageHidden() {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  /** Phones suspend network requests of hidden tabs; start analysis only when the user is back. */
  function waitUntilVisible() {
    if (!isPageHidden()) return Promise.resolve();
    logEvent('info', 'Вкладка скрыта — анализ отложен до возвращения в таверну');
    return new Promise(resolve => {
      const onVisible = () => {
        if (isPageHidden()) return;
        document.removeEventListener('visibilitychange', onVisible);
        resolve();
      };
      document.addEventListener('visibilitychange', onVisible);
    });
  }

  /** One retry when the request died because the tab was hidden mid-flight. */
  async function analyzeWithResume(ctx, sourceState, message, loreContext, options = {}, reading = settings) {
    let hiddenDuringRequest = false;
    const markHidden = () => { if (isPageHidden()) hiddenDuringRequest = true; };
    document.addEventListener('visibilitychange', markHidden);
    try {
      return await analyzeMessage(routedContext(ctx, settings, 'analysis'), sourceState, message, reading, loreContext, options);
    } catch (error) {
      if (!hiddenDuringRequest) throw error;
      logEvent('warn', 'Запрос анализа прервался, пока вкладка была скрыта — повторяю', error);
      await waitUntilVisible();
      return analyzeMessage(routedContext(ctx, settings, 'analysis'), sourceState, message, reading, loreContext, options);
    } finally {
      document.removeEventListener('visibilitychange', markHidden);
    }
  }

  /** Returns the operations to apply: all, only the small ones, or null when cancelled. */
  async function confirmLargeChanges(operations) {
    // A jump is judged after the chat's tempo: on «очень медленно» +12 becomes +3 and is not a jump.
    const tempo = state.ui?.tempo ?? 'normal';
    const isLarge = item => Math.abs(tempoDelta(Number(item.delta), tempo)) >= settings.largeChangeThreshold;
    if (!settings.confirmLargeChanges || !operations.some(isLarge)) return operations;
    const smallOnly = operations.filter(item => !isLarge(item));
    const shown = operations.map(item => ({ ...item, delta: tempoDelta(Number(item.delta), tempo) }));
    const rows = describeProposedChanges(state, shown, settings.largeChangeThreshold).map(change => {
      const sign = change.delta > 0 ? '+' : '';
      const line = `${escapeHtml(change.from)} → ${escapeHtml(change.to)}: ${escapeHtml(change.scale)} ${sign}${change.delta}`;
      return `<li style="margin:4px 0">${change.large ? `<b>${line}</b>` : line}${change.reason ? `<br><small>${escapeHtml(change.reason)}</small>` : ''}</li>`;
    }).join('');
    const result = await context.Popup.show.confirm(
      'Скачок в отношениях',
      `<p>Анализатор предлагает крупное изменение (порог ${settings.largeChangeThreshold}). Крупные выделены:</p><ul style="text-align:left;margin:0;padding-left:18px">${rows}</ul><p>Воспоминания и напряжения из этого ответа сохранятся при любом выборе, кроме «Отменить».</p>`,
      {
        okButton: 'Применить всё',
        cancelButton: 'Отменить',
        customButtons: [{ text: 'Только мелкие', result: context.POPUP_RESULT.CUSTOM1, tooltip: 'Отбросить крупные изменения шкал, остальное применить' }],
      },
    );
    if (result === context.POPUP_RESULT.AFFIRMATIVE) return operations;
    if (result === context.POPUP_RESULT.CUSTOM1) return smallOnly;
    return null;
  }

  /** Ask the user about unregistered scene participants. Returns [] / accepted list, or null if analysis was cancelled. */
  async function confirmNewCharacters(characters, ctx) {
    if (!characters?.length) return [];
    // Popup text is HTML: names and notes come from the model and must be escaped.
    const lines = characters.map(character =>
      `<li>${escapeHtml(character.name)}${character.aliases.length ? ` (${escapeHtml(character.aliases.join(', '))})` : ''}${character.note ? ` — ${escapeHtml(character.note)}` : ''}</li>`).join('');
    const accepted = await ctx.Popup.show.confirm(
      'Новые персонажи в сцене',
      `<p>В этом ответе участвуют незарегистрированные персонажи:</p><ul style="text-align:left;margin:0;padding-left:18px">${lines}</ul><p>Добавить их и линии отношений с ними? Ответ «Нет» сохранит анализ только по известным персонажам.</p>`,
    );
    if (accepted !== ctx.POPUP_RESULT.AFFIRMATIVE) return [];
    return characters;
  }

  /** The story of the reply being written ({ length, continued, have }), what a button asked for, and whether «стоп» was pressed. */
  let storyTurn = null;
  let storyAsked = null;
  let storyStopped = false;
  /** «Продолжить»: the end of the old text ({ tail }), so the seam can be found and told to the model. */
  let continueSeam = null;
  /** What stood in the input field while a reply without a post was being started. */
  let heldDraft = '';

  function giveDraftBack() {
    const field = typeof document === 'undefined' ? null : document.getElementById('send_textarea');
    if (!heldDraft || !field) return;
    field.value = field.value ? `${heldDraft}\n${field.value}` : heldDraft;
    heldDraft = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /**
   * The narrator writes and nothing goes into the chat under her name: the typed text is put aside, and
   * `automatic_trigger` keeps the tavern from adding its «send if empty» message.
   */
  function generateWithoutPost(type = 'normal') {
    const field = typeof document === 'undefined' ? null : document.getElementById('send_textarea');
    if (field) { heldDraft = field.value; field.value = ''; }
    return Promise.resolve(SillyTavern.getContext().generate?.(type, { automatic_trigger: true }))
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'))
      .finally(giveDraftBack);
  }

  /** How many replies are being read right now: the drawer says the scene is about to change. */
  let sceneReading = 0;

  async function processMessage(messageIndex, force = false, expectedChatId, expectedEpoch = chatEpoch) {
    const message = SillyTavern.getContext().chat?.[messageIndex];
    const reads = settings.enabled && settings.trackKnowledge !== false && message && !message.is_user && message.mes
      && (force || messageMarker(message)?.fingerprint !== fingerprint(message.mes));
    if (!reads) return readReply(messageIndex, force, expectedChatId, expectedEpoch);
    sceneReading += 1;
    notify();
    try { return await readReply(messageIndex, force, expectedChatId, expectedEpoch); }
    finally {
      sceneReading -= 1;
      notify();
    }
  }

  async function readReply(messageIndex, force, expectedChatId, expectedEpoch) {
    const ctx = SillyTavern.getContext();
    const sourceChatId = ctx.getCurrentChatId();
    const label = `Сообщение #${messageIndex}`;
    const skip = reason => { logEvent('info', `${label}: анализ пропущен — ${reason}`); return { applied: 0, skipped: reason }; };
    if ((expectedChatId != null && sourceChatId !== expectedChatId) || expectedEpoch !== chatEpoch) return skip('чат сменился до начала анализа');
    if (isGenerationActive()) await waitForGenerationEnd();
    if (expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== sourceChatId) return skip('чат сменился во время генерации');
    const message = ctx.chat?.[messageIndex];
    if (!settings.enabled) return skip('расширение выключено');
    if (!message || message.is_user || !message.mes?.trim()) return skip('нет ответа бота с текстом');
    if (awaitsNewSwipe(message)) return skip('пишется новый вариант ответа: прочитаю, когда он придёт');
    // A reply the history analysis took in has its relations already; by hand it is read again only by the chronicler (scene, time, place, who knows what).
    const byHistory = Boolean(messageMarker(message)?.historyImported);
    if (byHistory && !force) return skip('уже учтено в анализе истории');
    const chronicleOnly = byHistory && force;
    if (chronicleOnly && settings.trackKnowledge === false && settings.trackWorld === false) throw new Error('Летописец выключен в настройках (знания и сцена), читать нечего.');
    const textHash = fingerprint(message.mes);
    if (!force && messageMarker(message)?.fingerprint === textHash) return skip('этот текст уже проанализирован');
    if (!force) await waitUntilVisible();
    // Analyse against the state WITHOUT this message's earlier result. A re-check
    // (swipe back, edit, manual) told "already recorded" about the very memories and
    // events it is about to roll back would leave them out, and they would be lost.
    const sourceState = state.operations.some(operation => operation.messageId === String(messageIndex))
      ? rollbackMessage(state, String(messageIndex)) : state;
    const loreContext = cardLore(sourceState, presentIds(sourceState), 5000);
    if (expectedEpoch !== chatEpoch) return skip('чат сменился');
    logEvent('info', `${label}: анализ начат${force ? ' (вручную)' : ''}`);
    // the reply together with what was written in the phone window since the chronicler last looked
    const phoneRead = replyWithPhone(ctx.chat, messageIndex);
    // …and with the player's posts since the previous reply: the chroniclers and the relationships read them too.
    const scene = withPlayerPosts(ctx.chat, messageIndex, phoneRead.ids.length ? phoneRead.text : message.mes);
    const read = scene.posts || phoneRead.ids.length ? { ...message, mes: scene.text, playerPosts: scene.posts } : message;
    const notePhone = () => {
      if (!phoneRead.ids.length) return false;
      message.extra ??= {};
      message.extra[PHONE_READ] = phoneRead.ids;
      return true;
    };
    // A story asked for by her is read whole, however long.
    const reading = message.extra?.[STORY_EXTRA] ? { ...settings, analysisMaxCharacters: Math.max(settings.analysisMaxCharacters, read.mes.length) } : settings;
    const headcanonKeys = autoHeadcanonKeys(sourceState, read.mes);
    const knowledge = settings.trackKnowledge !== false
      ? { candidates: await knowledgeCandidates(sourceState, read.mes) } : null;
    // The scene chronicler (time, place, clothes, things) travels with the knowledge one.
    const trackWorld = settings.trackWorld !== false;
    const separateChronicle = chronicleOnly || Boolean((knowledge || trackWorld) && settings.knowledgeSeparateRequest);
    const ledgerAsked = trackWorld ? ledgerAsk(messageIndex) : '';
    const mindsAsked = trackWorld ? chroniclerMinds(sourceState) : '';
    const result = chronicleOnly
      ? { operations: [], participants: [], memories: [], tensions: [], newCharacters: [], headcanons: [], knowledge: null, world: null }
      : await analyzeWithResume(ctx, sourceState, read, loreContext,
        { headcanonPairs: headcanonKeys, knowledge: separateChronicle ? null : knowledge, world: !separateChronicle && trackWorld && { places: chroniclePlaces(), library: locationLibrary.get(), wardrobe: wardrobeFor(sourceState), skipItemIds: shadeItems(sourceState), weather: currentWeather(sourceState), rules: chronicleRules(), ledger: ledgerAsked, minds: mindsAsked } }, reading);
    if (!knowledge) result.knowledge = null;
    if (!trackWorld) result.world = null;
    const chroniclerExpected = Boolean(knowledge || trackWorld);
    if (separateChronicle) {
      try {
        const chronicle = await analyzeKnowledge(routedContext(ctx, settings, 'analysis'), sourceState, read, reading,
          knowledge?.candidates ?? [], { knowledge: Boolean(knowledge), world: trackWorld && { places: chroniclePlaces(), library: locationLibrary.get(), wardrobe: wardrobeFor(sourceState), skipItemIds: shadeItems(sourceState), weather: currentWeather(sourceState), rules: chronicleRules(), ledger: ledgerAsked, minds: mindsAsked } });
        result.knowledge = chronicle?.knowledge ?? null;
        result.world = chronicle?.world ?? null;
      } catch (error) {
        // Relationships of this reply still apply; only its chronicle is missing. Asked for the chronicle alone, there is nothing else to apply: say so.
        logEvent('warn', `${label}: летописец не ответил — знания и сцена этого ответа не записаны`, error);
        if (chronicleOnly) throw new Error(`Летописец не ответил: ${error?.message ?? error}`);
        result.knowledge = null;
        result.world = null;
      }
    }
    // Analysis yields relative deltas, so a newer state (a moved slider, a selected
    // pair) is fine to apply them to. Only a different chat or message text is stale.
    const isStale = () => expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== sourceChatId
      || fingerprint(SillyTavern.getContext().chat?.[messageIndex]?.mes) !== textHash;
    if (isStale()) return skip('чат или текст сообщения изменились, пока модель отвечала');
    if (chroniclerExpected) {
      const answered = (knowledge && result.knowledge) || (trackWorld && result.world);
      noteChronicler(Boolean(answered), answered ? '' : 'модель не вернула часть летописца (knowledge / world)');
      if (!answered) logEvent('warn', `${label}: летописец промолчал — в ответе модели нет знаний и сцены`);
    }
    // «Кто где» a request of its own (a cheap model): its lines take the place of the main analysis's; a failure leaves the main ones.
    let whereResult = null;
    if (settings.whereModel?.mode && settings.whereModel.mode !== 'off' && trackWorld) {
      try {
        const known = Object.keys(sourceState.entities ?? {});
        const here = presentIds(sourceState);
        const persona = sourceState.ui?.personaId;
        whereResult = await askWhere(routedContext(ctx, settings, 'where'), {
          cast: [...here, ...known.filter(id => !here.includes(id))].slice(0, 40).map(id => ({ id, name: sourceState.entities[id].name, persona: id === persona })),
          before: positionsNow(ctx.chat, MESSAGE_EXTRA_KEY, known, messageIndex),
          offstageBefore: offstageNow(ctx.chat, MESSAGE_EXTRA_KEY, [], messageIndex),
          text: read.mes,
        });
        logEvent('info', `${label}: «Кто где» отдельным запросом — на сцене ${whereResult.positions.length}, за кадром ${whereResult.offstage.length}`);
      } catch (error) {
        logEvent('warn', `${label}: отдельный запрос «Кто где» не удался — взята расстановка из основного анализа`, error);
      }
      if (isStale()) return skip('чат или текст сообщения изменились, пока модель отвечала');
    }
    const confirmedOperations = await confirmLargeChanges(result.operations);
    if (!confirmedOperations) return skip('скачок отклонён пользователем');
    if (confirmedOperations.length !== result.operations.length) logEvent('info', `${label}: крупные изменения отброшены, применяются только мелкие`);
    result.operations = confirmedOperations;
    if (isStale()) return skip('чат или текст сообщения изменились');
    // A "new" character the registry already has (another spelling, the name in parts, the same
    // sound) is not new: the name becomes their other name. A doubtful one is asked about once.
    const aliasAdds = new Map();
    const fresh = [];
    for (const character of result.newCharacters ?? []) {
      const match = [character.name, ...(character.aliases ?? [])].map(name => matchEntity(sourceState, name)).find(Boolean);
      if (match?.sure) { aliasAdds.set(match.id, [...(aliasAdds.get(match.id) ?? []), character.name, ...(character.aliases ?? [])]); continue; }
      if (match && match.ids.length === 1 && !(state.ui?.distinctPairs ?? []).some(key => key.includes(match.ids[0]))) {
        const known = sourceState.entities[match.ids[0]];
        const same = await ctx.Popup.show.confirm('Это тот же персонаж?',
          `<p>Модель называет «${escapeHtml(character.name)}». В Закулисье есть «${escapeHtml(known.name)}». Это один и тот же персонаж?</p><p>«Да» — имя станет его другим именем. «Нет» — будет новый персонаж.</p>`);
        if (same === ctx.POPUP_RESULT.AFFIRMATIVE) { aliasAdds.set(known.id, [...(aliasAdds.get(known.id) ?? []), character.name, ...(character.aliases ?? [])]); continue; }
      }
      fresh.push(character);
    }
    result.newCharacters = fresh;
    const acceptedNewCharacters = await confirmNewCharacters(result.newCharacters, ctx);
    if (acceptedNewCharacters === null) return skip('анализ отменён');
    if (isStale()) return skip('чат или текст сообщения изменились');
    const transactionId = `message:${messageIndex}:${textHash}`;
    let next = state.operations.some(operation => operation.messageId === String(messageIndex))
      ? rollbackMessage(state, String(messageIndex)) : state;
    // Re-analysis replaces this message's automatic headcanons too.
    next = withoutAutoHeadcanons(next, String(messageIndex));
    // Names that turned out to be known people: their other names now (manual, a swipe keeps them).
    if (aliasAdds.size) {
      next = applyOperations(next, aliasOperations(next, new Map([...aliasAdds].map(([id, names]) => [id, names.filter(name => name && !resolveEntityId(next, name))]))));
      logEvent('info', `${label}: узнаны под другим написанием — ${[...aliasAdds.keys()].map(id => next.entities[id]?.name).join(', ')}`);
    }
    const allowNewPair = await confirmNewPairs(next, result, acceptedNewCharacters);
    if (!allowNewPair) return skip('анализ отменён');
    if (isStale()) return skip('чат или текст сообщения изменились');
    const hadPairs = new Set(Object.keys(next.relationships));
    const applied = applyAnalysisResult(next, result, { transactionId, messageId: String(messageIndex), messageIndex }, acceptedNewCharacters,
      { linkedScales: settings.linkedScales !== false, tempo: state.ui?.tempo ?? 'normal', pairTempo: state.ui?.pairTempo ?? {}, allowNewPair, headcanonKeys, storyWhen: source => storyStamp(source)?.when ?? '', text: read.mes, reply: message.mes, trackKnowledge: Boolean(knowledge), trackWorld, eventsFromChronicle: settings.enabled && chronicleConfig(settings.chronicle).enabled, places: chroniclePlaces(), lockPlace: Boolean(encyclopedia.placeMark().here), library: locationLibrary.get(), wardrobe: wardrobeFor(next) });
    next = applied.state;
    // A pair that has just appeared starts with what the cards say about it: the model reads them after this analysis is saved (seedFreshPairs).
    const freshPairs = new Set(Object.keys(next.relationships).filter(id => !hadPairs.has(id)));
    const operations = applied.operations;
    const leaks = applied.leaks ?? [];
    const deaths = applied.deaths ?? [];
    const questHints = applied.quests ?? [];
    const reveals = applied.reveals ?? [];
    const secretHints = applied.secrets ?? [];
    const sceneMoves = applied.sceneMoves ?? null;
    const positions = whereResult?.positions ?? applied.positions ?? [];
    const offstage = whereResult?.offstage ?? applied.offstage ?? [];
    const thoughts = applied.thoughts ?? [];
    const ledgerRules = ledgerConfig(settings.ledger);
    const ledger = ledgerNote(applied.ledger, {
      config: ledgerRules, allowRumor: rumorAllowed(ctx.chat, MESSAGE_EXTRA_KEY, messageIndex, ledgerRules.rumorEvery),
      date: next.world?.clock?.day ? dateOfDay(calendarOf(next), next.world.clock.day) : '',
    });
    const slips = applied.slips ?? [];
    for (const death of deaths) {
      logEvent('warn', `${label}: похоже, ${next.entities[death.entityId]?.name ?? death.entityId} умирает${death.note ? ` (${death.note})` : ''}${death.quote ? `: «${death.quote}»` : ''}`);
    }
    for (const slip of slips) {
      logEvent('warn', `${label}: возможный ляп (${SLIP_LABELS[slip.kind] ?? slip.kind})${slip.entityId ? ` — ${next.entities[slip.entityId]?.name ?? slip.entityId}` : ''}: «${slip.quote}»${slip.note ? ` (${slip.note})` : ''}`);
    }
    for (const leak of leaks) {
      logEvent('warn', `${label}: возможная утечка — ${next.entities[leak.entityId]?.name ?? leak.entityId} знает о «${next.knowledge?.events?.find(event => event.id === leak.eventId)?.text ?? leak.eventId}»${leak.quote ? `: «${leak.quote}»` : ''}`);
    }
    // New headcanons, changed ones and resolved tensions are only proposed: the plaque under the reply asks, she decides.
    const recordHints = [
      ...(await headcanonHints(next, applied.headcanons ?? [])),
      ...tasteHints(next, applied.tastes),
      ...standingHints(next, applied),
      ...wantHints(next, applied),
      ...(await longSessionHints(next, messageIndex, ctx)),
      ...(applied.records ?? []).map(hint => ({ id: uniqueId('hint'), ...hint })),
    ];
    if (!operations.length && !recordHints.length && !leaks.length && !deaths.length && !reveals.length && !secretHints.length && !slips.length && !questHints.length && !sceneMoves && !positions.length && !offstage.length && !thoughts.length && !ledger
      // what another variant of this reply left behind has to go even when this one changes nothing
      && !readOfAnotherText(state, messageIndex, transactionId)) {
      // nothing changed, and the story stands where it stood: the chronicle still learns where this reply was
      markWhere(message, next);
      if (notePhone()) await SillyTavern.getContext().saveChat();
      return skip('модель не нашла изменений');
    }
    message.extra ??= {};
    message.extra[MESSAGE_EXTRA_KEY] = {
      fingerprint: textHash,
      transactionId,
      operationIds: operations.map(operation => operation.id),
      // Still taken in by the history analysis: only its chronicle was read again.
      ...(chronicleOnly ? { historyImported: true } : {}),
      // Proposals about headcanons and tensions, for the plaque (records-hints): nothing is written until she says so.
      ...(recordHints.length ? { records: recordHints } : {}),
      // Leaks are not journaled: they describe this text, and the badge reads them here.
      ...(leaks.length ? { leaks } : {}),
      // A death is only proposed: the plaque under the reply asks, the answer is journaled with this message.
      ...(deaths.length ? { deaths } : {}),
      // Quests the reply shows (a new one, a step done, an end): proposals only, the plaque asks.
      ...(questHints.length ? { quests: questHints } : {}),
      // A secret reaching someone is asked too: «Отметить» journals it with this message.
      ...(reveals.length ? { reveals } : {}),
      // A guess at a real secret: only offered under the reply, nothing is written until the person confirms.
      ...(secretHints.length ? { secrets: secretHints } : {}),
      // Continuity slips (clothes, things, time, place) of this text, for the plaque under it.
      ...(slips.length ? { slips } : {}),
      // Who the chronicler brought on or took off the stage (or wanted off without proof): the plaque lets her undo it.
      ...(sceneMoves ? { sceneMoves } : {}),
      ...(positions.length ? { positions } : {}),
      ...(offstage.length ? { offstage } : {}),
      ...(thoughts.length ? { thoughts } : {}),
      ...(ledger ? { ledger } : {}),
      analyzedAt: new Date().toISOString(),
    };
    markWhere(message, next);
    // the diary keeps the last few replies only; the chronicle carries the meaning
    try { pruneThoughts(SillyTavern.getContext().chat ?? [], MESSAGE_EXTRA_KEY); } catch { /* the diary is not worth a failed reading */ }
    // the earlier readings of the phone under this reply were rolled back with it
    delete message.extra[PHONE_PASSES];
    notePhone();
    await commit(next, true);
    if (freshPairs.size) seedFreshPairs(freshPairs, label);
    // A fresh reply (not a re-reading): a hero may bring something up, someone away may text.
    if (!force) { offerIdea(messageIndex); reachOut(messageIndex); }
    if (acceptedNewCharacters.length) fillGenders();
    logEvent('info', `${label}: применено изменений — ${operations.length}${recordHints.length ? `, предложений по записям — ${recordHints.length}` : ''}, состояние сохранено`);
    if (isGenerationActive()) await waitForGenerationEnd();
    await SillyTavern.getContext().saveChat();
    return { applied: operations.length };
  }

  /** The chronicler reads the phone on its own once the talk goes quiet: one request for the whole exchange, not one per message. */
  let phoneReadTimer = 0;
  function schedulePhoneRead() {
    clearTimeout(phoneReadTimer);
    if (!settings.enabled || !settings.autoAnalyze) return;
    const chatId = SillyTavern.getContext().getCurrentChatId();
    const epoch = chatEpoch;
    phoneReadTimer = setTimeout(() => {
      analysisQueue = analysisQueue.then(() => processPhone(chatId, epoch)).catch(error => {
        logEvent('error', 'Переписка в телефоне: анализ не удался', error);
        globalThis.toastr?.error?.(error.message, 'Закулисье');
      });
    }, PHONE_QUIET_MS);
    phoneReadTimer?.unref?.();
  }

  /** Removed messages of the window take along what was written down from them; the rest is read again. */
  async function forgetPhone(ids, expectedChatId, expectedEpoch) {
    const stale = () => expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== expectedChatId;
    if (stale()) return;
    const chat = SillyTavern.getContext().chat ?? [];
    const { operationIds, replies } = dropPhoneReadings(chat, ids, MESSAGE_EXTRA_KEY);
    let next = operationIds.size ? applyOperations(replayBase(state, { ui: structuredClone(state.ui ?? { activeRelationshipId: '' }) }), state.operations.filter(operation => !operationIds.has(operation.id))) : state;
    // a reply that read a removed message is taken back and read anew, like an edited one
    const again = settings.autoAnalyze ? replies.filter(at => !messageMarker(chat[at])?.historyImported) : [];
    for (const at of again) {
      next = withoutAutoHeadcanons(next.operations.some(operation => operation.messageId === String(at)) ? rollbackMessage(next, String(at)) : next, String(at));
      for (const key of [MESSAGE_EXTRA_KEY, PHONE_READ, PHONE_PASSES]) delete chat[at].extra[key];
    }
    if (next !== state) await commit(next, true);
    if (isGenerationActive()) await waitForGenerationEnd();
    await SillyTavern.getContext().saveChat();
    for (const at of again) await processMessage(at, true, expectedChatId, expectedEpoch);
    if (replies.length && !settings.autoAnalyze) globalThis.toastr?.info?.('Удалённое уже было разобрано вместе с ответом: нажми у того поста «проверить этот ответ».', 'Закулисье');
    schedulePhoneRead();
  }

  /**
   * Reads the messages of the phone window that nobody has read yet: feelings, memories, who learned what. Where everyone is, what they
   * wear and what time it is stay as they were. The results belong to the post of the newest message and leave with it.
   */
  async function processPhone(expectedChatId, expectedEpoch) {
    const stale = () => expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== expectedChatId;
    if (stale() || !settings.enabled || !settings.autoAnalyze) return;
    if (isGenerationActive()) await waitForGenerationEnd();
    await waitUntilVisible();
    if (stale()) return;
    const ctx = SillyTavern.getContext();
    // a reply written meanwhile may have taken the messages in already
    const { text, ids, at } = pendingPhone(ctx.chat);
    if (!ids.length) return;
    const message = ctx.chat[at];
    const swipe = message.swipe_id;
    const gone = () => {
      if (stale() || ctx.chat[at] !== message || message.swipe_id !== swipe) return true;
      const left = new Set(pendingPhone(ctx.chat).ids);
      return ids.some(id => !left.has(id));
    };
    const read = { mes: text };
    const knowledge = settings.trackKnowledge !== false ? { candidates: await knowledgeCandidates(state, text) } : null;
    const separate = Boolean(knowledge && settings.knowledgeSeparateRequest);
    logEvent('info', `Переписка в телефоне: анализ начат (сообщений: ${ids.length})`);
    const headcanonKeys = autoHeadcanonKeys(state, text);
    const result = await analyzeWithResume(ctx, state, read, cardLore(state, [...mentionedEntities(state, text)], 5000), { headcanonPairs: headcanonKeys, knowledge: separate ? null : knowledge });
    if (separate) {
      try {
        result.knowledge = (await analyzeKnowledge(routedContext(ctx, settings, 'analysis'), state, read, settings, knowledge.candidates, { knowledge: true, world: false }))?.knowledge ?? null;
      } catch (error) {
        logEvent('warn', 'Переписка в телефоне: летописец не ответил, знания не записаны', error);
        result.knowledge = null;
      }
    }
    // texting brings nobody into the scene, moves nobody and brings no new heroes
    if (!knowledge) result.knowledge = null;
    if (result.knowledge) result.knowledge.scene = null;
    result.world = null;
    result.newCharacters = [];
    if (gone()) return;
    const confirmed = await confirmLargeChanges(result.operations);
    if (!confirmed || gone()) return;
    result.operations = confirmed;
    const allowNewPair = await confirmNewPairs(state, result, []);
    if (!allowNewPair || gone()) return;
    const transactionId = `phone:${at}:${fingerprint(ids.join('|'))}`;
    const applied = applyAnalysisResult(state, result, { transactionId, messageId: String(at), messageIndex: at }, [],
      { linkedScales: settings.linkedScales !== false, tempo: state.ui?.tempo ?? 'normal', pairTempo: state.ui?.pairTempo ?? {}, allowNewPair, headcanonKeys, trackKnowledge: Boolean(knowledge), trackWorld: false, eventsFromChronicle: settings.enabled && chronicleConfig(settings.chronicle).enabled, library: locationLibrary.get(), storyWhen: source => storyStamp(source)?.when ?? '' });
    // headcanons and closed tensions are only proposed, as under a reply; she answers on the plaque of this post
    applied.records = [
      ...(await headcanonHints(applied.state, applied.headcanons ?? [])),
      ...tasteHints(applied.state, applied.tastes),
      ...standingHints(applied.state, applied),
      ...(applied.records ?? []).map(hint => ({ id: uniqueId('hint'), ...hint })),
    ];
    if (gone()) return;
    message.extra ??= {};
    message.extra[PHONE_READ] = [...new Set([...(message.extra[PHONE_READ] ?? []), ...ids])];
    const marker = { ...(messageMarker(message) ?? { transactionId }) };
    marker.operationIds = [...(marker.operationIds ?? []), ...applied.operations.map(operation => operation.id)];
    // what the plaque under a post asks about
    const asks = ['leaks', 'quests', 'reveals', 'secrets', 'records'];
    for (const kind of asks) if (applied[kind]?.length) marker[kind] = [...(marker[kind] ?? []), ...applied[kind]];
    message.extra[MESSAGE_EXTRA_KEY] = marker;
    const plaques = Object.fromEntries(asks.filter(kind => applied[kind]?.length).map(kind => [kind, applied[kind]]));
    message.extra[PHONE_PASSES] = [...(message.extra[PHONE_PASSES] ?? []), { id: transactionId, ids, operationIds: applied.operations.map(operation => operation.id), ...plaques }];
    await commit(applied.state, true);
    logEvent('info', `Переписка в телефоне: применено изменений — ${applied.operations.length}`);
    globalThis.toastr?.info?.(applied.operations.length ? `Летописец прочитал переписку, изменений: ${applied.operations.length}` : 'Летописец прочитал переписку: изменений нет', 'Закулисье', { timeOut: 3000 });
    if (isGenerationActive()) await waitForGenerationEnd();
    await SillyTavern.getContext().saveChat();
  }

  /** Pairs whose automatic headcanons the analyzer may extend: auto on, both members in the reply. */
  function autoHeadcanonKeys(targetState, text) {
    if (!settings.autoHeadcanons) return [];
    const present = [...mentionedEntities(targetState, text)];
    const keys = [];
    for (let left = 0; left < present.length; left += 1) {
      for (let right = left + 1; right < present.length; right += 1) {
        const key = headcanonKey(present[left], present[right]);
        if (isAutoHeadcanons(targetState, key)) keys.push(key);
      }
    }
    // Groups of three or more: when every member is in the reply. A company is known by its «Между ними» card as well as by facts already kept,
    // otherwise a new company would never get its first «Заведено».
    const here = new Set(present);
    const groupKeys = new Set([...Object.keys(targetState.ui?.headcanons ?? {}), ...Object.keys(targetState.ui?.between ?? {})]);
    // The whole company of this reply (3–8 people) is a group of its own, even with no card yet. One key per exact set of people:
    // the same company never gets two cards, and a company without one of its members is another company.
    if (present.length >= 3 && present.length <= 8) groupKeys.add(headcanonKey(present));
    for (const key of groupKeys) {
      const ids = headcanonPairIds(key);
      if (ids.length > 2 && ids.every(id => here.has(id)) && isAutoHeadcanons(targetState, key)) keys.push(key);
    }
    // one person alone: a fact that came out about them («Открылось»)
    const unique = [...new Set(keys)];
    // the whole company goes first: ten pairs of five people would crowd it out of the limit
    unique.sort((left, right) => headcanonPairIds(right).length - headcanonPairIds(left).length);
    return [...unique.slice(0, 12), ...present.filter(id => isAutoHeadcanons(targetState, id)).slice(0, 8)];
  }

  function withoutAutoHeadcanons(targetState, messageId) {
    const { headcanons, dropped } = dropAutoHeadcanons(targetState, id => id === messageId);
    return dropped ? { ...targetState, ui: { ...targetState.ui, headcanons } } : targetState;
  }

  /**
   * #25: new lines between two characters can be switched off, new lines toward
   * the persona are confirmed. A dry run (applyAnalysisResult is pure) tells which
   * lines the result would create. Returns a predicate, or null when cancelled.
   */
  /**
   * Pairs the analysis has just created get their starting feelings from the cards, without a question: the model reads
   * the «Отношения» sections; without it, the words of the signed links. Runs after the analysis is saved, so it never holds the reply up.
   */
  async function seedFreshPairs(fresh, label) {
    const cards = locationLibrary.get().characters ?? [];
    const chatId = SillyTavern.getContext().getCurrentChatId?.();
    let result;
    try {
      const proposals = await scanRelationSeeds(routedContext(SillyTavern.getContext(), settings, 'discovery'), state, cards, { only: fresh });
      if (SillyTavern.getContext().getCurrentChatId?.() !== chatId) return;
      result = applySeeds(state, proposals, { reason: 'Из отношений в карточках' });
    } catch (error) {
      logEvent('warn', `${label}: модель не прочитала отношения в карточках, беру подписи связей`, error);
      if (SillyTavern.getContext().getCurrentChatId?.() !== chatId) return;
      result = seedFromCards(state, cards, { only: fresh });
    }
    try {
      if (!result.applied.length) return;
      await commit(result.state, true);
      logEvent('info', `${label}: стартовые отношения из карточек — ${result.applied.length} линий`);
    } catch (error) { logEvent('warn', `${label}: стартовые отношения из карточек не записаны`, error); }
  }

  /** Old «воспоминания» of this chat become milestones among the events, once (core/milestones.js). */
  function moveMemoriesToMilestones() {
    try {
      const operations = memoryMigration(state);
      if (!operations.length) return;
      const count = operations.filter(operation => operation.type === 'event.add').length;
      commit(applyOperations(state, operations), true)
        .then(() => logEvent('info', `Воспоминания перенесены в события как вехи пар: ${count}`))
        .catch(error => logEvent('warn', 'Воспоминания не перенеслись в события', error));
    } catch (error) { logEvent('warn', 'Воспоминания не перенеслись в события', error); }
  }

  async function confirmNewPairs(baseState, result, acceptedNewCharacters) {
    const personaId = baseState.ui?.personaId || '';
    const allowCharacterLines = settings.autoCharacterLines !== false;
    const basePolicy = (subjectId, objectId) => allowCharacterLines || (personaId && objectId === personaId);
    const dryRun = applyAnalysisResult(baseState, result, {}, acceptedNewCharacters, { linkedScales: false, allowNewPair: basePolicy }).state;
    const created = Object.values(dryRun.relationships).filter(relation => !baseState.relationships[relation.id]);
    const personaLines = settings.confirmPersonaLines === false ? [] : created.filter(relation => personaId && relation.to === personaId);
    let rejected = new Set();
    if (personaLines.length) {
      // One checkbox per line (all checked): create only the ticked ones; "Без них" creates none.
      const nameOf = id => dryRun.entities[id]?.name ?? id;
      const ctx = SillyTavern.getContext();
      const inputs = personaLines.map((relation, index) => ({
        id: `kulisy-persona-line-${index}`,
        label: `${nameOf(relation.from)} → ${nameOf(relation.to)}`,
        defaultState: true,
      }));
      const popup = new ctx.Popup(
        '<h3>Новые линии с персоной</h3><p>Анализ хочет начать отслеживать чувства к персоне. Отметьте линии, которые нужно создать; анализ применится и без остальных.</p>',
        ctx.POPUP_TYPE.CONFIRM, null,
        { okButton: 'Создать отмеченные', cancelButton: 'Без них', customInputs: inputs, allowVerticalScrolling: true, leftAlign: true },
      );
      const answer = await scrollableInputs(popup).show();
      rejected = new Set(personaLines
        .filter((relation, index) => answer !== ctx.POPUP_RESULT.AFFIRMATIVE || !popup.inputResults?.get(inputs[index].id))
        .map(relation => relation.id));
      if (rejected.size) logEvent('info', `Новые линии с персоной отклонены: ${rejected.size} из ${personaLines.length}`);
    }
    return (subjectId, objectId) => basePolicy(subjectId, objectId) && !rejected.has(relationshipId(subjectId, objectId));
  }

  function lastBotMessageIndex() {
    const chat = SillyTavern.getContext().chat ?? [];
    for (let index = chat.length - 1; index >= 0; index -= 1) {
      if (!chat[index]?.is_user && !chat[index]?.is_system && chat[index]?.mes?.trim()) return index;
    }
    return -1;
  }

  /** Manual check from a message button or the Studio, with a visible outcome. */
  async function runManualCheck(index) {
    const toast = globalThis.toastr;
    if (!Number.isInteger(index) || index < 0) {
      toast?.warning?.('В чате нет ответа бота для проверки.', 'Закулисье');
      return null;
    }
    toast?.info?.(`Проверяю ответ #${index}…`, 'Закулисье', { timeOut: 2500 });
    const result = await enqueueAnalysis(index, true);
    if (!result) return null; // the failure toast is shown by enqueueAnalysis
    if (result.applied) toast?.success?.(`Применено изменений: ${result.applied}. Подробности — во вкладке «История».`, 'Закулисье');
    else toast?.info?.(`Без изменений: ${result.skipped}.`, 'Закулисье');
    return result;
  }

  /** `unlessRead`: skip a text whose results are already in place (several swipes there and back queue one reading). */
  function enqueueAnalysis(messageIndex, force = false, { unlessRead = false } = {}) {
    const queuedContext = SillyTavern.getContext();
    const expectedChatId = queuedContext.getCurrentChatId();
    const expectedEpoch = chatEpoch;
    analysisQueue = analysisQueue.then(() => {
      const text = SillyTavern.getContext().chat?.[messageIndex]?.mes;
      if (unlessRead && expectedEpoch === chatEpoch && text && alreadyRead(state, `message:${Number(messageIndex)}:${fingerprint(text)}`)) return null;
      return processMessage(Number(messageIndex), force, expectedChatId, expectedEpoch);
    }).catch(error => {
      logEvent('error', `Сообщение #${messageIndex}: анализ не удался`, error);
      globalThis.toastr?.error?.(error.message, 'Закулисье');
      noteChronicler(false, error?.message);
    });
    return analysisQueue;
  }

  /**
   * The chronicler can go quiet without an error: a weak model drops the "world" part,
   * or the request keeps failing. Two answers in a row like that and the user is told
   * once (a toast and a line on «Сейчас»), instead of clothes and time silently freezing.
   */
  function noteChronicler(ok, reason = '') {
    if (ok) {
      const wasSilent = chroniclerHealth.silent >= 2;
      Object.assign(chroniclerHealth, { silent: 0, lastError: '', warned: false });
      if (wasSilent) notify();
      return;
    }
    chroniclerHealth.silent += 1;
    chroniclerHealth.lastError = String(reason || '').slice(0, 200);
    if (chroniclerHealth.silent >= 2 && !chroniclerHealth.warned) {
      chroniclerHealth.warned = true;
      globalThis.toastr?.warning?.('Летописец молчит уже несколько ответов подряд: время, одежда и знания не обновляются. Подробности — в «Настройки → Диагностика».', 'Закулисье', { timeOut: 12000 });
    }
    notify();
  }

  async function reconcileMessageTransactions(expectedChatId, expectedEpoch) {
    const current = SillyTavern.getContext();
    if (expectedEpoch !== chatEpoch || current.getCurrentChatId() !== expectedChatId) return;
    const chat = current.chat ?? [];
    const liveOperations = new Map();
    const liveHeadcanons = new Map();
    chat.forEach((message, index) => {
      const marker = messageMarker(message);
      for (const operationId of marker?.operationIds ?? []) liveOperations.set(operationId, index);
      for (const headcanonId of marker?.headcanonIds ?? []) liveHeadcanons.set(headcanonId, index);
    });
    // Automatic headcanons follow their message to its new index, or leave with it.
    const remapped = remapAutoHeadcanons(state, id => liveHeadcanons.get(id) ?? null);
    const kept = state.operations
      .filter(operation => !operation.messageId || liveOperations.has(operation.id))
      .map(operation => {
        if (!operation.messageId) return operation;
        const index = liveOperations.get(operation.id);
        return { ...operation, messageId: String(index), messageIndex: index };
      });
    if (kept.length === state.operations.length
      && kept.every((operation, index) => operation.messageIndex === state.operations[index].messageIndex)) {
      if (remapped.changed) await commitHeadcanons(remapped.headcanons);
      return;
    }
    const ui = { ...structuredClone(state.ui ?? { activeRelationshipId: '' }), headcanons: remapped.headcanons };
    const next = applyOperations(replayBase(state, { ui }), kept);
    if (expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== expectedChatId) return;
    await commit(next, true);
    if (remapped.changed) { await prepareHeadcanons(); refreshPrompt(); }
  }

  const events = context.eventTypes ?? context.event_types;
  listen(events.CHAT_CHANGED, () => {
    chatEpoch += 1;
    tokenMeter.reset();
    state = storage.load();
    resetDice();
    phoneWindow?.reset();
    clearTimeout(phoneReadTimer);
    autoBindPersona(state).catch(error => console.error('[Kulisy] Persona auto-bind failed.', error)).then(() => syncPersonaFromTavern()).then(() => encyclopedia.load()).then(adoptTavernPersonas).then(enterWorldSafely).then(startNewStory);
    // the chronicle against the chat as it is: edits and deletions made while the chat was closed (or Закулисье was off) count too
    const auditEpoch = chatEpoch;
    setTimeout(() => { if (auditEpoch === chatEpoch) chronicleRunner.audit().catch(error => console.error('[Kulisy] Chronicle audit failed.', error)); }, 1500);
    // Library places edited while this chat was closed: bring its cards up to date.
    // Cards that left the library meanwhile are let go of their characters, in the same save.
    try {
      const libraryOperations = syncChat(state, locationLibrary);
      const synced = syncChatCards(libraryOperations.length ? applyOperations(state, libraryOperations) : state, locationLibrary);
      if (synced !== state) commit(synced, true).catch(error => logEvent('warn', 'Локации и карточки чата не обновились по библиотеке', error));
    } catch (error) {
      logEvent('warn', 'Локации и карточки чата не обновились по библиотеке', error);
    }
    moveMemoriesToMilestones();
    moveChatAlbum();
    sceneHeadcanons = [];
    cardTracker.clear();
    cardsReport = null;
    refreshPrompt();
    notify();
    const epoch = chatEpoch;
    prepareHeadcanons().then(() => { if (epoch === chatEpoch) refreshPrompt(); });
    fillGenders();
    computeRecap();
    setTimeout(() => extraPaneHooks.plaque?.(), 300);
  });
  for (const type of [events.CHARACTER_MESSAGE_RENDERED, events.MESSAGE_SENT]) { if (type) listen(type, touchSeen); }
  // in the chat of a world the persona is the one switched on in the encyclopedia, whoever else put another on
  listen(events.PERSONA_CHANGED, () => { syncPersonaFromTavern().then(() => encyclopedia.load()).then(wearWorldPersonaSafely).catch(error => logEvent('warn', 'Персона мира не вернулась', error)); });
  // «📏 Длина» for one generation: only the main request that follows the interceptor is changed, never the analyses of the extension
  const changeLength = request => {
    if (!lengthPending) return;
    lengthPending = false;
    try {
      const factor = LENGTH_MODES.find(mode => mode.id === lengthPick)?.factor;
      if (factor) logEvent('info', 'Предел длины ответа изменён на один запрос', applyLengthFactor(request, factor).join(', '));
    } catch (error) { console.error('[Kulisy] The length limit was not changed.', error); }
  };
  listen(events.CHAT_COMPLETION_SETTINGS_READY, changeLength);
  listen(events.TEXT_COMPLETION_SETTINGS_READY, changeLength);
  // a reply without a post: Gemini refuses a request that ends with its own turn
  listen(events.CHAT_COMPLETION_SETTINGS_READY, request => {
    if (settings.enabled && storyTurn && request?.type !== 'quiet' && applyLength(request, storyTurn.length, { have: storyTurn.have })) {
      consoleLog.add('event', `Рассказ: объём ${storyTurn.length.min}–${storyTurn.length.max} знаков вместо объёма пресета`);
    }
    if (settings.enabled && continueSeam && request?.type === 'continue' && Array.isArray(request.messages)) {
      try { request.messages.push({ role: 'system', content: continueInstruction(continueSeam.tail) }); }
      catch (error) { console.error('[Kulisy] The continuation note was not added.', error); }
    }
    if (settings.enabled && closeModelTurn(request)) consoleLog.add('event', 'Ответ без твоего поста: конец запроса отдан Gemini как реплика игрока');
  });
  // a post that has just been written gets its phone window when the writing is over
  // Only the reply itself counts: the tavern raises the same event for every raw request, the background ones of Zakulisie included (the check of the reply, the chronicle), and they are much smaller.
  listen(events.CHAT_COMPLETION_PROMPT_READY, data => { if (!data?.dryRun && isGenerationActive()) tokenMeter.sent(data?.chat); });
  listen(events.GENERATE_AFTER_DATA, (data, dryRun) => { if (!dryRun && isGenerationActive() && typeof data?.prompt === 'string') tokenMeter.sent(data.prompt); });
  listen(events.GENERATION_ENDED, () => { redoingLast = false; refreshPrompt(); setTimeout(() => phoneWindow?.refresh(), 100); });
  listen(events.GENERATION_STOPPED, () => { if (redoingLast) { redoingLast = false; refreshPrompt(); } setTimeout(() => phoneWindow?.refresh(), 100); });
  // pressed «стоп»: the story is not carried on by itself
  listen(events.GENERATION_STOPPED, () => { storyStopped = true; storyTurn = null; if (swipeWish) { swipeWish = ''; refreshPrompt(); } releaseKick(); });
  // A field holding only spaces is no post: nothing blank goes into the chat under her name.
  listen(events.GENERATION_STARTED, (type, _options, dryRun) => {
    if (!settings.enabled || dryRun || (type && type !== 'normal')) return;
    const field = typeof document === 'undefined' ? null : document.getElementById('send_textarea');
    if (field?.value && !field.value.trim()) field.value = '';
  });
  listen(events.GENERATION_STOPPED, () => consoleLog.add('event', 'Генерацию остановили: кнопкой «стоп», сменой чата или обрывом связи'));
  // The model sent nothing (the provider cut the answer): one more swipe at once. SillyTavern's own Auto-Swipe skips empty texts on purpose, so this is separate.
  // «Авто» on the dice card: a fresh roll after every finished reply of an intimate scene
  listen(events.CHARACTER_MESSAGE_RENDERED, (messageIndex, type) => {
    try {
      if (type !== 'normal') return;
      const message = SillyTavern.getContext().chat?.[messageIndex];
      if (!message || message.is_user || message.is_system || !String(message.mes ?? '').trim()) return;
      diceEachReply();
    } catch (error) { console.error('[Kulisy] The dice did not roll after the reply.', error); }
  });
  const retriedEmpty = new Set();
  listen(events.CHARACTER_MESSAGE_RENDERED, (messageIndex, type) => {
    if (!['normal', 'regenerate', 'swipe'].includes(type)) return;
    (async () => {
      try {
        const live = SillyTavern.getContext();
        const chat = live.chat;
        const message = chat?.[messageIndex];
        if (!message || message.is_user || message.is_system || String(message.mes ?? '').trim() || messageIndex !== chat.length - 1) return;
        const key = `${live.getCurrentChatId?.() ?? ''}:${messageIndex}`;
        if (retriedEmpty.has(key)) { globalThis.toastr?.warning?.('Модель второй раз прислала пустой ответ. Попробуйте ещё раз или смените формулировку.', 'Пустой ответ'); return; }
        retriedEmpty.add(key);
        if (retriedEmpty.size > 50) retriedEmpty.delete(retriedEmpty.values().next().value);
        await new Promise(resolve => setTimeout(resolve, 600));
        await waitForGenerationEnd(60000);
        if (SillyTavern.getContext().chat?.[messageIndex] !== message || String(message.mes ?? '').trim()) return;
        logEvent('warn', 'Модель прислала пустой ответ — делаю свайп ещё раз');
        globalThis.toastr?.info?.('Модель прислала пустой ответ, пробую ещё раз.', 'Закулисье');
        await SillyTavern.getContext().swipe.right(null, { source: 'auto_swipe', repeated: true, message });
      } catch (error) {
        logEvent('warn', 'Повтор после пустого ответа не вышел', error);
      }
    })();
  });
  listen(events.MESSAGE_RECEIVED, (messageIndex, type) => {
    // a swipe that was written: the chronicle is compared with the new text once the generation is over
    setTimeout(() => chronicleRunner.audit().catch(error => console.error('[Kulisy] Chronicle audit failed.', error)), 1500);
    // «Продолжить»: no ellipsis and no repeat at the joint of the old text and the new
    if (type === 'continue' && continueSeam) {
      try {
        const message = SillyTavern.getContext().chat?.[Number(messageIndex)];
        const joined = message && !message.is_user ? joinContinuation(message.mes, continueSeam.tail) : null;
        if (joined != null) writeReply(Number(messageIndex), joined);
      } catch (error) { console.error('[Kulisy] The continuation seam was not cleaned.', error); }
      continueSeam = null;
    }
    if (swipeWish) { swipeWish = ''; refreshPrompt(); }
    releaseKick();
    // The corrections were for this reply: they are done.
    if (reminders.list().length) { reminders.clear(); refreshPrompt(); }
    // A story is measured first: what gets cut is not read, and what is about to be carried on is read once it is whole.
    const unfinished = frameStory(Number(messageIndex));
    if (settings.autoAnalyze && !unfinished) enqueueAnalysis(messageIndex);
    // «Позвать» / «Увести»: the reply brought someone on or sent them off. After the analysis,
    // bound to this reply, so a swipe or a deletion takes it back.
    const moves = presenceAfterReply(directionState());
    if (moves.add.length || moves.remove.length || moves.cast || moves.place) {
      analysisQueue = analysisQueue.then(() => applyCuePresence(Number(messageIndex), moves))
        .catch(error => logEvent('warn', 'Пинок: присутствие не записано', error));
    }
    // The chronicle writes in the background, after the analysis of this reply is queued.
    if (settings.enabled && chronicleConfig(settings.chronicle).enabled) analysisQueue.then(() => chronicleRunner.run()).catch(() => {});
  });
  // «Между ними» counts posts: look again once the reply is finished (maybeReview itself decides whether it is time).
  if (events.GENERATION_ENDED) listen(events.GENERATION_ENDED, () => setTimeout(maybeReview, 1000));
  listen(events.MESSAGE_EDITED, messageIndex => {
    chronicleRunner.onEdited(messageIndex).catch(error => console.error('[Kulisy] Chronicle edit check failed.', error));
    const expectedChatId = SillyTavern.getContext().getCurrentChatId();
    const expectedEpoch = chatEpoch;
    analysisQueue = analysisQueue.then(async () => {
      if (expectedEpoch !== chatEpoch || SillyTavern.getContext().getCurrentChatId() !== expectedChatId) return;
      const hasOperations = state.operations.some(operation => operation.messageId === String(messageIndex));
      const withoutHeads = withoutAutoHeadcanons(hasOperations ? rollbackMessage(state, String(messageIndex)) : state, String(messageIndex));
      const edited = SillyTavern.getContext().chat?.[messageIndex];
      if (edited?.is_user && edited.extra?.[PHONE_READ]) { delete edited.extra[PHONE_READ]; schedulePhoneRead(); }
      if (hasOperations || withoutHeads !== state) await commit(withoutHeads, true);
      if (settings.autoAnalyze) await processMessage(Number(messageIndex), true, expectedChatId, expectedEpoch);
      // The player's post is read together with the reply to it: that reply is read anew.
      if (settings.autoAnalyze && edited?.is_user) {
        const chat = SillyTavern.getContext().chat ?? [];
        const at = replyAfter(chat, Number(messageIndex));
        if (at >= 0 && messageMarker(chat[at]) && !messageMarker(chat[at]).historyImported) await processMessage(at, true, expectedChatId, expectedEpoch);
      }
    }).catch(error => console.error('[Kulisy] Edited message processing failed.', error));
  });
  listen(events.MESSAGE_SWIPED, messageIndex => {
    // A swipe to a new variant is read when it arrives (MESSAGE_RECEIVED): until then the message holds the old text,
    // and reading it would send the same reply to the analysis a second time.
    chronicleRunner.audit().catch(error => console.error('[Kulisy] Chronicle audit failed.', error));
    if (isGenerationActive() || awaitsNewSwipe(SillyTavern.getContext().chat?.[messageIndex])) return;
    if (settings.autoAnalyze) enqueueAnalysis(messageIndex, true, { unlessRead: true });
  });
  listen(events.MESSAGE_DELETED, () => {
    chronicleRunner.audit().catch(error => console.error('[Kulisy] Chronicle audit failed.', error));
    const expectedChatId = SillyTavern.getContext().getCurrentChatId();
    const expectedEpoch = chatEpoch;
    analysisQueue = analysisQueue.then(() => reconcileMessageTransactions(expectedChatId, expectedEpoch))
      .then(async () => {
        if (expectedEpoch !== chatEpoch) return;
        const ui = trimHandMarks(state.ui, (SillyTavern.getContext().chat?.length ?? 0) - 1);
        if (ui !== state.ui) await commit({ ...state, ui }, true);
      })
      .catch(error => console.error('[Kulisy] Message reconciliation failed.', error));
  });

  /**
   * Holds a story to its frame: longer is cut at a paragraph (the whole text is kept for «Вернуть целиком»),
   * shorter is carried on by itself, at most STORY_LIMITS.continues times. → true while a continuation is coming.
   */
  function frameStory(messageIndex) {
    const turn = storyTurn;
    storyTurn = null;
    const ctx = SillyTavern.getContext();
    const message = ctx.chat?.[messageIndex];
    if (!settings.enabled || !turn || !message || message.is_user || !message.mes) return false;
    const { min, max } = turn.length;
    message.extra ??= {};
    const before = turn.continued ? message.extra[STORY_EXTRA] : null;
    const note = { min, max, continues: before?.continues ?? 0 };
    const cut = trimStory(message.mes, turn.length);
    if (cut != null) {
      note.full = message.mes;
      writeReply(messageIndex, cut);
    }
    note.chars = storyChars(message.mes);
    const more = note.chars < min && note.continues < STORY_LIMITS.continues && !storyStopped;
    if (more) note.continues += 1;
    message.extra[STORY_EXTRA] = note;
    if (more) carryStoryOn(messageIndex);
    else Promise.resolve(ctx.saveChat?.()).catch(error => logEvent('warn', 'Рассказ: чат не сохранён', error));
    notify();
    return more;
  }

  /** The text of a reply replaced: in the chat, in its swipe and on screen. */
  function writeReply(messageIndex, text) {
    const ctx = SillyTavern.getContext();
    const message = ctx.chat[messageIndex];
    message.mes = text;
    if (Array.isArray(message.swipes) && message.swipes[message.swipe_id ?? 0] != null) message.swipes[message.swipe_id ?? 0] = text;
    ctx.updateMessageBlock?.(messageIndex, message);
  }

  /** One more request that continues the last reply, once the present one is over. */
  function carryStoryOn(messageIndex) {
    const chatId = SillyTavern.getContext().getCurrentChatId();
    const stillThere = () => SillyTavern.getContext().getCurrentChatId() === chatId && (SillyTavern.getContext().chat?.length ?? 0) - 1 === messageIndex;
    const go = async () => {
      await waitForGenerationEnd();
      if (!stillThere() || storyStopped) { if (stillThere() && settings.autoAnalyze) enqueueAnalysis(messageIndex); return; }
      globalThis.toastr?.info?.('Рассказ короче рамок — дописываю', 'Закулисье');
      // a continuation must not take what she is typing into the chat either
      await generateWithoutPost('continue');
    };
    // after the events of the present generation have run their course
    setTimeout(() => go().catch(error => {
      logEvent('error', 'Рассказ не дописался', error);
      globalThis.toastr?.error?.(error.message, 'Закулисье');
      if (stillThere() && settings.autoAnalyze) enqueueAnalysis(messageIndex);
    }), 300);
  }

  /** The note under the last reply of a story. */
  function openStories(chat = SillyTavern.getContext().chat ?? []) {
    const messageIndex = chat.length - 1;
    const note = chat[messageIndex]?.extra?.[STORY_EXTRA];
    if (!note || note.hidden) return [];
    const frame = `рамки ${charsLabel(note.min)}–${charsLabel(note.max)}`;
    const chars = storyChars(chat[messageIndex].mes);
    const cut = note.full ? `, обрезано с ${charsLabel(storyChars(note.full))}` : '';
    const out = chars < note.min ? '. Короче нижней границы' : chars > note.max ? '. Длиннее верхней границы' : '';
    return [{ messageIndex, text: `${charsLabel(chars)} знаков (${frame}${cut})${out}`, canRestore: Boolean(note.full) && chars <= note.max, canContinue: chars < note.min && !isGenerationActive() }];
  }

  async function onStoryAction(action, messageIndex) {
    const ctx = SillyTavern.getContext();
    const message = ctx.chat?.[messageIndex];
    const note = message?.extra?.[STORY_EXTRA];
    if (!note) return;
    if (action === 'restore' && note.full) { writeReply(messageIndex, note.full); delete note.full; if (settings.autoAnalyze) enqueueAnalysis(messageIndex, true); }
    if (action === 'ok') note.hidden = true;
    if (action === 'more') {
      if (isGenerationActive()) return;
      // by hand: the same frame, even though the cue may have burnt
      storyStopped = false;
      storyAsked = { length: { min: note.min, max: note.max }, index: messageIndex };
      await generateWithoutPost('continue');
      return;
    }
    await ctx.saveChat?.();
    notify();
  }

  async function applyCuePresence(messageIndex, { add, remove, cast = null, place = null }) {
    const ctx = SillyTavern.getContext();
    const message = ctx.chat?.[messageIndex];
    if (!message || message.is_user) return;
    const before = presentIds(state);
    // A new scene with its people chosen: exactly them; otherwise who came and who left.
    const ids = new Set(cast ?? before);
    for (const id of add) if (state.entities[id] && !isDead(state, id)) ids.add(id);
    // The people of a new frame are chosen among the others: the persona stays with them unless she is sent off.
    if (cast && state.entities[state.ui?.personaId]) ids.add(state.ui.personaId);
    for (const id of remove) ids.delete(id);
    const payload = { presentIds: [...ids].filter(id => state.entities[id] && !isDead(state, id)) };
    if (place) {
      const known = place.locationId && (state.world?.locations ?? []).some(location => location.id === place.locationId);
      if (known) payload.locationId = place.locationId;
      if (place.location) payload.location = place.location;
    }
    const scene = state.knowledge?.scene ?? {};
    const samePeople = payload.presentIds.length === before.length && before.every(id => payload.presentIds.includes(id));
    const samePlace = !place || ((payload.locationId ?? scene.locationId ?? '') === (scene.locationId ?? '') && (payload.location ?? scene.location ?? '') === (scene.location ?? ''));
    if (samePeople && samePlace) return;
    message.extra ??= {};
    const marker = (message.extra[MESSAGE_EXTRA_KEY] ??= {});
    const operation = createOperation('scene.set', payload, {
      transactionId: marker.transactionId ?? uniqueId('cue'), messageId: String(messageIndex), messageIndex,
      id: uniqueId('analysis'), reason: place || cast ? 'Новая сцена: место и кто в ней' : 'Пинок: кто пришёл и ушёл', timestamp: new Date().toISOString(),
    });
    marker.operationIds = [...(marker.operationIds ?? []), operation.id];
    await commit(applyOperation(state, operation), true);
    try { await ctx.saveChat?.(); } catch (error) { logEvent('warn', 'Пинок: чат не сохранён', error); }
  }

  /** What the scene drawer offers for one character (chat-overlay.js describe). */
  function describeForDirector(id) {
    const entity = state.entities[id];
    if (!entity) return null;
    const personaId = state.ui?.personaId || '';
    const here = presentIds(state);
    const nameOf = other => state.entities[other]?.name ?? other;
    const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
    // side 'in': the line A→this one — its factors are what THIS one does that moves A.
    // side 'out': this one's own line →B — its factors are moments with B that move THIS one;
    // the kick makes them open to such a moment (B may be the persona: nobody acts for her).
    const lines = Object.values(state.relationships)
      .filter(relation => relation.factors?.length && relation.from !== personaId
        && ((relation.to === id && state.entities[relation.from]) || (relation.from === id && state.entities[relation.to])))
      .map(relation => ({
        side: relation.to === id ? 'in' : 'out',
        targetId: relation.to === id ? relation.from : relation.to,
        targetName: nameOf(relation.to === id ? relation.from : relation.to),
        factors: relation.factors.map(factor => {
          const text = String(factor.text ?? '').trim();
          const first = text.split('\n')[0].replace(/:$/, '').trim();
          return { label: short(first, 48), text: text.replace(/\s*\n\s*/g, ' ').slice(0, 20000) };
        }).filter(factor => factor.text),
      }))
      .filter(line => line.factors.length);
    const secrets = (state.knowledge?.events ?? [])
      .filter(event => event.secret && !event.disabled && howKnows(state, id, event))
      .map(event => {
        const label = String(event.text ?? '').trim();
        const detail = String(event.detail ?? '').trim();
        return { eventId: event.id, label: short(label, 40), text: [label, detail].filter(Boolean).join(' — ').slice(0, 400) };
      })
      .filter(secret => secret.label);
    return {
      name: entity.name,
      persona: id === personaId,
      present: here.includes(id),
      reactTargets: here.filter(other => other !== id).map(other => ({ id: other, name: nameOf(other) })),
      lines,
      secrets,
    };
  }

  const sameName = value => String(value ?? '').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');

  /** The secrets as the drawer shows them: those of the chat, then the secret sections of the encyclopedia; who knows each. */
  function drawerSecrets() {
    try {
      const present = new Set(presentIds(state));
      const heroes = Object.values(state.entities ?? {}).filter(entity => !isDead(state, entity.id))
        .sort((left, right) => Number(present.has(right.id)) - Number(present.has(left.id)));
      const status = on => (on ? 'в сцене есть знающий' : 'в сцене никто не знает');
      const own = (state.knowledge?.events ?? []).filter(event => event.secret).reverse().map(event => {
        const people = heroes.map(entity => ({ id: entity.id, name: entity.name, on: Boolean(howKnows(state, entity.id, event)) }));
        return { kind: 'chat', eventId: event.id, title: String(event.text ?? ''), text: String(event.detail ?? ''), off: Boolean(event.disabled),
          status: event.disabled ? 'выключен: модель его не получает' : status(people.some(person => person.on && present.has(person.id))), people };
      });
      const fromWorld = encyclopedia.status === 'ready' && encyclopedia.data ? secretSectionsOf(encyclopedia.data, encyclopedia.selection(), currentNarratorIds()) : [];
      return [...own, ...fromWorld.map(({ entry, section }) => {
        const known = (section.knows ?? []).map(sameName);
        const people = heroes.map(entity => ({ name: entity.name, on: known.includes(sameName(entity.name)) }));
        return { kind: 'enc', entryId: entry.id, sectionId: section.id, title: `${entry.name} · ${section.kind === 'essence' ? 'Базовая информация' : section.title || 'Раздел'}`, text: String(section.text ?? ''),
          status: `энциклопедия · ${known.length ? status(people.some((person, index) => person.on && present.has(heroes[index].id))) : 'никто не отмечен'}`, people };
      })];
    } catch (error) { logEvent('warn', 'Секреты для шторки не собраны', error); return []; }
  }

  /** A tap in «Секреты» of the drawer: who knows, or the secret switched on and off. */
  async function changeSecretFromDrawer({ op, kind, eventId, entityId, entryId, sectionId, name, on }) {
    if (kind === 'enc') {
      await encyclopedia.apply(current => {
        const entry = current.entries.find(item => item.id === entryId);
        if (!entry) return current;
        return updateEntry(current, entryId, { sections: entry.sections.map(section => {
          if (section.id !== sectionId) return section;
          const others = (section.knows ?? []).filter(item => sameName(item) !== sameName(name));
          return { ...section, knows: on ? [...others, name] : others };
        }) });
      });
      refreshPrompt();
    } else if (op === 'switch') await knowledgeCallbacks.onToggleKnowledge({ kind: 'event', itemId: eventId, disabled: !on });
    else await knowledgeCallbacks.onSetSecretKnower({ eventId, entityId, knows: on });
    notify();
  }

  /** Today's calendar events, offered as ready scene events. */
  function eventIdeasForDirector() {
    const calendar = calendarView();
    const today = dateOfDay(calendar, state.world?.clock?.day ?? 0);
    if (!today) return [];
    return eventsOn(calendar, today).map(event => [event.time, event.title].filter(Boolean).join(' ')).filter(Boolean).slice(0, 6);
  }

  const reportSecretError = error => globalThis.toastr?.error?.(error?.message ?? String(error), 'Закулисье');
  /**
   * A selected passage → a fact. The model reads it with the posts around, says whom it is about and where it goes
   * («Канон», «Между ними · Было», «Между ними · Заведено»); she checks it in a small window. What already stands for these
   * people in about the same words is not written twice, and one group of people is always one card (the key is sorted).
   */
  async function createFactFlow({ text, messageIndex }) {
    const ctx = SillyTavern.getContext();
    const chatId = ctx.getCurrentChatId();
    const roster = Object.values(state.entities).filter(entity => entity.name !== 'Narrator').map(entity => ({ id: entity.id, name: entity.name }));
    const composed = await composeFact(routedContext(ctx, settings, 'discovery'), state, {
      text, neighbours: secretNeighbours(ctx.chat ?? [], messageIndex), presentIds: presentIds(state),
    });
    if (ctx.getCurrentChatId() !== chatId) return;
    const result = await openRecordDialog(ctx, {
      kind: 'fact', text: composed.text || text, ids: composed.ids, roster, presentIds: presentIds(state),
      places: Object.entries(FACT_PLACES).map(([id, label]) => ({ id, label })), place: composed.place,
      note: composed.fallback ? 'Модель не ответила: текст и герои взяты из выделенного, проверьте их.' : '',
    });
    if (!result || ctx.getCurrentChatId() !== chatId) return;
    const similar = findSimilarFact(state, result.ids, result.text);
    if (similar) { globalThis.toastr?.info?.(`Похоже, это уже записано (${similar.where}): «${similar.text}»`, 'Закулисье'); return; }
    const key = groupKey(result.ids);
    assertHeadcanonPair(key);
    if (result.place === 'past') {
      const next = structuredClone(state);
      next.ui ??= {};
      next.ui.between = updateBetween(state, key, card => { card.past.push(newPast(result.text)); });
      await commit(next, true);
      refreshPrompt();
    } else {
      const { headcanons, added } = addHeadcanons(state, key, [result.place === 'canon' ? { text: result.text, shelf: 'open' } : { text: result.text }], { source: 'manual' });
      if (!added) { globalThis.toastr?.info?.('Такое уже записано.', 'Закулисье'); return; }
      await commitHeadcanons(headcanons);
    }
    notify();
    globalThis.toastr?.success?.(`Факт записан: ${FACT_PLACES[result.place] ?? FACT_PLACES.canon}`, 'Закулисье');
  }

  /** A selected passage → a memory or a tension, checked in a small window first. */
  async function createRecordFlow(kind, { text, messageIndex = null }) {
    if (!settings.enabled) throw new Error('Закулисье выключено.');
    if (kind === 'fact') return createFactFlow({ text, messageIndex });
    const chatId = SillyTavern.getContext().getCurrentChatId();
    const result = await openRecordDialog(SillyTavern.getContext(), {
      kind, text, presentIds: presentIds(state),
      roster: Object.values(state.entities).filter(entity => entity.name !== 'Narrator').map(entity => ({ id: entity.id, name: entity.name })),
    });
    if (!result || SillyTavern.getContext().getCurrentChatId() !== chatId) return;
    await addCollection(kind, { participantIds: result.ids, text: result.text, intensity: 2 });
    refreshPrompt();
    notify();
    globalThis.toastr?.success?.({ memory: 'Веха записана в события', tension: 'Напряжение записано' }[kind], 'Закулисье');
  }
  const selectionChip = mountSelectionChip({
    onCreate: selection => createSecretFlow(selection).catch(reportSecretError),
    onRecord: (kind, selection) => (kind === 'moment'
      ? keepMoment(selection.messageIndex, selection.text).catch(error => globalThis.toastr?.warning?.(error.message, 'Закулисье'))
      : createRecordFlow(kind, selection).catch(reportSecretError)),
  });
  phoneWindow = mountPhone({
    getContext: () => SillyTavern.getContext(),
    enabled: () => settings.enabled,
    people: phonePeople,
    contacts: () => phonePeople().filter(person => !person.persona),
    config: () => ({ format: settings.phone?.format !== false, profileId: settings.phone?.profileId ?? '', every: settings.phone?.every ?? 6 }),
    setConfig(patch) {
      settings.phone = { ...settings.phone, ...patch };
      context.saveSettingsDebounced();
      refreshPrompt();
    },
    profiles: () => listAuxProfiles(SillyTavern.getContext()),
    time: () => state.world?.clock?.time ?? '',
    alerts: () => (settings.sendWeather === false ? [] : alertsNow()),
    request: phoneRequest,
    generate(request) {
      const ctx = SillyTavern.getContext();
      const profileId = settings.phone?.profileId ?? '';
      // no responseLength: see generateForAssistant
      if (profileId === 'main') return ctx.generateRaw({ prompt: request, trimNames: false });
      if (profileId) return auxGenerate(ctx, { mode: 'profile', profileId, maxTokens: 4000 }, request);
      return routedContext(ctx, settings, 'generation').generateRaw({ prompt: request, trimNames: false });
    },
    changed: () => { refreshPrompt(); notify(); },
    talked: schedulePhoneRead,
    removed(ids) {
      const chatId = SillyTavern.getContext().getCurrentChatId();
      const epoch = chatEpoch;
      analysisQueue = analysisQueue.then(() => forgetPhone(ids, chatId, epoch)).catch(error => logEvent('error', 'Переписка в телефоне: записанное по удалённому не убралось', error));
    },
    isGenerating: () => isGenerationActive(),
    log: (text, error) => logEvent('warn', text, error),
    warn: text => globalThis.toastr?.warning?.(text, 'Закулисье'),
  });
  /** Сиеста отвечает о мире чата (раньше этим занимался Йормуг): вкладка «Мир» её окна, src/pud/ui/siesta-world.js. */
  const siestaWorld = {
    tasks: HELP_TASKS.map(({ id, label, placeholder, free }) => ({ id, label, placeholder, free: Boolean(free) })),
    secrets: () => Boolean(settings.askWorld?.secrets),
    setSecrets(on) {
      settings.askWorld = { ...settings.askWorld, secrets: on };
      context.saveSettingsDebounced();
    },
    chatId: () => SillyTavern.getContext().getCurrentChatId?.() ?? '',
    lastPost: () => (SillyTavern.getContext().chat?.length ?? 0) - 1,
    script: () => settings.askWorld?.script !== false,
    setScript(on) {
      settings.askWorld = { ...settings.askWorld, script: Boolean(on) };
      context.saveSettingsDebounced();
    },
    openCard(id) { encyclopedia.requestFocus(id); openStudioTab('encyclopedia'); },
    /** The search by the script alone: no model, no embeddings. */
    async search({ query, secrets }) {
      await encyclopedia.load();
      if (encyclopedia.status !== 'ready') throw new Error('Энциклопедия не открылась: загляни в неё.');
      if (!SillyTavern.getContext().getCurrentChatId?.()) throw new Error('Сначала открой чат: ищу в мире, включённом в нём.');
      const sources = askSources(encyclopedia.data, encyclopedia.selection(), { library: locationLibrary.get(), onlyWorld: encyclopedia.chatWorld(), narratorIds: currentNarratorIds(), secrets, typeLabel: type => ENTRY_TYPE_LABELS[type] });
      if (!sources.worlds.length) throw new Error('В этом чате не включён ни один мир: включи его в энциклопедии.');
      return searchWorld(sources, query);
    },
    async ask({ question, from, to, secrets, history, progress, mode, task, script }) {
      await encyclopedia.load();
      if (encyclopedia.status !== 'ready') throw new Error('Энциклопедия не открылась: загляни в неё.');
      const ctx = SillyTavern.getContext();
      if (!ctx.getCurrentChatId?.()) throw new Error('Сначала открой чат: отвечаю о мире, включённом в нём.');
      const posts = postsRange(ctx.chat, from, to);
      const sources = askSources(encyclopedia.data, encyclopedia.selection(), {
        library: locationLibrary.get(), onlyWorld: encyclopedia.chatWorld(), narratorIds: currentNarratorIds(), secrets, typeLabel: type => ENTRY_TYPE_LABELS[type],
      });
      const sense = normalizeAskSense(settings.askWorld);
      const embeddings = sense.sense === 'local' ? { ...settings.embeddings, mode: 'local', localModel: sense.senseModel } : settings.embeddings;
      const bySense = sense.sense !== 'off' && (embeddings?.mode === 'local' || embeddings?.mode === 'api');
      const persona = personaCardNow()?.name || ctx.name1 || '';
      const partner = ctx.groupId ? '' : String(ctx.name2 ?? '');
      const who = [persona ? `Спрашивающий играет за персонажа «${persona}».` : '', partner ? `Чат идёт с «${partner}».` : ''].filter(Boolean).join(' ');
      // no responseLength: see generateForAssistant
      const generate = messages => routedContext(SillyTavern.getContext(), settings, 'ask').generateRaw({ prompt: messages, trimNames: false });
      if (mode === 'help') {
        const types = Object.entries(ENTRY_GROUPS).flatMap(([group, list]) => list.map(type => ({
          label: ENTRY_TYPE_LABELS[type], group: ENTRY_GROUP_LABELS[group], when: TYPE_GUIDE[type]?.[0] ?? '', notHere: TYPE_GUIDE[type]?.[1] ?? '',
          sections: entryTemplateSections(type).map(section => section.title).filter(Boolean),
        })));
        const helped = await askHelper({ task, sources, types, question, history, progress, posts: posts?.text ?? '', generate });
        return { ...helped, posts };
      }
      const result = await askWorld({
        sources, question, history, who, progress, posts: posts?.text ?? '',
        similar: bySense ? embeddingSimilarity(embeddings, progress) : null,
        generate, script: Boolean(script),
      });
      return { ...result, posts };
    },
    log: (text, error) => logEvent('warn', text, error),
  };
  const quoteChip = mountQuoteChip();
  /** The chronicle pane's own hooks (✂ under a message sets its range). */
  const chronicleHooks = {};
  const messageButtons = mountMessageButtons(index => { runManualCheck(index); }, index => {
    // The «…» menu steals the selection on phones: use the one remembered a moment ago, else start from this post.
    const recent = selectionChip.recent();
    createSecretFlow(recent ? recent : { text: '', messageIndex: index }).catch(reportSecretError);
  }, index => {
    const recent = selectionChip.recent();
    const text = recent?.messageIndex === index ? recent.text : String(globalThis.getSelection?.() ?? '');
    keepMoment(index, text).catch(error => globalThis.toastr?.warning?.(error.message, 'Закулисье'));
  }, index => {
    // ✂ «конец сцены здесь»: the chronicle in the drawer, «по #» on this message
    if (chronicleState().mode !== 'manual') globalThis.toastr?.info?.('✂ работает, когда хроника в режиме «Вручную» (переключатель в шторке «Хроника»).', 'Закулисье');
    chronicleHooks.cutAt?.(index);
    try { extraPaneHooks.show?.('chronicle'); } catch (error) { console.error('[Kulisy] The chronicle pane could not be opened.', error); }
  });

  /** The drawer's «Песни»: what plays or is sung in this chat, what the posts bring up, and the library to pick from. */
  function songsView() {
    const library = normalizeSongs(settings.songLibrary);
    const byId = new Map(library.songs.map(song => [song.id, song]));
    const chat = normalizeSongState(state.ui?.songs, { songIds: [...byId.keys()] });
    const label = id => byId.get(id)?.title ?? '';
    return {
      enabled: settings.enabled && library.enabled,
      playing: chat.playing.map(item => ({ songId: item.songId, title: label(item.songId), artist: byId.get(item.songId)?.artist ?? '', mode: item.mode, singerId: item.singerId })),
      found: (songsReport?.found ?? []).filter(item => byId.has(item.songId)).map(item => ({ songId: item.songId, title: item.title, why: item.why, muted: item.muted })),
      muted: chat.muted.map(id => ({ songId: id, title: label(id) })),
      library: library.songs.map(song => ({ songId: song.id, title: song.title, artist: song.artist, favorite: song.favorite === true })),
    };
  }

  /** The calendar for the drawer: the month around the story's date and the next events (deadlines of the quests too); null without a date. */
  function calendarGlance() {
    try {
      const calendar = calendarView();
      const today = dateOfDay(calendar, state.world?.clock?.day ?? 0);
      if (!today) return null;
      const clock = clockOf(calendar);
      const quests = questsOf(state);
      const todayIso = today;
      const next = comingEvents(calendar, today, quests).slice(0, 8).map(({ event, date, inDays }) => ({ when: inDays === 0 ? 'сегодня' : inDays === 1 ? 'завтра' : clock.shortDate(date), title: event.title, kind: event.kind ? EVENT_KINDS[event.kind] ?? '' : '' }));
      return { today: clock.shortDate(today), todayIso, monthOf: iso => monthView(calendar, iso || todayIso, { today: todayIso, quests }), month: monthView(calendar, today, { today, quests }), next };
    } catch (error) {
      logEvent('warn', 'Календарь для шторки не собрался', error);
      return null;
    }
  }

  /** The tavern character of this chat (its narrator): { avatar, name }; empty in a group chat or without a chat. */
  function currentNarrator() {
    try {
      const ctx = SillyTavern.getContext();
      if (ctx.groupId) return { avatar: '', name: '' };
      const found = ctx.characters?.[ctx.characterId];
      return found?.avatar ? { avatar: String(found.avatar), name: String(found.name ?? '') } : { avatar: '', name: '' };
    } catch { return { avatar: '', name: '' }; }
  }

  /** The story moment now (day and time of the clock as one number), or null while the day is unknown. */
  function planClockNow() {
    return absOf(state.world?.clock?.day, state.world?.clock?.time);
  }

  /** «2 недели» or «месяц» in story minutes, by the rules of the story's calendar (a month by its real months when the date is known, else 30 days). */
  function planSpanMinutes(unit, amount) {
    if (unit === 'hour') return amount * 60;
    if (unit === 'day') return amount * 1440;
    const calendar = calendarOf();
    const cal = clockOf(calendar);
    if (unit === 'week') return amount * cal.weekdayCount * 1440;
    const today = dateOfDay(calendar, state.world?.clock?.day ?? 0);
    if (today && cal.valid(today)) {
      const [year, month, day] = today.split('-').map(Number);
      const total = month - 1 + amount;
      const toYear = year + Math.floor(total / cal.monthsCount);
      const toMonth = (total % cal.monthsCount) + 1;
      const pad = (value, width) => String(value).padStart(width, '0');
      const target = `${pad(toYear, 4)}-${pad(toMonth, 2)}-${pad(Math.min(day, cal.daysInMonth(toYear, toMonth)), 2)}`;
      const between = cal.valid(target) ? cal.daysBetween(today, target) : null;
      if (between > 0) return between * 1440;
    }
    return amount * 30 * 1440;
  }

  /** Chips: everyone on stage, plus whoever the last messages mention (likely to come on). */
  /** The names the player's hero goes by: of the hero of the chat and of the persona of the tavern. */
  function personaNames() {
    const entity = state.entities?.[state.ui?.personaId];
    return [SillyTavern.getContext().name1, entity?.name, ...(entity?.aliases ?? [])].filter(Boolean).map(String);
  }

  /** Companions of those on stage (core/companions-stage.js), with the addresses of their pictures. */
  function companionsView(here) {
    try {
      if (encyclopedia.status === 'idle') encyclopedia.load().then(() => refreshChatOverlay());
      if (encyclopedia.status !== 'ready') return [];
      const present = [...here].flatMap(id => state.entities?.[id] ? [state.entities[id].name, ...(state.entities[id].aliases ?? [])] : []);
      return companionsOnStage(encyclopedia.data, encyclopedia.selection(), { cards: locationLibrary.get().characters ?? [], present, persona: personaNames() })
        .map(pet => ({ ...pet, image: pet.image ? imageUrl(pet.image) : '' }));
    } catch (error) { logEvent('warn', 'Компаньоны для шторки не прочитаны', error); return []; }
  }

  function overlayView() {
    const portraits = (() => { try { return portraitsOf(state); } catch { return {}; } })();
    const enabled = settings.enabled && settings.trackKnowledge !== false;
    const personaId = state.ui?.personaId || '';
    const here = new Set(presentIds(state));
    const nearby = mentionedEntities(state, recentSceneText(SillyTavern.getContext().chat, 3, 4000));
    const direction = directionState();
    const cueIds = direction.cues.map(cue => cue.entityId).filter(Boolean);
    const ids = [...new Set([...here, ...nearby, ...cueIds])].filter(id => state.entities[id] && !isDead(state, id));
    const chat = SillyTavern.getContext().chat ?? [];
    let silent = new Map();
    try {
      // Only the tail of the chat: the count looks back at most 30 replies, and mapping a chat of thousands of messages on each redraw is waste.
      silent = silenceCounts(chat.slice(-300).map(message => ({ isUser: Boolean(message?.is_user), text: message?.is_system ? '' : message?.mes })),
        [...here].filter(id => id !== personaId), text => mentionedEntities(state, text));
    } catch (error) { console.error('[Kulisy] Silence count failed.', error); }
    const nameOf = id => state.entities[id]?.name ?? id;
    const director = settings.director ?? {};
    return {
      chatId: String(SillyTavern.getContext().chatId ?? ''),
      setup: (() => { const setup = setupSnapshot(); return { due: setupReminderDue({ enabled: setup.enabled, remind: setup.remind, off: setup.off }, setup.progress), done: setup.progress.done, total: setup.progress.total, steps: setup.steps.map(step => ({ id: step.id, title: step.title, tab: step.tab, required: step.required, done: step.done })), chat: String(SillyTavern.getContext().chatId ?? '') }; })(),
      chips: settings.enabled,
      castLook: settings.castLook === 'icons' ? 'icons' : 'list',
      sendHeights: settings.sendHeights !== false,
      cycle: cycleView(),
      heights: settings.enabled ? Object.entries(heightsOf(state)).filter(([id]) => state.entities[id] && !isDead(state, id)).map(([id, height]) => ({ id, name: state.entities[id].name, ...height, present: here.has(id), persona: id === personaId, portrait: portraits[id] ?? state.entities[id].avatar ?? '' })) : [],
      drawerHidden: drawerHiddenNow(),
      companions: settings.enabled ? companionsView(here) : [],
      cast: ids.map(id => ({ id, name: state.entities[id].name, present: here.has(id), persona: id === personaId, silent: silent.get(id) ?? 0, portrait: portraits[id] ?? state.entities[id].avatar ?? '' })),
      director: {
        open: director.open === true,
        hidden: director.hidden === true,
        silenceAfter: Math.max(0, Math.round(Number(director.silenceAfter ?? 4)) || 0),
        hotkeys: director.hotkeys !== false,
        canKick: !isGenerationActive(),
        favorites: normalizeFavorites(settings.directionFavorites),
        // The planned events (they count story time): what they say, when, how long is left. A «within» plan never shows its drawn moment.
        plans: normalizePlans(direction.plans).map(plan => ({ id: plan.id, ...describePlan(plan, planClockNow()), genre: plan.genre ?? '', within: plan.within })),
        planClock: planClockNow() != null,
        planHours: /^\d{1,2}:\d{2}$/.test(String(state.world?.clock?.time ?? '').trim()),
        // «Рассказчику»: the saved notes (with the cooldown left) and the ones pinned to this chat.
        notes: (() => {
          const count = replyCountOf(SillyTavern.getContext().chat);
          return {
            library: normalizeNoteLibrary(settings.narratorNotes).map(item => ({ ...item, left: noteCooldownLeft(direction, item.id, item.every, count) })),
            pins: [
              ...normalizeNoteLibrary(settings.narratorPins).map(pin => ({ id: pin.id, text: pin.text, every: pin.every, left: globalPinLeft(direction, pin, count), scope: 'all' })),
              ...(direction.pins ?? []).map(pin => ({ id: pin.id, text: pin.text, every: pin.every, left: pinLeft(pin, count), scope: 'chat' })),
            ],
          };
        })(),
        cues: direction.cues.map(cue => ({ id: cue.id, kind: cue.kind, entityId: cue.entityId ?? '', label: cueLabel(cue, nameOf), badge: cueBadge(cue), used: cue.used, wait: cue.wait,
          // what a waiting «Новый кадр» holds: it can go back into the form to be edited
          ...(['event', 'scene', 'story'].includes(cue.kind) && !cue.used ? { frame: { text: cue.text ?? '', steps: cue.steps ?? [], skip: cue.skip ?? 'none', castIds: cue.castIds ?? [], place: cue.place ?? '', placeId: cue.placeId ?? '', length: cue.length ?? null } } : {}) })),
        // For «🎬 Сцена»: the chat's places and everyone who can be in a scene.
        places: (state.world?.locations ?? []).filter(location => !location.off).map(location => ({ id: location.id, name: location.name })),
        people: Object.values(state.entities).filter(entity => !isDead(state, entity.id))
          .map(entity => ({ id: entity.id, name: entity.name, persona: entity.id === personaId, present: here.has(entity.id) }))
          .sort((left, right) => Number(right.present) - Number(left.present) || left.name.localeCompare(right.name, 'ru')),
        others: Object.values(state.entities)
          .filter(entity => !ids.includes(entity.id) && entity.id !== personaId && !isDead(state, entity.id))
          .map(entity => ({ id: entity.id, name: entity.name }))
          .sort((left, right) => left.name.localeCompare(right.name, 'ru')),
      },
      clock: { time: state.world?.clock?.time ?? '', day: state.world?.clock?.day ?? 0, label: state.world?.clock?.label ?? '' },
      startCheck: (() => { try { return settings.enabled && settings.startNudge !== false && settings.trackWorld !== false ? startCheckNow() : []; } catch { return []; } })(),
      dice: diceView(),
      songs: songsView(),
      calendar: enabled ? calendarGlance() : null,
      calendarCustom: enabled ? clockOf(calendarOf()).custom : false,
      datePick: enabled ? datePickView() : null,
      quests: enabled ? questsOf(state).filter(quest => quest.status === 'active').slice(0, 6).map(quest => {
        const step = currentStep(quest);
        const progress = progressOf(quest);
        const pushed = directionState().cues.some(cue => cue.kind === 'quest' && cue.text.startsWith(quest.name));
        return { id: quest.id, name: quest.name, secret: Boolean(quest.secret), stepId: step?.id ?? '', steps: quest.steps.map(item => ({ id: item.id, text: item.text, done: item.done })), progress: progress.total ? `${progress.done}/${progress.total}` : '', due: [startText(quest, state.world?.clock?.day ?? 0), dueText(quest, state.world?.clock?.day ?? 0)].filter(Boolean).join(' · '), pushed };
      }) : [],
      heat: (() => { const found = state.world?.heat; return { value: found?.value ?? 0, label: heatLevel(found?.value ?? 0).label, lock: Boolean(found?.lock), why: found?.why ?? '' }; })(),
      sceneMode: state.world?.clock?.mode ?? 'calm',
      dayPart: state.world?.clock?.part ?? '',
      weather: (() => { const found = currentWeather(); return found ? { kind: found.kind, temp: found.temp, source: found.source, badge: weatherBadge(found), scenario: found.scenario ?? '', manual: Boolean(found.manual), text: found.text ?? '', later: found.later ?? [], ...drawerWeatherDay(), climate: weatherPlace() } : null; })(),
      weatherAlerts: settings.weatherAlerts !== false,
      weatherClimateId: normalizePlan(state.ui?.weatherPlan).climateId,
      weatherClimates: [...BUILTIN_CLIMATES, ...normalizeClimates(settings.weatherClimates)].map(item => ({ id: item.id, name: item.name })),
      // The week ahead for the drawer: [{ day, label, kind, temp, source }], and the story day today (0 = unknown).
      weatherDay: state.world?.clock?.day ?? 0,
      weatherWeek: (() => {
        try {
          const calendar = calendarOf();
          const today = state.world?.clock?.day ?? 0;
          if (!today) return [];
          // Seven days from today, every one of them (a day with no weather known has an empty kind: it can still be picked).
          return Array.from({ length: 7 }, (_, offset) => {
            const day = today + offset;
            const date = dateOfDay(calendar, day);
            const found = weatherFor({ ...state, world: { ...state.world, weather: offset === 0 ? state.world?.weather : null } }, { plan: state.ui?.weatherPlan, climates: settings.weatherClimates, date, day, part: 'day', time: offset === 0 ? undefined : '', ...weatherCalendar(state) });
            return { day, label: date ? calendarShortDate(calendar, date) : `день ${day}`, kind: found?.kind ?? '', temp: found?.temp ?? null, source: found?.source ?? '' };
          });
        } catch (error) { console.error('[Kulisy] Week forecast failed.', error); return []; }
      })(),
      location: state.knowledge?.scene?.location ?? '',
      // Time and, when the calendar knows it, the date: «14:20 · вт 8 апр».
      time: settings.trackWorld !== false ? [state.world?.clock?.time ?? '', calendarShortDate(calendarOf(), dateOfDay(calendarOf(), state.world?.clock?.day ?? 0))].filter(Boolean).join(' · ') : '',
      leaks: enabled ? openLeaks() : [],
      deaths: enabled ? openDeaths() : [],
      questHints: enabled ? openQuestHints() : [],
      lastSent,
      build: KULISY_BUILD,
      tokenLine: settings.enabled ? tokenMeter.line() : '',
      tokenTitle: settings.enabled ? tokenMeter.title() : '',
      reveals: enabled ? openReveals() : [],
      secretHints: enabled ? openSecretHints() : [],
      secrets: enabled ? (state.knowledge?.events ?? []).filter(event => event.secret && !event.disabled).length : 0,
      waitingReveals: enabled ? openReveals().length : 0,
      secretList: enabled ? drawerSecrets() : [],
      slips: settings.enabled && settings.trackWorld !== false ? openSlips() : [],
      sceneMoves: settings.enabled && settings.trackKnowledge !== false ? openSceneMoves() : [],
      sceneBusy: sceneReading > 0,
      ...(settings.enabled ? (() => {
        const named = line => ({ ...line, name: state.entities[line.entityId]?.name ?? '' });
        const found = whereabouts();
        return { positions: found.positions.map(named), offstage: found.offstage.map(named) };
      })() : {}),
      diary: settings.enabled ? diaryView() : [],
      // the button «Состояние» of the drawer (the only place of states: «Сцена» no longer shows them): every character, those on stage first;
      // tiredness, arousal, hunger, temporary states with the date they end, a new look, the women's journal of the persona
      // (the persona's plate goes to the model only so that the others react: nothing is written for them)
      states: settings.enabled && settings.trackWorld !== false ? (() => {
        const clock = state.world?.clock ?? {};
        const here = presentIds(state);
        const order = [...here, ...Object.keys(state.entities ?? {}).filter(id => !here.includes(id))].filter(id => state.entities[id] && !isDead(state, id));
        return order.map(id => {
          const entry = state.world?.wardrobe?.[id] ?? {};
          // temporary states: «до 15 марта» (by the calendar of the chat), «пока не пройдёт» when there is no term
          const items = activeConditions(state, id).map(item => {
            const until = conditionUntil(state, item);
            return { id: item.id, text: item.text, until: until ? `до ${until.words}` : 'пока не пройдёт' };
          });
          const person = { entityId: id, name: state.entities[id]?.name ?? '', here: here.includes(id), persona: id === state.ui?.personaId, items, notes: [], known: Boolean(clock.day) };
          try {
            for (const look of freshMakeovers(entry, clock.day)) person.notes.push({ text: `новый облик: ${look.text}` });
            if (person.persona && cyclePersona(state)) {
              const signs = cycleSignList(state.ui?.cycle, clock.day ?? 0);
              const phase = cyclePhaseUntil(state, clock.day ?? 0);
              signs.forEach((sign, index) => person.notes.push({ text: index === 0 && phase ? `${sign} · до ${phase.words}` : sign }));
            }
          } catch { /* the notes are a bonus */ }
          return person;
        });
      })() : [],
      turn: settings.enabled ? turnView() : null,
      stories: settings.enabled ? openStories() : [],
    };
  }

  /** Open a page of the Studio: its own window when windows are separate, else the one panel. */
  function openStudioTab(tab) {
    if (tab === 'prompt') { studio?.openSettings('prompt'); return; }
    if (tab === 'help' && controller?.personaBridge?.helpWindow) { controller.personaBridge.helpWindow.open(); return; }
    return tab && floatMode() && tab !== 'personas' ? pressWindowButton(windowOf(tab).id, tab, { toggle: false }) : tab ? studio.show(tab) : studio.open();
  }

  const LEAK_ACTIONS = { swipe: 'onLeakSwipe', knows: 'onLeakKnows', dismiss: 'onLeakDismiss' };
  // «Шаблоны»: the ready phrases of the intimacy dice and the saved sets of tastes, one window for the dock and for the page «Вкусы»
  const templatesWindow = createTemplatesWindow({ call: (op, payload) => callbacks[op](payload), notify: (text, danger) => drawerNotify(text, danger), changed: () => intimWindow.refresh() });
  // «Интим»: the heroes of the chat and their intimate cards, from the button of the dock
  const intimWindow = createIntimWindow({ call: async (op, payload) => callbacks[op](payload), notify: (text, danger) => drawerNotify(text, danger), openTemplates: tab => templatesWindow.open(tab) });
  const chatOverlay = mountChatOverlay({
    onIntim: () => intimWindow.open(),
    onTemplates: tab => templatesWindow.open(tab),
    onStage: payload => Promise.resolve(worldCallbacks.onSetStage(payload)).then(() => diceResend()).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onDiceRelease: ({ group, option }) => diceRelease(group, option),
    onWhere: payload => editWhereabouts(payload).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onConditionOff: payload => Promise.resolve().then(() => worldCallbacks.onRemoveCondition(payload)).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onCycle: async op => {
      try {
        if (!cyclePersona(state)) return;
        const result = applyCycle(state.ui?.cycle, op, { today: state.world?.clock?.day ?? 0 });
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.cycle = result.cycle;
        const known = new Set(normalizeCycle(state.ui?.cycle).children.map(child => child.id));
        await commit(next, true);
        // a child born or written in becomes a character of the chat: it can be put on the scene and have its own lines
        for (const child of result.cycle.children.filter(item => !known.has(item.id))) {
          try { await addCharacter({ name: child.name, gender: child.sex === 'girl' ? 'female' : child.sex === 'boy' ? 'male' : '' }); } catch (error) { console.error('[Kulisy] Child as a character failed.', error); }
        }
        refreshPrompt();
        if (result.message) globalThis.toastr?.info?.(result.message, 'Женский календарь');
      } catch (error) { globalThis.toastr?.error?.(error?.message || String(error), 'Закулисье'); }
    },
    onHeight: async ({ entityId, cm, send } = {}) => {
      try {
        if (send !== undefined) { settings.sendHeights = send; context.saveSettingsDebounced(); refreshPrompt(); return; }
        if (!state.entities[entityId]) return;
        const value = cleanHeight(cm);
        if (String(cm ?? '').trim() && !value) { globalThis.toastr?.warning?.('Рост пишется числом в сантиметрах, от 20 до 1000.', 'Закулисье'); return; }
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.heights = { ...(next.ui.heights ?? {}) };
        if (value) next.ui.heights[entityId] = value; else delete next.ui.heights[entityId];
        await commit(next, true);
        refreshPrompt();
      } catch (error) { globalThis.toastr?.error?.(error?.message || String(error), 'Закулисье'); }
    },
    onHeat: payload => Promise.resolve(worldCallbacks.onSetHeat(payload)).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onCalendarSave: event => calendarCallbacks.onCalendarSaveEvent({ event }),
    onCalendarToday: ({ date }) => Promise.resolve(calendarCallbacks.onCalendarSetToday({ date, keepDay: true })).then(() => { refreshPrompt(); refreshChatOverlay(); }),
    onCalendarRemove: ({ id }) => calendarCallbacks.onCalendarRemoveEvent({ id }),
    onQuestStep: payload => Promise.resolve(worldCallbacks.onQuestStep(payload)).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onSong: payload => Promise.resolve(songsCallbacks.onSongChat(payload)).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onQuestPush: payload => questCallbacks.onQuestPush(payload),
    onDiceRoll: ({ only }) => diceRoll(only || ''),
    onDiceToggle: ({ group, option, who }) => diceToggle(group, option, who || ''),
    onDiceLock: ({ group }) => diceLock(group),
    onDiceRole: ({ id }) => diceRole(id),
    onDiceAuto: () => diceAuto(),
    onDiceAdd: ({ group, text }) => diceAdd(group, text),
    onDiceSend: () => diceSend(),
    onDiceClear: () => diceClear(),
    onSetTime: async payload => {
      try { await worldCallbacks.onSetClock(payload); return true; } catch (error) { globalThis.toastr?.error?.(error.message, 'Закулисье'); return false; }
    },
    /**
     * The drawer's weather. `from` (0 = today) and `days` say for which days; one day from today is the plain «set the weather now» (and may be held),
     * more is painted on the plan like in the calendar window. { clear: true } hands the days back to the forecast.
     */
    onWeather: ({ kind, temp, text = '', lock, clear, from = 0, days = 1, random, alerts, climateId }) => {
      if (climateId !== undefined) return Promise.resolve(weatherCallbacks.onWeatherPlan({ climateId })).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'));
      if (alerts !== undefined) {
        settings.weatherAlerts = Boolean(alerts);
        context.saveSettingsDebounced();
        refreshPrompt();
        refreshChatOverlay();
        return Promise.resolve();
      }
      const today = state.world?.clock?.day ?? 0;
      const range = today > 0 && (from > 0 || days > 1);
      return Promise.resolve().then(() => {
        if (random) return weatherCallbacks.onWeatherRandom({ startDay: today ? today + from : 0, days });
        if (clear) return range ? weatherCallbacks.onWeatherClear({ startDay: today + from, days }) : worldCallbacks.onSetWeather({ clear: true });
        if (range) return weatherCallbacks.onWeatherPaint({ startDay: today + from, days, kind, temp: temp ?? '', text });
        return worldCallbacks.onSetWeather({ kind, temp: temp ?? '', text, lock });
      }).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'));
    },
    onSceneMode: mode => Promise.resolve(worldCallbacks.onSetClock({ mode }))
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onTogglePresent: (id, present) => knowledgeCallbacks.onTogglePresent({ characterId: id, present })
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onLeak: (action, payload) => knowledgeCallbacks[LEAK_ACTIONS[action]]?.(payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onSceneMove: (action, payload) => knowledgeCallbacks.onSceneMove({ action, ...payload })
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onReveal: (action, payload) => knowledgeCallbacks[action === 'confirm' ? 'onRevealConfirm' : 'onRevealDismiss'](payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onMediaOffer: (action, { id }) => {
      if (action === 'play') { try { mediaCallbacks.onMediaPlay({ id }); } catch (error) { globalThis.toastr?.error?.(error.message, 'Закулисье'); } } else { mediaDismissed.add(id); notify(); }
    },
    onQuestHint: (action, payload) => knowledgeCallbacks[action === 'confirm' ? 'onQuestHintConfirm' : 'onQuestHintDismiss'](payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onDeath: (action, payload) => knowledgeCallbacks[action === 'confirm' ? 'onDeathConfirm' : 'onDeathDismiss'](payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    // the guess about a trip from the last post: «Принять» sets out or ends the trip, «Нет» is remembered in the chat
    onJourney: (action, { key }) => {
      const hint = encyclopedia.journeyHint();
      if (!hint || hint.key !== key) { notify(); return; }
      Promise.resolve(action === 'accept' ? encyclopedia.acceptJourney(hint) : encyclopedia.dismissJourney(hint))
        .then(() => { refreshPromptSoon(); notify(); })
        .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'));
    },
    onSecretHint: (action, payload) => Promise.resolve()
      .then(() => (action === 'open' ? createSecretFlow({ messageIndex: payload.messageIndex, eventId: payload.eventId }) : forgetSecretHint(payload.messageIndex, payload.eventId).then(notify)))
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onSlip: (action, payload) => {
      const handler = { swipe: 'onSlipSwipe', edit: 'onSlipEdit', accept: 'onSlipAccept', dismiss: 'onSlipDismiss', remind: 'onSlipRemind' }[action];
      Promise.resolve().then(() => worldCallbacks[handler]?.(payload))
        .then(() => { if (action === 'remind') globalThis.toastr?.info?.('Поправка уйдёт со следующим ответом', 'Закулисье'); })
        .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'));
    },
    onOpenStudio: tab => openStudioTab(tab),
    onOpenPersonas: avatar => controller?.personaBridge?.openPersona?.(avatar),
    onNativePersonas: () => controller?.personaBridge?.personaWindow?.native?.(),
    onSetupOff: () => setupCallbacks.onSetupOff({ off: true }).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onCue: async cue => {
      try {
        if (!settings.enabled) throw new Error('Закулисье выключено.');
        await saveDirection(armCue(directionState(), { ...cue, id: uniqueId('cue') }, Object.keys(state.entities)));
        return true;
      } catch (error) {
        globalThis.toastr?.error?.(error.message, 'Закулисье');
        return false;
      }
    },
    onRemoveCue: cueId => saveDirection(removeCue(directionState(), cueId))
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    /**
     * The notes for the narrator: save one for good (shared by all chats), delete it, pin one to this chat, unpin it, send a saved one now.
     * A saved note may have a cooldown (every N replies): it cannot be sent again before that, and a pinned one goes by itself once per N replies.
     */
    onNotes: async ({ action, id = '', text = '', every = 0, wait = 0, scope = 'chat' }) => {
      try {
        if (!settings.enabled) throw new Error('Закулисье выключено.');
        const library = normalizeNoteLibrary(settings.narratorNotes);
        const saved = library.find(item => item.id === id);
        const count = replyCountOf(SillyTavern.getContext().chat);
        const sameWords = (left, right) => String(left ?? '').trim().toLocaleLowerCase('ru-RU') === String(right ?? '').trim().toLocaleLowerCase('ru-RU');
        const everyOfPin = value => Math.max(0, Math.round(Number(value)) || 0);
        // The same words, with the same cooldown, are already pinned here: say so instead of «закреплено» again.
        const alreadyHere = (words, cooldown) => (directionState().pins ?? []).some(pin => sameWords(pin.text, words) && everyOfPin(pin.every) === everyOfPin(cooldown));
        const alreadyForAll = (words, cooldown) => normalizeNoteLibrary(settings.narratorPins).some(pin => sameWords(pin.text, words) && everyOfPin(pin.every) === everyOfPin(cooldown));
        const pinnedForAll = words => normalizeNoteLibrary(settings.narratorPins).some(pin => sameWords(pin.text, words));
        if (action === 'save') {
          settings.narratorNotes = saveNote(library, { text, every });
          context.saveSettingsDebounced();
          globalThis.toastr?.warning?.('Сохранено в «Мои указания». В этот чат оно пока НЕ отправлено: ▶ отправит один раз, 📌 закрепит.', 'Закулисье');
        } else if (action === 'save-pin') {
          settings.narratorNotes = saveNote(library, { text, every });
          context.saveSettingsDebounced();
          await saveDirection(pinNote(directionState(), { text, every }));
          globalThis.toastr?.success?.('Сохранено и закреплено: уйдёт со следующим ответом', 'Закулисье');
        } else if (action === 'delete') {
          settings.narratorNotes = removeNote(library, id);
          context.saveSettingsDebounced();
        } else if (action === 'pin') {
          // Only for THIS chat: the text is not put into the shared «Мои указания» (that list is for all chats), and it cannot be pinned twice.
          if (pinnedForAll(text)) throw new Error('Уже закреплено: это указание закреплено во всех чатах.');
          if (alreadyHere(text, every)) throw new Error('Уже закреплено в этом чате.');
          await saveDirection(pinNote(directionState(), { text, every }));
          globalThis.toastr?.success?.('Закреплено: уйдёт со следующим ответом', 'Закулисье');
        } else if (action === 'pin-saved') {
          if (!saved) throw new Error('Такого указания уже нет.');
          if (pinnedForAll(saved.text)) throw new Error('Уже закреплено: это указание закреплено во всех чатах.');
          if (alreadyHere(saved.text, saved.every)) throw new Error('Уже закреплено в этом чате.');
          await saveDirection(pinNote(directionState(), { text: saved.text, every: saved.every }));
          globalThis.toastr?.success?.('Закреплено: уйдёт со следующим ответом', 'Закулисье');
        } else if (action === 'pin-all' || action === 'pin-all-saved') {
          // For ALL chats: kept in the settings; each chat counts its own cooldown.
          const source = action === 'pin-all' ? { text, every } : saved;
          if (!source) throw new Error('Такого указания уже нет.');
          if (alreadyForAll(source.text, source.every)) throw new Error('Уже закреплено во всех чатах.');
          if (action === 'pin-all') settings.narratorNotes = saveNote(library, { text, every });
          const pins = normalizeNoteLibrary(settings.narratorPins);
          if (pins.length >= 10 && !pins.some(pin => pin.text.toLocaleLowerCase('ru-RU') === String(source.text).trim().toLocaleLowerCase('ru-RU'))) throw new Error('Для всех чатов закреплено уже 10: открепите лишнее.');
          settings.narratorPins = saveNote(pins, { text: source.text, every: source.every });
          context.saveSettingsDebounced();
          const here = (directionState().pins ?? []).find(pin => sameWords(pin.text, source.text));
          if (here) await saveDirection(unpinNote(directionState(), here.id)); // the pin of this chat is replaced by the one for all chats
          globalThis.toastr?.success?.('Закреплено для всех чатов: уйдёт со следующим ответом', 'Закулисье');
        } else if (action === 'unpin-all') {
          settings.narratorPins = removeNote(normalizeNoteLibrary(settings.narratorPins), id);
          context.saveSettingsDebounced();
        } else if (action === 'unpin') {
          await saveDirection(unpinNote(directionState(), id));
        } else if (action === 'edit') {
          // The edited note is saved IN PLACE: the same id, so the cooldown and the pin stay. `scope`: where the note lives.
          if (scope === 'lib') settings.narratorNotes = editNote(library, id, { text, every });
          else if (scope === 'all') settings.narratorPins = editNote(normalizeNoteLibrary(settings.narratorPins), id, { text, every });
          else await saveDirection(editPin(directionState(), id, { text, every }));
          if (scope !== 'chat') context.saveSettingsDebounced();
          globalThis.toastr?.success?.(scope === 'lib' ? 'Указание поправлено' : 'Указание поправлено: уйдёт в таком виде со следующим ответом', 'Закулисье');
        } else if (action === 'send') {
          if (!saved) throw new Error('Такого указания уже нет.');
          const left = noteCooldownLeft(directionState(), saved.id, saved.every, count);
          if (left > 0) throw new Error(`Указание ещё остывает: подождите ${left} ${left === 1 ? 'ответ' : left < 5 ? 'ответа' : 'ответов'}.`);
          const armed = armCue(directionState(), { kind: 'note', text: saved.text, wait, id: uniqueId('cue') }, Object.keys(state.entities));
          await saveDirection(markNoteUsed(armed, saved.id, count));
          globalThis.toastr?.success?.('Уйдёт со следующим ответом', 'Закулисье');
        } else return false;
        refreshChatOverlay();
        return true;
      } catch (error) {
        globalThis.toastr?.error?.(error.message, 'Закулисье');
        return false;
      }
    },
    /** Planned events: { action: 'add', text, genre, amount, unit, within } or { action: 'remove', id }. */
    onPlan: async ({ action, id = '', text = '', genre = '', amount = 1, unit = 'day', within = false }) => {
      try {
        if (!settings.enabled) throw new Error('Закулисье выключено.');
        const direction = directionState();
        if (action === 'remove') await saveDirection(planEvent(direction, removePlan(direction.plans, id)));
        else if (action === 'add') {
          const count = Math.max(1, Math.min(99, Math.round(Number(amount)) || 1));
          const now = planClockNow();
          if (now == null) throw new Error('Не знаю, какой сейчас день истории: задайте его в «Время» (кнопка 🕑 слева).');
          if (unit === 'hour' && !/^\d{1,2}:\d{2}$/.test(String(state.world?.clock?.time ?? '').trim())) throw new Error('Для «часов» нужно время истории: поставьте его в «Время» (кнопка 🕑 слева).');
          const plans = makePlan(direction.plans, { text, genre, nowAbs: now, minutes: planSpanMinutes(unit, count), unit, amount: count, within: Boolean(within), id: uniqueId('plan') });
          await saveDirection(planEvent(direction, plans));
          globalThis.toastr?.success?.('Запланировано: сработает, когда время истории дойдёт', 'Закулисье');
        } else return false;
        refreshChatOverlay();
        return true;
      } catch (error) {
        globalThis.toastr?.error?.(error.message, 'Закулисье');
        return false;
      }
    },
    onStory: (action, { messageIndex }) => onStoryAction(action, messageIndex)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onUndoChange: payload => undoChange(payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onWish: payload => swipeWithWish(payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onIdea: (action, { messageIndex }) => onIdeaAction(action, messageIndex)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    /** The arrow at the start of a chat has been seen or waved away: not shown again in this chat. */
    onNudgeOff: ({ id }) => {
      try {
        if (!['wardrobe', 'time', 'intim'].includes(id) || state.ui?.nudgeOff?.[id]) return;
        const next = structuredClone(state);
        next.ui ??= {};
        next.ui.nudgeOff = { ...(next.ui.nudgeOff ?? {}), [id]: true };
        commit(next, true).catch(error => console.warn('[Zakulisie] The nudge was not saved.', error));
      } catch (error) { console.warn('[Zakulisie] The nudge was not saved.', error); }
    },
    onKickNow: ({ silent = false } = {}) => {
      if (isGenerationActive()) { globalThis.toastr?.info?.('Сейчас идёт генерация — пинок уйдёт со следующей.', 'Закулисье'); return; }
      if (silent) { generateWithoutPost(); return; }
      // Exactly like the send button: her text goes too, an empty field means a reply without a post.
      const send = document.getElementById('send_but');
      if (send) send.click();
      else Promise.resolve(SillyTavern.getContext().generate?.('normal')).catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье'));
    },
    onCompanion: entryId => {
      encyclopedia.requestFocus(entryId);
      openStudioTab('encyclopedia');
      notify();
    },
    onCastLook: look => {
      settings.castLook = look === 'icons' ? 'icons' : 'list';
      context.saveSettingsDebounced();
      refreshChatOverlay();
    },
    onRoll: (_side, rolled) => {
      settings.director ??= {};
      settings.director.hidden = Boolean(rolled);
      context.saveSettingsDebounced();
      refreshChatOverlay();
    },
    onSecret: payload => changeSecretFromDrawer(payload)
      .catch(error => globalThis.toastr?.error?.(error.message, 'Закулисье')),
    onToggleOpen: open => {
      settings.director ??= {};
      settings.director.open = Boolean(open);
      context.saveSettingsDebounced();
      refreshChatOverlay();
    },
    onFavorite: (text, add) => {
      const current = normalizeFavorites(settings.directionFavorites);
      settings.directionFavorites = normalizeFavorites(add ? [text, ...current] : current.filter(item => item !== text));
      context.saveSettingsDebounced();
      if (add) globalThis.toastr?.success?.('Сохранено в избранные пинки', 'Закулисье');
      refreshChatOverlay();
    },
    describe: describeForDirector,
    eventIdeas: eventIdeasForDirector,
  });
  // «Путь» of the drawer: where the heroes are on their trip, marked with a tap.
  // «Локации» of the drawer: where the scene is and where the heroes go, marked by hand.
  const stopPlacesPane = registerPlacesPane({
    panes: extraPanes,
    rerender: () => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } },
    encyclopedia,
    narratorIds: currentNarratorIds,
    onMark: markPlaceFromDrawer,
    hooks: extraPaneHooks,
    notify: (text, danger) => { try { (danger ? globalThis.toastr?.error : globalThis.toastr?.success)?.(text, 'Закулисье'); } catch { /* no toasts */ } },
  });
  const stopJourneyPane = registerJourneyPane({
    panes: extraPanes,
    rerender: () => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } },
    encyclopedia,
    notify: (text, danger) => { try { (danger ? globalThis.toastr?.error : globalThis.toastr?.success)?.(text, 'Закулисье'); } catch { /* no toasts */ } },
  });
  const stopLedgerPanes = registerLedgerPanes({
    panes: extraPanes,
    sections: threadsSection,
    rerender: () => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } },
    view: ledgerView,
    act: ledgerAct,
    notify: (text, danger) => { try { (danger ? globalThis.toastr?.error : globalThis.toastr?.success)?.(text, 'Закулисье'); } catch { /* no toasts */ } },
  });
  // «Хроника» (right drawer) and «Записи» (left): the summaries and the memories, tensions and headcanons, with the same actions as the windows.
  const drawerNotify = (text, danger) => { try { (danger ? globalThis.toastr?.error : globalThis.toastr?.success)?.(text, 'Закулисье'); } catch { /* no toasts */ } };
  const drawerRerender = () => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } };
  const stopChroniclePane = registerChroniclePane({
    panes: extraPanes,
    rerender: drawerRerender,
    // what the chronicle costs on the last post: what went to the model, and what the whole of it would take
    get: () => ({ ...callbacks.onChronicleGet({}), tokens: { sent: chronicleTokens, full: chronicleFull ? countTokens(chronicleFull) : 0 } }),
    call: (op, payload) => callbacks[op](payload),
    chatKey: () => SillyTavern.getContext().getCurrentChatId?.() ?? '',
    nextText: nextSceneText,
    openSettings: () => { try { studio?.openSettings('chronicle'); } catch (error) { console.error('[Kulisy] Could not open the settings of the chronicle.', error); } },
    notify: drawerNotify,
    hooks: chronicleHooks,
  });
  const between = betweenPage = createBetween({
    panes: extraPanes,
    rerender: drawerRerender,
    view: () => {
      const library = locationLibrary.get();
      const cards = new Map([...cardsByEntity(state, library)].map(([entityId, card]) => [entityId, card.id]));
      const names = new Map([...cards].map(([entityId, cardId]) => [cardId, state.entities[entityId]?.name]));
      return {
        enabled: Boolean(settings.enabled),
        state,
        tasteSets: settings.tasteSets ?? [],
        worldCards: (() => {
          const bound = chatBoundWorld();
          const taken = new Set(Object.values(state.entities ?? {}).map(entity => entity.name.toLocaleLowerCase('ru-RU')));
          const linked = new Set(cards.values());
          return (library.characters ?? []).filter(card => !card.persona && (!bound || card.worldId === bound) && !linked.has(card.id) && !taken.has(card.name.toLocaleLowerCase('ru-RU')))
            .map(card => card.name).sort((left, right) => left.localeCompare(right, 'ru-RU'));
        })(),
        personaId: state.ui?.personaId || '',
        portraits: (() => { try { return portraitsOf(state); } catch { return {}; } })(),
        present: new Set(presentIds(state)),
        places: (() => { try { return extraPaneHooks.placeNames?.() ?? []; } catch { return []; } })(),
        review: state.ui?.betweenReview ?? null,
        stale: state.ui?.staleReview ?? null,
        recap: recapNow,
        every: reviewEvery(settings.betweenEvery),
        cards,
        bonds: (library.bonds ?? []).filter(bond => !bond.off && bond.cardIds.every(id => names.has(id))).map(bond => ({ id: bond.id, text: bond.text, names: bond.cardIds.map(id => names.get(id)).join(', ') })),
      };
    },
    call: (op, payload) => callbacks[op](payload),
    chatKey: () => SillyTavern.getContext().getCurrentChatId?.() ?? '',
    openStudio: () => openStudioTab('headcanons'),
    notify: drawerNotify,
  });
  extraPaneHooks.plaque = () => { between.renderPlaque(); maybeReview(); };
  const stopRecordsPane = () => between.dispose();

  // Tags (shared/tag-hub.js): how each kind of card is read and written.
  const shelfTags = (list, update, group) => ({
    group,
    cards: () => locationLibrary.get()[list] ?? [],
    write: changes => { locationLibrary.set(changes.reduce((library, change) => update(library, change.id, { tags: change.tags }), locationLibrary.get())); notify(); },
  });
  const wardrobeTagged = (list, update, group) => ({
    group,
    cards: () => wardrobeStore.get()[list] ?? [],
    write: changes => { wardrobeStore.set(changes.reduce((wardrobe, change) => update(wardrobe, change.id, { tags: change.tags }), wardrobeStore.get())); notify(); },
  });
  configureTags({
    entry: {
      group: entry => entry.type,
      cards: () => {
        if (encyclopedia.status === 'idle') encyclopedia.load();
        return encyclopedia.data?.entries ?? [];
      },
      write: changes => { encyclopedia.apply(data => changes.reduce((next, change) => updateEntry(next, change.id, { tags: change.tags }), data)); notify(); },
    },
    character: shelfTags('characters', updateLibraryCharacter, card => (card.persona ? 'persona' : 'character')),
    location: shelfTags('locations', updateLocation),
    item: shelfTags('items', updateLibraryItem),
    wardrobe: wardrobeTagged('cards', updateCard, card => card.category),
    look: wardrobeTagged('looks', updateLook),
    song: {
      cards: () => normalizeSongs(settings.songLibrary).songs,
      write: changes => saveSongs(library => changes.reduce((next, change) => updateSong(next, change.id, { tags: change.tags }), library)),
    },
    media: {
      cards: () => normalizeMedia(settings.mediaLibrary).items,
      write: changes => saveMedia(library => changes.reduce((next, change) => updateMediaItem(next, change.id, { tags: change.tags }), library)),
    },
  }, {
    read: () => settings.tagLists ?? {},
    write: next => { settings.tagLists = next; context.saveSettingsDebounced(); },
  });
  // The clothes' room of the drawer: two tabs of the rail (the persona's and the heroes'), the same wardrobe and wearing as the page «Мир → Гардероб».
  const stopWardrobeRooms = registerWardrobeRooms({
    panes: extraPanes,
    rerender: () => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } },
    getState: () => state,
    wardrobe: () => wardrobeStore.get(),
    persona: () => {
      const id = state.ui?.personaId || '';
      return id && state.entities[id] ? { id, name: state.entities[id].name } : null;
    },
    heroes: () => {
      const personaId = state.ui?.personaId || '';
      const here = new Set(presentIds(state));
      return Object.values(state.entities)
        .filter(entity => entity.id !== personaId && !isDead(state, entity.id))
        .map(entity => ({ id: entity.id, name: entity.name, here: here.has(entity.id) }))
        .sort((left, right) => Number(right.here) - Number(left.here) || left.name.localeCompare(right.name, 'ru'));
    },
    // A double tap on a piece in the drawer opens the card of that piece in the big wardrobe window.
    openPiece: cardId => {
      try {
        wardrobeFocus.pieceId = cardId;
        openStudioTab('wardrobe');
      } catch (error) { console.error('[Kulisy] The card of the piece did not open.', error); }
    },
    // «Шкаф» in the drawer opens the big wardrobe window on this character's closet.
    openCloset: entityId => {
      try {
        wardrobeFocus.closets = true;
        wardrobeFocus.cardId = cardOfEntity().get(entityId) ?? '';
        openStudioTab('wardrobe');
      } catch (error) { console.error('[Kulisy] The closet window did not open.', error); }
    },
    // The closet of the card the person has: the wardrobe pieces chosen there, and the pieces of the outfits chosen there.
    closetOf: id => {
      const library = locationLibrary.get();
      const cardId = cardOfEntity().get(id);
      const card = cardId ? (library.characters ?? []).find(item => item.id === cardId) : null;
      const lookIds = card?.closet?.lookIds ?? [];
      const looks = wardrobeStore.get().looks.filter(look => lookIds.includes(look.id));
      return { hasCard: Boolean(card), cardIds: [...new Set([...(card?.closet?.cardIds ?? []), ...looks.flatMap(look => look.cardIds)])], lookIds };
    },
    fixedOf: id => fixedNow()[id] ?? [],
    // The lock of the closet, straight from the drawer: the piece stays on (on) or may be taken off again.
    lock: async ({ entityId, cardId, on }) => {
      const library = locationLibrary.get();
      const owner = cardOfEntity().get(entityId);
      const card = owner ? (library.characters ?? []).find(item => item.id === owner) : null;
      if (!card) throw new Error('У героя нет карточки в библиотеке: замок хранится в её шкафу.');
      const closet = card.closet ?? {};
      const list = (items, id, add) => { const rest = (items ?? []).filter(item => item !== id); return add ? [...rest, id] : rest; };
      const changes = { closet: {
        cardIds: on ? list(closet.cardIds, cardId, true) : [...(closet.cardIds ?? [])],
        lookIds: [...(closet.lookIds ?? [])],
        ownIds: [...(closet.ownIds ?? [])],
        fixedIds: list(closet.fixedIds, cardId, on),
      } };
      await libraryCallbacks.onLibraryUpdateCharacter({ cardId: owner, changes });
    },
    wear: payload => wardrobeCallbacks.onWear(payload),
    takeOff: payload => wardrobeCallbacks.onTakeOff(payload),
    notify: (text, isError = false) => (isError ? globalThis.toastr?.error?.(text, 'Закулисье') : globalThis.toastr?.success?.(text, 'Закулисье')),
  });
  // a closet saved in a card shows in the drawer at once
  libraryListeners.add(() => queueMicrotask(() => { try { extraPaneHooks.rerender?.(); } catch { /* the drawer is not drawn yet */ } }));
  // Several changes follow one reply (the analysis, the chronicle, the redraw of the messages): the strip is built once for the burst.
  let overlayTimer = 0;
  refreshChatOverlay = () => {
    if (overlayTimer) return;
    overlayTimer = setTimeout(() => {
      overlayTimer = 0;
      try {
        const view = timed('шторка: сбор данных', overlayView, 100);
        timed('шторка: отрисовка', () => chatOverlay.render(view), 100);
      } catch (error) { console.error('[Kulisy] Chat overlay redraw failed.', error); }
    }, 60);
  };
  for (const type of [events.CHARACTER_MESSAGE_RENDERED, events.MORE_MESSAGES_LOADED, events.CHAT_CHANGED, events.MESSAGE_SWIPED, events.MESSAGE_UPDATED, events.MESSAGE_DELETED]) {
    // After ST has drawn the messages: the notes attach to their blocks.
    if (type) listen(type, () => setTimeout(refreshChatOverlay, 0));
  }
  for (const type of [events.CHARACTER_MESSAGE_RENDERED, events.MORE_MESSAGES_LOADED, events.CHAT_CHANGED]) {
    if (type) listen(type, () => messageButtons.refresh());
  }

  mountShell();
  // persona faces of the chat follow the cards: a card or the persona may have changed
  for (const type of [events.CHAT_CHANGED, events.PERSONA_CHANGED, events.SETTINGS_UPDATED]) {
    if (type) listen(type, refreshPictures);
  }
  const stopLongTasks = watchLongTasks();
  try { watchSpaces(globalThis.document?.getElementById?.('chat')); }
  catch (error) { logEvent('warn', 'Пробелы в чате не подправляются', error); }
  // a persona removed in the tavern: its card and the rest go too, after a question
  listen(events.PERSONA_DELETED, data => {
    const avatar = data?.avatarId;
    if (!avatar || !settings.enabled || cardWipe.isLeaving(avatar)) return;
    const ids = (locationLibrary.get().characters ?? []).filter(card => card.persona && card.avatar === avatar).map(card => card.id);
    // after the tavern closes its own question
    if (ids.length) setTimeout(() => { Promise.resolve(libraryCallbacks.onWorldCardsRemove({ cardIds: ids, tavernGone: true })).then(notify).catch(error => logEvent('warn', 'Карточка удалённой персоны не стёрлась', error)); }, 300);
  });
  let adoptTimer = 0;
  // a little later: the one who made the persona may be tying a card to it right now
  listen(events.PERSONA_CREATED, () => { clearTimeout(adoptTimer); adoptTimer = setTimeout(adoptTavernPersonas, 5000); adoptTimer?.unref?.(); });
  const firstLook = setTimeout(() => { adoptTavernPersonas(); lookAtArchive(); }, 20000);
  firstLook?.unref?.();
  const archiveTimer = setInterval(lookAtArchive, 10 * 60000);
  archiveTimer?.unref?.();
  listeners.push(() => { clearTimeout(adoptTimer); clearTimeout(firstLook); clearInterval(archiveTimer); });
  // One button per window of the top bar; pressing the open one closes it, another one switches the window.
  // Each window of the top bar is a floating window of its own (the default on a computer): opening another one does not close this one,
  // every window keeps its own place, size and page. They are made when first asked for.
  const floats = new Map();
  const phoneNow = () => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 760px)').matches;
  function floatMode() {
    return !phoneNow();
  }
  const makeFloat = windowId => {
    const shown = [...floats.values()].length;
    const saved = settings.studioWins?.[windowId];
    const win = saved && typeof saved === 'object' ? saved : { left: 70 + shown * 34, top: 60 + shown * 30, width: 1180, height: 760 };
    const float = createRelationshipStudio({
      store, callbacks, open: false, encyclopedia, help: helpStore, directionPresets,
      layout: { tab: WINDOWS.find(item => item.id === windowId)?.tabs?.[0] ?? 'overview', win },
      onLayoutChange(value) {
        // only the place and the size are remembered, per window; the last page of the main window are not touched
        const next = normalizeLayout(value);
        if (!next.win) return;
        const old = settings.studioWins?.[windowId];
        if (old && ['left', 'top', 'width', 'height'].every(key => old[key] === next.win[key])) return;
        settings.studioWins = { ...(settings.studioWins ?? {}), [windowId]: next.win };
        context.saveSettingsDebounced();
      },
      onMoved: (page, extra) => (controller?.personaBridge?.openSettingsPage ? controller.personaBridge.openSettingsPage(page, extra) : false),
      onOpenTab: tab => openStudioTab(tab),
      onOpenPersonas: avatar => controller?.personaBridge?.openPersona?.(avatar),
    onNativePersonas: () => controller?.personaBridge?.personaWindow?.native?.(),
    });
    for (const type of ['open', 'close', 'scope']) float.element.addEventListener(`kulisy-studio:${type}`, () => syncTopBar());
    return float;
  };
  const openFloats = () => [...floats.values()].filter(item => item.isOpen());
  function closeFloats() { for (const item of floats.values()) item.close(); }
  /** A press on a button of the top bar: a floating window of its own on a computer, one window at a time on a phone. */
  function pressWindowButton(windowId, tabId = '', { toggle = true } = {}) {
    // «Справочник» is a window of its own that stays open beside the others
    const helpWindow = windowId === 'help' ? controller?.personaBridge?.helpWindow : null;
    if (helpWindow) { if (toggle) helpWindow.toggle(); else helpWindow.open(); return; }
    if (floatMode()) {
      const showing = [studio, ...floats.values()].find(item => item.isOpen() && item.scopeId() === windowId);
      if (showing) { if (toggle) showing.close(); else showing.showWindow(windowId, tabId); return; }
      if (!floats.has(windowId)) floats.set(windowId, makeFloat(windowId));
      floats.get(windowId).showWindow(windowId, tabId);
      return;
    }
    closeFloats();
    if (toggle && studio.isOpen() && studio.scopeId() === windowId) studio.close(); else studio.showWindow(windowId, tabId);
  }
  const topBar = mountWindowButtons(WINDOWS, { onOpen: windowId => pressWindowButton(windowId) });
  applyBarSide(settings.barSide);
  // The pinned sections of the encyclopedia stand among the buttons: each opens its section in the world of the open chat.
  function syncPins() {
    topBar.setPins(pinButtons(encyclopedia.pins()), pin => {
      encyclopedia.requestPlace(pin);
      pressWindowButton('encyclopedia', 'encyclopedia', { toggle: false });
      encyclopedia.refresh(); // the window was open already
    });
  }
  syncPins();
  // The Studio can also open from the extensions menu: keep the icons in step.
  const syncTopBar = () => topBar.setOpen([...(studio.isOpen() ? [studio.scopeId()] : []), ...openFloats().map(item => item.scopeId()), ...(controller?.personaBridge?.helpWindow?.isOpen ? ['help'] : [])]);
  studio.element.addEventListener('kulisy-studio:scope', syncTopBar);
  studio.element.addEventListener('kulisy-studio:open', syncTopBar);
  studio.element.addEventListener('kulisy-studio:close', syncTopBar);
  movePersonaCardsToLibrary();
  movePersonaPrivateToCards();
  moveItemsToWardrobe();
  cleanUnseenDescriptions();
  addBontenSections();
  answerOldBonds();
  tidyAliasesOnce();
  refreshPrompt();
  notify();

  controller = {
    open: () => studio.open(),
    analyzeCurrent: () => runManualCheck(lastBotMessageIndex()),
    getState: () => structuredClone(state),
    destroy() {
      listeners.splice(0).forEach(remove => remove());
      tokenMeter.remove();
      window.removeEventListener('pagehide', flushEncyclopedia);
      flushEncyclopedia();
      stopConsoleWatch();
      messageButtons.unmount();
      quoteChip.unmount();
      phoneWindow.unmount();
      clearTimeout(phoneReadTimer);
      selectionChip.unmount();
      shortageBanner.unmount();
      autoHint.unmount();
      clearTimeout(overlayTimer);
      stopWardrobeRooms();
      stopPlacesPane();
      stopPictureFit?.(); stopLedgerPanes?.(); stopChroniclePane?.(); stopRecordsPane?.(); stopJourneyPane();
      chatOverlay.unmount();
      unmountShell();
      topBar.unmount();
      applyBarSide('top');
      stopLongTasks();
      for (const item of floats.values()) item.destroy();
      studio.destroy();
      mediaDock.destroy();
      mediaSection.render = null;
      mediaSection.suggest = null;
      clearRelationshipPrompt(SillyTavern.getContext());
      delete globalThis.kulisyInterceptor;
      delete globalThis.Kulisy;
      controller = null;
    },
  };
  globalThis.Kulisy = controller;
  // What the persona window (the former Pudrenitsa) needs from Kulisy: the card of a persona, made on demand, and its editor to embed.
  controller.personaBridge = {
    /** How many chat messages the chronicle keeps from the model right now (the same rule as the interceptor): the counter in the chat menu shows it. */
    chronicleHidden() {
      try {
        const config = chronicleConfig(settings.chronicle);
        if (!settings.enabled || !config.enabled || !config.hideSummarized) return 0;
        const chat = SillyTavern.getContext().chat ?? [];
        return summarizedMarks(chat, normalizeChronicle(state.ui?.chronicle)).filter(mark => !chat[mark.messageIndex]?.is_system).length;
      } catch { return 0; }
    },
    // страницы шторки от Закулисья («Повторы», «Нити», «Эмоции», «График»)
    panes: extraPanes,
    paneHooks: extraPaneHooks,
    cardIdFor: avatar => (locationLibrary.get().characters ?? []).find(card => card.persona && card.avatar === avatar)?.id ?? '',
    /** The persona window asks to be told when the library changes. Returns the way to stop. */
    subscribe(listener) { libraryListeners.add(listener); return () => libraryListeners.delete(listener); },
    /** The address of the picture of the persona's card (its own portrait), or '' when the card has none. */
    cardImageFor: avatar => { const image = (locationLibrary.get().characters ?? []).find(card => card.persona && card.avatar === avatar)?.image; return image ? imageUrl(image) : ''; },
    /** The card's picture becomes the persona's avatar in SillyTavern (for a card whose picture was set before they were tied together). */
    async pushCardImage(avatar) {
      const image = (locationLibrary.get().characters ?? []).find(card => card.persona && card.avatar === avatar)?.image;
      if (!image) throw new Error('У карточки персоны нет своей картинки.');
      const response = await fetch(imageUrl(image));
      if (!response.ok) throw new Error('Картинка карточки не читается.');
      const blob = await response.blob();
      await personaApi.setImage(avatar, await fileToDataUrl(new File([blob], 'persona', { type: blob.type || 'image/png' })));
      notify();
    },
    worldPersonas: () => worldPersonas(),
    openEncyclopedia: () => openStudioTab('encyclopedia'),
    /** The personas of the encyclopedia, in the world of the open chat (as the pinned button of the top bar does). */
    openWorldPersonas() {
      encyclopedia.requestPlace({ group: 'cards', type: 'personas' });
      pressWindowButton('encyclopedia', 'encyclopedia', { toggle: false });
      encyclopedia.refresh(); // the window was open already
    },
    /** The card of that persona in the encyclopedia (made if she has none); without an avatar, the personas of the world. */
    openPersona(avatar) {
      const name = avatar ? SillyTavern.getContext().powerUserSettings?.personas?.[avatar] : '';
      const cardId = avatar ? (this.cardIdFor(avatar) || (name ? this.ensureCard({ avatar, name }) : '')) : '';
      if (!cardId) { this.openWorldPersonas(); return; }
      encyclopedia.requestPlace({ group: 'cards', type: 'personas', cardId });
      pressWindowButton('encyclopedia', 'encyclopedia', { toggle: false });
      encyclopedia.refresh();
    },
    ensureCard({ avatar, name }) {
      const have = (locationLibrary.get().characters ?? []).find(card => card.persona && card.avatar === avatar);
      if (have) return have.id;
      const added = addLibraryCharacter(locationLibrary.get(), { name: String(name || 'Персона'), persona: true, avatar });
      locationLibrary.set(added.library);
      notify();
      return added.character.id;
    },
    /** src/pud/ui/personas.js puts here the opener of the tavern's own panel of personas. */
    personaWindow: { native: null },
    /** The help window (src/pud/ui/help-window.js) puts itself here; it tells the top bar when it opens or closes. */
    onHelpToggle: () => syncTopBar(),
    /** The assistant: the messenger and its settings (src/pud/ui/messenger.js, assistants.js) talk to Kulisy only through this. */
    assistant: {
      world: siestaWorld,
      view: () => assistantView(),
      subscribe(listener) { assistantListeners.add(listener); return () => assistantListeners.delete(listener); },
      send: text => callbacks.onGmSend({ text }),
      retry: () => callbacks.onGmRetry(),
      answer: answer => callbacks.onGmProposal({ answer }),
      conclusion: payload => callbacks.onGmConclusion(payload),
      clear: () => callbacks.onGmClear(),
      saveSettings: patch => callbacks.onGmSettings(patch),
      prompter: payload => prompterReply(payload),
    },
    /** What the theme and graph modules read (src/pud/ui/mood-theme.js, relgraph.js): the scene as plain numbers and names. */
    scene: {
      read() {
        const weather = currentWeather();
        return {
          heat: state.world?.heat?.value ?? 0,
          mode: state.world?.clock?.mode ?? 'calm',
          time: state.world?.clock?.time ?? '',
          location: state.knowledge?.scene?.location ?? '',
          weather: weather ? { kind: weather.kind, temp: weather.temp } : null,
          cast: presentIds(state).filter(id => id !== state.ui?.personaId).map(id => state.entities?.[id]?.name).filter(Boolean),
        };
      },
      subscribe(listener) { sceneListeners.add(listener); return () => sceneListeners.delete(listener); },
      lines: () => relationLines(state),
      /** The lines the drawer's pair overview does not show (this chat); the same list as the eye in «Обзор пар». */
      hidden: () => [...(state.ui?.hiddenRelationshipIds ?? [])],
      setHidden: (lineId, hide) => callbacks.onToggleLineHidden({ relationshipId: lineId, hidden: Boolean(hide) }),
      scales: () => scaleList(state).map(item => ({ ...item, icon: studioIcon(STUDIO_ICON_NAMES.includes(`m-${item.id}`) ? `m-${item.id}` : 'letter').outerHTML })),
      series: (lineId, scaleId) => scaleSeries(state, lineId, scaleId),
      overview: (scaleIds, window) => relationOverview(state, scaleIds, window),
      shifts: limit => recentShifts(state, limit),
    },
    /** The context a purpose (analysis, translation...) is routed through: the auxiliary model when it is on for it, else the chat's own. */
    routedContext: purpose => routedContext(SillyTavern.getContext(), settings, purpose),
    /** Who does the work of a purpose now, in words: «вспомогательная модель: …» or «основная модель чата». */
    whoDoes: purpose => whoDoesPurpose(purpose),
    /** One page of the Studio (a settings section, the history...) inside the settings window of the tavern; drawn only while `isVisible()`. */
    createPage: (container, spec, isVisible) => createRelationshipStudio({
      store, callbacks, open: false, container, embedPage: spec, isVisible, directionPresets, layout: settings.studio, help: helpStore, encyclopedia,
      // the links of the help lead to the pages of the extension and to the settings window
      onOpenTab: tab => openStudioTab(tab),
      onOpenWindow: windowId => pressWindowButton(windowId, '', { toggle: false }),
      // a button of the top bar that opens a window of its own (Персоны, Расширения): pressed only if its window is not open yet
      onOpenButton: buttonId => {
        // «Персоны» have no window of their own: they are in the encyclopedia
        if (buttonId === 'pud-persona-button') { controller.personaBridge.openWorldPersonas(); return true; }
        const icon = document.getElementById(buttonId)?.firstElementChild;
        if (!icon) return false;
        if (!icon.classList.contains('pud-open')) icon.click();
        return true;
      },
      onMoved: (page, extra) => (controller?.personaBridge?.openSettingsPage ? controller.personaBridge.openSettingsPage(page, extra) : false),
    }),
    createEditor: (container, { onGear } = {}) => createRelationshipStudio({
      store, callbacks, open: false, container, embedCard: true, onGear, directionPresets, layout: settings.studio,
      // The «Шкаф» of the persona's card: the big wardrobe window on that card's closet (the card id is in wardrobeFocus already).
      onCloset: () => { try { openStudioTab('wardrobe'); } catch (error) { console.error('[Kulisy] The closet window did not open.', error); } },
    }),
  };
  /**
   * «Продолжить»: a reply that stops mid-sentence loses that sentence in the request (the prompt's copy only: SillyTavern
   * glues the answer to that copy), so the model goes on from a finished one and no word is torn in two.
   */
  function prepareContinue(chat, type) {
    continueSeam = null;
    if (!settings.enabled || type !== 'continue') return;
    try {
      const last = chat?.at?.(-1);
      if (!last || last.is_user || typeof last.mes !== 'string') return;
      const clean = cleanContinueEnd(last.mes);
      if (clean) {
        last.mes = clean.text;
        consoleLog.add('event', `Продолжить: недописанный хвост «${clean.cut.slice(0, 60)}» модель напишет заново`);
      }
      continueSeam = { tail: seamTail(last.mes) };
    } catch (error) { console.error('[Kulisy] The continuation was not prepared.', error); }
  }

  /** Whether the coming reply is a story with its own frame of length (a continuation counts what is written). */
  function prepareStory(type) {
    storyTurn = null;
    const asked = storyAsked;
    storyAsked = null;
    if (!settings.enabled || type === 'impersonate') return;
    if (type !== 'continue') storyStopped = false;
    const cue = activeCues(directionState()).find(item => item.kind === 'story' && item.length);
    const chat = SillyTavern.getContext().chat ?? [];
    const written = type === 'continue' ? chat.at(-1) : null;
    const note = written?.extra?.[STORY_EXTRA];
    // a continuation belongs to a story only when the reply it continues is one
    const length = asked && asked.index === chat.length - 1 ? asked.length : type === 'continue' ? (note ? { min: note.min, max: note.max } : null) : cue?.length;
    if (!length) return;
    storyTurn = { length, continued: type === 'continue', have: written ? storyChars(written.mes) : null };
  }

  // manifest.json → generate_interceptor: runs before SillyTavern assembles the prompt,
  // so headcanons are picked for the scene that is about to be written.
  globalThis.kulisyInterceptor = async (chat, contextSize, abort, type) => {
    if (type === 'quiet' || !controller) return;
    // «Без моего поста»: what she had typed goes back into the field.
    giveDraftBack();
    // Stage cues: a new turn burns the last one's and puts the armed ones in force.
    try {
      const started = startGeneration(directionState(), type, { replyCount: replyCountOf(SillyTavern.getContext().chat), globalPins: normalizeNoteLibrary(settings.narratorPins), nowAbs: planClockNow() });
      if (started.changed) await saveDirection(started.direction);
      if (started.firedPlans?.length) globalThis.toastr?.info?.(`🗓 Пришло время запланированного: ${started.firedPlans.map(plan => plan.text || 'событие на выбор рассказчика').join('; ').slice(0, 160)}`, 'Закулисье');
    } catch (error) { console.error('[Kulisy] Stage cues were not updated.', error); }
    prepareStory(type);
    prepareContinue(chat, type);
    redoingLast = type === 'swipe' || type === 'regenerate';
    lengthPending = Boolean(lengthPick) && type !== 'impersonate';
    await prepareHeadcanons(chat);
    refreshPrompt();
    recordSent(type);
    // Summarized messages leave SillyTavern's prompt copy; the chronicle block stands in for them.
    const chronicleSettings = chronicleConfig(settings.chronicle);
    if (settings.enabled && chronicleSettings.enabled && chronicleSettings.hideSummarized) {
      try { hideSummarized(chat, normalizeChronicle(state.ui?.chronicle)); }
      catch (error) { console.error('[Kulisy] Hiding summarized messages failed.', error); }
    }
  };
  return controller;
}

/** Одно расширение: сначала Кулисы, потом модули бывшей Пудреницы (src/pud). Ошибка одной части не роняет другую. */
export async function init() {
  const kulisy = await initKulisy();
  try { await initPudrenitsa({ bridge: kulisy?.personaBridge ?? null }); } catch (error) { console.error('[Закулисье] Модули бывшей Пудреницы не запустились.', error); }
  return kulisy;
}

export function getController() {
  return controller;
}
