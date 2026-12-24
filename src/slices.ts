// Work that takes long, done a little at a time, so nothing on screen waits for it.

export type Slices<T> = Generator<undefined, T>;
/** All of it at once. */
export function finish<T>(work: Slices<T>): T {
  for (;;) { const r = work.next(); if (r.done) return r.value; }
}
/** Goes on for so many ms, and always a little. The result once there is one. */
export function goOn<T>(work: Slices<T>, ms: number): { value: T } | undefined {
  const end = performance.now() + ms;
  do { const r = work.next(); if (r.done) return { value: r.value }; } while (performance.now() < end);
}
