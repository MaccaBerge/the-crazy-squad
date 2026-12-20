import { expect, test } from 'vitest';
import { TREE_TYPES, type TreeType } from './treeTypes';

// Low plants and flat roots have no trunk to bump into; trees, stumps and fallen logs do.
const WALK_THROUGH = /bush$|^fern-|^undergrowth$|^roots$/;

test('bushes, ferns and roots let you walk through them; trees block at the trunk', () => {
  for (const [name, t] of Object.entries(TREE_TYPES) as [string, TreeType][]) expect(!!t.block, name).toBe(!WALK_THROUGH.test(name));
});
