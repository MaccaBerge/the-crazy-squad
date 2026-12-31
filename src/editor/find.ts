// Finds anything in the editor by everyday words: things to place, tools and settings. No screen, so it has tests.

import type { CheckView } from './checkView';
import { isLib, type LibId } from '../library/card';
import { flora, MATERIALS } from '../world/painterly/pack';
import type { Look } from '../world/levelFile';
import type { Ground, Placeable } from './edit';
import { CATALOGUE, homeOf, nameFor, nameIn, offered, placeables, toolOf, type Category, type Mode } from './tools';

export type SettingsTab = 'sky' | 'weather' | 'sound' | 'size' | 'look' | 'plan' | 'fresh';
/** Where the search leads. */
export interface Place { mode?: Mode; pull?: 'climb' | 'hill'; tab?: 'area' | 'keep' | 'wild'; thing?: Placeable; ground?: Ground; settings?: SettingsTab; checks?: true; over?: CheckView; numbers?: true; special?: true; editor?: 'keys' | 'people' | 'mac' | 'news'; report?: true; art?: true; share?: true; plan?: true; snap?: true; hear?: true }
export interface Entry { name: string; where: string; words: string; /** What kind of thing it is, in general words. */ kind?: string; to: Place }

/** The general words for each kind, on top of its name. */
const KINDS: Record<Category, string> = {
  Plants: 'plant nature forest', Trees: 'tree wood forest plant nature', Bushes: 'bush shrub plant nature forest', Rocks: 'nature forest', Small: 'small detail decoration nature ground',
  Props: 'prop object decoration', Buildings: 'building house structure', Build: 'building structure', Furniture: 'furniture room inside house', Enemies: 'enemy dog bad guy fight monster', Squad: 'goal squad', Secrets: 'secret hidden find reward goal',
  Story: 'story', Sound: 'sound audio noise effect', Air: 'light air effect atmosphere',
};
/** More words for each thing. A new thing needs its own here before the editor builds. */
export const WORDS: Record<Exclude<Placeable, LibId>, string> = {
  spruce: 'tree conifer evergreen christmas', birch: 'tree leaf', fern: 'bush', heather: 'bush flower', granite: 'rock stone', oak: 'tree leaf', pine: 'tree conifer evergreen',
  sapling: 'tree young conifer', 'young-birch': 'tree young leaf', shrub: 'bush', blueberry: 'bush berry fruit', juniper: 'bush conifer', boulder: 'rock stone big', stones: 'rock',
  stump: 'tree dead wood', log: 'tree dead wood trunk', snag: 'dead wood',
  'k9-cop': 'police', bruiser: 'big strong', 'heavy-gunner': 'gun shoot big', 'long-shot': 'sniper gun shoot', 'mad-bomber': 'bomb explode', group: 'wave ambush pack many',
  stairs: 'steps climb height', slope: 'ramp hill climb height steep', gentle: 'ramp hill climb height easy', bridge: 'cross water river', cabin: 'house home hut door inside', lantern: 'lamp light', campfire: 'fire light lamp camp warm', sunbeam: 'sun ray shaft',
  scene: 'talk dialogue speech cutscene camera', hack: 'puzzle computer switch', repair: 'puzzle engine switch', freeze: 'puzzle pipe water ice switch', gate: 'door lock block', crossing: 'water frozen bridge way',
  hidden: 'way passage tree cliff', wall: 'break rock cliff', chest: 'treasure box health power', treat: 'collect fish food',
  'sound-river': 'water', 'sound-falls': 'water', 'sound-wind': 'weather', 'sound-fire': 'campfire', 'sound-birds': 'animal day', 'sound-crickets': 'insect animal night',
  start: 'begin spawn player', checkpoint: 'save flag respawn', exit: 'end finish door', heal: 'health food life',
  bed: 'sleep', bookcase: 'shelf books', shelf: 'books storage', fireplace: 'fire light lamp warm', table: 'desk', stool: 'chair seat', crate: 'box storage', barrel: 'storage', plant: 'flower', rug: 'carpet', window: 'glass wall', mat: 'door exit way out',
  'air-beam': 'sun sunbeam ray', 'air-moon': 'moon night', 'air-canopy': 'shadow dark leaves tree', 'air-mist': 'fog haze', 'air-depth': 'fog haze mist', 'air-flies': 'insect bug glow',
  'twilight-spruce': 'conifer evergreen christmas', 'twilight-windswept-pine': 'conifer evergreen', 'twilight-silver-birch': 'leaf', 'twilight-old-oak': 'leaf big', 'twilight-round-shrub': 'round',
  'twilight-young-spruce': 'tree conifer sapling', 'twilight-young-birch': 'tree leaf sapling', 'twilight-fern': 'green', 'twilight-blueberry': 'berry fruit', 'twilight-berry-bush': 'berry fruit',
  'twilight-juniper': 'conifer', 'twilight-leaning-pine': 'tree conifer evergreen', 'twilight-moss-boulder': 'rock stone big', 'twilight-slate-outcrop': 'rock stone cliff', 'twilight-stump': 'tree dead wood',
  'twilight-fallen-log': 'tree dead wood trunk', 'twilight-bare-snag': 'tree dead wood', 'twilight-exposed-roots': 'tree dead wood', 'twilight-broken-trunk': 'tree dead wood log', 'twilight-loose-stones': 'rock stone',
  'twilight-grass-tuft': 'plant', 'twilight-grass-clump': 'plant', 'twilight-reeds': 'plant grass water', 'twilight-arching-fern': 'plant', 'twilight-curled-fern': 'plant',
  'twilight-maple-leaves': 'leaf autumn', 'twilight-oak-leaf': 'leaf autumn', 'twilight-pebbles': 'rock stone', 'twilight-flat-slate': 'rock stone', 'twilight-moss-stone': 'rock stone',
  'twilight-twig': 'branch stick wood', 'twilight-toadstools': 'mushroom plant', 'twilight-wildflowers': 'flower plant', 'twilight-herb': 'flower plant', 'twilight-pinecone': 'cone',
  'twilight-branch': 'stick twig wood',
};

