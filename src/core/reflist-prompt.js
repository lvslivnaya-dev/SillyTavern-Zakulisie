/**
 * The prompt for a character reference sheet («рефлист»). The person copies it, gives it to an image AI together with a picture of the
 * character, and gets the sheet back. The lines she may fill in keep their [ВПИШИ СЮДА …] marks: the prompt tells the AI that a line still
 * holding its mark was left empty, so nothing has to be deleted by hand. The passport of the card's world goes inside, for the clothes.
 */
const cut = (value, max) => String(value ?? '').trim().slice(0, max);

function worldLines(world) {
  if (!world) return ['No world passport is given: judge the era and the style by the character picture.'];
  const passport = world.passport ?? {};
  return [
    `World: ${cut(world.name, 120)}${world.kind === 'fandom' ? ' (an existing fictional universe: follow its look)' : ''}`,
    ...(world.description ? [`Description: ${cut(world.description, 2000)}`] : []),
    ...(passport.about ? [`About: ${cut(passport.about, 4000)}`] : []),
    ...(passport.lacks ? [`What does NOT exist in this world: ${cut(passport.lacks, 3000)}`] : []),
    ...(passport.laws ? [`Laws of the world: ${cut(passport.laws, 3000)}`] : []),
  ];
}

export function reflistPrompt({ world = null } = {}) {
  return [
    'Create a character reference sheet (model sheet) of the character shown in IMAGE 1.',
    'IMAGE 1 is the only source of truth for the character: keep the same face, eyes, hair, skin tone, markings, ears, horns, tail, body type, proportions and height impression. Do not redesign or beautify anything: only the drawing style is set below.',
    '',
    'ART STYLE (always this one, whatever the style of the input pictures; a photo or another style is redrawn in it, the identity unchanged)',
    '- Modern Korean manhwa / webtoon illustration in full colour, polished and elegant.',
    '- Thin, clean, dark line art with varying line weight; fine separate strands and flyaways in the hair.',
    '- Smooth cel shading with soft gradients and restrained highlights; pale, slightly muted colours; no painterly texture.',
    '- Semi-realistic anatomy with elongated, graceful proportions (they keep the body type and height of the character).',
    '- Face: narrow elegant eyes with defined lashes and detailed irises, a refined nose, clearly shaped lips.',
    '- Careful detail on fabric, lace, metal and jewellery.',
    '- Not Japanese anime with huge eyes, not chibi, not 3D, not photorealism. The same style in every view and close-up.',
    '',
    'CANVAS',
    '- Horizontal, 3840×2160 px (16:9).',
    '- Background: solid flat neutral light grey, hex #C8CCD0, the same everywhere. No gradient, no scenery, no floor, no vignette. Light skin and light hair as well as dark ones must stay clearly readable against it.',
    '- Even soft studio lighting, no dramatic shadows, no coloured light.',
    '- No text, no captions, no labels, no watermark.',
    '',
    'LAYOUT (left to right)',
    '1. Left column: three equal SQUARE close-ups of details, one under another, to the left of the figure.',
    '2. Centre: three full-body views of the character at the same scale, standing on one baseline, head to feet fully visible, relaxed neutral pose, arms slightly away from the body: FRONT, SIDE (profile), BACK.',
    '3. Right column: three close-ups of the head, one under another: FACE FRONT, FACE SIDE (profile), HEAD BACK. They must show the hairstyle, ears and facial features clearly. Neutral expression.',
    'Thin gaps between the blocks, nothing overlaps, nothing is cropped.',
    '',
    'DETAIL SQUARES',
    'Square 1: [ВПИШИ СЮДА ДЕТАЛЬ]',
    'Square 2: [ВПИШИ СЮДА ДЕТАЛЬ]',
    'Square 3: [ВПИШИ СЮДА ДЕТАЛЬ]',
    'If a line above still contains the placeholder in square brackets, it was left empty: choose yourself the most characteristic detail of this character for that square (eyes, a scar, a tattoo, hands, jewellery and so on), without repeating the other squares.',
    '',
    'OUTFIT',
    'Clothes: [ВПИШИ СЮДА ОДЕЖДУ]',
    'Footwear: [ВПИШИ СЮДА ОБУВЬ]',
    'Accessories: [ВПИШИ СЮДА АКСЕССУАРЫ]',
    'The same outfit is worn in all three full-body views, consistent from front, side and back.',
    'Rules, separately for each of the three lines:',
    '- A line that still contains its placeholder in square brackets was left empty. Ignore the placeholder text itself.',
    '- If IMAGE 2 is attached, it is the outfit reference: take from it what it shows of clothes, footwear and accessories. Take ONLY the outfit from IMAGE 2, never the face, hair or body.',
    '- If the line is filled in AND IMAGE 2 is attached, use both: IMAGE 2 is the base, the written line adds to it or changes it.',
    '- If the line is filled in and there is no IMAGE 2, follow the line.',
    '- If the line is empty and IMAGE 2 does not show that part (or there is no IMAGE 2), design it yourself so that it suits the appearance of the character and strictly fits the world below: its era, technology, materials and culture. Never put modern clothing into a pre-modern world.',
    '',
    'WORLD PASSPORT (may be written in Russian; use it for the style of the outfit only, draw no background from it)',
    ...worldLines(world),
  ].join('\n');
}
