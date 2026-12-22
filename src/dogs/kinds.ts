/** The dog enemies, by the name of their sheet in public/assets/dogs. No Phaser, so the level editor can list them too. */
export const DOG_KINDS = ['heavy-gunner', 'k9-cop', 'long-shot', 'bruiser', 'mad-bomber'] as const;
export type DogKind = (typeof DOG_KINDS)[number];
export const isDogKind = (k: unknown): k is DogKind => typeof k === 'string' && (DOG_KINDS as readonly string[]).includes(k);
export const DOG_NAMES: Record<DogKind, string> = { 'heavy-gunner': 'Heavy gunner', 'k9-cop': 'K9 cop', 'long-shot': 'Long shot', bruiser: 'Bruiser', 'mad-bomber': 'Mad bomber' };
