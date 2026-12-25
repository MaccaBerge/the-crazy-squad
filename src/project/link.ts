// How the editor reaches the shared project (server/). In the Mac app, the app holds the key and does the talking
// (desktop/project.mjs). In the dev server, the page talks to `npm run service` itself, to try things out.

export type Answer = { status: number; body: any } | { offline: true };
export interface Link {
  /** `ready`: there is a shared project to join. `signedIn`: this Mac has a key to it. */
  state(): Promise<{ ready: boolean; signedIn: boolean }>;
  ask(method: string, path: string, body?: object): Promise<Answer>;
  join(code: string): Promise<Answer>;
  /** Signs in as the admin, with the GitHub sign-in the app has. */
  admin(): Promise<Answer>;
  leave(): Promise<void>;
  /** Where invite links lead. */
  address(): Promise<string>;
  /** An invite link was opened. Also called for one that came before the editor was up. */
  onInvite(show: (code: string) => void): void;
}

/** What the service said no to. `status` 0: it could not be reached. */
export class Refused extends Error { constructor(readonly status: number, message: string, /** Only because someone else has the level open. */ readonly held = false) { super(message); } }

export async function asked<T>(answer: Promise<Answer>): Promise<T> {
  const a = await answer;
  if ('offline' in a) throw new Refused(0, 'The shared project can\'t be reached. Check that you are online.');
  if (a.status >= 400) throw new Refused(a.status, a.body?.error ?? 'The shared project had a problem.', a.body?.held === true);
  return a.body as T;
}

const KEY = 'crazy-squad/project-key';
/** Dev server only: vite.config.ts passes /__project on to the service on this computer. */
export const devLink: Link = {
  async state() { const a = await send('GET', 'people'); return { ready: 'status' in a && a.status < 500, signedIn: !!localStorage.getItem(KEY) }; },
  ask: (method, path, body) => send(method, path, body),
  join: (code) => enter('join', { code, mac: 'Dev browser' }),
  admin: () => enter('admin', { token: 'admin-token-for-trying-out', mac: 'Dev browser' }),
  async leave() { await send('POST', 'leave', {}), localStorage.removeItem(KEY); },
  address: async () => `${location.origin}/__project`,
  onInvite: (show) => { const code = new URLSearchParams(location.search).get('invite'); if (code) show(code); },
};
async function send(method: string, path: string, body?: object): Promise<Answer> {
  const key = localStorage.getItem(KEY);
  try { const res = await fetch(`/__project/${path}`, { method, headers: key ? { Authorization: `Bearer ${key}` } : {}, body: body && JSON.stringify(body) }); return res.status === 502 || !res.headers.get('Content-Type')?.includes('json') ? { offline: true } : { status: res.status, body: await res.json() }; } catch { return { offline: true }; }
}
async function enter(path: string, body: object): Promise<Answer> {
  const a = await send('POST', path, body);
  if ('status' in a && a.status === 200) localStorage.setItem(KEY, a.body.key), delete a.body.key;
  return a;
}