const GROUNDS: Record<Ground, [name: string, words: string]> = {
  grass: ['Grass', 'lawn green'], path: ['Path', 'dirt road way trail'], water: ['Water', 'river lake sea stream pond'], tall: ['Tall grass', 'plant sway'],
  deep: ['Forest floor', 'dark leaves'], earth: ['Packed earth', 'dirt soil mud'], rock: ['Rock', 'stone'], wet: ['Wet ground', 'mud swamp'],
  'forest-grass': ['Forest grass', 'lawn green'], 'deep-floor': ['Deep forest', 'floor dark leaves'], 'packed-earth': ['Packed earth', 'dirt soil mud'], trail: ['Trail', 'path road dirt way'],
  'rocky-ground': ['Rocky ground', 'rock stone'], 'wet-ground': ['Wet ground', 'mud swamp'],
};
const LAND: Record<Look, readonly Ground[]> = { valley: ['grass', 'path', 'water', 'tall'], summer: ['grass', 'path', 'water', 'tall'], twilight: ['grass', 'deep', 'path', 'earth', 'rock', 'wet', 'water', 'tall'], painterly: [...MATERIALS, 'water'] };

/** Tools and settings, with the names they had before too. */
const REST: [name: string, words: string, to: Place, only?: 'old' | 'painterly'][] = [
  ['Move something', 'select drag', { mode: 'select' }],
  ['Copy an area', 'paste stamp saved areas select', { mode: 'select' }],
  ['Mountain', 'hill peak ridge height land rock cliffs raise natural', { mode: 'height', pull: 'hill' }, 'painterly'],
  ['Path that climbs', 'climb winding slope ramp hillside mountain trail bends up', { mode: 'height', pull: 'climb' }, 'painterly'],
  ['Raise or lower the land', 'height hill cliff pull level flat terrain', { mode: 'height' }],
  ['Random landscape', 'land terrain generate generator randomize randomise make automatic hills river lake forest valley mountains ideas world map new', { mode: 'random' }, 'painterly'],
  ['Trail through the forest', 'path road way route walk border wall edge limit thick dense trees land hidden secret gap', { mode: 'trail' }, 'painterly'],
  ['No-go area', 'limit border edge wall invisible forbidden stop keep out stay inside in bounds round map squad walk polygon shape box message says story', { mode: 'limits' }],
  ['Snow', 'winter cold white ice frost season amount line mountain tops bare melt', { mode: 'snow' }],
  ['Plant a whole area', 'plants brush forest grove trees bushes nature', { mode: 'plants', tab: 'area' }],
  ['Protect ground', 'nature keep clear plants', { mode: 'plants', tab: 'keep' }, 'painterly'],
  ['Wild plants', 'nature grow scatter ferns tufts daisies', { mode: 'plants', tab: 'wild' }, 'old'],
  ['Erase', 'delete remove rubber eraser clear many brush size shape round square', { mode: 'erase' }],
  ['Brush size', 'bigger smaller wide large round square box shape fill paint slider', { mode: 'ground' }],
  ['Erase inside a shape', 'draw polygon lasso area corners freehand delete remove', { mode: 'erase' }],
  ['Erase a patch', 'group cluster same kind near together thin out delete remove', { mode: 'erase' }],
  ['Take away ground', 'erase delete remove tiles hole gap void land floor', { mode: 'erase' }],
  ['Time of day', 'hour light sky dawn sun evening night twilight clock', { settings: 'sky' }],
  ['Light of the whole level', 'mood warmth brightness haze shadows sunbeams shafts', { settings: 'sky' }],
  ['Mist everywhere', 'fog haze sky', { settings: 'sky' }],
  ['Fireflies everywhere', 'motes light sky', { settings: 'sky' }],
  ['When lamps are lit', 'light lantern sky', { settings: 'sky' }],
  ['Rain, wind and leaves', 'weather storm snowfall drizzle clouds puddle wet reflection leaf falling blowing autumn', { settings: 'weather' }],
  ['Music', 'song sound track', { settings: 'sound' }],
  ['Nature sounds', 'sound birds crickets water', { settings: 'sound' }],
  ['Make the level bigger or smaller', 'size resize expand extend grow larger shrink cut crop trim world map land add edge frame new forest meadow water', { settings: 'size' }],
  ['Bring this level up to date', 'new features newest older old update upgrade modern latest missing add', { settings: 'fresh' }],
  ['Look of the level', 'art style valley summer twilight', { settings: 'look' }, 'old'],
  ['Shortcuts', 'keyboard keys hotkeys controls change editor settings', { editor: 'keys' }],
  ['People and access', 'invite christian friend permission admin who may shared project account', { editor: 'people' }],
  ['This Mac', 'github sign in out connect account art shared folder icloud inbox shared project computer editor settings', { editor: 'mac' }],
  ["What's new", 'release notes news changes changed update version build history latest editor settings', { editor: 'news' }],
  ['Share this level', 'save file copy backup download approve ready send game older versions history publish review', { share: true }],
  ['Art library', 'assets new art inbox pictures submit import add chatgpt codex sprites', { art: true }],
  ['Bugs and ideas', 'report bug problem wrong broken error idea wish feature request missing better feedback tell marcus help', { report: true }],
  ['Game plan', 'roadmap episodes story cutscenes clues reveals order levels notes todo to-do progress overview', { plan: true }],
  ['Hear the level', 'sound music on off mute listen audio speaker volume', { hear: true }],
  ['Snap to grid', 'line up align magnet free placing off exact tiles straight', { snap: true }],
  ['Special things', 'where find placed list signs markers enemies dogs effects light air story scenes puzzles gates secrets treats checkpoints sounds lamps no-go areas overview view', { special: true }],
  ['Performance numbers', 'fps frames second speed smooth slow lag stutter performance graph view', { numbers: true }],
  ['Problems', 'checks blocked wrong errors missing', { checks: true }],
  ['Where the squad can walk', 'way route path blocked reach view', { over: 'way' }],
  ['What blocks', 'feet collision blocking hitbox walls view', { over: 'feet' }],
  ['What is in front', 'order depth behind sorting view', { over: 'order' }],
  ['Heights', 'height levels cliffs steps view', { over: 'height' }],
  ['How the dogs run', 'enemies routes chase view', { over: 'dogs' }],
];
const OUTSIDE = (to: Place) => !!to.settings || to.mode === 'height' || to.mode === 'random' || to.mode === 'trail' || to.mode === 'snow' || to.mode === 'limits' || to.mode === 'plants';

