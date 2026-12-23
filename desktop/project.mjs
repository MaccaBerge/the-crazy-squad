// The Mac app's way to the shared project (server/): holds this Mac's key and adds it to what the page asks. The page never
// sees the key, and can't choose where it is sent. No Electron, so it is tested.

const PATH = /^[a-z]+(?:\/[\w-]+){0,3}$/, CODE = /^[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}$/;

/** The code in an invite link, crazysquad://join/<code>. Anything may open such a link, so anything else is nothing. */
export function inviteIn(url) {
  const code = String(url).match(/^crazysquad:\/\/join\/([^/?#]+)\/?$/i)?.[1].toUpperCase();
  return code && CODE.test(code) ? code : undefined;
}
const safe = (address) => { try { const u = new URL(address); return u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost') ? u.origin : undefined; } catch { return undefined; } };

/** `store`: { get(), set(text or undefined) }. `address()`: where the project is, if there is one. `token()`: the GitHub key. `mac`: this Mac's name. */
export function project({ store, fetch, address, token, mac }) {
  const where = () => safe(address());
  /** The key is good at one address only. After a move, this Mac signs in again. */
  const key = async () => { try { const k = JSON.parse(await store.get() ?? 'null'); return k && k.at === where() ? k.key : undefined; } catch { return undefined; } };

  async function send(method, path, body, k) {
    const at = where();
    if (!at) return { offline: true };
    let r;
    try {
      r = await fetch(`${at}/${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(20_000), headers: { ...(k ? { Authorization: `Bearer ${k}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const answer = await r.json(); // a hotel's sign-in page is no answer
      return { status: r.status, body: answer };
    } catch { return { offline: true }; }
  }
  async function enter(path, body) {
    const a = await send('POST', path, { ...body, mac });
    if (a.status !== 200) return a;
    const { key: fresh, ...rest } = a.body;
    await store.set(JSON.stringify({ at: where(), key: fresh }));
    return { status: 200, body: rest };
  }

  return {
    state: async () => ({ ready: !!where(), signedIn: !!await key() }),
    async ask(method, path, body) {
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method) || !PATH.test(path) || /^(join|admin)\b/.test(path)) throw new Error('Not allowed.');
      const k = await key(), a = k ? await send(method, path, method === 'POST' || method === 'PUT' ? body ?? {} : undefined, k) : { status: 401, body: { error: 'This Mac is not signed in to the shared project.' } };
      if (a.status === 401) await store.set(undefined);
      return a;
    },
    join: (code) => enter('join', { code: String(code) }),
    admin: async () => enter('admin', { token: await token() }),
    /** Offline, the key is forgotten here, and the admin can sign this Mac out. */
    async leave() { const k = await key(); if (k) await send('POST', 'leave', {}, k); await store.set(undefined); },
    address: async () => where() ?? '',
  };
}
