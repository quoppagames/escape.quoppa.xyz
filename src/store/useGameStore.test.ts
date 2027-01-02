import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetStore } from '../engine/assets';
import { parseLevel, type LevelDefinition } from '../types/level.schema';

const makeLevel = (itemIds: string[]): LevelDefinition => {
  const parsed = parseLevel({
    schemaVersion: 1,
    id: 'test-room',
    title: 'Test Room',
    startView: 'a',
    items: itemIds.map((id) => ({ id, name: id, icon: 'i.png' })),
    views: [{ id: 'a', name: 'A', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }] }],
  });
  if (!parsed.ok) throw new Error(parsed.errors.map((e) => e.message).join(', '));
  return parsed.level;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

describe('AudioManager storage resilience', () => {
  it('loads and toggles mute without throwing when localStorage fails', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('QuotaExceededError'); },
    });
    const { audio } = await import('../audio/AudioManager');
    expect(audio.isMuted).toBe(false);
    expect(() => audio.setMuted(true)).not.toThrow();
    expect(audio.isMuted).toBe(true);
  });
});

describe('useGameStore', () => {
  it('clears play.equipped when replaceLevel removes the equipped item', async () => {
    const { useGameStore } = await import('./useGameStore');
    const store = useGameStore.getState();
    store.loadLevel(makeLevel(['key', 'note']), new AssetStore(), 'play');
    useGameStore.setState((g) => ({ play: { ...g.play, inventory: ['key', 'note'], equipped: 'key' } }));

    useGameStore.getState().replaceLevel(makeLevel(['note']));
    expect(useGameStore.getState().play.inventory).toEqual(['note']);
    expect(useGameStore.getState().play.equipped).toBeNull();
  });

  it('keeps play.equipped when replaceLevel retains the equipped item', async () => {
    const { useGameStore } = await import('./useGameStore');
    const store = useGameStore.getState();
    store.loadLevel(makeLevel(['key', 'note']), new AssetStore(), 'play');
    useGameStore.setState((g) => ({ play: { ...g.play, inventory: ['key', 'note'], equipped: 'key' } }));

    useGameStore.getState().replaceLevel(makeLevel(['key']));
    expect(useGameStore.getState().play.inventory).toEqual(['key']);
    expect(useGameStore.getState().play.equipped).toBe('key');
  });

  it('cancels the pending win timer when switching to edit mode', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });
    const { useGameStore } = await import('./useGameStore');
    useGameStore.getState().loadLevel(makeLevel([]), new AssetStore(), 'play');

    useGameStore.getState().run([{ type: 'winGame' }]);
    useGameStore.getState().setMode('edit');
    vi.advanceTimersByTime(3000);

    expect(useGameStore.getState().mode).toBe('edit');
    expect(useGameStore.getState().won).toBe(false);
  });
});
