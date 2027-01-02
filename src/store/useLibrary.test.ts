import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedRoom } from '../engine/db';
import { AssetStore } from '../engine/assets';
import { parseLevel, type LevelDefinition } from '../types/level.schema';

const roomsStore = new Map<string, SavedRoom>();
const filesStore = new Map<string, Map<string, Blob>>();

vi.mock('virtual:rooms', () => ({ default: [], small: [] }));
vi.mock('../engine/db', () => ({
  listRooms: async () => [...roomsStore.values()].sort((a, b) => b.updatedAt - a.updatedAt),
  readFiles: async (id: string) => new Map(filesStore.get(id) ?? []),
  writeRoom: async (room: SavedRoom, used: Map<string, Blob>) => {
    roomsStore.set(room.id, room);
    const next = new Map(filesStore.get(room.id) ?? []);
    for (const p of [...next.keys()]) if (!used.has(p)) next.delete(p);
    for (const [p, blob] of used) if (!next.has(p)) next.set(p, blob);
    filesStore.set(room.id, next);
  },
  removeRoom: async (id: string) => {
    roomsStore.delete(id);
    filesStore.delete(id);
  },
}));

// Minimal browser globals so useLibrary can initialize in Node.
const noop = () => {};
vi.stubGlobal('window', { location: { pathname: '/', search: '' }, history: { replaceState: noop }, setTimeout, clearTimeout });
vi.stubGlobal('document', { querySelector: () => null, addEventListener: noop, title: '', visibilityState: 'visible' });
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: noop, removeItem: noop });
vi.stubGlobal('navigator', {});
let blobSeq = 0;
URL.createObjectURL = () => `blob:test/${++blobSeq}`;
URL.revokeObjectURL = noop;

const { loadCartridge, useLibrary } = await import('./useLibrary');

const baseLevel = (() => {
  const r = parseLevel({
    schemaVersion: 1,
    id: 'reimport-test',
    title: 'Reimport Test',
    startView: 'main',
    views: [{ id: 'main', name: 'Main', layers: [{ id: 'bg', name: 'BG', depth: 'background', src: 'assets/images/scene.svg' }] }],
  });
  if (!r.ok) throw new Error('Invalid test level');
  return r.level;
})();

function makeAssets(scene: string, extra?: Record<string, string>, level: LevelDefinition = baseLevel) {
  const assets = new AssetStore();
  assets.add('assets/images/scene.svg', new Blob([scene], { type: 'image/svg+xml' }));
  if (extra) for (const [p, body] of Object.entries(extra)) assets.add(p, new Blob([body], { type: 'image/svg+xml' }));
  return { level: structuredClone(level), assets };
}

beforeEach(() => {
  roomsStore.clear();
  filesStore.clear();
  useLibrary.setState({ mine: [], selected: '', saving: 'idle' });
});

describe('useLibrary.add duplicate detection', () => {
  it('reuses the existing room ID for identical imports', async () => {
    const a = makeAssets('<svg>v1</svg>');
    const b = makeAssets('<svg>v1</svg>');
    const id1 = await useLibrary.getState().add(a.level, a.assets);
    const id2 = await useLibrary.getState().add(b.level, b.assets);
    expect(id2).toBe(id1);
    expect(roomsStore.size).toBe(1);
  });

  it('creates a new room when artwork changes with the same byte length', async () => {
    const a = makeAssets('<svg>AAA</svg>');
    const b = makeAssets('<svg>BBB</svg>');
    expect(a.assets.files.get('assets/images/scene.svg')!.size).toBe(b.assets.files.get('assets/images/scene.svg')!.size);
    const id1 = await useLibrary.getState().add(a.level, a.assets);
    const id2 = await useLibrary.getState().add(b.level, b.assets);
    expect(id2).not.toBe(id1);
    expect(roomsStore.size).toBe(2);
  });

  it('creates a new room when artwork changes with different byte lengths', async () => {
    const a = makeAssets('<svg>v1</svg>');
    const b = makeAssets('<svg>version-two</svg>');
    const id1 = await useLibrary.getState().add(a.level, a.assets);
    const id2 = await useLibrary.getState().add(b.level, b.assets);
    expect(id2).not.toBe(id1);
    expect(roomsStore.size).toBe(2);
  });

  it('matches all JSON-identical candidates when reimporting either version', async () => {
    const v1 = makeAssets('<svg>art-one</svg>');
    const v2 = makeAssets('<svg>art-two</svg>');
    const id1 = await useLibrary.getState().add(v1.level, v1.assets);
    const id2 = await useLibrary.getState().add(v2.level, v2.assets);
    expect(id1).not.toBe(id2);

    const v1Again = makeAssets('<svg>art-one</svg>');
    const v2Again = makeAssets('<svg>art-two</svg>');
    const id1Again = await useLibrary.getState().add(v1Again.level, v1Again.assets);
    const id2Again = await useLibrary.getState().add(v2Again.level, v2Again.assets);
    expect(id1Again).toBe(id1);
    expect(id2Again).toBe(id2);
    expect(roomsStore.size).toBe(2);
  });

  it('ignores unreferenced extra files during duplicate detection', async () => {
    const a = makeAssets('<svg>v1</svg>');
    const b = makeAssets('<svg>v1</svg>', { 'assets/images/unused.svg': '<svg>extra</svg>' });
    const id1 = await useLibrary.getState().add(a.level, a.assets);
    const id2 = await useLibrary.getState().add(b.level, b.assets);
    expect(id2).toBe(id1);
    expect(roomsStore.size).toBe(1);
  });

  it('preserves both rooms and their exact artwork after disposing and reloading from storage', async () => {
    const v1 = makeAssets('<svg>original</svg>');
    const v2 = makeAssets('<svg>revised!</svg>');
    const id1 = await useLibrary.getState().add(v1.level, v1.assets);
    v1.assets.dispose();
    const id2 = await useLibrary.getState().add(v2.level, v2.assets);
    v2.assets.dispose();

    await useLibrary.getState().refresh();
    const loaded1 = await loadCartridge(id1);
    const loaded2 = await loadCartridge(id2);
    expect(await loaded1.assets.files.get('assets/images/scene.svg')!.text()).toBe('<svg>original</svg>');
    expect(await loaded2.assets.files.get('assets/images/scene.svg')!.text()).toBe('<svg>revised!</svg>');
  });

  it('deduplicates concurrent identical imports atomically', async () => {
    const a = makeAssets('<svg>same</svg>');
    const b = makeAssets('<svg>same</svg>');
    const [id1, id2] = await Promise.all([
      useLibrary.getState().add(a.level, a.assets),
      useLibrary.getState().add(b.level, b.assets),
    ]);
    expect(id2).toBe(id1);
    expect(roomsStore.size).toBe(1);
  });

  it('normalizes ./-prefixed asset paths during duplicate detection', async () => {
    const r = parseLevel({
      schemaVersion: 1,
      id: 'reimport-dot-slash',
      title: 'Dot Slash Test',
      startView: 'main',
      views: [{ id: 'main', name: 'Main', layers: [{ id: 'bg', name: 'BG', depth: 'background', src: './assets/images/scene.svg' }] }],
    });
    if (!r.ok) throw new Error('Invalid test level');
    const a = makeAssets('<svg>v1</svg>', undefined, r.level);
    const b = makeAssets('<svg>v1</svg>', undefined, r.level);
    const id1 = await useLibrary.getState().add(a.level, a.assets);
    const id2 = await useLibrary.getState().add(b.level, b.assets);
    expect(id2).toBe(id1);
    expect(roomsStore.size).toBe(1);
  });
});
