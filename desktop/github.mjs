// Sends approved art to GitHub: signs in with a code typed in the browser, and puts the art in a pull request. It can do
// nothing else there: the page gives it assets, never paths or addresses. No Electron, so it is tested.
// How it signs in: docs.github.com, "Using the device flow to generate a user access token".

export const REPO = 'MaccaBerge/the-crazy-squad';
const SITE = 'https://github.com', API = `https://api.github.com/repos/${REPO}`, SHELF = 'public/assets/library';
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, MOST = 300, SOON = 5 * 60_000;
export const CODE_PAGE = `${SITE}/login/device`;

/** `store`: { get(), set(text or undefined) }, both may take time: where the key is kept. `fetch`, `now` and `sleep` are Electron's, or a test's. */
export function github({ store, fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let turn = 0, refreshing;
  const read = async () => { try { return JSON.parse(await store.get() ?? 'null') ?? undefined; } catch { return undefined; } };
  const signedOut = async () => { await store.set(undefined); return new Error('GitHub has signed you out. Connect again.'); };

  async function form(path, fields) {
    const r = await fetch(`${SITE}${path}`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
    if (!r.ok) throw new Error(r.status === 404 ? 'GitHub does not know this app.' : `GitHub did not answer as it should (${r.status}).`);
    return r.json();
  }
  const keep = async (client, a, who) => {
    const key = { client, token: a.access_token, until: a.expires_in ? now() + a.expires_in * 1000 : undefined, refresh: a.refresh_token, who };
    await store.set(JSON.stringify(key));
    return key;
  };

  /** A key that works now. One that is about to run out is changed for a new one, once, however many ask. */
  async function key() {
    const k = await read();
    if (!k) throw new Error('Connect to GitHub first.');
    if (!k.until || k.until - now() > SOON) return k;
    if (!k.refresh) throw await signedOut();
    return refreshing ??= form('/login/oauth/access_token', { client_id: k.client, grant_type: 'refresh_token', refresh_token: k.refresh })
      .then(async (a) => { if (!a.access_token) throw await signedOut(); return keep(k.client, a, k.who); }).finally(() => { refreshing = undefined; });
  }
  async function call(path, { method = 'GET', body, missing } = {}) {
    const { token } = await key();
    const r = await fetch(path.startsWith('https:') ? path : API + path, { method, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (r.status === 404 && missing) return undefined;
    if (r.status === 401) throw await signedOut();
    if (r.status === 403 || r.status === 404) throw new Error('GitHub did not let the app in. Check that it is installed on the-crazy-squad, with "Read and write" for Contents and Pull requests.');
    if (!r.ok) throw new Error(`GitHub said no (${r.status}): ${(await r.json().catch(() => ({}))).message ?? 'without a reason'}`);
    return r.status === 204 ? undefined : r.json();
  }

  return {
    /** Who is signed in, or undefined. */
    who: async () => (await read())?.who,
    /** The key itself, renewed if it is about to run out. For main.mjs only: never give it to the page. */
    token: async () => (await key()).token,
    /** Starts signing in. Returns the code to type, and `done`: the name, or undefined when another try took over. */
    async connect(client) {
      if (!/^[\w.]{10,40}$/.test(client)) throw new Error('The app is not registered on GitHub yet.');
      const mine = ++turn, d = await form('/login/device/code', { client_id: client });
      if (!d.device_code) throw new Error(d.error === 'device_flow_disabled' ? 'Turn on "Enable Device Flow" for the app on GitHub.' : 'GitHub gave no code.');
      const wait = async () => {
        const end = now() + d.expires_in * 1000;
        let every = d.interval ?? 5;
        while (now() < end) {
          await sleep(every * 1000);
          if (mine !== turn) return;
          let a;
          try { a = await form('/login/oauth/access_token', { client_id: client, device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }); } catch { continue; } // offline for a moment
          if (mine !== turn) return;
          if (a.access_token) {
            const r = await fetch('https://api.github.com/user', { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${a.access_token}` } }), { login } = r.ok ? await r.json() : {};
            if (!login) throw new Error('GitHub did not say who you are. Try again.');
            return (await keep(client, a, login)).who;
          }
          if (a.error === 'slow_down') every = Math.max(a.interval ?? 0, every + 5);
          else if (a.error === 'access_denied') throw new Error('It was turned down on GitHub.');
          else if (a.error !== 'authorization_pending') break;
        }
        throw new Error('The code ran out. Try again.');
      };
      return { code: String(d.user_code), done: wait() };
    },
    cancel() { turn++; },
    /** Forgets the key here. The app stays allowed on GitHub until it is removed there too. */
    async disconnect() { turn++; await store.set(undefined); },

    /** Puts assets in a pull request: a new one, or the one that is open already. `assets`: [{ id, name, text, png }]. */
    async send(assets) {
      if (!Array.isArray(assets) || !assets.length || assets.length > MOST) throw new Error(`Send between 1 and ${MOST} at a time.`);
      for (const a of assets) if (!ID.test(a.id) || a.id.length > 48 || JSON.parse(a.text).id !== a.id) throw new Error('One of them has an id that can\'t be used.');
      const { who } = await key(), branch = `art/${who.toLowerCase()}`, owner = REPO.split('/')[0];
      const [open] = await call(`/pulls?state=open&base=main&head=${owner}:${encodeURIComponent(branch)}`);
      // The branch is only ever this app's. Once its pull request is closed, the next one starts from main again.
      const head = open ? open.head.sha : (await call('/git/ref/heads/main')).object.sha, all = (await call(`/git/trees/${head}?recursive=1`)).tree, has = new Map(all.map((f) => [f.path, f.sha]));
      const additions = [], fresh = [], sent = [], left = [];
      for (const a of assets) {
        const at = `${SHELF}/${a.id}/${a.id}`, old = has.get(`${at}.json`);
        if (old) {
          const text = Buffer.from((await call(`/git/blobs/${old}`)).content, 'base64').toString();
          if (text === a.text) { sent.push(a.id); continue; } // it is there already
          if ((JSON.parse(text).rev ?? 0) >= (JSON.parse(a.text).rev ?? 0)) { left.push(String(a.name)); continue; }
        }
        additions.push({ path: `${at}.png`, contents: Buffer.from(a.png).toString('base64') }, { path: `${at}.json`, contents: Buffer.from(a.text).toString('base64') });
        sent.push(a.id), fresh.push(a);
      }
      if (!fresh.length) return { sent, left, number: open?.number };
      const title = `Add ${fresh.length === 1 ? String(fresh[0].name) : `${fresh.length} pieces of art`} to the art library`;
      if (!open) {
        if (await call(`/git/ref/heads/${branch}`, { missing: true })) await call(`/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: head, force: true } });
        else await call('/git/refs', { method: 'POST', body: { ref: `refs/heads/${branch}`, sha: head } });
      }
      // All the files in one go. One request a picture would run into GitHub's limit of what may be written in a minute.
      const { errors } = await call('https://api.github.com/graphql', { method: 'POST', body: {
        query: 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
        variables: { input: { branch: { repositoryNameWithOwner: REPO, branchName: branch }, expectedHeadOid: head, message: { headline: title }, fileChanges: { additions } } },
      } });
      if (errors?.length) throw new Error(`GitHub said no: ${errors[0].message}`);
      const pull = open ?? await call('/pulls', { method: 'POST', body: { title, head: branch, base: 'main', body: 'Art approved in the level editor, and sent from it. The tests here check the rules again. More in docs/art-library.md.' } });
      return { sent, left, number: pull.number };
    },
  };
}