export function entries(look: Look, indoors: boolean): Entry[] {
  const place = (to: Place) => (to.art ? 'Art library' : to.plan ? 'Game plan' : to.report ? 'Bugs and ideas' : to.snap || to.hear ? 'Bottom right' : to.share ? 'Share' : to.editor ? 'Settings' : to.checks ? 'Checks' : to.over || to.numbers || to.special ? 'View' : to.settings ? 'Level settings' : nameIn(toolOf(to.mode!), indoors));
  const make = (name: string, words: string, to: Place, kind = ''): Entry => ({ name, kind, words: `${words} ${place(to)}`, where: place(to), to });
  return [
    ...placeables().filter((k) => offered(k, indoors, look)).map((k) => make(nameFor(k, look), isLib(k) ? `art library ${flora(k).card!.words.join(' ')} ${flora(k).card!.group}` : WORDS[k], { mode: homeOf(k), thing: k }, KINDS[CATALOGUE[k].category])),
    ...(indoors ? [] : LAND[look].map((g) => make(GROUNDS[g][0], `ground terrain floor paint ${GROUNDS[g][1]}`, { mode: 'ground', ground: g }))),
    ...REST.filter(([name, , to, only]) => (!only || (only === 'painterly') === (look === 'painterly')) && (!indoors || (!OUTSIDE(to) && name !== 'Copy an area'))).map(([name, words, to]) => make(name, words, to)),
    ...(indoors ? [make('Floor', 'ground paint wall', { mode: 'ground' }), { name: 'Wood or stone, and light', words: 'room settings brightness dim dark wall', where: 'Room settings', to: { settings: 'sky' as const } }] : []),
  ];
}

