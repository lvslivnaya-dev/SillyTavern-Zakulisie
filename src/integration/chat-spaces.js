/**
 * Some models write «figure» (U+2007) or «narrow no-break» (U+202F) spaces between words, asked by a preset or on their own. A line cannot
 * wrap at them, so the browser cuts words in half. On the screen they are shown as ordinary spaces; the text of the chat stays as it is.
 */
const GLUED = /[\u2007\u202F]/g;
const TEXT = 3;

export function ungluedText(root) {
  if (!root) return;
  if (root.nodeType === TEXT) {
    if (!root.parentElement?.closest('.mes_text, .mes_reasoning')) return;
    // written only when there is something to change: the watcher sees its own writing too
    if (root.nodeValue.search(GLUED) >= 0) root.nodeValue = root.nodeValue.replace(GLUED, ' ');
    return;
  }
  for (const child of root.childNodes ?? []) ungluedText(child);
}

/** Watch the chat, a reply being streamed included. → a function that stops watching. */
export function watchSpaces(chat) {
  const Observer = chat?.ownerDocument?.defaultView?.MutationObserver;
  if (!Observer) return () => {};
  const observer = new Observer(changes => {
    for (const change of changes) {
      if (change.type === 'characterData') ungluedText(change.target);
      else for (const node of change.addedNodes) ungluedText(node);
    }
  });
  ungluedText(chat);
  observer.observe(chat, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
