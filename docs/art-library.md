# The art library

Trees, bushes, rocks, props and buildings that anyone can add without touching code. ChatGPT, Codex or a person makes the art, the editor checks and shows it, Marcus or Christian approves it, and it can be placed in levels at once. For the Painterly Twilight look only.

## What an asset is

Two files with the same name: `old-oak.png` and `old-oak.json`. The rules for both, with an example, are in [ART-RULES.md](../public/art-kit/ART-RULES.md). That is the text ChatGPT and Codex get, and `src/library/card.ts` is the same thing as code. A test keeps the two alike.

## The way in

| Step | Where |
|---|---|
| Codex saves in the inbox | `inbox/` in the art folder on the Mac. The Mac app watches it |
| ChatGPT in a browser gives a ZIP, or someone has a drawing of their own | dragged onto the editor, or "Add art…", "Open files" |
| Checked | the moment it comes in. The words are written so they can be pasted back: "Copy what to fix" |
| Seen in a real scene, and adjusted | Art library at the top. The number on it says how much is new |
| Approved | "Add to library". Usable in levels at once: on that computer, and for everyone in the [shared project](shared-project.md) |
| Connected | "Connect" in the window, or Settings, This Mac, where the art folder is set too |
| Sent | "Send them" in the Mac app puts it in a pull request, in `public/assets/library/<id>/` |
| In the game for everyone | once that is merged, the usual update takes it to every app |
| Without the Mac app | `npm run library` brings it from the art folder into the same place |

## The parts

| File | Job |
|---|---|
| `src/library/card.ts` | the description: reading, checking and writing it |
| `src/library/extras.ts` | what it can do besides standing there: shapes that block, lights, effects, a sound, its shadow |
| `src/library/carry.ts` | copying settings from one to another, and changing many |
| `src/library/picture.ts` | the checks of the picture, and the guesses for a drawing without a description |
| `src/library/intake.ts`, `zip.ts` | finding the packages in what was dropped |
| `src/library/mine.ts` | what is only on this computer, in the browser's database |
| `src/editor/library.ts` | the inbox and the library, as the editor works with them |
| `src/editor/artDialog.ts`, `artScene.ts` | the window, and the scene in it |
| `src/editor/snap.ts` | what lines up while something is dragged |
| `src/editor/artHistory.ts` | undo and redo in the window |
| `src/library/shapes.ts` | the shapes that block |
| `src/world/blocks.ts` | how far feet, shots and looks are from those shapes, exactly as they were drawn |
| `src/library/mask.ts`, `src/world/painterly/within.ts` | what is marked on the picture, and who is in front, inside or behind |
| `src/editor/artWalker.ts` | Marcus in the picture, to try it |
| `src/editor/shapeTool.ts` | taking hold of a shape and changing it, the ready-made ones |
| `src/editor/artForm.ts` | the sections of settings on the right of it |
| `src/world/painterly/effects.ts` | smoke, sparks, fireflies and drops, worked out from the time alone |
| `src/world/painterly/glow.ts` | the lamps in a level that come from the library |
| `src/world/painterly/pack.ts` | the list of all plants and props. The library's are in it as `lib:<id>` |
| `src/world/painterly/parts.ts` | what goes in front of what. Long things are cut into columns |
| `desktop/art.mjs` | the art folder: inbox, library, done, and the rules in it |
| `src/editor/github.ts`, `desktop/github.mjs` | sending to GitHub |
| `art/kit/` | `npm run kit` packs the checks and the colours into `public/art-kit/`, for use outside the game |
| `scripts/importLibrary.mjs` | `npm run library` |

## Rules

- **The id never changes.** Levels name an asset by its id. The name, the picture and all else can change.
- **A new drawing takes the place of the old one in every level.** The editor shows both side by side and asks first. When several ask, one button answers for all of them. Nothing is replaced until they are added.
- **The same picture with the same id is not new.** It goes straight to `done/`. A description alone is changed in the editor.
- **Nothing is deleted.** An asset can be put away: it is not offered any more, and levels that have it keep it. What leaves the inbox lies in `done/`.
- **Something this version has not got shows as a box with a question mark**, and stays in the level. Checks says what is missing.
- **The highest version number wins.** It goes up at each approval. Two different versions with the same number are refused, not guessed at.
- **Checked three times by the same code:** by whoever draws it (`node check-art.mjs`), by the editor, and by `npm run library`. A test checks what is in the repo.

## The window

