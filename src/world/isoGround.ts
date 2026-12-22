// Terrain is stored at vertices. A cell shares both end points of each edge with its neighbour.
export type Ground = (i: number, j: number) => boolean;
export function groundFrame(i: number, j: number, dirt: Ground) {
  const mask = +dirt(i,j) + 2 * +dirt(i+1,j) + 4 * +dirt(i+1,j+1) + 8 * +dirt(i,j+1);
  let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return mask + 16 * (h >>> 29);
}

export function vertex(x: number, y: number) {
  return [Math.round((x-384)/64+y/32), Math.round((384-x)/64+y/32)];
}
