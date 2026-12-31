# How to make art for The Crazy Squad

These are the rules for every new picture in the game. Follow them exactly: the game checks each picture by itself, and what does not fit is sent back.

They cover trees, bushes, small plants, rocks, dead wood, props and buildings. Big rocks for mountains are in them too: see "Pieces of a mountain". They do not cover ground tiles, cliffs or water yet, nor things the squad walks up on or across, such as bridges, piers, stairs and ramps. Do not send those as assets.

## What to deliver

One asset is **one folder with two files**, and all three have the same name:

```
old-oak/
  old-oak.png     the picture
  old-oak.json    the description
```

- **On Marcus' computer (Codex):** put the folder in `inbox/` in the art folder. Then run `node check-art.mjs` there, put right what it says, and run it again until it says that all can go into the library. To check only one, run `node check-art.mjs inbox/old-oak`. Lines that start with "Look at" do not stop an asset, but look at each and put it right if it is a real mistake. Never change `library/` or `done/`.
- **In a browser (ChatGPT):** put all the folders in one ZIP file and give it to Marcus. He drags it onto the level editor.

Send only finished assets. Leave out contact sheets, previews, sketches and copies.

## The picture

1. **PNG at its real size.** One pixel in the file is one pixel in the game. Never enlarge it.
2. **See-through background.** A pixel is either fully there or fully gone. No soft edges, no glow, no half see-through pixels.
3. **Only the 64 colours below.** Nothing in between.
4. **Isometric view.** The ground is diamonds of 32 × 16 px, seen from above at an angle. Everything must stand in that same view.
5. **Pixel art.** Clean clusters, no blur, no noise, no smooth gradients. Keep one style over the whole set.
6. **No ground under it.** No grass plate, soil patch, tile or pedestal. The asset must fit on grass, trail and rock alike. A few tufts or roots right at the foot are fine.
7. **No shadow on the ground.** The game casts it, and it moves with the sun. Shading on the thing itself is right.
8. **Even light from above.** The game adds evening light, moonlight and lantern light. Do not paint a glow round a lamp.
9. **One thing per picture**, with at least 1 empty pixel on every side. No text or labels round it.
10. **No mirrored copies.** The editor can flip everything. That gives two directions of four. For the other two, see "Seen from behind" below.
11. **At most 256 × 256 px**, and no larger than the drawing needs.

### How big things are

One character is about 26 px tall. Heights are measured from the foot up.

| Group | Usual height |
|---|---|
| `tree` | 50 to 110 px |
| `bush` | 14 to 40 px |
| `plant` (grass, ferns, flowers, mushrooms) | 5 to 20 px |
| `stone` | 6 to 50 px |
| `wood` (logs, stumps, roots) | 8 to 40 px |
| `prop` (crates, signs, tents, lamps, tools) | 8 to 50 px |
| `building` | 60 to 160 px |

## The description

Copy this and fill it in. It is plain JSON, so no comments.

```json
{
  "format": 1,
  "id": "old-oak",
  "name": "Old oak",
  "group": "tree",
  "frame": [96, 96],
  "foot": [47, 87],
  "blocks": [0.6, 0.6],
  "words": ["oak", "leaves"],
  "made": { "by": "ChatGPT" }
}
```

| Field | What it says |
|---|---|
| `format` | Always `1`. |
| `id` | The name of the folder and both files. Small letters, numbers and single dashes. **It is for ever**: levels know the asset by it. Use the same id only to redraw the same thing. |
| `name` | What people see. At most 40 letters. |
| `group` | `tree`, `bush`, `plant`, `stone`, `wood`, `prop` or `building`. |
| `frame` | Width and height of the picture in px. With moving pictures: of one of them. |
| `foot` | `[x, y]` in px from the top left corner: **the middle of the spot where it stands on the ground.** For a tree that is the middle of the trunk's base, not the lowest root. For a crate it is the middle of its bottom. |
| `blocks` | How much ground nobody can walk through, in tiles, with its middle at `foot`. See below. |
| `words` | Optional. Other words to find it by. |
| `made` | Optional. `by`, `with` and `note`, as short texts. |

Leave these out unless they are needed:

