// The building blocks every tool's options are made of. Each click reports `data-act` and `data-v` to main.ts.

import { clockText } from '../world/lighting';
import { sizeText } from './brushSize';

export const seg = (name: string, value: unknown, options: [unknown, string][], label = name) =>
  `<div class="seg" role="group" aria-label="${label}">${options.map(([v, text]) => `<button data-act="${name}" data-v="${v}" aria-pressed="${v === value}">${text}</button>`).join('')}</div>`;

/** A picture button. `Panel.draw` paints its canvas from `act:v`. */
export const card = (act: string, v: string | number, label: string, on: boolean, title = '', small = '') =>
  `<button class="pic" data-act="${act}" data-v="${v}" aria-pressed="${on}"${title ? ` title="${title}" aria-label="${title}"` : ''}><canvas data-art="${act}:${v}"></canvas>${label}${small && `<small>${small}</small>`}</button>`;

export const toggle = (act: string, label: string, on: boolean) =>
  `<button class="switch" data-act="${act}" role="switch" aria-checked="${on}">${label}<b></b></button>`;

/** What a slider's number reads as. */
const READS = {
  clock: clockText,
  share: (n: number) => `${n}%`,
  tone: (n: number) => (n > 0 ? `+${n}` : `${n}`),
  tiles: (n: number) => (n === 1 ? '1 tile' : `${n} tiles`),
  steps: (n: number) => (n === 1 ? '1 step' : `${n} steps`),
  height: (n: number) => (n ? `${n} up` : 'Lowest'),
  seconds: (n: number) => `${n} s`,
  minutes: (n: number) => `${n} min`,
  blows: (n: number) => (n === 1 ? '1 blow' : `${n} blows`),
  brush: sizeText,
  part: (n: number) => (n >= 100 ? 'All' : `${n}%`),
  loose: (n: number) => (n > 8 ? 'All' : n === 1 ? '1 tile' : `${n} tiles`),
  turn: (n: number) => `${n}°`,
  round: (n: number) => `${n}°`,
  px: (n: number) => `${(n / 16).toFixed(1)} tiles`,
};
/** A named slider. While it is dragged only its number changes, so it stays in the hand (`moved`). */
export const slider = (act: string, label: string, value: number, [min, max]: readonly [number, number], reads: keyof typeof READS, step = 5, bare = false) =>
  `<label class="slide${bare ? '' : ' named'}">${bare ? '' : `<span>${label}</span>`}<input id="${act}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-act="${act}" data-reads="${reads}" aria-label="${label}" aria-valuetext="${READS[reads](value)}"><output>${READS[reads](value)}</output></label>`;
export function moved(input: HTMLInputElement) {
  const text = READS[input.dataset.reads as keyof typeof READS](+input.value);
  input.nextElementSibling!.textContent = text;
  input.setAttribute('aria-valuetext', text);
}

export const tabs = (name: string, value: string, options: [string, string][]) =>
  `<div class="tabs" role="tablist">${options.map(([v, text]) => `<button role="tab" data-act="${name}" data-v="${v}" aria-selected="${v === value}">${text}</button>`).join('')}</div>`;

/** The panels are drawn again with every click, so what is folded out is kept here. */
const unfolded = new Set<string>();
/** What isn't needed every time, folded away. */
export const fold = (id: string, title: string, inside: string) => (inside.trim() ? `<details data-fold="${id}"${unfolded.has(id) ? ' open' : ''}><summary>${title}</summary><div>${inside}</div></details>` : '');
export const folded = (d: HTMLDetailsElement) => { if (d.open) unfolded.add(d.dataset.fold!); else unfolded.delete(d.dataset.fold!); };

const ACTS = {
  flip: ['Flip', '<path d="M12 4v16M9 7 4 17h5zM15 7l5 10h-5z"/>'], turn: ['Turn', '<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>'], 'flora-next': ['Another look', '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 5v4h-4M20 12a8 8 0 0 1-14 5l-2-2M4 19v-4h4"/>'],
  copy: ['Duplicate', '<path d="M8 8h12v12H8zM4 16V4h12"/>'], remove: ['Remove', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'],
} as const;
/** What can be done with whatever is picked: the same row, in the same order, on every panel. */
export const acts = (...list: (keyof typeof ACTS | false)[]) => { const on = list.filter((k) => k !== false); return on.length ? `<div class="acts">${on.map((k) => `<button data-act="${k}"><svg viewBox="0 0 24 24">${ACTS[k][1]}</svg>${ACTS[k][0]}</button>`).join('')}</div>` : ''; };

/** The title of a panel that can be closed. */
export const heading = (title: string) => `<div class="bar"><h2>${title}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
