// Bugs and ideas: tell what is wrong, could be better or is missing, and see how it goes. They lie in the shared project
// (server/project.ts), which decides who may do what. What is being written stays on this computer until it is sent.

import type { Answer, Kind, Report } from '../../server/access';
import { letters } from '../../server/pack';
import type { Shared } from '../project/sync';
import { esc } from './html';
import { when } from './projectDialog';

const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const KINDS: Record<Kind, [name: string, about: string, ask: string]> = {
  bug: ['Something is wrong', 'It breaks, or does something odd', 'What did you do, and what happened?'],
  flaw: ['Could be better', 'It works, but something about it bothers you', 'What is it about, and what would be better?'],
  idea: ['Something is missing', 'A tool or a feature you wish for', 'What would you like to be able to do?'],
};
const ANSWERS: Record<Answer, string> = { new: 'New', planned: 'Planned', done: 'Done', no: 'Not now' };
const finished = (r: Report) => r.answer === 'done' || r.answer === 'no';

/** Those that are open, as text to hand to someone who builds the editor and the game. */
export const asText = (list: readonly Report[]) => list.filter((r) => !finished(r)).map((r) => `${KINDS[r.kind][0]} (${r.by}, ${new Date(r.at).toISOString().slice(0, 10)}, ${ANSWERS[r.answer].toLowerCase()}${r.picture ? ', has a picture' : ''})\n${r.text}${r.where ? `\n[${r.where}]` : ''}${r.note ? `\nAnswer: ${r.note}` : ''}`).join('\n\n');

const WIDEST = 1600, MOST = 640_000; // px, and bytes: the service takes 900,000 letters
async function packed(bmp: CanvasImageSource, w: number, h: number): Promise<Blob> {
  for (let wide = WIDEST; ; wide *= 0.7) {
    const k = Math.min(1, wide / Math.max(w, h)), c = new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const made = await c.convertToBlob({ type: 'image/webp', quality: 0.85 });
    if (made.size <= MOST) return made;
  }
}
/** What these canvases show, the first one at the back. They are read before this returns, as a WebGL one is empty after its frame. */
export function pictureOf(all: readonly HTMLCanvasElement[]): Promise<Blob> {
  const boxes = all.map((c) => c.getBoundingClientRect()), { clientWidth: w, clientHeight: h } = all[0].ownerDocument.documentElement, k = Math.min(devicePixelRatio, WIDEST / Math.max(w, h)), to = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)), pen = to.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  all.forEach((c, i) => { const b = boxes[i]; if (b.width && c.width) pen.drawImage(c, b.x * k, b.y * k, b.width * k, b.height * k); });
  return packed(to, to.width, to.height);
}

/** `id`: a new one with every change, so the same words sent twice are there once, and other words are never taken for the same. */
interface Draft { id: string; kind: Kind; text: string; where: string }
export interface ReportHooks {
  /** What this person is at. */ where(): string;
  /** What they see. */ picture(): Promise<Blob | undefined>;
  join(): void; closed(): void; /** What is new may have been seen. */ seen(): void;
}
const DRAFT = 'crazy-squad/report', SEEN = 'crazy-squad/reports-seen';

export class ReportDialog {
  private draft?: Draft;
  private pic?: { file: Blob; url: string };
  private writing = false;
  private done = false; // looking at the finished ones
  private at?: string; // the one that is unfolded
  private sure = false; // the next click really removes it
  private said = '';
  private busy = false;
  private since = 0; // what was seen before the window opened, so what is new stays marked
  private readonly pictures = new Map<string, string>();
  private readonly box = document.createElement('div');