- **Three columns.** The library or the new art on the left, the picture in the middle, what can be set on the right. In a narrow window the settings go under the picture. Nothing is drawn smaller.
- **One green button**, at the bottom right: Place it in the level, Save changes or Add to library, whichever comes next. What is rare is behind the "…" beside it.
- **The left column** shows pictures under their kinds, or new art by whether it is ready. A yellow dot is not in the game yet, a red one is changed and not saved or has something to put right, a green ring is sent. The list next to "Choose several" shows only those not in the game, not saved, or put away.
- **"Have a look" can be dismissed**, when it is fine as it is: one remark with its ×, all of those that are chosen, or all in the list. The asset is then Ready, and "Copy what to fix" leaves the remark out. It stays dismissed until a new picture comes. The "…" menu shows it again. What has to be put right can't be dismissed.
- **"View…"** under the picture holds the background, the tiles, the ground, the time of day and flipping it. The line above the picture says what can be dragged now, and with which keys.

## What can be set

- **Each shape, light and effect is a card** in its section. A click opens it, with Duplicate and Remove on it, and picks it in the picture.
- **Sections open and close one by one.** Opening one never closes another. The picture shows the one that was used last (its name is yellow), and is dragged for that one.
- **Several things at once:** hold ⌘ (Ctrl on Windows) and drag a square in the picture. All shapes, lights and effects that are all inside it are chosen, whatever section is open. They are moved, duplicated and removed together. Shift adds to them, ⌘ and a click takes one more or lets it go, ⌘A takes all, Esc lets go. `src/editor/choice.ts` has the rules.
- **The box round a shape has a round handle that turns it**, on the ground, in steps of 5°. ⌥ goes by 1°, Shift by 45°, and a double-click on the handle sets it straight. A block and a round stay what they are (`turn` in the file) and are still sized by their own corners. A drawn one gets its points moved.
- **Held while dragging:** Shift on a shape, a light, an effect or all that is chosen drags a copy away. ⌥ (Alt) moves a shape or a point in finer steps, 0.01 tile; lights and effects always go one pixel at a time. Shift on a corner, a side or a point lines it up with half tiles. The arrow keys follow the same idea: ⌥ for less, Shift for five times as much.
- **Things click into place** when they line up, and a thin blue line shows with what: the foot, the sides and the middle of other shapes, the other points of a drawn one, and for lights and effects the middle of the picture and each other. ⌥ moves freely. Several things moved at once don't click.
- **A click beside everything lets go** of what is picked. ⌘X removes it, and ⌘V puts it back or on another asset.
- **⌘C and ⌘V take shapes, lights and effects to another asset**, as far from its foot as they were. With nothing chosen in the picture, ⌘C copies the settings as before. What was copied last is what is pasted.
- **The editor's shortcuts work here too**, with the keys chosen in Settings: undo, redo, save (Save changes), find, remove (leave it out, or put it away), copy and paste (its settings), flip and play (Try it in the game).
- **Everything that changes an asset can be undone**, and undo leads to where it was done. The steps are the window's own, apart from the level's. Undoing "Add to library" puts the asset away and back in the inbox, as nothing is ever deleted. What came in, what was sent to GitHub and what was copied are no steps.

- **Two ways to look at it.** "Picture" shows it alone on a plain background with the tiles under it, and it stays put while things are set on it. Lights and effects play in it while they are worked on, a little stronger than in the game and in still air. "In a level" shows it as the game does. Both are zoomed and moved as the level is: two fingers or the wheel, a pinch, Space and drag, and the editor's zoom keys. The choice is kept on this computer.
- **The pointer only takes what the section is about.** In Blocking that is the shapes, never the picture. Where there is nothing to take, a drag moves the view. The cursor says which it is.

| Section | What it holds |
|---|---|
| Basics | name, kind, words. Whether the Nature brush plants it, on what ground, how often and how far apart |
| How it stands | lying flat (what blocks, its floor and its cover are then off but kept in `stood`, and come back when it stands again), floating, moving in the wind and how much, whether it may be flipped, the length and the direction of its shadow. In this section and in Basics the cross where it stands is dragged, and drawn shapes and lights stay where they are on the picture (in a level, the picture is dragged) |
| Blocking | up to 8 shapes nobody walks through: blocks, rounds, areas and walls, where any point can be rounded. Ready-made ones, drawn point by point, or fitted to the drawing. Corners, sides and points are dragged. What is drawn is what blocks, to the px, and View > What blocks shows the same line in a level. To what comes from the library feet are round, so a doorway is as wide whichever way a building is flipped or turned |
| In front and behind | whether the squad can walk into it. Then it has a floor, up to 4 shapes on the ground, and up to 8 shapes on the picture mark what is behind whoever is inside. Also whether it goes see-through, on from the start |
| Light, effects and sound | up to 4 lights: where, colour, reach, strength, flicker, by day too. Up to 6 of smoke, sparks, fireflies and dripping water, each from its own spot. One sound, louder as the squad comes closer |
| Actions | what the squad can do with it: break, open, push, read or pick up. How many blows it takes, what it gives, and which asset it turns into |