| Field | When |
|---|---|
| `"cover": true` | It is big and solid enough to stop shots and sight: a thick trunk, a boulder, a hut. |
| `"lies": true` | It is flat on the ground and the squad walks on it: a rug, leaves, a plank. `blocks` must be `[0, 0]`. |
| `"on": "water"` | It belongs on water, such as a lily pad or a boat. |
| `"sways": false` | Trees, bushes and plants bend in the wind by themselves. Say false for one that should stand still, such as a cactus. Say true for something else that should bend. |
| `"mirror": false` | It would look wrong flipped, for example because there is writing on it. |
| `"frames": 6, "speed": 8` | It moves in a loop. See below. |
| `"lights": [...]` | It gives light: a lamp, a fire, a glowing window. See below. |
| `"effects": [...]` | Smoke, sparks, fireflies or dripping water comes from it. See below. |
| `"sound": { "loop": "fire" }` | It is heard when the squad is near. See below. |
| `"shadow": { "size": 100, "turn": 0 }` | Its shadow is not the usual one. `size` is 0 (none) to 200 per cent, `turn` is -90 to 90 degrees. |
| `"bend": 150` | It bends more or less in the wind than usual: 25 to 250 per cent. |
| `"action": { "does": "break" }` | The squad can do something with it. See "Things the squad can use" below. |
| `"of": "old-oak"` | It is another drawing of the same thing. See "Several looks" below. |
| `"back": "guard-booth"` | It shows another asset from behind, so that it can be turned all four ways. See "Seen from behind" below. |
| `"mountain": { "part": "peak" }` | It is a piece of a mountain. See below. |
| `"grows": { "on": ["forest-grass"] }` | The Nature brush plants it. See below. |
| `"solid": [...]` | One block is not enough, such as a tent the squad can walk into. See below. |
| `"floor": [...]` | The squad walks into it or through it: a cave, a hut, a gate, a porch. See below. |
| `"mask": [...]` | What of the picture is behind whoever is on that floor. See below. |
| `"fades": false` | It should not go see-through when the squad is behind it. Big things do by themselves. |

### Blocks

One tile is a diamond of 32 × 16 px. The first number goes **down to the right**, the second **down to the left**. Count only what touches the ground, never the crown or the roof.

| Thing | `blocks` |
|---|---|
| grass, fern, flower, small bush to walk through | `[0, 0]` |
| trunk, post, sign | `[0.6, 0.6]` |
| crate, barrel, boulder on one tile | `[0.9, 0.9]` |
| log that lies down to the right, two tiles long | `[2, 0.6]` |
| the same log the other way | `[0.6, 2]` |
| tent of two by two tiles | `[2, 2]` |

What blocks `[a, b]` tiles covers a diamond that is (a + b) × 16 px wide and (a + b) × 8 px high in the picture, with `foot` in the middle. Check that the drawing really stands on that diamond.

### Things that give light

Draw the lamp or the flame as it looks when lit, but no glow round it. Windows, flames and lamps in the bright yellows and oranges (`#FC9831`, `#FCC549`, `#FEEE80`) glow in the dark by themselves on buildings, and on props named for their light. To choose the light yourself, say where the light comes from, and the game lights the ground when it is dark:

```json
"lights": [{ "at": [31, 14], "colour": "amber", "reach": 92, "bright": 100 }]
```

`at` is the flame in px from the top left corner. `colour` is one of `amber`, `white`, `red`, `pink`, `violet`, `blue` or `green`. `reach` is how far it shines, 16 to 240 px, where one tile is 16. `bright` is how strong it is, 20 to 200, where 100 is a usual lamp. Add `"steady": true` for a light that does not flicker, and `"always": true` for one that shines by day too. At most 4 lights.

### Things that smoke, spark, drip or sound

```json
"effects": [{ "kind": "smoke", "at": [31, 6], "amount": 100 }, { "kind": "sparks", "at": [31, 20] }],
"sound": { "loop": "fire", "reach": 6, "loud": 100 }
```

Do not draw the smoke or the sparks: the game makes them, and they move. `kind` is `smoke`, `sparks`, `flies` (fireflies, only when it is dark) or `drips`. `at` is where it comes from, in px from the top left corner. `amount` is 20 to 300, where 100 is usual. At most 6 effects.

`loop` is `fire`, `hum`, `creak`, `drip`, `river`, `falls`, `wind`, `rain`, `birds` or `crickets`. `reach` is how many tiles away it is heard, 2 to 24, and `loud` is 10 to 200.

### Things the squad can use

```json
"action": { "does": "break", "hits": 3, "gives": "treat", "then": "broken-crate" }
```

`does` is one of:

- `break`: the squad attacks it until it breaks. `hits` is how many blows that takes, 1 to 12. The game cuts your picture in pieces that fly, so do not draw them.
- `open`: a chest or a door, opened from close by.
- `take`: picked up by walking to it.
- `push`: slides a tile when the squad walks against it. It needs `blocks`.
- `read`: a sign. Write what it says in `"text"`, at most 400 letters, or leave it out. Whoever builds the level can write something else on each one. Draw no letters on the sign.

