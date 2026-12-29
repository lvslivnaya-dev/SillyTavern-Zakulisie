import { BUDGET_DEFAULT, budgetFromOld } from '../core/budget.js';
export const MODULE_ID = 'kulisy';
const LEGACY_MODULE_ID = 'relationshipEngine';
export const METADATA_KEY = 'kulisy.v1';
/** Relationship Engine's chat key: read once as a starting point, never written. */
export const LEGACY_METADATA_KEY = 'relationshipEngine.v1';
export const PROMPT_KEY = 'kulisy-runtime';
/** The "who knows what" block has its own key: separate from feelings, separately switchable. */
export const KNOWLEDGE_PROMPT_KEY = 'kulisy-knowledge';
/** The chronicle (story so far) goes before the chat history, with its own key. */
export const CHRONICLE_PROMPT_KEY = 'kulisy-chronicle';
/** The scene block (time, place, clothes, things), next to the knowledge block. */
export const SCENE_PROMPT_KEY = 'kulisy-scene';
/** The last block of the request, after the player's post: «who stands where, what is in the hands» (turn-extras.js buildContinuityBlock). */
export const CONTINUITY_PROMPT_KEY = 'kulisy-continuity';
/** Shown on the strip: which code the page really runs (a stale browser cache is the first thing to rule out). */
export const KULISY_BUILD = '0.2.0';
/** Extension prompt key of the story calendar (today's events, what is coming). */
export const CALENDAR_PROMPT_KEY = 'kulisy-calendar';
/** The user's stage directions («пнуть» a character) for the coming reply only. */
export const DIRECTION_PROMPT_KEY = 'kulisy-direction';
/** What happened between the characters («Между ними · Было»): the canon the reply must not contradict, read last. */
export const PAST_PROMPT_KEY = 'kulisy-past';
/** Spelling and case forms of names (the name library), next to the scene block. */
export const NAMES_PROMPT_KEY = 'kulisy-names';
export const BIRTHDAYS_PROMPT_KEY = 'kulisy-birthdays';
/** Open quests (core/quests.js): threads of the story that are in play. */
export const QUESTS_PROMPT_KEY = 'kulisy-quests';
/** What the author agreed with the assistant (core/gm-assistant.js). */
export const GM_PROMPT_KEY = 'kulisy-gm';
/** The assistant's talk lives in the chat's own metadata, away from the game chat. */
export const GM_METADATA_KEY = 'kulisy.gm.v1';
/** Sheets of the library character cards attached to the chat's characters (card-prompt.js). */
export const CARDS_PROMPT_KEY = 'kulisy-cards';
/** The correspondence typed in the phone window, and how to write it (core/phone.js). */
export const PHONE_PROMPT_KEY = 'kulisy-phone';
/** Songs of the library that are playing, sung or quoted in the scene (core/song-library.js). */
export const SONGS_PROMPT_KEY = 'kulisy-songs';
/** What shows of the persona and the records about her (core/persona-card.js). */
export const PERSONA_PROMPT_KEY = 'kulisy-persona';
/** Records between characters of the library that fit the scene (core/bond-records.js). */
export const BONDS_PROMPT_KEY = 'kulisy-bonds';
/** What the encyclopedia of worlds sends for the scene (core/worlds-prompt.js). */
export const ENCYCLOPEDIA_PROMPT_KEY = 'kulisy-encyclopedia';

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  autoAnalyze: false,
  // The hint above the chat that says so (integration/auto-hint.js) has been answered: it does not come back.
  autoHintSeen: false,
  // Under the last reply: how long it took; what the chronicler wrote down from it.
  showSpeed: true,
  showTurnChanges: true,
  // A hero brings something up by themselves: the plaque under a reply, not more often than once in so many (0 = never).
  initiativeEvery: 5,
  // How uploaded pictures sit in their cards (shared/picture-fit.js): { address: { x, y, z, whole } }.
  pictureFit: {},
  // What the story remembers (core/ledger.js): which kinds the chronicler writes, how rarely rumours are born and surface.
  ledger: { deals: true, echoes: true, rumors: true, firsts: true, rumorEvery: 8 },
  injectPrompt: true,
  confirmLargeChanges: true,
  largeChangeThreshold: 12,
  linkedScales: true,
  autoCharacterLines: true,
  confirmPersonaLines: true,
  sendMemories: true,
  sendTensions: true,
  sendFactors: true,
  sendHeadcanons: true,
  // Records between characters (core/bond-records.js): sent to the narrator. They are moved into the library only by the button.
  sendBonds: true,
  sendBirthdays: true,
  autoHeadcanons: true,
  headcanonLimit: 8,
  // Long sessions: a «rhythm» plaque after N replies in one place, and «В прошлый раз» after a pause of N hours (0 = off).
  rhythmEvery: 30,
  recapHours: 6,
  // One volume for everything that is added to a request, in tokens (core/budget.js). The separate limits in
  // characters below are kept only so that an older version still finds them.
  promptBudget: BUDGET_DEFAULT,
  maxPromptCharacters: 4000,
  analysisMaxCharacters: 40000,
  // The chronicler (knowledge-analysis.js): who is present, what happens, who learns what.
  trackKnowledge: true,
  // The scene chronicler (world-analysis.js): story time, places, clothes, things.
  trackWorld: true,
  // Send the narrator the scene block (world-prompt.js) and how big it may be.
  sendScene: true,
  sendContinuity: false,
  // Send the narrator the story calendar: the date, today's events and what is coming.
  sendCalendar: true,
  // A new chat gets a date and a time of the story drawn at random (they can be changed by hand).
  randomStart: true,
  // The phone (core/phone.js): ask the narrator to write correspondence in the phone's form; who answers in the window.
  phone: { format: true, profileId: '', every: 6 },
  // «Спросить у энциклопедии»: the winged eye over the page; may it tell the secrets of the world.
  // home — where the branch of the eye stands ({ x, y } as parts of the page); sense — which embeddings it searches with:
  // 'shared' (as in «Смысловой поиск»), 'local' (a browser model of its own), 'off' (by words only).
  askWorld: { on: false, secrets: false, perched: false, home: null, sense: 'shared', senseModel: 'Xenova/multilingual-e5-small' },
  // A model of its own for the questions to the encyclopedia: off = as the auxiliary API says, main = the chat's own, profile, custom.
  askModel: { mode: 'off', profileId: '', url: '', key: '', model: '', maxTokens: 6000, noThinking: false },
  // «Кто где» as a request of its own (a cheap model): off = the main analysis tells it, main = the chat's model, profile, custom.
  // «Углубить характер»: off = as the writing of cards, main = the chat's model, profile, custom.
  deepModel: { mode: 'off', profileId: '', url: '', key: '', model: '', maxTokens: 6000, noThinking: false },
  whereModel: { mode: 'off', profileId: '', url: '', key: '', model: '', maxTokens: 2000, noThinking: true },
  // «Сверка с карточкой»: the reply against the cards of those on stage, a request of its own. off = not checked; every = every N-th reply.
  sendQuests: true,
  // Library character cards (card-prompt.js): send their sections.
  sendCards: true,
  cardsPromptCharacters: 12000,
  // Weather line in the scene block (core/weather.js).
  sendWeather: true,
  /** Warnings about really bad weather go to the model and pop up for the person. */
  weatherAlerts: true,
  // Calendar templates, shared by all chats (core/calendar.js toTemplate).
  calendarTemplates: [],
  // The name library (core/name-library.js): spellings and declensions, shared by all chats.
  // Climates made by the model or by hand (core/weather.js), shared by all chats; the ready ones are in the code.
  weatherClimates: [],
  // The user's own calendars (core/calendar-system.js): shared by all chats; a chat keeps its own copy of the one it uses.
  calendarSystems: [],
  // The intimacy dice (core/intimacy-dice.js): groups, hidden and own options, the last rolls. Shared by all chats.
  intimacyDice: { avoidRepeat: true, groups: {}, history: [] },
  nameLibrary: { version: 1, enabled: true, entries: [] },
  // The switch «send the persona» (core/persona-card.js): shared by all chats.
  personaCards: { version: 1, enabled: true, cards: [] },
  // The English nicknames of the cards were taken off once (they only confused the names).
  aliasesTidied: false,
  // The song library (core/song-library.js): mood, sound and words of songs, shared by all chats.
  songLibrary: { version: 1, enabled: true, folders: [], songs: [] },
  mediaLibrary: { version: 1, items: [] },
  scenePromptCharacters: 1500,
  // How much of each wardrobe card's description, and of all a character wears, goes into the scene.
  looksCardCharacters: 300,
  looksCharacterCharacters: 1200,
  // Weak models can stumble over one big JSON: then the chroniclers get its own request.
  knowledgeSeparateRequest: false,
  // How many not-yet-known events the chronicler is shown per reply.
  knowledgeCandidates: 15,
  // Send the model who is present, who does not know what, who has not met whom.
  sendKnowledge: true,
  knowledgePromptCharacters: 2000,
  // The encyclopedia of worlds (core/worlds-prompt.js): send it at all, the token budget of the block, how many last posts count as «mentioned» and as «named».
  encyclopedia: { send: true, tokens: 2500, recent: 8, named: 3 },
  // The people of the worlds (location-library.js) are not kept here: they live in the encyclopedia's file (worlds-store.js).
  // A key that is still here is the old copy of an earlier version; index.js moves it into the file once.
  // When the old «Локации» were copied into the encyclopedia (worlds-migrate.js); '' = not yet. The old library itself stays as it was.
  worldsMigrated: '',
  // Ordinary things nobody mentioned in this many messages go into the shade (item-tidy.js); 0 = never.
  itemsDormantAfter: 40,
  // Wardrobe cards and looks (core/wardrobe.js), kept across chats; pictures are files on the server.
  wardrobe: { version: 1, cards: [], looks: [] },
  // Where new pictures go: 'server' (user/images) or 'folder' (a folder on the computer, via the server plugin kulisy-images).
  imageStorage: 'server',
  // Which model describes wardrobe pictures (vision.js): main | profile | custom.
  wardrobeVision: { mode: 'main', profileId: '', url: '', key: '', model: '', maxTokens: 700 },
  // The chronicle (chronicle.js): summaries of scenes, chapters, arcs. Off until switched on.
  chronicle: {
    enabled: false,
    preset: 'balanced',
    sceneEvery: 15,
    chapterOf: 4,
    arcOf: 4,
    keepRecent: 20,
    hideSummarized: true,
    // sized for summaries that grow with their scene; 6000 left a long story only its newest scenes
    maxPromptCharacters: 20000,
  },
  // The assistant of the author: who it is (a ready one or its own), pictures, the API it answers through, the prompt (empty = the built-in one); what was agreed is sent unless switched off.
  gm: { assistant: 'rosita', customs: [], avatars: {}, profileId: '', prompt: '' },
  sendGm: true,
  // The scene rail (the drawer at the wall of the browser): 'left' | 'right'.
  // Where the top bar of the tavern stands: 'top' | 'bottom' (under the chat) | 'left' | 'right' (a column at the wall); see integration/bar-position.js.
  barSide: 'top',
  castLook: 'list', // «На сцене» in the drawer: 'list' (names) or 'icons' (big faces, the name on hover)
  // The buttons of the drawer that are switched off (ids from DRAWER_TILES in chat-overlay.js); «Сцена» is always there.
  drawerHidden: [],
  // The reminder above the message box: «set Kulisy up for this chat» (core/setup-guide.js), while a required step is open.
  setupReminder: true,
  // The panel is a drawer: open stays open until its arrow is clicked. silenceAfter: replies
  // without a word from someone on stage before their chip shows 💤 (0 = never).
  // hotkeys: Alt+1…9 kicks the n-th character on stage.
  director: { open: false, silenceAfter: 4, hotkeys: true },
  // «Суфлёр» (lore-gate.js): which sections of a character's card go out, by who is on stage.
  loreGate: { visualEvery: 6, named: 'core', sections: {} },
  // Saved custom cues («пусть приревнует»), shared by all chats.
  directionFavorites: [],
  narratorNotes: [],
  narratorPins: [],
  // Auxiliary model for the extension's own requests (see llm.js). The key of the
  // 'custom' mode is stored here, in SillyTavern's extension settings.
  aux: {
    mode: 'off',
    profileId: '',
    url: '',
    key: '',
    model: '',
    maxTokens: 4096,
    fallbackToMain: false,
    // OpenRouter only: the helper model is asked to answer without thinking (it is slow, and can eat the whole answer).
    noThinking: true,
    purposes: { analysis: true, discovery: true, generation: true, translation: true, cardgen: true },
  },
  // The model for translation into English: ONE for every translation there is (cards, wardrobe, library, lorebook entries).
  // off = the way the other purposes go (the auxiliary model, else the chat's own).
  translate: {
    mode: 'off',
    profileId: '',
    url: '',
    key: '',
    model: '',
    maxTokens: 4096,
  },
  // Semantic choice of headcanons (see embeddings.js); off = pick by mentions.
  embeddings: {
    mode: 'off',
    localModel: 'Xenova/multilingual-e5-small',
    dtype: 'q8',
    format: 'openai',
    url: '',
    key: '',
    model: '',
    threshold: 0,
    // How many records (memories, tensions, the library's) and older chronicle summaries are chosen by meaning; 0 = as many as the budget holds.
    recordsLimit: 6,
    chronicleLimit: 3,
  },
  // The sections of the encyclopedia pinned to the bar of Zakulisie: { group, type } (core/encyclopedia-pins.js).
  encyclopediaPins: [],
  // The window of the Studio: the last tab (its place and size are added when it is moved).
  studio: {
    tab: 'overview',
    // Menu groups folded in the side menu (ids from NAV_GROUPS).
    folded: [],
  },
});

