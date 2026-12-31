// The tools and everything that can be placed, in the words the editor uses.

import { AIR, AIR_KINDS, isAir, type AirKind } from '../world/painterly/air';
import { isLib, type LibId } from '../library/card';
import { flora, headOf, FLORA, FLORA_IDS, isFlora, isUnknown, type FloraId } from '../world/painterly/pack';
import { isIndoors, isPlant, type Look, type Thing } from '../world/levelFile';
import { isTwilightOnly } from '../world/valleyNature';
import { FURNITURE_KINDS } from '../world/rooms';
import { isClimb, type Placeable } from './edit';

export type ToolId = 'select' | 'land' | 'nature' | 'build' | 'enemies' | 'goals' | 'story' | 'effects' | 'erase';
/** What a tool is doing. Land and Nature do several things, one behind each tab. */
export type Mode = Exclude<ToolId, 'land' | 'nature'> | 'ground' | 'height' | 'trail' | 'random' | 'snow' | 'plants' | 'single' | 'limits';

/** In the order a level is built. A line in the row stands before each `group`. The number keys follow this order. */
export const TOOLS: { id: ToolId; name: string; icon: string; group?: true }[] = [
  { id: 'select', name: 'Select', icon: '<path d="m6 3 12 9-6 1.2L9 19z"/>' },
  { id: 'land', name: 'Land', icon: '<path d="M3 17l5-3 4 2.5L21 11v5l-9 5-9-4zM12 10V3M9 6l3-3 3 3"/>', group: true },
  { id: 'nature', name: 'Nature', icon: '<path d="M12 21v-9M12 13C12 8.5 9 6 4 6c0 4.5 3 7 8 7zM12 10.5C12 6 15 3.5 20 3.5c0 4.5-3 7-8 7z"/>' },
  { id: 'build', name: 'Build', icon: '<path d="M4 20V11l8-6 8 6v9zM10 20v-5h4v5"/>' },
  { id: 'enemies', name: 'Enemies', icon: '<path d="M12 12c-2.8 0-5 2.2-5 4.5 0 1.7 1.2 2.5 2.5 2.5 1 0 1.6-.5 2.5-.5s1.5.5 2.5.5c1.3 0 2.5-.8 2.5-2.5 0-2.3-2.2-4.5-5-4.5zM5 9.5v1.5M9.5 5v2M14.5 5v2M19 9.5v1.5"/>', group: true },
  { id: 'goals', name: 'Goals', icon: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>' },
  { id: 'story', name: 'Story', icon: '<path d="M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5"/>' },
  { id: 'effects', name: 'Effects', icon: '<path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8zM19 16v4M17 18h4M5 4v3M3.5 5.5h3"/>' },
  { id: 'erase', name: 'Erase', icon: '<path d="m9 19-5-5L14 4l6 6-9 9zM8.5 9.5l6 6M9 19h11"/>', group: true },
];

const TOOL_OF: Partial<Record<Mode, ToolId>> = { ground: 'land', height: 'land', trail: 'land', random: 'land', snow: 'land', plants: 'nature', single: 'nature', limits: 'story' };
export const toolOf = (m: Mode): ToolId => TOOL_OF[m] ?? (m as ToolId);

/** Inside a building Land lays the floor, and nothing grows. */
export const toolsFor = (indoors: boolean) => TOOLS.filter((t) => !indoors || t.id !== 'nature');
export const nameIn = (id: ToolId, indoors: boolean) => (id === 'land' && indoors ? 'Floor' : TOOLS.find((t) => t.id === id)!.name);

const HINTS: Record<Mode, string> = {
  select: 'Click something to change it|⇧ drag copies|⌘ drag chooses several',
  ground: 'Drag to paint|⌥ click uses what is under the pointer',
  height: 'Hold and drag up or down|⇧ click lowers one step',
  random: 'Pick one of the pictures on the right to try it',
  trail: 'Drag to draw where the squad should walk',
  snow: 'Drag to paint snow|⌥ click uses the depth under the pointer',
  plants: 'Drag to plant. The plants follow the settings after',
  single: 'Pick something on the right, or click one that is there',
  build: 'Pick something on the right, or click one that is there',
  enemies: 'Pick one on the right, or click one that is there',
  goals: 'Pick one on the right, or click one that is there',
  story: 'Pick one on the right, or click one that is there',
  limits: 'Draw round where the squad can\'t go or has to stay, or click one that is there',
  effects: 'Pick light, air or sound on the right, or click one that is there',
  erase: 'Click or drag over what should go|⌥ click takes only that kind|⇧ drag up or down changes the size',
};
/** The eraser, while it marks what goes. */
export const markHint = (how: 'brush' | 'box' | 'shape' | 'patch', drawing: boolean) => (drawing ? 'Come near the yellow start to close it|⌫: last corner|Esc lets it go' : how === 'patch' ? 'Click a tree, a bush or a rock to mark all of them that stand close|Drag moves the view' : how === 'box' ? 'Drag a box over what should go|⌥ drag keeps a part' : 'Draw round what should go, or click corner by corner|⌥ drag keeps a part');
/** The same where a brush paints or picks what was drawn round. */
export const roundHint = (how: 'box' | 'shape', drawing: boolean) => (drawing ? markHint(how, true) : how === 'box' ? 'Drag a box over the land' : 'Draw round the land, or click corner by corner');
/** The same for no-go areas. */
export const limitHint = (drawing: boolean, picked: boolean, key?: string) => (drawing ? markHint('shape', true) : picked ? `Drag it to move it, or pull its corners|${key ? `${key}: removes it|` : ''}Esc lets go` : HINTS.limits);
const INSIDE: Partial<Record<Mode, string>> = { select: 'Click something to change it, or drag it', ground: 'Drag to lay floor. The walls follow by themselves' };
/** A name in the middle of a sentence. */
export const lower = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
/** What to do now, in the parts hint.ts draws. `hand`: what the next click places, by name. */
/** How what is in the hand goes by the grid. `on`: Snap to grid is on. `key` turns it on and off. */
export interface Lines { loose: boolean; on: boolean; key: string }
/** `key` flips what is in the hand, if it has two sides, or turns it when it has more (`turns`). */
const flipText = (key?: string, turns = false) => (key ? `|${key}: ${turns ? 'turns' : 'flips'} it` : '');
const gridText = (g?: Lines) => (!g ? '' : !g.loose ? '|Always on the grid' : `${g.key ? `|${g.key}: turns snap ${g.on ? 'off' : 'on'}` : ''}|⇧ ${g.on ? 'places it freely' : 'snaps this one'}`);
export const hintOf = (m: Mode, indoors: boolean, look?: Look, plant = 'Return', hand?: string, grid?: Lines, flip?: string, turns = false) => (hand ? `Click the ${indoors ? 'floor' : 'level'} to place the ${lower(hand)}${flipText(flip, turns)}${gridText(grid)}|Esc stops` : (indoors && INSIDE[m]) || (look === 'painterly' && m === 'plants' ? `Drag to pick an area${plant ? `|${plant}: plants it` : ''}|Esc lets it go` : HINTS[m]));

/** The Painterly Twilight has more plants than one page holds. */
export const PLANT_CATEGORIES = ['Trees', 'Bushes', 'Rocks', 'Small'] as const;
/** What there is to build with from the asset library. */
export const BUILD_CATEGORIES = ['Props', 'Buildings'] as const;
export type Category = 'Plants' | (typeof PLANT_CATEGORIES)[number] | (typeof BUILD_CATEGORIES)[number] | 'Build' | 'Furniture' | 'Enemies' | 'Squad' | 'Secrets' | 'Story' | 'Sound' | 'Air';

const FLORA_KINDS = { tree: 'Trees', sapling: 'Bushes', understory: 'Bushes', stone: 'Rocks', deadwood: 'Rocks', detail: 'Small', prop: 'Props', building: 'Buildings' } as const;
const OWN_NAMES: Record<string, string> = { 'twilight-moss-boulder': 'Mossy boulder', 'twilight-slate-outcrop': 'Slate rocks', 'twilight-moss-stone': 'Mossy stone', 'twilight-pinecone': 'Pine cone' };
const wording = (id: string) => OWN_NAMES[id] ?? id.replace('twilight-', '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const FLORA_NAMES = Object.fromEntries(FLORA_IDS.map((id) => [id, { name: wording(id), category: FLORA_KINDS[flora(id).category] }])) as Record<(typeof FLORA_IDS)[number], { name: string; category: Category }>;
const AIR_NAMES = Object.fromEntries(AIR_KINDS.map((k) => [k, { name: AIR[k].name, category: 'Air' }])) as Record<AirKind, { name: string; category: Category }>;

type OwnKind = Exclude<Placeable, LibId>;
const OWN: Record<OwnKind, { name: string; category: Category }> = {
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
  slope: { name: 'Slope', category: 'Build' },
  gentle: { name: 'Gentle slope', category: 'Build' },
  bridge: { name: 'Bridge', category: 'Build' },
  cabin: { name: 'Cabin', category: 'Build' },
  lantern: { name: 'Lantern', category: 'Build' },
  campfire: { name: 'Campfire', category: 'Build' },
  sunbeam: { name: 'Sunbeam', category: 'Air' },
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
  treat: { name: 'Cat treat', category: 'Secrets' },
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
/** What the editor has by itself. */
export const PLACEABLE = Object.keys(OWN) as OwnKind[];
/** That and what is in the asset library now. Of what has several looks: the one the others belong to. */
export const placeables = (): Placeable[] => [...PLACEABLE, ...[...FLORA.keys()].filter((k): k is LibId => isLib(k) && headOf(k) === k).sort((a, b) => CATALOGUE[a].name.localeCompare(CATALOGUE[b].name))];
const shelved = (k: LibId) => ({ name: FLORA.get(k)?.card?.name ?? `Missing: ${k.slice(4)}`, category: FLORA_KINDS[flora(k).category] as Category });
/** The name and the home of everything. The library changes while the editor runs, so it is asked each time. */
export const CATALOGUE = new Proxy(OWN, { get: (own, k) => (isLib(k) ? shelved(k) : own[k as OwnKind]) }) as Record<Placeable, { name: string; category: Category }>;

/** Everything has one home: the tool that puts it down. */
const HOME: Record<Category, Mode> = { Plants: 'single', Trees: 'single', Bushes: 'single', Rocks: 'single', Small: 'single', Props: 'build', Buildings: 'build', Build: 'build', Furniture: 'build', Enemies: 'enemies', Squad: 'goals', Secrets: 'goals', Story: 'story', Sound: 'effects', Air: 'effects' };
export const homeOf = (k: Placeable): Mode => HOME[CATALOGUE[k].category];

/** What Phase 5I has no picture for, or does in another way. */
const NOT_PAINTERLY: readonly string[] = ['cabin', 'sunbeam', 'door'];
/** What there is to place: out in the level, or inside a building. */
export const offered = (k: Placeable, indoors: boolean, look: Look = 'valley'): boolean => (isLib(k) ? !indoors && look === 'painterly' && !isUnknown(k) && !flora(k).card!.retired && !flora(headOf(k)).card?.retired : !indoors && (look === 'painterly' ? isPlant(k) || NOT_PAINTERLY.includes(k) : isFlora(k) || isAir(k) || k === 'slope' || k === 'gentle') ? false : look !== 'twilight' && isTwilightOnly(k) ? false : indoors ? !isClimb(k) && k !== 'bridge' && k !== 'start' && isIndoors(k as Thing['kind']) : !(FURNITURE_KINDS as string[]).includes(k));

export const inCategory = (category: Category, indoors = false, look: Look = 'valley') => placeables().filter((k) => CATALOGUE[k].category === category && offered(k, indoors, look));
export const nameFor = (k: Placeable, look: Look) => (look === 'twilight' && k === 'heather' ? 'Berry bush' : CATALOGUE[k].name);
