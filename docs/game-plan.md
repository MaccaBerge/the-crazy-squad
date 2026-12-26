# The game plan

One place to plan the whole game before and while it is built: every episode, its levels in order, the cutscenes before, between and after them, what the player learns and when, and what is left to do. "Game plan" at the top of the [level editor](level-editor-blueprint.md) opens it.

The plan holds the story, and this repo is public. So the plan lives in the [shared project](shared-project.md), and nothing from it is written here or in the code. It starts empty.

## What it does

- **Episodes** are a list. Each opens its own screen, with its levels and cutscenes along one line: back and forth, sideways (how it starts) or down. Everyone chooses for themselves.
- **A level in the plan is an idea until it is made.** "Make level" or "Connect level…" ties it to a real level, or drag one up from "Not in the plan yet". From then on its picture and how far it is come from the level itself: Building, Ready, Approved, In the game. A cutscene has steps of its own: Idea, Written, Drawn, In the game.
- **Reveals** shows each thread of the story from episode to episode, with its clues and reveals, and says when something is shown before there was a clue.
- **To-dos and notes** can be on episodes, levels, cutscenes and pages. "Notes" gathers what is left to do. A level's own are in Level settings, Plan, too, so they can be read while building.
- **The level menu has the episodes as folders.** The plan says what is in them. Dragging a level into one puts it in the plan, dragging it out takes it out again, and its card stays if something is written on it. Other folders are for tests and ideas, and "Hide in the game plan" keeps theirs out of "Not in the plan yet".
- **Save a copy as a file** and **Open a plan file…** are in the "…" beside the title. Opening one takes the place of the plan. **Add from a plan file…** puts in what the plan lacks and leaves what someone wrote. A file can hold the plan it was made from as `was`: then what nobody touched since is brought up to date too, and what was taken out stays out unless the file has something new about it.

### Cutscenes

A cutscene is pages, 16 to 9, that the player clicks through. The maker has the page in the middle, all pages below with how each gives way to the next, and what can be chosen on the right.

- **Page:** nine layouts for one to four pictures. The lines between them can be dragged, and a new shape kept as a layout. The pictures come at once or one by one, and the page goes on at a click or by itself. Over it: rain, snow, embers, old film or speed lines. Music goes on until a page changes it.
- **Picture:** from the computer or from the game's art, with a crop, a movement, a sound, and a background that moves at its own speed. Without a picture it says what should be drawn. "Copy the list" under Notes gives all that is missing.
- **Text** lies on top, not in the drawing, so it can be corrected and translated: narrator, speech, thought, shout, whisper, sound word.

**Playing them in the game is not built yet.** Play shows them in the editor. The game needs the pages and their files in the repo, as "Put in the game" does for levels. See [the cutscene blueprint](cutscene-blueprint.md#7-comic-cutscenes).

## How it is built

| File | Job |
|---|---|
| `server/plan.ts` | what a plan is, reading one that comes from elsewhere, and putting two people's changes together. The editor and the service use it |
| `src/plan/door.ts` | the way from the editor: keeps the plan in the browser, draws the levels' pictures, loads the window |
| `src/plan/shelf.ts` | the plan now, what the project last had, undo |
| `src/plan/files.ts` | pictures and sounds from a computer |
| `src/plan/ask.ts` | numbers and places in the plan, and moving a level in it |
| `src/plan/window.ts` | the window, and the plan beside a level |
| `src/plan/maker.ts` | the cutscene maker |
| `src/plan/film.ts` | what a page looks like and how it plays: the maker, the cards and Play draw it the same way |
| `src/plan/lift.ts` | dragging: the thing itself is lifted, and the others make room |

- **Two people can plan at once, or offline.** The plan is sent whole, with the number of the one it was made from. If someone was quicker, the editor puts both together (`merged`) and tries again: card by card and field by field, so only the same field on the same card can collide, and then the last one counts. Something taken away stays if the other wrote on it meanwhile.
- **Undo takes back your own steps only.** A step is taken back with the same `merged`, so what someone else did meanwhile stays.
- **What comes in waits** while something is dragged, played or typed.
- **Files lie beside the plan,** called after what is in them, so each is sent once and never changes. Pictures are made no wider than 1600 px. In the browser they are in the database `crazy-squad-plan`.
- **A plan from a newer editor is left alone:** not changed, saved or sent.
- **It costs nothing until it is opened.** The window is loaded the first time, the level isn't drawn behind it, and pictures of levels are made one in a frame and kept.

## Not in it yet

- Playing cutscenes in the game.
- Older versions of the plan. Save a copy before big changes. Cloudflare can take the whole database back 30 days.
- Clearing out pictures that no cutscene uses any more. There is room for 1000 files.
- The sound effects are simple ones made by code. A file with the same name in `src/plan/sounds/` replaces one.
