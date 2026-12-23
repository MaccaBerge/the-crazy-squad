# The shared project

Levels that Marcus and Christian build together: the same on every Mac, with older versions, and with the admin deciding who may do what. A small service on Cloudflare holds it. Without it, the editor works as it always did.

## What it does

- **The admin signs in with GitHub.** Everyone else joins with an invite link that works once, for 7 days. Nobody has a password.
- **The admin decides** in Shared project, in the level menu: change every level or chosen ones, make new ones, go back to older versions, put levels away. Everyone in the project can look at every level.
- **The service decides, not the app.** The editor only hides what would be refused.
- **Building needs no button.** A change is saved on the Mac at once and sent a few seconds later. Offline, it waits.
- **One at a time.** Who has a level open holds it. Others can look, make a copy or take over. After a minute without a word from them it is free.
- **Nothing is lost.** If two people changed the same level, the later one to arrive becomes a copy beside it. A level is put away, never deleted. Someone who loses access keeps what they had changed, on their Mac.
- **Older versions** are one per sitting: what one person does within 10 minutes. Going back adds a version and removes none.

## The parts

| File | Job |
|---|---|
| `server/access.ts` | what a person may do, and what the service answers. The editor uses it too |
| `server/project.ts` | every rule, and the database. Knows nothing of Cloudflare |
| `server/worker.ts`, `wrangler.jsonc` | the service on Cloudflare: one Durable Object with the whole project in it |
| `server/joinPage.ts` | the page an invite link opens |
| `server/local.mjs` | the same service on this computer: `npm run service` |
| `src/project/sync.ts` | keeps the levels here and there the same |
| `src/project/link.ts` | how the editor reaches the service |
| `desktop/project.mjs` | the Mac app's side: it holds the key and adds it to what the page asks |
| `src/editor/projectDialog.ts` | the window |
| `public/project.json` | where the service is. Empty: there is none, and the editor shows nothing of this |

## Decisions

- **Whole levels are sent, not single changes.** Changing a level at the same moment needs more: changes that can be merged, and an undo that leaves the other's work alone. Every change passes through `LevelDoc.commit`, which is the place to start.
- **The version a change was made on goes with it.** The service refuses it if someone else has written since. If only the answer was lost, the same Mac may send again.
- **The editor asks every 15 seconds** while it is in view, instead of holding a line open. That is far below what is free.
- **The GitHub key is used once and forgotten.** The service asks GitHub whose it is, and that it comes from our own GitHub App. It can write to the repo, so it is never stored or logged.
- **A Mac's key is good at one address.** It is kept in the Mac's keychain, the page never sees it, and the service keeps only its hash.
- **The code in an invite link is behind the `#`,** so neither the service's log nor a chat app's preview gets it.

## Trying it

`npm run service` and `npm run dev`, then open `/editor.html` in two browsers. "Sign in as the admin" takes anyone there. `PROJECT_FILE=<file>` keeps the levels between runs. For the Mac app: `SQUAD_PROJECT=http://localhost:5190`.

## Putting it online

Done for our own project on 2026-12-23. For another one:

1. Fill in `GITHUB_APP_ID` in `server/wrangler.jsonc`: the App ID of the Crazy Squad Editor GitHub App. It isn't secret. Without it nobody can be admin.
2. Deploy `server/` to Cloudflare (`npx wrangler deploy` there, or Workers Builds with `/server` as the root directory: every push to main then deploys). The name of the Worker there must be the `name` in `wrangler.jsonc`.
3. Put the address in `public/project.json`. The usual update takes it to every Mac.

If a mistake destroys data, Cloudflare can take the database back to any moment in the last 30 days.

## Not in it yet

- Marking a level as ready, approving it, and putting it in the game from the editor. Until then: `npm run levels`, or a level file.
- Approved art. Someone else sees a question mark box until the art is in the game.
- Saved areas stay on the Mac they were made on.
