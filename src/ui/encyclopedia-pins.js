/** Значки закреплённых разделов на панели кнопок: название и значок Font Awesome для каждого. */
import { RESOURCE_KINDS } from '../core/resource-kinds.js';
import { pinKey } from '../core/encyclopedia-pins.js';
import { GROUP_LABELS, TYPE_LABELS } from './pages/encyclopedia.js';
import { PEOPLE } from './pages/encyclopedia-people.js';

const GROUP_ICONS = Object.freeze({ place: 'fa-location-dot', living: 'fa-leaf', kin: 'fa-people-roof', people: 'fa-users', society: 'fa-landmark', things: 'fa-box-open', system: 'fa-wand-magic-sparkles', history: 'fa-scroll' });
const TYPE_ICONS = Object.freeze({
  continent: 'fa-earth-europe', country: 'fa-crown', region: 'fa-mountain-sun', city: 'fa-city', village: 'fa-house-chimney', district: 'fa-map-location-dot', infrastructure: 'fa-road', room: 'fa-door-open', object: 'fa-mountain',
  flora: 'fa-seedling', fauna: 'fa-paw', creature: 'fa-dragon', ecosystem: 'fa-tree', companion: 'fa-dog', race: 'fa-dna', folk: 'fa-people-group', clan: 'fa-people-roof',
  organization: 'fa-sitemap', religion: 'fa-hands-praying', expression: 'fa-comment-dots', law: 'fa-scale-balanced', currency: 'fa-coins', house: 'fa-shield-halved', clothing: 'fa-vest', resource: 'fa-gem', item: 'fa-khanda',
  magic: 'fa-hat-wizard', technology: 'fa-microchip', disease: 'fa-virus', system: 'fa-book', event: 'fa-calendar-check',
});

const PEOPLE_ICONS = Object.freeze({ characters: 'fa-user-group', personas: 'fa-user-pen' });
const KIND_ICONS = { пища: 'fa-utensils', лекарства: 'fa-mortar-pestle', яды: 'fa-skull-crossbones', парфюмерия: 'fa-spray-can-sparkles', украшения: 'fa-ring', ткани: 'fa-scroll', стройка: 'fa-hammer', руды: 'fa-mountain', краски: 'fa-palette', магия: 'fa-wand-sparkles', хозяйство: 'fa-fire' };
const kindOf = pin => RESOURCE_KINDS.find(kind => pin.type === `resource:${kind.id}`);
const iconOf = pin => (pin.group === 'map' ? 'fa-map' : kindOf(pin) ? KIND_ICONS[kindOf(pin).id] : pin.group === 'cards' ? PEOPLE_ICONS[pin.type] : pin.type === 'all' ? GROUP_ICONS[pin.group] : TYPE_ICONS[pin.type]);
const labelOf = pin => (pin.group === 'map' ? 'Карта' : kindOf(pin) ? kindOf(pin).label : pin.group === 'cards' ? PEOPLE[pin.type] : pin.type === 'all' ? GROUP_LABELS[pin.group] : TYPE_LABELS[pin.type]);

/** [{ group, type }] → [{ id, group, type, title, iconClass }] for mountWindowButtons().setPins. */
export function pinButtons(pins) {
  return pins.map(pin => ({
    ...pin,
    id: pinKey(pin),
    title: `Энциклопедия: ${labelOf(pin)}`,
    iconClass: iconOf(pin),
  }));
}
