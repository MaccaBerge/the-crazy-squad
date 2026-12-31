// The game's own pictures, loaded for the editor's canvas. One set for the whole editor; the look picks the terrain sheets.

import type { AnimsFile } from '../art/sprites';
import { DOG_KINDS, type DogKind } from '../dogs/kinds';
import { TILE } from '../world/constants';
import { LIGHT_ART, paintLight } from '../world/lightArt';
import { LIGHT_KINDS, type LampColour, type LightKind } from '../world/lighting';
import type { Look, ThingKind } from '../world/levelFile';
import { FRAMES, FURNITURE_KINDS, furnitureFrame, type Frame } from '../world/rooms';
import { paintTall, TUFT } from '../world/tallGrass';
import { STORY_KINDS } from '../world/story';
import { paintPickup, PICKUP_KINDS } from '../world/pickups';
import { recolour, type PlantColour } from '../world/plants';
import { isTwilightOnly, paintTufts, plantArt, ROOTED, rootOut, valleyArt, type ValleyArt } from '../world/valleyNature';
import { paintGroup } from './enemyPanel';
import { CHEST, CRACKS, paintChest, paintCracks } from '../world/secretArt';
import { SOUND_KINDS } from '../world/levelSound';
import { TALL_COLOURS, type Floor } from '../world/twilight';
import { loadTwilight, twilit } from './twilightArt';
import { AIR_KINDS } from '../world/painterly/air';
import { isLib, type LibId } from '../library/card';
import { pictureOf } from '../library/pictures';
import { FLORA, isFlora, sheetFile } from '../world/painterly/pack';
import { layOut, paintPoses, poseCut, POSE_SHEET } from '../world/painterly/poses';
import { withTilesets } from '../world/painterly/tilesetArt';
import { SET_KINDS, tilesets } from '../world/painterly/tilesets';
import { paintAir } from './airPanel';
import { paintSound } from './soundPanel';
import { paintStory } from './storyArt';

export type Picture = HTMLImageElement | HTMLCanvasElement;
/** Part of a picture: where, and how big. */
export type Cut = { img: Picture; x: number; y: number; w: number; h: number };

/** The cards for a hidden path (half there) and a cracked wall. */
const ghost = (tree: Picture) => canvas(tree.width, tree.height, (ctx) => { ctx.globalAlpha = 0.45; ctx.drawImage(tree, 0, 0); ctx.globalAlpha = 1; ctx.beginPath(); ctx.rect(0, 0, tree.width / 2, tree.height); ctx.clip(); ctx.drawImage(tree, 0, 0); });
const wallCard = (top: Picture, ledge: Picture, cracks: Picture) => canvas(64, 64, (ctx) => { for (const [img, h] of [[top, 32], [ledge, 64], [cracks, 64]] as const) ctx.drawImage(img, 0, 0, 64, h, 0, 0, 64, h); });

const loadFrom = (url: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error(`Could not load ${url}`));
  img.src = url;
});
const load = (path: string) => loadFrom(import.meta.env.BASE_URL + path);

function canvas(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d', { willReadFrequently: true })!);
  return c;
}

const diamond = () => canvas(2 * TILE + 4, TILE + 4, (ctx) => {
  for (const [colour, width] of [['#241520', 3], ['#ffc83d', 1]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x, y] of [[0, -8], [16, 0], [0, 8], [-16, 0], [0, -8]]) ctx.lineTo(x + 18, y + 10);
    ctx.stroke();
  }
});
/** A checkpoint's flag as LevelScene draws it, its pole on the left. */
const flag = () => canvas(14, 26, (ctx) => {
  ctx.fillStyle = '#3a3340';
  ctx.fillRect(0, 2, 2, 24);
  const pennant = (x: number, top: number, w: number, h: number) => { for (let y = 0; y < h; y++) ctx.fillRect(x, top + y, Math.round(w * (1 - Math.abs(2 * (y + 0.5) / h - 1))), 1); };
  pennant(1, 1, 12, 10);
  ctx.fillStyle = '#e4483f';
  pennant(2, 3, 9, 6);
});

/** Where a sunbeam falls: a small sun on the ground with a ray coming down to it. */
const sunMark = () => canvas(30, 56, (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, 44);
  g.addColorStop(0, '#ffd97a00');
  g.addColorStop(1, '#ffd97a90');
  ctx.fillStyle = g;
  ctx.fillRect(9, 0, 12, 44);
  for (const [colour, r] of [['#241520', 7], ['#ffc83d', 5.5], ['#fff1bd', 3]] as const) (ctx.fillStyle = colour), ctx.beginPath(), ctx.arc(15, 44, r, 0, 7), ctx.fill();
  for (let i = 0; i < 8; i++) for (const [colour, w] of [['#241520', 4], ['#ffc83d', 2]] as const) {
    const a = i * Math.PI / 4;
    (ctx.strokeStyle = colour), (ctx.lineWidth = w), ctx.beginPath(), ctx.moveTo(15 + Math.cos(a) * 8, 44 + Math.sin(a) * 8), ctx.lineTo(15 + Math.cos(a) * 11, 44 + Math.sin(a) * 11), ctx.stroke();
  }
});

