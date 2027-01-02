import { applyActions, checkAll, findCombination, goTo, initialPlay, matchRule, planRooms, travelTo, type PlayState } from './logic';
import { endingId } from './endings';
import type { Action, LevelDefinition } from '../types/level.schema';

const MAX_STATES = 20_000, GAMES = 300, MIN_GAMES = 25, MAX_LOOKS = 60_000, MAX_STEPS = 2000;

/** What a search found. In a long room not everything is tried, so there finding nothing wrong is not proof. */
export type SearchResult =
  | { complete: true; /** States that are one step from winning. */ wins: PlayState[]; /** States from which nothing wins any more. */ stuck: PlayState[] }
  | { complete: false; failed?: { game: number; at: PlayState; why: 'stuck' | 'endless' } };

/** Plays a room without a screen, to find out whether it can be won and whether a player can get stuck. */
export function roomSearch(level: LevelDefinition) {
  // What no rule reads cannot change what is possible, so it need not multiply the states.
  const rules = JSON.stringify([level.views, level.puzzles.map((p) => p.onSolve), level.combinations, level.victory.endings.map((e) => e.when)]);
  const reads = (type: string, field: string) => new Set([...rules.matchAll(new RegExp(`"type":"${type}","${field}":"([^"]+)"`, 'g'))].map((m) => m[1]));
  const clues = reads('clueFound', 'clueId'), doors = reads('doorFound', 'doorId'), flags = reads('flagEquals', 'flag'), counted = rules.includes('"doorsFound"'), held = reads('itemEquipped', 'itemId');
  /** How far a player has got, wherever they are standing. */
  const readFlags = [...flags], readDoors = [...doors], readClues = [...clues], items = level.items.map((i) => i.id), puzzles = level.puzzles.map((p) => p.id);
  const measure = (s: PlayState) => {
    let now = counted ? `${s.doors.length} ` : '';
    for (const f of readFlags) now += `${s.flags[f] ?? false},`;
    for (const [all, has] of [[readDoors, s.doors], [readClues, s.journal], [items, s.inventory], [puzzles, s.solved]]) { now += ' '; for (const x of all) now += has.includes(x) ? 1 : 0; }
    return now;
  };
  // Turning around keeps the same flags and things, so what was measured for them still holds.
  const known = new WeakMap<object, [PlayState, string]>();
  const progress = (s: PlayState) => {
    const k = known.get(s.flags);
    if (k && k[0].inventory === s.inventory && k[0].solved === s.solved && k[0].journal === s.journal && k[0].doors === s.doors) return k[1];
    const now = measure(s);
    known.set(s.flags, [s, now]);
    return now;
  };
  const key = (s: PlayState) => `${s.viewId} ${s.equipped} ${progress(s)}`;

  /** The endings that somebody got, filled by the search. */
  const ended = new Set<string>();

  /** Everything a player could do next. */
  const next = (s: PlayState) => {
    const states: PlayState[] = [], view = level.views.find((v) => v.id === s.viewId)!;
    let won = false;
    const act = (actions: Action[], base: PlayState) => {
      const { state, effects } = applyActions(actions, base, level);
      if (effects.won) { won = true; ended.add(endingId(level, state)); return; }
      const p = level.puzzles.find((x) => x.id === effects.openPuzzle);
      if (p && !state.solved.includes(p.id)) act(p.onSolve, { ...state, solved: [...state.solved, p.id] });
      states.push(state);
    };
    const walk = (v: string) => { if (level.views.find((x) => x.id === v)?.onEnter.length) act([{ type: 'navigateToView', viewId: v }], s); else states.push(goTo(s, v)); };
    for (const v of [view.nav.left, view.nav.right, view.nav.back, view.parentId]) if (v) walk(v);
    for (const r of planRooms(level, s)) { const v = travelTo(level, s, r.viewIds); if (v) walk(v); }
    for (const i of s.inventory) {
      if (held.has(i)) states.push({ ...s, equipped: s.equipped === i ? null : i });
      for (const j of s.inventory) { const c = i < j && findCombination(level, i, j); if (c) act([{ type: 'consumeItem', itemId: i }, { type: 'consumeItem', itemId: j }, { type: 'giveItem', itemId: c.result }, ...c.actions], s); }
    }
    for (const h of view.hotspots.filter((x) => checkAll(x.visibleWhen, s))) { const rule = matchRule(h.rules, s); if (rule) act(rule.then, s); }
    return { states, won };
  };

  /** Tries everything, or in a long room plays it many times over in random order. */
  const run = (): SearchResult => {
    const start = initialPlay(level), nodes = new Map([[key(start), start]]), parents = new Map<string, Set<string>>(), wins = new Set<string>();
    const queue = [start];
    while (queue.length) {
      if (nodes.size > MAX_STATES) return playMany();
      const s = queue.pop()!, from = key(s), { states, won } = next(s);
      if (won) wins.add(from);
      for (const n of states) { const k = key(n); if (!nodes.has(k)) { nodes.set(k, n); queue.push(n); } if (!parents.has(k)) parents.set(k, new Set()); parents.get(k)!.add(from); }
    }
    const ok = new Set(wins), walk = [...wins];
    while (walk.length) for (const p of parents.get(walk.pop()!) ?? []) if (!ok.has(p)) { ok.add(p); walk.push(p); }
    return { complete: true, wins: [...wins].map((k) => nodes.get(k)!), stuck: [...nodes].filter(([k]) => !ok.has(k)).map(([, s]) => s) };
  };

  /** Each game looks at everything in reach, picks one thing that gets further, and must end in a win. */
  const playMany = (): SearchResult => {
    let seed = 1, looks = 0;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < MIN_GAMES || (game < GAMES && looks < MAX_LOOKS); game++) {
      let at = initialPlay(level), done = false;
      const been = new Set([progress(at)]);
      for (let step = 0; !done; step++) {
        const here = progress(at), seen = new Set([key(at)]), look = [at], further: PlayState[] = [];
        while (look.length) {
          looks++;
          const { states, won } = next(look.pop()!);
          done ||= won;
          for (const n of states) { if (seen.has(key(n))) continue; seen.add(key(n)); (progress(n) === here ? look : further).push(n); }
        }
        if (done) break;
        const fresh = further.filter((n) => !been.has(progress(n))), choice = fresh.length ? fresh : further;
        if (!choice.length) return { complete: false, failed: { game, at, why: 'stuck' } };
        if (step >= MAX_STEPS) return { complete: false, failed: { game, at, why: 'endless' } };
        at = choice[random(choice.length)];
        been.add(progress(at));
      }
    }
    return { complete: false };
  };

  return { run, key, ended };
}
