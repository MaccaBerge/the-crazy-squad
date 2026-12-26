// The way from the editor to the game plan: keeps it on this computer, draws the pictures of the levels for it, and opens its
// window. The window and all that belongs to it is only loaded when it is first needed.

import type { Art } from '../editor/art';
import { glimpse } from '../editor/miniature';
import type { Level } from '../world/levelFile';
import { PlanFiles, type Ask } from './files';
import { PlanShelf } from './shelf';
import type { Host, PlanWindow } from './window';

const KEY = 'crazy-squad/plan', WIDE = 480, HIGH = 300; // px: a level on a card

export interface Editor extends Pick<Host, 'me' | 'levels' | 'open' | 'make' | 'closed'> {
  root: HTMLDialogElement; art: Art; /** A level, and which version of it if it is the open one. */ level(id: string): { level: Level; version?: number } | undefined;
  /** Asks the shared project, when this editor is signed in to it. */ ask(): Ask | undefined;
  /** The plan was changed here, or by someone else. */ changed(here: boolean): void;
}

/** The plan as this browser kept it. What can't be read is put aside, never thrown away. */
function kept(): PlanShelf {
  const text = localStorage.getItem(KEY);
  try { return new PlanShelf(text); } catch (e) {
    console.error('The game plan here could not be read:', e);
    try { localStorage.setItem(`${KEY}-unread`, text!); } catch { /* it stays where it is until something new is saved */ }
    return new PlanShelf();
  }
}

export class PlanDoor {
  readonly shelf = kept();
  readonly files: PlanFiles;
  private window?: PlanWindow;
  private loading?: Promise<PlanWindow>;
  private saving = 0;
  private readonly pics = new Map<string, { level: Level; version?: number; url: string }>();
  private readonly wait = new Set<string>();

  constructor(private readonly editor: Editor) {
    this.files = new PlanFiles(() => editor.ask(), () => this.window?.refresh());
    (this.shelf.busy = () => this.window?.busy() ?? false), (this.shelf.keep = () => this.save()), (this.shelf.came = () => { this.window?.refresh(), editor.changed(false); });
    addEventListener('pagehide', () => this.saveNow());
  }

  // ---------- keeping it ----------
  /** Soon after a change, not at every letter. */
  private save() { this.saving ||= window.setTimeout(() => this.saveNow(), 400); }
  private saveNow() {
    if (!this.saving) return;
    clearTimeout(this.saving), (this.saving = 0);
    if (!this.shelf.newer) try { localStorage.setItem(KEY, this.shelf.text); } catch (e) { console.error('The game plan could not be saved here:', e); }
  }
  /** Something in it was changed by hand. */
  touched() { this.save(), this.editor.changed(true); }
  /** Changes it from outside the window. `name`: what Undo calls it. */
  change(name: string, how: () => void) { this.shelf.begin(name), how(), this.touched(), this.refresh(); }
  undo() { if (this.shelf.undo()) this.touched(), this.refresh(); }

  // ---------- the pictures ----------
  /** Where a picture of the level is. '' until there is one: then the window is told. An old one until the new one is there. */
  private pic(id: string): string {
    const now = this.editor.level(id), was = this.pics.get(id);
    if (now && (was?.level !== now.level || was.version !== now.version)) { if (!this.wait.size) requestAnimationFrame(() => this.draw()); this.wait.add(id); }
    return was?.url ?? '';
  }
  /** One in a frame, so the plan is there at once. */
  private draw() {
    const [id] = this.wait, now = id === undefined ? undefined : this.editor.level(id);
    if (id === undefined) return;
    if (now) {
      const c = document.createElement('canvas');
      (c.width = WIDE), (c.height = HIGH), glimpse(c, now.level, this.editor.art);
      c.toBlob((b) => {
        if (!b) return;
        const was = this.pics.get(id)?.url, url = URL.createObjectURL(b);
        this.pics.set(id, { ...now, url }), this.window?.pictured(id, url);
        if (was) setTimeout(() => URL.revokeObjectURL(was), 10_000);
      }, 'image/webp', .85);
    }
    this.wait.delete(id);
    if (this.wait.size) requestAnimationFrame(() => this.draw());
  }

  // ---------- the window ----------
  get isOpen() { return this.editor.root.open; }
  private load() {
    return (this.loading ??= import('./window').then(({ planWindow }) => (this.window = planWindow(this.editor.root, {
      shelf: this.shelf, files: this.files, me: this.editor.me, levels: this.editor.levels, open: this.editor.open, make: this.editor.make, closed: this.editor.closed, pic: (id) => this.pic(id), changed: () => this.touched(),
    }))).catch((e) => { this.loading = undefined; throw e; }));
  }
  async open() { (await this.load()).show(); }
  async showEpisode(id: string) { (await this.load()).showEpisode(id); }
  async showCard(id: string) { (await this.load()).showCard(id); }
  /** What is planned for a level, drawn in `at` and kept right there. */
  async beside(at: HTMLElement, level: string) { (await this.load()).beside(at, level); }
  refresh() { this.window?.refresh(); }
  do(what: 'undo' | 'redo' | 'find') { this.window?.do(what); }
}
