// Hearing a piece of music or a sound while building. Fetched and decoded by hand: the Mac app's own address
// (squad://) can't feed an <audio> element.

import { LOOP_FILES, MUSIC_FILES } from '../audio/sound';
import type { Listening } from './soundPanel';

export async function fetched(audio: AudioContext, url?: string): Promise<AudioBuffer> {
  const r = await fetch(url!);
  if (!r.ok) throw new Error(`No sound at ${url}`);
  return audio.decodeAudioData(await r.arrayBuffer());
}
let ctx: AudioContext | undefined, playing: AudioBufferSourceNode | undefined, turn = 0;

export function hush() {
  turn++; // also what is still being fetched
  playing?.stop();
  playing = undefined;
}

/** Plays it round and round until `hush`. Call it from a click, or the browser stays silent. Throws if it can't be fetched. */
export async function listen(what: Listening) {
  hush();
  const mine = turn, [kind, name] = what.split(':'), url = (kind === 'music' ? MUSIC_FILES : LOOP_FILES)[name], audio = (ctx ??= new AudioContext());
  void audio.resume();
  const data = await fetched(audio, url);
  if (mine !== turn) return;
  playing = new AudioBufferSourceNode(audio, { buffer: data, loop: true });
  playing.connect(new GainNode(audio, { gain: 0.5 })).connect(audio.destination);
  playing.start();
}
