/**
 * The arrow at the start of a new chat: a small bubble beside the rail tile where something was forgotten («Одежда», «Время»),
 * with the tile itself pulsing. It goes away when she presses the tile (she has seen it), presses ✕, or the thing is set.
 * The bubbles live on the body, so the rail's own clipping does not cut them; all text goes in by textContent.
 */
const CLASS = 'ku-nudge';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/**
 * onOff(id): called once when she has seen or dismissed that pointer.
 * update(items): [{ id, tile, text }] — `tile` is the data-slot of the rail button. An empty list removes everything.
 */
export function mountStartNudge({ onOff } = {}) {
  let current = [];
  const gone = new Set();

  const tileOf = slot => document.querySelector(`.ku-tile[data-slot="${slot}"]`);
  const bubbles = () => [...document.querySelectorAll(`.${CLASS}`)];

  function off(id) {
    if (gone.has(id)) return;
    gone.add(id);
    try { onOff?.(id); } catch (error) { console.warn('[Zakulisie] The nudge could not be dismissed.', error); }
    draw();
  }

  /** Tiles stand close and their bubbles are taller than they are: a bubble that would lie on another one moves under it (over it at the bottom of the screen). */
  function stack(placed) {
    const gap = 6;
    const done = [];
    const meet = (one, two) => one.left < two.left + two.width && two.left < one.left + one.width && one.top < two.top + two.height + gap && two.top < one.top + one.height + gap;
    for (const bubble of [...placed].sort((one, two) => one.top - two.top)) {
      const from = bubble.top;
      for (let hit = done.find(other => meet(bubble, other)); hit; hit = done.find(other => meet(bubble, other))) bubble.top = hit.top + hit.height + gap;
      if (bubble.top + bubble.height > window.innerHeight - 4) {
        bubble.top = from;
        for (let hit = done.find(other => meet(bubble, other)); hit; hit = done.find(other => meet(bubble, other))) bubble.top = hit.top - bubble.height - gap;
      }
      done.push(bubble);
      bubble.element.style.top = `${Math.max(4, bubble.top)}px`;
    }
  }

  function draw() {
    try {
      const wanted = current.filter(item => !gone.has(item.id));
      for (const element of bubbles()) if (!wanted.some(item => item.id === element.dataset.nudge)) element.remove();
      for (const tile of document.querySelectorAll('.ku-tile.ku-nudge-tile')) if (!wanted.some(item => item.tile === tile.dataset.slot)) tile.classList.remove('ku-nudge-tile');
      const placed = [];
      for (const item of wanted) {
        const tile = tileOf(item.tile);
        const box = tile?.getBoundingClientRect();
        let element = bubbles().find(candidate => candidate.dataset.nudge === item.id);
        if (!tile || !box || box.width === 0 || box.height === 0) { element?.remove(); continue; }
        tile.classList.add('ku-nudge-tile');
        if (!element) {
          element = node('div', CLASS);
          element.dataset.nudge = item.id;
          element.setAttribute('role', 'status');
          const arrow = node('span', 'ku-nudge-arrow', '◀');
          arrow.setAttribute('aria-hidden', 'true');
          const text = node('span', 'ku-nudge-text');
          const close = node('button', 'ku-nudge-close', '✕');
          close.type = 'button';
          close.title = 'Не напоминать в этом чате';
          close.setAttribute('aria-label', 'Не напоминать в этом чате');
          close.addEventListener('click', event => { event.stopPropagation(); off(item.id); });
          element.append(arrow, text, close);
          document.body.append(element);
        }
        element.querySelector('.ku-nudge-text').textContent = item.text;
        const onRight = box.left + box.width / 2 > window.innerWidth / 2;
        element.classList.toggle('ku-nudge-left', onRight);
        element.querySelector('.ku-nudge-arrow').textContent = onRight ? '▶' : '◀';
        const width = element.offsetWidth || 220;
        const height = element.offsetHeight || 34;
        const left = onRight ? box.left - width - 8 : box.right + 8;
        element.style.left = `${Math.max(4, Math.min(window.innerWidth - width - 4, left))}px`;
        const top = Math.max(4, Math.min(window.innerHeight - height - 4, box.top + box.height / 2 - height / 2));
        placed.push({ element, left: parseFloat(element.style.left), top, width, height });
      }
      stack(placed);
    } catch (error) { console.warn('[Zakulisie] The nudge could not be drawn.', error); }
  }

  // pressing the pointed tile means she has seen it
  const onPress = event => {
    try {
      const tile = event.target instanceof Element ? event.target.closest('.ku-tile[data-slot]') : null;
      const hit = tile ? current.find(item => item.tile === tile.dataset.slot) : null;
      if (hit) off(hit.id);
    } catch { /* nothing to dismiss */ }
  };
  document.addEventListener('click', onPress, true);
  window.addEventListener('resize', draw);

  return {
    update(items = []) {
      current = Array.isArray(items) ? items : [];
      // what is not in the list any more may come back in another chat: forget the local dismissals of it
      for (const id of [...gone]) if (!current.some(item => item.id === id)) gone.delete(id);
      draw();
      globalThis.requestAnimationFrame?.(draw);
    },
    unmount() {
      document.removeEventListener('click', onPress, true);
      window.removeEventListener('resize', draw);
      current = [];
      draw();
    },
  };
}
