// The Shortcuts page in Settings: every shortcut, to find and to change.

import { caps, COMMANDS, give, GROUPS, inGroup, keysNow, nameOfCommand, pressed, readChanges, taken, usual, whose, writeChanges, written, type Changes, type Command } from './shortcuts';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
/** What can't be changed, so there is always a way out. */
const FIXED = [['Two fingers', 'Move around, pinch to zoom'], ['Space + drag', 'Move around with a mouse'], ['Arrows', 'Hold to move around, or nudge what is picked'], [MAC ? '⌥ click' : 'Alt + click', "Use what's under the pointer"], [MAC ? '⌘ drag' : 'Ctrl + drag', 'Select: choose everything in a square'], [MAC ? '⇧ drag' : 'Shift + drag', 'Drag a copy away'], [MAC ? '⇧ drag or swipe up or down' : 'Shift + drag or wheel up or down', 'Erase: bigger or smaller'], [MAC ? '⌥ while dragging' : 'Alt while dragging', 'Move in finer steps'], [MAC ? '⇧' : 'Shift', 'Hold it to line up with the grid while you place, or once you drag'], ['Esc', 'Let go, close, or back from Play']];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (keys: string) => esc(written(keys, MAC));

export class KeysDialog {
  changes: Changes;
  /** The shortcut that is getting new keys, which of its keys they replace, and what is pressed so far. */
  private waits?: { for: Command; at: number; keys?: string };
  private said = '';

