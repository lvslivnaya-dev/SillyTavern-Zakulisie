/**
 * An SVG of the user's before it goes to the server: it is text and can carry a script, so everything that can run is cut out (scripts,
 * handlers like onclick, javascript: addresses, foreign objects, links to other files). A picture shown through <img> never runs a script,
 * but the file also lies at an address the user could open on its own. Pure: no DOM.
 */
export const SVG_MAX_BYTES = 400_000;

export const isSvgDataUrl = value => /^data:image\/svg\+xml/i.test(String(value ?? ''));

/** The text of an svg data: URL (base64 or percent-encoded). */
export function svgTextOfDataUrl(dataUrl) {
  const text = String(dataUrl ?? '');
  const comma = text.indexOf(',');
  if (!isSvgDataUrl(text) || comma < 0) throw new TypeError('Это не SVG.');
  const head = text.slice(0, comma);
  const body = text.slice(comma + 1);
  if (/;base64/i.test(head)) {
    const binary = atob(body);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }
  return decodeURIComponent(body);
}

/** → the cleaned text of the svg; throws a plain-words error when it is not an svg or is too big. */
export function cleanSvgText(source) {
  let text = String(source ?? '').replace(/^﻿/, '');
  if (new TextEncoder().encode(text).length > SVG_MAX_BYTES) throw new RangeError(`SVG больше ${Math.round(SVG_MAX_BYTES / 1000)} КБ: для значка это слишком много.`);
  if (!/<svg[\s>]/i.test(text)) throw new TypeError('В файле нет SVG-картинки.');
  text = text
    .replace(/<!DOCTYPE[^>]*(\[[\s\S]*?\])?[^>]*>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<(iframe|embed|object|audio|video|link|meta)\b[\s\S]*?(<\/\1\s*>|\/>|>)/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(\s(?:xlink:)?href\s*=\s*)("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1""')
    .replace(/@import[^;]*;/gi, '')
    .replace(/url\(\s*(?!['"]?(?:#|data:image\/))[^)]*\)/gi, 'none')
    // an address to another file or site: only pictures inside the file (data:) and fragments (#id) stay
    .replace(/(\s(?:xlink:)?href\s*=\s*)("(?!#|data:image\/)[^"]*"|'(?!#|data:image\/)[^']*')/gi, '$1""');
  if (!/<svg[\s>]/i.test(text)) throw new TypeError('В файле нет SVG-картинки.');
  return text;
}
