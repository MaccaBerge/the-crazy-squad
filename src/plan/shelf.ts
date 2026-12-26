// The game plan in this editor: what it is now, what the shared project last had, and undo. No screen here, so it is tested without one.
// Undo takes back what was done here and leaves what someone else did meanwhile: a step keeps the plan before and after it, and is
// taken back the way two people's changes are put together (server/plan.ts).

import { equal, merged, Newer, noPlan, readPlan, type Plan } from '../../server/plan.ts';

/** As it is saved. `base`: what the project last had, if this is not the same. */
export interface KeptPlan { plan: unknown; turn: number; base?: unknown }
interface Step { was: string; /** Not written down until something else happens: typing goes on for a while. */ is?: string; name: string }
const MOST = 60, MOST_LETTERS = 20_000_000;

export class PlanShelf {
  now: Plan = noPlan();
  /** The project's number for the plan this was made from. 0: it has had none. */
  turn = 0;
  /** Why the plan is left alone: it is from a newer editor. */
  newer = '';
  past: Step[] = [];
  next: Step[] = [];
  private base: Plan = noPlan();
  /** In the middle of something: what others did waits. */
  busy: () => boolean = () => false;
  /** What others did is here. */
  came: () => void = () => {};
  /** What is to be saved here is not as it was. */
  keep: () => void = () => {};

  constructor(kept?: string | null) {
    if (!kept) return;
    const { plan, turn, base } = JSON.parse(kept) as KeptPlan;
    try { (this.now = readPlan(plan)), (this.turn = Number(turn) || 0), (this.base = base ? readPlan(base) : this.turn ? structuredClone(this.now) : noPlan()); } catch (e) { if (!(e instanceof Newer)) throw e; this.newer = e.message; }
  }
  get text(): string { return JSON.stringify({ plan: this.now, turn: this.turn, ...(this.changed ? { base: this.base } : {}) } satisfies KeptPlan); }
  /** Something here is not in the project yet. */
  get changed() { return !equal(this.now, this.base); }

  // ---------- undo ----------
  private seal() { const last = this.past.at(-1); if (last) last.is ??= JSON.stringify(this.now); return last?.is; }
  /** Something is about to change. `name`: what Undo calls it. */
  begin(name: string) {
    this.past.push({ was: this.seal() ?? JSON.stringify(this.now), name }), (this.next = []);
    for (let n = this.past.reduce((a, s) => a + s.was.length, 0); this.past.length > MOST || (n > MOST_LETTERS && this.past.length > 1);) n -= this.past.shift()!.was.length;
  }
  private back(from: Step[], to: Step[]): boolean {
    this.seal();
    const step = from.pop();
    if (!step) return false;
    const was = JSON.stringify(this.now);
    this.now = step.is === was ? JSON.parse(step.was) : merged(JSON.parse(step.is!), JSON.parse(step.was), this.now);
    to.push({ was, is: JSON.stringify(this.now), name: step.name });
    return true;
  }
  undo() { return this.back(this.past, this.next); }
  redo() { return this.back(this.next, this.past); }
  /** Another plan takes its place, from a file. */
  replace(p: Plan) { this.begin('open a plan'), (this.now = p); }
  /** What this plan lacks comes from a file, and what is written here stays. `was`: the plan the file was made from, so what nobody touched here is brought up to date. */
  add(p: Plan, was = noPlan()) { this.begin('add a plan'), (this.now = structuredClone(merged(this.now.eps.some((e) => was.eps.some((o) => o.id === e.id)) ? was : noPlan(), this.now, p))); }

  // ---------- the shared project ----------
  /** The project has this now. What was done here since is kept. */
  take(text: string, turn: number) {
    if (!text) return (this.base = noPlan()), void (this.turn = 0); // it has none, or was begun anew: everything here is new to it
    let theirs: Plan;
    try { theirs = readPlan(JSON.parse(text)); } catch (e) { return void (this.newer = (e as Error).message); }
    this.seal();
    const now = merged(this.base, this.now, theirs), other = !equal(now, this.now);
    (this.base = theirs), (this.turn = turn), this.keep();
    if (other) (this.now = structuredClone(now)), this.came();
  }
  /** The project took this. */
  sent(text: string, turn: number) { (this.base = JSON.parse(text)), (this.turn = turn), this.keep(); }
}
