// The level store of the Mac app (desktop/): work in progress in the app's own files, finished levels in the shared folder.

import type { Level } from '../world/levelFile';
import { BrowserStore, levelText, slug } from './store';

/** What desktop/preload.cjs offers the page. */
export interface Desktop {
  getItem(key: string): string | null;
  setItem(key: string, text: string): void;
  share(name: string, text: string): Promise<{ folder: string; replaced: boolean }>;
  /** The text of a file the person picks, or undefined if they change their mind. */
  pick(): Promise<string | undefined>;
}
declare global { interface Window { desktop?: Desktop } }

export class DesktopStore extends BrowserStore {
  constructor(private readonly app: Desktop) { super(false, app); }

  get deliverLabel() { return 'Save to the shared folder'; }

  async deliver(l: Level) {
    const { folder, replaced } = await this.app.share(`${slug(l.name)}.json`, levelText(l));
    return `Saved in “${folder}”.${replaced ? ' The version before it is in “Older versions”.' : ''}`;
  }

  pick = () => this.app.pick();
}
