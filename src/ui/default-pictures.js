/**
 * The picture a card wears until it gets its own: one simple drawing for every subcategory, so that the kind of the
 * card is seen at a glance. Drawn on a 64×64 sheet with currentColor; class "f" is the soft filling.
 * To change a drawing, edit its line here; to change the picture of one card, give the card a picture.
 */
const DRAWINGS = {
  // places
  continent: '<circle cx="32" cy="32" r="24"/><path class="f" d="M17 19c6-3 13-2 14 3s-5 5-5 10 6 5 5 11-7 8-9 3-9-9-9-15 1-9 4-12zM42 17c5 3 9 7 10 12-4 1-6 5-9 3s-1-6-4-8 0-6 3-7z"/>',
  country: '<path class="f" d="M10 18l12-6 11 7 12-4 9 10-6 11 3 12-15 5-9-7-13 3-4-13 6-7z"/><path d="M32 40V22M32 22h12l-3 4 3 4H32"/>',
  region: '<path class="f" d="M8 16l16-6 16 6 16-6v38l-16 6-16-6-16 6z"/><path d="M24 10v38M40 16v38"/><path d="M15 36c5-8 9 4 15-4s9 2 15-6" stroke-dasharray="3 4"/>',
  city: '<path class="f" d="M8 54V28h12v26zM20 54V16l10-7 10 7v38zM40 54V32h16v22z"/><path d="M4 54h56M27 24h6M27 33h6M13 35h2M13 43h2M47 39h2M47 46h2M27 54v-9h6v9"/>',
  village: '<path class="f" d="M7 54V36l11-10 11 10v18zM33 54V32l12-11 12 11v22z"/><path d="M3 54h58M15 54v-9h6v9M42 54v-9h6v9M50 25v-7h4v11"/><circle cx="17" cy="13" r="5"/>',
  district: '<path class="f" d="M8 8h20v20H8zM36 8h20v20H36zM8 36h20v20H8zM36 36h20v20H36z"/><path d="M13 22v-6l5-4 5 4v6zM41 22v-8h10v8M13 50v-8h10v8M41 50v-6l5-4 5 4v6z"/>',
  infrastructure: '<path class="f" d="M4 26h56v8c-7 0-9 6-9 14h-5c0-9-3-14-14-14s-14 5-14 14h-5c0-8-2-14-9-14z"/><path d="M4 22h56M12 22v-6M26 22v-6M40 22v-6M52 22v-6M4 54c5-3 9 3 14 0s9 3 14 0 9 3 14 0 9 3 14 0"/>',
  room: '<path class="f" d="M14 56V10h36v46z"/><path d="M6 56h52M32 10v22M14 32h36"/><path d="M20 26l8-10M42 46h.5"/><path d="M26 56V40h14v16"/>',
  object: '<path class="f" d="M4 52l18-32 10 16 7-10 21 26z"/><path d="M16 31l6 5 5-5M35 32l4 4 4-4"/><circle cx="47" cy="14" r="6"/>',
  // the living world
  flora: '<path class="f" d="M32 34c-14 1-22-7-22-20 14-1 22 7 22 20zM32 42c1-12 9-19 22-18 0 12-8 20-22 18z"/><path d="M32 56V34M32 34L18 22M32 42l12-10M20 56h24"/>',
  fauna: '<path class="f" d="M32 32c8 0 16 12 14 18-2 7-9 2-14 2s-12 5-14-2c-2-6 6-18 14-18z"/><ellipse class="f" cx="13" cy="29" rx="5" ry="7"/><ellipse class="f" cx="23" cy="16" rx="5" ry="7"/><ellipse class="f" cx="41" cy="16" rx="5" ry="7"/><ellipse class="f" cx="51" cy="29" rx="5" ry="7"/>',
  creature: '<path class="f" d="M32 30C26 14 14 10 4 14c6 3 6 8 5 13 5-2 9 0 9 5 5-3 9-1 9 4 2-3 3-4 5-4s3 1 5 4c0-5 4-7 9-4 0-5 4-7 9-5-1-5-1-10 5-13-10-4-22 0-28 16z"/><path d="M28 32c-2 8 0 14 4 18 4-4 6-10 4-18M32 50c0 7 8 9 12 4M28 26l-3-7M36 26l3-7"/>',
  ecosystem: '<path d="M52 24A22 22 0 0 0 13 21M12 40a22 22 0 0 0 39 3"/><path d="M12 11l1 11 11-1M52 53l-1-11-11 1"/><path class="f" d="M24 38c0-12 6-18 18-17 0 12-6 18-18 17z"/><path d="M22 42l12-13"/>',
  // heroes
  character: '<circle class="f" cx="32" cy="21" r="12"/><path class="f" d="M10 56c0-14 9-21 22-21s22 7 22 21z"/>',
  persona: '<circle class="f" cx="28" cy="23" r="11"/><path class="f" d="M8 56c0-13 8-19 20-19s20 6 20 19z"/><path d="M50 6l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>',
  clan: '<circle class="f" cx="32" cy="13" r="7"/><circle class="f" cx="13" cy="48" r="7"/><circle class="f" cx="32" cy="48" r="7"/><circle class="f" cx="51" cy="48" r="7"/><path d="M32 20v21M13 41V31h38v10"/>',
  companion: '<path class="f" d="M12 10l12 9h16l12-9-2 23c0 13-9 22-18 22s-18-9-18-22z"/><path d="M24 32h.5M40 32h.5M28 42l4 3 4-3M32 45v4"/>',
  // peoples
  race: '<path d="M20 6c0 17 24 17 24 26S20 41 20 58M44 6c0 17-24 17-24 26s24 9 24 26"/><path d="M24 12h16M25 52h14M25 22h14M25 42h14"/>',
  folk: '<circle class="f" cx="32" cy="18" r="8"/><circle class="f" cx="13" cy="26" r="6"/><circle class="f" cx="51" cy="26" r="6"/><path class="f" d="M18 52c0-13 5-19 14-19s14 6 14 19z"/><path d="M3 50c0-9 4-13 10-13 3 0 5 1 7 3M61 50c0-9-4-13-10-13-3 0-5 1-7 3"/>',
  // society
  organization: '<path class="f" d="M32 6l22 8v18c0 14-9 22-22 27-13-5-22-13-22-27V14z"/><path d="M32 18l4 9 10 1-8 7 2 10-8-5-8 5 2-10-8-7 10-1z"/>',
  religion: '<path class="f" d="M6 24L32 6l26 18z"/><path d="M12 24v26M24 24v26M40 24v26M52 24v26M7 50h50M4 56h56"/><circle cx="32" cy="17" r="3"/>',
  law: '<path d="M32 8v46M18 56h28M10 16h44"/><path class="f" d="M2 34h20a10 9 0 0 1-20 0zM42 34h20a10 9 0 0 1-20 0z"/><path d="M12 16L2 34M12 16l10 18M52 16L42 34M52 16l10 18"/>',
  house: '<path class="f" d="M12 8h40v26c0 12-9 19-20 24-11-5-20-12-20-24z"/><path d="M12 24h40M22 46V34l5 4 5-8 5 8 5-4v12z"/><path d="M22 13v6M32 13v6M42 13v6"/>',
  clothing: '<path class="f" d="M23 8l-15 9 6 13 6-3-6 29h36l-6-29 6 3 6-13-15-9c-2 5-5 7-9 7s-7-2-9-7z"/><path d="M20 27h24M32 27v29"/>',
  expression: '<path class="f" d="M6 12h52v32H30L16 56V44H6z"/><path d="M19 22c-5 3-5 7-5 11h8v-7h-5M35 22c-5 3-5 7-5 11h8v-7h-5"/><path d="M45 33h6"/>',
  // things
  currency: '<ellipse class="f" cx="23" cy="18" rx="16" ry="6"/><path d="M7 18v24c0 3 7 6 16 6s16-3 16-6V18M7 26c0 3 7 6 16 6s16-3 16-6M7 34c0 3 7 6 16 6s16-3 16-6"/><circle class="f" cx="46" cy="44" r="13"/><path d="M46 37v14M42 41h6a3 3 0 0 1 0 6h-6"/>',
  resource: '<path class="f" d="M18 10h28l14 17-28 30L4 27z"/><path d="M4 27h56M18 10l-4 17 18 30 18-30-4-17M22 27l10-17 10 17"/>',
  // the sections of «Ресурсы» (core/resource-kinds.js)
  'resource:пища': '<path class="f" d="M32 20c-6-6-22-5-22 13 0 14 9 25 15 25 3 0 4-2 7-2s4 2 7 2c6 0 15-11 15-25 0-18-16-19-22-13z"/><path d="M32 20c0-6 2-11 7-14M31 14c-5 1-9-1-11-6 6-1 10 1 11 6z"/>',
  'resource:лекарства': '<path class="f" d="M8 30h48c0 14-9 24-18 26H26C17 54 8 44 8 30z"/><path d="M22 58h20M36 30L52 8l7 5-14 17M19 22c-6 0-10-4-10-10 7 0 10 3 10 10zM19 22c0-6 4-10 10-10 0 7-4 10-10 10zM19 22v8"/>',
  'resource:яды': '<path class="f" d="M24 22h16v6c8 4 12 10 12 18 0 8-5 12-12 12H24c-7 0-12-4-12-12 0-8 4-14 12-18z"/><path d="M22 14h20v8H22zM27 6h10v8H27z"/><circle cx="32" cy="42" r="7"/><path d="M29 41h.5M35 41h.5M25 52l14-2M25 50l14 2"/>',
  'resource:парфюмерия': '<path class="f" d="M14 30h30v20c0 5-3 8-8 8H22c-5 0-8-3-8-8z"/><path d="M22 30v-8h14v8M25 22v-7h8v7M33 15h9"/><path d="M48 11h.5M55 8h.5M55 17h.5M49 20h.5M23 42c3-5 9-5 12 0-3 5-9 5-12 0z"/>',
  'resource:украшения': '<circle cx="32" cy="42" r="17"/><circle cx="32" cy="42" r="11"/><path class="f" d="M24 14l5-8h6l5 8-8 11z"/><path d="M24 14h16M29 6l3 8 3-8M32 14v11"/>',
  'resource:ткани': '<path class="f" d="M12 12c8 4 12-2 20-2s12 6 20 2c-4 8-2 12 2 18-6 4-5 10-4 16-8-1-10 3-10 8-4-3-12-3-16 0 0-5-2-9-10-8 1-6 2-12-4-16 4-6 6-10 2-18z"/><path d="M24 24l-3 8M32 22v10M40 24l3 8M26 38l-2 7M38 38l2 7M32 38v8"/>',
  'resource:стройка': '<path class="f" d="M6 38h34v14H6zM18 24h34v14H18z"/><ellipse cx="40" cy="45" rx="5" ry="7"/><ellipse cx="52" cy="31" rx="5" ry="7"/><path d="M12 45h16M24 31h16M10 24l14-14 8 8M20 14l8-8 10 10-6 4"/>',
  'resource:руды': '<path class="f" d="M6 52l8-18 13-5 9 10-3 17H14zM33 39l6-23 13-7 6 18-8 29H33z"/><path d="M14 34l9 8 13-3M23 42l-4 14M39 16l9 10 10 1M48 26l-5 30M4 56h56"/>',
  'resource:краски': '<path class="f" d="M10 34h28v18c0 4-3 6-6 6H16c-3 0-6-2-6-6z"/><path d="M8 28h32v6H8zM10 44h28M34 28L52 8l6 5-18 20"/><path class="f" d="M52 34c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>',
  'resource:магия': '<path class="f" d="M32 6l13 20-13 32-13-32z"/><path d="M19 26h26M32 6l-5 20 5 32 5-32-5-20M8 14l3 6 6 3-6 3-3 6-3-6-4-3 4-3zM53 36l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  'resource:хозяйство': '<path class="f" d="M32 8c3 10 14 14 14 27a14 14 0 0 1-28 0c0-6 3-10 6-12 0 5 2 7 4 8-2-8 0-16 4-23z"/><path d="M8 52l48 8M8 60l48-8"/>',
  item: '<path class="f" d="M52 6h6v6L28 42l-6-6z"/><path d="M16 32l16 16M20 44L8 56M5 53l6 6"/>',
  // systems of the world
  magic: '<path d="M8 56l30-30M33 21l10 10"/><path class="f" d="M44 6l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/><path d="M16 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM52 40l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>',
  technology: '<path class="f" d="M27 6h10l2 7 6 3 7-4 7 8-5 6 2 6 6 2v10l-7 2-3 6 4 6-8 8-6-5-6 2-2 5H24l-2-7-6-3-6 4-7-8 5-6-2-6-5-2V25l7-2 3-6-4-6 8-7 6 5 6-2z" transform="translate(5 5) scale(.84)"/><circle cx="32" cy="32" r="9"/>',
  disease: '<circle class="f" cx="32" cy="32" r="15"/><path d="M32 17V6M32 47v11M17 32H6M47 32h11M21 21l-8-8M43 43l8 8M43 21l8-8M21 43l-8 8M28 6h8M28 58h8M6 28v8M58 28v8"/><circle cx="27" cy="28" r="3"/><circle cx="37" cy="37" r="4"/>',
  system: '<path class="f" d="M14 8h38v40H14z"/><path d="M14 8a7 7 0 0 0-7 7v3h7M52 48v1a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7v-1h31M23 20h20M23 28h20M23 36h13"/>',
  // history
  event: '<path class="f" d="M16 6h32v6c0 10-10 14-10 20s10 10 10 20v6H16v-6c0-10 10-14 10-20S16 22 16 12z"/><path d="M10 6h44M10 58h44M25 50l7-8 7 8M23 18h18"/>',
};

export const DEFAULT_PICTURE_TYPES = Object.freeze(Object.keys(DRAWINGS));

/** A <span class="ke-defpic"> holding the drawing of the subcategory. */
export function defaultPicture(type) {
  const span = document.createElement('span');
  span.className = 'ke-defpic';
  span.setAttribute('aria-hidden', 'true');
  span.dataset.kind = type;
  span.innerHTML = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DRAWINGS[type] ?? DRAWINGS.system}</svg>`;
  return span;
}
