/**
 * "Check this reply" button in every message's "…" menu.
 *
 * SillyTavern clones new messages from the #message_template node, so adding the
 * button to the template once covers all future messages; messages that are
 * already on screen get it through refresh(). One delegated click listener
 * serves every button. User messages hide it via style.css.
 */
const BUTTON_CLASS = 'kulisy-check';
const SECRET_CLASS = 'kulisy-secret';
const MOMENT_CLASS = 'kulisy-moment';
const CUT_CLASS = 'kulisy-cut';

function createButton() {
  const node = document.createElement('div');
  node.className = `mes_button ${BUTTON_CLASS} fa-solid fa-heart-pulse`;
  node.title = 'Закулисье: проверить этот ответ (отношения, сцена, кто что узнал, утечки)';
  node.setAttribute('aria-label', node.title);
  return node;
}

function createSecretButton() {
  const node = document.createElement('div');
  node.className = `mes_button ${SECRET_CLASS} fa-solid fa-user-secret`;
  node.title = 'Закулисье: создать секрет из выделенного текста (сначала выдели его в сообщении)';
  node.setAttribute('aria-label', node.title);
  return node;
}

function createMomentButton() {
  const node = document.createElement('div');
  node.className = `mes_button ${MOMENT_CLASS} fa-solid fa-heart`;
  node.title = 'Закулисье: в альбом моментов (сначала выдели в сообщении то, что сохранить)';
  node.setAttribute('aria-label', node.title);
  return node;
}

function createCutButton() {
  const node = document.createElement('div');
  node.className = `mes_button ${CUT_CLASS} fa-solid fa-scissors`;
  node.title = 'Закулисье: конец сцены здесь (хроника вручную — «по #» становится этим сообщением)';
  node.setAttribute('aria-label', node.title);
  return node;
}

function addButtons(root, withSecret, withMoment, withCut = false) {
  if (!root) return;
  for (const container of root.querySelectorAll('.extraMesButtons')) {
    if (!container.querySelector(`.${BUTTON_CLASS}`)) container.prepend(createButton());
    if (withCut && !container.querySelector(`.${CUT_CLASS}`)) container.prepend(createCutButton());
    if (withSecret && !container.querySelector(`.${SECRET_CLASS}`)) container.prepend(createSecretButton());
    if (withMoment && !container.querySelector(`.${MOMENT_CLASS}`)) container.prepend(createMomentButton());
  }
}

export function mountMessageButtons(onCheck, onSecret = null, onMoment = null, onCut = null) {
  const onClick = event => {
    const source = event.target instanceof Element ? event.target : null;
    const target = source?.closest(`.${BUTTON_CLASS}, .${SECRET_CLASS}, .${MOMENT_CLASS}, .${CUT_CLASS}`);
    if (!target) return;
    const index = Number(target.closest('.mes')?.getAttribute('mesid'));
    if (!Number.isInteger(index)) return;
    event.preventDefault();
    event.stopPropagation();
    try { (target.classList.contains(SECRET_CLASS) ? onSecret : target.classList.contains(MOMENT_CLASS) ? onMoment : target.classList.contains(CUT_CLASS) ? onCut : onCheck)?.(index); }
    catch (error) { console.error('[Kulisy] Message button failed.', error); }
  };
  try {
    addButtons(document.getElementById('message_template'), Boolean(onSecret), Boolean(onMoment), Boolean(onCut));
    addButtons(document.getElementById('chat'), Boolean(onSecret), Boolean(onMoment), Boolean(onCut));
  } catch (error) {
    console.error('[Kulisy] Could not add message buttons.', error);
  }
  document.addEventListener('click', onClick, true);
  let queued = false;
  let mounted = true;
  return {
    // Several events follow one message: one pass over the chat per frame, not one per event.
    refresh() {
      if (queued) return;
      queued = true;
      (globalThis.requestAnimationFrame ?? (fn => setTimeout(fn, 16)))(() => {
        queued = false;
        if (!mounted) return;
        try { addButtons(document.getElementById('chat'), Boolean(onSecret), Boolean(onMoment), Boolean(onCut)); }
        catch (error) { console.error('[Kulisy] Could not add message buttons.', error); }
      });
    },
    unmount() {
      mounted = false;
      document.removeEventListener('click', onClick, true);
      for (const node of document.querySelectorAll(`.${BUTTON_CLASS}, .${SECRET_CLASS}, .${MOMENT_CLASS}, .${CUT_CLASS}`)) node.remove();
    },
  };
}
