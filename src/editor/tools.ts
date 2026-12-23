// The tools and everything that can be placed, in the words the editor uses.

import { AIR, AIR_KINDS, isAir, type AirKind } from '../world/painterly/air';
import { flora, FLORA_IDS, isFlora, type FloraId } from '../world/painterly/pack';
import { isIndoors, isPlant, type Look } from '../world/levelFile';
import { isTwilightOnly } from '../world/valleyNature';
import { FURNITURE_KINDS } from '../world/rooms';
import type { Placeable } from './edit';

export type ToolId = 'move' | 'ground' | 'land' | 'things' | 'erase' | 'light' | 'snow' | 'story' | 'weather' | 'enemies' | 'secrets' | 'sound' | 'copy' | 'plants';

export const TOOLS: { id: ToolId; name: string; icon: string; hint: string }[] = [
  { id: 'move', name: 'Move', icon: '<path d="m6 3 12 9-6 1.2L9 19z"/>', hint: 'Drag a plant, an enemy or a marker to a new spot.' },
  { id: 'ground', name: 'Ground', icon: '<path d="M4 20c0-3 1.5-5 4-5 1.8 0 3 1.2 3 3s-1.5 3-4 3H4zM10.5 15.5 19 4l1.5 1.3L13 17"/>', hint: 'Drag to paint. Hold ⌥ and click to use what is under the pointer.' },
  { id: 'land', name: 'Land', icon: '<path d="M3 17l5-3 4 2.5L21 11v5l-9 5-9-4zM12 10V3M9 6l3-3 3 3"/>', hint: 'Hold and drag up or down. A click raises one step, ⇧ click lowers.' },
  { id: 'things', name: 'Things', icon: '<path d="M12 21v-6M12 3c4 0 6.5 2.7 6.5 6S16 15 12 15s-6.5-2.7-6.5-6S8 3 12 3z"/>', hint: 'Click the level to place, or drag something in from the right.' },
  { id: 'erase', name: 'Erase', icon: '<path d="m9 19-5-5L14 4l6 6-9 9zM8.5 9.5l6 6M9 19h11"/>', hint: 'Click or drag over plants, enemies, stairs and bridges. The ground stays.' },
  { id: 'light', name: 'Light', icon: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', hint: 'Click the level to place a light. Click one that is there to change it.' },
  { id: 'snow', name: 'Snow', icon: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>', hint: 'Drag to paint snow. Hold ⌥ and click to use the depth under the pointer.' },
  { id: 'story', name: 'Story', icon: '<path d="M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5"/>', hint: 'Click a story piece to change it, or pick a new one on the right.' },
  { id: 'weather', name: 'Weather', icon: '<path d="M7 15a4 4 0 0 1 .4-8 5.5 5.5 0 0 1 10.4 1.5A3.3 3.3 0 0 1 17.5 15zM8 18l-1 2.5M12.5 18l-1 2.5M17 18l-1 2.5"/>', hint: 'Choose the weather and the wind on the right.' },
  { id: 'enemies', name: 'Enemies', icon: '<path d="M12 12c-2.8 0-5 2.2-5 4.5 0 1.7 1.2 2.5 2.5 2.5 1 0 1.6-.5 2.5-.5s1.5.5 2.5.5c1.3 0 2.5-.8 2.5-2.5 0-2.3-2.2-4.5-5-4.5zM5 9.5v1.5M9.5 5v2M14.5 5v2M19 9.5v1.5"/>', hint: 'Click a dog or a group to change it, or pick a new one on the right.' },
  { id: 'secrets', name: 'Secrets', icon: '<path d="M12 15a4 4 0 1 0-3.6-2.3L3.5 17.6V21H7v-2.5h2.5V16l1.1-1.1A4 4 0 0 0 12 15zM13.5 9.7v.1" transform="translate(2.5 -1)"/>', hint: 'Click a secret to change it, or pick a new one on the right.' },
  { id: 'sound', name: 'Sound', icon: '<path d="M9 17.5V6l10-2v11.5M9 9l10-2"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>', hint: 'Click the level to place a sound. Click one that is there to change it.' },
  { id: 'copy', name: 'Copy', icon: '<path d="M4 4h3M10 4h3M4 4v3M4 10v3M16 4v2M4 16h2"/><rect x="9" y="9" width="11" height="11" rx="1.5"/>', hint: 'Drag over the level to pick an area to copy.' },
  { id: 'plants', name: 'Plants', icon: '<path d="M12 21v-9M12 13C12 8.5 9 6 4 6c0 4.5 3 7 8 7zM12 10.5C12 6 15 3.5 20 3.5c0 4.5-3 7-8 7z"/>', hint: 'Drag to plant. Then change the settings, and the plants follow.' },
];

/** The tools that make sense inside a building, where Ground lays the floor. */
export const INDOOR_TOOLS: readonly ToolId[] = ['move', 'ground', 'things', 'erase', 'light', 'story', 'enemies', 'secrets', 'sound'];

/** What a tool says it does. Inside a building there is a floor to click, not a level. */
export const hintOf = (id: ToolId, indoors: boolean, look?: Look) => look === 'painterly' && !indoors && id === 'plants' ? 'Drag to pick an area. Return plants it, Esc lets it go.' : look === 'painterly' && !indoors && id === 'light' ? 'Click the level to place light or air. Click a sign to change it.' : id === 'ground' && indoors ? 'Drag to lay floor. The walls follow by themselves.' : id === 'erase' && indoors ? 'Click or drag over what should go. The floor stays.' : id === 'things' && indoors ? 'Click the floor to place, or drag something in from the right.' : TOOLS.find((t) => t.id === id)!.hint;
export const nameIn = (id: ToolId, indoors: boolean) => (id === 'ground' && indoors ? 'Floor' : TOOLS.find((t) => t.id === id)!.name);

/** The Painterly Twilight has more plants than one page holds. */
export const PAINTERLY_CATEGORIES = ['Trees', 'Bushes', 'Rocks', 'Small', 'Enemies', 'Build', 'Squad'] as const;
export const categoriesOf = (look: Look) => (look === 'painterly' ? PAINTERLY_CATEGORIES : CATEGORIES);
export const CATEGORIES = ['Plants', 'Enemies', 'Build', 'Squad'] as const, INDOOR_CATEGORIES = ['Furniture', 'Enemies', 'Build', 'Squad'] as const;
export type Category = (typeof CATEGORIES)[number] | 'Trees' | 'Bushes' | 'Rocks' | 'Small' | 'Furniture' | 'Story' | 'Secrets' | 'Sound' | 'Air'; // the last four have a tool of their own

const FLORA_KINDS = { tree: 'Trees', sapling: 'Bushes', understory: 'Bushes', stone: 'Rocks', deadwood: 'Rocks', detail: 'Small' } as const;
const OWN_NAMES: Partial<Record<FloraId, string>> = { 'twilight-moss-boulder': 'Mossy boulder', 'twilight-slate-outcrop': 'Slate rocks', 'twilight-moss-stone': 'Mossy stone', 'twilight-pinecone': 'Pine cone' };
const wording = (id: FloraId) => OWN_NAMES[id] ?? id.replace('twilight-', '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const FLORA_NAMES = Object.fromEntries(FLORA_IDS.map((id) => [id, { name: wording(id), category: FLORA_KINDS[flora(id).category] }])) as Record<FloraId, { name: string; category: Category }>;
const AIR_NAMES = Object.fromEntries(AIR_KINDS.map((k) => [k, { name: AIR[k].name, category: 'Air' }])) as Record<AirKind, { name: string; category: Category }>;

export const CATALOGUE: Record<Placeable, { name: string; category: Category }> = {
  spruce: { name: 'Spruce', category: 'Plants' },
  birch: { name: 'Birch', category: 'Plants' },
  fern: { name: 'Fern', category: 'Plants' },
  heather: { name: 'Heather', category: 'Plants' },
  granite: { name: 'Rocks', category: 'Plants' },
  oak: { name: 'Oak', category: 'Plants' },
  pine: { name: 'Pine', category: 'Plants' },
  sapling: { name: 'Small spruce', category: 'Plants' },
  'young-birch': { name: 'Small birch', category: 'Plants' },
  shrub: { name: 'Round bush', category: 'Plants' },
  blueberry: { name: 'Blueberries', category: 'Plants' },
  juniper: { name: 'Juniper', category: 'Plants' },
  boulder: { name: 'Mossy boulder', category: 'Plants' },
  stones: { name: 'Mossy stones', category: 'Plants' },
  stump: { name: 'Stump', category: 'Plants' },
  log: { name: 'Fallen log', category: 'Plants' },
  snag: { name: 'Dead tree', category: 'Plants' },
  'k9-cop': { name: 'K9 cop', category: 'Enemies' },
  bruiser: { name: 'Bruiser', category: 'Enemies' },
  'heavy-gunner': { name: 'Heavy gunner', category: 'Enemies' },
  'long-shot': { name: 'Long shot', category: 'Enemies' },
  'mad-bomber': { name: 'Mad bomber', category: 'Enemies' },
  group: { name: 'Group', category: 'Enemies' },
  stairs: { name: 'Stairs', category: 'Build' },
  bridge: { name: 'Bridge', category: 'Build' },
  cabin: { name: 'Cabin', category: 'Build' },
  lantern: { name: 'Lantern', category: 'Build' },
  campfire: { name: 'Campfire', category: 'Build' },
  sunbeam: { name: 'Sunbeam', category: 'Build' },
  scene: { name: 'Scene', category: 'Story' },
  hack: { name: 'Terminal', category: 'Story' },
  repair: { name: 'Machine', category: 'Story' },
  freeze: { name: 'Valve', category: 'Story' },
  gate: { name: 'Gate', category: 'Story' },
  crossing: { name: 'Ice path', category: 'Story' },
  hidden: { name: 'Hidden path', category: 'Secrets' },
  wall: { name: 'Cracked wall', category: 'Secrets' },
  chest: { name: 'Treat chest', category: 'Secrets' },
  'sound-river': { name: 'River', category: 'Sound' },
  'sound-falls': { name: 'Waterfall', category: 'Sound' },
  'sound-wind': { name: 'Wind', category: 'Sound' },
  'sound-fire': { name: 'Fire', category: 'Sound' },
  'sound-birds': { name: 'Birds', category: 'Sound' },
  'sound-crickets': { name: 'Crickets', category: 'Sound' },
  start: { name: 'Squad start', category: 'Squad' },
  checkpoint: { name: 'Checkpoint', category: 'Squad' },
  ...FLORA_NAMES,
  ...AIR_NAMES,
  exit: { name: 'Exit', category: 'Squad' },
  treat: { name: 'Cat treat', category: 'Squad' },
  heal: { name: 'Dog treat', category: 'Squad' },
  bed: { name: 'Bed', category: 'Furniture' },
  bookcase: { name: 'Bookcase', category: 'Furniture' },
  shelf: { name: 'Low shelf', category: 'Furniture' },
  fireplace: { name: 'Fireplace', category: 'Furniture' },
  table: { name: 'Table', category: 'Furniture' },
  stool: { name: 'Stool', category: 'Furniture' },
  crate: { name: 'Crate', category: 'Furniture' },
  barrel: { name: 'Barrel', category: 'Furniture' },
  plant: { name: 'Pot plant', category: 'Furniture' },
  rug: { name: 'Rug', category: 'Furniture' },
  window: { name: 'Window', category: 'Furniture' },
  mat: { name: 'Doormat', category: 'Furniture' },
};
export const PLACEABLE = Object.keys(CATALOGUE) as Placeable[];

/** What there is to place: out in the level, or inside a building. */
/** What Phase 5I has no picture for, or does in another way. */
const NOT_PAINTERLY: readonly string[] = ['cabin', 'sunbeam', 'door'];
export const offered = (k: Placeable, indoors: boolean, look: Look = 'valley') => (!indoors && (look === 'painterly' ? isPlant(k) || NOT_PAINTERLY.includes(k) : isFlora(k) || isAir(k)) ? false : look !== 'twilight' && isTwilightOnly(k) ? false : indoors ? k !== 'stairs' && k !== 'bridge' && k !== 'start' && isIndoors(k) : !(FURNITURE_KINDS as string[]).includes(k));

export function search(query: string, category: Category, indoors = false, look: Look = 'valley'): Placeable[] {
  const q = query.trim().toLowerCase();
  return PLACEABLE.filter((k) => offered(k, indoors, look) && (q ? `${CATALOGUE[k].name} ${CATALOGUE[k].category}`.toLowerCase().includes(q) : CATALOGUE[k].category === category));
}
