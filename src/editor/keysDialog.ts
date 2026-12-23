// Editor settings: how the editor works for the person at this computer, not anything in a level. It holds the shortcuts, to see and to change.

import { COMMANDS, give, GROUPS, inGroup, keysNow, nameOfCommand, pressed, readChanges, taken, usual, whose, writeChanges, written, type Changes, type Command } from './shortcuts';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
/** What can't be changed, so there is always a way out. */
const FIXED = [['Two fingers', 'Move around, pinch to zoom'], ['Space + drag', 'Move around with a mouse'], ['Arrows', 'Move around, or nudge the picked plant'], [MAC ? '⌥ click' : 'Alt + click', "Use what's under the pointer"], [MAC ? '⇧ drag' : 'Shift + drag', 'A plant stays in the middle of a tile'], ['Esc', 'Let go, close, or back from Play']];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (keys: string) => esc(written(keys, MAC));

export class KeysDialog {
  changes: Changes;
  /** The shortcut that waits for new keys: which of its keys they replace, and the ones pressed if another shortcut has them. */
  private waits?: { for: Command; at: number; wants?: string; no?: string };
  private said = '';

  constructor(private readonly root: HTMLDialogElement, private readonly storage: Storage, private readonly changed: () => void) {
    this.changes = readChanges(storage);
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close(); // beside it
      const b = (e.target as Element).closest<HTMLElement>('button[data-do]');
      if (b) this.click(b.dataset.do!, b.dataset.c as Command, +(b.dataset.at ?? 0));
    });
    root.addEventListener('close', () => { this.waits = undefined; document.getElementById('view')!.focus(); }); // the keyboard goes back to the level
    // Before anything else hears it: while a shortcut waits, every key is an answer.
    addEventListener('keydown', (e) => { if (this.shown && this.waits) this.key(e); }, true);
  }

  get shown() { return this.root.open; }
  open() { (this.waits = undefined), (this.said = ''), this.draw(), this.root.showModal(), (this.root.scrollTop = 0); }
  /** The first keys of a shortcut, as they are written, or nothing. */
  first(c: Command) { const [keys] = keysNow(this.changes)[c]; return keys ? written(keys, MAC) : ''; }

  private click(what: string, c: Command, at: number) {
    if (what === 'close') return this.root.close();
    this.said = '';
    const now = keysNow(this.changes), w = this.waits;
    if (what === 'change') this.waits = { for: c, at };
    if (what === 'cancel') this.waits = undefined;
    if (what === 'use' && w?.wants) return this.set(w.for, w.at, w.wants);
    if (what === 'none' && w) return this.keep(give(this.changes, w.for, now[w.for].filter((_, i) => i !== w.at)), `${nameOfCommand(w.for)} has ${now[w.for].length > 1 ? 'one shortcut less' : 'no shortcut'}.`, w.for);
    if (what === 'usual') return this.keep(give(this.changes, c, usual(c)), `${nameOfCommand(c)} has its usual shortcut again.`, c);
    if (what === 'all') return this.keep({}, 'All shortcuts are the usual ones again.');
    this.draw(w?.for ?? c);
  }
  private key(e: KeyboardEvent) {
    const w = this.waits!, onButton = (e.target as Element).matches?.('[data-do=use], [data-do=none], [data-do=cancel]');
    if (e.key === 'Tab' || (onButton && (e.key === 'Enter' || e.key === ' '))) return; // to reach the buttons without a mouse
    e.preventDefault(), e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.key === 'Escape') return this.click('cancel', w.for, 0);
    const keys = pressed(e);
    if (!keys) return;
    const no = taken(keys), other = whose(keys, this.changes);
    if (!no && (!other || other === w.for)) return this.set(w.for, w.at, keys);
    this.waits = no ? { for: w.for, at: w.at, no: `${show(keys)} ${no}. Try something else.` } : { for: w.for, at: w.at, wants: keys };
    this.draw(w.for);
  }
  private set(c: Command, at: number, keys: string) {
    const other = whose(keys, this.changes), own = [...keysNow(this.changes)[c]];
    own[at] = keys;
    this.keep(give(this.changes, c, own), `${nameOfCommand(c)} is now ${written(keys, MAC)}.${other && other !== c ? ` ${nameOfCommand(other)} no longer has it.` : ''}`, c);
  }
  private keep(changes: Changes, said: string, c?: Command) {
    (this.changes = changes), (this.waits = undefined), (this.said = said);
    try { writeChanges(this.storage, changes); } catch { this.said += ' It could not be saved, so it lasts until the editor closes.'; }
    this.changed(), this.draw(c);
  }

  /** `at`: the shortcut being worked on keeps the keyboard. */
  private draw(at?: Command) {
    const now = keysNow(this.changes), { scrollTop } = this.root, changed = COMMANDS.some((c) => this.changes[c]);
    this.root.innerHTML = `<header><div class="bar"><h2 id="prefstitle">Editor settings</h2><button class="tiny" data-do="close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
      <div class="bar"><p role="status">${esc(this.said) || 'Click a shortcut to change it. Your choices stay on this computer.'}</p>${changed ? '<button class="wide" data-do="all">Reset all</button>' : ''}</div></header>
      <h3>Shortcuts</h3><div class="sets">${GROUPS.map((g) => `<section><h4>${g}</h4><ul>${inGroup(g).map((c) => this.row(c, now[c])).join('')}</ul></section>`).join('')}
      <section><h4>Always the same</h4><ul>${FIXED.map(([k, what]) => `<li><span>${what}</span><b>${k}</b></li>`).join('')}</ul></section></div>`;
    this.root.scrollTop = scrollTop;
    if (at) (this.root.querySelector<HTMLElement>('.waits') ?? this.root.querySelector<HTMLElement>(`.key[data-c="${at}"]`))?.focus();
  }
  private row(c: Command, keys: string[]) {
    const name = nameOfCommand(c), w = this.waits;
    if (w?.for === c) return `<li class="waits" tabindex="-1"><span>${name}</span><p role="alert">${w.wants ? `${show(w.wants)} is used for “${nameOfCommand(whose(w.wants, this.changes)!)}”.` : w.no ?? 'Press the new keys.'}</p>
      <div class="row">${w.wants ? '<button class="wide" data-do="use">Use it here instead</button>' : keys[w.at] ? '<button class="wide" data-do="none">Remove</button>' : ''}<button class="wide" data-do="cancel">Cancel</button></div></li>`;
    const one = (k: string, i: number) => `<button class="key" data-do="change" data-c="${c}" data-at="${i}" aria-label="${name}: ${show(k)}. Change it">${show(k)}</button>`;
    return `<li><span>${name}</span>${this.changes[c] || !keys.length ? `<button class="tiny" data-do="usual" data-c="${c}" aria-label="${name}: back to the usual shortcut" title="Back to ${usual(c).map(show).join(' or ')}"><svg viewBox="0 0 24 24"><path d="M5 5v5h5M5.5 10a7.5 7.5 0 1 1-.6 5"/></svg></button>` : ''}
      ${keys.length === 1 ? `<button class="tiny more" data-do="change" data-c="${c}" data-at="1" aria-label="${name}: add another shortcut" title="Add another"><svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg></button>` : ''}${keys.map(one).join('') || `<button class="key none" data-do="change" data-c="${c}" aria-label="${name}: no shortcut. Choose one">None</button>`}</li>`;
  }
}
