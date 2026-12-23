import { expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ Cameras: { Scene2D: { Camera: class {} } } }));
const { nextZoom, wholeScroll } = await import('./wholePixels');

it('puts the world on whole px at any zoom and size, and never moves the view by more than half a px', () => {
  for (const zoom of [1, 2, 2.24, 3]) for (const size of [411, 822, 249]) for (const scroll of [-3.4, 0, 0.25, 399.5, 651.0000125]) {
    const at = wholeScroll(scroll, zoom, size / 2), edge = size / 2 - (at + size / 2) * zoom;
    expect(edge).toBeCloseTo(Math.round(edge), 6);
    expect(Math.abs(at - scroll) * zoom).toBeLessThanOrEqual(0.5 + 1e-9);
  }
});

it('leaves a scroll that is already whole where it is', () => {
  expect(wholeScroll(485, 2, 411)).toBe(485);
  expect(wholeScroll(12.5, 2, 411)).toBe(12.5);
});

it('zooms from one whole size to the next, also from the middle of the slow-mo push-in', () => {
  expect([nextZoom(1, 1, 3), nextZoom(3, 1, 3), nextZoom(1, -1, 3), nextZoom(0.25, -1, 3)]).toEqual([2, 3, 0.5, 0.25]);
  expect([nextZoom(2.24, 1, 6), nextZoom(2.24, -1, 6)]).toEqual([3, 2]);
});