What breaks, opens or is picked up can give something with `gives`: `treat`, `health` or `power`. With `then` it turns into another asset, by its id. Draw that one as an asset of its own, with the same `foot` on the ground, such as the open chest or the stump that is left. Without `then`, what breaks or is picked up is gone. Two assets that open into each other make a door that opens and shuts; the open one needs a gap in what it blocks.

### Several looks

A forest needs more than one drawing of the same tree. Make each look an asset with its own folder, id, frame and foot. One is the first, and the others name it:

```json
"of": "old-oak"
```

The editor then offers them as one thing, and each one placed gets a look of its own. All looks of a thing should be about the same size and block about the same ground.

### Seen from behind

What has a front, such as a hut with a door, a sign or a chair, needs two drawings to be turned in all four directions. The first shows the front, towards the lower left or the lower right. The second shows **the same thing turned half round**, so that its front points away from us. The game flips both, and that makes four. Make the second an asset with its own folder, id and foot. Give it the id of the first with `-back` after it, and name the first one in it:

```json
"back": "guard-booth"
```

- If the front points to the lower left, the back drawing shows it pointing to the upper right. If it points to the lower right, to the upper left.
- Draw it in the same size and colours, with the same `blocks`. If the first has `solid` or `floor`, give the same shapes turned half round: every number changes its sign, and a block `[a, b, c, d]` becomes `[-c, -d, -a, -b]`. `mask` and `lights` are places on the picture, so set them anew.
- A lamp or a window that can't be seen from behind gives no light there. Leave it out of `lights`, unless its light still falls on the ground.
- If the first has an `action`, give the second the same one. What it turns into (`then`) should be seen from behind too.
- Never draw the front straight towards us. It then looks the same when it is flipped.
- What looks the same from all sides, such as a tree, a stone, a barrel or a crate, needs no second drawing.

### Things the Nature brush plants

```json
"grows": { "on": ["forest-grass", "deep-floor"], "often": 100, "apart": 0 }
```

`on` is the ground it grows on: `forest-grass`, `deep-floor`, `packed-earth`, `trail`, `rocky-ground` or `wet-ground`. `often` is 10 to 500, where 100 is as often as any other plant there. `apart` is how many tiles there are between two of them at least, 0 to 12. Only the first of several looks needs it.

### Pieces of a mountain

The Mountain tool makes level ledges with cliffs between them. Then it stands big rocks against those cliffs, so that their straight lines are broken. A step is 16 px high. `part` says where the rock belongs:

| `part` | Where it stands | Where `foot` is |
|---|---|---|
| `face` | Leans on a straight cliff that goes down to the right. Its back, the upper right side of its diamond, touches the cliff. Also give `steps`, 1 to 4: how high that cliff is | The middle of its diamond |
| `corner` | Stands round a corner of a cliff that points towards us. Also give `steps` | On the corner itself. The two sides of the cliff go up to the left and up to the right from there |
| `peak` | On level land at the very top | The middle of its diamond |
| `foot` | Loose stones below a cliff | The middle of its diamond |
| `rim` | Low rocks on an edge that faces away from us, up to the right | The middle of its diamond |

```json
"blocks": [3, 1.5], "cover": true, "mountain": { "part": "face", "steps": 4 }
```

- A `face` and a `corner` reach the top of the cliff behind them, 16 px for each step above the back of their diamond, and up to 10 px more. Broad at the foot, narrower at the top, never a box.
- Always give `blocks`, and never `solid`. A `face` is at most 2 tiles deep, the second number.
- The game flips them for the other side of the land, so none is needed for that.
- The colours are those of the cliff they stand at. Moss on top is right. Draw no snow: the game makes it.

### Things with room inside

`solid` is a list of up to 8 shapes that nobody walks through. Leave `blocks` out. All of it is in tiles from `foot`: first down to the right, then down to the left, from -4 to 4. A block has four corners, `[from, from, to, to]`. This is a tent of two by two tiles that is open towards the lower left:

```json
"solid": [[-1, -1, -0.7, 1], [0.7, -1, 1, 1], [-0.7, -1, 0.7, -0.7]]
```

A shape can also be a `round` inside such a block, an area with 3 to 24 `points`, or a wall along `points` that is `wide`, 0.1 to 2 tiles. A 1 after a point rounds the line there. A round and a block written as `{ "block": [-1, -0.5, 1, 0.5], "turn": 30 }` can have a `turn`, whole degrees with the clock. This is a pond with a bent wall behind it:

