// The level editor (editor.html): wires the window, the pointer and the keyboard to the level. The rules live elsewhere:
// edit.ts changes levels, document.ts undoes, store.ts keeps them, picture.ts draws, panel.ts shows a tool's options.

import '@fontsource-variable/figtree';
import './editor.css';
import type { Vec } from '../movement';
import { isDogKind } from '../dogs/kinds';
import { asType, headCount, isEnemy, USUAL_SIGHT, type DogType } from '../world/enemies';
import { gateRow, isDoor, isStory } from '../world/story';
import { DRAFT_KEY } from '../world/draft';
import { TILE } from '../world/constants';
import { isHole, project, STEP, surfaceZ, tileAt } from '../world/iso';
import { furnitureBack, hasFloor, roomPlace, seek, type RoomLight, type RoomLook } from '../world/rooms';
import { drawRoomLight } from './roomArt';
import { isPlant, LOOKS, newPainterly, placeId, readLevel, writeLevel, writeSteps, type Level, type LevelFile, type Look, type Thing } from '../world/levelFile';
import { footOf, type Finding, type Way } from '../world/way';
import { loadArt, type Art } from './art';
import { partOf, trace } from './blockLines';
import { Camera, glide, swipe } from './camera';
import { asMoved, canCopy, caughtIn, copiesOf, copyBeside, moveGroup, stampOf, type Moved } from './group';
import { between, cantStamp, landing as landsOn, mirrored, preview, stamp, take, type Area, type Stamp } from './area';
import { NAME } from './areaPanel';
import { Overview } from './overview';
import { drawSigns, nameOver, namesOf, readShown, signAt, signOver, SORTS, specialPanel, specials, writeShown, type Sort, type Special } from './special';
import { joined, LevelDoc, landAt, type Part } from './document';
import { aboutAll } from './nearby';
import { blendIn, blocked, brush, canErase, canFlip, canTurn, climbAt, climbOf, copyNear, facing, fillHoles, flightOf, gridSpot, hasBack, isClimb, nearestStand, onCorners, ONLY_ONE, paint, paintRiver, paintSoil, paintFloor, paintWall, place, remove, sameGround, setHeights, shift, stand, thingAt, turn, type Cell, type Edges } from './edit';
import { newBrush, placeOf, sizeAfter, sizeBeside, SIZES, SizeSwipe, sizeText, type Brush } from './brushSize';
import { builtOn, choose, chooseAll as tickAll, edgeOf, grouped, kindOf, reachOf, startEraser, takenBy, takeOut, wants, type Eraser, type Taken } from './eraser';
import { recount, unfold } from './eraserPanel';
import { EraseTool } from './eraseTool';
import { isFloor } from '../world/twilight';
import { isTwilightOnly } from '../world/valleyNature';
import { isPlaced, lampAct, lightAct } from './lightPanel';
import { isLight } from '../world/lighting';
import { airAct } from './airPanel';
import { asPlanted, guardsOf, letGo, naturedSteps, startNature } from './nature';
import { framed, readTurn, turned } from '../world/painterly/turn';
import { TURNING } from './shapeTool';
import { drawIdea } from './landPanel';
import { bareSteps, enough, IDEAS, ideaSteps, landAct, landCells, landFor, landHint, letLandGo, startLand, wishes } from './landTool';
import { LimitTool } from './limitTool';
import type { Trail } from '../world/trails';
import { trailSteps } from './trail';
import { DEFAULT_MOUNTAIN, Mountain, mountainAct } from './mountain';
import { topsAt } from '../world/soft';
import { cantClimb, climbAct, DEFAULT_CLIMB, layClimb, lookRound, wayAlong, type ClimbWay, type Standing } from './climb';
import { drawn as trailDrawn, letTrailGo, startTrail, strokeBack, trailAct, trailDab, trailHint, trailOn, trailPress } from './trailTool';
import { floraAct, natureAct, turnThing } from './naturePanel';
import { flora, headOf, isFlora, isSolidFlora, looksFacing, nextWay, frontOf } from '../world/painterly/pack';
import { placed as standing } from '../world/painterly/place';
import { isLoose, spotOf } from '../world/offGrid';
import { painterlyCopy } from '../world/painterly/convert';
import { sameSoil, soilAt } from '../world/painterly/soil';
import { groundId, isGround, shaped, tileset, unshaped, type Shape } from '../world/painterly/tilesets';
import { clockText } from '../world/lighting';
import { drawLight } from './lightPreview';
import { moodLight, moodSky, readyMood } from '../world/lighting';
import { inSnow, snowsAt } from '../world/painterly/cover';
import { hasSnow, ICE, paintSnow } from '../world/snow';
import { Panel, type Options } from './panel';
import { drawItems, picture, thingItems, dogWay, type Item } from './picture';
import { Outline, thingUnder } from './under';
import { PainterlyScreen, Scene, viewOf, withOne } from './painterlyPicture';
import { FarPicture } from './far';
import { coloursOf, type Colours } from './small';
import type { View } from '../world/painterly/stage';
import { rectAt, tilesIn, type Rect } from '../world/near';
import { finish, goOn, type Slices } from '../slices';
import { AIR, isAir, usualAir } from '../world/painterly/air';
import { airSpot } from '../world/painterly/moment';
import { askText, nameOf } from './storyPanel';
import { answer, storyAct, wrongAim } from './storyTool';
import { answerEnemy, enemyAct, needs, turnDog, wrongSpot } from './enemyTool';
import { DogViews, gripsOf, pulled, viewEdge, viewTiles, type Grip } from './dogView';
import { disguise, isSecret, riseOf, sameSecret } from '../world/secrets';
import { secretAct } from './secretPanel';
import { isSound, readVoice } from '../world/levelSound';
import { hush, listen } from './listen';
import { Ears } from './ears';
import { isListening, soundAct, voiceAct } from './soundPanel';
import { clearPlants, Planting } from './grow';
import { lookAct, plantAct, startPlants } from './plantPanel';
import { snowAct, snowPaint, type SnowPaint } from './snowPanel';
import { weatherAct } from './weatherPanel';
import { FRESH, freshAct, freshState, missing, type Fresh, Offered, type FreshId } from './fresh';
import { WeatherScreen } from './weatherPreview';
import { drawWay, stopAt, tipOf } from './wayView';
import { heading, moved as slid } from './widgets';
import { steadyCloud, steadyRain } from '../world/levelWeather';
import { TURN, turning, TurningSky } from '../world/turning';
import { airAt, phaseOf } from '../world/painterly/sky';
import { setWaterWay, waterWay, type WaterWay } from '../world/painterly/river';
import { check, checkPanel, checkSteps, drawCheck, VIEWS, viewSwitches, type Checked, type CheckView, type Unfinished } from './checkView';
import { DesktopStore } from './desktop';
import { News, offerUpdate, type AppNow } from './news';
import { BrowserStore, GAME_LEVELS, gameLevel, SAVE_FILE, sampleLevel, saveFile, saveLost, slug, type LevelStore } from './store';
import { CATALOGUE, hintOf, limitHint, markHint, roundHint, homeOf, inCategory, nameIn, nameFor, offered, placeables, TOOLS, toolOf, toolsFor, type Category, type Mode, type ToolId } from './tools';
import { fileFor, reached, stageOf, waiting, wordFor, type Step } from './review';
import { fitBars, keepFitting, leftOut, MoreMenu, startTips, withKey, type Row } from './chrome';
import { clicked, type Choice, type Held } from './listChoice';
import { FOLDER, inOrder, INKS, levelList, levelMenu, menuFoot, sharePanel, shutKey, sorted, withEpisodes, type EpisodeRow, type LevelRow, type MenuShows } from './levelMenu';
import { glimpse } from './miniature';
import { sortable, sorting, type Dropped } from './sort';
import { back, COLOURS, stepped, type FolderStep } from '../../server/folders';
import { Heights } from './heights';
import { Kept } from './kept';
import { Chosen, footRings } from './chosen';
import { Plots, type Found } from './plots';
import { AreaBrush, cornersOf } from './areaBrush';
import { AreaLine, drawArea } from './areaLine';
import { brushOf, howNow } from './brushPanel';
import { hintHtml } from './hint';
import { keepLately, readLately, used, type Chip } from './palette';
import { SettingsDialog, type PageId } from './settingsDialog';
import { pictureOf, ReportDialog } from './reportDialog';
import { Hub } from './github';
import { usedIn } from '../library/pictures';
import { isAhead } from '../library/mine';
import { KeysDialog } from './keysDialog';
import { ArtDialog } from './artDialog';
import { ProjectDialog } from './projectDialog';
import { devLink, type Link } from '../project/link';
import { FolderShelf, newId, Shared, type Shelf } from '../project/sync';
import { inParts, workerPacker } from '../project/packer';
import { Library } from './library';
import { libId } from '../library/card';
import { setTrial, useMine } from '../library/mine';
import { COMMANDS, pressed, whose, type Command } from './shortcuts';
import { appMenu } from './appMenu';
import { SizeTool } from './sizeTool';
import { entries, find, SUGGESTED, type Entry, type SettingsTab } from './find';
import { esc } from './html';
import { numbersOn, setNumbers, startNumbers } from '../numbers';
import { PlanDoor } from '../plan/door';
import * as ask from '../plan/ask';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const LANDING = 260; // ms a placed thing takes to settle

