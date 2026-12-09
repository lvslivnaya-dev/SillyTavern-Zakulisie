/**
 * «На весь экран» for the map and the graph: the whole window of the extension takes the whole screen (and the browser itself goes
 * full screen where it allows it), then the map or the graph fills it. The window is the shadow host, so it stays while the page inside is redrawn.
 * Esc of the browser leaves the full screen: the page is told (`watchBigViewExit`) and goes back to its usual size.
 */
const listeners = new Set();
let watching = false;

/** Make the window of the page (the shadow root of `anchor`) big or usual. `anchor` is any node of the page that is in the document. */
export function setBigView(anchor, on) {
  const root = anchor?.getRootNode?.();
  const backdrop = root?.querySelector?.('.backdrop');
  backdrop?.classList.toggle('ke-bigview', Boolean(on));
  try {
    const host = root?.host;
    if (on) Promise.resolve(host?.requestFullscreen?.()).catch(() => { /* not allowed: the window is still as big as the viewport */ });
    else if (document.fullscreenElement) Promise.resolve(document.exitFullscreen?.()).catch(() => {});
  } catch { /* no full-screen API (a test, an old browser) */ }
}

/** `onExit` is called when the browser leaves the full screen by itself (Esc). Returns the way to stop watching. */
export function watchBigViewExit(onExit) {
  listeners.add(onExit);
  if (!watching && typeof document !== 'undefined') {
    watching = true;
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) return;
      for (const listener of [...listeners]) { try { listener(); } catch (error) { console.warn('[Zakulisie] The full-screen exit was not handled.', error); } }
    });
  }
  return () => listeners.delete(onExit);
}
