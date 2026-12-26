// The two pages people open in a browser: the one an invite link leads to, and the one that gives them the Mac app.
// An invite's code is after the #, so it is never sent to the service or used up by a chat app's preview.

/** Always the newest app: .github/workflows/mac-app.yml puts it there. */
const APP = 'https://github.com/MaccaBerge/the-crazy-squad/releases/download/editor/Crazy-Squad-Editor.dmg';
const CSS = 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#191a1b;color:#eee;font:17px/1.5 system-ui,sans-serif}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.6rem;margin:0 0 .5rem}a{display:block;margin:1.5rem 0;padding:.9rem;border-radius:10px;background:#ffd75e;color:#241520;font-weight:600;text-decoration:none}code{display:block;margin:.5rem 0;font:600 1.15rem ui-monospace,monospace;letter-spacing:.04em;user-select:all}ol{text-align:left;padding-left:1.4rem}li{margin:.6rem 0}main>p a,small a{display:inline;margin:0;padding:0;background:none;color:#ffd75e}small{color:#aaa}[hidden]{display:none}';
const JS = "const c=decodeURIComponent(location.hash.slice(1)).toUpperCase();if(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(c)){document.querySelector('a').href='crazysquad://join/'+c;document.querySelector('code').textContent=c}else{document.querySelector('#yes').hidden=true;document.querySelector('#no').hidden=false}";

const PAGES: Record<string, { title: string; body: string; js?: string }> = {
  '/join': {
    title: 'Join Crazy Squad', js: JS,
    body: '<h1>Build levels for Crazy Squad</h1><div id="yes"><p>Open this on the Mac that has the Crazy Squad Editor.</p><a>Open the editor</a><small>Nothing happens? In the editor, press Share, then Join the shared project, and paste this code:</small><code></code></div><p id="no" hidden>This link is not complete. Copy all of it, or ask for a new one.</p><p>Don\'t have the editor yet? <a href="/app">Get the app</a></p>',
  },
  '/app': {
    title: 'Get the Crazy Squad Editor',
    body: `<h1>Crazy Squad Editor</h1><p>The newest app, for a Mac. Your levels are kept when you install it again.</p><a href="${APP}">Download the app</a><ol><li>If the editor is open, quit it.</li><li>Open the file you downloaded, and drag the app into Applications. If the Mac asks, press Replace.</li><li>Open the editor from Applications.</li></ol><small>Does the Mac say it can't open the app? Press Done, not Move to Trash. Then open System Settings, Privacy &amp; Security, scroll down and press Open Anyway. If it asks about "Crazy Squad Editor Safe Storage", type the password of your Mac and press Always Allow.</small>`,
  },
};

/** The page at this path, or undefined when there is none. */
export async function page(path: string): Promise<Response | undefined> {
  if (!Object.hasOwn(PAGES, path)) return;
  const { title, body, js } = PAGES[path];
  const seal = async (s: string) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))))}'`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${CSS}</style><main>${body}</main>${js ? `<script>${js}</script>` : ''}</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': `default-src 'none'; style-src ${await seal(CSS)}; script-src ${js ? await seal(js) : "'none'"}; frame-ancestors 'none'; base-uri 'none'` } });
}
