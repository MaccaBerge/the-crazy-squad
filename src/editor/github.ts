// Sending approved art to GitHub from the Mac app. The app holds the key and does the talking (desktop/github.mjs); this
// knows what has been sent, and what to show.

import type { Card } from '../library/card';
import type { Desktop } from './desktop';

/** The app's Client ID on GitHub: Settings, Developer settings, GitHub Apps, Crazy Squad Editor. Not a secret. */
export const CLIENT = 'Iv23lis94gjkdMz7Qs0Q';
const SENT = 'crazy-squad/art-sent'; // { id: the version that was sent }

export class Hub {
  who?: string;
  /** The code to type on GitHub, while signing in. */
  code?: string;
  /** The pull request with what was sent last. */
  number?: number;

  constructor(private readonly app: NonNullable<Desktop['github']>, private readonly changed: (said?: string) => void, private readonly client = CLIENT) {
    app.onChange(({ who, error }) => { (this.code = undefined), (this.who = who ?? this.who), changed(error ?? `Connected as ${who}.`); });
    void app.who().then((who) => { (this.who = who), changed(); }).catch(() => {});
  }
  /** Nothing to connect to before the app is registered. */
  get ready() { return !!this.client; }
  async connect() { this.code = await this.app.connect(this.client); }
  async cancel() { (this.code = undefined), await this.app.cancel(); }
  async disconnect() { await this.app.disconnect(), (this.who = undefined); }
  show() { return this.app.show(this.number!); }

  private sent(): Record<string, number> { try { return JSON.parse(localStorage.getItem(SENT) ?? '{}'); } catch { return {}; } }
  isSent = (c: Card) => this.sent()[c.id] === c.rev;
  /** Sends them, and says how it went. */
  async send(cards: readonly Card[], files: (c: Card) => Promise<{ text: string; png: Uint8Array }>): Promise<string> {
    try {
      const { sent, left, number } = await this.app.send(await Promise.all(cards.map(async (c) => ({ id: c.id, name: c.name, ...await files(c) }))));
      this.number = number;
      localStorage.setItem(SENT, JSON.stringify({ ...this.sent(), ...Object.fromEntries(cards.filter((c) => sent.includes(c.id)).map((c) => [c.id, c.rev])) }));
      const well = !sent.length ? '' : `${sent.length === 1 ? '1 is' : `${sent.length} are`} on GitHub, and in the game once the pull request is merged.`;
      return [well, left.length ? `GitHub has a newer version of ${left.slice(0, 3).join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}, so that was not sent.` : ''].filter(Boolean).join(' ');
    } catch (e) {
      this.who = await this.app.who().catch(() => undefined); // it may have been signed out
      throw e;
    }
  }
}
