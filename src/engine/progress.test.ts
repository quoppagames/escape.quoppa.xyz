import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLevel, type LevelDefinition } from '../types/level.schema';
import { currentHint, initialPlay } from './logic';
import { hasStarted, openProgress, restore } from './progress';

const box = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], view = (id: string) => ({ id, name: id, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }] });
const parsed = parseLevel({
  schemaVersion: 1, id: 't', title: 'T', startView: 'a', flags: { open: false, added_later: 'new' }, views: [view('a'), view('b')],
  items: [{ id: 'key', name: 'Key', icon: 'k.png' }], puzzles: [{ id: 'desk', type: 'clutter', title: 'Desk', image: 'd.png', targets: [{ id: 'pen', label: 'Pen', polygon: box }] }],
  journal: { clues: [{ id: 'ink', title: 'Ink', text: 'Still wet.' }] },
  hints: [
    { id: 'h', requiredFlagNotSet: 'open', nudgeText: 'Check the door.', explicitSolutionText: 'Use the key.' },
    { id: 'next', requiredFlagNotSet: 'read', nudgeText: 'Look inside.', explicitSolutionText: 'Read the letter.' },
  ],
});
const level = (parsed as { level: LevelDefinition }).level;
const saved = { v: 1, elapsed: 61_000, hintsUsed: { h: 2 }, unread: ['ink'], log: [{ kind: 'clue', of: 'ink', viewId: 'b' }], play: { viewId: 'b', inventory: ['key'], equipped: 'key', flags: { open: true }, solved: ['desk'], found: { desk: ['pen'] }, journal: ['ink'], doors: [], placed: {}, chapter: null } };

describe('progress shared between tabs', () => {
  const resume = () => openProgress('room', level);
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    resume().commit(restore(saved, level)!);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('protects new progress from another tab saving its clock or clearing its game', () => {
    const old = resume(), active = resume();
    const newer = { ...active.from!, unread: [] };
    expect(active.commit(newer)).toBe(true);
    expect(old.commit({ ...old.from!, elapsed: 90_000 })).toBe(false);
    expect(old.commit(null)).toBe(false);
    expect(resume().from).toEqual(newer);
  });

  it('protects what another tab has written in the log', () => {
    const old = resume(), active = resume();
    expect(active.commit({ ...active.from!, log: [...active.from!.log, { kind: 'item', of: 'key', viewId: 'b' }] })).toBe(true);
    expect(old.commit(old.from)).toBe(false);
    expect(resume().from?.log).toHaveLength(2);
  });

  it('does not resurrect a cleared game on page hide', () => {
    const old = resume(), active = resume();
    expect(active.commit(null)).toBe(true);
    expect(old.commit(old.from)).toBe(false);
    expect(resume().from).toBeNull();
    expect(active.commit({ ...old.from!, elapsed: 1000 })).toBe(true);
    expect(resume().from?.elapsed).toBe(1000);
  });

  it('allows a move after another tab saved only time and keeps the later clock', () => {
    const idle = resume(), active = resume();
    idle.commit({ ...idle.from!, elapsed: 80_000 });
    expect(active.commit({ ...active.from!, unread: [] })).toBe(true);
    expect(resume().from).toMatchObject({ elapsed: 80_000, unread: [] });
  });
});

describe('saved progress', () => {
  it('drops retired hints but keeps the hint history for completed and pending steps', () => {
    const resumed = restore({ ...saved, hintsUsed: { h: 2, retired: 2, next: 1 } }, level)!;
    expect(resumed.hintsUsed).toEqual({ h: 2, next: 1 });
    expect(currentHint(level, resumed.play)?.id).toBe('next');
  });
  it('ignores invalid reveal levels and copes with saves without hint history', () => {
    expect(restore({ ...saved, hintsUsed: { h: 3, next: '2' } }, level)?.hintsUsed).toEqual({});
    expect(restore({ v: 1, play: saved.play }, level)?.hintsUsed).toEqual({});
  });
  it('comes back as it was', () => expect(restore(JSON.parse(JSON.stringify(saved)), level)).toEqual({ elapsed: 61_000, hintsUsed: { h: 2 }, unread: ['ink'], log: [{ kind: 'clue', of: 'ink', viewId: 'b' }], play: { ...saved.play, visited: ['a', 'b'], flags: { open: true, added_later: 'new' } } }));
  it('drops what the room no longer has and keeps the rest', () => {
    const old = { ...saved, play: { ...saved.play, viewId: 'cellar', inventory: ['key', 'lamp'], equipped: 'lamp', solved: ['desk', 'safe'], found: { desk: ['pen', 'cup'], safe: ['x'] } } };
    expect(restore(old, level)?.play).toMatchObject({ viewId: 'a', inventory: ['key'], equipped: null, solved: ['desk'], found: { desk: ['pen'] } });
  });
  it('drops clues that are gone, and copes with progress saved before journals', () => {
    expect(restore({ ...saved, unread: ['ink', 'ghost'], play: { ...saved.play, journal: ['ghost', 'ink'] } }, level)).toMatchObject({ unread: ['ink'], play: { journal: ['ink'] } });
    const { journal: _, ...before } = saved.play;
    expect(restore({ v: 1, elapsed: 5, hintsUsed: {}, play: before }, level)).toMatchObject({ unread: [], log: [], play: { journal: [], solved: ['desk'] } });
  });
  it('ignores anything it cannot read', () => { for (const x of [null, 3, 'x', [], {}, { v: 9, play: saved.play }, { v: 1 }, { v: 1, play: { viewId: 4 } }]) expect(restore(x, level)).toBeNull(); });
  it('knows a room that has only been looked at', () => {
    const p = initialPlay(level);
    expect(hasStarted({ ...p, viewId: 'b' }, level)).toBe(false);
    expect(hasStarted({ ...p, flags: { ...p.flags, open: true } }, level)).toBe(true);
    expect(hasStarted({ ...p, found: { desk: ['pen'] } }, level)).toBe(true);
  });
});