function run(art: Art) {
  const view = $<HTMLCanvasElement>('view'), ctx = view.getContext('2d')!, cam = new Camera(), packer = workerPacker(() => new Worker(new URL('../project/packWorker.ts', import.meta.url), { type: 'module' })), store: LevelStore = window.desktop ? new DesktopStore(window.desktop, packer) : new BrowserStore(import.meta.env.DEV, localStorage, packer);
  const saved = store.load(), levels = saved.levels, { tags } = saved;
  /** `ids`: beside each level, what it is called in the folders. */
  const { ids } = saved.tidy, folders = new FolderShelf(saved.tidy.folders), idOf = (i: number) => tags[i]?.id ?? ids[i], tidy = () => ({ ids: levels.map((_, i) => idOf(i)), folders: folders.kept });
  let open = saved.open, skipped = store.skipped.length ? `${store.skipped.map((n) => `“${n}”`).join(', ')} could not be opened. Nothing is lost: a backup is in the level menu, under “Could not be opened”.` : ''; // until it is read
  const doc = new LevelDoc(levels[open], edited, refused);
  const o: Options = { mode: 'ground', settings: 'sky', ground: 'path', piece: 0, auto: true, brush: newBrush(1), eraser: startEraser(), pull: true, climb: { ...DEFAULT_CLIMB }, hill: { ...DEFAULT_MOUNTAIN }, shape: 'natural', thing: 'spruce', chip: 'All', query: '', lately: readLately(), armed: false, floor: true, snow: 2, copying: { ground: true }, stamps: saved.stamps, group: new Set(), plants: startPlants(), nature: startNature(), land: startLand(Math.floor(Math.random() * 1e6)), trail: startTrail(), soak: true };
  let grid = false, dusk = false, picked: Thing | undefined, playing: HTMLIFrameElement | undefined;
  const panel = new Panel($('side'), art, act), edges = (): Edges => (o.auto || doc.whole.look === 'painterly' ? 'auto' : o.piece);
  let planting: Planting | undefined; // what was planted last, while it follows the settings
  /** Each look has its own ground, plants and tools. What is in the hand changes with it. */
  let looked = '';
  function fitLook() {
    const { look } = doc.whole, dusk = look === 'painterly';
    if (look === looked) return;
    looked = look;
    if (!dusk && typeof o.pull !== 'boolean') o.pull = true; // the older looks have no more than that
    if (dusk !== isGround(o.ground) && o.ground !== 'water') o.ground = dusk ? 'trail' : 'path';
    if (o.ground === 'tall' && dusk) o.ground = 'trail';
    if (!offered(o.thing, indoors(), look)) (o.thing = dusk ? 'twilight-spruce' : 'spruce'), (o.armed = false);
    letGo(o.nature), letLandGo(o.land), letTrailGo(o.trail), (o.watching = false);
    lastMode.land = 'ground';
    rail();
    if (!dusk && (o.mode === 'random' || o.mode === 'trail')) setMode('ground');
    o.snow = snowPaint(look === 'painterly', o.snow);
  }
  const pages = { keys: document.createElement('div'), people: document.createElement('div'), mac: document.createElement('div'), news: document.createElement('div') }, more = new MoreMenu();
  const keys = new KeysDialog(pages.keys, $<HTMLDialogElement>('press'), localStorage, nameKeys), hub = window.desktop?.github && new Hub(window.desktop.github);
  // ---------- the art library ----------
  const library = new Library(() => { newArt(), artBox.refresh(); }, window.desktop?.art);
  const artBox = new ArtDialog($<HTMLDialogElement>('artlib'), art, library, {
    async changed() { await artShown(), void shared.approvedArt(); },
    may: () => shared.mayArt,
    tip: (name, c) => tip(name, c), keys: (c) => keys.first(c), settings: () => settings.show('mac'),
    listen: (loop) => { quiet(); if (loop) listen(`loop:${loop}`).catch(console.error); },
    uses: (id) => levels.reduce((n, l) => n + l.things.filter((t) => t.kind === libId(id)).length, 0),
    place: (id) => (doc.whole.look === 'painterly' && !indoors() ? inHand(libId(id)) : ($('hint').textContent = 'The art library is for levels in the Twilight look.')),
    tryOut(level, with_) { if (!playing) quiet(), setTrial(with_), (trying = true), start(writeLevel(level)); },
    closed() { void art.painterly.restock().then(() => { repaint(), refresh(); }), view.focus(); },
  }, more, hub);
  /** The library is not what it was: the level and the tools show it. */
  async function artShown() { await art.painterly.restock(), repaint(), (wayOf = -1), (ghost = undefined), lookOver(), refresh(); }
  /** A number on a button at the top: something waits there. */
  function badge(id: string, n: number, what: string) { const b = $(id).querySelector<HTMLElement>('.badge')!; (b.hidden = !n), (b.textContent = `${n}`), b.setAttribute('aria-label', what); }
  function newArt() { const n = library.inbox.length; badge('libbtn', n, n === 1 ? '1 new picture' : `${n} new pictures`); }
  // ---------- the game plan ----------
  let idsKept = false; // the ids of the levels are saved, so the plan finds them again next time
  const plan = new PlanDoor({
    root: $<HTMLDialogElement>('gameplan'), art, me: () => shared.me?.name ?? 'You', ask: () => (shared.signedIn ? <T,>(method: string, path: string, body?: object) => shared.do<T>(method, path, body) : undefined),
    levels: () => { const aside = new Set(folders.now.list.filter((f) => plan.shelf.now.aside.includes(f.id)).flatMap((f) => f.levels)); return rowsNow().map((r) => { const word = r.shared ? wordFor(shared.listed(r.i)) : 'Building'; return { id: r.id, name: r.name, word: word === 'Building' && GAME_LEVELS.includes(slug(r.name)) ? 'In the game' : word, by: r.by, at: r.at, aside: aside.has(r.id) }; }); },
    level(id) { const i = indexOf(id); return i < 0 ? undefined : { level: levels[i], ...(i === open ? { version: doc.version } : {}) }; },
    open(id) { const i = indexOf(id); if (i >= 0 && i !== open) show(i); },
    make(name, size) { const id = idOf(newLevelAt(newPainterly(name.slice(0, 40), size), true)); offers.done(id), keep(), sendSoon(), menusSoon(); return id; },
    changed(here) { if (here && !idsKept) (idsKept = true), keep(); if (here) sendSoon(); if (!plan.isOpen) drawPops(); },
    closed() { menusSoon(), view.focus(), redraw(); },
  }), planSide = document.createElement('div');
  planSide.className = 'gpside';
  function openPlan() { if (drag) cancel(); typed(), closePops(), quiet(), void plan.open().then(menusSoon, console.error); }
  $('planbtn').onclick = openPlan;
  /** What is planned for the open level stands in Level settings. It is the same element each time, so what is being written in it stays. */
  function showPlanned() { const at = $('side').querySelector('#planned'); if (at) at.append(planSide), void plan.beside(planSide, idOf(open)).catch(console.error); }
  function openArt(id?: string) { if (drag) cancel(); typed(), closePops(), artBox.show(id); }
  $('libbtn').onclick = () => openArt();
  // Art dropped anywhere on the editor goes to the inbox.
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', (e) => { const files = [...(e.dataTransfer?.files ?? [])]; if (!files.length) return; e.preventDefault(); if (!playing && !plan.isOpen) typed(), closePops(), void artBox.bring(files); });

  const refresh = () => (fitLook(), arrive(), tryOut(), follows(), lightShown(), keepGroup(), freshIdeas(), freshTrail(), showPanel(), areas.shown(marking()), sizer.shown(edging()), sayMeasure(), history(), showFlip(), sayHint(false), redraw());
  /** Several things are only chosen in Select, and while they are there. */
  function keepGroup() { if (!o.group.size) return; const all = new Set(doc.level.things); if (picked || o.mode !== 'select' || o.copying.stamp || o.copying.area || [...o.group].some((t) => !all.has(t))) o.group = new Set(); }
  /** Undo makes every thing anew. Those that were chosen stay it, as long as nothing came or went. */
  function sameGroup(change: () => void) {
    const was = doc.level.things, on = [...o.group].map((t) => was.indexOf(t));
    change();
    const { things } = doc.level;
    o.group = new Set(things.length === was.length && on.every((i) => i >= 0 && things[i].kind === was[i].kind) ? on.map((i) => things[i]) : []);
  }
  const showPanel = () => { panel.show(o, doc.level, picked, o.side === 'checks' ? checksPanel() : o.side === 'special' ? specialPanel(specialNow(), specialNames(), indoors() ? [] : doc.whole.limits ?? [], special, picked) : ''), showPlanned(); if (random()) hangIdeas(); };
  /** Undo, or opening another level, puts another level under the plants: those are let go. */
  const follows = () => { if (planting?.level !== doc.level) planting = undefined; return (o.plants.last = !!planting && !drag); };

  // ---------- the inside of a building ----------
  let at = '', outside: { x: number; y: number; scale: number } | undefined; // the building the tools are in, and where the view was before
  const indoors = () => !!doc.level.room;
  /** Undo, a click and another level can all lead in or out of a building. The tools and the view follow here. */
  function arrive() {
    const { home: h } = doc, now = h ? `${h.x},${h.y}` : '';
    if (now === at) return;
    if (!at) outside = { x: cam.x, y: cam.y, scale: cam.scale };
    at = now;
    document.body.classList.toggle('indoors', !!h);
    $('back').hidden = !h;
    (hover = undefined), (ghost = undefined);
    if (picked && !doc.level.things.includes(picked)) picked = undefined;
    if (h) home();
    else if (outside) Object.assign(cam, outside), showZoom();
    rail();
    setMode(h ? 'build' : 'select');
    $('settingsname').textContent = h ? 'Room settings' : 'Level settings';
    fitBars();
  }
  function goIn(home: Thing) { typed(), doc.enter(home), (picked = undefined), history(), refresh(); }
  function goOut() { cancel(); const { home: h } = doc; doc.leave(), refresh(); picked = h; refresh(); }

  // ---------- the shared project ----------
  const link: Link | undefined = window.desktop ? window.desktop.project : import.meta.env.DEV ? devLink : undefined;
  let joinable = false; // there is a shared project to be in
  let newer: AppNow = {}; // what there is to say about the app, in Settings
  const shelf: Shelf = {
    tags, idOf, folders, plan: plan.shelf, planFiles: (p, ask) => plan.files.send(p, ask), open: () => open, busy: () => !!drag || sorting() || !!playing || doc.busy,
    read: (i) => ({ name: levels[i].name, text: JSON.stringify(writeLevel(levels[i])) }),
    async readSlowly(i) {
      const l = levels[i], big = l.grid.w * l.grid.h > AT_ONCE;
      if (!big) return shelf.read(i);
      for (;;) {
        const { version } = doc, k = levels.indexOf(l);
        if (k < 0) return;
        const file = await inParts(writeSteps(l));
        if (doc.version === version && levels.includes(l)) return { name: l.name, text: JSON.stringify(file) }; // changed meanwhile, it is a mix of both
      }
    },
    write(i, text) { levels[i] = readLevel(JSON.parse(text)); if (i === open) reopen(); },
    add(text, tag, name) { const l = readLevel(JSON.parse(text)); if (name) l.name = name; levels.push(l), tags.push(tag), ids.push(tag?.id ?? newId()); },
    remove(i) {
      if (levels.length === 1) levels.push(newPainterly('My first level')), tags.push(undefined), ids.push(newId());
      levels.splice(i, 1), tags.splice(i, 1), ids.splice(i, 1);
      if (i === open) show(Math.max(0, i - 1)); else if (i < open) open--;
    },
    changed() { keep(), holdOff(), projectBox.refresh(), reports.refresh(), drawPops(), menusSoon(); if (plan.isOpen) plan.refresh(); },
  };
  const shared = new Shared(link!, shelf, {
    mine: library.mine, rev: (id) => library.cardOf(id)?.rev ?? 0, take: (id, text, png) => library.take(id, text, png),
    changed() { void artShown().then(() => library.look()); },
  }, packer);
  const projectBox = new ProjectDialog($<HTMLDialogElement>('project'), pages, shared, link, {
    copy(text, name) { add(readLevel(JSON.parse(text)), true); doc.whole.name = `${name} (copy)`.slice(0, 40); title(), edited(); },
    changed(entered) { if (entered) clearOut(); holdOff(), where(); }, closed: () => view.focus(),
    joinable: () => joinable, page: (id) => settings.show(id),
    folder: () => (library.canChoose ? { name: library.folder } : undefined), choose: () => library.choose(),
    other: store.other, saveThere: () => store.other!.save(doc.whole),
  }, hub);
  const news = new News(pages.news, localStorage, { app: () => (window.desktop ? newer : undefined), update: () => $('update').click(), changed: () => { $('news').hidden = !news.unread; } });
  const settings = new SettingsDialog($<HTMLDialogElement>('prefs'), [
    { id: 'keys', name: 'Shortcuts', box: pages.keys, icon: '<svg viewBox="0 0 24 24"><path d="M3 7h18v10H3zM7 13h10M7 10h.1M11 10h.1M15 10h.1"/></svg>', show: () => keys.show() },
    { id: 'people', name: 'People', box: pages.people, icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20c1-4 4-5 7-5s6 1 7 5"/></svg>', on: () => joinable, show: () => projectBox.page('people') },
    { id: 'mac', name: 'This Mac', box: pages.mac, icon: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H4zM9 20h6"/></svg>', on: () => joinable || !!window.desktop || !!store.other, show: () => projectBox.page('mac') },
    { id: 'news', name: "What's new", box: pages.news, icon: $('news').querySelector('svg')!.outerHTML, on: () => !!news.now || !!window.desktop, show: () => news.show() },
  ], () => { projectBox.left(), view.focus(); });
  // ---------- bugs and ideas ----------
  const reports = new ReportDialog($<HTMLDialogElement>('reports'), shared, localStorage, {
    where() {
      const l = doc.whole, at = cam.pick(doc.level.grid, { x: innerWidth / 2, y: innerHeight / 2 });
      return [`${playing ? 'Playing' : 'Building'} “${l.name}”`, indoors() && 'inside a building', !playing && at && `at ${Math.round(at.x)}, ${Math.round(at.y)}`, !playing && `with ${nameIn(toolOf(o.mode), indoors())}`, `window ${innerWidth} × ${innerHeight}`, news.now && `build ${news.now.build}`].filter(Boolean).join(', ');
    },
    async picture() {
      const inside = playing?.contentWindow, game = inside?.document.querySelector('canvas');
      // What the graphics card drew can only be read before the frame is over: after the game has drawn, or right after drawing the level here.
      if (inside) return game ? new Promise((done, no) => { const late = setTimeout(done, 1000); inside.requestAnimationFrame(() => { clearTimeout(late); try { pictureOf([game]).then(done, no); } catch (e) { no(e); } }); }) : undefined;
      (behindNow = []), render(performance.now());
      return pictureOf([screen?.canvas, view, weather.canvas].filter((c) => !!c));
    },
    join: () => openPrefs('mac'),
    seen: () => reportsNew(),
    closed() { gameWaits(false), playing ? playing.contentWindow?.focus() : view.focus(), menusSoon(); },
  });
  const gameWaits = (on: boolean) => playing?.contentWindow?.postMessage({ hold: on }, location.origin);
  function reportsNew() { const n = reports.fresh; badge('reportbtn', n, n === 1 ? '1 is new to you' : `${n} are new to you`), ($('reportbtn').hidden = $('playreport').hidden = !joinable); }
  /** While a level is played, the game waits once its picture is taken. */
  async function report() { if (!joinable || reports.open) return; if (drag) cancel(); typed(), closePops(); const live = !!playing; await reports.show(live); if (live && reports.open) gameWaits(true); menusSoon(); }
  $('reportbtn').onclick = $('playreport').onclick = () => void report();
  /** The levels a new editor starts with are in the way beside the shared ones, unless they were built on. */
  function clearOut() {
    if (!tags.some(Boolean)) return;
    const text = (l: Level) => JSON.stringify(writeLevel(l)), fresh = [newPainterly('My first level'), sampleLevel()].map(text);
    for (let i = levels.length - 1; i >= 0; i--) if (!tags[i] && fresh.includes(text(levels[i]))) shelf.remove(i);
    keep();
  }
  let sendTimer = 0;
  /** Soon after a change, and never more than once in a few seconds. */
  function sendSoon() { if (shared.signedIn && !sendTimer) sendTimer = setTimeout(() => { sendTimer = 0; void shared.now(); }, 4000); }
  /** The open level came from the project anew: undo starts over. */
  function reopen() { const at = doc.home; afresh(), (picked = undefined); if (at) { const h = doc.whole.things.find((t) => t.kind === 'cabin' && t.x === at.x && t.y === at.y && t.inside); if (h) doc.enter(h); } title(), history(), refresh(), lookOver(); }
  function afresh() {
    // What was chosen in the level before may lie outside this one.
    letGo(o.nature), letLandGo(o.land), letTrailGo(o.trail), delete o.copying.area, (o.aim = hover = ghost = undefined);
    far?.forget(); const next = new LevelDoc(levels[open], edited, refused); (next.version = doc.version + 1), Object.assign(doc, next);
  }
  /** Whether the open level can be changed now, and what the bar over it says. */
  function holdOff() {
    const { closed } = shared, news = skipped || shared.news, was = doc.frozen, stage = stageNow(), asks = !news && !!stage?.bar && stage.steps[0] === 'ready'; // someone wrote what to change
    doc.frozen = !!closed;
    if (was !== doc.frozen) history();
    showNew();
    $('held').hidden = !closed && !news && !asks;
    $('held').querySelector('span')!.textContent = [asks && stage!.text, news || (closed && (closed.who ? `${closed.who} has ${asks ? 'it' : 'this level'} open.${shared.waitsFor() ? ' What you changed is kept here, and sent when they are out of it.' : ''}` : 'You can look at this level, but not change it.'))].filter(Boolean).join(' ');
    $('take').hidden = !closed?.who || !!news, $('mycopy').hidden = !closed || asks || !!news, $('heard').hidden = !news, $('ready').hidden = !asks;
    const n = waits().length;
    badge('sharebtn', n, n === 1 ? '1 level waits for you' : `${n} levels wait for you`), reportsNew(), where(), drawPops();
  }
  /** The levels where it is this person's turn, the open one too. */
  const waits = () => waiting(shared.signedIn ? shared.list : [], shared.me).filter((l) => tags.some((t) => t?.id === l.id));
  // ---------- a level's way into the game ----------
  const stageNow = () => (shared.signedIn && tags[open] ? stageOf(shared.listed(), shared.me) : undefined);
  let replacing = false, stepping = false;
  async function takeStep(s: Step) {
    const t = tags[open], l = shared.listed();
    if (!t || !l || stepping) return;
    if (s === 'changes') return closePops(), projectBox.ask({ id: l.id, name: l.name }, l.review?.note);
    const sure = replacing;
    (stepping = true), (replacing = false), holdOff();
    try {
      if (s === 'pull') await window.desktop?.github?.show(l.sent!.number!);
      else if (s === 'put') await putInGame(l.id, sure);
      else await shared.review(l.id, s === 'unready' ? 'none' : s === 'approve' ? 'approved' : 'ready');
    } catch (e) { shared.news = (e as Error).message; } finally { stepping = false; }
    if (shared.news) closePops();
    holdOff();
  }
  /** The approved version becomes a file of the game: in a pull request from the Mac app, straight in the folder from the dev server. */
  async function putInGame(id: string, sure: boolean) {
    await shared.now();
    const i = tags.findIndex((t) => t?.id === id), l = shared.list.find((k) => k.id === id), app = window.desktop?.github;
    if (shared.state !== 'on') throw new Error('The shared project can\'t be reached. Try again when you are online.');
    if (!l || i < 0 || tags[i]!.changed || tags[i]!.version !== l.version || l.review?.state !== 'approved') throw new Error('The level has changed since it was approved. Have another look.');
    if (window.desktop && !app?.put) throw new Error('Putting levels in the game needs the newest Crazy Squad Editor app.');
    const level = levels[i], { file, text, replaces } = fileFor(level, l, shared.list, GAME_LEVELS), { name } = level;
    if (replaces && !sure) return void (replacing = true);
    let number: number | undefined;
    if (app?.put) {
      const cards = usedIn([writeLevel(level)]).flatMap((k) => { const c = library.cardOf(k.slice(4)); return c && isAhead(c) ? [c] : []; });
      ({ number } = await app.put({ file, name, text, art: await Promise.all(cards.map(async (c) => ({ id: c.id, name: c.name, ...await library.files(c) }))) }));
    } else await store.other!.save(level); // the dev server
    await shared.do('POST', `levels/${id}/sent`, { version: l.version, file, ...(number ? { number } : {}) });
    shared.news = !app?.put ? `“${name}” is in the game's folder.` : number ? `“${name}” is on GitHub, and in the game once the pull request is merged.` : `The game has this version of “${name}” already.`;
  }
  $('ready').onclick = () => void takeStep('ready');

  /** How far the level has come, or that it is saved, beside its name. It changes seldom, so the bar stands still. */
  function where() {
    if ((unsaved && troubled) || told) return;
    const t = tags[open], l = shared.listed();
    $('saved').textContent = !shared.signedIn ? 'Saved' : !t ? 'Only here' : (shared.state === 'offline' && t.changed) || shared.waitsFor() ? 'Not sent yet' : l?.review || l?.sent ? wordFor(l) : 'Building';
    $('lvl').title = !shared.signedIn || !t ? 'Your levels. Everything is saved as you work' : shared.state === 'offline' ? 'Your levels. This one is saved here, and sent when you are online' : 'Your levels. This one is saved and shared';
  }
  function refused() { levels[open] = doc.whole, (picked = undefined), (o.armed = false); $('held').animate?.([{ transform: 'translateX(-50%)' }, { transform: 'translateX(-50%) scale(1.05)' }, { transform: 'translateX(-50%)' }], 250); refresh(); }
  $('take').onclick = () => { void shared.take(); };
  $('mycopy').onclick = () => copyLevel();
  $('heard').onclick = () => { if (skipped) skipped = ''; else shared.news = ''; holdOff(); };
  async function startSharing() {
    if (!link) return;
    const { ready, signedIn } = await link.state();
    joinable = ready || signedIn;
    reportsNew();
    if (signedIn) (shared.state = 'offline'), await shared.now();
    link.onInvite((code) => { joinable = true; reportsNew(), closePops(), projectBox.invited(code); });
    setInterval(() => { if (!document.hidden) void shared.now(); }, 15_000);
    addEventListener('visibilitychange', () => void shared.now());
    addEventListener('online', () => void shared.now());
  }

  // ---------- keeping the work ----------
  /** The level itself was changed, by hand. */
  function edited() { edits++, levels[open] = doc.whole, shared.touched(), sendSoon(), changed(); }
  let edits = 0, saveTimer = 0, unsaved = false, troubled = false;
  function changed() {
    levels[open] = doc.whole;
    keep(), history(), lookOver(), untold();
  }
  function keep() { (unsaved = true), (saving = undefined), clearTimeout(saveTimer), (saveTimer = setTimeout(() => (drag ? keep() : big() ? saveSlowly() : saveNow()), big() ? 1500 : 400)); }
  const big = () => doc.whole.grid.w * doc.whole.grid.h > AT_ONCE;
  /** A gigantic level is written a little in every frame, so nothing stops meanwhile. When it changes before it is done, it starts over. */
  let saving: Slices<void> | undefined;
  function saveSlowly() {
    const work = (saving = store.saving(levels, open, o.stamps, tags, tidy())), { version } = doc;
    const go = () => {
      if (saving !== work) return;
      if (drag || doc.version !== version) return keep();
      saveNow(() => !!goOn(work, 5));
      if (saving) setTimeout(go, 8); // not with the frames: a hidden window has none
    };
    go();
  }
  /** `write`: true once all of it is written. */
  function saveNow(write = () => (store.save(levels, open, o.stamps, tags, tidy()), true)) {
    if (!unsaved) return;
    try {
      if (!write()) return;
      (saving = undefined), (unsaved = troubled = false), $('saved').classList.remove('no');
      where();
    } catch (e) {
      console.error(e);
      (saving = undefined), (troubled = true), clearTimeout(told), (told = 0), $('saved').classList.remove('yes'), $('saved').classList.add('no');
      $('saved').textContent = window.desktop ? 'Not saved: the disk may be full' : 'Not saved: the browser is out of space';
    }
  }
  let told = 0;
  /** Save, when it is asked for: the same as happens by itself, but at once, and it says so. */
  function saveAsked() {
    typed(), (unsaved = true), saveNow(); // written even if nothing changed: a new level was never saved
    if (troubled) return; // that is said already
    const s = $('saved');
    clearTimeout(told), s.classList.add('yes'), (s.textContent = 'Saved ✓');
    if (!s.offsetWidth) $('hint').textContent = 'Saved.'; // a small window has no room for it by the name
    told = setTimeout(() => { (told = 0), s.classList.remove('yes'), where(); }, 2000);
  }
  store.onPacked = keep;
  addEventListener('pagehide', () => { typed(), finishWork(true), saveNow(); });
  function history() {
    $<HTMLButtonElement>('undo').disabled = !doc.canUndo && !(marking() && areas.canUndo) && !outlining()?.drawing && !sizer.any;
    $<HTMLButtonElement>('redo').disabled = !doc.canRedo && !(marking() && areas.canRedo);
  }
  const apart = (a: Thing, b: Thing) => { const p = spotOf(a), q = spotOf(b); return Math.hypot(p.x - q.x, p.y - q.y); };
  function travel(step: 'undo' | 'redo') {
    if (marking() && areas.step(step)) return;
    if (step === 'undo' && ((limiting() && limits.less()) || (rounding() && rounds.less()))) return;
    if (sizer.any) return sizer.clear(), refresh(); // first what is only planned
    if (random() && step === 'undo' && (o.land.chosen !== undefined || o.land.cells.size)) {
      const { land } = o;
      if (land.chosen !== undefined) land.chosen = undefined; else land.cells = new Set(land.past.pop() ?? []);
      return refresh();
    }
    if (trailing() && step === 'undo' && (o.trail.open || trailDrawn(o.trail))) return strokeBack(o.trail), refresh();
    if (o.trail.open) letTrailGo(o.trail); // it may be another one after this
    if (nature() && o.nature.cells.size) { const { past } = o.nature, back = step === 'undo' ? past.pop() : undefined; if (back) o.nature.cells = new Set(back); if (step === 'undo' && !back) letGo(o.nature); return refresh(); }
    stepLevel(step);
  }
  function stepLevel(step: 'undo' | 'redo') {
    const { name } = doc.whole, was = picked; sameGroup(() => slideView(doc[step]())); doc.whole.name = name; o.aim = undefined; picked = was && doc.level.things.filter((t) => (was.id === undefined ? t.kind === was.kind && t.x === was.x && t.y === was.y : t.id === was.id)).sort((a, b) => apart(a, was) - apart(b, was))[0]; levels[open] = doc.whole; history(); refresh(); if (edging()) sizer.keep(), sayHint();
  }

  // ---------- what was not finished ----------
  /** What a tool shows in the level, but was not put there yet, goes in when it is left. So nobody has to remember a button. What
   *  takes something away waits for its own button. Returns what was done. `closing`: nothing can be undone after. */
  function finishWork(closing = false): string | undefined {
    if (!takeBack) untold();
    if (doc.frozen || indoors() || levels[open] !== doc.whole) return;
    const { trail, nature: n, land } = o, was = edits;
    let text = '';
    if (sizer.any) text = sizer.leave();
    else if (o.mode === 'limits') limits.close();
    else if (!painterly()) return;
    else if (o.mode === 'trail' && trailDrawn(trail)) {
      text = !trail.open ? 'The trail is made.' : trail.line.size + trail.gaps.size ? 'The trail is changed.' : 'The trail is taken away.';
      const ready = grown?.key === `trail ${trail.turn}.${nameNow()}` ? grown : undefined;
      trailAct(doc, trail, 'trail-use', '', ready?.made ?? finish(ready?.work ?? growTrailSteps()));
    } else if (o.mode === 'plants' && n.cells.size && !asPlanted(doc.level, n)) natureAct(doc, n, 'nat-plant', ''), (text = 'The area is planted.');
    else if (o.mode === 'random' && land.chosen !== undefined && !(closing && land.where === 'level')) {
      const made = ideas?.key === wishes(land, nameNow()) ? ideas.made[land.chosen] : undefined; // one that never showed is no work
      if (made) landAct(doc, land, 'land-use', '', made), (text = 'The new land is in the level.');
    }
    if (!text) return;
    tell(text, edits !== was ? () => stepLevel('undo') : undefined);
    return edits !== was ? text : undefined;
  }
  let takeBack: (() => void) | undefined, telling = 0;
  /** Says it for a while, or until something else changes. */
  function tell(text: string, back?: () => void) {
    clearTimeout(telling), (telling = setTimeout(untold, 12_000)), (takeBack = back);
    $('kept').querySelector('span')!.textContent = text, ($('keptundo').hidden = !back), ($('kept').hidden = false);
  }
  function untold() { clearTimeout(telling), (takeBack = undefined), ($('kept').hidden = true); }
  $('keptundo').onclick = () => { const back = takeBack; untold(), back?.(); };

  // ---------- drawing ----------
  /** Tools that put something down only once it was picked, and otherwise change what is there. */
  const arms = (mode: Mode) => mode === 'single' || mode === 'build' || mode === 'effects' || mode === 'story' || mode === 'enemies' || mode === 'goals';
  /** Clicking the level puts down `o.thing`. */
  let flipped = false; // what is in the hand goes down the other way round
  let dogLook = 0; // and a dog in the hand looks this way, in degrees
  /** The dog in the hand, as it would stand here. */
  const handDog = (kind: Thing['kind'], x: number, y: number): Thing => ({ kind, x, y, dog: asType({ look: dogLook }, o.dogs ?? 'guard') });
  const placing = () => o.side !== 'level' && arms(o.mode) && (o.armed || !!carry?.on);
  /** Things a tool picks when they are clicked, and places anywhere else. */
  const own = (t?: Thing) => !!t && ((!o.armed && (o.mode === 'single' || o.mode === 'build') && homeOf(t.kind) === o.mode) || (o.mode === 'effects' && (isAir(t.kind) || t.kind === 'sunbeam' || isSound(t.kind))) || (o.mode === 'build' && isLight(t.kind)) || (o.mode === 'goals' && (CATALOGUE[t.kind].category === 'Squad' || t.kind === 'treat')));
  /** The tool that sets up what stands here, if it is one with settings of its own. */
  const setter = (t?: Thing): 'story' | 'enemies' | 'goals' | undefined => (!t ? undefined : isStory(t.kind) ? 'story' : isSecret(t.kind) ? 'goals' : isEnemy(t.kind) ? 'enemies' : undefined);
  /** An area of the level is picked, or a copy of one is in the hand. */
  const copying = () => o.mode === 'select' && !!(o.copying.stamp || o.copying.area);
  /** Why the click that a question asked for can't be here. */
  const cant = (at: Cell) => { const t = picked, aim = o.aim; return !t || !aim ? undefined : isEnemy(t.kind) ? wrongSpot(doc.level, t, aim, at, aimed()) : wrongAim(aim, aimed()); };
  let items: Item[] = [], drawn = '', arts = 0, scened: { name: string; version: number; arts: number; scene: Scene } | undefined, colours: Colours | undefined, dirty = true, landed = new WeakMap<Thing, number>(), landing = 0;
  const redraw = () => { dirty = true; };
  const settle = (t: Thing) => { if (!calm.matches) (landed.set(t, performance.now()), (landing = performance.now() + LANDING)); };
  const squash = (now: number) => (t: Thing) => {
    const at = landed.get(t), k = at === undefined ? 1 : (now - at) / LANDING;
    return k >= 1 ? 1 : 1 + Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.2 - (1 - k) * 0.25;
  };
  /** The version of the level and of the art, which all pictures of it go by. */
  const nameNow = () => `${doc.version}.${arts}`;
  /** Every picture of the level. In Painterly Twilight `scene` does the same for a part of it, which is much quicker in a big level. */
  const list = () => { if (drawn !== nameNow()) (items = picture(doc.level, art)), (drawn = nameNow()); return items; };
  const sceneOf = (l: Level, part?: Part) => new Scene(l, art, (t) => thingItems(l, art, t), scened?.scene, part);
  const scene = () => { if (scened?.name !== nameNow() || scened.scene.level !== doc.level) scened = { name: nameNow(), version: doc.version, arts, scene: sceneOf(doc.level, scened?.arts === arts && scened.scene.level === doc.level ? doc.since(scened.version) : undefined) }; return scened.scene; };
  /** The pictures of one thing. */
  const partsOf = (t: Thing) => () => (painterly() ? (doc.level.things.includes(t) ? thingItems(doc.level, art, t) : []) : list());
  function repaint() { arts++, (colours = undefined), far?.forget(); }

  /** The level as it would be with the copy put down under the pointer, worked out again when any of that changes. */
  let ghost: { key: string; level?: Level; items: () => Item[]; scene?: Scene } | undefined;
  const ghostly = (key: string, level: Level | undefined, use?: 'preview') => { let all: Item[] | undefined; return { key, level, scene: level && painterly() ? sceneOf(level) : undefined, items: () => (all ??= level ? picture(level, art, use) : []) }; };
  const spot = (): Area | undefined => { const s = o.copying.stamp; return o.mode === 'select' && s && hover ? landsOn(doc.level, s, hover) : undefined; };
  function ghostNow(): { level: Level; items: () => Item[]; scene?: Scene; at?: Vec } | undefined {
    if (sizer.isOpen) { const g = sizer.ghost(); ghost = g as typeof ghost; return g as ReturnType<typeof ghostNow>; }
    if (ghost?.key.startsWith('size ')) ghost = undefined;
    if (marking()) { ghost = areas.without(ghost, (key, level) => ghostly(key, level)); return ghost?.level && { level: ghost.level, items: ghost.items, scene: ghost.scene }; }
    if (trailing()) { if (!trailDrawn(o.trail)) ghost = undefined; return ghost?.level && { level: ghost.level, items: ghost.items, scene: ghost.scene }; }
    if (random()) { if (o.land.chosen === undefined) ghost = undefined; return ghost?.level && { level: ghost.level, items: ghost.items, scene: ghost.scene }; }
    if (nature()) {
      const n = o.nature;
      if (!n.cells.size) return void (ghost = sown = undefined);
      // Worked out a little in every frame. Meanwhile what showed before stays, and while the hand draws it is finished before it starts over.
      const of = [nameNow(), n.id, JSON.stringify(n.look), marked, n.cells, n.cells.size];
      if (!ghost?.key.startsWith('nature ')) ghost = undefined;
      if (!sown || (!(sown.work && drag) && of.some((v, i) => v !== sown!.of[i]))) sown = { of, work: naturedSteps(doc.level, n, nameNow()) };
      if (sown.work) {
        const done = goOn(sown.work, 8);
        if (done) (sown.work = undefined), (ghost = ghostly(`nature ${++tries}`, done.value)), drag || showPanel();
        redraw();
      }
      return ghost?.level && { level: ghost.level, items: ghost.items, scene: ghost.scene };
    }
    const s = o.copying.stamp, a = spot();
    if (!s || !a || drag) return;
    const key = [doc.version, a.x, a.y, o.copying.ground].join();
    if (ghost?.key !== key || ghostOf !== s) {
      const level = preview(doc.level, s, a, o.copying.ground);
      (ghost = ghostly(key, level, 'preview')), (ghostOf = s);
    }
    return ghost.level && { level: ghost.level, items: ghost.items, scene: ghost.scene };
  }
  let ghostOf: Stamp | undefined, sown: { of: unknown[]; work?: Slices<Level> } | undefined; // what grows in the area that is being planted

  // ---------- ideas for the land ----------
  /** The four that are being made or are there. `made`: the levels they would give. In a gigantic level only the one that is tried on is kept. */
  let ideas: { key: string; pics: (HTMLCanvasElement | undefined)[]; made: (Level | undefined)[]; at: number; work?: Slices<{ level: Level; woods?: number[] }>; since: number } | undefined, making = 0;
  /** What to make next: the one that is tried on, then the pictures. */
  const nextIdea = () => { const i = ideas!, { chosen } = o.land; return chosen !== undefined && !i.made[chosen] ? chosen : i.pics.findIndex((p) => !p); };
  /** New wishes, new ideas: they start over whenever something they are made from has changed. */
  function freshIdeas() {
    if (!random()) return void ((ideas = undefined), o.land.ready.clear());
    if (drag) return;
    const { land } = o, key = wishes(land, nameNow());
    if (ideas?.key !== key) {
      land.full = !enough(land, doc.level), land.ready.clear();
      if (land.full) land.chosen = undefined;
      ideas = { key, pics: Array(IDEAS).fill(undefined), made: Array(IDEAS).fill(undefined), at: -1, since: performance.now() };
    }
    if (!land.full && !making) making = requestAnimationFrame(makeIdeas);
    tryOn();
  }
  /** In a gigantic level a picture shows the land alone, and what grows there follows once it is tried on. */
  function* ideaWork(l: Level, idea: number): Slices<{ level: Level; woods?: number[] }> {
    if (l.grid.w * l.grid.h <= AT_ONCE || o.land.chosen === idea) return { level: yield* ideaSteps(l, o.land, idea) };
    const { level, groves } = yield* bareSteps(l, o.land, idea);
    return { level, woods: groves[0]?.cells };
  }
  /** Goes on with them a little in every frame, so nothing stops meanwhile. */
  function makeIdeas() {
    making = 0;
    if (!ideas || !random() || playing) return;
    const again = () => { making = requestAnimationFrame(makeIdeas); };
    if (drag || performance.now() - ideas.since < 120) return again(); // a slider is on its way
    const now = ideas, next = nextIdea(), l = doc.level;
    if (next < 0) return;
    if (now.at !== next) (now.at = next), (now.work = ideaWork(l, next));
    const done = goOn(now.work!, 11);
    if (!done) return again();
    now.at = -1, now.work = undefined;
    if (!now.pics[next]) drawIdea((now.pics[next] = document.createElement('canvas')), done.value.level, (colours ??= coloursOf(art)), landCells(o.land), done.value.woods);
    if (l.grid.w * l.grid.h <= AT_ONCE || (o.land.chosen === next && !done.value.woods)) now.made[next] = done.value.level;
    hangIdeas(next);
    if (o.land.chosen === next) tryOn(), showPanel(), redraw();
    if (nextIdea() >= 0) again();
  }
  /** Shows the level as it would be. Until that is worked out, what showed before stays. */
  function tryOn() {
    const { land } = o, level = land.chosen === undefined ? undefined : ideas?.made[land.chosen];
    land.ready = new Set(level ? [land.chosen!] : []);
    const key = `${ideas?.key.length}.${land.look.seed + land.page * IDEAS + (land.chosen ?? 0)}.${nameNow()}`;
    if (level && ghost?.level !== level) ghost = ghostly(`${key}.${++tries}`, level);
  }
  let tries = 0;
  /** Puts the pictures on their buttons. */
  function hangIdeas(only?: number) {
    $('side').querySelectorAll<HTMLCanvasElement>('canvas[data-art^="land-idea:"]').forEach((c, i) => {
      const pic = ideas?.pics[i];
      if (only !== undefined && i !== only) return;
      c.classList.toggle('making', !pic);
      (c.width = 264), (c.height = 160);
      if (pic) c.getContext('2d')!.drawImage(pic, 0, 0);
    });
  }

  // ---------- a trail ----------
  /** The level with the trail that is drawn: worked out a little in every frame once the hand rests, so drawing never waits for it. */
  let grown: { key: string; work?: Slices<Level>; made?: Level; since: number } | undefined, growing = 0;
  const growTrailSteps = () => trailSteps(doc.level, o.trail.look, new Set(o.trail.line), new Set(o.trail.gaps), o.trail.open?.id);
  function freshTrail() {
    if (!trailing() || !trailDrawn(o.trail)) return void (grown = undefined);
    if (drag) return;
    const key = `trail ${o.trail.turn}.${nameNow()}`;
    if (grown?.key !== key) (o.trail.ready = false), (grown = { key, work: growTrailSteps(), since: performance.now() });
    if (grown.work && !growing) growing = requestAnimationFrame(growTrail);
  }
  function growTrail() {
    growing = 0;
    if (!grown?.work || !trailing() || playing) return;
    const again = () => { growing = requestAnimationFrame(growTrail); };
    if (drag || performance.now() - grown.since < 60) return again(); // the next stroke or a slider is on its way
    const done = goOn(grown.work, 11);
    if (!done) return again();
    grown.work = undefined, grown.made = done.value, ghost = ghostly(grown.key, done.value), o.trail.ready = true;
    if (o.trail.now) return act('trail-use', '');
    showPanel(), redraw();
  }

  /** Where the squad can walk, worked out again when the level changes. On a level so big that it takes a while, once a stroke is done. */
  let checked: Checked | undefined, looking: { version: number; work: Slices<Checked>; took: number } | undefined, wrong: Unfinished[] = [], over: CheckView | undefined, byChecks = false, wayOf = -1, wayTook = 0, glance = 0;
  function wayNow(): Way {
    if (checked?.level !== doc.whole) checked = undefined;
    if (doc.whole.grid.w * doc.whole.grid.h > AT_ONCE) { if (wayOf !== doc.version && !drag) lookSlowly(); return checked?.way ?? NO_WAY; }
    if (!checked || (wayOf !== doc.version && !(drag && wayTook > 12))) { const began = performance.now(); noteDown(check(doc.whole), performance.now() - began); }
    return checked!.way;
  }
  const AT_ONCE = 100 * 100, NO_WAY: Way = { findings: [], route: [], stops: [], reach: () => 'closed', behindTrees: () => false, solid: [], frozen: [] }; // tiles
  /** A gigantic level is looked over a little in every frame, so nothing stops meanwhile. A change starts it over. */
  function lookSlowly() {
    if (looking?.version === doc.version) return;
    looking = { version: doc.version, work: checkSteps(doc.whole), took: 0 };
    const go = () => {
      const now = looking;
      if (!now) return;
      if (now.version !== doc.version) return (looking = undefined), lookOver();
      if (making && over !== 'way' && o.side !== 'checks') return void requestAnimationFrame(go); // the ideas for the land come first
      const done = goOn(now.work, 5);
      now.took += 5;
      if (!done) return void requestAnimationFrame(go);
      (looking = undefined), noteDown(done.value, now.took), redraw();
    };
    requestAnimationFrame(go);
  }
  /** Takes in what was found. */
  function noteDown(found: Checked, took: number) {
    const l = doc.whole, asks = (p: Level, inside: boolean) => p.things.flatMap((t) => { if (isFlora(t.kind)) return []; const need = needs(p, t, seek(l)); return need ? [{ text: `${inside ? 'Inside a cabin. ' : ''}${nameOf(p.things, t)}: ${need}`, id: inside ? undefined : t.id }] : []; });
    (checked = found), (wrong = [...asks(l, false), ...l.things.flatMap((t) => (t.inside ? asks(t.inside, true) : []))]);
    (wayOf = doc.version), (wayTook = took);
    const n = checked.way.findings.length + wrong.length;
    $('checks').classList.toggle('bad', n > 0);
    $('checks').querySelector('b')!.textContent = `${n}`, ($('checks').querySelector('b')!.hidden = !n);
    $('checks').querySelector('span')!.textContent = n === 1 ? 'problem' : n ? 'problems' : 'No problems';
    if (o.side === 'checks') showPanel();
  }
  /** What is wrong, ready to be shown. It is worked out by `wayNow`. */
  const checksPanel = () => (checked ? checkPanel(checked, doc.home ? [] : wrong, freshState(doc.whole, lacking(), leftNew())) : `${heading('Checks')}<p class="fine">Looking the level over…</p>`);
  /** The number on the Checks button follows a moment after the last change, so it never holds up a stroke. */
  function lookOver() { clearTimeout(glance); glance = setTimeout(() => { if (drag || playing || moving()) return lookOver(); wayNow(), warm(), showNew(); }, 700); }
  /** What undo needs is made a little at a time once the level rests, so the first press of the mouse needn't wait for it. */
  let readying: Slices<void> | undefined;
  function readied() {
    readying = doc.ready();
    const go = () => { if (readying && !goOn(readying, 5)) requestAnimationFrame(go); else readying = undefined; };
    requestAnimationFrame(go);
  }
  const warm = () => { readied(); if (painterly() && !doc.home) far?.warm(doc.whole, scene().places, nameNow(), () => (colours ??= coloursOf(art))); };

  // The Painterly Twilight has a canvas of its own, drawn by the game's shaders. Without WebGL it falls back to plain pictures.
  let screen: PainterlyScreen | undefined, plain = false, aloft: Thing | undefined;
  /** Drawn without its light. Never while light and air are worked on, or there would be nothing to see of them. */
  const dim = () => plain && o.mode !== 'effects' && !isAir(picked?.kind);
  try { screen = new PainterlyScreen(art); screen.canvas.id = 'screen'; view.before(screen.canvas); } catch (e) { console.warn(e); }
  // From far away there is more of a big level in view than can be drawn anew all the time. It is put together from finished squares then.
  const LIVE = 2.6e6; // px of the level that are drawn as they move
  const far = screen && new FarPicture(screen.stage, (part, l, places, onto) => {
    screen!.compose(part, l, farScene!.near(rectAt(part)), farName, { lit: !dim(), hour: farHour, seconds: 0, marks: false, squash: () => 1, still: () => true, calm: true, hand: aloft }, places);
    screen!.stage.finish(part, dim(), onto);
  });
  let farScene: Scene | undefined, farOf = -1, farName = '', farHour: number | undefined, isFar = false, farAt = 0;
  const weather = new WeatherScreen();
  weather.canvas.id = 'weather', view.after(weather.canvas);
  // Weather that is changed turns bit by bit. Another level, or one that was out of sight, has the weather it has at once.
  const sky = new TurningSky(doc.whole.weather), falling = turning(TURN.sky);
  let skyOver: Level | undefined, seenAt = 0, falls = 0;
  function turnWeather(now: number) {
    const { level, whole } = doc, other = level !== skyOver, dt = other || calm.matches || now - seenAt > 1000 ? Infinity : (now - seenAt) / 1000;
    const rains = o.side === 'level' && o.settings === 'weather' && !level.room ? steadyRain(whole.weather.rain) ?? 0 : tried('showers') ? 0.5 : 0, was = falls;
    sky.step(whole.weather, dt), (falls = falling(rains, dt));
    if (dt === Infinity && (other || falls !== was)) weather.fresh();
    if (other) screen?.fresh();
    (skyOver = level), (seenAt = now);
  }
  const painterly = () => doc.whole.look === 'painterly' && !indoors();
  let painted = false, paintedOf = -1; // looked up once for each version of the level: it goes through all of it
  /** Whether what falls in the middle of the window is snow. */
  function snowsHere() {
    const { whole, level: { grid }, version, busy } = doc;
    if (!busy && version !== paintedOf) (painted = hasSnow(whole.grid)), (paintedOf = version);
    if (!painterly() || !whole.weather.snow) return painted;
    const at = whole.weather.line ? cam.pick(grid, { x: innerWidth / 2, y: innerHeight / 2 }) : undefined;
    return snowsAt(whole.weather, painted, at ? (tileAt(grid, at.x, at.y)?.h ?? 0) * STEP : 0);
  }
  /** Planting an area of a Painterly Twilight level. */
  const nature = () => o.mode === 'plants' && painterly();
  /** A landscape that makes itself. */
  const random = () => o.mode === 'random' && painterly() && !o.side;
  /** A trail with thick forest on both sides. */
  const trailing = () => o.mode === 'trail' && painterly() && !o.side;
  let last = -1; // the step of the clock that was drawn last
  let watched = 0; // when the day began that is being watched
  const hourNow = (now: number) => (o.watching ? (doc.whole.light.time + (now - watched) / 1000) % 24 : undefined);
  /** The signs of placed light and air, which the game doesn't show. */
  const signs = () => o.mode === 'effects' || o.mode === 'erase' || isAir(picked?.kind) || (o.mode === 'select' && (choosing || drag?.kind === 'band' || airy()));
  /** Whether there is light in the air among what is chosen. Asked for everything that is drawn, so it is not looked up each time. */
  const airy = () => { const { group } = o; if (group !== aired.of || group.size !== aired.size) aired = { of: group, size: group.size, is: [...group].some((t) => isAir(t.kind)) }; return aired.is; };
  let aired: { of?: ReadonlySet<Thing>; size: number; is: boolean } = { size: 0, is: false };
  /** Light is being worked on, so it shows, whatever View says. */
  const lit = () => dusk || o.side === 'level' || o.mode === 'effects' || (o.mode === 'build' && isLight(o.thing)) || (!!picked && isPlaced(picked.kind));
  let behindNow: unknown[] = []; // what the Painterly picture behind the tools was last drawn from
  let moved = 0, stood = { x: 0, y: 0, scale: 0 }; // when the view moved last, and where it was
  /** Whether the view is moving, or did until just now. Nothing lights up under the pointer then. */
  const moving = () => performance.now() - moved < 140;
  /** What to paint of a level around what shows, so that moving the view a little needs no painting: a sixth of the window on each side. */
  function round(v: View, scale: number): View {
    if (scale < 1) return v;
    const x = Math.max(48, Math.min(160, Math.round(v.w / 6))), y = Math.max(48, Math.min(160, Math.round(v.h / 6)));
    return { x: v.x - x, y: v.y - y, w: v.w + 2 * x, h: v.h + 2 * y };
  }
  function render(now: number) {
    const next = ghostNow(), base = cam.origin, by = next?.at && project(next.at.x * TILE, next.at.y * TILE), origin = by ? { x: base.x - Math.round(by.x * cam.scale), y: base.y - Math.round(by.y * cam.scale) } : base, l = next?.level ?? doc.level, tick = calm.matches ? 0 : Math.floor(now / 100) % 32;
    if (stood.x !== cam.x || stood.y !== cam.y || stood.scale !== cam.scale) (stood = { x: cam.x, y: cam.y, scale: cam.scale }), (moved = performance.now());
    if (moving()) redraw(); // so it is drawn once more when it stands still
    const on = painterly() ? target() : undefined, behind = painterly() && !!screen && !screen.lost;
    const held = isFar && !!drag && !next && farScene?.level === l && now - farAt < 90 && cam.scale < 1; // a gigantic level takes in a stroke a few times a second
    const sc = behind ? next?.scene ?? (held ? farScene! : scene()) : undefined, part = viewOf(view, l.grid, origin, cam.scale), name = held ? farName : `${nameNow()}${next ? ghost!.key : ''}`;
    if (held) redraw(); else farAt = now;
    isFar = behind && !!far && part.w * part.h > LIVE;
    if (screen) screen.canvas.hidden = !behind;
    if (behind) ctx.clearRect(0, 0, view.width, view.height);
    else (ctx.fillStyle = '#191a1b'), ctx.fillRect(0, 0, view.width, view.height);
    const shadow = placing() && hover && !onOwn() && !isClimb(o.thing) && o.thing !== 'bridge' && !blocked(l, o.thing, hover.x, hover.y, only(l), hover.off, flipped) ? { ...hover, kind: o.thing as Thing['kind'] } : undefined; // where the thing in the hand would stand
    // Between two steps of the clock the level behind the tools is the same picture, and a view that moves only moves it. At each
    // step it is painted, moving or not, so leaves and water never stop. `LIVE` keeps that small enough for one frame.
    const wide = isFar ? part : round(part, cam.scale);
    const same = [l, sc, name, cam.scale, view.width, view.height, cam.dpr, dim(), signs(), picked, shadow && [shadow.kind, shadow.x, shadow.y, shadow.off?.x, shadow.off?.y, flipped, dogLook, o.dogs].join(), calm.matches && on, last];
    const still = behind && !isFar && !o.watching && now >= landing + 50 && same.every((v, i) => v === behindNow[i]) && screen!.holds(part);
    if (!still) behindNow = behind && !isFar ? same : [];
    let shown = still ? [] : !sc ? next?.items() ?? list() : isFar ? (signs() ? sc.signs(rectAt(part)) : []) : sc.items(wide);
    aloft = undefined;
    if (shadow && !still) {
      const next: Thing = (aloft = { kind: shadow.kind, x: shadow.x, y: shadow.y, ...(facing(l, shadow.kind, shadow.x, shadow.y, only(l)?.flip, flipped) ? { flip: true } : {}), ...(shadow.kind === 'hidden' ? { secret: { as: blendIn(l, shadow.x, shadow.y) } } : {}), ...(isDogKind(shadow.kind) ? handDog(shadow.kind, shadow.x, shadow.y) : {}) });
      stand(next, shadow.off);
      shown = withOne(shown, thingItems(l, art, next).map((i) => ({ ...i, alpha: 0.65 * (i.alpha ?? 1) })));
    }
    if (isFar) {
      const day = hourNow(now);
      const touched = l === doc.level && !!doc.since(farOf); // what changed is known, so it is still the same landscape
      held || (farOf = l === doc.level ? doc.version : -1), (farScene = sc), (farName = name), (farHour = day === undefined ? undefined : Math.round(day * 2) / 2);
      if (far!.draw(view, l, sc!.places, name, JSON.stringify([l.light, l.weather, dim(), farHour]), origin, cam.scale, () => (colours ??= coloursOf(art)), dim() ? [1, 1, 1] : airAt(farHour === undefined ? l.light : { ...l.light, time: farHour }, phaseOf(farHour ?? l.light.time), steadyCloud(l.weather.rain)).gain, moving(), aloft && isAir(aloft.kind) ? { t: aloft, ...airSpot(l.grid, { kind: aloft.kind, tx: aloft.x, ty: aloft.y, dx: aloft.dx, dy: aloft.dy }, usualAir(aloft.kind)), reach: (aloft.kind === 'air-beam' ? 3 : 1) * AIR[aloft.kind].radius } : undefined, touched)) redraw();
      screen!.covers(view, cam.dpr);
      drawItems(ctx, shown, origin, cam.scale, 0, squash(now));
    } else if (still) screen!.place(cam.dpr, origin, cam.scale);
    else if (behind) screen!.draw(view, cam.dpr, l, shown, name, origin, cam.scale, { lit: !dim(), hour: hourNow(now), seconds: calm.matches ? 0 : now / 1000, marks: signs(), squash: squash(now), still: (t) => !!t && (t === picked || t === on), hand: aloft, picked, sky: painterly() && (sky.now.rain || sky.now.wet || sky.now.pool) && snowsHere() ? { ...inSnow(sky.now, 1, doc.whole.weather.puddles === 'always'), fury: sky.now.fury * Math.min(1, falls) } : { ...sky.now, fury: 0 } }, sc!.places, wide);
    else if (!behind) drawItems(ctx, painterly() && !signs() ? shown.filter((i) => !i.mark) : shown, origin, cam.scale, tick, squash(now));
    if (painterly()) { /* its light is in the picture */ } else if (lit()) l.room ? drawRoomLight(ctx, l, origin, cam.scale, calm.matches ? 0 : now / 1000) : drawLight(ctx, l, origin, cam.scale, calm.matches ? 0 : now / 1000, sky.now.cloud);
    drawnNow.clear(), overlay(base, next?.at ? doc.level : l);
    for (const id of regions.keys()) if (!drawnNow.has(id)) regions.delete(id);
    if (mapped && !l.room && map.show(doc.level, doc.version, list, () => (colours ??= coloursOf(art)), mapDots, now)) redraw();
  }

  /** The line round an area, on the height of each tile, and a light over it. */
  function fence(origin: Vec, g: Level['grid'], a: Area, colour: string, fill: string) {
    const s = cam.scale, at = (x: number, y: number, h: number) => { const p = project(x * TILE, y * TILE, h * STEP); return [origin.x + p.x * s, origin.y + p.y * s] as const; };
    const rim = new Path2D(), face = new Path2D();
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
      const h = tileAt(g, x, y)?.h ?? 0, corners = [at(x, y, h), at(x + 1, y, h), at(x + 1, y + 1, h), at(x, y + 1, h)];
      corners.forEach((c, i) => (i ? face.lineTo(...c) : face.moveTo(...c)));
      face.closePath();
      [y === a.y, x === a.x + a.w - 1, y === a.y + a.h - 1, x === a.x].forEach((edge, i) => { if (edge) rim.moveTo(...corners[i]), rim.lineTo(...corners[(i + 1) % 4]); });
    }
    (ctx.fillStyle = fill), ctx.fill(face);
    ctx.lineCap = 'round';
    for (const [line, width] of [['#241520', 4], [colour, 2]] as const) (ctx.strokeStyle = line), (ctx.lineWidth = width * cam.dpr), ctx.stroke(rim);
    ctx.lineCap = 'butt';
  }

  /** A tile's outline on its own height. `corner`: centred on its north corner, where paths are painted. */
  function outline(origin: Vec, c: Cell, line: string, fill = '', width = 1.5, corner = false) {
    const { grid: g } = doc.level, t = tileAt(g, corner ? Math.min(c.x, g.w - 1) : c.x, corner ? Math.min(c.y, g.h - 1) : c.y);
    if (!t) return;
    const p = project(c.x * TILE, c.y * TILE, t.h * STEP + (corner ? TILE / 2 : 0)), s = cam.scale, x = origin.x + p.x * s, y = origin.y + p.y * s;
    ctx.beginPath();
    const tops = t.soft && !corner && topsAt(g, c.x, c.y);
    [[0, 0], [TILE, TILE / 2], [0, TILE], [-TILE, TILE / 2]].forEach(([dx, dy], i) => ctx.lineTo(x + dx * s, y + (dy - (tops ? (tops[i] - t.h) * STEP : 0)) * s));
    ctx.closePath();
    if (fill) (ctx.fillStyle = fill), ctx.fill();
    (ctx.strokeStyle = line), (ctx.lineWidth = width * cam.dpr), ctx.stroke();
  }

  /** The outline round a whole area, so what stands in it stays easy to see. */
  function border(origin: Vec, cells: readonly Cell[], line: string, fill: string, width: number) {
    const { w } = doc.level.grid, inside = new Set(cells.map((c) => c.y * w + c.x));
    drawArea(ctx, doc.level.grid, cells, inside, inside, { left: -origin.x, top: -origin.y, scale: cam.scale, dpr: cam.dpr }, cam.w, cam.h, line, fill, width);
  }

  /** The same for one that can be most of a gigantic level. `id`: what it is, as it keeps its picture until that changes. */
  function region(origin: Vec, id: string, cells: ReadonlySet<number>, line: string, fill: string, width: number) {
    const { grid: g } = doc.level;
    if (cells.size <= 1500) return border(origin, [...cells].map((c) => ({ x: c % g.w, y: Math.floor(c / g.w) })), line, fill, width);
    let by = regions.get(id);
    if (!by) regions.set(id, (by = new Kept()));
    drawnNow.add(id);
    if (by.draw(ctx, new AreaLine(g, cells, line, fill, width), [cells, cells.size, marked, doc.version], g, origin, cam, moving())) redraw();
  }
  const regions = new Map<string, Kept>(), drawnNow = new Set<string>();
  /** Where a trail goes that was made, so it can be found and clicked. `at`: the mouse is on it. */
  function madeTrail(origin: Vec, t: Trail, at: boolean) {
    const { w } = doc.level.grid;
    let on = trailCells.get(t);
    if (!on) { const listed = new Set([...t.line, ...t.gaps]); trailCells.set(t, (on = { listed, cells: [...listed].map((k) => ({ x: k % w, y: Math.floor(k / w) })) })); }
    drawArea(ctx, doc.level.grid, on.cells, on.listed, on.listed, { left: -origin.x, top: -origin.y, scale: cam.scale, dpr: cam.dpr }, cam.w, cam.h, at ? '#ffffffd0' : '#ffffff70', at ? '#ffffff20' : '#ffffff08', at ? 1.5 : 1);
  }
  const trailCells = new WeakMap<Trail, { listed: Set<number>; cells: Cell[] }>();

  function label(origin: Vec, t: Thing, text: string, up = nameOver(doc.level, t)) {
    const f = spotOf(t), p = project(f.x, f.y, surfaceZ(doc.level.grid, f.x, f.y));
    ctx.font = `600 ${13 * cam.dpr}px 'Figtree Variable', system-ui`;
    ctx.textAlign = 'center';
    (ctx.lineWidth = 3 * cam.dpr), (ctx.strokeStyle = '#241520'), (ctx.fillStyle = '#ffd75e');
    ctx.strokeText(text, origin.x + p.x * cam.scale, origin.y + (p.y - up) * cam.scale);
    ctx.fillText(text, origin.x + p.x * cam.scale, origin.y + (p.y - up) * cam.scale);
  }

  const WHITE = [255, 255, 255] as const, GOLD = [255, 215, 94] as const, RED = [255, 122, 100] as const, pointed = new Outline(), chosen = new Outline();
  const kept = new Kept();
  let heights: Heights | undefined;
  // The letters come late, so the numbers are drawn anew.
  void document.fonts?.load("600 11px 'Figtree Variable'", '0').then(() => { (heights = undefined), kept.forget(), redraw(); });
  function overlay(origin: Vec, shown: Level) {
    const { grid: g, things } = doc.level;
    if (over && (shown === doc.level || nature())) {
      const now = over === 'height' && !doc.home ? undefined : wayNow(), still = !moving();
      if (!now) { if (heights?.grid !== g) heights = new Heights(g); if (kept.draw(ctx, heights, [g, doc.version], g, origin, cam, !still)) redraw(); }
      else if (over === 'way' || over === 'height' || doc.home) { if (drawWay(ctx, kept, now, doc.level, doc.home, doc.version, origin, cam, !still)) redraw(); }
      else if (checked && drawCheck(ctx, kept, checked, over, () => (!painterly() ? list() : isFar ? [] : scene().items(viewOf(view, doc.level.grid, origin, cam.scale))), origin, cam, !still)) redraw();
    }
    if (shown.room && o.mode === 'ground') g.tiles.forEach((t, i) => t.off && outline(origin, { x: i % g.w, y: Math.floor(i / g.w) }, '#ffffff1c', '', 1));
    const part = { left: -origin.x / cam.scale, top: -origin.y / cam.scale, right: (cam.w - origin.x) / cam.scale, bottom: (cam.h - origin.y) / cam.scale };
    if (grid && cam.scale >= 0.4) tilesIn(g, part, (x, y) => outline(origin, { x, y }, '#0006', '', 1));
    if (o.mode === 'ground' && !o.auto && !shown.room) {
      ctx.fillStyle = '#fff';
      tilesIn(g, part, (x, y) => {
        const t = tileAt(g, x, y)!;
        if (!t.piece) return;
        const p = project((x + 0.5) * TILE, (y + 0.5) * TILE, t.h * STEP);
        ctx.fillRect(origin.x + (p.x - 1) * cam.scale, origin.y + (p.y - 1) * cam.scale, 2 * cam.scale, 2 * cam.scale);
      });
    }
    const on = target(), round = (by: Outline, t: Thing, colour: readonly [number, number, number], tint: number) => by.draw(ctx, partsOf(t), t, nameNow(), origin, cam.scale, cam.dpr, colour, tint);
    if (picked) { if (!round(chosen, picked, GOLD, 0)) outline(origin, picked, '#ffd75e', '', 2); rings(origin, picked), drawTurn(origin, picked); }
    if (aloft && isDogKind(aloft.kind)) dogSees(origin, aloft, true);
    if (o.group.size) ring(origin, round);
    if (drag?.kind === 'band' && drag.far) square(origin, drag.from, drag.to);
    if (on && (on !== picked || o.mode === 'erase')) { if (!round(pointed, on, o.mode === 'erase' ? RED : o.aim ? GOLD : WHITE, 0.12)) outline(origin, on, '#fff', '#ffffff30', 2); }
    if (special.on && shown === doc.level) {
      if (!special.off.has('limits') && !indoors() && !limiting() && !tried('edge')) limits.draw(origin);
      drawSigns(ctx, specialNow(), signShows, origin, cam);
      if (!drag) signNames(origin, [picked, on]);
    }
    // The two that matter most stay findable, also behind a tree.
    for (const t of painterly() ? ((random() || trailing()) && ghost?.scene ? ghost.scene : scene()).places.signs : things) if (t.kind === 'exit' || t.kind === 'start' || t.kind === 'mat') label(origin, t, { exit: 'Exit', start: 'Start', mat: 'Way out' }[t.kind]);
    if (o.mode === 'story' || setter(picked) === 'story') story(origin);
    if (o.mode === 'enemies' || setter(picked) === 'enemies' || o.aim?.what === 'group') enemies(origin);
    if (o.mode === 'goals' || setter(picked) === 'goals') secrets(origin);
    if (o.mode === 'effects' || isSound(picked?.kind)) sounds(origin);
    if (nature()) natural(origin);
    if (random() && o.land.cells.size && shown === doc.level) region(origin, 'land', o.land.cells, '#ffffffd0', '#ffffff14', 1.5);
    if (trailing() && doc.level.trails) { const at = hover && !drag && !trailDrawn(o.trail) ? trailOn(doc.level, reach(hover)) : undefined; for (const t of doc.level.trails) if (t.id !== o.trail.open?.id) madeTrail(origin, t, t === at); }
    if (hilling() && hover && !drag) reachLine(origin, { size: 2 * o.hill.wide, round: true });
    if (drag?.kind === 'climb' && drag.on.size) region(origin, 'climb', drag.on, drag.no ? '#ff8f6b' : '#ffffffd0', drag.no ? '#ff8f6b30' : '#ffffff24', 1.5);
    if (trailing()) for (const [on, colour, fill] of [[o.trail.line, '#ffffffd0', '#ffffff14'], [o.trail.gaps, '#ffd75e', '#ffd75e24']] as const) if (on.size) region(origin, `trail ${colour}`, on, colour, fill, 1.5);
    if (tried('edge')) limits.draw(origin);
    if (sizer.isOpen) sizer.draw(origin, touching ? undefined : mouse);
    if (copying()) {
      const a = o.copying.stamp ? !drag && spot() : o.copying.area, no = o.copying.stamp && shown === doc.level;
      if (a) fence(origin, shown.grid, a, no ? '#ff8d78' : '#fff', no ? '#d2452f50' : o.copying.stamp ? '#ffffff14' : '#ffffff24');
      if (a || !hover) return;
    }
    if (planting && !drag && follows()) border(origin, [...planting.cells.values()], '#ffffffa0', '#ffffff0c', 1.5);
    if (outlining()) return outlining()!.draw(origin);
    if (!hover || on || gripped(mouse) || dogGrip(mouse) || drag?.kind === 'look' || drag?.kind === 'move' || drag?.kind === 'turn' || drag?.kind === 'group' || drag?.kind === 'band' || choosing || o.side === 'level') return;
    if (o.aim) return outline(origin, hover, cant(hover) ? '#ff8d78' : '#ffd75e', '#ffd75e40', 2);
    if (hand()) { if (!random() || shown === doc.level) dabs(origin); }
    else if (placing()) {
      // What stands free of the grid shows itself where it will stand, so no tile lights up. Only where it can't go one does.
      if (whyNot()) outline(origin, hover, '#ff8d78', '#d2452f66');
      else if (isClimb(o.thing)) for (const c of climbAt(doc.level.grid, o.thing, hover.x, hover.y, flipped) ?? []) outline(origin, c, '#fff', '#ffffff2e');
      else if (!isLoose(o.thing) || lined()) outline(origin, hover, '#fff', '#ffffff2e');
      else { const next: Thing = { kind: o.thing, x: hover.x, y: hover.y, flip: flipped && canFlip(o.thing) }; stand(next, hover.off), rings(origin, next); }
    }
    else if (o.mode === 'erase') rub(origin, round);
    else outline(origin, hover, '#ffffff80', '', 1);
  }

  // ---------- the size of the level ----------
  /** The Size page is open, so the level's edges can be dragged. */
  const edging = () => o.side === 'level' && o.settings === 'size' && !indoors() && !o.live;
  /** The part of the window the panels leave free, in CSS px from each side. */
  const clear = () => (small() ? { l: 8, r: 8, t: 70, b: 70 } : { l: $('rail').offsetWidth + 24, r: ($('side').offsetWidth || 320) + 24, t: 76, b: 76 });
  const sizer = new SizeTool({
    ctx, cam, doc, side: $('side'), clear, redraw, refresh: () => refresh(),
    seen: (level, key) => ghostly(key, level),
    label: (t, text) => label(cam.origin, t, text),
    slide: (by) => slideView(by),
    before: () => { letGo(o.nature), letLandGo(o.land), letTrailGo(o.trail), delete o.copying.area, areas.drop(), limits.drop(), rounds.drop(), (picked = undefined), (o.group = new Set()), (hover = undefined); }, // they know places by number
    close: () => openSide(),
  });
  o.sized = () => sizer.now();
  /** Closes its page. What is planned isn't lost, but Cancel and Esc let go of it. */
  const leaveSize = () => (sizer.any ? openSide() : sizer.cancel());
  const sayMeasure = () => { const { w, h } = doc.whole.grid, b = $('mapsize').firstElementChild!, text = `${w} × ${h}`; if (b.textContent !== text) b.textContent = text; };
  $('mapsize').onclick = () => { if (sizer.isOpen) return leaveSize(); (o.settings = 'size'), openSide('level'); };

  type Round = (by: Outline, t: Thing, colour: readonly [number, number, number], tint: number) => boolean;
  /** How far the eraser reaches, lying on the land, and what goes with a click here. */
  function rub(origin: Vec, round: Round) {
    if (!hover) return;
    const v = drag && drag.kind !== 'size' ? undefined : goingNow();
    if (!brushing()) return outline(origin, hover, v ? '#ff8d78' : '#fff', v ? '#d2452f66' : '');
    const { grid: g } = doc.level;
    if (v && v.ground.length + v.built.length) border(origin, v.ground.length ? v.ground : v.built, '#ff8d78', '#d2452f66', 1.5);
    // A great many get their rings from the plots they are in. A few get a line round each.
    if (v && v.count > FEW) plots.draw(ctx, doc.level, v.whole, origin, partOf(origin, cam.scale, cam.w, cam.h), cam.scale, cam.dpr, '#ff7a64');
    const them = v && v.count <= FEW ? v.whole.reduce<Thing[]>((all, p) => [...all, ...p.plain], v.things) : v?.things;
    if (them?.length) ring(origin, round, them, RED, '#ff7a64', v!.count > FEW);
    reachLine(origin, o.eraser);
  }
  /** What a press with the brush would take: the tiles themselves while they are few, or how far it reaches. */
  function dabs(origin: Vec) {
    const b = hand()!;
    if (!hover || (drag?.kind === 'size' && !resizing())) return;
    if (howNow(b) === 'fill') {
      const { on } = flooded(hover), up = cornered() && painterly() ? (TILE / 2) * cam.scale : 0; // corners are the middles of tiles half a tile up
      return region({ x: origin.x, y: origin.y - up }, 'fill', on, '#fff', '#ffffff24', 2);
    }
    if (drag?.kind !== 'pull' && b.brush.size > 9) return reachLine(origin, b.brush);
    const cells = drag?.kind === 'pull' ? drag.cells : reach(hover);
    if (cells.length > 81) border(origin, cells, '#fff', '#ffffff2e', 1.5);
    else if (o.mode === 'plants' || random() || trailing()) border(origin, cells, '#fff', '#ffffff24', 2);
    else for (const c of cells) outline(origin, c, '#fff', '#ffffff2e', 1.5, cornered());
  }
  /** The edge of a brush, lying on the land. */
  function reachLine(origin: Vec, b: Pick<Brush, 'size' | 'round'>) {
    const { grid: g } = doc.level;
    ctx.beginPath();
    for (const at of edgeOf(b, spotAt(hover!))) {
      const p = project(at.x, at.y, surfaceZ(g, at.x, at.y));
      ctx.lineTo(origin.x + p.x * cam.scale, origin.y + p.y * cam.scale);
    }
    ctx.closePath();
    for (const [colour, width] of [['#241520', 4], ['#fff', 2]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * cam.dpr), ctx.stroke();
  }
  /** The line round each of those that are chosen. A great many get a ring at their foot instead, which is quicker to draw. */
  let lines = new Map<Thing, Outline>();
  const plots = new Plots(), FEW = 60;
  const many = new Kept(), MANY = 1500;
  function ring(origin: Vec, round: Round, all: readonly Thing[] | ReadonlySet<Thing> = o.group, tone: readonly [number, number, number] = GOLD, line = '#ffd75e', feet = false) {
    const count = 'size' in all ? all.size : all.length, old = lines, { grid: g } = doc.level, s = cam.scale, part = partOf(origin, s, cam.w, cam.h);
    lines = new Map();
    if (count > MANY && painterly() && 'size' in all) {
      const near = (r: Rect) => scene().places.near(r);
      return void (many.draw(ctx, new Chosen(g, all, near, line), [all, count, doc.version], g, origin, cam, moving()) && redraw());
    }
    const bare = feet || count > FEW ? all : [...all].filter((t) => { const by = old.get(t) ?? new Outline(); return !(lines.set(t, by), round(by, t, tone, 0)); });
    footRings(ctx, g, bare, part, { left: -origin.x, top: -origin.y, scale: s, dpr: cam.dpr }, line);
  }
  function square(origin: Vec, a: Vec, b: Vec) {
    const s = cam.scale;
    ctx.beginPath(), ctx.rect(origin.x + Math.min(a.x, b.x) * s, origin.y + Math.min(a.y, b.y) * s, Math.abs(a.x - b.x) * s, Math.abs(a.y - b.y) * s);
    (ctx.fillStyle = '#ffffff1f'), ctx.fill();
    for (const [colour, width] of [['#241520', 3], ['#fff', 1]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * cam.dpr), ctx.stroke();
  }

  /** What nobody walks through of a plant, a stone or a log. */
  function rings(origin: Vec, t: Pick<Thing, 'kind' | 'x' | 'y' | 'dx' | 'dy' | 'flip' | 'turn'>) {
    if (!isSolidFlora(t.kind)) return;
    const z = (tileAt(doc.level.grid, t.x, t.y)?.h ?? 0) * STEP;
    for (const b of standing(flora(t.kind), t).blockers) {
      const line = new Path2D();
      trace(line, b, (x, y) => { const p = project(x, y, z); return [origin.x + p.x * cam.scale, origin.y + p.y * cam.scale]; });
      for (const [colour, width] of [['#241520', 4], ['#ffd75e', 2]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * cam.dpr), ctx.stroke(line);
    }
  }
  let guarded: { of: Level['grid']; name: string; mine: Set<number>; rest: Set<number> } | undefined;
  /** The area being planted, or the ground that stays clear. */
  function natural(origin: Vec) {
    const n = o.nature, { grid: g } = doc.level;
    if (n.show === 'keep') {
      if (!guarded || guarded.of !== g || (!drag && guarded.name !== nameNow())) { const mine = new Set(g.tiles.flatMap((t, i) => (t.keep ? [i] : []))); guarded = { of: g, name: nameNow(), mine, rest: new Set([...guardsOf(doc.level)].filter((k) => !mine.has(k))) }; } // a stroke keeps it up to date by itself
      const { mine, rest } = guarded;
      region(origin, 'rest', rest, '#ffffff70', '#ffffff14', 1);
      region(origin, 'mine', mine, '#ffd75e', '#ffd75e40', 2);
    } else if (n.cells.size) region(origin, 'nature', n.cells, '#ffffffd0', '#ffffff0a', 1.5);
  }

  /** Where a thing stands, or the middle of a tile. */
  const middle = (c: Cell | Thing) => ('kind' in c ? spotOf(c) : { x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE });
  /** Ways to draw on the level: a tile's middle or where a thing stands, a line between two, a numbered dot, an area. */
  function marks(origin: Vec) {
    const s = cam.scale;
    const spot = (c: Cell | Thing) => { const f = middle(c), p = project(f.x, f.y, surfaceZ(doc.level.grid, f.x, f.y)); return { x: origin.x + p.x * s, y: origin.y + p.y * s }; };
    const link = (a: Cell, b: Cell, strong: boolean) => {
      const p = spot(a), q = spot(b);
      ctx.beginPath(), ctx.moveTo(p.x, p.y), ctx.lineTo(q.x, q.y);
      ctx.setLineDash([6 * cam.dpr, 5 * cam.dpr]);
      for (const [colour, width] of [['#241520', 4], [strong ? '#ffd75e' : '#ffffffa0', 2]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * cam.dpr), ctx.stroke();
      ctx.setLineDash([]);
    };
    const dot = (c: Cell, text: string, strong = true) => {
      const p = spot(c);
      ctx.beginPath(), ctx.arc(p.x, p.y, 11 * cam.dpr, 0, 7);
      (ctx.fillStyle = strong ? '#ffd75e' : '#ffffffc0'), ctx.fill();
      (ctx.fillStyle = '#241520'), (ctx.font = `600 ${13 * cam.dpr}px 'Figtree Variable', system-ui`), (ctx.textAlign = 'center');
      ctx.fillText(text, p.x, p.y + 4.5 * cam.dpr);
    };
    /** The tiles the squad walks into, round a scene or a group. */
    const area = (t: Thing, size: number, mine: boolean) => border(origin, brush(doc.level.grid, { x: t.x, y: t.y }, size, false, false), mine ? '#ffd75e' : '#ffffff70', mine ? '#ffd75e20' : '#ffffff0c', 1.5);
    return { spot, link, dot, area };
  }
  /** A ring on the ground, seen from the side: twice as wide as it is high. `reach` in tiles. */
  function ringRound(p: Vec, reach: number, mine: boolean) {
    const r = reach * TILE * Math.SQRT2 * cam.scale;
    ctx.beginPath(), ctx.ellipse(p.x, p.y, r, r / 2, 0, 0, 7);
    if (mine) (ctx.fillStyle = '#ffd75e1c'), ctx.fill();
    (ctx.strokeStyle = mine ? '#ffd75e' : '#ffffff60'), (ctx.lineWidth = (mine ? 2 : 1.5) * cam.dpr), ctx.stroke();
  }
  /** What is in the level but the plants, of which a big level has very many. */
  const others = () => (painterly() ? scene().places.others : doc.level.things);

  // ---------- special things ----------
  const special = readShown(localStorage);
  let specialOf: { name: string; level: Level; all: Special[]; names?: string[] } | undefined;
  /** Every enemy, goal, story piece, effect and the like, looked for once in each version of the level. */
  function specialNow() {
    if (specialOf?.name !== nameNow() || specialOf.level !== doc.level) specialOf = { name: nameNow(), level: doc.level, all: specials(doc.level, others(), painterly() ? scene().places.lamps : doc.level.things.filter((t) => isLight(t.kind))) };
    return specialOf.all;
  }
  const specialNames = () => { const all = specialNow(); return (specialOf!.names ??= namesOf(all, others(), doc.whole.look)); };
  /** Light and air have signs of their own while they are worked on. */
  const signShows = (s: Special) => !special.off.has(s.sort) && !(s.sort === 'air' && painterly() && signs());
  function signNames(origin: Vec, on: (Thing | undefined)[]) {
    for (const t of new Set(on)) { const i = t && t.kind !== 'start' && t.kind !== 'exit' ? specialNow().findIndex((s) => s.t === t) : -1; if (i >= 0) label(origin, t!, specialNames()[i], signOver(doc.level, t!)); }
  }
  /** The map always has the start, the exit and the enemies, and the rest while their signs show. */
  const mapSorts = () => (Object.keys(SORTS) as Sort[]).filter((s) => s !== 'limits' && (special.on ? !special.off.has(s) : s === 'enemies'));
  function mapDots() {
    const on = new Set(mapSorts());
    return specialNow().flatMap(({ t, sort }) => {
      const rank = t.kind === 'start' ? 3 : t.kind === 'exit' ? 2 : sort === 'enemies' ? 1 : 0;
      if (rank < 2 && !on.has(sort)) return [];
      const f = spotOf(t);
      return [{ at: project(f.x, f.y, surfaceZ(doc.level.grid, f.x, f.y)), colour: t.kind === 'start' ? '#fff' : SORTS[sort].colour, rank }];
    });
  }
  /** Signs on or off, and which. `list`: opens the list too, or closes it. */
  function showSpecial(on: boolean, list?: boolean) {
    (special.on = on), writeShown(localStorage, special), shows('specialbtn', on), map.redot(), menusSoon();
    if (list !== undefined && list !== (o.side === 'special')) openSide(list ? 'special' : undefined); else refresh();
  }
  function specialAct(what: string, v: string) {
    if (what === 'done') return openSide();
    if (what === 'special-show') return showSpecial(!special.on);
    if (what === 'special-sort') { const s = v as Sort; if (!special.off.delete(s)) special.off.add(s); return showSpecial(special.on); }
    // Going to one is done in Select, so it can be moved and changed at once.
    const at = what === 'special-go' ? specialNow()[+v]?.t : undefined, limit = what === 'special-limit' ? doc.whole.limits?.[+v] : undefined;
    if (limit) { setMode('limits'), act('limit-goto', v); return; }
    if (!at) return;
    if (picked === at) return openSide();
    if (o.mode !== 'select') setMode('select');
    if (cam.scale < cam.dpr) (cam.scale = Math.max(1, Math.round(cam.dpr))), showZoom();
    (o.side = 'special'), (o.group = new Set()), (picked = at), look(at), sayHint(), refresh();
  }
  /** How far placed sounds are heard. The picked one last, so nothing lies over it. */
  function sounds(origin: Vec) {
    const { spot } = marks(origin);
    for (const t of [...others()].sort((a, b) => +(a === picked) - +(b === picked))) if (isSound(t.kind)) ringRound(spot(t), readVoice(t.kind, t.voice).reach, t === picked);
  }
  const dogViews = new DogViews();
  /** What a dog sees: the edge of its view, and for the one it is about also the ground it really sees. */
  function dogSees(origin: Vec, t: Thing, mine: boolean) {
    const l = doc.level, s = cam.scale, line = (all: Vec[]) => { ctx.beginPath(); for (const p of all) ctx.lineTo(origin.x + p.x * s, origin.y + p.y * s); ctx.closePath(), ctx.stroke(); };
    if (mine) {
      const { x0, y0, x1, y1 } = viewTiles(t), path = dogViews.get(l, doc.version, t, () => (painterly() ? scene().places.about(x0, y0, x1, y1) : l.things));
      ctx.save(), ctx.translate(origin.x, origin.y), ctx.scale(s, s), (ctx.fillStyle = '#ffd75e38'), ctx.fill(path), ctx.restore();
    }
    (ctx.strokeStyle = mine ? '#ffd75e' : '#ffffff60'), (ctx.lineWidth = (mine ? 2 : 1.5) * cam.dpr), line(viewEdge(l, t));
    if (mine && t.dog?.ears) ctx.setLineDash([3 * cam.dpr, 5 * cam.dpr]), (ctx.strokeStyle = '#8fd8ff'), line(viewEdge(l, t, t.dog.ears * TILE, 360)), ctx.setLineDash([]);
  }
  /** The handles of the dog that is picked. One that sees all round and never was turned has none: its kind comes first. */
  const dogGrip = (at: Vec | undefined): Grip | undefined => {
    if (!at || !picked?.dog?.cone || !isDogKind(picked.kind) || o.aim || o.side === 'level' || choosing || space || (drag && drag.kind !== 'look')) return;
    if (drag?.kind === 'look') return drag.grip;
    const p = cam.toLevel(at), most = ((touching ? 20 : 11) * cam.dpr) / cam.scale;
    return gripsOf(doc.level, picked).find(([, q]) => Math.hypot(q.x - p.x, q.y - p.y) < most)?.[0];
  };
  function dogGrips(origin: Vec, t: Thing) {
    if (!t.dog?.cone || o.aim || (drag && drag.kind !== 'look')) return;
    const hot = dogGrip(mouse), s = cam.scale, [foot] = viewEdge(doc.level, t, 0, 0), all = gripsOf(doc.level, t), tip = all[0][1];
    ctx.beginPath(), ctx.moveTo(origin.x + foot.x * s, origin.y + foot.y * s), ctx.lineTo(origin.x + tip.x * s, origin.y + tip.y * s);
    for (const [c, w] of [['#241520', 3.5], ['#ffd75e', 1.5]] as const) (ctx.strokeStyle = c), (ctx.lineWidth = w * cam.dpr), ctx.stroke();
    for (const [grip, p] of all) for (const [colour, r] of [['#241520', grip === hot ? 9 : 7], [grip === hot ? '#fff' : '#ffd75e', grip === hot ? 7 : 5]] as const) (ctx.fillStyle = colour), ctx.beginPath(), ctx.arc(origin.x + p.x * s, origin.y + p.y * s, r * cam.dpr, 0, 7), ctx.fill();
  }

  /** How far dogs see, where they walk, and where groups come from. */
  function enemies(origin: Vec) {
    const things = others(), { spot, link, dot, area } = marks(origin);
    // The picked one last, so nothing lies over it.
    for (const t of [...things].sort((a, b) => +(a === picked) - +(b === picked))) {
      const mine = t === picked;
      if (isDogKind(t.kind)) {
        dogSees(origin, t, mine);
        if (mine) dogGrips(origin, t);
        const stops = (t.dog?.walk ?? []).map(([x, y]) => ({ x, y })), way: Cell[] = [t, ...stops, ...(t.dog?.round ? [t] : [])];
        for (let i = 1; i < way.length; i++) link(way[i - 1], way[i], mine);
        if (mine) stops.forEach((c, i) => dot(c, String(i + 1)));
      }
      const g = t.group;
      if (!g) continue;
      if (g.start === 'walk') area(t, g.size, mine);
      const after = things.find((o) => o.id !== undefined && o.id === g.after);
      if (after) link(after, t, mine);
      if (g.from) link(g.from, t, mine), dot(g.from, String(headCount(g)), mine);
    }
    for (const t of things) if (t.group) label(origin, t, nameOf(things, t));
  }

  /** What the story things are called, what they are linked to, and how close the squad must come. */
  function story(origin: Vec) {
    const things = others(), { link, dot, area } = marks(origin);
    const find = (id?: number) => (id === undefined ? undefined : things.find((t) => t.id === id));
    for (const t of things) {
      const mine = t === picked, to = (id?: number) => { const on = find(id); if (on) link(t, on, mine || on === picked); };
      t.opens?.forEach(to);
      if (!t.scene) continue;
      to(t.scene.puzzle), to(t.scene.group);
      if (t.scene.start === 'walk') area(t, t.scene.size, mine);
      t.scene.steps.forEach((step, i) => {
        if (step.do === 'open') to(step.gate);
        if (step.do !== 'look' || !mine) return;
        const on = find(step.on) ?? (step.x === undefined || step.y === undefined ? undefined : { x: step.x, y: step.y });
        if (!on || !tileAt(doc.level.grid, on.x, on.y)) return;
        link(t, on, true);
        dot(on, String(i + 1));
      });
    }
    const named = new Set<Thing>(); // a wide gate is named once
    for (const t of things) if (isStory(t.kind) && !named.has(t)) {
      (isDoor(t.kind) && t.id !== undefined ? gateRow(things, t.id) : [t]).forEach((g) => named.add(g));
      label(origin, t, nameOf(things, t));
    }
  }

  /** Where the secrets are, which nothing else in the level shows. */
  function secrets(origin: Vec) {
    const things = others(), named = new Set<Thing>();
    for (const t of things) if (isSecret(t.kind)) outline(origin, t, '#ffd75e', '#ffd75e30');
    for (const t of things) if (t.kind === 'treat' || (isSecret(t.kind) && !named.has(t))) {
      if (t.kind !== 'treat') sameSecret(things, t).forEach((s) => named.add(s));
      label(origin, t, nameOf(things, t));
    }
  }

  // ---------- what the pointer is on ----------
  type Hover = NonNullable<ReturnType<Camera['pick']>>;
  const SNAP_KEY = 'crazy-squad/editor-snap';
  let centred = false; // Shift is held
  let snaps = localStorage.getItem(SNAP_KEY) === 'on'; // Snap to grid is on, until it is switched off
  /** What is put down or moved lines up with the grid. Shift does the opposite of the switch. A brush has Shift for its size. */
  const lined = () => (o.mode === 'erase' ? centred : !hand() && centred !== snaps);
  const pick = (at: Vec) => { const h = cam.pick(doc.level.grid, at); return h && lined() ? { ...h, off: { x: 0, y: 0 } } : h; };
  /** From a thing's foot to the pointer, in the window's px. */
  function held(t: Thing, at: Vec) {
    const f = footOf(t), p = project(f.x, f.y, surfaceZ(doc.level.grid, f.x, f.y)), c = cam.toLevel(at);
    return { x: (c.x - p.x) * cam.scale / cam.dpr, y: (c.y - p.y) * cam.scale / cam.dpr };
  }
  type Drag =
    | { kind: 'pan'; last: Vec; /** Pressed beside the level: let go here again, it was a click. */ from?: Vec }
    | { kind: 'paint' | 'place' | 'erase'; last: Vec }
    | { kind: 'pull'; cells: Cell[]; from: number[]; y: number; steps: number; moved: boolean; lower: boolean }
    | { kind: 'hill'; last: Vec; it: Mountain }
    | { kind: 'climb'; last: Vec; cells: Cell[]; way?: ClimbWay; no?: string; /** its tiles, for the outline */ on: Set<number>; stands: Standing }
    | { kind: 'move'; thing: Thing; start: Vec; moved: boolean; grab?: Vec }
    | { kind: 'area'; from: Cell }
    | { kind: 'band'; from: Vec; to: Vec; at: Vec; far: boolean; before: Thing[] } // the square, in px of the level
    | { kind: 'group'; all: Moved[]; lead: Thing; start: Vec; moved: boolean; grab?: Vec; copy: boolean; in: boolean; /** Shift has been down since the press, for the copy. */ shift: boolean; why?: string }
    | { kind: 'turn'; thing: Thing; way: Side; from: number; was: number }
    | { kind: 'look'; thing: Thing; grip: Grip } // a dog's view is turned or shaped
    | { kind: 'size'; y: number; from: number; moved: boolean } // the brush gets bigger or smaller
    | { kind: 'edges' } // the frame of the level does (sizeTool.ts)
    | { kind: 'mark' } // an area for the eraser or a brush, or a no-go area: outlineTool.ts knows
    | { kind: 'done' };
  /** The tile a thing stands on, when only its picture reaches past the edge of the level. */
  const foot = (at: Vec): Hover | undefined => { const t = o.mode === 'select' ? under(at) : undefined; return t && { x: t.x, y: t.y, corner: { x: t.x, y: t.y }, off: { x: 0, y: 0 } }; };
  let hover: Hover | undefined, mouse: Vec | undefined, drag: Drag | undefined;

  // ---------- the box round what is picked, and its handle that turns it ----------
  type Side = 0 | 1 | 2 | 3; // the top of the picture first, then with the clock
  /** The box in px of the view, turned as the thing is. The handle is over it, or on another side when there is no room there. */
  function turnBox(t: Thing, way?: Side) {
    if (!isFlora(t.kind) || !painterly() || !doc.level.things.includes(t)) return;
    const f = footOf(t), p = project(f.x, f.y, surfaceZ(doc.level.grid, f.x, f.y)), s = cam.scale, at = { x: cam.origin.x + p.x * s, y: cam.origin.y + p.y * s }, [l, u, r, d] = framed(flora(t.kind), t.flip), room = 4 * cam.dpr, long = 24 * cam.dpr;
    const box = [l * s - room, u * s - room, r * s + room, d * s + room], x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, on = (q: readonly [number, number]) => { const [a, b] = turned(q, t.turn); return { x: at.x + a, y: at.y + b }; };
    const ends = ([[[x, box[1]], [x, box[1] - long]], [[box[2], y], [box[2] + long, y]], [[x, box[3]], [x, box[3] + long]], [[box[0], y], [box[0] - long, y]]] as const).map(([a, b]) => ({ stem: on(a), handle: on(b) }));
    const seen = ({ handle: h }: (typeof ends)[number]) => h.x > 90 * cam.dpr && h.y > 70 * cam.dpr && h.x < cam.w - 300 * cam.dpr && h.y < cam.h - 60 * cam.dpr;
    const side = way ?? (Math.max(0, ends.findIndex(seen)) as Side);
    return { at, side, corners: ([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]] as const).map(on), ...ends[side] };
  }
  const gripped = (at: Vec | undefined) => {
    if (!at || !picked || o.aim || o.side === 'level' || choosing || space || (drag && drag.kind !== 'turn')) return;
    const b = turnBox(picked), r = view.getBoundingClientRect(), x = (at.x - r.left) * cam.dpr, y = (at.y - r.top) * cam.dpr;
    return b && Math.hypot(b.handle.x - x, b.handle.y - y) < (touching ? 20 : 11) * cam.dpr ? b : undefined;
  };
  const wayTo = (at: Vec, from: Vec) => { const r = view.getBoundingClientRect(); return (Math.atan2((at.y - r.top) * cam.dpr - from.y, (at.x - r.left) * cam.dpr - from.x) * 180) / Math.PI; };
  function drawTurn(origin: Vec, t: Thing) {
    const b = turnBox(t, drag?.kind === 'turn' ? drag.way : undefined), hot = drag?.kind === 'turn' || !!gripped(mouse);
    if (!b) return;
    const line = (colour: string, bold: number) => { for (const [c, w] of [['#241520', bold + 2], [colour, bold]] as const) (ctx.strokeStyle = c), (ctx.lineWidth = w * cam.dpr), ctx.stroke(); };
    ctx.beginPath(), b.corners.forEach((p) => ctx.lineTo(p.x, p.y)), ctx.closePath(), line('#ffffffc0', 1);
    if (drag && drag.kind !== 'turn') return;
    ctx.beginPath(), ctx.moveTo(b.stem.x, b.stem.y), ctx.lineTo(b.handle.x, b.handle.y), line(hot ? '#fff' : '#ffd75e', 1.5);
    for (const [colour, r] of [['#241520', hot ? 9 : 7], [hot ? '#fff' : '#ffd75e', hot ? 7 : 5]] as const) (ctx.fillStyle = colour), ctx.beginPath(), ctx.arc(b.handle.x, b.handle.y, r * cam.dpr, 0, 7), ctx.fill();
  }

  /** Ground is painted on the corners of tiles. */
  const cornered = () => o.mode === 'ground' && !indoors() && onCorners(o.ground) && (painterly() || o.auto || o.ground !== 'path');
  /** The brush of the tool that is open, but for the eraser's, and the ways it has. */
  const hand = () => brushOf(o, doc.level);
  /** The Plants tool, when it works on the level. */
  const planter = () => o.mode === 'plants' && o.plants.show === 'plant';
  /** What a dab of the brush covers here: tiles, or the corners of tiles. */
  const reach = (h: Hover, corners = cornered()): Cell[] => { const { size, round } = hand()!.brush; return brush(doc.level.grid, h, size, corners, round); };
  /** What Fill takes here. It is asked for in every picture, so it is only looked for again once the pointer has left it. `on`: as numbers. */
  function flooded(h: Hover) {
    const { grid: g } = doc.level, soil = painterly() && (nature() || (o.mode === 'ground' && isGround(o.ground))), at = soil && !nature() ? h.corner : h, w = soil ? g.w + 1 : g.w, key = `${nameNow()}.${o.mode}.${soil}`;
    if (flood?.key === key && flood.seen.has(at.y * w + at.x)) return flood;
    let cells = soil ? sameSoil(g, at.x, at.y) : sameGround(g, h, o.mode !== 'plants');
    const seen = new Set(cells.map((c) => c.y * w + c.x));
    if (nature()) cells = cells.filter((c) => tileAt(g, c.x, c.y));
    return (flood = { key, cells, seen, on: soil ? new Set(cells.flatMap((c) => (c.x < g.w && c.y < g.h ? [c.y * g.w + c.x] : []))) : seen });
  }
  let flood: { key: string; cells: Cell[]; seen: ReadonlySet<number>; on: ReadonlySet<number> } | undefined;
  /** The one there already is, of what there is only one of. It moves here, so it isn't in its own way. */
  const only = (l: Level) => (ONLY_ONE.includes(o.thing) ? l.things.find((t) => t.kind === o.thing) : undefined);
  const whyNot = () => hover && blocked(doc.level, o.thing, hover.x, hover.y, only(doc.level), hover.off, flipped);
  /** The thing whose picture is at this point. Where the ground shows it is the ground, so there is nothing, except where that would only be hard to hit. */
  const under = (at: Vec): Thing | undefined => {
    const erasing = o.mode === 'erase' && !sampling, sign = special.on ? signAt(at, specialNow(), signShows, cam.origin, cam, touching ? 8 : 0) : undefined;
    if (sign && (!erasing || wants(o.eraser, kindOf(sign)))) return sign;
    const seen = (i: Item) => !erasing || !i.thing || wants(o.eraser, kindOf(i.thing)); // the eraser looks past what it leaves alone
    const drawn = thingUnder(!painterly() ? list().filter(seen) : scene().at(cam.toLevel(at)).filter((i) => (signs() || !i.mark) && seen(i)), cam.toLevel(at), !!o.aim || !(o.mode === 'select' || o.mode === 'erase'));
    if (drawn) return drawn;
    const h = cam.pick(doc.level.grid, at), there = h && thingAt(painterly() ? { things: scene().places.near(groundOf(h)) } : doc.level, h.x, h.y), wide = touching || o.mode === 'erase' || (o.aim && o.aim.what !== 'look');
    return wide || there?.kind === 'exit' ? there : undefined; // the exit is only a line round its tile
  };
  const groundOf = (c: Cell): Rect => { const p = project((c.x + 0.5) * TILE, (c.y + 0.5) * TILE, 0); return { left: p.x, right: p.x, top: p.y, bottom: p.y }; };
  let touching = false; // a finger is no fine point
  /** The thing a click here would pick, take away or answer with. */
  function target(): Thing | undefined {
    if (!mouse || moving() || o.side === 'level' || drag || carry || space || nature() || random() || trailing() || (o.mode === 'erase' && brushing()) || o.copying.stamp && o.mode === 'select') return;
    const t = gripped(mouse) ? undefined : aimed();
    if (!t) return;
    if (o.aim) return hover && o.aim.what !== 'walk' && o.aim.what !== 'from' && !cant(hover) ? t : undefined;
    if (o.mode === 'erase') return canErase(t) && wants(o.eraser, kindOf(t)) ? t : undefined;
    return o.mode === 'select' || setter(t) === o.mode || own(t) ? t : undefined;
  }
  /** The thing under the pointer, for a question the Story or the Enemies tool asked. */
  const aimed = () => (mouse ? under(mouse) : undefined);
  const onOwn = () => !drag && own(aimed());
  // ---------- the eraser ----------
  /** It has a size, or takes the ground: then it goes by the land under it. Otherwise it takes the one thing that is pointed at. */
  const brushing = () => o.eraser.how !== 'brush' || o.eraser.size > 0 || o.eraser.ground;
  /** It marks an area first, and doesn't take at once. */
  const marking = () => o.mode === 'erase' && !o.side && o.eraser.how !== 'brush';
  const near = (r: Rect) => { if (painterly()) return scene().near(r); const { left, right, top, bottom } = r; return list().filter((i) => { if (!i.thing) return false; const w = i.cut.w * i.scale, h = i.cut.h * i.scale; return i.x + w > left && i.x - w < right && i.y + h > top && i.y - h < bottom; }); };
  const areas = new EraseTool({
    view, ctx, cam, doc, e: o.eraser, bar: $('act'), items: near, things: (part) => (painterly() ? scene().places.near(part) : [...new Set(near(part).flatMap((i) => i.thing ?? []))]), name: nameNow, moving, clear, redraw, refresh,
    counted: () => recount($('side'), areas.what()),
    take: (v) => { doc.begin(), takeAway(v), doc.commit(), refresh(); },
    crop: (by) => { (o.settings = 'size'), openSide('level'), sizer.open(by); },
  });
  o.rubbed = () => areas.what();

  // ---------- no-go areas ----------
  const limiting = () => o.mode === 'limits' && !o.side && !indoors();
  const limits = new LimitTool({ ctx, cam, doc, redraw, refresh });
  o.limits = () => limits.shown();
  /** What is being drawn round: something to erase, somewhere the squad can't go, or what a brush is for. */
  const outlining = () => (marking() ? areas : limiting() ? limits : rounding() ? rounds : undefined);
  /** The brush is a box or a shape. */
  const rounding = () => { const b = !o.side && !o.aim && hand(), how = b && howNow(b); return how === 'box' || how === 'shape'; };
  const rounds = new AreaBrush({
    ctx, cam, doc, redraw, refresh, way: () => { const b = hand(); return b ? howNow(b) : 'box'; },
    fill: (cells, from) => { const { w, h } = doc.level.grid, on = (n: number, most: number) => Math.max(0, Math.min(most - 1, Math.floor(n / TILE))); if (cells.length) starts({ x: on(from.x, w), y: on(from.y, h) }), covers(cornered() ? cornersOf(cells, w) : cells, cells), doc.commit(); },
  });
  /** True when that was all there was to do. */
  function limitAct(what: string, v: string): boolean {
    if (what === 'limit-says') return limits.tell({ says: v }), clearTimeout(typing), (typing = setTimeout(typed, 700)), true;
    typed();
    if (what === 'limit-who') limits.tell({ who: v === '*' ? undefined : v }), doc.commit();
    else if (what === 'limit-how') limits.drop(), (limits.how = v as LimitTool['how']);
    else if (what === 'limit-stay') { const stay = v === 'true'; if (limits.picked) limits.tell({ stay }), doc.commit(); else limits.drop(), (limits.stay = stay); }
    else if (what === 'limit-round') limits.round();
    else if (what === 'limit-goto') { const at = limits.pick(+v); if (at) lookTo(at); }
    else if (what === 'remove') return limits.remove(), true;
    else if (what === 'done') limits.drop();
    else return false;
    return refresh(), true;
  }
  let sampling = false; // the pointer asks what is there, whatever the eraser is set to
  const spotAt = (h: Hover): Vec => ({ x: (h.x + 0.5) * TILE + h.off.x, y: (h.y + 0.5) * TILE + h.off.y });
  /** What goes at these spots, or undefined when that is nothing. */
  function going(spots: Vec[]): Taken | undefined {
    const e = o.eraser;
    let v: Taken;
    if (!brushing()) {
      const t = mouse && under(mouse), built = hover && builtOn(doc.level, hover.x, hover.y);
      v = { things: t && canErase(t) && wants(e, kindOf(t)) ? [t] : [], built: [], ground: [] };
      if (!v.things.length && hover && built && wants(e, built)) v.built.push(...flightOf(doc.level.grid, hover.x, hover.y));
    } else {
      // Only what is near is looked at, so a stroke in a gigantic level costs no more than in a small one.
      const r = 2 * TILE, around = spots.flatMap((s) => { const { left, top, right, bottom } = reachOf(e, s); return [left - r, right + r].flatMap((x) => [top - r, bottom + r].map((y) => project(x, y))); }), xs = around.map((p) => p.x), ys = around.map((p) => p.y);
      v = takenBy(doc.level, e, spots, painterly() ? scene().places.near({ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }) : doc.level.things);
    }
    return v.things.length + v.built.length + v.ground.length ? v : undefined;
  }
  let foreseen: { key: string; v?: Soon } | undefined;
  /** What a click here would take. `whole`: plots of which all goes, beside the rest. `count`: how many things that is. */
  type Soon = Taken & Pick<Found, 'whole' | 'count'>;
  function soon(at: Vec): Soon | undefined {
    if (!brushing() || !painterly()) { const v = going([at]); return v && { ...v, whole: [], count: v.things.length }; }
    const { whole, rest, count } = plots.find(doc.level, o.eraser, at, (r) => scene().places.near(r), doc.version, (v) => doc.since(v));
    return count + rest.built.length + rest.ground.length ? { ...rest, whole, count } : undefined;
  }
  /** What a click would take now. Worked out again only when the pointer, the eraser or the level is another. */
  function goingNow(): Soon | undefined {
    if (!mouse || !hover) return;
    const e = o.eraser, at = spotAt(hover), key = [nameNow(), at.x, at.y, mouse.x, mouse.y, e.size, e.round, e.only, e.ground, e.part, ...e.kinds].join();
    if (foreseen?.key !== key) foreseen = { key, v: soon(at) };
    return foreseen.v;
  }
  function erase(spots: Vec[]) {
    takeAway(spots.length ? going(spots) : undefined);
  }
  function takeAway(v?: Taken) {
    if (v && takeOut(doc.level, v)) doc.touch(painterly() ? { ...landAt([...v.things, ...v.built, ...v.ground]), less: !v.built.length && !v.ground.length } : undefined);
  }
  /** A click with ⌥: from now on it takes only what is under the pointer. */
  function onlyThis(at: Vec, h: Hover) {
    sampling = true;
    const t = under(at), kind = t && canErase(t) ? kindOf(t) : builtOn(doc.level, h.x, h.y);
    sampling = false;
    if (kind) (o.eraser.only = true), (o.eraser.kinds = new Set([kind])), (o.eraser.ground = false);
    refresh();
  }
  /** Shift is for the size of the brush, but not where a page of settings covers the tool. */
  const resizing = () => { if (o.side || o.aim) return false; const b = hand(); return o.mode === 'erase' ? o.eraser.how === 'brush' : !!b && howNow(b) === 'brush'; };
  const brushNow = () => (o.mode === 'erase' ? o.eraser : hand()?.brush);
  /** Only the slider follows, so it keeps up with the hand. The panel is made anew when what it says changes. */
  function sizeTo(to: number) {
    const b = brushNow(), size = o.mode === 'erase' ? to : Math.max(1, to), slide = document.getElementById('brush-size') as HTMLInputElement | null;
    if (!b || size === b.size) return;
    const was = b.size;
    b.size = size;
    if (!slide || !was || !size) refresh();
    else (slide.value = `${placeOf(size)}`), slid(slide), redraw();
  }
  function brushAct(what: string, v: string, held: boolean) {
    const b = brushNow();
    if (!b) return;
    if (what === 'brush-size') b.size = SIZES[+v] ?? 1;
    if (what === 'brush-round') (b.round = v === 'true'), (b.size ||= 3); // one thing at a time has no form
    if (what === 'brush-how') (b.how = v as Brush['how']), rounds.drop(), sayHint(), sayPointer();
    if (held) redraw(); else refresh();
  }
  function eraserAct(what: string, v: string, held: boolean) {
    const e = o.eraser;
    if (what === 'eraser-how') { e.how = v as Eraser['how']; if (v === 'brush') areas.rest(); else areas.escape(true); sayHint(), sayPointer(); }
    if (what === 'eraser-loose') e.loose = +v;
    if (what === 'eraser-alike') e.alike = v === 'true';
    if (what === 'eraser-part') e.part = +v;
    if (what === 'eraser-ground') e.ground = !e.ground;
    if (what === 'eraser-outside') e.outside = !e.outside;
    if (what === 'eraser-crop') return areas.crop();
    if (what === 'eraser-open') unfold(v);
    if (what === 'eraser-kind') choose(e, [v as Options['thing']]);
    if (what === 'eraser-group') choose(e, grouped(areas.what().all).find((g) => g.name === v)?.kinds.map((k) => k.kind) ?? []);
    if (what === 'eraser-all') tickAll(e, !!v);
    if (held) redraw(); else refresh();
  }

  // ---------- the tools at work ----------
  function put(h: Hover) {
    const made = place(doc.level, o.thing, h.x, h.y, h.off, flipped, o.stairs);
    if (made) doc.touch();
    if (made && isFlora(o.thing)) { const all = looksFacing(o.thing); o.thing = all[Math.floor(Math.random() * all.length)] ?? o.thing; } // the next one may look different
    if (made) keepLately((o.lately = used(o.lately, isFlora(o.thing) ? headOf(o.thing) : o.thing)));
    if (!made || made === true) return;
    if (isDogKind(made.kind)) made.dog = handDog(made.kind, h.x, h.y).dog;
    settle(made);
    const tool = setter(made);
    if (isDogKind(made.kind) && o.dogs === 'patrol') return (picked = made), (o.armed = false), setMode('enemies'), startAim({ what: 'walk' }), refresh(); // it asks where it walks
    if (!tool || isDoor(made.kind) || isDogKind(made.kind) || made.kind === 'hidden' || made.kind === 'wall') return;
    // A scene, a puzzle, a group or a chest needs more said about it, so its settings open at once.
    (picked = made), (o.armed = false);
    setMode(tool);
    if (made.group) startAim({ what: 'from' }), refresh();
  }
  function putStamp(s: Stamp) {
    const a = spot();
    drag = { kind: 'done' };
    if (a) doc.edit((l) => stamp(l, s, a, o.copying.ground)?.forEach(settle));
  }
  /** Takes a copy in the hand, ready to be put down as often as wanted. */
  function hold(s: Stamp | undefined) {
    if (s) clip = s;
    // Things that were copied by themselves come without the ground between them.
    if (s && bare.has(s)) (usual ??= o.copying.ground), (o.copying.ground = false);
    else if (usual !== undefined) (o.copying.ground = usual), (usual = undefined);
    o.copying = { ground: o.copying.ground, stamp: s };
    if (s) picked = undefined;
    setMode('select', true);
    if (s) $('hint').textContent = 'Click the level to put it down, as often as you like. Esc when you are done.';
  }
  let clip: Stamp | undefined; // what ⌘V puts down
  const bare = new WeakSet<Stamp>();
  let usual: boolean | undefined; // whether the ground came along before such a copy was taken in the hand
  /** ⌘C and ⌘X on what is chosen. ⌘V puts it down again, in this level or another. */
  function keepCopy(cut: boolean): boolean {
    const s = stampOf(doc.level, chosenNow());
    if (!s) return false;
    bare.add(s), (clip = s);
    if (!cut) return ($('hint').textContent = `Copied. ${keys.first('paste') || 'Paste'} puts it down, in this level or another.`), true;
    const all = chosenNow();
    doc.edit((l) => { for (const t of all) remove(l, t); });
    return gather([]), true;
  }
  /** A click in the options of an area. True when the panel should stay as it is. */
  function copyAct(what: string, v: string): boolean {
    const c = o.copying, s = c.stamp, kept = s ? o.stamps.indexOf(s) : -1;
    if (what !== 'forget') delete c.deleting;
    if (what === 'take' && c.area) hold(take(doc.level, c.area));
    if (what === 'stamp') hold(o.stamps[+v]);
    if (what === 'done') hold(undefined);
    if (what === 'ground') c.ground = !c.ground;
    if (what === 'mirror' && s) { // a saved one stays as it was saved
      const { ground } = c, m = mirrored(s);
      if (bare.has(s)) bare.add(m);
      hold(m), (o.copying.ground = ground);
    }
    if (what === 'keep' && (s || c.area)) {
      let n = o.stamps.length + 1;
      while (o.stamps.some((k) => k.name === `Area ${n}`)) n++;
      const made = { ...(s ?? take(doc.level, c.area!)), name: `Area ${n}` };
      o.stamps.push(made), hold(made), changed();
      $<HTMLInputElement>('stampname').select(); // to be named right away
      return true;
    }
    if (what === 'stampname' && s) return (s.name = v.trim().slice(0, NAME) || 'Area'), changed(), true;
    if (what === 'forget' && kept >= 0) { if (c.deleting) o.stamps.splice(kept, 1), hold(undefined), changed(); else c.deleting = true; }
    return false;
  }
  /** Takes a thing in the hand, with the tool it belongs to. */
  function inHand(kind: Options['thing']) {
    const mode = homeOf(kind);
    (o.thing = kind), (picked = undefined);
    setMode(mode);
    takeUp(true), refresh();
  }
  /** Takes `o.thing` in the hand, or lets it go. In a narrow window the options fold away meanwhile, so the level shows. */
  function takeUp(on: boolean) {
    (o.armed = on && arms(o.mode)), (flipped = false), (dogLook = 0);
    if (isFlora(o.thing)) o.thing = frontOf(o.thing);
    if (o.armed && document.documentElement.classList.contains('slim')) o.mini ??= 'while placing';
    if (!o.armed && o.mini === 'while placing') delete o.mini;
    sayHint();
  }
  // What a stroke of the brush goes by: whether it began on water and turns that into land, how high the land was there, and what it
  // has been over, so nothing is painted twice in it.
  let dries = false, flat = 0, laid = { tiles: new Uint8Array(), corners: new Uint8Array() };
  let marked = 0; // counts the strokes that only mark an area
  /** The brush marks an area, and nothing in the level changes yet. */
  const marksOnly = () => trailing() || random() || (nature() && o.nature.show === 'plant');
  /** A stroke begins. All it does is one step to undo. */
  function starts(c: Cell) {
    const { w, h } = doc.level.grid, t = tileAt(doc.level.grid, c.x, c.y)!;
    (laid = { tiles: new Uint8Array(w * h), corners: new Uint8Array((w + 1) * (h + 1)) }), (dries = !!t.water), (flat = t.h);
    if (random()) o.land.past.push([...o.land.cells]);
    else if (nature() && marksOnly()) o.nature.past.push([...o.nature.cells]);
    else if (!trailing()) doc.begin();
    planting = planter() && !nature() && !o.plants.clear ? new Planting(doc.level) : undefined;
  }
  /** The brush goes over these places. */
  function sweeps(places: readonly Hover[]) {
    const { w } = doc.level.grid, news = (seen: Uint8Array, wide: number, corners: boolean) => places.flatMap((h) => reach(h, corners).filter(({ x, y }) => !seen[y * wide + x] && (seen[y * wide + x] = 1)));
    const tiles = news(laid.tiles, w, false), cells = cornered() ? news(laid.corners, w + 1, true) : tiles;
    if (tiles.length || cells.length) covers(cells, tiles);
  }
  /** `cells`: what is painted, tiles or corners. `tiles`: the tiles there. */
  function covers(cells: Cell[], tiles: Cell[]) {
    const part = lay(cells, tiles);
    if (marksOnly()) marked++; else doc.touch(landOnly() ? part : undefined);
  }
  function areaDab(cells: readonly Cell[]) {
    const { less, show, cells: on } = o.nature, { grid: g } = doc.level;
    for (const c of cells) {
      const k = c.y * g.w + c.x, t = g.tiles[k];
      if (show === 'keep') { if (less) delete t.keep, guarded?.mine.delete(k); else (t.keep = true), guarded?.mine.add(k); }
      else if (less) on.delete(k);
      else if (!t.water && t.ground !== 'bridge') on.add(k);
    }
    if (show === 'keep') marked++;
  }
  /** Ground that was taken away comes back where any ground is painted. */
  function lay(cells: Cell[], tiles: Cell[]): Part {
    const l = doc.level, { grid: g } = l;
    if (trailing()) trailDab(o.trail, l, cells);
    else if (random()) for (const { x, y } of cells) { const k = y * g.w + x; if (o.land.less) o.land.cells.delete(k); else o.land.cells.add(k); }
    else if (nature()) areaDab(cells);
    else if (o.mode === 'height') { if (o.pull === 'wall') paintWall(g, cells, o.cliff && tileset(o.cliff, 'cliff') ? shaped(o.cliff, o.shape) : o.cliff); else return toHeight(cells, () => flat); }
    else if (o.mode === 'plants') { if (o.plants.clear) clearPlants(l, cells); else planting!.add(cells, o.plants.growth); }
    else if (o.mode === 'snow') paintSnow(g, cells, o.snow);
    else if (indoors()) paintFloor(l, cells, o.floor);
    else {
      const holes = tiles.filter((c) => isHole(tileAt(g, c.x, c.y)));
      fillHoles(l, holes);
      if (!painterly()) paint(l, cells, o.ground, edges());
      else if (isGround(o.ground)) { const dry = dries ? tiles : []; paintSoil(l, cells, o.ground, dry, among(dry)); }
      else paintRiver(l, cells, o.soak, among(cells));
      return joined(landAt(cells), landAt(dries && painterly() ? tiles : holes));
    }
    return landAt(cells);
  }
  /** Whether a stroke of this tool changes land and takes away what is in its way, and no more. */
  const landOnly = () => painterly() && (nature() || random() || trailing() || o.mode === 'ground' || o.mode === 'height');
  /** What stands at these tiles. In a gigantic level it takes long to ask every thing. */
  const among = (cells: readonly Cell[]) => { if (!painterly() || !cells.length) return aboutAll(doc.level.things, cells); const { x0, y0, x1, y1 } = landAt(cells); return scene().places.about(x0, y0, x1, y1); };
  // ---------- several things at once ----------
  let choosing = false; // ⌘ or Ctrl is held in Select: the pointer chooses
  const slip = { x: 0, y: 0 }; // how far the pointer has run ahead of what it drags, with ⌥ held
  /** Chooses these. One alone is picked, as if it was clicked. */
  function gather(all: Iterable<Thing>) {
    const them = [...new Set(all)];
    delete o.copying.area, (o.side = undefined);
    (picked = them.length === 1 ? them[0] : undefined), (o.group = new Set(them.length > 1 ? them : []));
    refresh();
  }
  const chosenNow = () => (o.group.size ? [...o.group] : picked ? [picked] : []);
  /** What can be seen, and so be chosen. */
  const seen = () => new Set(painterly() ? doc.level.things.filter((t) => signs() || !isAir(t.kind)) : list().flatMap((i) => (i.thing && (!i.mark || signs() || !painterly()) ? [i.thing] : [])));
  function groupAct(what: string): boolean {
    if (what === 'group-none') return gather([]), true;
    if (what === 'group-less') return doc.edit((l) => { for (const t of o.group) remove(l, t); }), gather([]), true;
    if (what !== 'group-copy') return false;
    let made: Thing[] = [];
    doc.edit((l) => { made = copyBeside(l, o.group); if (made.length) (o.group = new Set(made)), made.forEach(settle); });
    if (!doc.frozen) refresh();
    if (!made.length) $('hint').textContent = 'There is no room beside them for a copy.';
    return true;
  }
  /** Takes hold of these. `copy`: of copies of them, which come into the level where there is room. */
  function carryAll(all: Iterable<Thing>, lead: Thing, at: Vec, copy: boolean) {
    const from = [...all].filter((t) => !copy || canCopy(t)), them = asMoved(copy ? copiesOf(doc.level, from) : from);
    drag = { kind: 'group', all: them, lead: them[from.indexOf(lead)].was, start: at, moved: false, grab: isLoose(lead.kind) ? held(lead, at) : undefined, copy, in: !copy, shift: copy };
    doc.begin();
  }
  function moveAllTo(at: Vec) {
    if (drag?.kind !== 'group') return;
    drag.moved ||= Math.hypot(at.x - drag.start.x, at.y - drag.start.y) > 5;
    const { lead, grab } = drag, to = grab ? pick({ x: at.x - grab.x, y: at.y - grab.y }) : hover;
    if (!drag.moved || !to) return;
    const was = spotOf(lead), by = grab ? { x: (to.x + 0.5) * TILE + to.off.x - was.x, y: (to.y + 0.5) * TILE + to.off.y - was.y } : { x: (to.x - lead.x) * TILE, y: (to.y - lead.y) * TILE };
    if ((drag.why = moveGroup(doc.level, drag.all, by, drag.copy))) return;
    if (!drag.in) { const made = drag.all.map(({ t }) => t); (drag.in = true), (doc.level.things = doc.level.things.concat(made)); (picked = made.length === 1 ? made[0] : undefined), (o.group = new Set(made.length > 1 ? made : [])); }
    doc.touch();
  }
  /** The pointer says what a press does here. */
  function sayPointer() {
    if (space) return;
    const edge = sizer.isOpen && (!drag || drag.kind === 'edges') && sizer.cursor(mouse);
    if (edge) return void (view.style.cursor = edge);
    if (outlining() && drag?.kind !== 'pan') return void (view.style.cursor = outlining()!.cursor());
    const t = !drag && o.mode === 'select' && !choosing && centred && mouse ? target() : undefined;
    if (drag?.kind === 'turn' || gripped(mouse) || dogGrip(mouse)) return void (view.style.cursor = TURNING);
    view.style.cursor = drag ? (drag.kind === 'group' && drag.copy ? 'copy' : '') : o.mode === 'select' && choosing ? 'crosshair' : t && canCopy(t) ? 'copy' : '';
  }
  function press(e: PointerEvent, h: Hover) {
    const at = { x: e.clientX, y: e.clientY };
    if (o.aim && picked) {
      const t = picked, aim = o.aim;
      let settled = false;
      doc.edit((l) => { settled = (isEnemy(t.kind) ? answerEnemy : answer)(l, t, aim, h, under(at)); });
      if (settled) endAim();
      drag = { kind: 'done' };
      return refresh();
    }
    if (o.side === 'level') return void (drag = { kind: 'pan', last: at }); // the hour and the weather are nowhere in particular
    const all = o.mode === 'select';
    if (all && o.copying.stamp) return putStamp(o.copying.stamp);
    const on = under(at), mine = on && (setter(on) === o.mode || own(on));
    if (all) delete o.copying.area;
    if (on && (all || mine) && (o.group.has(on) || (e.shiftKey && canCopy(on)))) {
      const them = o.group.has(on) ? o.group : [on];
      if (!o.group.has(on)) picked = on;
      (o.side = undefined), carryAll(them, on, at, e.shiftKey && canCopy(on));
      return refresh();
    }
    if (o.group.size) o.group = new Set();
    if (all && !on && !indoors()) return (picked = undefined), (drag = { kind: 'area', from: { x: h.x, y: h.y } }), refresh();
    if (all || mine || (arms(o.mode) && !o.armed)) {
      if (on) o.side = undefined; // its settings take the place of what is wrong
      if (mine) takeUp(false);
      picked = all || mine ? on : undefined;
      drag = picked ? { kind: 'move', thing: picked, start: at, moved: false, grab: isLoose(picked.kind) ? held(picked, at) : undefined } : { kind: 'pan', last: at };
      if (picked) doc.begin();
      return refresh();
    }
    // A picture that is tried on is only looked at. So is a level that changes as a whole.
    if (random() && (o.land.where === 'level' || o.land.chosen !== undefined)) return void (drag = { kind: 'pan', last: at });
    if (o.mode === 'plants' && !planter() && !nature()) return void (drag = { kind: 'pan', last: at });
    if (picked) (picked = undefined), refresh();
    const b = hand();
    if (hilling()) return doc.begin(), (o.hill.seed = (o.hill.seed % 9999) + 1), (drag = { kind: 'hill', last: at, it: new Mountain(doc.level, { ...o.hill }, among) }), hillOn([h]);
    if (climbing()) return (drag = { kind: 'climb', last: at, cells: [], on: new Set(), stands: { small: new Set(), big: new Set() } }), climbOn([h]);
    if (b && o.mode === 'height' && o.pull === true) return takeHold(h, e.clientY);
    if (b) {
      if (trailing()) { const t = trailDrawn(o.trail) ? trailOn(doc.level, reach(h)) : undefined; if (t && t.id !== o.trail.open?.id) finishWork(); } // on to another trail
      starts(h);
      if (trailing() && trailPress(o.trail, doc.level, reach(h))) return void (drag = { kind: 'paint', last: at });
      if (howNow(b) !== 'fill') return (drag = { kind: 'paint', last: at }), sweeps([h]);
      const { cells } = flooded(h), hole = isHole(tileAt(doc.level.grid, h.x, h.y));
      return (drag = { kind: 'done' }), covers(cells, o.mode === 'ground' && !indoors() && (hole || dries) ? sameGround(doc.level.grid, h).filter((c) => isHole(tileAt(doc.level.grid, c.x, c.y)) === hole) : []);
    }
    doc.begin();
    if (!placing()) return (drag = { kind: 'erase', last: at }), erase([spotAt(h)]);
    (drag = { kind: 'place', last: at }), put(h), doc.touch();
  }
  const climbing = () => o.mode === 'height' && o.pull === 'climb' && painterly();
  const hilling = () => o.mode === 'height' && o.pull === 'hill' && painterly();
  /** The top of a mountain goes on over these tiles, and the land rises round them. */
  function hillOn(over: readonly Cell[]) { const part = drag?.kind === 'hill' && drag.it.add(over); if (part) doc.touch(part); }
  /** The mountain that was made last. It goes by the settings until something else is done. `open`: a slider is held. */
  let ridge: { line: readonly Cell[]; of: Level; version: number; open?: boolean } | undefined;
  o.follows = () => !!ridge && ridge.of === doc.level && ridge.version === doc.version;
  function hillDone(it: Mountain) { it.done(), doc.touch(), doc.commit(), (ridge = { line: it.line, of: doc.level, version: doc.version }); }
  /** Makes it once more, as it is set now. */
  function hillAgain(held: boolean) {
    if (!ridge) return;
    if (ridge.open) doc.rewind(); else if (!o.follows!() || !doc.again()) return;
    const it = new Mountain(doc.level, { ...o.hill }, among);
    (ridge.open = true), doc.touch(it.add(ridge.line));
    if (!held) hillDone(it);
  }
  /** A path that climbs goes on over these tiles. The land changes when the hand lets go. */
  function climbOn(over: readonly Cell[]) {
    if (drag?.kind !== 'climb') return;
    const { cells } = drag, was = cells.length;
    for (const { x, y } of over) if (cells.at(-1)?.x !== x || cells.at(-1)?.y !== y) cells.push({ x, y });
    if (cells.length === was) return;
    lookRound(doc.level, cells.slice(Math.max(0, was - 1)), o.climb, among, drag.stands), drag.way = wayAlong(doc.level, cells, o.climb, drag.stands), drag.no = cantClimb(doc.level, drag.way, drag.stands), drag.on = new Set(drag.way?.tiles.keys());
  }
  /** Pulled or levelled land is level. Gives back where the land changed. */
  function toHeight(cells: Cell[], height: (i: number) => number): Part {
    setHeights(doc.level, cells, height, edges(), among(cells));
    for (const c of cells) delete tileAt(doc.level.grid, c.x, c.y)!.soft;
    return landAt(cells);
  }
  /** Takes hold of the land here, to drag it up or down. `lower`: a click takes a step away. */
  function takeHold(h: Hover, y: number, lower = false) {
    const cells = reach(h);
    drag = { kind: 'pull', cells, from: cells.map((c) => tileAt(doc.level.grid, c.x, c.y)!.h), y, steps: 0, moved: false, lower };
    doc.begin();
  }
  function pull(steps: number) {
    if (drag?.kind !== 'pull') return;
    const { cells, from } = drag;
    doc.rewind();
    const part = toHeight(cells, (i) => from[i] + steps);
    doc.touch(landOnly() ? part : undefined);
  }
  function moveTo(at: Vec, y: number) {
    if (!drag) return;
    if (drag.kind === 'pull') {
      const steps = Math.round((drag.y - y) * cam.dpr / cam.scale / STEP);
      drag.moved ||= steps !== 0;
      if (steps !== drag.steps) (drag.steps = steps), pull(steps);
    } else if (drag.kind === 'area') {
      if (hover) o.copying.area = between(drag.from, hover);
    } else if (drag.kind === 'group') moveAllTo(at);
    else if (drag.kind === 'turn' || drag.kind === 'look') return;
    else if (drag.kind === 'move') {
      drag.moved ||= Math.hypot(at.x - drag.start.x, at.y - drag.start.y) > 5;
      // What stands free of the grid is held where it was grabbed, so it can be moved a little. Anything else goes to the pointer's tile.
      const to = drag.grab ? pick({ x: at.x - drag.grab.x, y: at.y - drag.grab.y }) : hover;
      if (!drag.moved || !to || blocked(doc.level, drag.thing.kind, to.x, to.y, drag.thing, to.off)) return;
      delete drag.thing.made, shift(doc.level, drag.thing, to.x, to.y), stand(drag.thing, to.off), doc.touch();
    } else if ('last' in drag && drag.kind !== 'pan') {
      // Fast strokes skip tiles between two events, so walk the line in between.
      const { last } = drag, apart = drag.kind === 'place' ? 5 : Math.max(5, ((brushNow()?.size ?? 0) * TILE) / 6), n = Math.max(1, Math.ceil(Math.hypot(at.x - last.x, at.y - last.y) * cam.dpr / (apart * cam.scale))), over: Hover[] = [];
      let seen = '';
      for (let i = 1; i <= n; i++) {
        const h = pick({ x: last.x + (at.x - last.x) * i / n, y: last.y + (at.y - last.y) * i / n });
        if (h && drag.kind !== 'place') { over.push(h); continue; }
        const key = `${h?.x},${h?.y}`;
        if (!h || key === seen) continue;
        seen = key;
        if (o.thing === 'bridge' || o.thing === 'hidden' || o.thing === 'wall' || isDoor(o.thing)) put(h);
      }
      if (drag.kind === 'erase') erase(over.map(spotAt));
      if (drag.kind === 'paint' && over.length) sweeps(over);
      if (drag.kind === 'hill') hillOn(over);
      if (drag.kind === 'climb') climbOn(over);
      drag.last = at;
    }
  }
  function release() {
    if (drag?.kind === 'size' && !drag.moved && o.mode === 'height' && o.pull === true && hover) takeHold(hover, 0, true); // Shift and a click lowers it
    if (drag?.kind === 'hill') { const { it } = drag; return (drag = undefined), hillDone(it), refresh(), redraw(); }
    if (drag?.kind === 'climb' && drag.way && !drag.no && drag.cells.length > 1) { const { way } = drag; doc.begin(), doc.touch(layClimb(doc.level, way, o.climb, among)); }
    if (drag?.kind === 'pull' && !drag.moved) pull(drag.lower ? -1 : 1);
    const placed = drag?.kind === 'turn' || drag?.kind === 'look' || (drag?.kind === 'move' && !!drag.grab); // its panel says whether it is off the middle
    if (drag?.kind === 'move' && drag.moved) settle(drag.thing);
    if (drag?.kind === 'pan' && drag.from && (picked || o.group.size) && Math.hypot(drag.last.x - drag.from.x, drag.last.y - drag.from.y) <= 5) typed(), gather([]);
    if (drag?.kind === 'band') {
      const { far, before, at } = drag, t = far ? undefined : under(at);
      if (!far && t) gather(before.includes(t) ? before.filter((b) => b !== t) : [...before, t]);
      else if (far) gather(o.group);
    }
    if (drag?.kind === 'group' && drag.moved && drag.in) {
      const them = drag.all.map(({ t }) => t);
      if (them.length <= 60) them.forEach(settle);
    }
    // A click without a drag lets the area go.
    if (drag?.kind === 'area') { const { area: a } = o.copying; if (a && a.w * a.h === 1) delete o.copying.area; }
    if (drag?.kind === 'edges') return (drag = undefined), sizer.release();
    if (drag?.kind === 'mark') return (drag = undefined), outlining()?.release();
    drag = undefined;
    doc.commit();
    if (o.mode === 'ground' || o.mode === 'snow' || o.mode === 'select' || o.mode === 'plants' || o.mode === 'random' || o.mode === 'trail' || o.mode === 'erase' || placed) refresh();
    redraw();
  }
  function cancel() { areas.cancel(), limits.cancel(), rounds.cancel(), sizer.let(), typed(); sameGroup(() => doc.cancel()); if (o.aim) endAim(); drag = undefined; picked = undefined; hover = undefined; levels[open] = doc.whole; redraw(); }
  function eyedrop(at: Vec, h: Hover) {
    const t = under(at), tile = tileAt(doc.level.grid, h.x, h.y)!;
    if (o.mode === 'snow') return (o.snow = snowPaint(painterly(), tile.water ? (ICE + (tile.snow ?? (doc.level.weather.ice ? 2 : 0))) as SnowPaint : tile.snow)), refresh();
    const tool = setter(t);
    if (t && tool && (tool !== 'enemies' || t.group)) return (picked = t), (o.armed = false), setMode(tool);
    if (t || tile.ramp || tile.ground === 'bridge') return inHand(t?.kind ?? (tile.ramp ? ((o.stairs = tile.steps), climbOf(tile)) : 'bridge'));
    if (o.mode === 'height' && o.pull === 'wall') { const { id, shape } = tile.wall ? unshaped(tile.wall) : { id: undefined, shape: undefined }; if (tileset(id, 'cliff')) o.shape = shape ?? 'structured'; return (o.cliff = id), refresh(); }
    if (indoors()) return (o.floor = hasFloor(doc.level.grid, h.x, h.y)), setMode('ground');
    const corner = tileAt(doc.level.grid, h.corner.x, h.corner.y);
    if (painterly()) return (o.ground = tile.water ? 'water' : groundId(soilAt(doc.level.grid, h.corner.x, h.corner.y)) as Options['ground']), setMode('ground');
    o.ground = tile.water ? 'water' : corner?.floor && doc.level.look === 'twilight' ? corner.floor : corner?.path ? 'path' : tile.tall ? 'tall' : 'grass';
    setMode('ground');
  }

  // ---------- pointer ----------
  const fingers = new Map<number, Vec>();
  let pinch: { x: number; y: number; d: number; step: number } | undefined, space = false;
  const two = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  view.addEventListener('pointerdown', (e) => {
    const at = { x: e.clientX, y: e.clientY };
    view.focus({ preventScroll: true });
    closePops();
    view.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      fingers.set(e.pointerId, at);
      if (fingers.size === 2) return cancel(), void (pinch = { ...two(), step: 0 });
      if (fingers.size > 2) return;
    }
    if (drag) return;
    (mouse = at), (touching = e.pointerType === 'touch');
    (centred = e.shiftKey), (hover = pick(at) ?? foot(at));
    (slip.x = 0), (slip.y = 0);
    if (resizing() && e.shiftKey && !e.button && !space) return (drag = { kind: 'size', y: at.y, from: brushNow()!.size, moved: false }), chip(), sayPointer(), redraw();
    if (sizer.isOpen && !e.button && !space && sizer.press(at, touching)) return (drag = { kind: 'edges' }), chip(), sayPointer(), redraw();
    const grip = !e.button && !(e.metaKey || e.ctrlKey) ? gripped(at) : undefined;
    const eyes = !e.button && !(e.metaKey || e.ctrlKey) ? dogGrip(at) : undefined;
    if (eyes && picked) typed(), (drag = { kind: 'look', thing: picked, grip: eyes }), doc.begin();
    else if (grip && picked) typed(), (drag = { kind: 'turn', thing: picked, way: grip.side, from: wayTo(at, grip.at), was: readTurn(picked.turn) }), doc.begin();
    else if (!e.button && !space && (e.metaKey || e.ctrlKey) && o.mode === 'select' && !o.copying.stamp && o.side !== 'level') { const from = cam.toLevel(at); (choosing = true), delete o.copying.area, (drag = { kind: 'band', from, to: from, at, far: false, before: chosenNow() }); }
    else if (outlining() && !e.button && !space && !(rounding() && e.altKey && hover && (o.mode === 'ground' || o.mode === 'snow'))) typed(), (drag = { kind: 'mark' }), (picked = undefined), outlining()!.press(at, e), refresh();
    else if (e.button || space || !hover) drag = { kind: 'pan', last: at, ...(e.button || space || o.side ? {} : { from: at }) };
    else if (e.altKey && o.mode === 'erase' && !o.side) onlyThis(at, hover), (drag = { kind: 'done' });
    else if (e.altKey && (o.mode === 'ground' || o.mode === 'snow' || arms(o.mode))) eyedrop(at, hover);
    else press(e, hover);
    chip(), sayPointer();
    redraw();
  });
  view.addEventListener('pointermove', (e) => {
    let at = { x: e.clientX, y: e.clientY };
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, at);
    redraw();
    if (pinch) {
      if (fingers.size < 2) return;
      const now = two();
      cam.pan(now.x - pinch.x, now.y - pinch.y);
      (pinch.x = now.x), (pinch.y = now.y);
      const step = Math.round(Math.log2(now.d / pinch.d) * 1.3);
      if (step !== pinch.step) zoom(step - pinch.step, now), (pinch.step = step);
      return cam.keepIn(doc.level.grid);
    }
    if (drag?.kind === 'size') return (drag.moved ||= Math.abs(drag.y - at.y) > 5), sizeTo(sizeAfter(drag.from, drag.y - at.y)), chip(); // the ring stays where it was pressed
    const before = mouse ?? at;
    (mouse = at), (touching = e.pointerType === 'touch');
    if (drag?.kind === 'edges') return sizer.pull(at, e), chip();
    if (outlining() && drag?.kind !== 'pan') return (hover = pick(at)), outlining()!.move(at, e), chip(), sayPointer();
    if (drag?.kind === 'pan') return cam.pan(at.x - drag.last.x, at.y - drag.last.y), cam.keepIn(doc.level.grid), void (drag.last = at);
    if (drag?.kind === 'band') {
      drag.far ||= Math.hypot(at.x - drag.at.x, at.y - drag.at.y) > 5;
      if (drag.far) (drag.to = cam.toLevel(at)), (picked = undefined), (o.group = new Set([...(e.shiftKey ? drag.before : []), ...caughtIn(doc.level, seen(), drag.from, drag.to)]));
      return;
    }
    if (drag?.kind === 'move' || drag?.kind === 'group') {
      // With ⌥ it goes at a quarter of the pointer's speed, so every px can be hit from far away too.
      if (e.altKey) (slip.x += (at.x - before.x) * 0.75), (slip.y += (at.y - before.y) * 0.75);
      at = { x: at.x - slip.x, y: at.y - slip.y };
    }
    if (drag?.kind === 'turn') {
      const { thing: t, was, from } = drag, step = e.shiftKey ? 45 : e.altKey ? 1 : 5, to = readTurn(Math.round((was + wayTo(at, turnBox(t)!.at) - from) / step) * step);
      if (to !== readTurn(t.turn)) turnThing(t, to), doc.touch();
      return chip(), sayPointer();
    }
    if (drag?.kind === 'look') {
      const { thing: t, grip } = drag, was = dogWay(t.dog?.look);
      t.dog = pulled(doc.level, t, grip, cam.toLevel(at), e.shiftKey ? 45 : e.altKey ? 1 : 5);
      if (dogWay(t.dog.look) !== was) painterly() ? scene().again(t) : doc.touch(); // it is drawn another way now
      return chip(), sayPointer();
    }
    if (drag?.kind === 'group' && !e.shiftKey) drag.shift = false;
    centred = e.shiftKey && !(drag?.kind === 'group' && drag.shift);
    if (!drag) choosing = o.mode === 'select' && (e.metaKey || e.ctrlKey);
    if (drag?.kind !== 'pull') hover = pick(at) ?? (drag ? undefined : foot(at));
    moveTo(at, e.clientY);
    chip(), sayPointer();
  });
  // Shift shows its place on the grid at once, also while the pointer rests.
  for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e) => { if (e.key === 'Shift' && mouse && hover && !drag) (centred = type === 'keydown'), (hover = pick(mouse) ?? hover), chip(), sayPointer(), redraw(); else if ((e.key === 'Meta' || e.key === 'Control') && !drag && !playing && o.mode === 'select') (choosing = type === 'keydown'), sayPointer(), redraw(); });
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) pinch = undefined; return; }
    if (e.type === 'pointercancel') cancel();
    else if (drag) release();
    if (e.pointerType === 'touch') (hover = mouse = undefined), areas.leave(), limits.leave(), rounds.leave();
    chip(), sayPointer();
  };
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  view.addEventListener('dblclick', (e) => { if (outlining()) return void outlining()!.close(); const t = o.mode === 'select' ? under({ x: e.clientX, y: e.clientY }) : undefined; if (t?.kind === 'cabin') return goIn(t); const its = picked; if (its?.turn && gripped({ x: e.clientX, y: e.clientY })) doc.edit(() => turnThing(its, 0)), refresh(); });
  view.addEventListener('pointerleave', () => { if (!drag) (hover = mouse = undefined), areas.leave(), limits.leave(), rounds.leave(), chip(), redraw(); });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  let wheel = 0;
  const swipes = new SizeSwipe();
  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { // a trackpad pinch arrives as ctrl + wheel
      wheel += e.deltaY;
      if (Math.abs(wheel) > 15) zoom(wheel > 0 ? -1 : 1, { x: e.clientX, y: e.clientY }), (wheel = 0);
      return;
    }
    const steps = swipes.by(e, resizing() && !drag);
    if (steps !== undefined) return sizeTo(sizeBeside(brushNow()!.size, steps)), chip();
    const by = swipe(cam.scale / cam.dpr);
    cam.pan(-e.deltaX * by, -e.deltaY * by);
    cam.keepIn(doc.level.grid);
    if (mouse && !drag) (hover = pick(mouse) ?? foot(mouse)), outlining()?.move(mouse, { pointerType: '' });
    redraw();
  }, { passive: false });

  /** The note beside the pointer: a height, or why something can't go here. */
  function chip() {
    const c = $('chip'), no = placing() && !drag && !onOwn() && whyNot();
    const height = hover && o.mode === 'height' && o.side !== 'level' && drag?.kind !== 'pan' ? `Height ${tileAt(doc.level.grid, hover.x, hover.y)!.h}` : '';
    const ask = o.aim && !drag && hover ? cant(hover) : '';
    const s = o.copying.stamp, a = o.mode === 'select' && drag?.kind !== 'pan' ? (s ? !drag && spot() : drag && o.copying.area) : undefined, stuck = s && a ? cantStamp(doc.level, s, a, o.copying.ground) : '';
    const stop = over && hover && !drag ? stopAt(wayNow(), hover.x, hover.y, doc.home) : undefined;
    const size = mouse && resizing() && (drag ? drag.kind === 'size' : centred) ? sizeText(placeOf(brushNow()!.size)) : '';
    const jam = drag?.kind === 'group' ? drag.why : drag?.kind === 'climb' && drag.cells.length > 1 ? drag.no : undefined, up = drag?.kind === 'climb' && drag.way ? (drag.way.need ? `Climbs ${drag.way.need} ${drag.way.need === 1 ? 'step' : 'steps'}` : 'Level all the way') : '', sizes = sizer.chip();
    const text = sizes ? sizes.text : outlining() ? outlining()!.chip() : drag?.kind === 'turn' ? `${readTurn(drag.thing.turn)}°` : drag?.kind === 'look' ? (drag.grip === 'turn' ? '' : `${(drag.thing.dog?.cone ?? 360) >= 360 ? 'All round' : `${drag.thing.dog!.cone}°`}, ${drag.thing.dog?.sees ?? USUAL_SIGHT} tiles`) : size || (mouse && hover ? no || jam || ask || up || height || stuck || (a && !s ? `${a.w} × ${a.h}` : '') || (stop ? tipOf(stop) : '') : '');
    c.hidden = !text;
    c.className = no || jam || stuck || sizes?.no ? 'no' : '';
    c.textContent = text || '';
    if (text && mouse) (c.style.left = `${Math.min(mouse.x + 18, innerWidth - c.offsetWidth - 8)}px`), (c.style.top = `${Math.max(8, mouse.y - 36)}px`);
  }

  // Dragging something out of the panel.
  let carry: { kind: Options['thing']; from: Vec; on: boolean } | undefined, carried = false;
  $('side').addEventListener('pointerdown', (e) => {
    carried = false;
    const kind = (e.target as Element).closest<HTMLElement>('[data-act=thing]')?.dataset.v;
    if (kind && e.pointerType !== 'touch') carry = { kind: kind as Options['thing'], from: { x: e.clientX, y: e.clientY }, on: false };
  });
  addEventListener('pointermove', (e) => {
    if (!carry) return;
    if (!carry.on) {
      if (Math.hypot(e.clientX - carry.from.x, e.clientY - carry.from.y) < 6) return;
      (carry.on = true), (o.thing = carry.kind), (flipped = false), (dogLook = 0), refresh();
    }
    mouse = { x: e.clientX, y: e.clientY };
    hover = document.elementFromPoint(e.clientX, e.clientY) === view ? ((centred = e.shiftKey), pick(mouse)) : undefined;
    chip();
    redraw();
  });
  addEventListener('pointerup', () => {
    if (carry?.on) { carried = true; if (hover) { const h = hover; doc.begin(); put(h); doc.commit(); chip(); redraw(); } }
    carry = undefined, showFlip();
  });
  addEventListener('pointercancel', () => { (carry = undefined), showFlip(); });

  // ---------- options ----------
  function act(what: string, v: string, held = false) {
    if (what === 'listen') return hear(v);
    if (what === 'settings') return o.side === 'checks' && showWay(false), v && (o.settings = v as SettingsTab), openSide('level');
    if (o.live || o.side === 'level') return settingsAct(what, v, held);
    if (what === 'steps') return stepsAct(v);
    if (what === 'seek') return (o.query = v), panel.found(o, doc.level);
    if (what === 'goto') return typed(), goTo(+v);
    if (what === 'special') return showSpecial(true, true);
    if (o.side === 'special') return specialAct(what, v);
    if (o.side === 'checks') return what === 'done' ? showWay(false) : what === 'show-on' ? pop('views', 'viewbtn', true) : undefined;
    if (what === 'tab') return setTab(v);
    if (what.startsWith('brush-')) return brushAct(what, v, held);
    if (what.startsWith('eraser-')) return eraserAct(what, v, held);
    if (limiting() && limitAct(what, v)) return;
    if (what === 'mini') return (o.mini = o.mini ? undefined : 'by hand'), refresh();
    const lamp = picked && isPlaced(picked.kind) ? picked : undefined, voice = picked && isSound(picked.kind) ? picked : undefined;
    if (picked && isPlant(picked.kind)) lookAct(doc, picked, what, v);
    if (picked && what === 'art-card') return openArt(picked.kind.slice(4));
    if (picked && isFlora(picked.kind) && floraAct(doc, picked, what, v)) return void (clearTimeout(typing), (typing = setTimeout(typed, 700)));
    if (picked && what === 'nudge') nudge(picked, v);
    if (random() && what.startsWith('land-')) {
      const first = what === 'land-idea' && o.land.chosen === undefined && o.land.where === 'level', { chosen } = o.land;
      landAct(doc, o.land, what, v, chosen === undefined ? undefined : ideas?.made[chosen]);
      if (held) return;
      if (first) fit();
      return refresh();
    }
    if (trailing() && what.startsWith('trail-')) { trailAct(doc, o.trail, what, v, grown?.made); if (held) return freshTrail(); return refresh(); }
    if (o.mode === 'height' && what === 'settled' && ridge?.open) return hillAgain(false), refresh();
    if (mountainAct(o.hill, what, v)) { hillAgain(held); return held ? redraw() : refresh(); }
    if (what === 'soak') o.soak = !o.soak;
    if (what === 'air-goto') { const t = doc.level.things[+v]; if (t) return look(t), (picked = t), refresh(); }
    if (nature() && (what === 'nat-open' || what === 'nat-all')) finishWork(); // another area, or all of them
    if (nature()) natureAct(doc, o.nature, what, v), ghostNow();
    else if (o.mode === 'plants') {
      if (['mix', 'grow-done', 'grow-how', 'grow-show', 'wild-keep'].includes(what)) planting = undefined;
      follows();
      plantAct(doc, o.plants, what, v, () => planting?.again(o.plants.growth));
    }
    if (voice) voiceAct(doc, voice, what, v);
    if (lamp && isAir(lamp.kind)) { if (airAct(doc, lamp, what, v)) return void (clearTimeout(typing), (typing = setTimeout(typed, 700)), redraw()); }
    else if (lamp) lampAct(doc, lamp, what, v);
    if (o.mode === 'snow') snowAct(doc, o, what, v);
    if (held && picked && (isDogKind(picked.kind) || what === 'near' || what.startsWith('secs:'))) doc.begin(), (isEnemy(picked.kind) ? enemyAct : storyAct)(doc.level, picked, what, v); // the slider for its sight or its area: one undo, once it is let go
    if (held) return redraw();
    if (o.group.size && groupAct(what)) return;
    if (o.mode === 'select' && !picked && what !== 'settled') { if (!copyAct(what, v)) refresh(), chip(); return; }
    if (picked && setter(picked) && settingClick(picked, what, v)) return;
    if (what === 'settled') doc.commit();
    if (what === 'ground') (o.ground = v as Options['ground']), (o.piece = v === 'path' ? 15 : 0);
    if (what === 'piece') o.piece = +v;
    if (what === 'auto') o.auto = !o.auto;
    if (what === 'pull') (o.pull = v === 'wall' || v === 'climb' || v === 'hill' ? v : v === 'true');
    climbAct(o.climb, what, v);
    if (what === 'cliff') o.cliff = v || undefined;
    if (what === 'shape') o.shape = v as Shape;
    if (what === 'stairs') o.stairs = v || undefined;
    if (what === 'dogtype') o.dogs = v as DogType;
    if (what === 'thing') { if (carried) return; const again = o.armed && o.thing === v; (o.thing = v as Options['thing']), (picked = undefined), takeUp(!again); }
    if (what === 'chip') (o.chip = v as Chip), (o.query = ''), ($('side').scrollTop = 0);
    if (what === 'floor') o.floor = v === 'true';
    if (what === 'tidy') doc.edit((l) => l.grid.tiles.forEach((t) => delete t.piece));
    if (picked) {
      const t = picked;
      if (what === 'flip' || (what === 'turn' && isFlora(t.kind))) doc.edit(() => flipOver(t));
      else if (what === 'turn') doc.edit((l) => { if (!turn(l, t)) $('hint').textContent = 'It has no room to turn here.'; });
      if (what === 'inside') return goIn(t);
      if (what === 'copy') doc.edit((l) => { picked = copyNear(l, t) ?? t; if (picked !== t) settle(picked); });
      if (what === 'remove') removePicked();
      if (what === 'done') typed(), (picked = undefined);
    }
    if (o.ground === 'path' && !o.auto && what === 'auto') o.piece = 15;
    refresh();
  }
  /** Turns a thing to its next side, or flips it when it has only two. As it is seen, so a tilted one leans the other way too. */
  function flipOver(t: Thing) {
    const was = !!t.flip, next = isFlora(t.kind) ? nextWay(t.kind, was) : { kind: t.kind, flip: !was };
    delete t.made, (t.kind = next.kind);
    if (next.flip) t.flip = true; else delete t.flip;
    if (t.turn && next.flip !== was) turnThing(t, -t.turn);
  }
  /** Turns or flips what is on its way: in the hand, being dragged, or a copy. Else what is picked. */
  function flipNow() {
    // A dog turns to the next of eight ways.
    if (drag?.kind === 'move' && isDogKind(drag.thing.kind)) return turnDog(drag.thing), doc.touch(), redraw();
    if (placing() && isDogKind(o.thing)) return (dogLook = (dogLook + 45) % 360), chip(), redraw();
    if (drag?.kind === 'move') { const t = drag.thing; if (canTurn(t.kind)) furnitureBack(t.kind) ? turn(doc.level, t) : flipOver(t), doc.touch(), redraw(); }
    else if (placing()) { if (isFlora(o.thing)) ({ kind: o.thing, flip: flipped } = nextWay(o.thing, flipped)); else if (canTurn(o.thing)) flipped = !flipped; showFlip(), chip(), redraw(); }
    else if (!drag) tap('[data-act=flip], [data-act=turn], [data-act=mirror]');
  }
  function showFlip() {
    const b = $('fliphand'), none = !placing() || !(canTurn(o.thing) || isDogKind(o.thing)), turns = hasBack(o.thing) || isDogKind(o.thing);
    b.setAttribute('aria-pressed', String(flipped && !turns)), (b.querySelector('.lab')!.textContent = turns ? 'Turn' : 'Flip'), b.setAttribute('aria-label', turns ? 'Turn' : 'Flip');
    if (b.hidden !== none) (b.hidden = none), fitBars();
  }
  /** Moves a thing that is free of the grid a little. `v`: px to the right and down on the screen. */
  function nudge(t: Thing, v: string) {
    const [x, y] = v.split(',').map(Number), f = spotOf(t), to = gridSpot(f.x + x + y, f.y - x + y);
    if (!isLoose(t.kind) || blocked(doc.level, t.kind, to.x, to.y, t, to.off)) return;
    doc.edit((l) => { delete t.made, shift(l, t, to.x, to.y), stand(t, to.off); });
  }
  /** A click or a drag in Level settings, also while the game runs. */
  function settingsAct(what: string, v: string, held: boolean) {
    if (what === 'done') return o.live ? tune(false) : sizer.isOpen ? leaveSize() : openSide();
    if (what.startsWith('size-')) return sizer.act(what.slice(5), v);
    if (what === 'watchday') (o.watching = !o.watching), (watched = performance.now()), sayHint();
    if (what === 'look') doc.edit((l) => { l.room!.look = v as RoomLook; });
    if (what === 'roomlight') doc.edit((l) => { l.room!.light = v as RoomLight; });
    if (what === 'level-look') doc.edit((_, l) => { const mood = readyMood(l.light, l.look === 'twilight'); l.look = v as Look; if (mood) l.light = moodLight(mood, l.look === 'twilight'); }), (o.ground = isFloor(o.ground) ? 'path' : o.ground), (o.thing = isTwilightOnly(o.thing) ? 'spruce' : o.thing);
    if (what === 'level-copy') {
      const { level, left } = painterlyCopy(doc.whole);
      add(level);
      return void ($('hint').textContent = left.length ? `Left out, because there is no art for it yet: ${left.join(', ')}.` : 'This is the copy. The other level is still in the menu.');
    }
    if (what === 'fresh-done') return offers.done(idOf(open)), showNew(), keep(), (o.settings = 'sky'), openSide('level');
    if (what.startsWith('fresh-')) doc.edit((_, l) => freshAct(l, what.slice(6)));
    soundAct(doc, what, v), lightAct(doc, what, v), weatherAct(doc, what, v);
    if (o.live) tellGame();
    if (held) return redraw();
    if (o.live) playing?.contentWindow?.focus(); // the squad can walk on
    if (what === 'settled') doc.commit();
    refresh();
  }
  /** Land that comes or goes on the far sides moves every tile. The view goes along, so nothing seems to move. */
  function slideView(by?: Cell) { if (!by) return; const p = project(by.x * TILE, by.y * TILE); (cam.x += p.x), (cam.y += p.y), cam.keepIn(doc.level.grid); }
  /** Level settings or Checks, in place of the tool's options. */
  function openSide(side?: Options['side']) {
    typed();
    if (!(side === 'level' && edging())) finishWork();
    if (side !== 'level') quiet(), (o.watching = false);
    o.side = side;
    document.body.classList.remove('folded');
    $('side').scrollTop = 0;
    sayHint(), refresh(), chip();
  }
  function setTab(v: string) {
    if (v === 'single' || v === 'ground' || v === 'height' || v === 'random' || v === 'trail' || v === 'snow' || v === 'story' || v === 'limits') return typed(), setMode(v);
    (o.plants.show = v === 'wild' ? 'wild' : 'plant'), (planting = undefined);
    finishWork();
    natureAct(doc, o.nature, 'nat-show', v === 'keep' ? 'keep' : 'plant');
    setMode('plants');
  }
  const offers = new Offered(localStorage);
  /** What a level could have and doesn't, worked out once until the level changes: it goes through the whole level. */
  const lacks = new WeakMap<Level, { version: number; now: Fresh[] }>();
  function lacking(i = open) {
    const l = i === open ? doc.whole : levels[i], version = i === open ? doc.version : -1;
    let k = lacks.get(l);
    if (k?.version !== version) lacks.set(l, (k = { version, now: missing(l) }));
    return k.now;
  }
  const leftNew = (i = open) => offers.left(idOf(i), lacking(i)).length;
  /** "Update level" in the top bar, as long as there is something to offer. */
  function showNew() { const n = doc.frozen ? 0 : leftNew(); badge('freshbtn', n, n === 1 ? '1 new feature' : `${n} new features`); if ($('freshbtn').hidden === !!n) ($('freshbtn').hidden = !n), fitBars(); }
  $('freshbtn').onclick = () => { closePops(), act('settings', 'fresh'); };
  o.offers = leftNew;
  /** Switched on in "Bring it up to date" since that was opened, so the level shows it. */
  const tried = (id: FreshId) => !!o.fresh?.ids.has(id) && FRESH.find((f) => f.id === id)!.has(doc.whole);
  /** The page goes by the level, also after Undo: the day passes and the music plays while they are switched on. */
  function tryOut() {
    if (o.side !== 'level' || o.settings !== 'fresh' || o.live || indoors()) { if (o.fresh) (o.fresh = undefined), quiet(), (o.watching = false); return; }
    if (o.fresh?.of !== doc.whole) quiet(), (o.watching = false), (o.fresh = { of: doc.whole, ids: new Set(missing(doc.whole).map((f) => f.id)) });
    const { fresh } = o, { music } = doc.whole.sound, song = tried('music') && music !== 'none' ? `music:${music}` as const : undefined, day = tried('day');
    if (day !== !!fresh.day) (fresh.day = o.watching = day), (watched = performance.now()), day || sayHint();
    if (song !== fresh.song) (fresh.song = song), song ? hear(song) : quiet();
  }
  /** Starts or stops what the Sound tool lets you listen to. */
  function hear(v: string) {
    if (!isListening(v) || o.hears === v) return quiet(), refresh();
    o.hears = v;
    refresh();
    listen(v).catch((e: Error) => { console.error(e); if (o.hears === v) quiet(), refresh(), ($('hint').textContent = 'That sound could not be played.'); });
  }
  function quiet() { hush(), (o.hears = undefined); }
  /** A click or typing in the settings of a story thing or an enemy. True when the panel should stay as it is. */
  function settingClick(t: Thing, what: string, v: string): boolean {
    const tool = setter(t)!;
    if (what.startsWith('words:')) {
      // The text field stays in the hand. A pause in the typing is one undo, and saves.
      doc.begin();
      storyAct(doc.level, t, what, v);
      doc.touch();
      const need = $('need'), text = needs(doc.level, t);
      (need.hidden = !text), (need.firstElementChild!.textContent = text ?? '');
      clearTimeout(typing);
      typing = setTimeout(typed, 700);
      return true;
    }
    typed();
    if (what === 'done') (picked = undefined), endAim();
    else if (what === 'aimed') endAim();
    else if (what === 'aim') { const [kind, step] = v.split(':'); if (o.mode !== tool) setMode(tool); startAim({ what: kind, step: +step } as NonNullable<Options['aim']>); }
    else if (what === 'watch') return play(t, t.scene && t), true;
    else if (!['flip', 'copy', 'remove', 'goto', 'thing', 'settled', 'nudge'].includes(what)) {
      let aim: Options['aim'];
      doc.edit((l) => { aim = tool === 'goals' ? void secretAct(l, t, what, v) : (tool === 'enemies' ? enemyAct : storyAct)(l, t, what, v); });
      if (aim) { if (o.mode !== tool) setMode(tool); startAim(aim); }
    }
    return false;
  }
  let typing = 0;
  /** What was being typed is one change, done. */
  function typed() { if (typing) clearTimeout(typing), (typing = 0), doc.commit(); }
  $('side').addEventListener('focusout', typed);
  function startAim(aim: NonNullable<Options['aim']>) { o.aim = aim; $('hint').textContent = askText(aim); }
  function endAim() { o.aim = undefined; sayHint(); }
  let hinted = '';
  /** `again`: also when it says the same, over a message that is shown there. */
  function sayHint(again = true) {
    if (!again && (o.aim || carry?.on || o.watching)) return;
    const inside = indoors();
    let plain = picked && !o.armed && o.side !== 'level' && o.mode !== 'erase' ? `Drag it to move it${snaps && isLoose(picked.kind) ? ' along the grid' : ''}|⇧ drag copies|Esc lets go` : rounding() ? roundHint(rounds.way, rounds.drawing) : trailing() ? trailHint(o.trail, keys.first('plant')) : random() ? landHint(o.land, keys.first('plant')) : marking() ? markHint(o.eraser.how, areas.drawing) : limiting() ? limitHint(limits.drawing, limits.picked, keys.first('remove')) : hintOf(o.mode, inside, doc.whole.look, keys.first('plant'), o.armed ? nameFor(o.thing, doc.whole.look) : undefined, { loose: isLoose(o.thing), on: snaps, key: keys.first('snap') }, canTurn(o.thing) || isDogKind(o.thing) ? keys.first('turn') : undefined, hasBack(o.thing) || isDogKind(o.thing));
    if (hilling() && !picked) plain = 'Draw along the top of the mountain|Click for a single peak|Esc cancels';
    if (climbing() && !picked) plain = 'Drag from low land to high land|Bends make room for more steps|Esc cancels';
    if (resizing() && o.mode !== 'erase' && plain.split('|').length < 3) plain += '|⇧ drag up or down changes the size';
    const text = o.side === 'level' ? (inside ? 'This is for the whole room' : edging() ? 'Pull an edge or a corner. The middle slides the frame|⌥ both sides|⇧ same both ways|Esc cancels' : 'This is for the whole level. Drag to look around') : plain;
    if (again || text !== hinted) ($('hint').innerHTML = hintHtml((hinted = text))), fitBars();
  }
  /** Brings a thing into view. */
  function look(t: Cell | Thing) { lookTo(middle(t), (tileAt(doc.level.grid, t.x, t.y)?.h ?? 0) * STEP); }
  function lookTo(f: Vec, z = surfaceZ(doc.level.grid, f.x, f.y)) {
    const p = project(f.x, f.y, z);
    (cam.x = p.x + (small() ? 0 : 60 * cam.dpr / cam.scale)), (cam.y = p.y);
    cam.keepIn(doc.level.grid);
  }
  /** Picks a story thing or a group from the list and brings it into view. */
  function goTo(id: number) {
    const t = doc.level.things.find((k) => k.id === id);
    if (!t) return;
    look(t), (picked = t), (o.armed = false), endAim(), setMode(setter(t) ?? 'story');
  }
  function removePicked() { const t = picked; if (!t || !canErase(t)) return; doc.edit((l) => remove(l, t)); picked = undefined; refresh(); }

  /** What a button's tooltip says, with its shortcut. */
  function tip(name: string, c: Command) { return withKey(name, keys.first(c)); }
  /** Shows the shortcuts as they are now, wherever one is named. */
  function nameKeys() {
    document.querySelectorAll<HTMLElement>('[data-keys]').forEach((b) => { b.title = tip((b.dataset.name ??= b.title), b.dataset.keys as Command); });
    document.querySelectorAll<HTMLElement>('[data-shows]').forEach((i) => { i.textContent = keys.first(i.dataset.shows as Command); });
    rail(), sayHint();
  }
  /** A tool keeps its key inside a building. */
  function rail() { $('rail').innerHTML = toolsFor(indoors()).map((t) => `${t.group ? '<hr>' : ''}<button data-tool="${t.id}" aria-pressed="${t.id === toolOf(o.mode)}" aria-label="${nameIn(t.id, indoors())}" title="${tip(nameIn(t.id, indoors()), `tool-${t.id}`)}"><svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg>${nameIn(t.id, indoors())}</button>`).join(''); }
  /** What Land and Nature were doing when they were left. */
  const lastMode: { land: Mode; nature: Mode } = { land: 'ground', nature: 'plants' };
  rail();
  $('back').onclick = goOut;
  $('rail').onclick = (e) => {
    const id = (e.target as Element).closest<HTMLElement>('button')?.dataset.tool as ToolId | undefined;
    if (!id) return;
    document.body.classList.toggle('folded', !o.side && id === toolOf(o.mode) && !document.body.classList.contains('folded')); // on a phone, a second tap folds the options away
    pickTool(id);
  };
  /** Picks a tool in the row. It starts with nothing picked, except Select. */
  function pickTool(id: ToolId) {
    if (id !== 'select') typed(), (picked = undefined);
    setMode(id === 'land' ? (indoors() ? 'ground' : lastMode.land) : id === 'nature' ? lastMode.nature : id);
  }
  let tucked = false; // Select's panel was folded away, and stays that way
  function setMode(mode: Mode, keepsCopy = false) {
    if (mode !== o.mode || o.side) finishWork();
    if (mode !== o.mode && o.mode === 'erase' && areas.rest()) tell('What you marked waits in Erase.');
    if (o.mode === 'select') tucked = o.mini === 'by hand';
    if (mode !== o.mode) (planting = undefined), limits.drop(), rounds.drop(), letGo(o.nature), letTrailGo(o.trail), mode === 'random' && landFor(o.land, doc.level), (o.armed = false), (o.aim = undefined), (o.query = ''), (o.chip = 'All'), (o.mini = mode === 'select' && tucked ? 'by hand' : undefined);
    quiet(), (o.watching = false), (o.side = undefined);
    if (!keepsCopy) o.copying = { ground: o.copying.ground };
    o.mode = mode;
    const tool = toolOf(mode), { look } = doc.whole;
    if (tool === 'land' || tool === 'nature') lastMode[tool] = mode;
    if (mode !== 'select' && !(picked && (setter(picked) === mode || own(picked)))) picked = undefined;
    if (mode === 'single' || mode === 'build' || mode === 'effects') {
      const fits = (k: Options['thing']) => homeOf(k) === mode && offered(k, indoors(), look), first = (['lantern', 'air-beam', 'sunbeam', 'twilight-spruce', 'spruce', ...placeables()] as const).find(fits);
      if (!fits(o.thing) && first) o.thing = first; // something that belongs here, ready to be picked
    }
    document.querySelectorAll<HTMLElement>('#rail button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    sayHint();
    $('side').scrollTop = 0;
    refresh();
    chip();
  }

  // ---------- view ----------
  function zoom(step: number, at: Vec = { x: innerWidth / 2, y: innerHeight / 2 }) { cam.zoom(step, at); cam.keepIn(doc.level.grid); showZoom(); }
  function showZoom() { $('fit').dataset.name = `See the whole level. Now it is ${+(cam.scale / cam.dpr).toFixed(1)}×`, ($('fit').title = tip($('fit').dataset.name!, 'fit')); redraw(); }
  const small = () => innerWidth <= 720;
  /** The part of a room that has floor, in tiles. */
  function floor() {
    const { grid: g } = doc.level, on = g.tiles.flatMap((t, i) => (t.off ? [] : [{ x: i % g.w, y: Math.floor(i / g.w) }])), x = on.map((c) => c.x), y = on.map((c) => c.y);
    return { x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2 };
  }
  function fit() {
    if (indoors()) return home();
    if (sizer.isOpen) return sizer.show(), showZoom();
    cam.fit(doc.level.grid, clear()), showZoom();
  }
  function resize() {
    const first = cam.w === 1;
    cam.dpr = devicePixelRatio || 1;
    cam.w = view.width = Math.round(innerWidth * cam.dpr);
    cam.h = view.height = Math.round(innerHeight * cam.dpr);
    if (first) home(); else if (sizer.isOpen) sizer.keep();
    redraw();
  }
  /** Opens a level at the squad's start, close enough to work. */
  function home() {
    const s = indoors() ? floor() : doc.level.things.find((t) => t.kind === 'start') ?? { x: doc.level.grid.w / 2, y: doc.level.grid.h / 2 }, p = project((s.x + 0.5) * TILE, (s.y + 0.5) * TILE);
    cam.scale = 2 * Math.max(1, Math.round(cam.dpr));
    (cam.x = p.x + (small() ? 0 : 60 / cam.scale)), (cam.y = p.y - (indoors() ? 20 : 40));
    showZoom();
  }
  addEventListener('resize', resize);
  $('in').onclick = () => zoom(1);
  $('out').onclick = () => zoom(-1);
  $('fit').onclick = fit;
  const shows = (id: string, on: boolean) => $(id).setAttribute('aria-checked', String(on));
  const lightShown = () => { shows('dusk', painterly() ? !plain : dusk); $('settings').setAttribute('aria-pressed', String(o.side === 'level')); $('checks').setAttribute('aria-pressed', String(o.side === 'checks')), $('viewbtn').classList.toggle('on', !!over || special.on); };
  $('dusk').onclick = () => { if (painterly()) plain = !plain; else dusk = !dusk; lightShown(), redraw(); };
  const showSnap = () => $('snap').setAttribute('aria-pressed', String(snaps));
  function snapTo(on: boolean) {
    localStorage.setItem(SNAP_KEY, (snaps = on) ? 'on' : 'off');
    if (mouse && hover && !drag) hover = pick(mouse) ?? hover;
    showSnap(), sayHint(false), chip(), redraw();
  }
  $('snap').onclick = () => snapTo(!snaps);
  $('fliphand').onclick = flipNow;
  // The sound of the level, from the middle of the view. Nothing of it runs until it is switched on.
  const HEAR_KEY = 'crazy-squad/editor-hear';
  let hearing = localStorage.getItem(HEAR_KEY) === 'on', heardAt = 0, ear: Vec | undefined;
  const ears = new Ears(), showHear = () => $('hear').setAttribute('aria-pressed', String(hearing));
  $('hear').onclick = () => { localStorage.setItem(HEAR_KEY, (hearing = !hearing) ? 'on' : 'off'), showHear(); if (hearing) quiet(), refresh(); };
  addEventListener('visibilitychange', () => { if (document.hidden) ears.rest(); });
  showHear();
  function hearLevel(now: number, covered: boolean) {
    if (!hearing || covered || o.hears) return ears.rest();
    if (now - heardAt < 100) return;
    const { whole, level, version, busy } = doc, spot = cam.pick(level.grid, { x: innerWidth / 2, y: innerHeight / 2 }), time = hourNow(now) ?? whole.light.time;
    heardAt = now;
    if (spot) ear = { x: spot.x + 0.5 + spot.off.x / TILE, y: spot.y + 0.5 + spot.off.y / TILE }; // beside the land the last place is still heard
    ears.hear(level, busy ? undefined : version, ear ?? { x: level.grid.w / 2, y: level.grid.h / 2 }, { night: moodSky({ ...whole.light, time }, phaseOf(time)).night, rain: steadyRain(whole.weather.rain) ?? 0, wind: whole.weather.rain === 'blizzard' ? 'storm' : whole.weather.wind, snowy: snowsHere(), indoors: indoors() }, whole.sound);
  }
  showSnap();
  $('grid').onclick = () => { grid = !grid; shows('grid', grid); redraw(); };

  /** Draws one of the views over the level, or none. It follows along while building, until it is switched off. */
  function drawOver(view?: CheckView) { kept.forget(), (over = view), (byChecks = false), (wayOf = -1), views(), refresh(); }
  function views() { ($('overs').innerHTML = viewSwitches(over, indoors())), ($('waterway').hidden = !painterly()); for (const b of $('waterway').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.water === waterWay())); }
  $('waterway').onclick = (e) => { const to = (e.target as HTMLElement).dataset.water as WaterWay | undefined; if (to) setWaterWay(to), doc.touch(), views(); };
  $('overs').onclick = (e) => { const v = (e.target as Element).closest<HTMLElement>('[data-over]')?.dataset.over as CheckView | undefined; if (v) drawOver(v === over ? undefined : v); };
  /** What is wrong. Until it is closed the level shows where the squad can walk, unless something else is drawn over it already. */
  function showWay(on: boolean) {
    wayOf = -1;
    if (on) wayNow();
    if (on && !over) (over = 'way'), (byChecks = true);
    if (!on && byChecks) (over = undefined), (byChecks = false);
    if (on || o.side === 'checks') openSide(on ? 'checks' : undefined); else refresh();
  }
  /** The steps that are being chosen, in the scene that is picked now. */
  const stepsOn = () => (picked?.scene && o.steps?.of === picked && !o.aim ? o.steps.pick.chosen! : undefined), chosenSteps = () => [...(stepsOn() ?? [])].sort((a, b) => +a - +b);
  function chooseSteps(chosen: Iterable<string | number>, from?: string) { typed(), (o.steps = { of: picked!, pick: { ticking: true, chosen: new Set([...chosen].map(String)), from } }), refresh(); }
  function stepsAct(what: string, to = '') {
    const { steps } = picked!.scene!, some = chosenSteps(), n = some.length;
    if (what === 'some') return chooseSteps([]);
    if (what === 'every') return chooseSteps(n === steps.length ? [] : steps.keys());
    if (what === 'done') return (o.steps = undefined), refresh();
    if (!n || doc.frozen) return;
    const last = +some[n - 1], was = steps.length;
    act(`${what}:${some}`, to);
    const now = picked!.scene!.steps;
    if (what === 'drop') (o.steps = undefined), refresh();
    if (what === 'twice') chooseSteps(Array.from({ length: now.length - was }, (_, k) => last + 1 + k));
    // Where they landed: after all that stay and stood before the place they were let go.
    if (what === 'sort') { const [by, after] = to.split(' ').map(Number), at = by + after - some.filter((k) => +k < by + after).length; chooseSteps(some.map((_, k) => at + k)); }
  }
  sortable($('side'), {
    may: () => !doc.frozen, along: (_, i) => (stepsOn()?.has(i) ? chosenSteps() : undefined),
    drop: (_, i, { by, after }) => { if (by === undefined) return; const to = `${by} ${after ? 1 : 0}`; if (stepsOn()?.has(i)) stepsAct('sort', to); else (o.steps = undefined), act(`sort:${i}`, to); },
  });
  const holds = (e: MouseEvent): Held => ({ shift: e.shiftKey, add: e.metaKey || e.ctrlKey });
  $('checks').onclick = () => showWay(o.side !== 'checks');
  /** Goes to where something is wrong, into the building if it is there. */
  function showFinding(f: Finding) {
    const at = f.stops[0]?.spots[0];
    if (!at) return;
    closePops();
    if (at.home !== doc.home) { if (doc.home) goOut(); if (at.home) goIn(at.home); }
    look(at);
    showWay(true);
  }
  $('side').addEventListener('click', (e) => {
    const bar = (e.target as Element).closest('.steps .bar'), held = holds(e);
    if (bar && picked?.scene && !(e.target as Element).closest('[data-act]') && (stepsOn() || held.add || held.shift)) {
      const c = clicked([...picked.scene.steps.keys()].map(String), stepsOn() ? o.steps!.pick : { ticking: true, chosen: new Set() }, bar.parentElement!.dataset.sort!.slice('step:'.length), held);
      return chooseSteps(c.chosen!, c.from);
    }
    const at = (name: string) => (e.target as Element).closest<HTMLElement>(`[data-${name}]`)?.dataset, show = at('show');
    if (show) showFinding(wayNow().findings[+show.show!]);
  });

  /** The map stays the way it was left. */
  const MAP_KEY = 'crazy-squad/editor-map';
  let mapped = false;
  const map = new Overview($('map').querySelector('canvas')!, art, cam, (to) => { (cam.x = to.x), (cam.y = to.y), cam.keepIn(doc.level.grid), redraw(); });
  function showMap(on: boolean) {
    mapped = on && !small();
    $('map').hidden = !mapped;
    document.body.classList.toggle('mapped', mapped);
    shows('mapbtn', mapped);
    redraw();
  }
  $('specialbtn').onclick = () => { if (!special.on) closePops(); showSpecial(!special.on, !special.on); };
  $('mapbtn').onclick = () => { showMap(!mapped); localStorage.setItem(MAP_KEY, mapped ? 'on' : 'off'); };

  /** One choice for the editor and the game, which shows its own. */
  const numbersShown = () => { shows('fps', numbersOn()), $('playfps').setAttribute('aria-pressed', String(numbersOn())); };
  $('fps').onclick = $('playfps').onclick = () => { setNumbers(!numbersOn()), numbersShown(), playing?.contentWindow?.focus(); };

  // ---------- levels ----------
  const title = () => { $('lvlname').textContent = doc.whole.name; document.title = `${doc.whole.name} · Crazy Squad level editor`; };
  /** `naming`: the level or folder that gets a name. `sizing`: the folder a new level is for. `undoing`: takes back what was just tidied. */
  let sizing: string | undefined, naming: string | undefined, said = '', query = '', undoing: (() => void) | undefined;
  let picks: Choice | undefined; // the levels that are chosen, by id, while several can be
  const unfolded = new Set<string>(), SHUT_KEY = 'crazy-squad/editor-folders', shut = new Set<string>(JSON.parse(localStorage.getItem(SHUT_KEY) ?? '[]')); // each person folds as they like
  const rowsNow = () => levels.map((l, i): LevelRow => {
    const t = shared.signedIn && !!tags[i], on = t ? shared.listed(i) : undefined, waits = t && shared.waitsFor(i);
    return { i, id: idOf(i), name: l.name, shared: t, word: !t ? '' : waits ? `Waits for ${waits}` : on?.editing ? `${on.editing} is in it` : wordFor(on), by: on?.by, at: on?.at };
  });
  /** The episodes of the game plan, as folders in the menu. */
  function episodesNow() {
    const now = plan.shelf.now, here = new Set(levels.map((_, i) => idOf(i)));
    return new Map(now.eps.map((e): [string, EpisodeRow] => { const all = e.items.filter((k) => k.t === 'level'), tag = ask.epNo(now, e); return [e.id, { id: e.id, name: e.name, ink: e.c, tag, of: all.length, levels: new Map(all.flatMap((k, i) => (k.lv && here.has(k.lv) ? [[k.lv, `${tag}.${i + 1}`]] : []))) }]; }));
  }
  const foldersNow = () => withEpisodes(folders.now, episodesNow().values());
  const menuNow = (episodes = episodesNow()): MenuShows => ({
    rows: rowsNow().map((r) => ({ ...r, fresh: leftNew(r.i) })), episodes, folders: withEpisodes(folders.now, episodes.values()), shut, query, now: Date.now(), open, signedIn: shared.signedIn, mayShare: !!shared.me?.access.create, naming, sizing, picks: picks?.chosen, said, undo: !!undoing,
    inGame: GAME_LEVELS.filter((f) => !levels.some((k) => slug(k.name) === f)), // the others are in the list already
    away: shared.signedIn ? shared.list.filter((l) => l.away) : [], mayBring: !!shared.me?.access.away, unread: shared.unread, lost: store.lost.map((l) => ({ name: l.name, when: l.at ? new Date(l.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '' })), unfolded,
  });
  function menu() {
    const box = $('menu'), top = box.querySelector('.levels')?.scrollTop, field = document.activeElement?.id === 'lfind' ? (document.activeElement as HTMLInputElement).selectionStart : undefined;
    if (picks) { const there = new Set(levels.map((_, i) => idOf(i))); picks.chosen = new Set([...picks.chosen!].filter((id) => there.has(id))); }
    box.classList.toggle('picking', !!picks);
    box.innerHTML = levelMenu(menuNow()) + '<input id="file" type="file" accept=".json,application/json" hidden>';
    if (top) box.querySelector('.levels')!.scrollTop = top;
    if (field !== undefined) $('lfind').focus(), $<HTMLInputElement>('lfind').setSelectionRange(field, field);
    if (naming) { const n = box.querySelector<HTMLInputElement>('#lname'); n?.scrollIntoView({ block: 'nearest' }), n?.select(); }
    pictures();
  }

  /** The small pictures of the levels, kept until the level changes. The open one is known by its version, the others by what they are. */
  const pics = new Map<string, { level: Level; version?: number; c: HTMLCanvasElement }>();
  let painting = 0;
  function pictures() {
    cancelAnimationFrame(painting);
    const wait: [HTMLCanvasElement, number][] = [], put = (c: HTMLCanvasElement, i: number) => c.getContext('2d')!.drawImage(pics.get(idOf(i))!.c, 0, 0);
    for (const c of $('menu').querySelectorAll<HTMLCanvasElement>('[data-pic]')) {
      const i = +c.dataset.pic!, p = pics.get(idOf(i));
      if (p) put(c, i); // an old one until the new one is there
      if (p?.level !== levels[i] || (i === open && p.version !== doc.version)) wait.push([c, i]);
    }
    const next = () => { // one in a frame, so the menu is there at once
      const [c, i] = wait.shift() ?? [];
      if (!c || i === undefined || !c.isConnected || $('menu').hidden) return;
      const fresh = document.createElement('canvas');
      (fresh.width = c.width), (fresh.height = c.height), glimpse(fresh, levels[i], art), pics.set(idOf(i), { level: levels[i], version: i === open ? doc.version : undefined, c: fresh });
      c.getContext('2d')!.clearRect(0, 0, c.width, c.height), put(c, i), (painting = requestAnimationFrame(next));
    };
    painting = requestAnimationFrame(next);
  }

  // ---------- folders ----------
  /** Takes steps in the folders, and can take them back. */
  function arrange(text: string, ...steps: FolderStep[]) {
    let at = folders.now;
    const undo: FolderStep[] = [];
    for (const s of steps) undo.unshift(...back(at, s)), (at = stepped(at, [s]));
    folders.take(...steps), (said = text), (undoing = () => { folders.take(...undo), keep(), sendSoon(); }), keep(), sendSoon(), menu();
  }
  function shutNow() { localStorage.setItem(SHUT_KEY, JSON.stringify([...shut])); }
  const folderOf = (id: string) => folders.now.list.find((f) => f.id === id), nameAt = (id: string) => levels[levels.findIndex((_, i) => idOf(i) === id)]?.name ?? '';
  /** What a few levels are called, and what they are. */
  const saying = (all: readonly string[]) => (all.length === 1 ? `“${nameAt(all[0])}” is` : `${all.length} levels are`);
  /** Those in no folder have no order until someone gives them one. With it, one that is taken out and put back stands where it stood. */
  function orderLoose() {
    const { loose } = sorted(rowsNow(), folders.now), known = new Set(folders.now.loose);
    if (loose.some((r) => !known.has(r.id))) folders.take(...loose.map((r): FolderStep => ({ do: 'put', level: r.id, folder: '' })));
  }
  /** Puts levels in a folder ('': in none), beside another one there or last. They stay in the order they had. */
  function putIn(all: readonly string[], folder: string, { by, after }: Dropped = {}) {
    const now = plan.shelf.now, inPlan = all.filter((id) => ask.planned(now, id));
    if (now.eps.some((e) => e.id === folder)) return planIn(all, folder, by, after);
    // Out of the plan it goes where it was dropped. The plan and the folders are taken back together.
    if (inPlan.length) plan.change('move', () => { for (const id of inPlan) ask.unplan(plan.shelf.now, id); });
    putInFolder(all, folder, { by, after });
    const back = undoing;
    if (inPlan.length) (said = `${saying(all)} ${folder ? `in ${folderOf(folder)!.name}` : 'not in the plan now'}.`), (undoing = () => { plan.undo(); if (back) back(); }), menu();
  }
  /** Puts levels in an episode of the game plan. */
  function planIn(all: readonly string[], episode: string, by?: string, after = false) {
    if (by && all.includes(by)) return;
    plan.change('move', () => { for (const id of after ? [...all].reverse() : all) ask.putLevel(plan.shelf.now, id, nameAt(id), episode, by, after); });
    const now = plan.shelf.now;
    shut.delete(episode), shutNow(), (said = all.length === 1 ? `“${nameAt(all[0])}” is now ${ask.levelNo(now, ask.planned(now, all[0])!)} in the plan.` : `${all.length} levels are in ${now.eps.find((e) => e.id === episode)!.name}.`), (undoing = () => plan.undo()), menu();
  }
  function putInFolder(all: readonly string[], folder: string, { by, after }: Dropped = {}) {
    orderLoose();
    const were = new Set(folder ? folderOf(folder)!.levels : folders.now.loose), go = by ? all : all.filter((id) => !were.has(id)); // let go on the folder itself, those in it stay where they are
    if (!go.length) return;
    const moving = new Set(go), list = (folder ? folderOf(folder)!.levels : folders.now.loose).filter((l) => !moving.has(l)), before = by && list[list.indexOf(by) + (after ? 1 : 0)];
    if (folder) shut.delete(folder), shutNow();
    arrange(`${saying(go)} ${go.every((id) => were.has(id)) ? 'moved' : folder ? `in ${folderOf(folder)!.name}` : 'in no folder now'}.`, ...go.map((level): FolderStep => ({ do: 'put', level, folder, ...(before ? { before } : {}) })));
  }
  function moveFolder(id: string, by: string, after?: boolean) {
    const list = folders.now.list.map((f) => f.id).filter((f) => f !== id), before = list[list.indexOf(by) + (after ? 1 : 0)];
    arrange(`${folderOf(id)!.name} is moved.`, { do: 'order', id, ...(before ? { before } : {}) });
  }
  function newFolder(all: readonly string[] = []) {
    const inPlan = all.filter((id) => ask.planned(plan.shelf.now, id));
    if (inPlan.length) plan.change('move', () => { for (const id of inPlan) ask.unplan(plan.shelf.now, id); });
    const id = newId(), { list } = folders.now;
    orderLoose(), (query = ''), (naming = id);
    arrange('', { do: 'folder', id, name: 'New folder', colour: COLOURS.find((c) => !list.some((f) => f.colour === c)) ?? COLOURS[list.length % COLOURS.length] }, ...all.map((level): FolderStep => ({ do: 'put', level, folder: id })));
  }
  // ---------- several levels at once ----------
  /** Those that are chosen, in the order of the menu. */
  const allNow = () => inOrder({ rows: rowsNow(), folders: foldersNow(), shut, query: '' });
  const pickedLevels = () => allNow().filter((id) => picks?.chosen!.has(id));
  /** Only the boxes and what can be done change, not the whole menu. */
  function chooseLevels(next: Choice | undefined) {
    const was = picks, box = $('menu');
    picks = next, (said = ''), (undoing = sizing = undefined);
    if (naming || !was !== !next) return named(), menu();
    const s = menuNow();
    for (const b of box.querySelectorAll<HTMLElement>('[data-m=open]')) b.setAttribute('aria-pressed', String(s.picks!.has(idOf(+b.dataset.v!))));
    box.querySelector('.foot')!.innerHTML = menuFoot(s);
  }
  const none = (): Choice => ({ ticking: true, chosen: new Set(), at: idOf(open) });
  function chooseLevel(id: string, held: Held) { chooseLevels(clicked(inOrder(menuNow(), true), picks ?? none(), id, held)); }
  function chooseAll() { const all = inOrder(menuNow(), true), now = picks?.chosen ?? new Set<string>(), whole = all.every((id) => now.has(id)); chooseLevels({ ...(picks ?? none()), chosen: new Set(whole ? [...now].filter((id) => !all.includes(id)) : [...now, ...all]) }); }
  const indexOf = (id: string) => levels.findIndex((_, i) => idOf(i) === id);
  function pickRows(): Row[] {
    const all = pickedLevels(), at = all.map(indexOf), signed = shared.signedIn, alone = at.filter((i) => !signed || !tags[i]), away = signed && shared.me?.access.away ? at.filter((i) => tags[i] && mayChange(i)) : [], some = (n: number) => (n === 1 ? '1 level' : `${n} levels`);
    return [
      { name: `Copy ${some(all.length)}`, run: () => copyAll(all) },
      ...(signed && shared.me?.access.create && alone.length ? [{ name: `Share ${some(alone.length)}`, run: () => { alone.forEach((i) => shared.share(i)), menu(), void shared.now(); } }] : []),
      ...(away.length ? [{ name: `Put ${some(away.length)} away`, apart: true, danger: true, sure: 'Really, for everyone?', run: () => putAway(...away) }] : []),
      ...(alone.length && alone.length < levels.length ? [{ name: `Delete ${some(alone.length)}`, apart: !away.length, danger: true, sure: 'Really? It can\'t be undone', run: () => deleteAll(alone.map(idOf)) }] : []),
    ];
  }
  /** One in a frame, as a big level takes a while. Then the copies are the ones that are chosen. */
  async function copyAll(all: readonly string[]) {
    const made: string[] = [];
    for (const id of all) {
      const i = indexOf(id);
      if (i < 0) continue; // someone put it away meanwhile
      made.push(copyOf(i)), (said = `Copying ${made.length} of ${all.length}…`), (undoing = undefined);
      if (picks) $('menu').querySelector('.foot')!.innerHTML = menuFoot(menuNow());
      await new Promise(requestAnimationFrame);
    }
    if (picks) picks = { ...none(), chosen: new Set(made) };
    said = made.length === 1 ? '1 level is copied.' : `${made.length} levels are copied.`, keep(), sendSoon(), menusSoon();
    if (!$('menu').hidden) menu();
  }
  function deleteAll(all: readonly string[]) {
    const gone = new Set(all);
    if (gone.has(idOf(open))) show(levels.findIndex((_, i) => !gone.has(idOf(i)))); // not one that goes next
    for (const id of gone) { const i = indexOf(id); if (i >= 0 && levels.length > 1) shelf.remove(i); }
    picks = undefined, (undoing = undefined), (said = gone.size === 1 ? '1 level is deleted.' : `${gone.size} levels are deleted.`), keep(), menusSoon(), menu();
  }
  sortable($('menu'), { along: (kind, id) => (kind === 'level' && picks?.chosen!.has(id) ? pickedLevels() : undefined), drop: (kind, id, to) => { if (kind === 'level') putIn(picks?.chosen!.has(id) ? pickedLevels() : [id], to.into ?? '', to); else if (kind === 'episode') moveEpisode(id, to.by, to.after); else if (to.by && folderOf(id)) moveFolder(id, to.by, to.after); } });
  function moveEpisode(id: string, by?: string, after?: boolean) { if (by) plan.change('move', () => ask.putEpisode(plan.shelf.now, id, by, after)), (said = `${plan.shelf.now.eps.find((e) => e.id === id)!.name} is moved.`), (undoing = () => plan.undo()), menu(); }
  /** Takes all in a folder, or lets them go when they were. */
  function chooseFolder(id: string) {
    const its = new Set(foldersNow().list.find((f) => f.id === id)!.levels), all = allNow().filter((l) => its.has(l)), now = picks?.chosen ?? new Set<string>(), whole = all.length > 0 && all.every((l) => now.has(l));
    chooseLevels({ ...(picks ?? none()), chosen: new Set(whole ? [...now].filter((l) => !its.has(l)) : [...now, ...all]) });
  }
  function folderRows(id: string): Row[] {
    const f = folderOf(id)!, { list } = folders.now, i = list.indexOf(f);
    return [
      { name: 'New level in here', run: () => { (sizing = id), menu(); } },
      { name: 'Rename', run: () => { (naming = id), menu(); } },
      ...(f.levels.length ? [{ name: 'Choose its levels', run: () => chooseFolder(id) }] : []),
      ...(i ? [{ name: 'Move up', run: () => moveFolder(id, list[i - 1].id) }] : []), ...(i < list.length - 1 ? [{ name: 'Move down', run: () => moveFolder(id, list[i + 1].id, true) }] : []),
      ...(plan.shelf.now.eps.length ? [{ name: 'Hide in the game plan', on: plan.shelf.now.aside.includes(id), run: () => plan.change('hide', () => { const p = plan.shelf.now; p.aside = p.aside.includes(id) ? p.aside.filter((f) => f !== id) : [...p.aside, id]; }) }] : []),
      { name: 'Colour', apart: true, inks: COLOURS.map((colour) => ({ name: colour, ink: INKS[colour], on: colour === f.colour, run: () => arrange('', { do: 'folder', id, name: f.name, colour }) })), run() {} },
      { name: 'Remove the folder', apart: true, danger: true, run: () => arrange(f.levels.length ? `${f.name} is gone. Its levels are still here.` : `${f.name} is gone.`, { do: 'drop', id }) },
    ];
  }
  function episodeRows(id: string): Row[] {
    const { eps } = plan.shelf.now, i = eps.findIndex((e) => e.id === id);
    return [
      { name: 'Open in the game plan', run: () => { closePops(), typed(), void plan.showEpisode(id).then(menusSoon, console.error); } }, { name: 'New level in here', run: () => { (sizing = id), menu(); } },
      ...(foldersNow().list[i].levels.length ? [{ name: 'Choose its levels', run: () => chooseFolder(id) }] : []),
      ...(i ? [{ name: 'Move up', run: () => moveEpisode(id, eps[i - 1].id) }] : []), ...(i < eps.length - 1 ? [{ name: 'Move down', run: () => moveEpisode(id, eps[i + 1].id, true) }] : []),
    ];
  }
  function moveRows(all: readonly string[]): Row[] {
    const now = plan.shelf.now, { eps } = now, on = all.map((id) => ask.planned(now, id)), ep = on[0] && ask.epOf(now, on[0].id), here = on.every((k) => k && ep!.items.includes(k)) ? ep : undefined;
    const rows = folderPlaces(all, on.some(Boolean));
    return !eps.length ? rows : [{ name: 'In the game plan', head: true }, ...eps.map((e) => ({ name: ask.epFull(now, e), on: e === here, run: () => { if (e !== here) planIn(all, e.id); } })), { name: 'Not in the plan', head: true }, ...rows.map((r) => ({ ...r, apart: false }))];
  }
  function folderPlaces(all: readonly string[], inPlan: boolean): Row[] {
    const { list } = folders.now, inIt = list.filter((f) => all.some((id) => f.levels.includes(id))), was = inIt.find((f) => all.every((id) => f.levels.includes(id)));
    return [
      ...list.filter((f) => f !== was).map((f) => ({ name: f.name, icon: `<span class="ink" style="--mark:${INKS[f.colour]}">${FOLDER}</span>`, run: () => putIn(all, f.id) })),
      { name: 'A new folder', apart: list.length > (was ? 1 : 0), run: () => newFolder(all) }, ...(inIt.length || inPlan ? [{ name: all.length === 1 ? (inPlan ? 'No folder' : 'Take it out of its folder') : inPlan ? 'No folder' : 'Take them out of their folders', run: () => putIn(all, '') }] : []),
    ];
  }
  /** What was typed as a name counts, also when the menu is closed on it. */
  function named() {
    const id = naming, v = $('menu').querySelector<HTMLInputElement>('#lname')?.value.trim(), f = id && folderOf(id), i = levels.findIndex((_, k) => idOf(k) === id);
    naming = undefined;
    if (!id || !v) return;
    if (f) { if (f.name !== v) arrange('', { do: 'folder', id, name: v, colour: f.colour }); } else if (i >= 0 && i !== open && levels[i].name !== v) {
      levels[i] = { ...levels[i], name: v }; // another object: what was packed of the old one is not saved again
      if (tags[i]) tags[i]!.changed = true;
      keep(), sendSoon(), menusSoon();
    }
  }
  function share() {
    const t = tags[open], signed = shared.signedIn;
    $('share').innerHTML = sharePanel({
      name: doc.whole.name, state: !signed ? 'none' : t ? 'shared' : 'alone', joinable, mayShare: !!shared.me?.access.create, at: reached(shared.listed()), word: wordFor(shared.listed()), stage: stageNow(), busy: stepping, replacing, said,
      others: waits().flatMap((l) => { const i = tags.findIndex((k) => k?.id === l.id); return i === open ? [] : [{ i, name: l.name, text: stageOf(l, shared.me)!.text }]; }),
    });
  }
  /** What shows of the levels is as they are now. What is being typed is left alone. */
  function drawPops() { if (!$('menu').hidden && !naming && !more.open && !sorting()) menu(); if (!$('share').hidden) share(); }
  $('menu').addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement, { fold } = d.dataset; if (fold) d.open ? unfolded.add(fold) : unfolded.delete(fold); }, true);
  const mayChange = (i: number) => { const on = shared.listed(i); return i === open ? !doc.frozen : !(shared.signedIn && tags[i]) || (!!on?.mayEdit && !on.editing); };
  /** Everything that can be done with a level. `button`: where the menu for it opened. */
  function levelRows(i: number, button: HTMLElement): Row[] {
    const now = i === open, t = shared.signedIn ? tags[i] : undefined, me = shared.me, may = mayChange(i), planned = ask.planned(plan.shelf.now, idOf(i));
    return [
      ...(now ? [{ name: 'Save now', keys: keys.first('save'), run: saveAsked }] : []),
      ...(planned ? [{ name: 'Show in the game plan', run: () => { closePops(), typed(), void plan.showCard(planned.id).then(menusSoon, console.error); } }] : []),
      { name: plan.shelf.now.eps.length ? 'Move to…' : 'Move to a folder…', run: () => more.show(button, moveRows([idOf(i)])) },
      ...(shared.signedIn && !t && me?.access.create ? [{ name: 'Share it', run: () => { shared.share(i), menu(), void shared.now(); } }] : []),
      { name: 'Rename', off: !may, run: () => { naming = idOf(i), menu(); } },
      ...(now ? [{ name: 'Change its size', off: doc.frozen, run: () => { closePops(), (o.settings = 'size'); if (indoors()) goOut(); openSide('level'); } }] : []),
      { name: 'Make a copy', run: () => { copyLevel(i), pop('menu', 'lvl', true); } },
      ...(t ? [{ name: 'Older versions', run: () => older(i) }] : []),
      { name: SAVE_FILE, run: () => toFile(i) },
      ...(t ? (me?.access.away && may ? [{ name: 'Put it away', apart: true, danger: true, sure: 'Really, for everyone?', run: () => putAway(i) }] : []) : levels.length > 1 ? [{ name: 'Delete it', apart: true, danger: true, sure: 'Really? It can\'t be undone', run: () => { shelf.remove(i), keep(), menu(); } }] : []),
    ];
  }
  /** A copy lies beside the level it was made from. Says what it is called in the folders. */
  function copyOf(i: number) {
    const l = readLevel(writeLevel(levels[i])), f = folders.now.list.find((k) => k.levels.includes(idOf(i))), next = f?.levels[f.levels.indexOf(idOf(i)) + 1];
    l.name = `${l.name.slice(0, 33)} (copy)`;
    const id = idOf(newLevelAt(l, true));
    offers.copied(idOf(i), id);
    if (f) folders.take({ do: 'put', level: id, folder: f.id, ...(next ? { before: next } : {}) });
    return id;
  }
  function copyLevel(i = open) { finishWork(), copyOf(i), show(levels.length - 1); }
  function older(i = open) { closePops(), projectBox.versions({ id: tags[i]!.id, name: levels[i].name }); }
  function toFile(i = open) { finishWork(), refresh(), said = saveFile(levels[i]), (undoing = undefined); if (!$('menu').hidden) menu(); if (!$('share').hidden) share(); }
  async function putAway(...some: number[]) { undoing = undefined; try { for (const id of some.map((i) => tags[i]!.id)) await shared.do('POST', `levels/${id}/away`, { away: true }); } catch (err) { said = (err as Error).message; } menu(); }
  function show(i: number) {
    pics.delete(idOf(open)); // it may have changed since
    doc.cancel();
    const made = finishWork(), left = made && { i: levels.indexOf(doc.whole), doc: Object.assign(new LevelDoc(doc.whole), doc) }; // with its steps, so that can still be undone
    saveNow(); // what is closed now is kept as it was last saved while it was open
    open = i, replacing = false;
    afresh();
    (picked = undefined), (said = ''), (sizing = naming = undefined);
    title(), holdOff(), history(), resize(), refresh(), home(), changed(), menusSoon();
    if (left) tell(`“${left.doc.whole.name}”: ${made}`, () => goBack(left.doc));
    if (shared.signedIn) void shared.now();
  }
  /** Opens the level that was left, and takes back the last thing that was done to it. */
  function goBack(was: LevelDoc) {
    const i = levels.indexOf(was.whole);
    if (i < 0) return; // it came anew from the shared project, or is gone
    show(i);
    const { version, frozen } = doc;
    Object.assign(doc, was, { version: version + 1, frozen }), stepLevel('undo');
  }
  /** `share`: it is for the shared project too, if this person may put levels there. */
  function newLevelAt(l: Level, share = false) { const i = levels.push(l) - 1; tags.push(undefined), ids.push(newId()); if (share && shared.me?.access.create) shared.share(i); return i; }
  function add(l: Level, share = false) { show(newLevelAt(l, share)); }
  $('menu').addEventListener('input', (e) => {
    const { id } = e.target as Element;
    if (id === 'lfind') return (query = (e.target as HTMLInputElement).value), ($('menu').querySelector('.levels')!.innerHTML = levelList(menuNow())), picks && chooseLevels(picks), pictures();
    if (id !== 'lname' || naming !== idOf(open)) return;
    doc.whole.name = (e.target as HTMLInputElement).value.trim() || 'Untitled';
    title(), edited();
  });
  $('menu').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as Element).id === 'lname') e.preventDefault(), named(), menu(); });
  $('menu').addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    openFile(() => file.text());
  });
  async function openFile(read: () => Promise<string | undefined>) {
    try { const text = await read(); if (text !== undefined) add(readLevel(JSON.parse(text)), true); } catch (err) { said = err instanceof SyntaxError ? 'That file is not a level.' : (err as Error).message; }
    menu();
  }
  for (const box of [$('menu'), $('share')]) box.addEventListener('click', async (e) => {
    const s = (e.target as Element).closest<HTMLElement>('[data-step]');
    if (s) return void takeStep(s.dataset.step as Step);
    const b = (e.target as Element).closest<HTMLElement>('button[data-m]');
    if (!b) return;
    const { m, v } = b.dataset, held = holds(e);
    if (box.id === 'menu') {
      if (m === 'open' && (picks || held.add || held.shift)) return chooseLevel(idOf(+v!), held);
      if (m === 'fold' && (held.add || held.shift)) return chooseFolder(v!);
      if (m === 'several') return chooseLevels(picks ? undefined : none());
      if (m === 'every') return chooseAll();
      if (m === 'movepicks') return more.show(b, moveRows(pickedLevels()));
      if (m === 'morepicks') return more.show(b, pickRows());
    }
    if (m === 'more') return more.show(b, levelRows(+v!, b));
    if (m === 'moreepisode') return more.show(b, episodeRows(v!));
    if (m === 'morefolder') return more.show(b, folderRows(v!));
    if (m === 'openmore') return more.show(b, [{ name: 'A level file', run: () => (store.pick ? void openFile(() => store.pick!()) : $('file').click()) }, { name: 'The sample level', run: () => { add(sampleLevel()), menu(); } }]);
    if (m === 'people' || m === 'join') return openPrefs(m === 'join' ? 'mac' : 'people');
    if (m === 'versions') return older();
    if (m === 'file') return toFile();
    if (m === 'lost') said = saveLost(store.lost[+v!]);
    const taken = m === 'undo' && undoing;
    if (naming) named();
    (said = ''), (undoing = undefined);
    if (taken) taken();
    if (m === 'fold') { const key = shutKey(v!, episodesNow().get(v!)?.levels.size === 0); shut.delete(key) || shut.add(key), shutNow(); }
    if (m === 'newfolder') return newFolder();
    if (m === 'open') { if (+v! !== open) show(+v!); if (box.id === 'share') return share(); }
    if (m === 'share' || m === 'sharethis') return shared.share(v ? +v : open), box.id === 'menu' ? menu() : share(), void shared.now();
    if (m === 'shareall') levels.forEach((_, i) => shared.share(i)), void shared.now();
    if (m === 'bring') try { await shared.do('POST', `levels/${v}/away`, { away: false }); } catch (err) { said = (err as Error).message; }
    if (m === 'sizes') sizing = sizing === undefined ? '' : undefined;
    if (m === 'new') { const into = sizing; add(newPainterly(`Level ${levels.length + 1}`, +v!), true), offers.done(idOf(open)), showNew(), setMode('random'); if (into && folderOf(into)) folders.take({ do: 'put', level: idOf(open), folder: into }); else if (into) plan.change('new level', () => ask.putLevel(plan.shelf.now, idOf(open), doc.whole.name, into)); } // an empty level starts with ideas for its land
    if (m === 'game') try { add(await gameLevel(v!), true); } catch (err) { said = (err as Error).message; }
    menu();
  });
  const POPS = { menu: 'lvl', share: 'sharebtn', plays: 'morebtn', views: 'viewbtn', find: 'findbtn' } as const;
  function closePops() { more.close(), named(), (picks = undefined); for (const [id, button] of Object.entries(POPS)) ($(id).hidden = true), $(button).setAttribute('aria-expanded', 'false'); }
  const popped = () => Object.keys(POPS).some((id) => !$(id).hidden);
  function pop(id: keyof typeof POPS, button: string, stays = false) {
    const show = stays || $(id).hidden;
    closePops();
    if (!show) return;
    (said = query = ''), (undoing = sizing = undefined);
    if (id === 'menu') menu(), $('menu').querySelector('[data-now]')?.scrollIntoView({ block: 'nearest' });
    if (id === 'share') share();
    if (id === 'views') views();
    $(id).hidden = false;
    $(button).setAttribute('aria-expanded', 'true');
  }
  $('sharebtn').onclick = () => pop('share', 'sharebtn');
  $('barmore').onclick = () => more.show($('barmore'), leftOut().map((b) => ({ name: b.querySelector('.lab')?.textContent ?? b.getAttribute('aria-label')!, icon: b.querySelector('svg')!.outerHTML, keys: b.dataset.keys && keys.first(b.dataset.keys as Command), off: b.disabled, run: () => b.click() })));
  $('lvl').onclick = () => pop('menu', 'lvl');
  $('prefsbtn').onclick = () => openPrefs();
  $('news').onclick = () => openPrefs('news');
  function openPrefs(page?: PageId) { if (drag) cancel(); typed(), closePops(), settings.show(page); }
  $('viewbtn').onclick = () => pop('views', 'viewbtn');
  $('morebtn').onclick = () => pop('plays', 'morebtn');
  $('settings').onclick = () => { closePops(); if (o.side === 'level') openSide(); else openSide('level'); };

  // ---------- finding things ----------
  let known: Entry[] = [], hits: Entry[] = [];
  function seekOut() { pop('find', 'findbtn'); if ($('find').hidden) return; ($<HTMLInputElement>('query').value = ''), (known = entries(doc.whole.look, indoors())), found(); $('query').focus(); }
  function found() {
    const q = $<HTMLInputElement>('query').value;
    hits = q.trim() ? find(q, known) : SUGGESTED.flatMap((name) => known.find((e) => e.name === name) ?? []);
    const art = ({ to }: Entry) => (to.thing ? `<canvas data-art="thing:${to.thing}"></canvas>` : to.ground ? `<canvas data-art="ground:${to.ground}"></canvas>` : `<svg viewBox="0 0 24 24">${to.mode ? TOOLS.find((t) => t.id === toolOf(to.mode!))!.icon : '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'}</svg>`);
    $('hits').innerHTML = hits.map((e, i) => `<button data-hit="${i}"><i>${art(e)}</i><span>${e.name}</span><small>${e.where}</small></button>`).join('') || '<p>Nothing with that name.</p>';
    $('hits').scrollTop = 0;
    panel.paint($('hits'), o, doc.whole.look);
  }
  function goThere({ to }: Entry) {
    closePops(), typed(), (picked = undefined);
    if (to.editor) return openPrefs(to.editor);
    if (to.share) return pop('share', 'sharebtn');
    if (to.art) return openArt();
    if (to.plan) return openPlan();
    if (to.report) return void report();
    if (to.snap) return snapTo(true);
    if (to.hear) return void (hearing || $('hear').click());
    if (to.checks) return showWay(true);
    if (to.numbers) return void (numbersOn() || $('fps').click());
    if (to.special) return showSpecial(true, true);
    if (to.over) return drawOver(to.over);
    if (to.settings) return (o.settings = to.settings), openSide('level');
    if (to.thing) return inHand(to.thing);
    if (to.ground) (o.ground = to.ground), (o.piece = to.ground === 'path' ? 15 : 0);
    if (to.mode === 'height') o.pull = to.pull ?? true;
    if (to.tab) setTab(to.tab); else setMode(to.mode!);
    document.body.classList.remove('folded');
  }
  $('findbtn').onclick = seekOut;
  $('query').oninput = found;
  $('hits').onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-hit]'); if (b) goThere(hits[+b.dataset.hit!]); };
  $('find').onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], stops = [$('query'), ...$('hits').querySelectorAll('button')];
    if (e.key === 'Enter' && e.target === $('query') && hits[0]) e.preventDefault(), e.stopPropagation(), goThere(hits[0]), view.focus();
    if (step) e.preventDefault(), e.stopPropagation(), stops[Math.max(0, Math.min(stops.length - 1, stops.indexOf(e.target as HTMLElement) + step))].focus();
  };

  $('undo').onclick = () => travel('undo');
  $('redo').onclick = () => travel('redo');

  // ---------- play: the real game, in a frame ----------
  /** `here`: from the middle of the view, or this cell. `scene`: plays that one right away. */
  function play(here: boolean | Cell, scene?: Thing) {
    if (playing) return;
    const keep = picked;
    typed(), finishWork();
    cancel(), closePops(), chip(), quiet();
    picked = keep && doc.level.things.includes(keep) ? keep : undefined;
    refresh();
    const file = writeLevel(doc.whole), { home: h } = doc;
    if (here) {
      const middle = here === true && h ? doc.level.things.find((t) => t.kind === 'mat') : here === true ? cam.pick(doc.level.grid, { x: innerWidth / 2, y: innerHeight / 2 }) : here, start = file.things.find((t) => t.kind === 'start');
      // Inside a building the squad starts in the room, on the doormat. The game goes by that start before the level's own.
      if (h) file.things.find((t) => t.kind === 'cabin' && t.x === h.x && t.y === h.y)!.inside!.things.push({ kind: 'start', ...nearestStand(doc.level, middle ?? floor()) });
      else if (middle && start) Object.assign(start, nearestStand(doc.level, middle));
    }
    setTrial(), start(file, scene ? `&scene=${h ? roomPlace(placeId(h), scene) : placeId(scene)}` : '');
  }
  /** Whether it is art that is tried, in a level of its own. */
  let trying = false;
  function start(file: LevelFile, more = '') {
    draft = file;
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(file));
    const frame = (playing = document.createElement('iframe'));
    frame.id = 'game';
    frame.title = 'The game';
    frame.src = `${import.meta.env.BASE_URL}?map=iso&level=draft${more}`;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopImmediatePropagation(), stop(); }, true);
    };
    $('playbar').before(frame);
    $('playtip').textContent = 'WASD to walk, J to attack, F to use and read on, 1 to 4 to swap';
    $('playbar').hidden = false, ($('tune').hidden = trying), ($('stop').textContent = trying ? 'Back to the library' : 'Back to building');
    document.body.classList.add('playing');
    menusSoon();
  }
  let draft: LevelFile | undefined;
  /** While the game runs, the light, the weather and the sound can be changed as you watch. The draft gets them too, for a restart. */
  function tune(on: boolean) {
    (o.live = doc.outdoors = on), doc.touch();
    document.body.classList.toggle('tuning', on);
    $('tune').setAttribute('aria-pressed', String(on));
    refresh();
    playing?.contentWindow?.focus();
  }
  function tellGame() {
    if (!playing || !draft) return;
    const { light, weather, sound } = doc.whole;
    Object.assign(draft, writeLevel(doc.whole), { things: draft.things }); // the squad may have started somewhere else
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    playing.contentWindow?.postMessage({ light, weather, sound }, location.origin);
  }
  $('tune').onclick = () => tune(!o.live);
  function stop() {
    doc.commit();
    playing?.remove();
    playing = undefined;
    tune(false);
    $('playbar').hidden = true;
    document.body.classList.remove('playing');
    menusSoon();
    view.focus();
    redraw();
    if (trying) (trying = false), setTrial(), artBox.back();
  }
  $('play').onclick = $('here').onclick = () => play(true);
  $('from').onclick = () => play(false);
  $('stop').onclick = stop;

  // ---------- keyboard ----------
  const tool = (id: ToolId) => () => { if (toolsFor(indoors()).some((t) => t.id === id)) pickTool(id); };
  /** Presses a button in the panel, if it is there now. */
  const tap = (selector: string) => { const b = $('side').querySelector<HTMLElement>(selector); b?.click(); return !!b; };
  const resizeBrush = (by: number) => { if (resizing()) sizeTo(sizeBeside(brushNow()!.size, by)); };
  function fillOrNot() { const b = hand(); if (b?.ways.includes('fill')) act('brush-how', howNow(b) === 'fill' ? 'brush' : 'fill'); }
  /** What each shortcut does. False: nothing now, so the browser may use the keys. */
  const DO: Record<Command, () => unknown> = {
    'tool-select': tool('select'), 'tool-land': tool('land'), 'tool-nature': tool('nature'), 'tool-build': tool('build'), 'tool-enemies': tool('enemies'),
    'tool-goals': tool('goals'), 'tool-story': tool('story'), 'tool-effects': tool('effects'), 'tool-erase': tool('erase'),
    ground: () => { typed(), (picked = undefined), setMode('ground'); }, height: () => { if (!indoors()) typed(), (picked = undefined), setMode('height'); },
    smaller: () => resizeBrush(-1), bigger: () => resizeBrush(1), fill: fillOrNot, auto: () => act('auto', ''),
    plant: () => (rounding() && rounds.drawing && !drag ? rounds.close() : trailing() && trailDrawn(o.trail) && !drag ? act('trail-use', '') : random() && o.land.chosen !== undefined ? act('land-use', '') : nature() && o.nature.cells.size ? act('nat-plant', '') : marking() && !drag ? areas.enter() : limiting() && !drag ? limits.close() : sizer.isOpen && !drag ? sizer.make() : false),
    duplicate: () => { if (picks) { const all = pickedLevels(); if (all.length) void copyAll(all); } else if (stepsOn()) stepsAct('twice'); else if (o.group.size) groupAct('group-copy'); else if (picked) tap('[data-act=copy]'); }, turn: flipNow, remove: () => { if (picks) $('menu').querySelector<HTMLElement>('[data-m=morepicks]')!.click(); else if (stepsOn()) stepsAct('drop'); else if (o.group.size) groupAct('group-less'); else if (marking()) areas.less(); else if (limiting()) limits.less() || limits.remove(); else if (rounding() && rounds.drawing) rounds.less(); else removePicked(); },
    copy: () => (copying() && o.copying.area ? copyAct('take', '') : keepCopy(false)), cut: () => keepCopy(true), paste: () => (clip ? hold(clip) : false),
    undo: () => travel('undo'), redo: () => travel('redo'), save: saveAsked, find: seekOut,
    level: () => $('settings').click(), checks: () => $('checks').click(), play: () => play(true), start: () => play(false),
    'zoom-in': () => zoom(1), 'zoom-out': () => zoom(-1), fit, map: () => $('mapbtn').click(), special: () => $('specialbtn').click(), grid: () => $('grid').click(), snap: () => $('snap').click(), light: () => $('dusk').click(), hear: () => $('hear').click(), numbers: () => $('fps').click(), settings: () => openPrefs(),
  };
  addEventListener('keydown', (e) => {
    if (reports.open) return;
    if (playing) return void (e.key === 'Escape' && stop());
    if (settings.open || projectBox.open || plan.isOpen) return;
    if (artBox.open) { const name = pressed(e); if (artBox.key(e, name ? whose(name, keys.changes) : undefined)) e.preventDefault(); return; }
    if ((e.target as Element).matches?.('input, textarea, select') && !((e.target as Element).matches('[type=range]') && !/^(Arrow|Page|Home|End|Esc)/.test(e.key))) return void (e.key === 'Escape' && ((e.target as HTMLElement).blur(), closePops())); // a slider only wants the keys that move it
    const name = pressed(e), does = name && whose(name, keys.changes);
    if (does) {
      if (name === 'Enter' && (e.target as Element).matches?.('button, summary')) return; // it presses that button
      if (DO[does]() !== false) e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && !drag && (picks || (stepsOn() && !popped()))) return e.preventDefault(), picks ? chooseLevels(undefined) : stepsAct('done');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && !drag && (!$('menu').hidden || stepsOn())) return e.preventDefault(), $('menu').hidden ? stepsAct('every') : chooseAll();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && o.mode === 'select' && !o.side && !drag) return e.preventDefault(), gather(seen());
    if (e.metaKey || e.ctrlKey) return;
    // These always do the same, so there is a way out and a way round whatever was chosen.
    const move = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (e.code === 'Space') { if ((e.target as Element).matches?.('button')) return; e.preventDefault(); space = true; view.style.cursor = 'grab'; }
    else if (move && !drag && o.group.size) {
      const all = asMoved(o.group), k = (all.every(({ was }) => isLoose(was.kind)) ? 1 : TILE) * (e.shiftKey ? 5 : 1), [x, y] = [-move[0] * k, -move[1] * k];
      e.preventDefault(), doc.edit((l) => { const why = moveGroup(l, all, { x: x + y, y: y - x }); if (why) $('hint').textContent = `They can't go further. ${why}.`; }), refresh();
    }
    else if (move && picked && isLoose(picked.kind)) { const k = e.shiftKey ? 5 : 1; e.preventDefault(), act('nudge', `${-move[0] * k},${-move[1] * k}`); }
    else if (move) e.preventDefault(), arrows.has(e.key) || (arrows.set(e.key, move), (glides ||= performance.now()));
    else if (e.key !== 'Escape') return;
    else if (!drag && popped()) closePops();
    else if (!drag && o.side) o.side === 'checks' ? showWay(false) : sizer.isOpen ? sizer.cancel() : openSide();
    else if (copying() && !drag) hold(undefined);
    else if (o.group.size && !drag) gather([]);
    else if (rounding() && rounds.escape()) drag = undefined;
    else if (trailing() && !drag && (o.trail.open || trailDrawn(o.trail))) letTrailGo(o.trail), refresh();
    else if (random() && !drag && o.land.chosen !== undefined) (o.land.chosen = undefined), refresh();
    else if (random() && !drag && o.land.cells.size) letLandGo(o.land), refresh();
    else if (nature() && o.nature.cells.size && !drag) letGo(o.nature), refresh();
    else if ((marking() && areas.escape()) || (limiting() && limits.escape())) drag = undefined;
    else closePops(), o.aim ? endAim() : (drag && cancel(), (picked = undefined), (planting = undefined), takeUp(false)), refresh();
  });
  // ---------- the menus of the Mac app ----------
  const bar = window.desktop?.menu, inWords = () => !!document.activeElement?.matches('input:not([type=range], [type=checkbox]), textarea');
  let menusTimer = 0, menusWere = '';
  /** The menus follow what is done here: ticks, keys, the levels, and what is grey. */
  function menusSoon() { if (bar && !menusTimer) menusTimer = setTimeout(() => { menusTimer = 0; menusNow(); }, 100); }
  function menusNow() {
    const list = appMenu({
      changes: keys.changes, front: reports.open ? 'window' : playing ? 'game' : settings.open || projectBox.open ? 'window' : artBox.open ? 'library' : plan.isOpen ? 'plan' : 'level',
      levels: levels.map((l) => l.name), open, tool: toolOf(o.mode), tools: toolsFor(indoors()).map((t) => ({ id: t.id, name: nameIn(t.id, indoors()) })), indoors: indoors(), frozen: doc.frozen, joinable, shared: shared.signedIn && !!tags[open],
      map: mapped, special: special.on, grid, light: painterly() ? !plain : dusk, hear: hearing, numbers: numbersOn(), snap: snaps, over, views: Object.entries(VIEWS) as [CheckView, string][],
    }), text = JSON.stringify(list);
    if (text !== menusWere) (menusWere = text), bar!.show(list).catch((e: Error) => console.error('The menus could not be shown:', e));
  }
  /** What only the menus have. The rest are shortcuts too. */
  const MENU: Record<string, () => unknown> = {
    new: () => { pop('menu', 'lvl', true), (sizing = ''), menu(); }, rename: () => { pop('menu', 'lvl', true), (naming = idOf(open)), menu(); },
    'open-file': async () => { await openFile(() => store.pick!()); const why = said; if (why) pop('menu', 'lvl', true), (said = why), menu(); },
    'copy-level': () => copyLevel(), 'copy-file': () => toFile(), share: () => pop('share', 'sharebtn', true), older: () => older(), library: () => openArt(), plan: openPlan, keys: () => openPrefs('keys'), news: () => openPrefs('news'), report,
  };
  function fromMenu(id: string) {
    const c = COMMANDS.find((k) => k === id), [what, v] = id.split(':');
    menusSoon();
    if (reports.open) return;
    if (playing) return id === 'stop' ? stop() : id === 'report' ? report() : id === 'save' && saveAsked();
    if ((c === 'undo' || c === 'redo') && inWords() && !(artBox.open && document.activeElement!.id !== 'artquery')) return void bar!.edit(c);
    if (settings.open || projectBox.open) return;
    if (plan.isOpen) return (c === 'undo' || c === 'redo' || c === 'find') && plan.do(c);
    if (artBox.open) return c && artBox.key(new KeyboardEvent('keydown', { metaKey: true }), c);
    if (inWords()) (document.activeElement as HTMLElement).blur(); // what was typed counts first
    if (drag) return;
    if (c) return c === 'find' && !$('find').hidden ? undefined : DO[c]();
    if (what === 'open') return levels[+v] && +v !== open && (closePops(), typed(), show(+v));
    if (what === 'over') return drawOver(v === over ? undefined : (v as CheckView));
    typed(), MENU[id]?.();
  }
  if (bar) {
    bar.onPick(fromMenu);
    for (const what of ['click', 'keyup', 'pointerup', 'input', 'focusin']) addEventListener(what, menusSoon, true);
    // Cut, Copy and Paste are the Mac's own, for words. With no words about they are for what is chosen in the level.
    const words = (e: Event) => inWords() || !(e.target === document || e.target === document.body); // or a mouse that marks words
    document.addEventListener('selectstart', (e) => { if (words(e)) return; e.preventDefault(); if (!playing && !reports.open && !settings.open && !projectBox.open && !artBox.open && !plan.isOpen && !drag) typed(), setMode('select'), gather(seen()); });
    for (const what of ['copy', 'cut', 'paste'] as const) {
      document.addEventListener(`before${what}`, (e) => { if (!inWords()) e.preventDefault(); }); // or the menu thinks there is nothing to copy
      document.addEventListener(what, (e) => { if (!inWords() && getSelection()?.isCollapsed !== false) e.preventDefault(), fromMenu(what); });
    }
  }

  /** The arrow keys that are held, and the way each goes. The view glides along in every frame, instead of jumping as often as a key repeats. */
  const arrows = new Map<string, number[]>();
  let glides = 0, glided = 0; // when it began, and the last step of it
  function onward(now: number) {
    if (!arrows.size) return void (glided = glides = 0);
    const ms = glided ? Math.min(50, now - glided) : 16, far = glide(now - glides, innerWidth) * ms, [x, y] = [...arrows.values()].reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
    (glided = now), cam.pan(x * far, y * far), cam.keepIn(doc.level.grid), redraw();
  }
  addEventListener('keyup', (e) => { arrows.delete(e.key); if (e.key === 'Meta') arrows.clear(); if (e.code === 'Space') (space = false), (view.style.cursor = ''); });
  addEventListener('blur', () => { arrows.clear(), (space = choosing = false), (view.style.cursor = ''), redraw(); });
  // A clicked button hands the keyboard back to the level, so Space and the shortcuts keep working. The library's
  // pictures keep it, for the arrow keys.
  document.addEventListener('click', (e) => { const b = document.activeElement; if (e.detail && b instanceof HTMLButtonElement && !b.closest('.artlist, #gameplan')) b.blur(); });

  // ---------- go ----------
  function frame(now: number) {
    requestAnimationFrame(frame); // first, so that something that can't be drawn once doesn't stop the editor for good
    const tick = calm.matches && !o.watching ? 0 : Math.floor(now / (o.watching ? 33 : painterly() && !isFar && sky.now.wind.windRush > 1 ? 50 : 100)); // a storm looks jerky at ten pictures a second
    if (o.watching && tick !== last) $('hint').textContent = clockText(hourNow(now)!);
    onward(now);
    if (drag?.kind === 'edges' && sizer.push(now, mouse)) chip();
    const covered = playing || artBox.open || plan.isOpen;
    hearLevel(now, !!covered);
    if (!covered) turnWeather(now);
    if (!covered && (dirty || tick !== last || now < landing + 50)) (dirty = false), (last = tick), render(now);
    // Rain falls on every frame, on a canvas of its own: the level behind it only moves on with the clock.
    if (!covered) weather.draw(view, cam.dpr, painterly() && !calm.matches && sky.now.wind.windRush > 1 ? doc.level.grid : undefined, falls * (1 + (painterly() && sky.now.fury ? 2 * sky.now.fury : 0)), snowsHere, sky.now.wind, cam.origin, cam.scale, calm.matches ? 0 : now / 1000);
  }
  title();
  history();
  nameKeys();
  startTips();
  keepFitting();
  resize();
  setMode('select');
  lookOver();
  showMap(localStorage.getItem(MAP_KEY) !== 'off');
  shows('specialbtn', special.on);
  startNumbers(numbersShown), numbersShown();
  $('loading').remove();
  requestAnimationFrame(frame);
  menusSoon();
  // The Mac app: an update waits here until it suits, or until the app is opened again.
  const fresh = $<HTMLButtonElement>('update');
  void news.start();
  const offer = offerUpdate($('offer'), () => fresh.click());
  void window.desktop?.onUpdate?.((now) => {
    const { ready, newApp } = now;
    offer(now);
    fresh.hidden = !ready && !newApp;
    fresh.querySelector('span')!.textContent = ready ? 'Update' : 'Get the new app';
    if (!fresh.hidden) newer = { text: ready ? 'A new version is here. Your work is kept' : 'The next version needs a new app', act: ready ? 'Update' : 'Get the new app' };
    if (settings.showing('news')) news.draw();
    fresh.title = ready ? 'A new version is here. Your work is kept.' : 'The next version needs a new app.';
  });
  fresh.onclick = () => { finishWork(true), saveNow(); if (!unsaved) void window.desktop!.update!(); };
  // editor.html?level=<name> opens a level the game has. Once it is among the levels here, that one opens, changes and all.
  const asked = new URLSearchParams(location.search).get('level'), mine = levels.findIndex((l) => slug(l.name) === asked);
  if (mine >= 0) { if (mine !== open) show(mine); } else if (asked) void gameLevel(asked).then(add, console.error);
  // Drawn at once: a covered window gets no animation frames, and the app would take that for an editor that never started.
  render(performance.now());
  void window.desktop?.started?.();
  holdOff();
  void startSharing().catch((e: Error) => console.error('The shared project could not start:', e));
  void library.start().catch((e: Error) => console.error('The art library could not start:', e));
  if (import.meta.env.DEV) Object.assign(window, { editor: { doc, cam, options: o } }); // for poking at it from the console
}

useMine().then(loadArt).then(run).catch((e: Error) => {
  console.error(e);
  $('loading').textContent = `The editor could not open. ${e.message}`;
});