/** The pictures of Phase 5I, with the plants in every bend, and Codex's water. */
async function loadPainterly() {
  const [a, b, trees, props, details, pass, water] = await Promise.all((['terrain-0', 'terrain-1', 'trees', 'props', 'details', 'twilight-pass', 'water'] as const).map((n) => load(sheetFile(n))));
  const sets = new Map(await Promise.all(SET_KINDS.flatMap(tilesets).map(async (s) => [s, await load(s.file).catch(() => undefined)] as const)));
  const loaded = new Map<LibId, { url: string; img: HTMLImageElement | undefined }>();
  /** The pictures of the asset library, in the plants' sheet with the others. Again after each change of the library. `trying`: one that is only being looked at. */
  async function restock(trying?: { id: LibId; img: CanvasImageSource }) {
    const ids = [...FLORA.keys()].filter(isLib).filter((id) => id !== trying?.id);
    await Promise.all(ids.map(async (id) => {
      const url = pictureOf(id);
      if (loaded.get(id)?.url !== url) loaded.set(id, { url, img: await loadFrom(url).catch(() => undefined) });
    }));
    layOut(trying ? [...[...FLORA.keys()].filter((id) => id !== trying.id), trying.id] : FLORA.keys(), trying?.id);
    out.poses = canvas(POSE_SHEET.w, POSE_SHEET.h, (ctx) => paintPoses(ctx, { trees, props, details }, (id) => (id === trying?.id ? trying.img : loaded.get(id as LibId)?.img)));
  }
  const contact: Cut = { img: canvas(18, 6, (ctx) => { ctx.fillStyle = '#070e28'; for (let y = 0; y < 6; y++) { const w = Math.round(9 * Math.sqrt(1 - ((y - 2.5) / 3) ** 2)); ctx.fillRect(9 - w, y, 2 * w, 1); } }), x: 0, y: 0, w: 18, h: 6 };
  const out = { 'terrain-0': a as Picture, 'terrain-1': b as Picture, 'twilight-pass': withTilesets(pass, (s) => sets.get(s)), water: water as Picture, poses: water as Picture, contact, restock };
  await restock();
  return out;
}

