// Tree and bush types (nature blueprint §5): PixelLab images in public/assets/trees/<name>.png, plus where each one stands.
// Coordinates are image pixels.

export interface TreeType {
  base: { x: number; y: number }; // where the trunk meets the ground: the tree's position, and its depth like actors' feet
  block?: { w: number; h: number }; // trunk hitbox, centred on base.x, its bottom on base.y; bushes have none, so you walk through them
  blocksSight: boolean; // dogs can't see through it: the tiles under its trunk (or, without a trunk, its base) block their view
  swayFrom: number; // leaf clumps above this row sway; the trunk and the lowest leaves stay put
  sway: number; // px a clump at the top moves at full lean
  litter?: number; // fallen leaves that stay under it as a carpet (autumn trees); the rest lie a while and fade
  shed: number; // leaves per second in a light breeze (more in strong wind); big trees shed more than small ones and bushes. A tree's `shed` property in Tiled overrides it
}

const GREEN = {
  'spreading-oak': { base: { x: 77, y: 146 }, block: { w: 24, h: 8 }, blocksSight: true, swayFrom: 110, sway: 3, shed: 0.8 },
  gnarled: { base: { x: 77, y: 122 }, block: { w: 20, h: 6 }, blocksSight: true, swayFrom: 92, sway: 2, shed: 0.4 },
  'autumn-maple': { base: { x: 29, y: 70 }, block: { w: 10, h: 5 }, blocksSight: true, swayFrom: 54, sway: 2, shed: 0.6, litter: 70 },
  'young-oak': { base: { x: 18, y: 43 }, block: { w: 8, h: 4 }, blocksSight: true, swayFrom: 34, sway: 2, shed: 0.3 },
  'slender-tree': { base: { x: 15, y: 68 }, block: { w: 4, h: 3 }, blocksSight: true, swayFrom: 45, sway: 2, shed: 0.25 },
  'small-pine': { base: { x: 11, y: 36 }, block: { w: 6, h: 4 }, blocksSight: true, swayFrom: 33, sway: 1, shed: 0.05 },
  // River-valley test kit (raw PixelLab output in art/pixellab-p1/): riverside willow and a mid-size filler tree.
  willow: { base: { x: 39, y: 88 }, block: { w: 14, h: 6 }, blocksSight: true, swayFrom: 70, sway: 2, shed: 0.5 },
  alder: { base: { x: 23, y: 65 }, block: { w: 8, h: 4 }, blocksSight: true, swayFrom: 50, sway: 2, shed: 0.3 },
  // Forest batch P2a (raw PixelLab output in art/pixellab-p2a/): birches, spruces, undergrowth and forest-floor props.
  birch: { base: { x: 22, y: 72 }, block: { w: 6, h: 4 }, blocksSight: true, swayFrom: 48, sway: 2, shed: 0.35 },
  'birch-twin': { base: { x: 18, y: 68 }, block: { w: 8, h: 4 }, blocksSight: true, swayFrom: 45, sway: 2, shed: 0.3 },
  spruce: { base: { x: 24, y: 89 }, block: { w: 10, h: 5 }, blocksSight: true, swayFrom: 72, sway: 1, shed: 0.05 },
  'spruce-full': { base: { x: 25, y: 73 }, block: { w: 10, h: 5 }, blocksSight: true, swayFrom: 60, sway: 1, shed: 0.05 },
  // Props that stand like trees but never sway: the log blocks walking, the stump is small, the roots lie flat.
  'fallen-log': { base: { x: 26, y: 25 }, block: { w: 40, h: 8 }, blocksSight: false, swayFrom: 0, sway: 0, shed: 0 },
  stump: { base: { x: 13, y: 23 }, block: { w: 12, h: 5 }, blocksSight: false, swayFrom: 0, sway: 0, shed: 0 },
  roots: { base: { x: 21, y: 16 }, blocksSight: false, swayFrom: 0, sway: 0, shed: 0 },
  'roots-trail': { base: { x: 3, y: 12 }, blocksSight: false, swayFrom: 0, sway: 0, shed: 0 }, // lies flat to the right of a trunk
  // Accent trees (Fawndell reference, batch P2c): a pink blossom tree and an orange autumn tree.
  'blossom-tree': { base: { x: 24, y: 66 }, block: { w: 6, h: 4 }, blocksSight: true, swayFrom: 50, sway: 2, shed: 0.4 },
  'orange-tree': { base: { x: 25, y: 67 }, block: { w: 6, h: 4 }, blocksSight: true, swayFrom: 52, sway: 2, shed: 0.6, litter: 40 },
  // Bushes: whole thing sways a little, nothing blocks walking or sight (set blocksSight: true to let you hide in them), sheds least.
  'round-bush': { base: { x: 14, y: 22 }, blocksSight: false, swayFrom: 23, sway: 1, shed: 0.08 },
  'berry-bush': { base: { x: 14, y: 25 }, blocksSight: false, swayFrom: 26, sway: 1, shed: 0.08 },
  'flowering-bush': { base: { x: 15, y: 26 }, blocksSight: false, swayFrom: 27, sway: 1, shed: 0.1 },
  'low-bush': { base: { x: 14, y: 29 }, blocksSight: false, swayFrom: 30, sway: 1, shed: 0.05 },
  'leafy-bush': { base: { x: 15, y: 22 }, blocksSight: false, swayFrom: 23, sway: 1, shed: 0.05 },
  'teal-bush': { base: { x: 14, y: 22 }, blocksSight: false, swayFrom: 23, sway: 1, shed: 0.05 },
  'weedy-bush': { base: { x: 12, y: 21 }, blocksSight: false, swayFrom: 22, sway: 1, shed: 0 },
  'blueberry-bush': { base: { x: 16, y: 29 }, blocksSight: false, swayFrom: 30, sway: 1, shed: 0.05 },
  undergrowth: { base: { x: 25, y: 41 }, blocksSight: false, swayFrom: 42, sway: 1, shed: 0.05 },
  'fern-a': { base: { x: 17, y: 27 }, blocksSight: false, swayFrom: 28, sway: 1, shed: 0 },
  'fern-b': { base: { x: 14, y: 29 }, blocksSight: false, swayFrom: 30, sway: 1, shed: 0 },
  'fern-c': { base: { x: 13, y: 25 }, blocksSight: false, swayFrom: 26, sway: 1, shed: 0 },
} satisfies Record<string, TreeType>;

/** Autumn recolours (art/trees/autumn.mjs): same shape, so the same trunk, hitbox and sway; they shed more and keep a
 * carpet of leaves under them, bigger for bigger trees. */
const autumn = (t: TreeType): TreeType => ({ ...t, shed: t.shed * 1.5, litter: Math.round(t.swayFrom * 0.6) });

export const TREE_TYPES = {
  ...GREEN,
  'autumn-young-oak': autumn(GREEN['young-oak']),
  'autumn-slender-tree': autumn(GREEN['slender-tree']),
  'autumn-round-bush': autumn(GREEN['round-bush']),
  'autumn-berry-bush': autumn(GREEN['berry-bush']),
  'autumn-flowering-bush': autumn(GREEN['flowering-bush']),
};

export type TreeName = keyof typeof TREE_TYPES;
export const isTreeName = (name: unknown): name is TreeName => typeof name === 'string' && name in TREE_TYPES;
