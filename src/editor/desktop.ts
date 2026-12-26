// The level store of the Mac app (desktop/): work in progress in the app's own files, and the shared folder.

import type { MenuList } from './appMenu';
import type { Note } from './news';
import type { Link } from '../project/link';
import type { Packer } from '../project/packer';
import type { Level } from '../world/levelFile';
import { BrowserStore, levelText, slug, type OtherPlace } from './store';

/** What desktop/preload.cjs offers the page. */
export interface Desktop {
  getItem(key: string): string | null;
  setItem(key: string, text: string): void;
  share(name: string, text: string): Promise<{ folder: string; replaced: boolean }>;
  /** The text of a file the person picks, or undefined if they change their mind. */
  pick(): Promise<string | undefined>;
  // The first app had no updates, so it may lack these.
  /** The editor is up: an update that never says so is undone. */
  started?(): Promise<void>;
  /** Calls `show` now and whenever it changes. `ready`: a new version is here. `newApp`: it needs a new app first. An app from before the window with
   * the notes tells only those two. */
  onUpdate?(show: (state: Update) => void): Promise<void>;
  update?(): Promise<void>;
  /** The art folder: an inbox for new art, and the library. An app from before the art library lacks it. */
  art?: ArtFolder;
  /** The menus at the top of the screen. An app from before the page filled them in lacks this. */
  menu?: {
    show(list: MenuList[]): Promise<void>;
    onPick(run: (id: string) => void): void;
    /** Undo or redo in the words being typed. */
    edit(what: 'undo' | 'redo'): Promise<void>;
  };
  /** The shared project. An app from before it lacks this. */
  project?: Link;
  /** GitHub. An app from before it lacks this. */
  github?: {
    who(): Promise<string | undefined>;
    /** Opens GitHub in the browser, and returns the code to type there. `onChange` tells how it ended. */
    connect(client: string): Promise<string>;
    cancel(): Promise<void>;
    disconnect(): Promise<void>;
    /** Puts assets in a pull request. `left`: names of those GitHub has a newer version of. */
    send(assets: { id: string; name: string; text: string; png: Uint8Array }[]): Promise<{ sent: string[]; left: string[]; number?: number }>;
    /** Puts a level in a pull request, with the art it needs. `number`: none when the game has it all already. An app from before this lacks it. */
    put?(level: { file: string; name: string; text: string; art: { id: string; name: string; text: string; png: Uint8Array }[] }): Promise<{ number?: number }>;
    show(number: number): Promise<void>;
    onChange(show: (state: { who?: string; error?: string }) => void): void;
  };
}
/** `build` and `notes`: the version that waits, and what it brings. */
export interface Update { ready: boolean; newApp: boolean; build?: number; notes?: Note[] }
/** A package as it lies in the art folder. `name`: where its files are in there, without .png or .json. */
export interface ArtParcel { name: string; stem: string; text?: string; png?: Uint8Array<ArrayBuffer> }
export interface ArtFolder {
  /** The name of the folder, if one is chosen and there. */
  folder(): Promise<string | undefined>;
  choose(): Promise<string | undefined>;
  read(where: 'inbox' | 'library'): Promise<ArtParcel[]>;
  /** Puts an asset in the library folder. */
  keep(id: string, text: string, png: Uint8Array): Promise<void>;
  /** Moves packages out of the inbox, to the folder "done". Nothing is deleted. */
  done(names: string[]): Promise<void>;
  /** Calls `changed` when something in the inbox changes. */
  watch(changed: () => void): void;
}
declare global { interface Window { desktop?: Desktop } }

export class DesktopStore extends BrowserStore {
  constructor(private readonly app: Desktop, packer?: Packer) { super(false, app, packer); }

  /** How levels were shared before the shared project. */
  get other(): OtherPlace {
    return {
      name: 'Shared folder', about: 'The old way to share: puts the open level in the folder. It doesn\'t go to the shared project', button: 'Save to the folder',
      save: async (l) => {
        const { folder, replaced } = await this.app.share(`${slug(l.name)}.json`, levelText(l));
        return `“${l.name}” is saved in “${folder}”.${replaced ? ' The version before it is in “Older versions”.' : ''}`;
      },
    };
  }

  pick = () => this.app.pick();
}
