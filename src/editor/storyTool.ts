// What the Story tool does to the level: the settings of a scene or a puzzle, and links made by clicking the level.
// No screen, so every rule has a test (storyTool.test.ts). main.ts wires it to the pointer and the panel.

import type { Level, Thing } from '../world/levelFile';
import { gateRow, idOf, isDoor, isPuzzle, STEPS, type Start, type Step } from '../world/story';
import type { Cell } from './edit';
import type { Aim } from './storyPanel';

const fresh = (l: Level, what: Step['do']): Step => {
  // With one gate in the level there is nothing to choose.
  const gates = l.things.filter((t) => isDoor(t.kind)), only = gates.length && gateRow(l.things, idOf(l.things, gates[0])).length === gates.length ? gates[0].id : undefined;
  return { say: { do: 'say', who: 'marcus', text: '' }, title: { do: 'title', text: '' }, look: { do: 'look' }, open: { do: 'open', ...(only ? { gate: only } : {}) }, shake: { do: 'shake' }, wait: { do: 'wait', s: 1 } }[what] as Step;
};

/** A click in the panel. Returns what the next click on the level answers, if the change asks for one. */
export function storyAct(l: Level, t: Thing, what: string, v: string): Aim | undefined {
  const scene = t.scene, [act, n] = what.split(':'), some = (n ?? v).split(',').map(Number), [i] = some, steps = scene?.steps;
  if (!scene || !steps) return;
  if (act === 'start') {
    scene.start = v as Start;
    const puzzles = l.things.filter((o) => isPuzzle(o.kind)), groups = l.things.filter((o) => o.group);
    if (v !== 'beaten') delete scene.group;
    else if (groups.length === 1) scene.group = idOf(l.things, groups[0]);
    else if (groups.length) return { what: 'group' };
    if (v !== 'solved') delete scene.puzzle;
    else if (puzzles.length === 1) scene.puzzle = idOf(l.things, puzzles[0]);
    else if (puzzles.length) return { what: 'puzzle' };
  }
  if (act === 'near') scene.size = +v;
  if (act === 'add') {
    const step = fresh(l, v as Step['do']);
    steps.push(step);
    if (step.do === 'look') return { what: 'look', step: steps.length - 1 };
    if (step.do === 'open' && !step.gate && l.things.some((o) => isDoor(o.kind))) return { what: 'gate', step: steps.length - 1 };
  }
  // These take several steps too, as "0,2,3": they stay in the order they had.
  if (act === 'drop') scene.steps = steps.filter((_, k) => !some.includes(k));
  if (act === 'twice') steps.splice(Math.max(...some) + 1, 0, ...structuredClone(steps.filter((_, k) => some.includes(k))).slice(0, STEPS - steps.length));
  if (act === 'sort') {
    const [by, after] = v.split(' ').map(Number), left = steps.filter((_, k) => !some.includes(k)), at = left.indexOf(steps[by]);
    if (at >= 0) left.splice(at + after, 0, ...steps.filter((_, k) => some.includes(k))), (scene.steps = left);
  }
  if (act === 'up' && i > 0) steps.splice(i - 1, 0, ...steps.splice(i, 1));
  if (act === 'down' && i < steps.length - 1) steps.splice(i + 1, 0, ...steps.splice(i, 1));
  const s = steps[i];
  if (act === 'squad' && s?.do === 'look') steps[i] = { do: 'look' };
  if (act === 'who' && s?.do === 'say') s.who = v;
  if (act === 'words' && (s?.do === 'say' || s?.do === 'title')) s.text = v;
  if (act === 'secs' && s?.do === 'wait') s.s = +v;
}

/** Why a click here can't answer the question, or undefined if it can. */
export function wrongAim(aim: Aim, on?: Thing): string | undefined {
  if (aim.what === 'puzzle') return on && isPuzzle(on.kind) ? undefined : 'Not a puzzle';
  if (aim.what === 'group') return on?.group ? undefined : 'Not a group';
  if (aim.what !== 'look') return on && isDoor(on.kind) ? undefined : 'Not a gate';
}

/** The click on the level that answers. True when that settles it; a puzzle's gates are clicked one after another. */
export function answer(l: Level, t: Thing, aim: Aim, at: Cell, on?: Thing): boolean {
  if (wrongAim(aim, on)) return false;
  if (aim.what === 'opens') {
    const row = gateRow(l.things, idOf(l.things, on!)).map((g) => g.id), had = t.opens ?? [];
    t.opens = had.some((id) => row.includes(id)) ? had.filter((id) => !row.includes(id)) : [...had, on!.id!];
    return false;
  }
  if (!t.scene) return true;
  if (aim.what === 'puzzle') return (t.scene.puzzle = idOf(l.things, on!)), true;
  if (aim.what === 'group') return (t.scene.group = idOf(l.things, on!)), true;
  if (aim.what === 'gate') t.scene.steps[aim.step] = { do: 'open', gate: idOf(l.things, on!) };
  if (aim.what === 'look') t.scene.steps[aim.step] = { do: 'look', ...(on ? { x: on.x, y: on.y, on: idOf(l.things, on) } : { x: at.x, y: at.y }) };
  return true;
}
