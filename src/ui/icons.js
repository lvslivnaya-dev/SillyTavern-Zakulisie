/**
 * Line icons for the Studio. They draw with currentColor, so they follow the
 * theme like the text around them. The markup is a fixed constant — no user
 * data ever goes into it.
 */
const PATHS = {
  chevron: '<path d="m6 9 6 6 6-6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17v.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  stage: '<path d="M3 20h18M5 20V9l7-5 7 5v11"/>',
  card: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><circle cx="12" cy="9.5" r="2.5"/><path d="M7.5 17c.7-2 2.3-3 4.5-3s3.8 1 4.5 3"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.8.7 3 2.6 3.5 5.4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  list: '<path d="M4 6h16M4 12h10M4 18h13"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  spark: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  triangle: '<path d="M12 4l9 16H3z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/><path d="M12 8v4l3 2"/>',
  book: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  dock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16"/>',
  expand: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  popout: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10a4 4 0 0 1 0 8z"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-5 4 4 3-3 4 4"/>',
  eraser: '<path d="M20 20H8.5l-4.3-4.3a2 2 0 0 1 0-2.8l8.7-8.7a2 2 0 0 1 2.8 0l4.3 4.3a2 2 0 0 1 0 2.8L12 20"/><path d="M7 10.5l6.5 6.5"/>',
  minimize: '<path d="M5 19h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  scan: '<path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  chat: '<path d="M4 5h16v11H8l-4 4z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  pin: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  shirt: '<path d="M8 3l4 3 4-3 4 4-3 3v11H7V10L4 7z"/>',
  letter: '<path d="M2.5 19 8 5l5.5 14M4.6 14h6.8M16.5 13.5a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4zM19.2 13v6"/>',
  bars: '<path d="M5 20v-8M12 20V5M19 20v-5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  folder: '<path d="M3 7h6l2 2h10v10H3z"/>',
  leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 14zM5 19c3-5 6-7 10-9"/>',
  dna: '<path d="M7 3c0 9 10 9 10 18M17 3c0 9-10 9-10 18M8.5 6h7M8.5 18h7"/>',
  castle: '<path d="M4 20V6h3v3h3V6h4v3h3V6h3v14zM10 20v-5h4v5"/>',
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>',
  notebook: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5v17M12.5 8h3.5M12.5 12h3.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  quillbook: '<path d="M4 18V5a2 2 0 0 1 2-2h8v13H6a2 2 0 0 0 0 4h10v-3"/><path d="M22 3c-4 1-6 4-6 9l-1 4 2-4c3-1 5-4 5-9z"/>',
  checkbox: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
  roadmain: '<path d="M7 3 3 21M17 3l4 18M12 4v3M12 11v3M12 18v3"/>',
  roadstreet: '<path d="M3 20h18M3 14h18M6 10V6l3-3 3 3v4zM15 10V5h5v5"/>',
  roadfoot: '<path d="M6 21c0-5 12-4 12-9S7 9 7 3" stroke-dasharray="2 4"/>',
  quarter: '<path d="M4 6l9-3 8 6-3 11-12 1z"/><path d="M9 10h3v3H9zM14 12h3v3h-3z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  hash: '<path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h15.5M4 15h15.5"/>',
  passport: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3.5"/><path d="M8.5 17h7"/>',
  'm-affection': '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  'm-love': '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M12 9.5v4M10 11.5h4"/>',
  'm-family': '<path d="M3 11l9-7 9 7v9H3z"/><path d="M12 17.5s-3-1.8-3-3.8a1.7 1.7 0 0 1 3-1 1.7 1.7 0 0 1 3 1c0 2-3 3.8-3 3.8z"/>',
  'm-trust': '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  'm-respect': '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  'm-attraction': '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1 2 2 2-1-3 0-5 1-8z"/>',
  'm-friendship': '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
  'm-fear': '<path d="M6 20V11a6 6 0 0 1 12 0v9l-3-2-3 2-3-2z"/><path d="M10 11h.01M14 11h.01"/>',
  'm-resentment': '<path d="M7 15a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 7a4 4 0 0 1 0 8z"/><path d="M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5"/>',
  'm-hostility': '<path d="M12 2l2.5 6 6.5-1-4 5 4 5-6.5-1L12 22l-2.5-6L3 17l4-5-4-5 6.5 1z"/>',
  'm-jealousy': '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 5V3"/>',
  'm-dependency': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  'm-approval': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  'm-guilt': '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M5 14a7 7 0 0 0 14 0"/>',
  'm-anxiety': '<path d="M2 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/>',
  speed: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 14l4-5"/><circle cx="12" cy="14" r="1.3"/>',
  scroll: '<path d="M7 4h11v13a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-1h11v1a3 3 0 0 0 3 3"/><path d="M7 4a3 3 0 0 0-3 3v1h3M10 9h5M10 13h5"/>',
};

export const ICON_NAMES = Object.freeze(Object.keys(PATHS));

/** The markup of the built-in drawing of an icon (a string, no DOM): for previews. */
export function iconSvg(name) {
  return PATHS[name] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>` : '';
}

import { customIcon } from '../shared/custom-icons.js';

/** A <span class="ku-ico"> holding the named icon (or the picture the user set for it); unknown names give an empty span. */
export function icon(name) {
  const span = document.createElement('span');
  span.className = 'ku-ico';
  span.setAttribute('aria-hidden', 'true');
  const paths = PATHS[name];
  const own = customIcon('studio', name);
  if (own && paths) {
    // a picture of her own: the data link was checked when it was stored (shared/custom-icons.js)
    const image = document.createElement('img');
    image.src = own;
    image.alt = '';
    image.draggable = false;
    span.append(image);
  } else if (paths) {
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  }
  return span;
}