export async function loadArt() {
  const iso = (n: string) => load(`assets/iso/${n}.png`);
  const [meadow, summerMeadow, banks, summerBanks, ledge, crossing, cabin, rooms, squad, anims, plants, dogs] = await Promise.all([
    iso('pixellab'), iso('summer-meadow'), iso('banks'), iso('summer-banks'), iso('ledge'), iso('crossing'), iso('cabin'), iso('rooms'),
    load('assets/sprites/marcus.png'),
    fetch(`${import.meta.env.BASE_URL}assets/sprites/marcus.anims.json`).then((r) => r.json() as Promise<AnimsFile>),
    Promise.all(valleyArt.map(iso)),
    Promise.all(DOG_KINDS.map((k) => load(`assets/dogs/${k}.png`))),
  ]);
  const terrain: Record<Look, { valley: Picture; banks: Picture }> = { valley: { valley: meadow, banks }, summer: { valley: summerMeadow, banks: summerBanks }, twilight: { valley: meadow, banks: twilit(banks, false) }, painterly: { valley: meadow, banks } }; // the last one draws its own
  const painterly = await loadPainterly();
  const dusk = await loadTwilight(load), colder = { ledge: twilit(ledge, false), crossing: twilit(crossing, true) };
  const whole = (img: Picture): Cut => ({ img, x: 0, y: 0, w: img.width, h: img.height });
  const sheet = (img: Picture, w: number, h: number) => (frame: number): Cut => {
    const across = Math.floor(img.width / w);
    return { img, x: frame % across * w, y: Math.floor(frame / across) * h, w, h };
  };
  const room = (frame: Frame): Cut => { const { x, y, w, h } = FRAMES[frame]; return { img: rooms, x, y, w, h }; };
  const rooted = valleyArt.map((kind, i) => !ROOTED.includes(kind) ? plants[i] : canvas(plants[i].width, plants[i].height, (ctx) => {
    ctx.drawImage(plants[i], 0, 0);
    const data = ctx.getImageData(0, 0, plants[i].width, plants[i].height);
    rootOut(kind, data);
    ctx.putImageData(data, 0, 0);
  }));
  const coloured = new Map<string, Cut>();
  /** A plant with other leaves. */
  const plant = (kind: ValleyArt, colour: PlantColour = 'natural', look: Look = 'valley'): Cut => {
    const twilight = look === 'twilight' || isTwilightOnly(kind), key = kind + colour + twilight, from = twilight ? dusk.plants[kind] : rooted[(valleyArt as readonly string[]).indexOf(kind)];
    let cut = coloured.get(key);
    if (!cut) coloured.set(key, (cut = whole(colour === 'natural' ? from : canvas(from.width, from.height, (ctx) => {
      ctx.drawImage(from, 0, 0);
      const data = ctx.getImageData(0, 0, from.width, from.height);
      recolour(kind, data.data, colour);
      ctx.putImageData(data, 0, 0);
    }))));
    return cut;
  };
  const contact = (size: number) => canvas(size * 2, Math.ceil(size * 0.34) * 2, (ctx) => {
    ctx.fillStyle = '#102315';
    ctx.ellipse(size, Math.ceil(size * 0.34), size, size * 0.34, 0, 0, 7);
    ctx.fill();
  });
  const cracks = paintCracks();
  const lights = new Map<string, ReturnType<typeof sheet>>();
  const light = (k: LightKind, frame: number, colour: LampColour = 'amber') => {
    const key = `${k}:${colour}`;
    if (!lights.has(key)) lights.set(key, sheet(paintLight(k, colour), LIGHT_ART[k].w, LIGHT_ART[k].h));
    return lights.get(key)!(frame);
  };
  /** A light that is burning, as one picture. */
  const burning = (k: LightKind) => canvas(LIGHT_ART[k].w, LIGHT_ART[k].h, (ctx) => { for (const f of [0, 1]) { const c = light(k, f); ctx.drawImage(c.img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h); } });
  const blades = (colours?: readonly string[]) => sheet(canvas(TUFT.poses * TUFT.w, TUFT.variants * TUFT.h, (ctx) => paintTall(ctx, colours)), TUFT.w, TUFT.h);
  const tall = { valley: blades(), twilight: blades(TALL_COLOURS) }, tufts = { valley: sheet(canvas(512, 32, paintTufts), 64, 32), twilight: sheet(dusk.tufts, 64, 32) };
  const set = (look: Look) => (look === 'twilight' ? 'twilight' : 'valley');
  const standing = squad.width / 32, idle = anims.anims['idle-down'].frames[0];

  return {
    valley: (look: Look, frame: number) => (look === 'twilight' ? dusk.sample(frame & 15) : sheet(terrain[look].valley, 64, 32)(frame)),
    /** A tile of a kind of ground only the twilight look has. */
    floor: (kind: Floor) => dusk.sample(kind),
    /** The pixels the twilight ground is painted from. */
    field: dusk.field,
    banks: (look: Look, frame: number) => sheet(terrain[look].banks, 64, 32)(frame),
    plant,
    ledge: (frame: number, look: Look = 'valley') => sheet(look === 'twilight' ? colder.ledge : ledge, 64, 64)(frame),
    crossing: (frame: number, look: Look = 'valley') => sheet(look === 'twilight' ? colder.crossing : crossing, 64, 64)(frame),
    tufts: (frame: number, look: Look) => tufts[set(look)](frame),
    /** The cracks of a wall nobody has hit yet. */
    cracks: { ...whole(cracks), w: CRACKS.w },
    /** A tuft of tall grass, upright. */
    tall: (variant: number, look: Look) => tall[set(look)](variant * TUFT.poses + TUFT.upright),
    contact: { 36: whole(contact(36)), 21: whole(contact(21)), 15: whole(contact(15)) },
    /** A light's body (0) or a frame of its flame (1 to 8). */
    light,
    painterly,
    /** A piece of a room: floor, wall or furniture. */
    room,
    /** A dog that looks one of eight ways, from right on with the clock. */
    dog: (k: DogKind, way: number) => sheet(dogs[DOG_KINDS.indexOf(k)], 32, 32)(way),
    /** What stands for a thing. Dogs and the squad are one idle frame. */
    thing: new Proxy(Object.fromEntries([
      ['cabin', whole(cabin)],
      ['exit', whole(diamond())],
      ['checkpoint', whole(flag())],
      ['start', { img: squad, x: idle % standing * 32, y: Math.floor(idle / standing) * 32, w: 32, h: 32 }],
      ...plantArt.map((k) => [k, plant(k)]),
      ...LIGHT_KINDS.map((k) => [k, whole(burning(k))]),
      ['sunbeam', whole(sunMark())],
      ...SOUND_KINDS.map((k) => [k, whole(paintSound(k))]),
      ...STORY_KINDS.map((k) => [k, whole(paintStory(k))]),
      ...AIR_KINDS.map((k) => [k, whole(paintAir(k))]),
      ['group', whole(paintGroup())],
      ['hidden', whole(ghost(rooted[valleyArt.indexOf('spruce')]))],
      ['wall', whole(wallCard(meadow, ledge, cracks))],
      ['chest', { ...whole(paintChest()), w: CHEST.w }],
      ...PICKUP_KINDS.map((k) => [k, whole(paintPickup(k))]),
      ...FURNITURE_KINDS.map((k) => [k, room(furnitureFrame({ kind: k }).frame)]),
      ...DOG_KINDS.map((k, i) => [k, sheet(dogs[i], 32, 32)(1)]), // facing down-right
    ]) as Record<ThingKind, Cut>, { get: (own, k) => (isFlora(k) ? { img: painterly.poses, ...poseCut(k) } : own[k as ThingKind]) }), // the library's change while the editor runs
  };
}
export type Art = Awaited<ReturnType<typeof loadArt>>;
