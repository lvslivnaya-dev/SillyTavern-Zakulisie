/**
 * A built town told to the chat model: its streets, which street every marked place stands on, how long it takes to walk or drive from
 * one of them to the others, and that the town holds far more than the marked places. Counted when the reply is asked for, so a pin that
 * was moved or a new card is taken in by itself; no tokens of the helper model. Pure: no DOM.
 */
import { PACE, routeOnMap } from './town-route.js';

const PLACES_TOLD = 10;
const cache = new Map();

/** The street a point of the picture stands on (or closest to). */
function streetAt(streets, point) {
  let best = '';
  let gap = Infinity;
  for (const street of streets) {
    for (let i = 1; i < street.points.length; i += 1) {
      const a = street.points[i - 1];
      const b = street.points[i];
      const run = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      const t = run ? Math.min(1, Math.max(0, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / run)) : 0;
      const d = Math.hypot(point.x - a.x - (b.x - a.x) * t, point.y - a.y - (b.y - a.y) * t);
      if (d < gap) { gap = d; best = street.name; }
    }
  }
  return best;
}

const far = metres => (metres < 1000 ? `${Math.round(metres / 50) * 50 || 50} m` : `${(metres / 1000).toFixed(1)} km`);

/** map: a map with `build`; anchorId: the place the times are counted from; nameOf: Map entryId → name of the places that may be told. */
export function cityBrief(map, anchorId, nameOf, limit = PLACES_TOLD) {
  const pins = (map?.pins ?? []).filter(pin => nameOf.has(pin.entryId));
  const anchor = pins.find(pin => pin.entryId === anchorId) ?? pins[0];
  if (!map?.build || !anchor || !(map.kmPerPx > 0)) return '';
  const key = JSON.stringify([map.id, map.image, anchor.entryId, limit, pins.map(pin => [pin.x, pin.y, nameOf.get(pin.entryId)])]);
  if (cache.has(key)) return cache.get(key);

  const labels = map.labels ?? [];
  const streets = labels.filter(label => label.k === 'street' && label.p.length > 1).map(label => ({ name: label.t, points: label.p.map(([x, y]) => ({ x, y })) }));
  const districts = labels.filter(label => label.k === 'district').map(label => label.t);
  const walkable = { ...map, streets };
  const metre = map.kmPerPx * 1000;
  const straight = pin => Math.hypot(pin.x - anchor.x, pin.y - anchor.y) * metre;
  const others = pins.filter(pin => pin !== anchor).sort((a, b) => straight(a) - straight(b)).slice(0, limit);
  const on = pin => { const street = streetAt(streets, pin); return street ? ` (${street})` : ''; };

  const lines = others.map(pin => {
    const route = routeOnMap({ edges: [], entries: [] }, walkable, anchor.entryId, pin.entryId, { names: {} });
    // a gap between the drawn streets would send the walker round the whole town: then the straight line with a detour
    const sane = route.ok && route.metres <= straight(pin) * 1.8 + 100;
    const metres = sane ? route.metres : straight(pin) * 1.3;
    const walk = Math.max(1, Math.round(metres / PACE.walk));
    const drive = Math.max(2, Math.round(metres / 400) + 2);
    const via = sane && route.streets.length ? `, along ${route.streets.slice(0, 3).join(' → ')}` : '';
    return `- ${nameOf.get(pin.entryId)}${on(pin)}: ${far(metres)}, about ${walk} min on foot / ${drive} min by car${via}`;
  });
  const text = [
    `[The town «${map.name}»: streets and travel times, approximate]`,
    streets.length ? `Main streets: ${[...new Set(streets.map(street => street.name))].slice(0, 14).join(', ')}.` : '',
    districts.length ? `Districts: ${districts.join(', ')}.` : '',
    `From ${nameOf.get(anchor.entryId)}${on(anchor)}:`,
    ...lines,
    `These are only the places of the story that have cards. «${map.name}» is a whole town with countless other shops, cafés, clubs, offices, homes and streets: name and use them freely when a scene needs them; never treat this list as all there is.`,
  ].filter(Boolean).join('\n');
  if (cache.size > 20) cache.clear();
  cache.set(key, text);
  return text;
}
