/**
 * «На другой экран»: показать окно Закулисья отдельным окном браузера, которое можно унести на второй монитор.
 *
 * Страница не умеет рисовать за пределами окна браузера, поэтому окно выносится так: открывается маленькое окно браузера (window.open),
 * в него переезжает сам элемент окна (его обработчики кнопок остаются при нём), а стили и классы страницы копируются туда же и следят за
 * страницей, пока окно вынесено (цвета, тема, палитра). Закроешь окно браузера или нажмёшь кнопку ещё раз, и элемент встаёт на своё место.
 * Главная вкладка таверны при этом должна оставаться открытой: вынесенное окно живёт от неё.
 */

const POPPED_CSS = `
html, body { margin: 0; height: 100%; overflow: hidden; }
body { background: rgb(var(--pud-glass-rgb, 28 26 36)); }
.zk-popped { position: fixed !important; inset: 0 !important; left: 0 !important; top: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; transform: none !important; border-radius: 0 !important; border: 0 !important; resize: none !important; box-shadow: none !important; z-index: auto !important; }
.zk-popped .pud-win-head { cursor: default; }
`;

const copyAttributes = (from, to) => {
  for (const attribute of [...to.attributes]) if (!from.hasAttribute(attribute.name)) to.removeAttribute(attribute.name);
  for (const attribute of [...from.attributes]) { try { to.setAttribute(attribute.name, attribute.value); } catch { /* a name the other document does not take */ } }
};

/** Can this page open a window of its own at all (a phone browser or a blocker may say no later, on the open itself). */
export function popoutSupported(doc) {
  return typeof doc?.defaultView?.open === 'function';
}

/**
 * Carry `node` into a window of its own.
 * options: title; width, height (of the new window, in pixels); className (put on the node while it is out, default «zk-popped»);
 *          onBack() (called once the node is back in its page), onOut(popupWindow) (called once it stands in the new window).
 * Returns { window, close() } or null when the browser did not open a window (a popup blocker, for instance).
 */
export function openPopout(node, options = {}) {
  const doc = node.ownerDocument;
  const view = doc.defaultView;
  const className = options.className ?? 'zk-popped';
  const width = Math.max(420, Math.round(options.width ?? 900));
  const height = Math.max(300, Math.round(options.height ?? 700));
  const left = Math.round((view.screenX ?? 0) + 60);
  const top = Math.round((view.screenY ?? 0) + 60);
  let popup = null;
  try { popup = view.open('', '_blank', `popup=yes,width=${width},height=${height},left=${left},top=${top}`); } catch { popup = null; }
  if (!popup) return null;

  const target = popup.document;
  const marker = doc.createComment('zakulisie-popout');
  node.before(marker);

  target.title = options.title || doc.title || 'Закулисье';
  const meta = target.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  const viewport = target.createElement('meta');
  viewport.name = 'viewport';
  viewport.content = 'width=device-width, initial-scale=1';
  target.head.append(meta, viewport);
  const own = target.createElement('style');
  own.textContent = POPPED_CSS;
  target.head.append(own);

  // the styles of the page and what the theme puts on <html> and <body>: copied now and kept the same while the window is out
  const clones = new Map();
  const syncStyles = () => {
    try {
      const now = [...doc.head.querySelectorAll('link[rel~="stylesheet"], style')];
      for (const [source, copy] of clones) if (!now.includes(source)) { copy.remove(); clones.delete(source); }
      for (const source of now) {
        const copy = clones.get(source);
        if (!copy) {
          const fresh = target.importNode(source, true);
          if (source.tagName === 'LINK') fresh.href = source.href;
          clones.set(source, fresh);
          target.head.insertBefore(fresh, own);
        } else if (source.tagName === 'STYLE' && copy.textContent !== source.textContent) copy.textContent = source.textContent;
      }
      copyAttributes(doc.documentElement, target.documentElement);
      copyAttributes(doc.body, target.body);
    } catch (error) { console.warn('[Закулисье] Стили вынесенного окна не обновились.', error); }
  };
  syncStyles();
  let timer = 0;
  const later = () => { if (!timer) timer = view.setTimeout(() => { timer = 0; syncStyles(); }, 120); };
  const watchers = [];
  if (view.MutationObserver) {
    for (const [what, config] of [[doc.documentElement, { attributes: true }], [doc.body, { attributes: true }], [doc.head, { childList: true, subtree: true, characterData: true }]]) {
      const observer = new view.MutationObserver(later);
      observer.observe(what, config);
      watchers.push(observer);
    }
  }

  node.classList.add(className);
  target.body.append(node);

  let closed = false;
  const back = () => {
    if (closed) return;
    closed = true;
    for (const observer of watchers) observer.disconnect();
    view.clearTimeout(timer);
    view.clearInterval(poll);
    view.removeEventListener('pagehide', onMainGone);
    node.classList.remove(className);
    try { marker.replaceWith(node); } catch { doc.body.append(node); }
    try { if (!popup.closed) popup.close(); } catch { /* it is closing anyway */ }
    try { options.onBack?.(); } catch (error) { console.error('[Закулисье] Окно вернулось не до конца.', error); }
  };
  const onMainGone = () => { try { popup.close(); } catch { /* nothing to close */ } };
  view.addEventListener('pagehide', onMainGone);
  popup.addEventListener('pagehide', back);
  // some browsers do not say it when the user closes the window: look from time to time
  const poll = view.setInterval(() => { if (popup.closed) back(); }, 800);
  try { options.onOut?.(popup); } catch (error) { console.error('[Закулисье] Вынесенное окно не подхватило смену места.', error); }
  return { window: popup, close: back, get isOpen() { return !closed; } };
}