  constructor(private readonly root: HTMLDialogElement, private readonly shared: Shared, private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, private readonly on: ReportHooks) {
    try { const d = JSON.parse(storage.getItem(DRAFT) ?? 'null') as Draft | null; if (d?.text && d.kind in KINDS) this.draft = d; } catch { /* nothing was being written */ }
    root.innerHTML = `<header><h2 id="reportstitle">Bugs and ideas</h2><button class="tiny" data-do="close" aria-label="Close" title="Close">${CROSS}</button></header>`;
    this.box.className = 'page', root.append(this.box);
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close();
      const b = (e.target as Element).closest<HTMLElement>('[data-do]');
      if (b) void this.act(b.dataset.do!, b.dataset.v ?? '');
    });
    root.addEventListener('submit', (e) => { e.preventDefault(); void this.act('send', ''); });
    root.addEventListener('input', (e) => { const t = e.target as HTMLElement; if (t.id === 'reporttext') this.write({ text: (t as HTMLTextAreaElement).value }), (this.box.querySelector<HTMLButtonElement>('.go')!.disabled = !this.draft!.text.trim()); });
    root.addEventListener('change', (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void this.take(f); });
    root.addEventListener('paste', (e) => { const f = [...e.clipboardData?.files ?? []].find((k) => k.type.startsWith('image/')); if (f && this.writing) e.preventDefault(), void this.take(f); });
    root.addEventListener('close', () => { (this.said = ''), (this.sure = false), this.see(), on.closed(); });
  }
  get open() { return this.root.open; }
  private get seen() { return Number(this.storage.getItem(SEEN)) || 0; }
  /** How many are new to this person. */
  get fresh() { return this.shared.newReports(this.seen).length; }
  private see() {
    const turn = this.shared.reports?.turn ?? 0;
    if (turn > this.seen && !this.writing) try { this.storage.setItem(SEEN, `${turn}`); } catch { /* they are new again next time */ }
    this.on.seen();
  }

  /** `now`: to write about what is happening, rather than to look at the list. What was begun before comes first either way. */
  async show(now = false) {
    (this.since = this.seen), (this.writing = !!this.shared.me && (now || !!this.draft));
    if (this.writing && !this.draft) await this.begin('bug');
    if (this.root.open) return;
    this.root.showModal(), this.draw();
    if (!this.writing) this.see();
    this.focus();
  }
  /** Something came from the project. A field someone types in is left alone. */
  refresh() { if (!this.open || this.writing || document.activeElement instanceof HTMLTextAreaElement) return; this.draw(), this.see(); }

  private focus() { this.box.querySelector<HTMLElement>('#reporttext')?.focus(); }
  private write(more: Partial<Draft>) {
    this.draft = { ...this.draft!, ...more, id: crypto.randomUUID() };
    try { if (this.draft.text.trim()) this.storage.setItem(DRAFT, JSON.stringify(this.draft)); else this.storage.removeItem(DRAFT); } catch { /* it stays while the editor is open */ }
  }
  private async begin(kind: Kind) {
    this.draft = { id: crypto.randomUUID(), kind, text: '', where: this.on.where() };
    this.setPicture(await this.on.picture().catch((e) => void console.warn('No picture could be taken:', e)));
  }
  private setPicture(file?: Blob) { if (this.pic) URL.revokeObjectURL(this.pic.url); this.pic = file && { file, url: URL.createObjectURL(file) }; }
  private async take(file: File) {
    try { const bmp = await createImageBitmap(file); this.setPicture(await packed(bmp, bmp.width, bmp.height)), bmp.close(), this.write({}), (this.said = ''); } catch { this.said = 'That is not a picture the editor can read.'; }
    this.draw();
  }
  private letGo() { (this.draft = undefined), this.setPicture(), this.storage.removeItem(DRAFT), (this.writing = false); }

  private async act(what: string, v: string) {
    const { shared } = this;
    if (what === 'close') return this.root.close();
    if (what === 'join') return this.root.close(), this.on.join();
    if (what === 'file') return this.box.querySelector<HTMLInputElement>('[type=file]')!.click();
    if (this.busy) return;
    if (what === 'drop' && !this.sure) return (this.sure = true), this.draw();
    const note = this.box.querySelector<HTMLTextAreaElement>('#reportnote')?.value;
    (this.busy = true), (this.said = ''), (this.sure = false);
    try {
      if (what === 'begin') this.draft?.text ? this.write({ kind: v as Kind }) : await this.begin(v as Kind), (this.writing = true);
      if (what === 'back') this.writing = false;
      if (what === 'kind') this.write({ kind: v as Kind });
      if (what === 'nopic') this.setPicture(), this.write({});
      if (what === 'pic') this.setPicture(await this.on.picture()), this.write({ where: this.on.where() });
      if (what === 'cancel') this.letGo();
      if (what === 'send') await this.send();
      if (what === 'open' || what === 'finished') (this.done = what === 'finished'), (this.at = undefined);
      if (what === 'show') this.at = this.at === v ? undefined : v;
      if (what === 'copy') await navigator.clipboard.writeText(asText(shared.reports!.reports)), (this.said = 'Copied. Paste it to Claude, or anywhere.');
      if (what === 'answer') await shared.do('POST', `reports/${this.at}/answer`, { answer: v, note }), (this.said = v === 'done' || v === 'no' ? 'It is among the finished ones now.' : 'Your answer is saved.');
      if (what === 'drop') await shared.do('DELETE', `reports/${this.at}`), (this.at = undefined), (this.said = 'It is removed.');
    } catch (e) {
      this.said = `${(e as Error).message}${what === 'send' ? ' What you wrote is kept here.' : ''}`;
      if (what === 'answer') { this.busy = false; const { said } = this, typed = this.box.querySelector('[role=status]'); if (typed) return void (typed.textContent = said); } // the words in the answer stay
    }
    (this.busy = false), this.draw(), this.see();
    if (['begin', 'kind', 'pic', 'nopic'].includes(what)) this.focus();
    if (what === 'show') void this.fetch();
  }
  private async send() {
    const d = this.draft!, go = this.box.querySelector<HTMLButtonElement>('.go')!;
    if (!d.text.trim()) throw new Error('Write a few words first.');
    (go.disabled = true), (go.textContent = 'Sending…');
    await this.shared.do('PUT', `reports/${d.id}`, { kind: d.kind, text: d.text, where: d.where, ...(this.pic ? { picture: letters(new Uint8Array(await this.pic.file.arrayBuffer())) } : {}) });
    this.letGo(), (this.done = false), (this.said = 'Thank you, it is sent. The answer comes here.');
  }
  /** The picture of the one that is unfolded. */
  private async fetch() {
    const id = this.at;
    if (!id || this.pictures.has(id) || !this.shared.reports?.reports.find((r) => r.id === id)?.picture) return;
    try { this.pictures.set(id, `data:image/webp;base64,${(await this.shared.get<{ data: string }>(`reports/${id}/picture`)).data}`); } catch { return; }
    const img = this.box.querySelector<HTMLImageElement>('img[data-of]');
    if (img?.dataset.of === id) (img.src = this.pictures.get(id)!), (img.hidden = false);
  }

  // ---------- what it shows ----------
  private draw() {
    const { box } = this, { scrollTop } = box, held = (document.activeElement as HTMLElement | null)?.dataset;
    box.innerHTML = `<p role="status">${esc(this.said)}</p>${!this.shared.me ? '<p>Bugs and ideas are in the shared project. Join it first.</p><div class="row"><button class="wide go" data-do="join">Join</button></div>' : this.writing ? this.form() : this.list()}`;
    box.scrollTop = scrollTop;
    if (held?.do) [...box.querySelectorAll<HTMLElement>('[data-do]')].find((b) => b.dataset.do === held.do && b.dataset.v === held.v)?.focus();
  }
  private form(): string {
    const { kind, text, where } = this.draft!;
    return `<form><div class="seg" role="group" aria-label="What kind">${Object.entries(KINDS).map(([k, [name]]) => `<button type="button" data-do="kind" data-v="${k}" aria-pressed="${k === kind}">${name}</button>`).join('')}</div>
      <textarea id="reporttext" rows="6" maxlength="4000" aria-label="${KINDS[kind][2]}" placeholder="${KINDS[kind][2]}">${esc(text)}</textarea>
      ${this.pic ? `<img src="${this.pic.url}" alt="The picture that goes with it">` : ''}
      <div class="row">${this.pic ? '<button type="button" class="wide" data-do="nopic">Leave the picture out</button>' : '<button type="button" class="wide" data-do="pic">Picture of the level now</button>'}<button type="button" class="wide" data-do="file">Choose another picture</button><input type="file" accept="image/*" hidden></div>
      <small>You can paste a picture too. This goes with it: ${esc(where)}.</small>
      <div class="row"><button type="button" class="wide" data-do="back">See the list</button><span class="fill"></span><button type="button" class="wide" data-do="cancel">Cancel</button><button class="wide go"${text.trim() ? '' : ' disabled'}>Send</button></div></form>`;
  }
  private list(): string {
    const { shared, done } = this, all = shared.reports?.reports;
    const kinds = `<div class="tells">${Object.entries(KINDS).map(([k, [name, about]]) => `<button data-do="begin" data-v="${k}">${name}<small>${about}</small></button>`).join('')}</div>`;
    if (!all) return `${kinds}<p>${shared.state === 'offline' ? 'The shared project can\'t be reached now.' : 'Looking them up…'}</p>`;
    const open = all.filter((r) => !finished(r)), rows = done ? all.filter(finished) : open;
    return `${kinds}<div class="seg" role="group" aria-label="Which ones"><button data-do="open" aria-pressed="${!done}">Open (${open.length})</button><button data-do="finished" aria-pressed="${done}">Finished (${all.length - open.length})</button></div>
      <div class="reports">${rows.map((r) => this.row(r)).join('') || `<p>${done ? 'Nothing is finished yet.' : 'Nothing is open.'}</p>`}</div>
      ${!done && open.length && shared.me!.role === 'admin' ? '<div class="row"><button class="wide" data-do="copy">Copy all the open ones as text</button></div>' : ''}`;
  }
  private row(r: Report): string {
    const on = r.id === this.at, admin = this.shared.me!.role === 'admin', fresh = r.news && r.turn > this.since, url = this.pictures.get(r.id);
    return `<div class="report"><button data-do="show" data-v="${r.id}" aria-expanded="${on}"><span><b>${esc(on ? KINDS[r.kind][0] : r.text.split('\n')[0])}</b><small>${on ? '' : `${KINDS[r.kind][0]}. `}${esc(r.by)}, ${esc(when(r.at))}</small></span>${fresh ? '<i class="word fresh">New to you</i>' : ''}<i class="word ${r.answer}">${ANSWERS[r.answer]}</i></button>${!on ? '' : `<div>
      <p>${esc(r.text)}</p>${!admin && r.note ? `<blockquote>${esc(r.note)}</blockquote>` : ''}${r.picture ? `<img data-of="${r.id}" alt="What it looked like" ${url ? `src="${url}"` : 'hidden'}>` : ''}${r.where ? `<small>${esc(r.where)}</small>` : ''}
      ${admin ? `<textarea id="reportnote" rows="2" maxlength="1000" aria-label="Your answer" placeholder="Your answer, if you like. Then press how it goes">${esc(r.note)}</textarea><div class="seg" role="group" aria-label="How it goes">${Object.entries(ANSWERS).map(([k, name]) => `<button data-do="answer" data-v="${k}" aria-pressed="${k === r.answer}">${name}</button>`).join('')}</div>` : ''}
      ${admin || r.mine ? `<div class="row"><button class="wide danger" data-do="drop">${this.sure ? 'Really remove it?' : 'Remove'}</button></div>` : ''}</div>`}</div>`;
  }
}
