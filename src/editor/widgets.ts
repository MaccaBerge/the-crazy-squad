// The building blocks every tool's options are made of. Each click reports `data-act` and `data-v` to main.ts.

export const seg = (name: string, value: unknown, options: [unknown, string][], label = name) =>
  `<div class="seg" role="group" aria-label="${label}">${options.map(([v, text]) => `<button data-act="${name}" data-v="${v}" aria-pressed="${v === value}">${text}</button>`).join('')}</div>`;

/** A picture button. `Panel.draw` paints its canvas from `act:v`. */
export const card = (act: string, v: string | number, label: string, on: boolean, title = '') =>
  `<button class="pic" data-act="${act}" data-v="${v}" aria-pressed="${on}"${title ? ` title="${title}" aria-label="${title}"` : ''}><canvas data-art="${act}:${v}"></canvas>${label}</button>`;

export const toggle = (act: string, label: string, on: boolean) =>
  `<button class="switch" data-act="${act}" role="switch" aria-checked="${on}">${label}<b></b></button>`;
