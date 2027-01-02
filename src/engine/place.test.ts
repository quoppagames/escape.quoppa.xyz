import { describe, expect, it } from 'vitest';
import { levelSchema, parseLevel } from '../types/level.schema';
import { pruneReferences } from './edit';
import { applyActions, initialPlay, placePiece, rightlyPlaced, trayOrder } from './logic';
import { hasStarted, restore } from './progress';
import { mapAssets } from './refs';

const raw = {
  schemaVersion: 1, id: 'p', title: 'P', startView: 'a', views: [{ id: 'a', name: 'A', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }] }],
  chapters: [{ id: 'one', title: 'One' }, { id: 'two', title: 'Two', image: 'two.png' }],
  puzzles: [{ id: 'seats', type: 'place', title: 'Seats', image: 'table.png', pieces: [{ id: 'ann', label: 'Ann', image: 'ann.png' }, { id: 'bob', label: 'Bob' }, { id: 'cy', label: 'Cy' }], places: [{ id: 'l', x: 20, y: 50, answer: 'ann' }, { id: 'r', x: 80, y: 50, answer: 'bob' }], onSolve: [{ type: 'startChapter', chapterId: 'two' }] }],
};
const level = levelSchema.parse(raw), start = initialPlay(level);

const makePlace = (id: string, pieceIds: string[], answers: string[], accepts: Record<number, string[]> = {}) => {
  const p = levelSchema.parse({
    ...raw,
    puzzles: [{
      id, type: 'place', title: 'Test',
      pieces: pieceIds.map((pid) => ({ id: pid, label: pid })),
      places: answers.map((answer, i) => ({ id: `s${i}`, x: 20 + i * 10, y: 50, answer, accepts: accepts[i] ?? [] })),
      onSolve: [],
    }],
  }).puzzles[0];
  if (p.type !== 'place') throw new Error('wrong puzzle');
  return p;
};

describe('placing puzzle', () => {
  it('moves, swaps, replaces and takes back', () => {
    expect(placePiece({}, 'ann', 'l')).toEqual({ l: 'ann' });
    expect(placePiece({ l: 'ann' }, 'ann', 'r')).toEqual({ r: 'ann' });
    expect(placePiece({ l: 'ann', r: 'bob' }, 'ann', 'r')).toEqual({ l: 'bob', r: 'ann' });
    expect(placePiece({ l: 'ann' }, 'cy', 'l')).toEqual({ l: 'cy' });
    expect(placePiece({ l: 'ann' }, 'ann', 'l')).toEqual({ l: 'ann' });
    expect(placePiece({ l: 'ann' }, 'ann', null)).toEqual({});
  });
  it('explains an answer that cannot work', () => {
    const bad = (answers: string[]) => { const r = parseLevel({ ...raw, puzzles: [{ ...raw.puzzles[0], places: raw.puzzles[0].places.map((s, i) => ({ ...s, answer: answers[i] })) }] }); return r.ok ? [] : r.errors.map((e) => e.message); };
    expect(bad(['ann', 'zed'])).toEqual(['No piece called "zed"']); expect(bad(['ann', 'ann'])).toEqual(['Two places need the same piece']);
  });
  it('takes any of the pieces a place accepts', () => {
    const p = levelSchema.parse({ ...raw, puzzles: [{ ...raw.puzzles[0], places: raw.puzzles[0].places.map((s, i) => (i ? { ...s, accepts: ['cy'] } : s)) }] }).puzzles[0];
    if (p.type !== 'place') throw new Error('wrong puzzle');
    const n = (r: string) => rightlyPlaced(p, { l: 'ann', r });
    expect([n(p.places[1].answer), n('cy'), rightlyPlaced(p, { l: 'cy' })]).toEqual([2, 2, 0]);
  });
  it('keeps a half-finished board, minus anything that is gone', () => {
    const play = { ...start, placed: { seats: { l: 'bob', gone: 'ann', r: 'zed' }, old: { l: 'ann' } } };
    expect(hasStarted(play, level)).toBe(true);
    expect(restore({ v: 1, play, elapsed: 0, hintsUsed: {} }, level)?.play.placed).toEqual({ seats: { l: 'bob' } });
  });
  it('mixes a two-piece tray deterministically and never leaves it in answer order', () => {
    for (let i = 0; i < 40; i++) {
      const p = makePlace(`two-${i}`, ['a', 'b'], ['a', 'b']);
      const first = trayOrder(p).map((x) => x.id);
      expect(first).toEqual(['b', 'a']);
      expect(trayOrder(p).map((x) => x.id)).toEqual(first);
      expect(p.pieces.map((x) => x.id)).toEqual(['a', 'b']);
    }
  });
  it('mixes a many-piece tray deterministically without mutating author order', () => {
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    const orders = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const p = makePlace(`many-${i}`, ids, ids);
      const first = trayOrder(p).map((x) => x.id);
      expect(trayOrder(p).map((x) => x.id)).toEqual(first);
      expect([...first].sort()).toEqual(ids);
      expect(first).not.toEqual(ids);
      expect(p.pieces.map((x) => x.id)).toEqual(ids);
      orders.add(first.join(','));
    }
    expect(orders.size).toBeGreaterThan(10);
  });
  it('never leaves the answer in order when extra pieces are present', () => {
    const pieces = ['a', 'b', 'c', 'x', 'y'], answers = ['a', 'b', 'c'];
    for (let i = 0; i < 40; i++) {
      const p = makePlace(`extra-${i}`, pieces, answers, { 2: ['x'] });
      const ordered = trayOrder(p).map((x) => x.id);
      expect(trayOrder(p).map((x) => x.id)).toEqual(ordered);
      expect([...ordered].sort()).toEqual([...pieces].sort());
      const leftToRight = Object.fromEntries(p.places.map((s, idx) => [s.id, ordered[idx]]));
      expect(rightlyPlaced(p, leftToRight)).toBeLessThan(p.places.length);
      expect(ordered.filter((id) => answers.includes(id))).not.toEqual(answers);
      expect(p.pieces.map((x) => x.id)).toEqual(pieces);
    }
  });
});
describe('chapters', () => {
  it('opens a card and remembers the chapter', () => {
    const { state, effects } = applyActions(level.puzzles[0].onSolve, start);
    expect([start.chapter, state.chapter, effects.chapter]).toEqual([null, 'two', 'two']);
    expect(restore({ v: 1, play: state, elapsed: 0, hintsUsed: {} }, level)?.play.chapter).toBe('two');
    expect(restore({ v: 1, play: { ...state, chapter: 'nine' }, elapsed: 0, hintsUsed: {} }, level)?.play.chapter).toBeNull();
  });
  it('stays valid when a chapter is deleted, and exports every picture', () => {
    const seen: string[] = []; mapAssets(level, (s) => { seen.push(s); return s; }); expect(seen).toEqual(expect.arrayContaining(['two.png', 'table.png', 'ann.png']));
    const l = structuredClone(level); l.chapters.pop(); expect(pruneReferences(l).puzzles[0].onSolve).toEqual([]); expect(parseLevel(l).ok).toBe(true);
  });
});
