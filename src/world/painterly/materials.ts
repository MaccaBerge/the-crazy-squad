/** What the ground of a Painterly Twilight level can be, by the digit it has in a level file. */
export const MATERIALS = ['forest-grass', 'deep-floor', 'packed-earth', 'trail', 'rocky-ground', 'wet-ground'] as const;
export type Material = (typeof MATERIALS)[number];
export const isMaterial = (k: unknown): k is Material => MATERIALS.includes(k as Material);
