import { expect, test } from 'vitest';
import { treatIds } from './pickups';

test('treatIds lists the cat treats on the Entities layer only', () => {
  const pick = (id: number, kind: string) => ({ id, type: 'Pickup', properties: [{ name: 'kind', value: kind }] });
  const map = { layers: [{ name: 'Entities', objects: [pick(1, 'treat'), pick(2, 'heal'), { id: 3, type: 'Dog' }, pick(4, 'treat')] }, { name: 'Zones', objects: [pick(5, 'treat')] }] };
  expect(treatIds(map)).toEqual(['1', '4']);
});
