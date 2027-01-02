import type { Action, Condition, FlagValue, LevelDefinition, Rule } from '../types/level.schema';
import { checkAll, type PlayState } from './logic';

/** Stands for the words in "victory" itself, which are shown when no other ending fits. Real ids cannot look like this. */
export const MAIN = '*';

export const endingId = (level: LevelDefinition, s: PlayState): string => level.victory.endings.find((e) => checkAll(e.when, s))?.id ?? MAIN;

/** What a condition asks about, and the value it needs. */
function ask(c: Condition): [string, FlagValue] {
  switch (c.type) {
    case 'flagEquals': return [`flag ${c.flag}`, c.value];
    case 'hasItem': return [`item ${c.itemId}`, true];
    case 'notHasItem': return [`item ${c.itemId}`, false];
    case 'puzzleSolved': return [`puzzle ${c.puzzleId}`, true];
    case 'clueFound': return [`clue ${c.clueId}`, true];
    case 'doorFound': return [`door ${c.doorId}`, true];
    // Too changeable to follow, so these may always be true or not.
    case 'itemEquipped': return [`held ${c.itemId}`, true];
    case 'doorsFound': return [`doors ${c.count}`, true];
  }
}
/** What an action decides. */
function answer(a: Action): [string, FlagValue] | undefined {
  switch (a.type) {
    case 'setFlag': return [`flag ${a.flag}`, a.value];
    case 'giveItem': return [`item ${a.itemId}`, true];
    case 'consumeItem': return [`item ${a.itemId}`, false];
    case 'addClue': return [`clue ${a.clueId}`, true];
    case 'markDoor': return [`door ${a.doorId}`, true];
  }
}

/** The few things that matter for the endings, as they are at one moment. */
type Facts = ReadonlyMap<string, FlagValue>;
/** More than this is too much to follow while somebody is typing. */
const MAX_FACTS = 10, MAX_STEPS = 20_000;

/**
 * The endings a player can get, in the order of the room, with MAIN last. A room that cannot be won yet has none.
 *
 * It walks through the room and keeps track only of what the endings ask about, so it is quick even where trying every game is not.
 * Whatever it does not follow may be true or not. It therefore only leaves out an ending that nobody can see.
 */
