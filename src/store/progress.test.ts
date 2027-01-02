import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLevel, type LevelDefinition } from '../types/level.schema';

const box = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }];
const room = (toBeContinued: boolean) => (parseLevel({
  schemaVersion: 1, id: 'room', title: 'Room', startView: 'hall', items: [{ id: 'key', name: 'Key', description: '', icon: 'key.png' }],
  victory: { title: 'Out', toBeContinued },
  views: [{ id: 'hall', name: 'Hall', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }], hotspots: [
    { id: 'hook', label: 'Hook', polygon: box, rules: [{ id: 'take', then: [{ type: 'giveItem', itemId: 'key' }] }] },
    // The key is used up, so this door can only be opened once.
    { id: 'door', label: 'Door', polygon: box, rules: [{ id: 'open', when: [{ type: 'hasItem', itemId: 'key' }], then: [{ type: 'consumeItem', itemId: 'key' }, { type: 'setFlag', flag: 'open', value: true }, { type: 'winGame' }] }] },
    { id: 'bell', label: 'Bell', polygon: box, rules: [{ id: 'ring', then: [{ type: 'setFlag', flag: 'rung', value: true }, { type: 'winGame' }] }] },
  ] }],
}) as { level: LevelDefinition }).level;

const SLOT = 'quoppa-progress:room', at = { x: 50, y: 50 };

describe('winning a room', () => {
  let store: typeof import('./useGameStore').useGameStore, data: Map<string, string>, page: EventTarget;
  const saved = () => JSON.parse(data.get(SLOT) ?? 'null');
  const enter = async (level: LevelDefinition) => {
    const { AssetStore } = await import('../engine/assets');
    store.getState().loadLevel(level, new AssetStore(), 'play', null, 'room');
  };
  const win = () => { store.getState().clickHotspot('hook', at); store.getState().tick(5000); store.getState().clickHotspot('door', at); };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    data = new Map(); page = new EventTarget();
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) });
    vi.stubGlobal('window', Object.assign(page, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }));
    vi.stubGlobal('document', new EventTarget());
    vi.doMock('../audio/AudioManager', () => ({ audio: new Proxy({}, { get: () => () => undefined }) }));
    ({ useGameStore: store } = await import('./useGameStore'));
    await import('./progress');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('../audio/AudioManager'); });

  it('clears the saved place at once and shows the scorecard after the door has opened', async () => {
    await enter(room(false));
    store.getState().clickHotspot('hook', at);
    expect(saved().play.inventory).toEqual(['key']);
    store.getState().clickHotspot('door', at);
    expect(saved()).toBeNull();
    expect(store.getState().won).toBe(false);
    vi.advanceTimersByTime(1900);
    expect(store.getState().won).toBe(true);
  });

  it('does not save the finished room again when the player acts, reloads or goes back', async () => {
    await enter(room(false));
    win();
    store.getState().clickHotspot('hook', at);
    page.dispatchEvent(new Event('pagehide'));
    expect(saved()).toBeNull();
    store.getState().exitToHub();
    expect(saved()).toBeNull();
    vi.advanceTimersByTime(5000);
    expect(store.getState().won).toBe(false);
  });

  it('counts the ending at the win, also for somebody who leaves before the scorecard', async () => {
    await enter(room(false));
    store.getState().clickHotspot('hook', at);
    expect(data.has('quoppa-endings:room')).toBe(false);
    store.getState().clickHotspot('door', at);
    store.getState().exitToHub();
    expect(JSON.parse(data.get('quoppa-endings:room')!)).toHaveLength(1);
  });

  it('stops the clock at the win, not at the scorecard', async () => {
    await enter(room(false));
    win();
    store.getState().tick(1900);
    expect(store.getState().elapsed).toBe(5000);
  });

  it('keeps the place of a story that is to be continued, and its clock runs again on the way back in', async () => {
    const level = room(true);
    await enter(level);
    win();
    page.dispatchEvent(new Event('pagehide'));
    expect(saved()).toMatchObject({ elapsed: 5000, play: { inventory: [], flags: { open: true } } });
    store.getState().exitToHub();
    await enter(level);
    store.getState().tick(1000);
    expect(store.getState().elapsed).toBe(6000);
  });

  it('keeps the log of a story that is to be continued, with what the winning step gave', async () => {
    const level = room(true);
    level.views[0].hotspots[1].rules[0].then.unshift({ type: 'showDialogue', text: 'The door is open.' });
    await enter(level);
    win();
    store.getState().exitToHub();
    await enter(level);
    expect(JSON.stringify(store.getState().log)).toContain('The door is open.');
    expect(store.getState().log).toEqual(saved().log);
  });

  it('wins once: a second winning click leaves no scorecard behind for the next room', async () => {
    await enter(room(false));
    store.getState().clickHotspot('bell', at);
    store.getState().clickHotspot('bell', at);
    store.getState().exitToHub();
    await enter(room(false));
    vi.advanceTimersByTime(5000);
    expect(store.getState().won).toBe(false);
  });

  it('shows the scorecard on the way back from Edit, when Edit was opened before it appeared', async () => {
    await enter(room(false));
    win();
    store.getState().setMode('edit');
    vi.advanceTimersByTime(5000);
    expect(store.getState().won).toBe(false);
    store.getState().setMode('play');
    expect(store.getState()).toMatchObject({ won: true, elapsed: 5000 });
    expect(saved()).toBeNull();
    store.getState().reset();
    vi.advanceTimersByTime(5000);
    expect(store.getState()).toMatchObject({ finished: false, won: false });
  });

  it('shows no scorecard on the way back from Edit in a room that is not finished', async () => {
    await enter(room(false));
    store.getState().clickHotspot('hook', at);
    store.getState().setMode('edit');
    store.getState().setMode('play');
    vi.advanceTimersByTime(5000);
    expect(store.getState().won).toBe(false);
  });

  it('saves again after playing again', async () => {
    await enter(room(false));
    win();
    vi.advanceTimersByTime(1900);
    store.getState().reset();
    store.getState().clickHotspot('hook', at);
    expect(saved().play.inventory).toEqual(['key']);
  });
});
