/**
 * Arithmetic of the map viewer: what part of the picture is on the screen (the view), how a point of the screen becomes a point of the picture,
 * how zooming and dragging move the view. Pure: no DOM. The picture is drawn into an SVG whose viewBox is the view, kept in the picture's pixels,
 * with preserveAspectRatio «meet» (the whole view always fits, the empty rest is centred).
 *
 * view = { x, y, w, h }   rect = { left, top, width, height } (the SVG on the screen)
 */

/** The whole picture. */
export function fitView(width, height) {
  return { x: 0, y: 0, w: width, h: height };
}

/** Screen pixels per picture pixel with the «meet» rule, and the empty margin on the sides. */
function geometry(rect, view) {
  const scale = Math.min(rect.width / view.w, rect.height / view.h) || 1;
  return { scale, offsetX: (rect.width - view.w * scale) / 2, offsetY: (rect.height - view.h * scale) / 2 };
}

/** A point of the screen → a point of the picture. */
export function clientToImage(rect, view, clientX, clientY) {
  const { scale, offsetX, offsetY } = geometry(rect, view);
  return { x: view.x + (clientX - rect.left - offsetX) / scale, y: view.y + (clientY - rect.top - offsetY) / scale };
}

/** How many picture pixels one screen pixel covers: sizes of pins and lines are divided by it to stay the same on the screen. */
export function unitPerScreenPx(rect, view) {
  return 1 / geometry(rect, view).scale;
}

// The map never leaves the sight: it cannot be made smaller than the whole picture, nor dragged past its edges.
function clampView(view, picture) {
  const minW = Math.max(40, picture.width / 60);
  const w = Math.min(picture.width, Math.max(minW, view.w));
  const h = w * (view.h / view.w);
  const keep = (at, size, whole) => (size >= whole ? (whole - size) / 2 : Math.min(whole - size, Math.max(0, at)));
  return { x: keep(view.x, w, picture.width), y: keep(view.y, h, picture.height), w, h };
}

/** Zoom by `factor` (> 1 zooms in) keeping the picture point under the cursor where it is. */
export function zoomView(view, rect, clientX, clientY, factor, picture) {
  const anchor = clientToImage(rect, view, clientX, clientY);
  const w = view.w / factor;
  const h = view.h / factor;
  const next = { x: anchor.x - (anchor.x - view.x) / factor, y: anchor.y - (anchor.y - view.y) / factor, w, h };
  return clampView(next, picture);
}

/** Drag the picture by a screen distance. */
export function panView(view, rect, dxScreen, dyScreen, picture) {
  const { scale } = geometry(rect, view);
  return clampView({ ...view, x: view.x - dxScreen / scale, y: view.y - dyScreen / scale }, picture);
}

/** Show a point of the picture at the centre, keeping the zoom. */
export function centerOn(view, point, picture) {
  return clampView({ ...view, x: point.x - view.w / 2, y: point.y - view.h / 2 }, picture);
}

/** A distance in km for a person: metres below a kilometre («14 м», «3,5 м»), kilometres from there on. */
export function formatDistance(km) {
  if (km == null || !Number.isFinite(km)) return 'нет масштаба';
  if (km >= 1) return formatKm(km);
  const meters = km * 1000;
  const value = meters < 10 ? Math.round(meters * 10) / 10 : Math.round(meters);
  return `${String(value).replace('.', ',')} м`;
}

/** «1234 км» / «12,5 км» / «0,8 км»: kilometres for a person. */
export function formatKm(km) {
  if (km == null || !Number.isFinite(km)) return 'нет масштаба';
  const rounded = km >= 100 ? Math.round(km) : Math.round(km * 10) / 10;
  return `${String(rounded).replace('.', ',')} км`;
}

/** The point at `fraction` (0–1) of the length of a polyline [{ x, y }]; null for fewer than two points. */
export function pointAlong(points, fraction) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (!(total > 0)) return { x: points[0].x, y: points[0].y };
  let left = Math.min(1, Math.max(0, Number(fraction) || 0)) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] > 0 ? Math.min(1, left / lengths[i]) : 0;
      return { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t };
    }
    left -= lengths[i];
  }
  return { x: points.at(-1).x, y: points.at(-1).y };
}
