# The shared project

Levels that Marcus and Christian build together: the same on every Mac, with older versions, and with the admin deciding who may do what. A small service on Cloudflare holds it. Without it, the editor works as it always did.

## What it does

- **The admin signs in with GitHub.** Everyone else joins with an invite link that works once, for 7 days. Nobody has a password.
- **Someone signed out gets back in with Invite again**, on their entry in People: a link that signs in the same person, with the access they have. It is also the way to a second Mac. Inviting by name always makes a new person.
- **The admin decides** in Settings, People: change every level or chosen ones, make new ones, go back to older versions, put levels away, approve levels, approve new art. Everyone in the project can look at every level.
- **The service decides, not the app.** The editor only hides what would be refused.
- **Building needs no button.** A change is saved on the Mac at once and sent a few seconds later. Offline, it waits.
- **One at a time.** Who has a level open holds it. Others can look, make a copy or take over. After a minute without a word from them it is free. A change made while someone else only has the level open (offline, or in the seconds before the editor knew) waits on that Mac, and is sent when they are out of it.
- **Nothing is lost.** If two people changed the same level, the later one to arrive becomes a copy beside it. A level is put away, never deleted. Someone who loses access keeps what they had changed, on their Mac.
- **Older versions** are one per sitting: what one person does within 10 minutes. Going back adds a version and removes none.
- **The folders are everybody's.** Anyone in the project may tidy them: it changes no level, and removing a folder keeps what was in it.
- **The [game plan](game-plan.md) is everybody's.** Two people can change it at once, and it holds the story, which isn't in the repo.
- **[Bugs and ideas](#bugs-and-ideas) are everybody's.** Anyone in the project can report one. The admin answers.
- **Approved art is everybody's.** What one adds to the [art library](art-library.md) is with the others in half a minute, before it is in the game.

## Bugs and ideas

Marcus, 31 December 2026: Christian should be able to report bugs, features with flaws and features that are missing.

- **Bugs and ideas** at the top of the editor, or **Report something** while a level is played, where the game waits meanwhile. Also in the Help menu and the search.
- There are three kinds: Something is wrong, Could be better, Something is missing.
- **A picture and the place go with it**: the level as it is drawn then, its name, the middle of the view, the tool, the window and the build. The picture has only the level or the game, not the panels. Another one can be pasted or chosen, or it can be left out.
- **The admin says how it goes** (New, Planned, Done, Not now) and can write an answer. "Copy all the open ones as text" is for handing them to whoever builds.
- **A yellow number** counts what is new to a person: for the admin what others wrote, for others the answers to their own. What was seen is remembered on each computer.
- What is being written stays on that computer until it is sent, except the picture, which goes when the editor closes. Nothing is sent by itself when it was offline: press Send again.
- The one who wrote it, or the admin, can remove it. It can't be changed after it is sent.

## From a level to the game

1. Whoever builds it opens **Share** and presses **Mark as ready**. Share shows how far the level has come: Building, Ready, Approved, In the game.
2. Whoever may approve sees a number on Share, which lists the levels that wait for them, looks at it, and presses **Approve** or **Ask for changes**, with a note. The note stands over the level until it is marked as ready again.
3. The admin presses **Put in the game**. The Mac app makes a pull request (branch `levels/<name on GitHub>`) with the level and the art it uses that the game doesn't have. Nothing is merged by itself.

An approval is for one version: a change to the level takes it away. A level with problems in Checks isn't sent. One that would take the place of a game level it didn't come from asks first. In a browser with `npm run dev`, the level goes straight into `public/assets/levels/`.

## The parts

| File | Job |
|---|---|
| `server/access.ts` | what a person may do, and what the service answers. The editor uses it too |
| `server/project.ts` | every rule, and the database. Knows nothing of Cloudflare |
| `server/folders.ts` | the folders, and the steps that change them. The editor uses it too |
| `server/plan.ts` | what a game plan is, and how two people's changes to it are put together. The editor uses it too |
| `server/pack.ts` | packs levels, for the service and the editor: [how levels are packed](level-packing.md) |
| `server/worker.ts`, `wrangler.jsonc` | the service on Cloudflare: one Durable Object with the whole project in it |
| `server/pages.ts` | the page an invite link opens, and `/app`, the page with the newest Mac app |
| `server/local.mjs` | the same service on this computer: `npm run service` |
| `src/project/sync.ts` | keeps the levels and the approved art here and there the same |
| `src/project/packer.ts` | packs levels without the page waiting |
| `src/project/link.ts` | how the editor reaches the service |
| `desktop/project.mjs` | the Mac app's side: it holds the key and adds it to what the page asks |
| `src/editor/projectDialog.ts` | People and This Mac in Settings, older versions, and what to change |
| `src/editor/reportDialog.ts` | the window for bugs and ideas |
| `src/editor/levelMenu.ts` | what the level menu and Share show |
| `src/editor/review.ts` | ready, approved and in the game: what each person sees, and what makes a level fit to send |
| `desktop/github.mjs` | the pull requests |
| `public/project.json` | where the service is. Empty: there is none, and the editor shows nothing of this |

## Decisions

- **Whole levels are sent, not single changes.** Changing a level at the same moment needs more: changes that can be merged, and an undo that leaves the other's work alone. Every change passes through `LevelDoc.commit`, which is the place to start.
- **Levels are packed before they are sent**, to a twentieth of their text or less, and come back exactly the same. One can take a million bytes.
- **The version a change was made on goes with it.** The service refuses it if someone else has written since, and only that makes a copy. If someone just has the level open, the refusal says `held`, and the editor tries again later. If only the answer was lost, the same Mac may send again.
- **Folders are changed in steps** ("put this level in that folder, before that one"), not sent whole, so two people can tidy at once or offline. The editor shows its own steps at once on top of what the service last had. A step that makes no sense any more does nothing. A level that is only on one Mac has its place there too, and keeps it when it is shared.
- **The editor asks every 15 seconds** while it is in view, instead of holding a line open. That is far below what is free.
- **The GitHub key is used once and forgotten.** The service asks GitHub whose it is, and that it comes from our own GitHub App. It can write to the repo, so it is never stored or logged.
- **A Mac's key is good at one address.** It is kept in the Mac's keychain, the page never sees it, and the service keeps only its hash.
- **The code in an invite link is behind the `#`,** so neither the service's log nor a chat app's preview gets it.

- **Of two drawings with the same id, the higher `rev` wins,** and of two with the same, the first to arrive. The service holds art as it is, and each editor checks it when it comes.
- **The service is told what was sent, not what was merged.** The editor says "Sent" for that reason.

## Trying it

`npm run service` and `npm run dev`, then open `/editor.html` in two browsers. "Sign in as the admin" takes anyone there. `PROJECT_FILE=<file>` keeps the levels between runs. For the Mac app: `SQUAD_PROJECT=http://localhost:5190`.

## Putting it online

Done for our own project on 2026-12-23. For another one:

1. Fill in `GITHUB_APP_ID` in `server/wrangler.jsonc`: the App ID of the Crazy Squad Editor GitHub App. It isn't secret. Without it nobody can be admin.
2. Deploy `server/` to Cloudflare (`npx wrangler deploy` there, or Workers Builds with `/server` as the root directory: every push to main then deploys). The name of the Worker there must be the `name` in `wrangler.jsonc`.
3. Put the address in `public/project.json`. The usual update takes it to every Mac.

If a mistake destroys data, Cloudflare can take the database back to any moment in the last 30 days.

## Not in it yet

- Building the same level at the same time.
- Art that waits in the inbox is only on the computer it came to.
- Saved areas stay on the Mac they were made on.