```json
"solid": [{ "round": [-1, -1, 1, 1] }, { "points": [[-1.5, 1, 1], [-1.4, -1.4, 1], [1, -1.5, 1]], "wide": 0.3 }]
```

Only use these when a block does not fit. Marcus can draw and change them in the editor.

### Things to walk into

A cave, a hut, a gate or a porch has a `floor`: up to 4 shapes on the ground, written as in `solid` but without `wide`, in tiles from `foot`. It is all the ground inside, out to the outer edge of the doorway. Leave the doorway open in `solid` as well. The game then goes by where the feet are:

- **In front of it**, someone is drawn over all of the picture.
- **Behind it**, all of the picture is drawn over them.
- **On the floor**, all of the picture is drawn over them, except what `mask` marks as `under`.

`mask` is a list of up to 8 shapes on the picture. `under` is what is seen in through the opening: the floor and the far wall. `over` takes a piece back out of that, such as a post in the middle of the opening. The last shape counts where two lie on each other. They are written as in `solid`, but without `wide`, and in **px from the top left corner of the picture**, from -32 to 288. This is a cave of four by three tiles with its mouth towards the lower left:

```json
"solid": [[-2, -1.5, 2, -1.1], [-2, -1.1, -1.6, 1.5], [1.6, -1.1, 2, 1.5], [-1.6, 1.1, -0.6, 1.5], [0.6, 1.1, 1.6, 1.5]],
"floor": [[-2, -1.5, 2, 1.5]],
"mask": [{ "as": "under", "shape": { "points": [[50, 70], [90, 90], [90, 118], [50, 98]] } }]
```

Make the opening at least 28 px high, so that someone fits under it, and the room inside at least one tile deep. Draw the inside of a cave or a hut in the opening. Where one sees right through, as in a gate, leave it empty, so that the level shows there.

Without a `floor`, a `mask` counts wherever the squad stands. That is only right for things nobody can be behind.

### Things that move

Draw every picture of the loop in the same size and put them side by side in one PNG, from left to right, without gaps. `frame` is the size of one, `frames` how many there are (at most 32) and `speed` how many are shown a second. The foot stays on the same pixel all the time. The last picture must lead back to the first.

Do not draw wind in trees and plants. The game does that.

## Making a set

When asked for several of one kind, such as "five forest bushes":

- Make them different in shape and not only in colour, so that they do not look like copies side by side.
- Give each its own id that says what it is: `bramble-bush`, `low-holly`. Never `bush-1`, `bush-2`.
- Keep their size and level of detail alike.

## The 64 colours

| Family | From dark to light |
|---|---|
| Ink & armour | `#050219` `#150F23` `#231437` `#321D45` `#432E52` `#665174` `#9B81A9` `#E2D8ED` |
| Clearing | `#0D1034` `#1E2250` `#2C366A` `#3F4781` `#5C639E` `#7882BB` `#9DACD2` `#CDC9E2` |
| Pines & moon | `#03102E` `#082A4E` `#0C4972` `#13638D` `#228BAA` `#4CB6CF` `#6FE8F3` `#B9FAFE` |
| Bark & timber | `#1D0A22` `#3F1B2E` `#612D3B` `#8B3E47` `#AA5752` `#CE6F5F` `#ED9872` `#FCD1A2` |
| Lanterns | `#53213E` `#933333` `#CB4D28` `#EB7427` `#FC9831` `#FCC549` `#FEEE80` `#FBFCE0` |
| Speed & warning | `#410725` `#710628` `#9B0D29` `#C71125` `#F12525` `#FE554D` `#FF8C7F` `#FFDCCD` |
| Shadowpaw | `#280C3A` `#42174D` `#64256E` `#903196` `#BD4CCB` `#E072ED` `#FBAEFD` `#FEF4FB` |
| Ice & tech | `#11194D` `#212C74` `#2B419F` `#425DBF` `#577FF4` `#5AB4F9` `#90DAFE` `#F8FFFF` |

## Before you send it

- [ ] The folder, the picture, the description and `id` have the same name.
- [ ] The background is empty, and no pixel is half see-through.
- [ ] Every colour is one of the 64.
- [ ] There is no ground and no shadow under it.
- [ ] `frame` is the exact size of the picture, or of one picture in a loop.
- [ ] `foot` is the middle of where it stands, and `blocks` covers only what touches the ground.
- [ ] Nothing is cut off at an edge, and there are no loose pixels.