export function possibleEndings(level: LevelDefinition): string[] {
  const { endings } = level.victory, views = new Map(level.views.map((v) => [v.id, v])), puzzles = new Map(level.puzzles.map((p) => [p.id, p]));
  const recipes = level.combinations.map((c): Action[] => [...c.ingredients.map((itemId) => ({ type: 'consumeItem' as const, itemId })), { type: 'giveItem', itemId: c.result }, ...c.actions]);
  const lists = [...level.views.flatMap((v) => [...v.onEnter, ...v.hotspots.flatMap((h) => h.rules)].map((r) => r.then)), ...level.puzzles.map((p) => p.onSolve), ...recipes];

  const followed = new Set(endings.flatMap((e) => e.when.map((c) => ask(c)[0])).filter((q) => !/^(held|doors) /.test(q)));
  // A flag such as "has chosen", which is set together with the choice, tells something about the choice later on.
  for (const list of lists) {
    const set = list.flatMap((a) => answer(a)?.[0] ?? []);
    if (set.some((q) => followed.has(q))) for (const q of set) if (q.startsWith('flag ') && followed.size < MAX_FACTS) followed.add(q);
  }
  const start: Facts = new Map([...followed].map((q) => [q, q.startsWith('flag ') ? level.flags[q.slice(5)] ?? false : false]));
  const later = new Set(lists.flat().flatMap((a) => { const said = answer(a); return said ? [said.join()] : []; }).concat(level.puzzles.map((p) => `puzzle ${p.id},true`)));

  /** True or false, or undefined where it may be either. */
  const fits = (when: Condition[], f: Facts): boolean | undefined => {
    let sure = true;
    for (const c of when) { const [q, v] = ask(c); if (!f.has(q)) sure = false; else if (f.get(q) !== v) return false; }
    return sure || undefined;
  };
  /** The rules that may be the first to match. */
  const first = (rules: Pick<Rule, 'when' | 'then'>[], f: Facts) => {
    const out: Action[][] = [];
    for (const r of rules) { const now = fits(r.when, f); if (now !== false) out.push(r.then); if (now) return { out, sure: true }; }
    return { out, sure: false };
  };

  const text = (f: Facts) => JSON.stringify([...f.values()]), seen = new Map<string, Map<string, Facts>>(), todo: { at: string; facts: Facts; puzzle?: string }[] = [], won = new Map<string, Facts>();
  const visit = (at: string, facts: Facts, puzzle?: string) => {
    const place = puzzle ? `${at} ${puzzle}` : at, had = seen.get(place) ?? new Map<string, Facts>(), k = text(facts);
    if (!had.has(k)) { had.set(k, facts); seen.set(place, had); todo.push({ at, facts, puzzle }); }
  };
  const act = (actions: Action[], at: string, from: Facts, over = false, entering = false) => {
    const facts = new Map(from);
    let to = at, puzzle: string | undefined;
    for (const a of actions) {
      const said = answer(a);
      if (said && facts.has(said[0])) facts.set(...said);
      if (a.type === 'navigateToView') to = a.viewId;
      if (a.type === 'openPuzzle') puzzle = a.puzzleId;
      if (a.type === 'winGame') over = true;
    }
    if (to !== at && !entering) {
      const { out, sure } = first(views.get(to)?.onEnter ?? [], facts);
      for (const then of out) act(then, to, facts, over, true);
      if (sure) return;
    }
    if (over) return void won.set(text(facts), facts);
    visit(to, facts);
    if (puzzle) visit(to, facts, puzzle);
  };

  const travel = level.map?.travel ? level.map.rooms.flatMap((r) => r.viewIds) : [];
  /** The plan only leads to places where the player has been, so to one where these facts can have come from. */
  const byPlan = () => {
    for (const viewId of travel) {
      const before = [...(seen.get(viewId)?.values() ?? [])];
      for (const facts of new Map([...seen.values()].flatMap((m) => [...m])).values()) if (before.some((then) => [...facts].every(([q, v]) => then.get(q) === v || later.has(`${q},${v}`)))) act([{ type: 'navigateToView', viewId }], '', facts);
    }
    return todo.length > 0;
  };
  visit(level.startView, start);
  for (let step = 0; todo.length || byPlan(); step++) {
    if (step > MAX_STEPS) return [...endings.filter((e) => e.when.every((c) => { const [q, v] = ask(c); return !followed.has(q) || start.get(q) === v || later.has(`${q},${v}`); })).map((e) => e.id), MAIN];
    const { at, facts, puzzle } = todo.pop()!, view = views.get(at);
    if (puzzle) { act(puzzles.get(puzzle)?.onSolve ?? [], at, facts.has(`puzzle ${puzzle}`) ? new Map(facts).set(`puzzle ${puzzle}`, true) : facts); continue; }
    if (!view) continue;
    for (const viewId of [view.nav.left, view.nav.right, view.nav.back, view.parentId]) if (viewId) act([{ type: 'navigateToView', viewId }], at, facts);
    for (const h of view.hotspots) if (fits(h.visibleWhen, facts) !== false) for (const then of first(h.rules, facts).out) act(then, at, facts);
    for (const r of recipes) act(r, at, facts);
  }

  const shown = new Set<string>();
  for (const facts of won.values()) {
    let sure = false;
    for (const e of endings) { const now = fits(e.when, facts); if (now !== false) shown.add(e.id); if (now) { sure = true; break; } }
    if (!sure) shown.add(MAIN);
  }
  return [...endings.map((e) => e.id), MAIN].filter((x) => shown.has(x));
}

/** Why nobody can see an ending, in words for its author. Nothing if somebody can, or if the room cannot be won yet. */
export function endingProblem(level: LevelDefinition, id: string, possible = possibleEndings(level)): string | undefined {
  if (!possible.length || possible.includes(id)) return;
  if (id === MAIN) return 'Never shown, because one of the endings below always fits.';
  const alone = { ...level, victory: { ...level.victory, endings: level.victory.endings.filter((e) => e.id === id) } };
  return possibleEndings(alone).includes(id) ? 'Never shown, because an ending above it always fits first.' : 'Never shown, because nothing in the room makes this true before it ends.';
}