/** "Trees" is "tree", and "bushes" is "bush". */
const stem = (w: string) => (w.length > 3 ? w.replace(/(ch|sh|ss|x)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);
const split = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem);

/** Every word typed has to begin a word of the entry. A whole word of its own name counts most, then what kind it is, then any other word, then the start of one. */
export function find(query: string, all: readonly Entry[]): Entry[] {
  const words = split(query), typed = query.trim().toLowerCase();
  if (!words.length) return [];
  const begins = (list: string[], w: string) => list.some((o) => o.startsWith(w));
  return all.flatMap((e, i) => {
    const own = split(e.name), kin = [...own, ...split(e.kind ?? '')], every = [...kin, ...split(e.words)];
    const whole = (list: string[]) => words.every((w) => list.includes(w));
    if (!words.every((w) => begins(every, w))) return [];
    return [{ e, i, rank: e.name.toLowerCase() === typed ? 0 : whole(own) ? 1 : whole(kin) ? 2 : whole(every) ? 3 : words.every((w) => begins(own, w)) ? 4 : 5 }];
  }).sort((a, b) => a.rank - b.rank || a.i - b.i).map(({ e }) => e);
}
/** What it shows before anything is typed. */
export const SUGGESTED = ['Time of day', 'Random landscape', 'Plant a whole area', 'Copy an area', 'Lantern', 'Checkpoint', 'Table', 'Rain, wind and leaves'];
