import { expect, test, vi } from 'vitest';
import { dayOf, News, newsList, offerText, type Note } from './news';

const now = new Date(2026, 11, 25, 12).getTime(), at = (days: number) => new Date(now - days * 864e5).toISOString();
const note = (build: number, days: number, more: Partial<Note> = {}): Note => ({ build, date: at(days), in: 'editor', kind: 'new', title: `Note ${build}`, text: 'Text.', ...more });

test('days are named as people say them', () => {
  expect([0, 1, 2, 400].map((d) => dayOf(at(d), now))).toEqual(['Today', 'Yesterday', 'Wednesday 23 December', '20 November 2025']);
});
test('everything since last time stands first, however much it is', () => {
  const many = Array.from({ length: 50 }, (_, i) => note(100 - i, i / 10)), html = newsList(many, 60, 20, now), [fresh, rest] = html.split('</div>');
  expect(fresh.match(/<li>/g)!.length).toBe(40);
  expect(rest).not.toContain('<li>');
  expect(rest).toContain('Show older');
  const later = newsList(many, 60, 60, now);
  expect(later).toContain('Before that');
  expect(later).not.toContain('Show older');
});
test('with nothing new there is only the list', () => {
  const html = newsList([note(5, 0, { title: 'A <b>', in: 'game', kind: 'fixed' })], 5, 20, now);
  expect(html).not.toContain('last here');
  expect(html).toContain('A &#60;b&#62;');
  expect(html).toContain('In the game, Fixed');
});

test('an update says what it brings, as far as the app can tell', () => {
  expect(offerText({ ready: true, newApp: false, build: 9, notes: [note(9, 0), note(8, 0)] }, now).match(/<li>/g)!.length).toBe(2);
  expect(offerText({ ready: true, newApp: false, build: 9, notes: [] })).toContain('behind the scenes');
  expect(offerText({ ready: true, newApp: false })).toContain('once it is in'); // an app from before
  expect(offerText({ ready: false, newApp: true, notes: [] })).toContain('Get the new app');
});

test('it is unread until someone looks, and again after the next update', async () => {
  const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const open = async (build: object) => {
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(url === '/build.json' ? build : [note(9, 0), note(7, 1)])));
    const box = { addEventListener() {}, innerHTML: '', scrollTop: 0 }, news = new News(box as unknown as HTMLElement, storage, { app: () => undefined, update() {}, changed() {} });
    await news.start();
    return { news, box };
  };
  const first = await open({ build: 9, date: at(0), news: 9 });
  expect(first.news.unread).toBe(true);
  first.news.show();
  await vi.waitFor(() => expect(first.news.unread).toBe(false));
  expect(first.box.innerHTML.split('</div>').find((p) => p.includes('last here'))!.match(/<li>/g)!.length).toBe(1); // a newcomer isn't told the whole story
  expect((await open({ build: 10, news: 9 })).news.unread).toBe(false);
  expect((await open({ build: 12, news: 12 })).news.unread).toBe(true);
  expect((await open({ build: 12 })).news.unread).toBe(false); // from before the notes
  vi.unstubAllGlobals();
});