export function getSettings(context) {
  const settingsRoot = context.extensionSettings;
  if (!settingsRoot[MODULE_ID]) {
    // First run: start from Relationship Engine's preferences (aux API, embeddings,
    // limits) when they exist, so moving over needs no re-setup. The engine's own
    // entry is copied, never changed.
    const legacy = settingsRoot[LEGACY_MODULE_ID];
    let start = structuredClone(DEFAULT_SETTINGS);
    if (isPlainObject(legacy)) {
      try { start = structuredClone(legacy); }
      catch (error) { console.warn('[Kulisy] Relationship Engine settings could not be copied.', error); }
    }
    settingsRoot[MODULE_ID] = start;
  }
  const settings = settingsRoot[MODULE_ID];
  // the separate limits became one volume: theirs together, so that nothing that fitted is cut now
  if (settings.promptBudget === undefined) settings.promptBudget = budgetFromOld(settings);
  mergeMissing(settings, DEFAULT_SETTINGS);
  // 2400 was the old built-in limit and was never editable, so it is never a user's choice.
  if (settings.maxPromptCharacters === 2400) settings.maxPromptCharacters = DEFAULT_SETTINGS.maxPromptCharacters;
  // 12000 was the old built-in limit of how much of a reply the chronicler reads, also never editable.
  if (settings.analysisMaxCharacters === 12000) settings.analysisMaxCharacters = DEFAULT_SETTINGS.analysisMaxCharacters;
  // 6000 was the first default of the cards block: one whole questionnaire is about 10 000 characters, so it was never a choice.
  if (settings.cardsPromptCharacters === 6000) settings.cardsPromptCharacters = DEFAULT_SETTINGS.cardsPromptCharacters;
  // 20000 was the highest value allowed until the limit went up to 60000: whoever stood on it was held back by the cap, once they get more room.
  if (settings.cardsPromptCharacters === 20000 && !settings.cardsLimitRaised) { settings.cardsPromptCharacters = 32000; settings.cardsLimitRaised = true; }
  // The look used to go only on entrance and once in N turns, and between those the model drew the characters as in the original work.
  // Whoever still has that first rule gets the new one once; a choice made after that stays.
  // Headcanons became proposals she accepts under a reply (2026-12-07), and are now on for every pair: whoever had them off gets them on once.
  if (!settings.headcanonsForAll) {
    settings.autoHeadcanons = true;
    settings.headcanonsForAll = true;
  }
  if (!settings.lookAlways) {
    if (settings.loreGate?.sections?.visual?.when === 'entrance') settings.loreGate.sections.visual.when = 'always';
    settings.lookAlways = true;
  }
  return settings;
}

export function mergeMissing(target, defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.hasOwn(target, key)) {
      target[key] = structuredClone(value);
    } else if (isPlainObject(value) && isPlainObject(target[key])) {
      mergeMissing(target[key], value);
    }
  }
  return target;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
