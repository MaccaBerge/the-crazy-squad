// The Sound tool's options: the level's music, the sounds nature makes by itself, and sounds to place. And the settings of
// one placed sound, when one is picked.

import { isTrack, LOOPS, loopOf, PLACED_SOUNDS, readVoice, SOUND_KINDS, TRACKS, VOICE_RANGES, writeVoice, type Loop, type SoundKind, type Track, type Voice } from '../world/levelSound';
import type { Level, Thing } from '../world/levelFile';
import type { LevelDoc } from './document';
import type { Options } from './panel';
import { CATALOGUE } from './tools';
import { card, slider, toggle } from './widgets';

const MUSIC: Record<Track, [name: string, about: string]> = {
  valley: ['Quiet valley', 'Guitar and flute, for a calm day.'],
  woods: ['Deep woods', 'Slow and a little strange.'],
  night: ['Night watch', 'A music box in the dark.'],
  snow: ['First snow', 'Cold, bright bells.'],
  sneak: ['On tiptoe', 'Short strings, for sneaking past.'],
  hunt: ['The hunt', 'Drums and strings, for a fight.'],
};
const PLAY = '<path d="M8 5v14l11-7z"/>', STOP = '<path d="M7 7h10v10H7z"/>';
/** What can be listened to in the editor: `music:<track>` or `loop:<loop>`. */
export type Listening = `music:${Track}` | `loop:${Loop}`;
export function isListening(v: string): v is Listening { const [kind, name] = v.split(':'); return kind === 'music' ? isTrack(name) : kind === 'loop' && (LOOPS as readonly string[]).includes(name); }

export function soundPanel(o: Options, { sound, things, room }: Level): string {
  const place = `<h3>Place a sound</h3><div class="grid">${SOUND_KINDS.map((k) => card('thing', k, CATALOGUE[k].name, k === o.thing)).join('')}</div>`;
  if (room) return `<section>${place}<p>Rain, wind and birds are faint in here, and fireplaces are heard by themselves. The music is the level's.</p></section>`;
  const row = (v: Track | 'none', name: string) => {
    const on = o.hears === `music:${v}`, label = `${on ? 'Stop' : 'Listen to'} ${name}`;
    return `<div class="tune"><button class="lv" data-act="music" data-v="${v}" aria-pressed="${v === sound.music}">${name}</button>${v === 'none' || o.live ? '' : `<button class="tiny" data-act="listen" data-v="music:${v}" aria-pressed="${on}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24">${on ? STOP : PLAY}</svg></button>`}</div>`;
  };
  const n = things.filter((t) => t.kind.startsWith('sound-')).length;
  return `<section><h2>Music</h2>${row('none', 'No music')}${TRACKS.map((t) => row(t, MUSIC[t][0])).join('')}
      <p>${sound.music === 'none' ? 'The level plays without music.' : MUSIC[sound.music][1]}</p></section>
    <section>${toggle('nature', 'Nature sounds', sound.nature)}<p>${sound.nature ? 'Water, campfires, wind and rain are heard by themselves. Birds sing by day and crickets at night.' : 'Only the sounds you place are heard.'}</p></section>`
    + (o.live ? '' : `<section>${place}
      <p>${n ? 'The ring shows how far it is heard. Click a sound in the level to change it.' : 'For more than nature brings by itself. The marker isn\'t seen in the game.'}</p></section>`);
}

/** One sound, picked in the level. */
export function soundThing(o: Options, t: Thing): string {
  const kind = t.kind as SoundKind, v = readVoice(kind, t.voice), key = `loop:${loopOf(kind)}`, on = o.hears === key;
  return `<section><div class="bar"><h2>${CATALOGUE[kind].name}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
      <button class="wide" data-act="listen" data-v="${key}" aria-pressed="${on}">${on ? 'Stop' : 'Listen'}</button></section>
    <section>${slider('reach', 'Heard from', v.reach, VOICE_RANGES.reach, 'tiles', 1)}${slider('loud', 'Loudness', v.loud, VOICE_RANGES.loud, 'share')}
      <p>It gets louder as the squad comes closer.</p>${writeVoice(kind, v) ? '<button class="wide" data-act="usual">Back to normal</button>' : ''}</section>
    <section><div class="row"><button class="wide" data-act="copy">Copy</button><button class="wide" data-act="remove">Remove</button></div></section>`;
}

/** A click in the panel, about the whole level. */
export function soundAct(doc: LevelDoc, what: string, v: string) {
  if (what === 'music' && (v === 'none' || isTrack(v))) doc.edit((l) => { l.sound.music = v; });
  if (what === 'nature') doc.edit((l) => { l.sound.nature = !l.sound.nature; });
}
/** A click or a drag in the settings of one sound. A slider being dragged stays one undo: main.ts commits when it is let go. */
export function voiceAct(doc: LevelDoc, t: Thing, what: string, v: string) {
  const kind = t.kind as SoundKind, set = (change: Partial<Voice>) => {
    const voice = writeVoice(kind, { ...readVoice(kind, t.voice), ...change });
    if (voice) t.voice = voice;
    else delete t.voice;
  };
  if (what === 'reach' || what === 'loud') doc.begin(), set({ [what]: +v });
  if (what === 'usual') doc.edit(() => set({ reach: PLACED_SOUNDS[kind], loud: 100 }));
}

/** The marker of a sound, which the game doesn't show: its sign on a pin. */
export function paintSound(kind: SoundKind): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true })!;
  (c.width = 19), (c.height = 24);
  const r = (colour: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  const [back, sign, rows] = SIGNS[kind];
  r('#241520', 1, 0, 17, 15), r('#241520', 0, 1, 19, 13), r(back, 1, 1, 17, 13);
  r('#241520', 8, 15, 4, 9), r(back, 9, 14, 2, 9);
  rows.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === '#') r(sign, x + 4, y + 3, 1, 1); }));
  return c;
}
const SIGNS: Record<SoundKind, [back: string, sign: string, rows: string[]]> = {
  'sound-river': ['#2f6f94', '#d8f3ff', ['', '.##...##...', '#..#.#..#.#', '....#....#.', '.##...##...', '#..#.#..#.#', '....#....#.']],
  'sound-falls': ['#3f86a8', '#ffffff', ['.#..#..#...', '.#..#..#.#.', '.#.....#.#.', '.#..#..#.#.', '....#....#.', '.#..#..#.#.', '...........', '###.###.###', '..###.###..']],
  'sound-wind': ['#6d7f86', '#f4f7f2', ['.....##....', '.......#...', '#######....', '...........', '##########.', '..........#', '#####...##.', '.....#.....', '...##......']],
  'sound-fire': ['#8e3a2c', '#ffd75e', ['.....#.....', '....##.....', '....###....', '..#.####...', '..#######..', '..#######..', '..###.###..', '...#...#...']],
  'sound-birds': ['#4d7a3f', '#fff3c9', ['...........', '......###..', '.....##.##.', '#...######.', '###.#####..', '.########..', '..######...', '....#.#....']],
  'sound-crickets': ['#3b3f6b', '#c9f08a', ['.#.....#...', '..#...#....', '...#.#.....', '..#####.##.', '.##########', '.#######.#.', '..#.#.#..#.', '.#..#..#..#']],
};