- **Something to walk into** (a cave, a hut, a gate) has a floor: all the ground inside, out to the outer edge of the doorway. Where someone's feet are decides, never the picture. In front of it they are over all of it. Behind it they are under all of it. On the floor they are under all of it except what is marked "Behind", which is what one sees in through the opening. "The squad can walk into it" makes a floor from what blocks. Blocking has to leave a way in, and the section says so when it doesn't. Where two marks lie on each other, the last one counts.
- **Marcus stands in the picture** while that section is used, and can be dragged through it. He is drawn as the game would, with where he is over his head.
- **Marks without a floor** count wherever the squad stands, as before there were floors. Someone behind the thing is then drawn over what is marked "Behind", so give it a floor instead.
- **See-through:** a big thing the squad is behind goes see-through. One with a floor or marks does so only when it really hides someone, so a gate stays whole while they can be seen in it. What is always behind the squad never does. Switched off, nothing of it does. The built-in plants have no such switch.
- **Several are chosen as on any computer:** ⌘ (Ctrl on Windows) and a click takes one more or lets it go, Shift and a click takes all between, ⌘A takes all that show, the arrow keys walk and Shift extends. A square is drawn from beside the pictures, or from anywhere with ⌘. A plain click, a click beside them or Esc lets go. `src/editor/listChoice.ts` has the rules.
- **"Choose several"** puts a box on every picture, and changes those that are ticked. A drag from one to another ticks all between, as on a phone, or takes the ticks away when the first had one. The list scrolls along near its edges. It never touches what they don't have in common until it is set.
- **Several looks:** "Make them looks of ..." joins those that are ticked. Each stays an asset of its own, with a foot and a shape of its own, and names the first one in `of`. The tools offer the first only, and each one placed gets one of the looks. "Another look" on a placed one takes the next.
- **All four directions:** what has a front gets a second asset that shows it from behind and names the first in `back`. Flipped or not, the two make four. The tools offer the first only, and R (or Turn) goes round. In the level each direction is just the one drawing or the other, flipped or not, so neither the level file nor the game knows of turning (`nextWay` in `src/world/painterly/pack.ts`). Without a drawing from behind, R flips it as before.
- **"Try it in the game"** walks round it in a small clearing, as it is set now, saved or not. What it turns into comes along. "Back to the library" goes on where you were.
- **Actions in a level:** a checkpoint remembers what was broken, opened, moved and picked up. Each one gives what it holds once. Two assets that open into each other are a door, and it never shuts on anyone. What is pushed goes one tile over flat, dry, free ground. A sign can say something of its own in each place it stands: click it in the level. Checks counts what the squad can break, open or push as a way through.
- **"Copy these settings"** takes the kind, the blocking or the light of one asset to another, or to all that are ticked. Places are measured from the foot, so they land alike on pictures of other sizes.
- **Changes are kept while you look at others** and are marked "Changed, not saved" until they are saved.

## Sending to GitHub

- **The app signs in with a code** (GitHub's device flow), as the GitHub App "Crazy Squad Editor" on Marcus' account. Its Client ID is `CLIENT` in `src/editor/github.ts`. It is not a secret, and there is no secret anywhere.
- **Its key reaches this repo only**, and there only contents and pull requests. It lasts eight hours and renews itself. It lies encrypted with the Mac's keychain in the app's own folder, and the page never sees it.
- **The app can only send assets.** The page gives ids, never paths. They go in one commit on the branch `art/<name>`, in the pull request that is open or a new one. It never merges.
- **The tests run on that pull request** and check the art again.
- **The registration is private,** so only Marcus can sign in. To let someone else send, it must be made public on GitHub, and they need write access to the repo.

## Not in it yet

- Ground, cliffs and water. They fit together in sets, which one picture and one description can't say.
- Things that are walked on or over: bridges, piers, ramps, stepping stones.