  constructor(private readonly root: HTMLElement, /** The small box that waits for the keys. */ private readonly box: HTMLDialogElement, private readonly storage: Storage, private readonly changed: () => void) {
    this.changes = readChanges(storage);
    root.innerHTML = '<div class="bar"><h2>Shortcuts</h2><button class="wide small" data-do="all">Reset all</button></div><p role="status"></p><input type="search" placeholder="Find a shortcut" aria-label="Find a shortcut" autocomplete="off" spellcheck="false"><div class="sets"></div>';
    root.addEventListener('input', () => this.draw());
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button[data-do]');
      if (b) this.click(b.dataset.do!, b.dataset.c as Command, +(b.dataset.at ?? 0));
    });
    root.addEventListener('keydown', (e) => {
      const { c, at } = (e.target as HTMLElement).dataset;
      if (c && at && (e.key === 'Delete' || e.key === 'Backspace')) e.preventDefault(), this.click('none', c as Command, +at);
    });
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
    box.addEventListener('close', () => { const c = this.waits?.for; this.waits = undefined; if (c) this.focus(c); });
    // Before anything else hears it: while the box is open, every key is an answer.
    addEventListener('keydown', (e) => { if (this.waits) this.key(e); }, true);
  }

  show() { (this.said = ''), (this.part<HTMLInputElement>('input').value = ''), this.draw(), (this.root.scrollTop = 0); }
  private part = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
  /** The first keys of a shortcut, as they are written, or nothing. */
  first(c: Command) { const [keys] = keysNow(this.changes)[c]; return keys ? written(keys, MAC) : ''; }

  private click(what: string, c: Command, at: number) {
    this.said = '';
    if (what === 'change') return this.ask(c, at);
    const own = keysNow(this.changes)[c];
    if (what === 'none' && own[at]) return this.keep(give(this.changes, c, own.filter((_, i) => i !== at)), `${nameOfCommand(c)} ${own.length > 1 ? `no longer has ${written(own[at], MAC)}` : 'has no shortcut'}.`, c);
    if (what === 'usual') return this.keep(give(this.changes, c, usual(c)), `${nameOfCommand(c)} has its usual shortcut again.`, c);
    if (what === 'all') return this.keep({}, 'All shortcuts are the usual ones again.');
  }
  private ask(c: Command, at: number) { (this.waits = { for: c, at }), this.drawBox(), this.box.showModal(), this.box.focus(); }
  /** Keys show in the box as they are pressed, as often as it takes. Return uses them, Esc leaves things as they were. */
  private key(e: KeyboardEvent) {
    const w = this.waits!, keys = pressed(e);
    e.preventDefault(), e.stopImmediatePropagation();
    if (e.repeat || !keys) return;
    if (keys === 'Escape') return this.box.close();
    if (keys === 'Enter' && w.keys) { // the first Return can be the shortcut itself
      if (!taken(w.keys)) this.set(w.for, w.at, w.keys), this.box.close();
      return;
    }
    w.keys = keys;
    this.drawBox();
  }
  private drawBox() {
    const { for: c, at, keys } = this.waits!, no = keys && taken(keys), other = keys && !no ? whose(keys, this.changes) : undefined, now = keysNow(this.changes)[c][at], ok = MAC ? 'Return' : 'Enter';
    this.box.innerHTML = `<h2 id="pressname">${nameOfCommand(c)}</h2><p>Press the keys you want, then ${ok}. Esc cancels.</p>
      <div class="caps">${keys ? caps(keys, MAC).map((k) => `<kbd>${esc(k)}</kbd>`).join('') : `<span>${now ? `Now ${show(now)}` : 'No keys yet'}</span>`}</div>
      <p role="status" class="${no || (other && other !== c) ? 'warn' : ''}">${!keys ? '' : no ? `${show(keys)} ${no}. Press something else.` : other && other !== c ? `Already used for “${nameOfCommand(other)}”. ${ok} moves it here.` : `${ok} to use ${show(keys)}`}</p>`;
  }
  private set(c: Command, at: number, keys: string) {
    const other = whose(keys, this.changes), own = [...keysNow(this.changes)[c]];
    own[at] = keys;
    this.keep(give(this.changes, c, own), `${nameOfCommand(c)} is now ${written(keys, MAC)}.${other && other !== c ? ` ${nameOfCommand(other)} no longer has it.` : ''}`, c);
  }
  private keep(changes: Changes, said: string, c?: Command) {
    (this.changes = changes), (this.said = said);
    try { writeChanges(this.storage, changes); } catch { this.said += ' It could not be saved, so it lasts until the editor closes.'; }
    this.changed(), this.draw(c);
  }

  /** The shortcut being worked on keeps the keyboard. */
  private focus(c: Command) { this.root.querySelector<HTMLElement>(`.key[data-c="${c}"]`)?.focus(); }
  private draw(at?: Command) {
    const now = keysNow(this.changes), { scrollTop } = this.root, q = this.part<HTMLInputElement>('input').value.trim().toLowerCase(), fits = (...words: string[]) => !q || words.some((w) => w.toLowerCase().includes(q));
    const set = (name: string, rows: string[]) => (rows.length ? `<section><h3>${name}</h3><ul>${rows.join('')}</ul></section>` : '');
    this.part('p').textContent = this.said || 'Click a shortcut to change it. Your choices stay on this computer.';
    this.part('[data-do=all]').hidden = !COMMANDS.some((c) => this.changes[c]);
    this.part('.sets').innerHTML = GROUPS.map((g) => set(g, inGroup(g).filter((c) => fits(nameOfCommand(c), g, ...now[c].map((k) => written(k, MAC)))).map((c) => this.row(c, now[c])))).join('')
      + set('Always the same', FIXED.filter((f) => fits(...f)).map(([k, what]) => `<li><span>${what}</span><b>${k}</b></li>`)) || '<p>No shortcut with that name.</p>';
    this.root.scrollTop = scrollTop;
    if (at) this.focus(at);
  }
  private row(c: Command, keys: string[]) {
    const name = nameOfCommand(c), label = (k: string) => `${name}: ${show(k)}`;
    const one = (k: string, i: number) => `<div class="cap"><button class="key" data-do="change" data-c="${c}" data-at="${i}" aria-label="${label(k)}. Change it" title="Change it">${show(k)}</button><button class="off" data-do="none" data-c="${c}" data-at="${i}" tabindex="-1" aria-label="${label(k)}. Remove it" title="Remove it"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
    return `<li><span>${name}</span>${this.changes[c] || !keys.length ? `<button class="tiny" data-do="usual" data-c="${c}" aria-label="${name}: back to the usual shortcut" title="Back to ${usual(c).map(show).join(' or ')}"><svg viewBox="0 0 24 24"><path d="M5 5v5h5M5.5 10a7.5 7.5 0 1 1-.6 5"/></svg></button>` : ''}
      ${keys.length === 1 ? `<button class="tiny more" data-do="change" data-c="${c}" data-at="1" aria-label="${name}: add another shortcut" title="Add another"><svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg></button>` : ''}${keys.map(one).join('') || `<button class="key none" data-do="change" data-c="${c}" aria-label="${name}: no shortcut. Choose one">None</button>`}</li>`;
  }
}
